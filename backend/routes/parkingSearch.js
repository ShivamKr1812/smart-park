const express = require("express");
const { DEFAULT_VEHICLE_CATEGORIES } = require("./vehicles");

const AMENITY_CANONICAL = [
  "COVERED_PARKING",
  "CCTV",
  "EV_CHARGING",
  "VALET",
  "DISABLED_FRIENDLY"
];

const AMENITY_ALIASES = {
  COVERED: "COVERED_PARKING",
  COVERED_PARKING: "COVERED_PARKING",
  CCTV: "CCTV",
  CCTV_SURVEILLANCE: "CCTV",
  EV: "EV_CHARGING",
  EV_CHARGING: "EV_CHARGING",
  EV_CHARGING_PORTS: "EV_CHARGING",
  VALET: "VALET",
  VALET_SERVICE: "VALET",
  ACCESSIBLE: "DISABLED_FRIENDLY",
  DISABLED_FRIENDLY: "DISABLED_FRIENDLY"
};

const SLOT_KEY_BY_CATEGORY = {
  CAR: "Car",
  BIKE: "Bike",
  EV: "EV",
  TRUCK: "Truck"
};

const ALLOWED_SORTS = new Set([
  "distance",
  "price",
  "price_asc",
  "price_desc",
  "rating",
  "availability",
  "highest_availability"
]);

function parseOptionalTimestamp(raw, paramName) {
  if (raw === undefined || raw === null || raw === "") return { value: null };
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return { error: `Invalid ISO timestamp for '${paramName}'.` };
  }
  return { value: d };
}

/**
 * Configurable in-app routing provider (defaults to OSRM; never redirects to external apps).
 * Set ROUTING_PROVIDER=osrm (default) and optional OSRM_BASE_URL in .env.
 */
async function fetchRouteFromProvider(originLat, originLng, destLat, destLng) {
  const provider = (process.env.ROUTING_PROVIDER || "osrm").toLowerCase();
  const timeoutMs = parseInt(process.env.ROUTING_TIMEOUT_MS, 10) || 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === "osrm") {
      const baseUrl = process.env.OSRM_BASE_URL || "https://router.project-osrm.org";
      const url = `${baseUrl}/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Routing provider returned HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.code !== "Ok" || !Array.isArray(data.routes) || data.routes.length === 0) {
        throw new Error(data.message || "No drivable route found between origin and destination.");
      }
      const route = data.routes[0];
      const coords = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
      return {
        provider: "osrm",
        distanceKm: Math.round((Number(route.distance) / 1000) * 100) / 100,
        durationMinutes: Math.max(1, Math.round(Number(route.duration) / 60)),
        geometry: coords
      };
    }

    throw new Error(`Unsupported routing provider: ${provider}`);
  } finally {
    clearTimeout(timer);
  }
}

function validateCoordinates(latRaw, lngRaw) {
  const hasLat = latRaw !== undefined && latRaw !== "";
  const hasLng = lngRaw !== undefined && lngRaw !== "";
  if (!hasLat && !hasLng) {
    return { provided: false, latitude: null, longitude: null };
  }
  if (hasLat !== hasLng) {
    return { error: "Both latitude and longitude must be provided together." };
  }
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { error: "Invalid latitude. Must be a number between -90 and 90." };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { error: "Invalid longitude. Must be a number between -180 and 180." };
  }
  return { provided: true, latitude: lat, longitude: lng };
}

function normalizeAmenities(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { amenities: [] };
  }
  const items = Array.isArray(raw)
    ? raw
    : String(raw)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const normalized = [];
  for (const item of items) {
    const key = String(item).trim().toUpperCase().replace(/[\s-]+/g, "_");
    const canonical = AMENITY_ALIASES[key];
    if (!canonical) {
      return {
        error: `Invalid amenity '${item}'. Allowed values: ${AMENITY_CANONICAL.join(", ")}.`
      };
    }
    if (!normalized.includes(canonical)) {
      normalized.push(canonical);
    }
  }
  return { amenities: normalized };
}

function parseBooleanParam(raw, paramName) {
  if (raw === undefined || raw === "") return { value: false };
  const s = String(raw).trim().toLowerCase();
  if (s === "true" || s === "1") return { value: true };
  if (s === "false" || s === "0") return { value: false };
  return { error: `Invalid boolean value for '${paramName}'. Use true or false.` };
}

function parsePositiveInt(raw, defaultValue, maxValue, paramName) {
  if (raw === undefined || raw === "") return { value: defaultValue };
  if (!/^\d+$/.test(String(raw))) {
    return { error: `Invalid integer for '${paramName}'.` };
  }
  const num = parseInt(raw, 10);
  if (num < 1 || num > maxValue) {
    return { error: `'${paramName}' must be between 1 and ${maxValue}.` };
  }
  return { value: num };
}

function normalizeVehicleCategoryParam(raw) {
  if (raw === undefined || raw === "" || String(raw).toUpperCase() === "ALL") {
    return { value: null };
  }
  const upper = String(raw).trim().toUpperCase();
  if (!DEFAULT_VEHICLE_CATEGORIES.includes(upper)) {
    return {
      error: `Invalid vehicleType '${raw}'. Allowed values: ${DEFAULT_VEHICLE_CATEGORIES.join(", ")}.`
    };
  }
  return { value: upper };
}

/**
 * Configurable geocoding helper (backend-only; never exposes keys to frontend).
 * Supports GEOCODING_PROVIDER=nominatim (default) or google (with GEOCODING_API_KEY).
 */
async function geocodeForward(query) {
  const provider = (process.env.GEOCODING_PROVIDER || "nominatim").toLowerCase();
  if (provider === "google" && process.env.GEOCODING_API_KEY) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${encodeURIComponent(process.env.GEOCODING_API_KEY)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok || data.status === "REQUEST_DENIED") {
      throw new Error("Geocoding provider request failed.");
    }
    return (data.results || []).slice(0, 5).map((r) => ({
      displayName: r.formatted_address,
      latitude: r.geometry?.location?.lat,
      longitude: r.geometry?.location?.lng
    }));
  }

  const baseUrl = process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org";
  const url = `${baseUrl}/search?format=json&limit=5&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": process.env.GEOCODING_USER_AGENT || "ParkEaseAI/1.0" }
  });
  if (!res.ok) {
    throw new Error("Geocoding service unavailable.");
  }
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    displayName: r.display_name,
    latitude: Number(r.lat),
    longitude: Number(r.lon)
  }));
}

