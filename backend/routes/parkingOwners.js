const express = require("express");

const SLOT_KEY_BY_CATEGORY = {
  CAR: "Car",
  BIKE: "Bike",
  EV: "EV",
  TRUCK: "Truck"
};

const VALID_PARKING_STATUSES = ["ACTIVE", "INACTIVE", "FULL", "MAINTENANCE"];
const VALID_VERIFICATION_STATUSES = ["PENDING", "VERIFIED", "REJECTED"];

/**
 * Create/verify normalized park_owners, extended parkings columns, parking_slots, and booking slot columns.
 * Relationship:
 *   users (1) -- (0..1) park_owners (1) --< (Many) parkings (1) --< (Many) parking_slots
 */
async function initParkOwnerAndSlotsSchema(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS park_owners (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      owner_name VARCHAR(120) NOT NULL,
      business_name VARCHAR(150) NOT NULL,
      contact_number VARCHAR(20) NOT NULL,
      email VARCHAR(150) NOT NULL,
      verification_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_park_owners_user_id ON park_owners(user_id);
  `);

  // Extend existing parkings table in-place (avoiding duplicate parking_sites table)
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS park_owner_id INTEGER REFERENCES park_owners(id) ON DELETE SET NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS description TEXT DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS city VARCHAR(100) DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS state VARCHAR(100) DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS pincode VARCHAR(15) DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS opening_time TIME DEFAULT '00:00:00';
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS closing_time TIME DEFAULT '23:59:59';
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS parking_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
      CHECK (parking_status IN ('ACTIVE', 'INACTIVE', 'FULL', 'MAINTENANCE'));
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_parkings_owner_id ON parkings(park_owner_id);
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_parkings_status ON parkings(parking_status);
  `);

  // Normalized individual parking slots table
  await client.query(`
    CREATE TABLE IF NOT EXISTS parking_slots (
      id SERIAL PRIMARY KEY,
      parking_site_id INTEGER NOT NULL REFERENCES parkings(id) ON DELETE CASCADE,
      slot_number VARCHAR(30) NOT NULL,
      vehicle_category VARCHAR(10) NOT NULL CHECK (vehicle_category IN ('CAR', 'BIKE', 'EV', 'TRUCK')),
      slot_status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (slot_status IN ('AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE')),
      price_per_hour DECIMAL(10,2) DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_parking_slots_site_number UNIQUE (parking_site_id, slot_number)
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_parking_slots_site_cat_status
    ON parking_slots(parking_site_id, vehicle_category, slot_status);
  `);

  // Extend bookings table to link normalized slot & reservation window
  await client.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS slot_id INTEGER REFERENCES parking_slots(id) ON DELETE SET NULL;
  `);
  await client.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ DEFAULT NULL;
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_bookings_slot_time ON bookings(slot_id, start_time, end_time);
  `);
}

function normalizeParkingStatus(raw) {
  if (raw === undefined || raw === null || raw === "") return "ACTIVE";
  const upper = String(raw).trim().toUpperCase();
  return VALID_PARKING_STATUSES.includes(upper) ? upper : null;
}

/**
 * Resolve park_owners.id for a given userId (users.id) if a park_owners record exists.
 */
async function resolveParkOwnerIdByUserId(client, userId) {
  const uid = parseInt(userId, 10);
  if (!Number.isInteger(uid) || uid <= 0) return null;
  const res = await client.query("SELECT id FROM park_owners WHERE user_id = $1", [uid]);
  return res.rows.length > 0 ? res.rows[0].id : null;
}

/**
 * Synchronize normalized parking_slots rows with a parking site's slots & pricing definition.
 * Keeps existing active/reserved rows intact while reconciling totals and prices.
 */
