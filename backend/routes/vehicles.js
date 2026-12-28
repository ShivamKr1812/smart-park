const express = require("express");

const DEFAULT_VEHICLE_CATEGORIES = ["CAR", "BIKE", "EV", "TRUCK"];
const VALID_FUEL_TYPES = ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"];
const MAX_VEHICLES_PER_USER = parseInt(process.env.MAX_VEHICLES_PER_USER, 10) || 50;

// Standard Indian registration plate (e.g. UP16XX1234, DL3CAM1234, MH12AB123)
// or Bharat (BH) series (e.g. 22BH1234AA)
const INDIAN_PLATE_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/;
const BH_SERIES_PLATE_REGEX = /^\d{2}BH\d{4}[A-Z]{1,2}$/;

const FUEL_TYPE_MAP = new Map(
  VALID_FUEL_TYPES.map((ft) => [ft.toLowerCase(), ft])
);

function normalizeVehicleType(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return DEFAULT_VEHICLE_CATEGORIES.includes(normalized) ? normalized : null;
}

function normalizeFuelType(value) {
  if (typeof value !== "string") return null;
  return FUEL_TYPE_MAP.get(value.trim().toLowerCase()) || null;
}

function normalizeRegistrationNumber(value) {
  if (typeof value !== "string") return null;
  const cleaned = value.toUpperCase().replace(/[\s-]/g, "");
  if (!cleaned) return null;
  if (INDIAN_PLATE_REGEX.test(cleaned) || BH_SERIES_PLATE_REGEX.test(cleaned)) {
    return cleaned;
  }
  return null;
}

function normalizeText(value, minLen, maxLen) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < minLen || trimmed.length > maxLen) return null;
  return trimmed;
}