async function geocodeReverse(latitude, longitude) {
  const provider = (process.env.GEOCODING_PROVIDER || "nominatim").toLowerCase();
  if (provider === "google" && process.env.GEOCODING_API_KEY) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(process.env.GEOCODING_API_KEY)}`;
    const res = await fetch(url);
    const data = await res.json();
    const first = (data.results || [])[0];
    return {
      displayName: first?.formatted_address || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
      locality: first?.address_components?.[0]?.long_name || ""
    };
  }

  const baseUrl = process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org";
  const url = `${baseUrl}/reverse?format=json&lat=${latitude}&lon=${longitude}`;
  const res = await fetch(url, {
    headers: { "User-Agent": process.env.GEOCODING_USER_AGENT || "ParkEaseAI/1.0" }
  });
  if (!res.ok) {
    throw new Error("Reverse geocoding service unavailable.");
  }
  const data = await res.json();
  const addr = data.address || {};
  return {
    displayName: data.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
    locality: addr.suburb || addr.city || addr.town || addr.village || addr.county || ""
  };
}

/**
 * Extend existing parkings & bookings tables safely without creating duplicate tables.
 */
async function initParkingSearchSchema(client) {
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS amenities JSONB DEFAULT '[]'::jsonb;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS operating_hours VARCHAR(100) DEFAULT NULL;
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_parkings_lat_lng ON parkings (latitude, longitude);
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_parkings_amenities_gin ON parkings USING GIN (amenities);
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_bookings_parking_status ON bookings (parking_id, status);
  `);
}