async function syncParkingSlotsForSite(client, parkingSiteId, slotsArray, pricingObj, fallbackPrice) {
  if (!Array.isArray(slotsArray)) return;

  for (const item of slotsArray) {
    const category = String(item?.type || "").trim().toUpperCase();
    if (!SLOT_KEY_BY_CATEGORY[category]) continue;

    const total = Math.max(0, Math.min(500, parseInt(item?.total, 10) || 0));
    const desiredAvailable = Math.max(
      0,
      Math.min(total, item?.available !== undefined ? parseInt(item.available, 10) : total)
    );
    const slotKey = SLOT_KEY_BY_CATEGORY[category];
    const hourlyRate = Number(
      pricingObj?.[slotKey]?.hourly ?? pricingObj?.[category]?.hourly ?? fallbackPrice ?? 0
    );

    const existingRes = await client.query(
      `SELECT id, slot_number, slot_status
       FROM parking_slots
       WHERE parking_site_id = $1 AND vehicle_category = $2
       ORDER BY id ASC`,
      [parkingSiteId, category]
    );

    const existing = existingRes.rows;

    // Add missing slots up to total
    for (let i = existing.length + 1; i <= total; i++) {
      const slotNumber = `${category}-${String(i).padStart(2, "0")}`;
      const isAvail = i <= desiredAvailable;
      await client.query(
        `INSERT INTO parking_slots (parking_site_id, slot_number, vehicle_category, slot_status, price_per_hour)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (parking_site_id, slot_number)
         DO UPDATE SET price_per_hour = EXCLUDED.price_per_hour, updated_at = CURRENT_TIMESTAMP`,
        [parkingSiteId, slotNumber, category, isAvail ? "AVAILABLE" : "OCCUPIED", hourlyRate]
      );
    }

    // Update hourly rate on existing slots
    if (existing.length > 0) {
      await client.query(
        `UPDATE parking_slots
         SET price_per_hour = $1, updated_at = CURRENT_TIMESTAMP
         WHERE parking_site_id = $2 AND vehicle_category = $3`,
        [hourlyRate, parkingSiteId, category]
      );
    }

    // Remove surplus AVAILABLE slots if total was reduced
    if (existing.length > total) {
      const surplus = existing.slice(total).filter((r) => r.slot_status === "AVAILABLE");
      if (surplus.length > 0) {
        await client.query(
          "DELETE FROM parking_slots WHERE id = ANY($1::int[])",
          [surplus.map((s) => s.id)]
        );
      }
    }
  }
}

function formatParkOwner(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    ownerName: row.owner_name,
    businessName: row.business_name,
    contactNumber: row.contact_number,
    email: row.email,
    verificationStatus: row.verification_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function createParkOwnerRouter({ pool, authenticateToken }) {
  const router = express.Router();

  router.use(authenticateToken);

  /**
   * GET /api/owners/me
   * Retrieve authenticated owner's park_owners profile.
   */
  router.get("/me", async (req, res) => {
    try {
      const uid = parseInt(req.user?.id, 10);
      if (!Number.isInteger(uid) || uid <= 0) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }
      const result = await pool.query("SELECT * FROM park_owners WHERE user_id = $1", [uid]);
      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: "Park owner profile not registered yet."
        });
      }
      return res.json({ success: true, owner: formatParkOwner(result.rows[0]) });
    } catch (err) {
      console.error("[Owner GET /me Error]:", err.message);
      return res.status(500).json({ success: false, error: "Internal server error." });
    }
  });

  /**
   * POST /api/owners/profile
   * Register or update authenticated user's park_owners business profile.
   */
  router.post("/profile", async (req, res) => {
    try {
      const uid = parseInt(req.user?.id, 10);
      if (!Number.isInteger(uid) || uid <= 0) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      const { ownerName, businessName, contactNumber, email } = req.body || {};
      const cleanOwnerName = typeof ownerName === "string" ? ownerName.trim() : "";
      const cleanBusinessName = typeof businessName === "string" ? businessName.trim() : "";
      const cleanContact = typeof contactNumber === "string" ? contactNumber.trim() : "";
      const cleanEmail = typeof email === "string" ? email.trim() : req.user.email || "";

      if (cleanOwnerName.length < 2 || cleanBusinessName.length < 2 || cleanContact.length < 7 || !cleanEmail) {
        return res.status(400).json({
          success: false,
          error: "ownerName, businessName, contactNumber, and email are required."
        });
      }

      const upsertRes = await pool.query(
        `INSERT INTO park_owners (user_id, owner_name, business_name, contact_number, email)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id)
         DO UPDATE SET
           owner_name = EXCLUDED.owner_name,
           business_name = EXCLUDED.business_name,
           contact_number = EXCLUDED.contact_number,
           email = EXCLUDED.email,
           updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [uid, cleanOwnerName, cleanBusinessName, cleanContact, cleanEmail]
      );

      // Link any existing parkings owned by this user_id to this park_owner_id
      await pool.query(
        "UPDATE parkings SET park_owner_id = $1 WHERE owner_id = $2 AND park_owner_id IS NULL",
        [upsertRes.rows[0].id, String(uid)]
      );

      return res.status(200).json({
        success: true,
        message: "Park owner profile saved successfully.",
        owner: formatParkOwner(upsertRes.rows[0])
      });
    } catch (err) {
      console.error("[Owner POST /profile Error]:", err.message);
      return res.status(500).json({ success: false, error: "Internal server error." });
    }
  });

  return router;
}

module.exports = {
  initParkOwnerAndSlotsSchema,
  resolveParkOwnerIdByUserId,
  syncParkingSlotsForSite,
  createParkOwnerRouter,
  formatParkOwner,
  normalizeParkingStatus,
  VALID_PARKING_STATUSES,
  VALID_VERIFICATION_STATUSES
};