function formatVehicle(row) {
  return {
    id: row.id,
    userId: row.user_id,
    vehicleType: row.vehicle_type,
    brand: row.brand,
    model: row.model,
    registrationNumber: row.registration_number,
    color: row.color,
    fuelType: row.fuel_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function validateCategoryFuelConsistency(vehicleType, fuelType) {
  if (vehicleType === "EV" && fuelType !== "Electric") {
    return "Vehicles in the EV category must have fuelType set to 'Electric'.";
  }
  return null;
}

function parseAuthenticatedUserId(req) {
  const uid = parseInt(req.user?.id, 10);
  return Number.isInteger(uid) && uid > 0 ? uid : null;
}

function parseVehicleId(rawId) {
  if (!/^\d+$/.test(String(rawId || ""))) return null;
  const id = parseInt(rawId, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function handleDatabaseError(res, err, contextLabel) {
  if (err && err.code === "23505") {
    return res.status(409).json({
      success: false,
      error: "A vehicle with this registration number is already registered."
    });
  }
  if (err && err.code === "23514") {
    return res.status(400).json({
      success: false,
      error: "Invalid vehicle field value."
    });
  }
  if (err && err.code === "22P02") {
    return res.status(400).json({
      success: false,
      error: "Invalid input format."
    });
  }
  console.error(`[Vehicles API Error - ${contextLabel}]:`, err.message);
  return res.status(500).json({
    success: false,
    error: "Internal server error."
  });
}

/**
 * Create/verify the relational vehicles table and indexes.
 * One-to-many: users (1) ---- (Many) vehicles
 */
async function initVehiclesSchema(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS vehicles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vehicle_type VARCHAR(10) NOT NULL CHECK (vehicle_type IN ('CAR', 'BIKE', 'EV', 'TRUCK')),
      brand VARCHAR(100) NOT NULL,
      model VARCHAR(100) NOT NULL,
      registration_number VARCHAR(30) NOT NULL,
      color VARCHAR(50) NOT NULL,
      fuel_type VARCHAR(20) NOT NULL CHECK (fuel_type IN ('Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_vehicles_registration_number UNIQUE (registration_number)
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_vehicles_user_id
    ON vehicles(user_id);
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_vehicles_user_id_type
    ON vehicles(user_id, vehicle_type);
  `);
}

function createVehicleRouter({ pool, authenticateToken }) {
  const router = express.Router();

  // All vehicle endpoints require authenticated JWT session
  router.use(authenticateToken);

  /**
   * GET /api/vehicles/categories
   * Must be registered BEFORE GET /api/vehicles/:id
   * Returns dynamic unique categories & registered vehicles for Find Parking.
   */
  router.get("/categories", async (req, res) => {
    try {
      const userId = parseAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      const result = await pool.query(
        `SELECT id, user_id, vehicle_type, brand, model, registration_number, color, fuel_type, created_at, updated_at
         FROM vehicles
         WHERE user_id = $1
         ORDER BY created_at ASC, id ASC`,
        [userId]
      );

      const vehicles = result.rows.map(formatVehicle);
      const hasRegisteredVehicles = vehicles.length > 0;

      if (!hasRegisteredVehicles) {
        return res.json({
          success: true,
          hasRegisteredVehicles: false,
          categories: [...DEFAULT_VEHICLE_CATEGORIES],
          vehicles: []
        });
      }

      const registeredTypeSet = new Set(vehicles.map((v) => v.vehicleType));
      const categories = DEFAULT_VEHICLE_CATEGORIES.filter((cat) => registeredTypeSet.has(cat));

      return res.json({
        success: true,
        hasRegisteredVehicles: true,
        categories,
        vehicles
      });
    } catch (err) {
      return handleDatabaseError(res, err, "GET /categories");
    }
  });

  /**
   * POST /api/vehicles
   * Register a new vehicle for the authenticated user.
   */
  router.post("/", async (req, res) => {
    try {
      const userId = parseAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      // Explicitly ignore any userId / user_id sent by client
      const { vehicleType, brand, model, registrationNumber, color, fuelType } = req.body || {};

      const cleanType = normalizeVehicleType(vehicleType);
      if (!cleanType) {
        return res.status(400).json({
          success: false,
          error: `Invalid vehicleType. Allowed values: ${DEFAULT_VEHICLE_CATEGORIES.join(", ")}.`
        });
      }

      const cleanBrand = normalizeText(brand, 2, 100);
      if (!cleanBrand) {
        return res.status(400).json({
          success: false,
          error: "Brand name is required (2–100 characters)."
        });
      }

      const cleanModel = normalizeText(model, 1, 100);
      if (!cleanModel) {
        return res.status(400).json({
          success: false,
          error: "Model name is required (1–100 characters)."
        });
      }

      const cleanRegNo = normalizeRegistrationNumber(registrationNumber);
      if (!cleanRegNo) {
        return res.status(400).json({
          success: false,
          error: "Invalid registrationNumber. Provide a valid plate (e.g. UP16XX1234 or 22BH1234AA)."
        });
      }

      const cleanColor = normalizeText(color, 2, 50);
      if (!cleanColor) {
        return res.status(400).json({
          success: false,
          error: "Vehicle color is required (2–50 characters)."
        });
      }

      const cleanFuel = normalizeFuelType(fuelType);
      if (!cleanFuel) {
        return res.status(400).json({
          success: false,
          error: `Invalid fuelType. Allowed values: ${VALID_FUEL_TYPES.join(", ")}.`
        });
      }

      const consistencyErr = validateCategoryFuelConsistency(cleanType, cleanFuel);
      if (consistencyErr) {
        return res.status(400).json({ success: false, error: consistencyErr });
      }

      // Enforce reasonable per-user registration limit
      const countRes = await pool.query(
        "SELECT COUNT(*)::int AS total FROM vehicles WHERE user_id = $1",
        [userId]
      );
      if (countRes.rows[0].total >= MAX_VEHICLES_PER_USER) {
        return res.status(400).json({
          success: false,
          error: `Maximum limit of ${MAX_VEHICLES_PER_USER} registered vehicles reached.`
        });
      }

      const insertRes = await pool.query(
        `INSERT INTO vehicles (user_id, vehicle_type, brand, model, registration_number, color, fuel_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, user_id, vehicle_type, brand, model, registration_number, color, fuel_type, created_at, updated_at`,
        [userId, cleanType, cleanBrand, cleanModel, cleanRegNo, cleanColor, cleanFuel]
      );

      return res.status(201).json({
        success: true,
        message: "Vehicle registered successfully.",
        vehicle: formatVehicle(insertRes.rows[0])
      });
    } catch (err) {
      return handleDatabaseError(res, err, "POST /");
    }
  });

  /**
   * GET /api/vehicles
   * Get all vehicles registered by the authenticated user.
   */
  router.get("/", async (req, res) => {
    try {
      const userId = parseAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      const result = await pool.query(
        `SELECT id, user_id, vehicle_type, brand, model, registration_number, color, fuel_type, created_at, updated_at
         FROM vehicles
         WHERE user_id = $1
         ORDER BY created_at ASC, id ASC`,
        [userId]
      );

      return res.json({
        success: true,
        count: result.rows.length,
        vehicles: result.rows.map(formatVehicle)
      });
    } catch (err) {
      return handleDatabaseError(res, err, "GET /");
    }
  });

  /**
   * GET /api/vehicles/:id
   * Get a single registered vehicle owned by the authenticated user.
   */
  router.get("/:id", async (req, res) => {
    try {
      const userId = parseAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      const vehicleId = parseVehicleId(req.params.id);
      if (!vehicleId) {
        return res.status(400).json({ success: false, error: "Invalid vehicle ID." });
      }

      const result = await pool.query(
        `SELECT id, user_id, vehicle_type, brand, model, registration_number, color, fuel_type, created_at, updated_at
         FROM vehicles
         WHERE id = $1 AND user_id = $2`,
        [vehicleId, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Vehicle not found." });
      }

      return res.json({
        success: true,
        vehicle: formatVehicle(result.rows[0])
      });
    } catch (err) {
      return handleDatabaseError(res, err, "GET /:id");
    }
  });

  /**
   * PUT /api/vehicles/:id
   * Update an existing vehicle owned by the authenticated user.
   */
  router.put("/:id", async (req, res) => {
    try {
      const userId = parseAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      const vehicleId = parseVehicleId(req.params.id);
      if (!vehicleId) {
        return res.status(400).json({ success: false, error: "Invalid vehicle ID." });
      }

      const existingRes = await pool.query(
        `SELECT id, user_id, vehicle_type, brand, model, registration_number, color, fuel_type
         FROM vehicles
         WHERE id = $1 AND user_id = $2`,
        [vehicleId, userId]
      );

      if (existingRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Vehicle not found." });
      }

      const current = existingRes.rows[0];
      const body = req.body || {};

      // Never allow ownership change via userId / user_id
      let nextType = current.vehicle_type;
      if (body.vehicleType !== undefined) {
        const cleaned = normalizeVehicleType(body.vehicleType);
        if (!cleaned) {
          return res.status(400).json({
            success: false,
            error: `Invalid vehicleType. Allowed values: ${DEFAULT_VEHICLE_CATEGORIES.join(", ")}.`
          });
        }
        nextType = cleaned;
      }

      let nextBrand = current.brand;
      if (body.brand !== undefined) {
        const cleaned = normalizeText(body.brand, 2, 100);
        if (!cleaned) {
          return res.status(400).json({
            success: false,
            error: "Brand name must be between 2 and 100 characters."
          });
        }
        nextBrand = cleaned;
      }

      let nextModel = current.model;
      if (body.model !== undefined) {
        const cleaned = normalizeText(body.model, 1, 100);
        if (!cleaned) {
          return res.status(400).json({
            success: false,
            error: "Model name must be between 1 and 100 characters."
          });
        }
        nextModel = cleaned;
      }

      let nextRegNo = current.registration_number;
      if (body.registrationNumber !== undefined) {
        const cleaned = normalizeRegistrationNumber(body.registrationNumber);
        if (!cleaned) {
          return res.status(400).json({
            success: false,
            error: "Invalid registrationNumber. Provide a valid plate (e.g. UP16XX1234 or 22BH1234AA)."
          });
        }
        nextRegNo = cleaned;
      }

      let nextColor = current.color;
      if (body.color !== undefined) {
        const cleaned = normalizeText(body.color, 2, 50);
        if (!cleaned) {
          return res.status(400).json({
            success: false,
            error: "Vehicle color must be between 2 and 50 characters."
          });
        }
        nextColor = cleaned;
      }

      let nextFuel = current.fuel_type;
      if (body.fuelType !== undefined) {
        const cleaned = normalizeFuelType(body.fuelType);
        if (!cleaned) {
          return res.status(400).json({
            success: false,
            error: `Invalid fuelType. Allowed values: ${VALID_FUEL_TYPES.join(", ")}.`
          });
        }
        nextFuel = cleaned;
      }

      const consistencyErr = validateCategoryFuelConsistency(nextType, nextFuel);
      if (consistencyErr) {
        return res.status(400).json({ success: false, error: consistencyErr });
      }

      const updatedRes = await pool.query(
        `UPDATE vehicles
         SET vehicle_type = $1,
             brand = $2,
             model = $3,
             registration_number = $4,
             color = $5,
             fuel_type = $6,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $7 AND user_id = $8
         RETURNING id, user_id, vehicle_type, brand, model, registration_number, color, fuel_type, created_at, updated_at`,
        [nextType, nextBrand, nextModel, nextRegNo, nextColor, nextFuel, vehicleId, userId]
      );

      return res.json({
        success: true,
        message: "Vehicle updated successfully.",
        vehicle: formatVehicle(updatedRes.rows[0])
      });
    } catch (err) {
      return handleDatabaseError(res, err, "PUT /:id");
    }
  });

  /**
   * DELETE /api/vehicles/:id
   * Delete a registered vehicle owned by the authenticated user.
   */
  router.delete("/:id", async (req, res) => {
    try {
      const userId = parseAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      const vehicleId = parseVehicleId(req.params.id);
      if (!vehicleId) {
        return res.status(400).json({ success: false, error: "Invalid vehicle ID." });
      }

      const deletedRes = await pool.query(
        `DELETE FROM vehicles
         WHERE id = $1 AND user_id = $2
         RETURNING id, registration_number, vehicle_type`,
        [vehicleId, userId]
      );

      if (deletedRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Vehicle not found." });
      }

      return res.json({
        success: true,
        message: "Vehicle deleted successfully.",
        deletedVehicleId: deletedRes.rows[0].id
      });
    } catch (err) {
      return handleDatabaseError(res, err, "DELETE /:id");
    }
  });

  return router;
}

module.exports = {
  initVehiclesSchema,
  createVehicleRouter,
  DEFAULT_VEHICLE_CATEGORIES,
  VALID_FUEL_TYPES
};