function formatSearchParkingRow(row, selectedCategory, slotSummaryMap = null) {
  const rawSlots = typeof row.slots === "string" ? JSON.parse(row.slots) : row.slots;
  const legacySlots = Array.isArray(rawSlots) ? rawSlots : [];
  const rawPricing = typeof row.pricing === "string" ? JSON.parse(row.pricing) : row.pricing || {};
  const rawAmenities = typeof row.amenities === "string" ? JSON.parse(row.amenities) : row.amenities;
  const amenities = Array.isArray(rawAmenities) ? rawAmenities : [];

  const dbSlotsForSite = slotSummaryMap ? slotSummaryMap.get(row.id) : null;

  // Prefer live normalized parking_slots aggregation if rows exist, else fallback to JSONB slots
  const effectiveSlots =
    dbSlotsForSite && dbSlotsForSite.length > 0
      ? dbSlotsForSite.map((s) => ({
          type: SLOT_KEY_BY_CATEGORY[s.vehicle_category] || s.vehicle_category,
          total: Number(s.total_count),
          available: Number(s.available_count)
        }))
      : legacySlots;

  const supportedVehicles = [];
  for (const slot of effectiveSlots) {
    const upper = String(slot?.type || "").trim().toUpperCase();
    if (DEFAULT_VEHICLE_CATEGORIES.includes(upper) && !supportedVehicles.includes(upper)) {
      supportedVehicles.push(upper);
    }
  }

  let totalSlots = 0;
  let availableSlots = 0;
  if (selectedCategory) {
    const matched = effectiveSlots.find(
      (s) => String(s?.type || "").trim().toUpperCase() === selectedCategory
    );
    totalSlots = Math.max(0, Number(matched?.total || 0));
    availableSlots = Math.max(0, Math.min(totalSlots, Number(matched?.available || 0)));
  } else {
    for (const s of effectiveSlots) {
      const t = Math.max(0, Number(s?.total || 0));
      const a = Math.max(0, Math.min(t, Number(s?.available || 0)));
      totalSlots += t;
      availableSlots += a;
    }
  }

  const slotKey = selectedCategory ? SLOT_KEY_BY_CATEGORY[selectedCategory] : "Car";
  const dbSlotRate =
    selectedCategory && dbSlotsForSite
      ? dbSlotsForSite.find((s) => s.vehicle_category === selectedCategory)?.price_per_hour
      : null;

  const pricePerHour = Number(
    dbSlotRate ??
      rawPricing?.[slotKey]?.hourly ??
      rawPricing?.[selectedCategory]?.hourly ??
      row.price ??
      0
  );

  return {
    id: row.id,
    _id: String(row.id),
    name: row.title,
    title: row.title,
    description: row.description || null,
    address: row.location,
    location: row.location,
    city: row.city || null,
    state: row.state || null,
    pincode: row.pincode || null,
    phone: row.phone,
    ownerId: row.owner_id,
    parkOwnerId: row.park_owner_id || null,
    parkOwner: row.park_owner_id
      ? {
          id: row.park_owner_id,
          ownerName: row.po_owner_name || null,
          businessName: row.po_business_name || null,
          verificationStatus: row.po_verification_status || "PENDING"
        }
      : null,
    latitude: row.latitude !== null ? Number(row.latitude) : null,
    longitude: row.longitude !== null ? Number(row.longitude) : null,
    distanceKm:
      row.distance_km !== undefined && row.distance_km !== null
        ? Math.round(Number(row.distance_km) * 100) / 100
        : null,
    vehicleCategory: selectedCategory || null,
    pricePerHour,
    price: Number(row.price || pricePerHour),
    pricing: rawPricing,
    totalSlots,
    availableSlots,
    slots: effectiveSlots,
    supportedVehicles,
    amenities,
    hasEvCharging: amenities.includes("EV_CHARGING"),
    rating: Number(row.rating || 0),
    totalRatings: Number(row.total_ratings || 0),
    imageUrl: row.image_url || null,
    operatingHours: row.operating_hours || null,
    openingTime: row.opening_time || null,
    closingTime: row.closing_time || null,
    parkingStatus: row.parking_status || "ACTIVE",
    verificationStatus: row.verification_status || "NOT_SUBMITTED"
  };
}

/**
 * Aggregate live slot availability from normalized parking_slots + active/overlapping bookings.
 */
async function loadNormalizedSlotSummaries(pool, parkingIds, startTime = null, endTime = null) {
  const map = new Map();
  if (!Array.isArray(parkingIds) || parkingIds.length === 0) return map;

  const hasWindow = Boolean(startTime && endTime);
  const queryParams = [parkingIds];
  let overlapSql = "";
  if (hasWindow) {
    queryParams.push(startTime.toISOString(), endTime.toISOString());
    overlapSql = `AND NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.slot_id = ps.id
        AND b.exit_time IS NULL
        AND b.start_time IS NOT NULL
        AND b.end_time IS NOT NULL
        AND b.start_time < $3::timestamptz
        AND b.end_time > $2::timestamptz
    )`;
  }

  const res = await pool.query(
    `SELECT
       ps.parking_site_id,
       ps.vehicle_category,
       COUNT(*)::int AS total_count,
       COUNT(*) FILTER (
         WHERE ps.slot_status = 'AVAILABLE' ${overlapSql}
       )::int AS available_count,
       MIN(ps.price_per_hour) AS price_per_hour
     FROM parking_slots ps
     WHERE ps.parking_site_id = ANY($1::int[])
     GROUP BY ps.parking_site_id, ps.vehicle_category
     ORDER BY ps.parking_site_id ASC, ps.vehicle_category ASC`,
    queryParams
  );

  for (const row of res.rows) {
    if (!map.has(row.parking_site_id)) map.set(row.parking_site_id, []);
    map.get(row.parking_site_id).push(row);
  }
  return map;
}

function createParkingSearchRouter({ pool, authenticateToken }) {
  const router = express.Router();

  router.use(authenticateToken);

  /**
   * GET /api/parking/geocode?q=Sector+18+Noida
   * Configurable forward geocoding for manual place selection.
   */
  router.get("/geocode", async (req, res) => {
    try {
      const q = String(req.query.q || "").trim();
      if (q.length < 2 || q.length > 200) {
        return res.status(400).json({
          success: false,
          error: "Query 'q' must be between 2 and 200 characters."
        });
      }
      const results = await geocodeForward(q);
      return res.json({ success: true, count: results.length, data: results });
    } catch (err) {
      console.error("[Parking Geocode Error]:", err.message);
      return res.status(502).json({
        success: false,
        error: "Unable to resolve location using geocoding provider."
      });
    }
  });

  /**
   * GET /api/parking/reverse-geocode?latitude=28.57&longitude=77.32&accuracy=25
   */
  router.get("/reverse-geocode", async (req, res) => {
    try {
      const coords = validateCoordinates(req.query.latitude, req.query.longitude);
      if (!coords.provided || coords.error) {
        return res.status(400).json({
          success: false,
          error: coords.error || "latitude and longitude are required."
        });
      }

      const accuracyMeters =
        req.query.accuracy !== undefined && req.query.accuracy !== ""
          ? Number(req.query.accuracy)
          : null;
      if (accuracyMeters !== null && (!Number.isFinite(accuracyMeters) || accuracyMeters < 0)) {
        return res.status(400).json({ success: false, error: "Invalid accuracy parameter." });
      }

      const poorAccuracy = accuracyMeters !== null && accuracyMeters > 150;
      const resolved = await geocodeReverse(coords.latitude, coords.longitude);

      return res.json({
        success: true,
        location: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          ...resolved
        },
        locationQuality: {
          accuracyMeters,
          poorAccuracy,
          warning: poorAccuracy
            ? `GPS accuracy is low (${Math.round(accuracyMeters)}m). Consider retrying location detection or choosing location manually.`
            : null
        }
      });
    } catch (err) {
      console.error("[Parking Reverse Geocode Error]:", err.message);
      return res.status(502).json({
        success: false,
        error: "Unable to reverse geocode coordinates."
      });
    }
  });

  /**
   * Shared unified search handler used by both GET /api/parking/search and GET /api/parking/nearby
   */
  async function handleParkingSearch(req, res, { requireCoords = false } = {}) {
    try {
      const userId = parseInt(req.user?.id, 10);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(401).json({ success: false, error: "Invalid authenticated user." });
      }

      // 1. Validate GPS coordinates
      const coords = validateCoordinates(req.query.latitude, req.query.longitude);
      if (coords.error) {
        return res.status(400).json({ success: false, error: coords.error });
      }
      if (requireCoords && !coords.provided) {
        return res.status(400).json({
          success: false,
          error: "latitude and longitude are required for nearby parking search."
        });
      }

      let accuracyMeters = null;
      if (req.query.accuracy !== undefined && req.query.accuracy !== "") {
        accuracyMeters = Number(req.query.accuracy);
        if (!Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
          return res.status(400).json({ success: false, error: "Invalid accuracy value." });
        }
      }
      const poorAccuracy = accuracyMeters !== null && accuracyMeters > 150;

      // Optional booking window for live time-conflict availability checks
      const startParam = parseOptionalTimestamp(req.query.startTime, "startTime");
      if (startParam.error) return res.status(400).json({ success: false, error: startParam.error });
      const endParam = parseOptionalTimestamp(req.query.endTime, "endTime");
      if (endParam.error) return res.status(400).json({ success: false, error: endParam.error });
      if ((startParam.value && !endParam.value) || (!startParam.value && endParam.value)) {
        return res.status(400).json({
          success: false,
          error: "Both startTime and endTime must be provided together."
        });
      }
      if (startParam.value && endParam.value && endParam.value <= startParam.value) {
        return res.status(400).json({
          success: false,
          error: "endTime must be after startTime."
        });
      }

      // 2. Validate radius (km)
      let radiusKm = null;
      if (coords.provided) {
        radiusKm =
          req.query.radius !== undefined && req.query.radius !== ""
            ? Number(req.query.radius)
            : 10;
        if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 500) {
          return res.status(400).json({
            success: false,
            error: "Invalid radius. Must be between 0 (exclusive) and 500 km."
          });
        }
      } else if (req.query.radius !== undefined && req.query.radius !== "") {
        return res.status(400).json({
          success: false,
          error: "latitude and longitude are required when radius is specified."
        });
      }

      // 3. Validate vehicleType & vehicleId + derive user's registered fleet context
      const catParam = normalizeVehicleCategoryParam(req.query.vehicleType);
      if (catParam.error) {
        return res.status(400).json({ success: false, error: catParam.error });
      }

      const userVehiclesRes = await pool.query(
        `SELECT id, vehicle_type, brand, model, registration_number, fuel_type
         FROM vehicles
         WHERE user_id = $1
         ORDER BY created_at ASC, id ASC`,
        [userId]
      );
      const userVehicles = userVehiclesRes.rows;
      const hasRegisteredVehicles = userVehicles.length > 0;
      const derivedCategories = hasRegisteredVehicles
        ? DEFAULT_VEHICLE_CATEGORIES.filter((cat) =>
            userVehicles.some((v) => v.vehicle_type === cat)
          )
        : [...DEFAULT_VEHICLE_CATEGORIES];

      let selectedVehicle = null;
      let effectiveCategory = catParam.value;

      if (req.query.vehicleId !== undefined && req.query.vehicleId !== "") {
        if (!/^\d+$/.test(String(req.query.vehicleId))) {
          return res.status(400).json({ success: false, error: "Invalid vehicleId." });
        }
        const vid = parseInt(req.query.vehicleId, 10);
        const owned = userVehicles.find((v) => v.id === vid);
        if (!owned) {
          return res.status(404).json({
            success: false,
            error: "Selected vehicle not found for this user."
          });
        }
        if (effectiveCategory && effectiveCategory !== owned.vehicle_type) {
          return res.status(400).json({
            success: false,
            error: `Selected vehicle (${owned.brand} ${owned.model}) belongs to category ${owned.vehicle_type}, not ${effectiveCategory}.`
          });
        }
        effectiveCategory = owned.vehicle_type;
        selectedVehicle = {
          id: owned.id,
          brand: owned.brand,
          model: owned.model,
          vehicleType: owned.vehicle_type,
          registrationNumber: owned.registration_number,
          fuelType: owned.fuel_type
        };
      }

      // 4. Validate maxPrice, availableOnly, evCharging, amenities, search query, sortBy, pagination
      let maxPrice = null;
      if (req.query.maxPrice !== undefined && req.query.maxPrice !== "") {
        maxPrice = Number(req.query.maxPrice);
        if (!Number.isFinite(maxPrice) || maxPrice < 0) {
          return res.status(400).json({
            success: false,
            error: "Invalid maxPrice. Must be a non-negative number."
          });
        }
      }

      const availParam = parseBooleanParam(req.query.availableOnly, "availableOnly");
      if (availParam.error) {
        return res.status(400).json({ success: false, error: availParam.error });
      }
      const availableOnly = availParam.value;

      const evChargingParam = parseBooleanParam(req.query.evCharging, "evCharging");
      if (evChargingParam.error) {
        return res.status(400).json({ success: false, error: evChargingParam.error });
      }

      const amenitiesParam = normalizeAmenities(req.query.amenities);
      if (amenitiesParam.error) {
        return res.status(400).json({ success: false, error: amenitiesParam.error });
      }
      const amenities = [...amenitiesParam.amenities];
      if (evChargingParam.value && !amenities.includes("EV_CHARGING")) {
        amenities.push("EV_CHARGING");
      }

      const searchName =
        req.query.q !== undefined
          ? String(req.query.q).trim()
          : req.query.name !== undefined
          ? String(req.query.name).trim()
          : "";

      let sortBy = req.query.sortBy ? String(req.query.sortBy).trim().toLowerCase() : null;
      if (sortBy && !ALLOWED_SORTS.has(sortBy)) {
        return res.status(400).json({
          success: false,
          error: `Invalid sortBy '${sortBy}'. Allowed values: ${Array.from(ALLOWED_SORTS).join(", ")}.`
        });
      }
      if (sortBy === "distance" && !coords.provided) {
        return res.status(400).json({
          success: false,
          error: "latitude and longitude are required when sorting by distance."
        });
      }
      if (!sortBy) {
        sortBy = coords.provided ? "distance" : "price_asc";
      }

      const pageParam = parsePositiveInt(req.query.page, 1, 10000, "page");
      if (pageParam.error) {
        return res.status(400).json({ success: false, error: pageParam.error });
      }
      const limitParam = parsePositiveInt(req.query.limit, 10, 100, "limit");
      if (limitParam.error) {
        return res.status(400).json({ success: false, error: limitParam.error });
      }
      const page = pageParam.value;
      const limit = limitParam.value;
      const offset = (page - 1) * limit;

      // 5. Build parameterized SQL query (separate params for COUNT vs DATA so no unused params exist)
      const whereParams = [];
      const addWhereParam = (val) => {
        whereParams.push(val);
        return `$${whereParams.length}`;
      };

      const whereClauses = [
        "COALESCE(p.parking_status, 'ACTIVE') = 'ACTIVE'",
        "COALESCE(p.verification_status, 'NOT_SUBMITTED') = 'APPROVED'"
      ];
      const rateSlotKey = effectiveCategory ? SLOT_KEY_BY_CATEGORY[effectiveCategory] : "Car";

      // Distance expression (Haversine in km) when coordinates provided
      let distanceSelectExpr = "NULL::double precision AS distance_km";
      let distanceFormulaExpr = null;
      if (coords.provided) {
        const latParam = addWhereParam(coords.latitude);
        const lngParam = addWhereParam(coords.longitude);
        const radiusParam = addWhereParam(radiusKm);
        distanceFormulaExpr = `(6371.0 * acos(LEAST(1.0, GREATEST(-1.0,
          cos(radians(${latParam}::double precision)) * cos(radians(p.latitude)) * cos(radians(p.longitude) - radians(${lngParam}::double precision)) +
          sin(radians(${latParam}::double precision)) * sin(radians(p.latitude))
        ))))`;
        distanceSelectExpr = `${distanceFormulaExpr} AS distance_km`;
        whereClauses.push("p.latitude IS NOT NULL AND p.longitude IS NOT NULL");
        whereClauses.push(`${distanceFormulaExpr} <= ${radiusParam}::double precision`);
      }

      if (searchName) {
        const nameParam = addWhereParam(`%${searchName}%`);
        whereClauses.push(
          `(p.title ILIKE ${nameParam} OR p.location ILIKE ${nameParam} OR COALESCE(p.city, '') ILIKE ${nameParam})`
        );
      }

      if (effectiveCategory) {
        const catParamSql = addWhereParam(effectiveCategory);
        if (availableOnly) {
          whereClauses.push(
            `(
              EXISTS (
                SELECT 1 FROM parking_slots ps
                WHERE ps.parking_site_id = p.id
                  AND ps.vehicle_category = ${catParamSql}::text
                  AND ps.slot_status = 'AVAILABLE'
              )
              OR (
                NOT EXISTS (SELECT 1 FROM parking_slots ps2 WHERE ps2.parking_site_id = p.id)
                AND EXISTS (
                  SELECT 1 FROM jsonb_array_elements(COALESCE(p.slots, '[]'::jsonb)) AS s
                  WHERE UPPER(COALESCE(s ->> 'type', '')) = ${catParamSql}::text
                    AND COALESCE((s ->> 'available')::int, 0) > 0
                    AND COALESCE((s ->> 'total')::int, 0) > 0
                )
              )
            )`
          );
        } else {
          whereClauses.push(
            `(
              EXISTS (
                SELECT 1 FROM parking_slots ps
                WHERE ps.parking_site_id = p.id
                  AND ps.vehicle_category = ${catParamSql}::text
              )
              OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(COALESCE(p.slots, '[]'::jsonb)) AS s
                WHERE UPPER(COALESCE(s ->> 'type', '')) = ${catParamSql}::text
                  AND COALESCE((s ->> 'total')::int, 0) > 0
              )
            )`
          );
        }
      } else if (availableOnly) {
        whereClauses.push(
          `(
            EXISTS (
              SELECT 1 FROM parking_slots ps
              WHERE ps.parking_site_id = p.id AND ps.slot_status = 'AVAILABLE'
            )
            OR (
              NOT EXISTS (SELECT 1 FROM parking_slots ps2 WHERE ps2.parking_site_id = p.id)
              AND EXISTS (
                SELECT 1 FROM jsonb_array_elements(COALESCE(p.slots, '[]'::jsonb)) AS s
                WHERE COALESCE((s ->> 'available')::int, 0) > 0
                  AND COALESCE((s ->> 'total')::int, 0) > 0
              )
            )
          )`
        );
      }

      let whereRateKeyParam = null;
      if (maxPrice !== null) {
        whereRateKeyParam = addWhereParam(rateSlotKey);
        const maxPriceParam = addWhereParam(maxPrice);
        const whereHourlyRateExpr = `COALESCE((p.pricing -> ${whereRateKeyParam}::text ->> 'hourly')::numeric, p.price, 0)`;
        whereClauses.push(`${whereHourlyRateExpr} <= ${maxPriceParam}::numeric`);
      }

      if (amenities.length > 0) {
        const amenitiesParamSql = addWhereParam(JSON.stringify(amenities));
        whereClauses.push(`COALESCE(p.amenities, '[]'::jsonb) @> ${amenitiesParamSql}::jsonb`);
      }

      const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

      const countSql = `SELECT COUNT(*)::int AS total FROM parkings p ${whereSql}`;
      const countRes = await pool.query(countSql, whereParams);
      const total = countRes.rows[0].total;

      const dataParams = [...whereParams];
      const addDataParam = (val) => {
        dataParams.push(val);
        return `$${dataParams.length}`;
      };

      let orderBySql = "p.id ASC";
      if (sortBy === "distance" && coords.provided) {
        orderBySql = "distance_km ASC, p.id ASC";
      } else if (sortBy === "price" || sortBy === "price_asc" || sortBy === "price_desc") {
        const orderRateKeyParam = whereRateKeyParam || addDataParam(rateSlotKey);
        const orderHourlyExpr = `COALESCE((p.pricing -> ${orderRateKeyParam}::text ->> 'hourly')::numeric, p.price, 0)`;
        orderBySql =
          sortBy === "price_desc" ? `${orderHourlyExpr} DESC, p.id ASC` : `${orderHourlyExpr} ASC, p.id ASC`;
      } else if (sortBy === "rating") {
        orderBySql = "p.rating DESC NULLS LAST, p.id ASC";
      } else if (sortBy === "availability" || sortBy === "highest_availability") {
        if (effectiveCategory) {
          const availCatParam = addDataParam(effectiveCategory);
          orderBySql = `(
            COALESCE(
              (SELECT COUNT(*) FROM parking_slots ps WHERE ps.parking_site_id = p.id AND ps.vehicle_category = ${availCatParam}::text AND ps.slot_status = 'AVAILABLE'),
              (SELECT COALESCE(SUM((s ->> 'available')::int), 0) FROM jsonb_array_elements(COALESCE(p.slots, '[]'::jsonb)) s WHERE UPPER(COALESCE(s ->> 'type', '')) = ${availCatParam}::text)
            )
          ) DESC, p.id ASC`;
        } else {
          orderBySql = `(
            COALESCE(
              NULLIF((SELECT COUNT(*) FROM parking_slots ps WHERE ps.parking_site_id = p.id AND ps.slot_status = 'AVAILABLE'), 0),
              (SELECT COALESCE(SUM((s ->> 'available')::int), 0) FROM jsonb_array_elements(COALESCE(p.slots, '[]'::jsonb)) s)
            )
          ) DESC, p.id ASC`;
        }
      }

      const limitParamSql = addDataParam(limit);
      const offsetParamSql = addDataParam(offset);

      const dataSql = `
        SELECT p.*,
               po.owner_name AS po_owner_name,
               po.business_name AS po_business_name,
               po.verification_status AS po_verification_status,
               ${distanceSelectExpr}
        FROM parkings p
        LEFT JOIN park_owners po ON po.id = p.park_owner_id
        ${whereSql}
        ORDER BY ${orderBySql}
        LIMIT ${limitParamSql}::int OFFSET ${offsetParamSql}::int
      `;
      const dataRes = await pool.query(dataSql, dataParams);

      const siteIds = dataRes.rows.map((r) => r.id);
      const slotSummaryMap = await loadNormalizedSlotSummaries(
        pool,
        siteIds,
        startParam.value,
        endParam.value
      );
      const formatted = dataRes.rows.map((row) =>
        formatSearchParkingRow(row, effectiveCategory, slotSummaryMap)
      );

      return res.json({
        success: true,
        count: formatted.length,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        },
        searchLocation: coords.provided
          ? {
              latitude: coords.latitude,
              longitude: coords.longitude,
              radiusKm,
              accuracy: accuracyMeters,
              accuracyMeters,
              poorAccuracy,
              warning: poorAccuracy
                ? `GPS accuracy is poor (${Math.round(accuracyMeters)}m). Consider retrying location detection.`
                : null
            }
          : null,
        filters: {
          q: searchName || null,
          vehicleType: effectiveCategory,
          vehicleId: selectedVehicle ? selectedVehicle.id : null,
          maxPrice,
          availableOnly,
          amenities,
          sortBy
        },
        vehicleContext: {
          hasRegisteredVehicles,
          categories: derivedCategories,
          selectedVehicle
        },
        data: formatted
      });
    } catch (err) {
      console.error("[Parking Search Error]:", err.message);
      return res.status(500).json({ success: false, error: "Internal server error." });
    }
  }

  /**
   * GET /api/parking/search
   * GET /api/parking/nearby
   */
  router.get("/search", (req, res) => handleParkingSearch(req, res, { requireCoords: false }));
  router.get("/nearby", (req, res) => handleParkingSearch(req, res, { requireCoords: false }));

  /**
   * GET /api/parking/:id/availability?vehicleType=CAR&startTime=...&endTime=...
   */
  router.get("/:id/availability", async (req, res) => {
    try {
      if (!/^\d+$/.test(String(req.params.id || ""))) {
        return res.status(400).json({ success: false, error: "Invalid parking site ID." });
      }
      const siteId = parseInt(req.params.id, 10);

      const catParam = normalizeVehicleCategoryParam(req.query.vehicleType);
      if (catParam.error) {
        return res.status(400).json({ success: false, error: catParam.error });
      }

      const startParam = parseOptionalTimestamp(req.query.startTime, "startTime");
      if (startParam.error) return res.status(400).json({ success: false, error: startParam.error });
      const endParam = parseOptionalTimestamp(req.query.endTime, "endTime");
      if (endParam.error) return res.status(400).json({ success: false, error: endParam.error });
      if ((startParam.value && !endParam.value) || (!startParam.value && endParam.value)) {
        return res.status(400).json({
          success: false,
          error: "Both startTime and endTime must be provided together."
        });
      }

      const siteRes = await pool.query("SELECT * FROM parkings WHERE id = $1", [siteId]);
      if (siteRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Parking site not found." });
      }

      const slotSummaryMap = await loadNormalizedSlotSummaries(
        pool,
        [siteId],
        startParam.value,
        endParam.value
      );
      const formatted = formatSearchParkingRow(siteRes.rows[0], catParam.value, slotSummaryMap);

      return res.json({
        success: true,
        parkingSiteId: siteId,
        vehicleCategory: catParam.value,
        totalSlots: formatted.totalSlots,
        availableSlots: formatted.availableSlots,
        isFull: formatted.availableSlots <= 0,
        slots: formatted.slots
      });
    } catch (err) {
      console.error("[Parking Availability Error]:", err.message);
      return res.status(500).json({ success: false, error: "Internal server error." });
    }
  });

  /**
   * GET /api/parking/:id/pricing
   */
  router.get("/:id/pricing", async (req, res) => {
    try {
      if (!/^\d+$/.test(String(req.params.id || ""))) {
        return res.status(400).json({ success: false, error: "Invalid parking site ID." });
      }
      const siteId = parseInt(req.params.id, 10);
      const siteRes = await pool.query("SELECT * FROM parkings WHERE id = $1", [siteId]);
      if (siteRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Parking site not found." });
      }

      const site = siteRes.rows[0];
      const rawPricing = typeof site.pricing === "string" ? JSON.parse(site.pricing) : site.pricing || {};
      const slotRatesRes = await pool.query(
        `SELECT vehicle_category, MIN(price_per_hour) AS price_per_hour
         FROM parking_slots
         WHERE parking_site_id = $1 AND price_per_hour IS NOT NULL
         GROUP BY vehicle_category`,
        [siteId]
      );

      const categoryPricing = {};
      for (const cat of DEFAULT_VEHICLE_CATEGORIES) {
        const slotKey = SLOT_KEY_BY_CATEGORY[cat];
        const dbRow = slotRatesRes.rows.find((r) => r.vehicle_category === cat);
        const baseObj = rawPricing[slotKey] || rawPricing[cat] || {};
        const hourly = Number(dbRow?.price_per_hour ?? baseObj.hourly ?? site.price ?? 0);
        const daily = Number(baseObj.daily ?? hourly * 6);
        categoryPricing[cat] = { hourly, daily };
      }

      return res.json({
        success: true,
        parkingSiteId: siteId,
        pricing: categoryPricing
      });
    } catch (err) {
      console.error("[Parking Pricing Error]:", err.message);
      return res.status(500).json({ success: false, error: "Internal server error." });
    }
  });

  /**
   * GET /api/parking/:id/directions?originLat=...&originLng=...
   * Returns polyline route coordinates, distanceKm, durationMinutes from configurable provider.
   */
  router.get("/:id/directions", async (req, res) => {
    try {
      if (!/^\d+$/.test(String(req.params.id || ""))) {
        return res.status(400).json({ success: false, error: "Invalid parking site ID." });
      }
      const siteId = parseInt(req.params.id, 10);

      const origin = validateCoordinates(req.query.originLat, req.query.originLng);
      if (!origin.provided || origin.error) {
        return res.status(400).json({
          success: false,
          error: origin.error || "originLat and originLng are required."
        });
      }

      const siteRes = await pool.query(
        "SELECT id, title, location, latitude, longitude FROM parkings WHERE id = $1",
        [siteId]
      );
      if (siteRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Parking site not found." });
      }

      const site = siteRes.rows[0];
      if (site.latitude === null || site.longitude === null) {
        return res.status(400).json({
          success: false,
          error: "Destination parking site does not have valid coordinates configured."
        });
      }

      const route = await fetchRouteFromProvider(
        origin.latitude,
        origin.longitude,
        Number(site.latitude),
        Number(site.longitude)
      );

      return res.json({
        success: true,
        destination: {
          id: site.id,
          name: site.title,
          address: site.location,
          latitude: Number(site.latitude),
          longitude: Number(site.longitude)
        },
        origin: {
          latitude: origin.latitude,
          longitude: origin.longitude
        },
        ...route
      });
    } catch (err) {
      console.error("[Parking Directions Error]:", err.message);
      return res.status(502).json({
        success: false,
        error: "Unable to calculate route from routing service right now. Parking results remain available."
      });
    }
  });

  /**
   * GET /api/parking/:id
   * Full parking site details (registered AFTER /search, /nearby, /geocode, /reverse-geocode).
   */
  router.get("/:id", async (req, res) => {
    try {
      if (!/^\d+$/.test(String(req.params.id || ""))) {
        return res.status(400).json({ success: false, error: "Invalid parking site ID." });
      }
      const siteId = parseInt(req.params.id, 10);

      const siteRes = await pool.query(
        `SELECT p.*,
                po.owner_name AS po_owner_name,
                po.business_name AS po_business_name,
                po.verification_status AS po_verification_status
         FROM parkings p
         LEFT JOIN park_owners po ON po.id = p.park_owner_id
         WHERE p.id = $1`,
        [siteId]
      );
      if (siteRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Parking site not found." });
      }

      const catParam = normalizeVehicleCategoryParam(req.query.vehicleType);
      if (catParam.error) {
        return res.status(400).json({ success: false, error: catParam.error });
      }

      const slotSummaryMap = await loadNormalizedSlotSummaries(pool, [siteId]);
      const formatted = formatSearchParkingRow(siteRes.rows[0], catParam.value, slotSummaryMap);

      const individualSlotsRes = await pool.query(
        `SELECT id, slot_number, vehicle_category, slot_status, price_per_hour
         FROM parking_slots
         WHERE parking_site_id = $1
         ORDER BY vehicle_category ASC, slot_number ASC`,
        [siteId]
      );

      return res.json({
        success: true,
        data: {
          ...formatted,
          individualSlots: individualSlotsRes.rows.map((s) => ({
            id: s.id,
            slotNumber: s.slot_number,
            vehicleCategory: s.vehicle_category,
            slotStatus: s.slot_status,
            pricePerHour: s.price_per_hour !== null ? Number(s.price_per_hour) : null
          }))
        }
      });
    } catch (err) {
      console.error("[Parking Detail Error]:", err.message);
      return res.status(500).json({ success: false, error: "Internal server error." });
    }
  });

  return router;
}

module.exports = {
  initParkingSearchSchema,
  createParkingSearchRouter,
  normalizeAmenities,
  validateCoordinates,
  AMENITY_CANONICAL
};
