const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");
const { initVehiclesSchema, createVehicleRouter } = require("./routes/vehicles");
const {
  initParkingSearchSchema,
  createParkingSearchRouter,
  normalizeAmenities
} = require("./routes/parkingSearch");
const {
  initParkOwnerAndSlotsSchema,
  resolveParkOwnerIdByUserId,
  syncParkingSlotsForSite,
  createParkOwnerRouter,
  normalizeParkingStatus
} = require("./routes/parkingOwners");
const { createAiMonitoringRouter } = require("./routes/aiMonitoring");
const {
  initPropertyVerificationSchema,
  createOwnerVerificationRouter,
  createOwnerAccountPortfolioRouter,
  createAdminVerificationRouter
} = require("./routes/propertyVerification");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "smartpark-super-secret-key-9988";

// Security headers and compression
app.use(helmet({
  crossOriginResourcePolicy: false // Allows static uploads access from other origins
}));
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Anti-DDoS Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // Limit each IP to 200 requests per window
  message: { error: "Too many requests from this coordinates. Try again later." }
});
app.use(limiter);

// Strict CORS Origins Mapping
const allowedOrigins = [
  process.env.CLIENT_URL,
  "http://localhost:3000",
  "http://localhost:3001"
].filter(Boolean);

app.use(cors({
  origin: function(origin, callback) {
    if (!origin) return callback(null, true);
    const isAllowed = allowedOrigins.includes(origin) || origin.startsWith("http://localhost:") || origin.endsWith(".vercel.app");
    if (isAllowed) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS parameters'));
    }
  },
  credentials: true
}));

// Database configuration (Mock fallback disabled for now — PostgreSQL required)
const ENABLE_MOCK_FALLBACK = false;
let usePostgres = false;

const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/parkeasi_ai";
let poolConfig = {
  connectionString: databaseUrl,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: 10
};

try {
  const parsedUrl = new URL(databaseUrl);
  const isLocalHost = parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1";
  const requiresSsl = parsedUrl.searchParams.get("sslmode") === "require" || !isLocalHost;
  if (requiresSsl) {
    poolConfig.ssl = { rejectUnauthorized: false };
  }
} catch (err) {
  console.warn("Could not parse DATABASE_URL for SSL detection:", err.message);
}

const pool = new Pool(poolConfig);

pool.on("error", (err) => {
  console.error("Unexpected database pool error:", err.message);
});

// Test connection and build/migrate PostgreSQL tables
const initDb = async () => {
  let client;
  try {
    client = await pool.connect();
    console.log("Connected to PostgreSQL database successfully.");

    // Create/Verify Users Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100),
        email VARCHAR(150),
        password VARCHAR(255),
        phone VARCHAR(20),
        role VARCHAR(20) DEFAULT 'parker',
        wallet DECIMAL(10,2) DEFAULT 450.00,
        vehicles JSONB DEFAULT '[]'::jsonb
      );
    `);

    // Run schema migrations for existing tables
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet DECIMAL(10,2) DEFAULT 450.00;
    `);
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS vehicles JSONB DEFAULT '[]'::jsonb;
    `);
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT false;
    `);

    // Create/Verify OTP Verifications Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS otp_verifications (
        id SERIAL PRIMARY KEY,
        phone VARCHAR(15) NOT NULL,
        otp_hash VARCHAR(255) NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        attempts INTEGER DEFAULT 0,
        verified BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create/Verify Parkings Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS parkings (
        id SERIAL PRIMARY KEY,
        title VARCHAR(150),
        location VARCHAR(255),
        price DECIMAL(10,2),
        phone VARCHAR(20),
        owner_id VARCHAR(100),
        rating DECIMAL(3,2) DEFAULT 0,
        total_ratings INTEGER DEFAULT 0,
        slots JSONB,
        pricing JSONB DEFAULT '{"Car": {"hourly": 50, "daily": 300}, "Bike": {"hourly": 20, "daily": 100}, "EV": {"hourly": 60, "daily": 400}, "Truck": {"hourly": 100, "daily": 700}}'::jsonb
      );
    `);

    // Run pricing migration
    await client.query(`
      ALTER TABLE parkings ADD COLUMN IF NOT EXISTS pricing JSONB DEFAULT '{"Car": {"hourly": 50, "daily": 300}, "Bike": {"hourly": 20, "daily": 100}, "EV": {"hourly": 60, "daily": 400}, "Truck": {"hourly": 100, "daily": 700}}'::jsonb;
    `);

    // Create/Verify Bookings Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(100),
        parking_id VARCHAR(100),
        parking_name VARCHAR(150),
        location VARCHAR(255),
        vehicle_type VARCHAR(50),
        price DECIMAL(10,2),
        date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        status VARCHAR(50) DEFAULT 'Completed',
        entry_time TIMESTAMP DEFAULT NULL,
        exit_time TIMESTAMP DEFAULT NULL,
        verification_token VARCHAR(255) DEFAULT NULL,
        vehicle_no VARCHAR(50) DEFAULT NULL
      );
    `);

    // Run bookings migrations
    await client.query(`
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS entry_time TIMESTAMP DEFAULT NULL;
    `);
    await client.query(`
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS exit_time TIMESTAMP DEFAULT NULL;
    `);
    await client.query(`
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS verification_token VARCHAR(255) DEFAULT NULL;
    `);
    await client.query(`
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS vehicle_no VARCHAR(50) DEFAULT NULL;
    `);

    // Create/Verify Relational Vehicles Table & Indexes
    await initVehiclesSchema(client);

    // Extend parkings & bookings tables for location-based search, amenities & indexes
    await initParkingSearchSchema(client);

    // Create/Verify Park Owners, Normalized Parking Slots, and Booking Slot Links
    await initParkOwnerAndSlotsSchema(client);

    // Create/Verify Property Ownership Verification Schema & Private Upload Dir
    await initPropertyVerificationSchema(client);

    console.log("PostgreSQL schemas verified successfully.");
    usePostgres = true;
  } catch (err) {
    console.error("PostgreSQL connection failed:", err.message);
    if (ENABLE_MOCK_FALLBACK) {
      console.warn("FALLBACK: Launching server using local JSON database mock (db.json).");
      usePostgres = false;
    } else {
      console.error("Mock database fallback is disabled. Fix PostgreSQL connection and restart.");
      throw err;
    }
  } finally {
    if (client) client.release();
  }
};

// ==========================================
// LOCAL JSON DATABASE MOCK FALLBACK LAYER
// ==========================================
const DB_FILE = path.join(__dirname, "db.json");

function readDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, "utf8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Error reading db.json:", err);
  }
  return { users: [], parkings: [], bookings: [] };
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Error writing db.json:", err);
  }
}

function generateId() {
  return Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

class DocumentInstance {
  constructor(collectionName, data) {
    Object.assign(this, data);
    Object.defineProperty(this, "_collectionName", { value: collectionName, enumerable: false });
  }

  async save() {
    const db = readDB();
    const collection = db[this._collectionName] || [];
    const index = collection.findIndex(item => item._id === this._id);
    const updatedData = { ...this };
    
    if (index >= 0) {
      collection[index] = updatedData;
    } else {
      collection.push(updatedData);
    }
    
    db[this._collectionName] = collection;
    writeDB(db);
    return this;
  }
}

class MockModel {
  constructor(name) {
    this.name = name;
    this.collectionName = name.toLowerCase() + "s";
  }

  async create(data) {
    const db = readDB();
    const collection = db[this.collectionName] || [];
    const newDoc = {
      _id: generateId(),
      wallet: 450.00,
      vehicles: [],
      ...data
    };
    if (this.name === "Parking" && !newDoc.pricing) {
      newDoc.pricing = {
        "Car": { "hourly": 50, "daily": 300 },
        "Bike": { "hourly": 20, "daily": 100 },
        "EV": { "hourly": 60, "daily": 400 },
        "Truck": { "hourly": 100, "daily": 700 }
      };
    }
    if (this.name === "Booking") {
      if (!newDoc.date) newDoc.date = new Date().toISOString();
      if (!newDoc.status) newDoc.status = "Completed";
      if (!newDoc.verification_token) {
        newDoc.verification_token = "TOKEN-" + Math.floor(100000 + Math.random() * 900000) + "-" + Date.now();
      }
      if (!newDoc.entry_time) newDoc.entry_time = null;
      if (!newDoc.exit_time) newDoc.exit_time = null;
    }
    collection.push(newDoc);
    db[this.collectionName] = collection;
    writeDB(db);
    return new DocumentInstance(this.collectionName, newDoc);
  }

  find(query = {}) {
    const db = readDB();
    const collection = db[this.collectionName] || [];
    
    let results = collection.filter(item => {
      for (const key in query) {
        if (query[key] !== undefined && item[key] !== query[key]) {
          return false;
        }
      }
      return true;
    }).map(item => new DocumentInstance(this.collectionName, clone(item)));

    const thenable = {
      then: (onFulfilled, onRejected) => {
        return Promise.resolve(results).then(onFulfilled, onRejected);
      },
      sort: (sortObj) => {
        const sortKey = Object.keys(sortObj)[0];
        const sortOrder = sortObj[sortKey];
        const sortedResults = results.slice().sort((a, b) => {
          const valA = a[sortKey];
          const valB = b[sortKey];
          if (valA < valB) return sortOrder === -1 ? 1 : -1;
          if (valA > valB) return sortOrder === -1 ? -1 : 1;
          return 0;
        });
        return Promise.resolve(sortedResults);
      }
    };
    return thenable;
  }

  async findOne(query) {
    const db = readDB();
    const collection = db[this.collectionName] || [];
    const match = collection.find(item => {
      for (const key in query) {
        if (query[key] !== undefined && item[key] !== query[key]) {
          return false;
        }
      }
      return true;
    });
    return match ? new DocumentInstance(this.collectionName, clone(match)) : null;
  }

  async findById(id) {
    const db = readDB();
    const collection = db[this.collectionName] || [];
    const match = collection.find(item => item._id === id);
    return match ? new DocumentInstance(this.collectionName, clone(match)) : null;
  }

  async findByIdAndUpdate(id, updateData, options = {}) {
    const db = readDB();
    const collection = db[this.collectionName] || [];
    const index = collection.findIndex(item => item._id === id);
    if (index === -1) return null;
    
    collection[index] = {
      ...collection[index],
      ...updateData
    };
    db[this.collectionName] = collection;
    writeDB(db);
    return new DocumentInstance(this.collectionName, clone(collection[index]));
  }

  async findByIdAndDelete(id) {
    const db = readDB();
    const collection = db[this.collectionName] || [];
    const index = collection.findIndex(item => item._id === id);
    if (index === -1) return null;
    
    const deleted = collection.splice(index, 1)[0];
    db[this.collectionName] = collection;
    writeDB(db);
    return new DocumentInstance(this.collectionName, clone(deleted));
  }
}

const UserMock = new MockModel("User");
const ParkingMock = new MockModel("Parking");
const BookingMock = new MockModel("Booking");


// ==========================================
// POSTGRESQL DATA MAPPERS
// ==========================================
function formatUser(row) {
  if (!row) return null;
  return {
    _id: row.id.toString(),
    name: row.name,
    email: row.email,
    phone: row.phone,
    phoneVerified: Boolean(row.phone_verified),
    role: row.role,
    wallet: Number(row.wallet || 0),
    vehicles: typeof row.vehicles === 'string' ? JSON.parse(row.vehicles) : (row.vehicles || []),
    createdAt: row.created_at || null
  };
}

function formatParking(row) {
  if (!row) return null;
  const amenities =
    typeof row.amenities === "string"
      ? JSON.parse(row.amenities)
      : Array.isArray(row.amenities)
      ? row.amenities
      : [];
  return {
    _id: row.id.toString(),
    title: row.title,
    location: row.location,
    price: Number(row.price),
    phone: row.phone,
    ownerId: row.owner_id,
    parkOwnerId: row.park_owner_id || null,
    description: row.description || null,
    city: row.city || null,
    state: row.state || null,
    pincode: row.pincode || null,
    openingTime: row.opening_time || null,
    closingTime: row.closing_time || null,
    parkingStatus: row.parking_status || "ACTIVE",
    verificationStatus: row.verification_status || "NOT_SUBMITTED",
    verificationType: row.verification_type || null,
    verificationRemarks: row.verification_remarks || "",
    verificationSubmittedAt: row.verification_submitted_at || null,
    verificationReviewedAt: row.verification_reviewed_at || null,
    createdAt: row.created_at || null,
    rating: Number(row.rating || 0),
    totalRatings: Number(row.total_ratings || 0),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    amenities,
    imageUrl: row.image_url || null,
    operatingHours: row.operating_hours || null,
    slots: typeof row.slots === 'string' ? JSON.parse(row.slots) : row.slots,
    pricing: typeof row.pricing === 'string' ? JSON.parse(row.pricing) : (row.pricing || {
      "Car": { "hourly": 50, "daily": 300 },
      "Bike": { "hourly": 20, "daily": 100 },
      "EV": { "hourly": 60, "daily": 400 },
      "Truck": { "hourly": 100, "daily": 700 }
    })
  };
}

function formatBooking(row) {
  if (!row) return null;
  return {
    _id: row.id.toString(),
    userId: row.user_id,
    parkingId: row.parking_id,
    parkingName: row.parking_name,
    location: row.location,
    vehicleType: row.vehicle_type,
    price: Number(row.price),
    date: row.date,
    status: row.status,
    entryTime: row.entry_time,
    exitTime: row.exit_time,
    verificationToken: row.verification_token,
    vehicleNo: row.vehicle_no,
    slotId: row.slot_id || null,
    startTime: row.start_time || null,
    endTime: row.end_time || null
  };
}


// ==========================================
// UPLOADS & FILE SYSTEM SETUPS
// ==========================================
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer Disk storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const cleanName = Date.now() + "-" + file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, cleanName);
  }
});

// File MIME Filter
const fileFilter = (req, file, cb) => {
  const allowedMimes = ["image/png", "image/jpeg", "image/jpg", "video/mp4"];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file extension. Only PNG, JPG, JPEG, and MP4 media are allowed."));
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB general buffer (specific types audited in route)
  }
}).single("file");

app.use("/uploads", express.static(uploadDir));


// ==========================================
// API ROUTES
// ==========================================

// Health Check Endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "UP",
    database: usePostgres ? "PostgreSQL" : "Local JSON Fallback Mock",
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get("/", (req, res) => {
  res.send(`PARKEASEAI API Running (Engine: ${usePostgres ? 'PostgreSQL' : 'JSON Mock Fallback'})`);
});

// ==========================================
// JWT AUTHENTICATION & HTTP-ONLY COOKIE HELPERS
// ==========================================
const AUTH_COOKIE_NAME = "smartpark_token";

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  cookieHeader.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  });
  return cookies;
}

function getAuthCookieOptions(req) {
  const clientUrl = process.env.CLIENT_URL || "";
  const isHttps =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    clientUrl.startsWith("https://");
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  };
}

function setAuthCookie(req, res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions(req));
}

function clearAuthCookie(req, res) {
  const { maxAge, ...clearOpts } = getAuthCookieOptions(req);
  res.clearCookie(AUTH_COOKIE_NAME, clearOpts);
}

function extractToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[AUTH_COOKIE_NAME]) return cookies[AUTH_COOKIE_NAME];
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function authenticateToken(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: String(decoded.id),
      email: decoded.email,
      role: decoded.role
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired session. Please sign in again." });
  }
}

// ==========================================
// MOBILE OTP VERIFICATION HELPERS & ROUTES
// ==========================================
function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  const tenDigit = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(tenDigit) ? tenDigit : null;
}

// Pluggable SMS sender (set SMS_API_KEY in .env to wire a real gateway like Fast2SMS / MSG91 / Twilio)
async function sendSmsOtp(phone, otp) {
  if (!process.env.SMS_API_KEY) {
    console.log(`[DEV OTP] +91${phone} -> ${otp}`);
    return;
  }
  // TODO: Integrate real SMS gateway API call here using process.env.SMS_API_KEY
}

app.post("/otp/send", async (req, res) => {
  try {
    if (!usePostgres) {
      return res.status(503).json({ error: "PostgreSQL database is required for OTP verification." });
    }

    const phone = normalizePhone(req.body.phone);
    if (!phone) {
      return res.status(400).json({ error: "Enter a valid 10-digit Indian mobile number." });
    }

    // 30-second resend cooldown
    const recent = await pool.query(
      "SELECT id FROM otp_verifications WHERE phone = $1 AND created_at > NOW() - INTERVAL '30 seconds' LIMIT 1",
      [phone]
    );
    if (recent.rows.length > 0) {
      return res.status(429).json({ error: "Please wait 30 seconds before requesting another OTP." });
    }

    const otp = String(crypto.randomInt(100000, 1000000)); // 6-digit random OTP (100000-999999)
    const otpHash = await bcrypt.hash(otp, 10);

    await pool.query("DELETE FROM otp_verifications WHERE phone = $1", [phone]);
    await pool.query(
      "INSERT INTO otp_verifications (phone, otp_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '5 minutes')",
      [phone, otpHash]
    );

    await sendSmsOtp(phone, otp);

    const payload = { message: "OTP sent successfully", phone, expiresInSeconds: 300 };
    if (!process.env.SMS_API_KEY) {
      payload.devOtp = otp;
    }
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/otp/verify", async (req, res) => {
  try {
    if (!usePostgres) {
      return res.status(503).json({ error: "PostgreSQL database is required for OTP verification." });
    }

    const phone = normalizePhone(req.body.phone);
    const otp = String(req.body.otp || "").trim();
    if (!phone || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: "Valid 10-digit mobile number and 6-digit OTP required." });
    }

    const result = await pool.query(
      "SELECT *, (expires_at < NOW()) AS is_expired FROM otp_verifications WHERE phone = $1 ORDER BY created_at DESC LIMIT 1",
      [phone]
    );
    if (result.rows.length === 0) {
      return res.status(400).json({ error: "No OTP requested for this number." });
    }

    const record = result.rows[0];
    if (record.verified && !record.is_expired) {
      return res.json({ verified: true, phone, message: "Mobile number already verified." });
    }
    if (record.is_expired) {
      return res.status(400).json({ error: "OTP expired. Please request a new one." });
    }
    if (record.attempts >= 5) {
      return res.status(429).json({ error: "Too many wrong attempts. Request a new OTP." });
    }

    const isMatch = await bcrypt.compare(otp, record.otp_hash);
    if (!isMatch) {
      await pool.query("UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1", [record.id]);
      return res.status(400).json({ error: "Invalid OTP." });
    }

    await pool.query(
      "UPDATE otp_verifications SET verified = true, expires_at = NOW() + INTERVAL '15 minutes' WHERE id = $1",
      [record.id]
    );
    res.json({ verified: true, phone, message: "Mobile number verified." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Auth Routes
app.post("/signup", async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;
    const userRole = role || 'parker';

    if (!name || !email || !password || !phone) {
      return res.status(400).json({ error: "Missing required profile parameters." });
    }

    // Encrypt password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    if (usePostgres) {
      const cleanPhone = normalizePhone(phone);
      if (!cleanPhone) {
        return res.status(400).json({ error: "Enter a valid 10-digit Indian mobile number." });
      }

      const otpCheck = await pool.query(
        "SELECT id FROM otp_verifications WHERE phone = $1 AND verified = true AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1",
        [cleanPhone]
      );
      if (otpCheck.rows.length === 0) {
        return res.status(400).json({ error: "Please verify your mobile number via OTP first." });
      }

      const existingRes = await pool.query(
        "SELECT * FROM users WHERE email = $1 AND role = $2",
        [email, userRole]
      );
      if (existingRes.rows.length > 0) {
        return res.status(400).json({ error: "User already exists with this role" });
      }
      const insertRes = await pool.query(
        "INSERT INTO users (name, email, password, phone, phone_verified, role, wallet, vehicles) VALUES ($1, $2, $3, $4, true, $5, 450.00, '[]'::jsonb) RETURNING *",
        [name, email, hashedPassword, cleanPhone, userRole]
      );

      await pool.query("DELETE FROM otp_verifications WHERE phone = $1", [cleanPhone]);
      
      const user = formatUser(insertRes.rows[0]);
      const token = jwt.sign({ id: user._id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "24h" });
      setAuthCookie(req, res, token);
      res.json({ token, ...user });
    } else {
      const existing = await UserMock.findOne({ email, role: userRole });
      if (existing) {
        return res.status(400).json({ error: "User already exists with this role" });
      }
      const user = await UserMock.create({ name, email, password: hashedPassword, phone, role: userRole, wallet: 450.00, vehicles: [] });
      const token = jwt.sign({ id: user._id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "24h" });
      setAuthCookie(req, res, token);
      res.json({ token, ...user });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Default fallback credentials (used when DB has no matching user)
const FALLBACK_USERS = {
  parker: {
    _id: "fallback-parker-id",
    name: process.env.FALLBACK_PARKER_NAME || "Parker User",
    email: process.env.FALLBACK_PARKER_USER || "user@example.com",
    password: process.env.FALLBACK_PARKER_PASS || "password",
    phone: "9998887776",
    role: "parker",
    wallet: 450.00,
    vehicles: []
  },
  owner: {
    _id: "fallback-owner-id",
    name: process.env.FALLBACK_OWNER_NAME || "Shivam Owner",
    email: process.env.FALLBACK_OWNER_USER || "shivam12182005@gmail.com",
    password: process.env.FALLBACK_OWNER_PASS || "shivam123",
    phone: "9876543210",
    role: "owner",
    wallet: 450.00,
    vehicles: []
  },
  admin: {
    _id: "fallback-admin-id",
    name: process.env.FALLBACK_ADMIN_NAME || "Admin User",
    email: process.env.FALLBACK_ADMIN_USER || "admin@smartpark.com",
    password: process.env.FALLBACK_ADMIN_PASS || "admin123",
    phone: "9999999999",
    role: "admin",
    wallet: 450.00,
    vehicles: []
  }
};

app.post("/login", async (req, res) => {
  try {
    const { email, username, password, role } = req.body;
    const identifier = (email || username || "").trim();
    const userRole = role || 'parker';
    
    if (!identifier || !password) {
      return res.status(400).json({ error: "Missing credentials" });
    }

    if (usePostgres) {
      const result = await pool.query(
        "SELECT * FROM users WHERE role = $2 AND (LOWER(email) = LOWER($1) OR LOWER(TRIM(name)) = LOWER($1))",
        [identifier, userRole]
      );
      if (result.rows.length === 0) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const row = result.rows[0];

      // Compare password hashes
      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, row.password);
      } catch (e) {}

      // Fallback for pre-existing unhashed credentials
      if (!isMatch && password === row.password) {
        isMatch = true;
        const newHash = await bcrypt.hash(password, 10);
        await pool.query("UPDATE users SET password = $1 WHERE id = $2", [newHash, row.id]);
      }

      if (!isMatch) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const user = formatUser(row);
      const token = jwt.sign({ id: user._id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "24h" });
      setAuthCookie(req, res, token);
      return res.json({ token, ...user });
    }

    const db = readDB();
    const rawMatch = (db.users || []).find(
      u => u.role === userRole && (
        (u.email && u.email.toLowerCase() === identifier.toLowerCase()) ||
        (u.name && u.name.trim().toLowerCase() === identifier.toLowerCase())
      )
    );
    const user = rawMatch ? new DocumentInstance("users", clone(rawMatch)) : null;

    if (user) {
      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, user.password);
      } catch (e) {}

      if (!isMatch && password === user.password) {
        isMatch = true;
        user.password = await bcrypt.hash(password, 10);
        await user.save();
      }

      if (!isMatch) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const token = jwt.sign({ id: user._id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "24h" });
      return res.json({ token, ...user });
    }

    // Fallback username/email & password check (mock mode only)
    const fallback = FALLBACK_USERS[userRole];
    if (
      fallback &&
      (identifier.toLowerCase() === fallback.email.toLowerCase() ||
        identifier.toLowerCase() === fallback.name.toLowerCase() ||
        identifier.toLowerCase() === userRole.toLowerCase()) &&
      password === fallback.password
    ) {
      const token = jwt.sign({ id: fallback._id, email: fallback.email, role: fallback.role }, JWT_SECRET, { expiresIn: "24h" });
      const { password: _pwd, ...safeUser } = fallback;
      return res.json({ token, ...safeUser });
    }

    return res.status(401).json({ error: "Invalid credentials" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Logout endpoint (clears HTTP-only auth cookie)
app.post("/logout", (req, res) => {
  clearAuthCookie(req, res);
  res.json({ message: "Logged out successfully." });
});

// Profile Retrieval endpoint (authenticated)
app.get("/profile", authenticateToken, async (req, res) => {
  try {
    if (usePostgres) {
      const uid = parseInt(req.user.id, 10);
      if (Number.isNaN(uid)) {
        return res.status(400).json({ error: "Invalid user session ID." });
      }
      const result = await pool.query("SELECT * FROM users WHERE id = $1", [uid]);
      if (result.rows.length === 0) {
        clearAuthCookie(req, res);
        return res.status(404).json({ error: "User profile not found." });
      }
      return res.json(formatUser(result.rows[0]));
    } else {
      const user = await UserMock.findById(req.user.id);
      if (!user) {
        clearAuthCookie(req, res);
        return res.status(404).json({ error: "User profile not found." });
      }
      const { password, ...safeUser } = user;
      return res.json(safeUser);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update Profile endpoint (authenticated — Wallet recharge & Vehicles additions)
app.post("/user/update", authenticateToken, async (req, res) => {
  try {
    const { userId, name, phone, wallet, vehicles } = req.body;
    const targetUserId = userId !== undefined ? String(userId) : req.user.id;

    // Only allow users to update their own profile (admins excepted)
    if (req.user.id !== targetUserId && req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden: You can only update your own profile." });
    }

    if (usePostgres) {
      const uid = parseInt(targetUserId, 10);
      if (Number.isNaN(uid)) {
        return res.status(400).json({ error: "Invalid userId parameter" });
      }
      const userCheck = await pool.query("SELECT * FROM users WHERE id = $1", [uid]);
      if (userCheck.rows.length === 0) {
        return res.status(404).json({ error: "User profile not found" });
      }

      const current = userCheck.rows[0];
      const newName = name !== undefined ? name : current.name;
      const newPhone = phone !== undefined ? phone : current.phone;
      const newWallet = wallet !== undefined ? Number(wallet) : Number(current.wallet);
      
      let newVehicles = current.vehicles;
      if (vehicles !== undefined) {
        newVehicles = typeof vehicles === 'string' ? JSON.parse(vehicles) : vehicles;
      }
      const vehiclesJson = JSON.stringify(newVehicles || []);

      const result = await pool.query(
        "UPDATE users SET name = $1, phone = $2, wallet = $3, vehicles = $4 WHERE id = $5 RETURNING *",
        [newName, newPhone, newWallet, vehiclesJson, uid]
      );
      res.json(formatUser(result.rows[0]));
    } else {
      const user = await UserMock.findById(targetUserId);
      if (!user) return res.status(404).json({ error: "User profile not found" });
      user.name = name !== undefined ? name : user.name;
      user.phone = phone !== undefined ? phone : user.phone;
      user.wallet = wallet !== undefined ? wallet : user.wallet;
      user.vehicles = vehicles !== undefined ? vehicles : user.vehicles;
      await user.save();
      res.json(user);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Account Deletion endpoint (authenticated)
app.delete("/account", authenticateToken, async (req, res) => {
  try {
    if (usePostgres) {
      const uid = parseInt(req.user.id, 10);
      if (Number.isNaN(uid)) {
        return res.status(400).json({ error: "Invalid user session ID." });
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const existing = await client.query("SELECT id, phone FROM users WHERE id = $1", [uid]);
        if (existing.rows.length === 0) {
          await client.query("ROLLBACK");
          clearAuthCookie(req, res);
          return res.status(404).json({ error: "Account not found." });
        }
        const userPhone = existing.rows[0].phone;
        await client.query("DELETE FROM bookings WHERE user_id = $1", [String(uid)]);
        if (userPhone) {
          await client.query("DELETE FROM otp_verifications WHERE phone = $1", [userPhone]);
        }
        await client.query("DELETE FROM users WHERE id = $1", [uid]);
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
      clearAuthCookie(req, res);
      return res.json({ message: "Account deleted successfully." });
    } else {
      const deleted = await UserMock.findByIdAndDelete(req.user.id);
      if (!deleted) {
        clearAuthCookie(req, res);
        return res.status(404).json({ error: "Account not found." });
      }
      clearAuthCookie(req, res);
      return res.json({ message: "Account deleted successfully." });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Media Upload endpoint
app.post("/upload", (req, res) => {
  upload(req, res, function (err) {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: `Upload error limits: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: "Please select a media file to upload." });
    }

    const isImage = req.file.mimetype.startsWith("image/");
    const maxSize = isImage ? 10 * 1024 * 1024 : 100 * 1024 * 1024;

    if (req.file.size > maxSize) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
      return res.status(400).json({ 
        error: `File size exceeded limits. Max size: ${isImage ? '10MB for images' : '100MB for videos'}.` 
      });
    }

    const fileUrl = `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`;
    res.json({
      message: "Media uploaded successfully",
      filename: req.file.filename,
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: fileUrl
    });
  });
});

// Parking Routes
app.get("/all", async (req, res) => {
  try {
    if (usePostgres) {
      const result = await pool.query("SELECT * FROM parkings");
      res.json(result.rows.map(formatParking));
    } else {
      const data = await ParkingMock.find();
      res.json(data);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/owner/:ownerId", async (req, res) => {
  try {
    if (usePostgres) {
      const result = await pool.query(
        "SELECT * FROM parkings WHERE owner_id = $1", 
        [req.params.ownerId.toString()]
      );
      res.json(result.rows.map(formatParking));
    } else {
      const data = await ParkingMock.find({ ownerId: req.params.ownerId });
      res.json(data);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/add", async (req, res) => {
  try {
    const {
      title,
      location,
      price,
      phone,
      ownerId,
      parkOwnerId,
      slots,
      pricing,
      latitude,
      longitude,
      amenities,
      imageUrl,
      operatingHours,
      description,
      city,
      state,
      pincode,
      openingTime,
      closingTime,
      parkingStatus
    } = req.body;
    const slotsJson = JSON.stringify(slots || []);

    // Optional coordinate validation
    let latVal = null;
    let lngVal = null;
    if (latitude !== undefined && latitude !== null && latitude !== "") {
      latVal = Number(latitude);
      if (!Number.isFinite(latVal) || latVal < -90 || latVal > 90) {
        return res.status(400).json({ error: "Invalid latitude (-90 to 90)." });
      }
    }
    if (longitude !== undefined && longitude !== null && longitude !== "") {
      lngVal = Number(longitude);
      if (!Number.isFinite(lngVal) || lngVal < -180 || lngVal > 180) {
        return res.status(400).json({ error: "Invalid longitude (-180 to 180)." });
      }
    }

    const amenityResult = normalizeAmenities(amenities);
    if (amenityResult.error) {
      return res.status(400).json({ error: amenityResult.error });
    }
    const amenitiesJson = JSON.stringify(amenityResult.amenities);

    const statusVal = normalizeParkingStatus(parkingStatus);
    if (!statusVal) {
      return res.status(400).json({ error: "Invalid parkingStatus." });
    }
    
    // Default pricing if none provided
    const defaultPricing = pricing || {
      "Car": { "hourly": Number(price) || 50, "daily": (Number(price) || 50) * 6 },
      "Bike": { "hourly": (Number(price) || 50) * 0.4, "daily": (Number(price) || 50) * 2.4 },
      "EV": { "hourly": (Number(price) || 50) * 1.2, "daily": (Number(price) || 50) * 7.2 },
      "Truck": { "hourly": (Number(price) || 50) * 2.0, "daily": (Number(price) || 50) * 12.0 }
    };
    const pricingJson = JSON.stringify(defaultPricing);

    if (usePostgres) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const resolvedParkOwnerId =
          parkOwnerId !== undefined && parkOwnerId !== null && parkOwnerId !== ""
            ? parseInt(parkOwnerId, 10)
            : await resolveParkOwnerIdByUserId(client, ownerId);

        const result = await client.query(
          `INSERT INTO parkings (
             title, location, price, phone, owner_id, park_owner_id, slots, pricing,
             latitude, longitude, amenities, image_url, operating_hours,
             description, city, state, pincode, opening_time, closing_time, parking_status,
             verification_status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, COALESCE($18::time, '00:00:00'), COALESCE($19::time, '23:59:59'), $20, 'NOT_SUBMITTED')
           RETURNING *`,
          [
            title,
            location,
            price,
            phone,
            ownerId ? ownerId.toString() : null,
            Number.isInteger(resolvedParkOwnerId) ? resolvedParkOwnerId : null,
            slotsJson,
            pricingJson,
            latVal,
            lngVal,
            amenitiesJson,
            imageUrl || null,
            operatingHours || null,
            description || null,
            city || null,
            state || null,
            pincode || null,
            openingTime || null,
            closingTime || null,
            statusVal
          ]
        );

        await syncParkingSlotsForSite(client, result.rows[0].id, slots || [], defaultPricing, price);
        await client.query("COMMIT");
        res.json(formatParking(result.rows[0]));
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    } else {
      const data = await ParkingMock.create({ title, location, price, phone, ownerId, slots, pricing: defaultPricing });
      res.json(data);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/update/:id", async (req, res) => {
  try {
    const {
      title,
      location,
      price,
      phone,
      ownerId,
      parkOwnerId,
      slots,
      pricing,
      latitude,
      longitude,
      amenities,
      imageUrl,
      operatingHours,
      description,
      city,
      state,
      pincode,
      openingTime,
      closingTime,
      parkingStatus
    } = req.body;
    
    if (usePostgres) {
      const parkingId = parseInt(req.params.id, 10);
      if (Number.isNaN(parkingId)) {
        return res.status(400).json({ error: "Invalid parking ID" });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const existing = await client.query("SELECT * FROM parkings WHERE id = $1 FOR UPDATE", [parkingId]);
        if (existing.rows.length === 0) {
          await client.query("ROLLBACK");
          return res.status(404).json({ error: "Parking spot not found" });
        }

        const current = existing.rows[0];
        const newTitle = title !== undefined ? title : current.title;
        const newLocation = location !== undefined ? location : current.location;
        const newPrice = price !== undefined ? price : current.price;
        const newPhone = phone !== undefined ? phone : current.phone;
        const newOwnerId = ownerId ? ownerId.toString() : current.owner_id;
        const newParkOwnerId =
          parkOwnerId !== undefined
            ? parkOwnerId
            : current.park_owner_id || (await resolveParkOwnerIdByUserId(client, newOwnerId));

        let newLat = current.latitude;
        if (latitude !== undefined) {
          if (latitude === null || latitude === "") {
            newLat = null;
          } else {
            newLat = Number(latitude);
            if (!Number.isFinite(newLat) || newLat < -90 || newLat > 90) {
              await client.query("ROLLBACK");
              return res.status(400).json({ error: "Invalid latitude (-90 to 90)." });
            }
          }
        }

        let newLng = current.longitude;
        if (longitude !== undefined) {
          if (longitude === null || longitude === "") {
            newLng = null;
          } else {
            newLng = Number(longitude);
            if (!Number.isFinite(newLng) || newLng < -180 || newLng > 180) {
              await client.query("ROLLBACK");
              return res.status(400).json({ error: "Invalid longitude (-180 to 180)." });
            }
          }
        }

        let newAmenities = current.amenities || [];
        if (amenities !== undefined) {
          const amenityResult = normalizeAmenities(amenities);
          if (amenityResult.error) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: amenityResult.error });
          }
          newAmenities = amenityResult.amenities;
        }
        const amenitiesJson = JSON.stringify(newAmenities);
        const newImageUrl = imageUrl !== undefined ? imageUrl : current.image_url;
        const newOperatingHours = operatingHours !== undefined ? operatingHours : current.operating_hours;
        const newDescription = description !== undefined ? description : current.description;
        const newCity = city !== undefined ? city : current.city;
        const newState = state !== undefined ? state : current.state;
        const newPincode = pincode !== undefined ? pincode : current.pincode;
        const newOpeningTime = openingTime !== undefined ? openingTime : current.opening_time;
        const newClosingTime = closingTime !== undefined ? closingTime : current.closing_time;
        const newParkingStatus =
          parkingStatus !== undefined ? normalizeParkingStatus(parkingStatus) : current.parking_status || "ACTIVE";
        if (!newParkingStatus) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "Invalid parkingStatus." });
        }
        
        let newSlots = current.slots;
        if (slots !== undefined) {
          newSlots = typeof slots === 'string' ? JSON.parse(slots) : slots;
        }
        const slotsJson = JSON.stringify(newSlots);

        let newPricing = current.pricing;
        if (pricing !== undefined) {
          newPricing = typeof pricing === 'string' ? JSON.parse(pricing) : pricing;
        }
        const pricingJson = JSON.stringify(newPricing);

        const result = await client.query(
          `UPDATE parkings
           SET title = $1, location = $2, price = $3, phone = $4, owner_id = $5, park_owner_id = $6,
               slots = $7, pricing = $8, latitude = $9, longitude = $10, amenities = $11,
               image_url = $12, operating_hours = $13, description = $14, city = $15, state = $16,
               pincode = $17, opening_time = $18, closing_time = $19, parking_status = $20,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $21
           RETURNING *`,
          [
            newTitle,
            newLocation,
            newPrice,
            newPhone,
            newOwnerId,
            newParkOwnerId,
            slotsJson,
            pricingJson,
            newLat,
            newLng,
            amenitiesJson,
            newImageUrl,
            newOperatingHours,
            newDescription,
            newCity,
            newState,
            newPincode,
            newOpeningTime,
            newClosingTime,
            newParkingStatus,
            parkingId
          ]
        );

        await syncParkingSlotsForSite(client, parkingId, newSlots, newPricing, newPrice);
        await client.query("COMMIT");
        res.json(formatParking(result.rows[0]));
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    } else {
      const updated = await ParkingMock.findByIdAndUpdate(req.params.id, req.body, { new: true });
      res.json(updated);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/delete/:id", async (req, res) => {
  try {
    if (usePostgres) {
      const parkingId = parseInt(req.params.id, 10);
      if (Number.isNaN(parkingId)) {
        return res.status(400).json({ error: "Invalid parking ID" });
      }
      const result = await pool.query("DELETE FROM parkings WHERE id = $1 RETURNING *", [parkingId]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Parking spot not found" });
      }
      res.json({ message: "Deleted" });
    } else {
      await ParkingMock.findByIdAndDelete(req.params.id);
      res.json({ message: "Deleted" });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/book", async (req, res) => {
  try {
    const { parkingId, vehicleType, userId, vehicleNo, price, durationHours, promoCode, startTime, endTime } = req.body;
    
    if (usePostgres) {
      const pid = parseInt(parkingId, 10);
      if (Number.isNaN(pid)) {
        return res.status(400).json({ error: "Invalid parking ID" });
      }

      const normalizedCat = String(vehicleType || "").trim().toUpperCase();
      if (!["CAR", "BIKE", "EV", "TRUCK"].includes(normalizedCat)) {
        return res.status(400).json({ error: "Invalid vehicleType." });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const parkingRes = await client.query("SELECT * FROM parkings WHERE id = $1 FOR UPDATE", [pid]);
        if (parkingRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return res.status(404).json({ error: "Parking spot not found" });
        }

        const parking = parkingRes.rows[0];
        if (String(parking.verification_status || "NOT_SUBMITTED").toUpperCase() !== "APPROVED") {
          await client.query("ROLLBACK");
          return res.status(403).json({
            error: "This parking facility is awaiting ownership verification and is not yet open for public bookings."
          });
        }
        let slots = typeof parking.slots === 'string' ? JSON.parse(parking.slots) : parking.slots;
        if (!Array.isArray(slots)) slots = [];
        const pricingObj = typeof parking.pricing === 'string' ? JSON.parse(parking.pricing) : (parking.pricing || {});

        // Lock normalized slot row if parking_slots rows exist for this site
        const hasNormalizedSlotsRes = await client.query(
          "SELECT 1 FROM parking_slots WHERE parking_site_id = $1 LIMIT 1",
          [pid]
        );
        let allocatedSlot = null;
        if (hasNormalizedSlotsRes.rows.length > 0) {
          const slotParams = [pid, normalizedCat];
          let overlapFilter = "";
          if (startTime && endTime) {
            slotParams.push(new Date(startTime).toISOString(), new Date(endTime).toISOString());
            overlapFilter = `AND NOT EXISTS (
              SELECT 1 FROM bookings b
              WHERE b.slot_id = ps.id
                AND b.exit_time IS NULL
                AND b.start_time IS NOT NULL
                AND b.end_time IS NOT NULL
                AND b.start_time < $4::timestamptz
                AND b.end_time > $3::timestamptz
            )`;
          }
          const slotRes = await client.query(
            `SELECT * FROM parking_slots ps
             WHERE ps.parking_site_id = $1
               AND ps.vehicle_category = $2
               AND ps.slot_status = 'AVAILABLE'
               ${overlapFilter}
             ORDER BY ps.id ASC
             LIMIT 1
             FOR UPDATE SKIP LOCKED`,
            slotParams
          );
          if (slotRes.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: `No ${vehicleType} slots available.` });
          }
          allocatedSlot = slotRes.rows[0];
          await client.query(
            "UPDATE parking_slots SET slot_status = 'RESERVED', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [allocatedSlot.id]
          );
        }

        // Keep legacy JSONB slots count in sync
        const slotData = slots.find(s => String(s.type || "").toUpperCase() === normalizedCat);
        if (!allocatedSlot && (!slotData || slotData.available <= 0)) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: `No ${vehicleType} slots available.` });
        }

        // Authoritative backend price computation (never blindly trust tampered frontend price)
        const slotKeyMap = { CAR: "Car", BIKE: "Bike", EV: "EV", TRUCK: "Truck" };
        const authoritativeHourly = Number(
          allocatedSlot?.price_per_hour ??
            pricingObj?.[slotKeyMap[normalizedCat]]?.hourly ??
            pricingObj?.[normalizedCat]?.hourly ??
            parking.price ??
            50
        );
        let costToDeduct;
        if (durationHours !== undefined && Number(durationHours) > 0) {
          const hrs = Math.max(1, Math.min(72, Number(durationHours)));
          const baseTotal = authoritativeHourly * hrs;
          const cleanPromo = String(promoCode || "").trim().toUpperCase();
          let discountAmt = 0;
          if (cleanPromo === "PARK10") discountAmt = Math.round(baseTotal * 0.1);
          else if (cleanPromo === "FIRST50") discountAmt = Math.round(baseTotal * 0.5);
          costToDeduct = Math.max(0, baseTotal - discountAmt);
        } else if (price !== undefined && Number(price) >= authoritativeHourly * 0.5) {
          costToDeduct = Number(price);
        } else {
          costToDeduct = authoritativeHourly;
        }

        // Wallet verification check with row lock
        if (userId) {
          const uid = parseInt(userId, 10);
          if (Number.isNaN(uid)) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "Invalid user ID" });
          }
          const uRes = await client.query("SELECT * FROM users WHERE id = $1 FOR UPDATE", [uid]);
          if (uRes.rows.length > 0) {
            const user = uRes.rows[0];
            if (Number(user.wallet) < costToDeduct) {
              await client.query("ROLLBACK");
              return res.status(400).json({ error: "Insufficient wallet balance." });
            }
            const newWallet = Math.max(0, Number(user.wallet || 0) - costToDeduct);
            await client.query("UPDATE users SET wallet = $1 WHERE id = $2", [newWallet, user.id]);
          }
        }

        if (slotData && slotData.available > 0) {
          slotData.available -= 1;
        }
        const slotsJson = JSON.stringify(slots);
        await client.query("UPDATE parkings SET slots = $1 WHERE id = $2", [slotsJson, pid]);

        const verificationToken = "TOKEN-" + Math.floor(100000 + Math.random() * 900000) + "-" + Date.now();

        let newBooking = null;
        if (userId) {
          const bRes = await client.query(
            `INSERT INTO bookings (user_id, parking_id, parking_name, location, vehicle_type, price, status, verification_token, vehicle_no, slot_id, start_time, end_time)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
            [
              userId.toString(),
              parkingId.toString(),
              parking.title,
              parking.location,
              slotKeyMap[normalizedCat] || vehicleType,
              costToDeduct,
              "Completed",
              verificationToken,
              vehicleNo || "DL-3C-AM-1234",
              allocatedSlot ? allocatedSlot.id : null,
              startTime ? new Date(startTime).toISOString() : null,
              endTime ? new Date(endTime).toISOString() : null
            ]
          );
          newBooking = formatBooking(bRes.rows[0]);
          if (allocatedSlot) {
            newBooking.slotNumber = allocatedSlot.slot_number;
          }
        }

        await client.query("COMMIT");
        return res.json(newBooking || formatParking(parking));
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    } else {
      const parking = await ParkingMock.findById(parkingId);
      if (!parking) return res.status(404).json({ error: "Not found" });

      const slotData = parking.slots.find(s => s.type.toLowerCase() === vehicleType.toLowerCase());
      if (!slotData || slotData.available <= 0) {
        return res.status(400).json({ error: `No ${vehicleType} slots available.` });
      }

      const costToDeduct = price !== undefined ? Number(price) : Number(parking.price);

      if (userId) {
        const user = await UserMock.findById(userId);
        if (user) {
          if (Number(user.wallet) < costToDeduct) {
            return res.status(400).json({ error: "Insufficient wallet balance." });
          }
          user.wallet = Math.max(0, Number(user.wallet || 0) - costToDeduct);
          await user.save();
        }
      }

      slotData.available -= 1;
      await parking.save();

      const verificationToken = "TOKEN-" + Math.floor(100000 + Math.random() * 900000) + "-" + Date.now();

      let newBooking = null;
      if (userId) {
        newBooking = await BookingMock.create({
          userId,
          parkingId,
          parkingName: parking.title,
          location: parking.location,
          vehicleType,
          price: costToDeduct,
          status: "Completed",
          verification_token: verificationToken,
          vehicle_no: vehicleNo || "DL-3C-AM-1234"
        });
      }

      res.json(newBooking || parking);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// QR Scanner Verification Endpoint
app.post("/verify/scan", async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: "Missing verification token or booking ID" });

    if (usePostgres) {
      let result = await pool.query(
        "SELECT * FROM bookings WHERE verification_token = $1 OR id::text = $2",
        [token, token]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "❌ Invalid QR Code / Ticket not found." });
      }

      const booking = result.rows[0];
      
      // Entry scan
      if (booking.status === 'Completed' && !booking.entry_time) {
        const now = new Date();
        await pool.query(
          "UPDATE bookings SET status = $1, entry_time = $2 WHERE id = $3",
          ['Checked-In', now, booking.id]
        );
        if (booking.slot_id) {
          await pool.query(
            "UPDATE parking_slots SET slot_status = 'OCCUPIED', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [booking.slot_id]
          );
        }
        
        let userName = "Parker";
        const uid = parseInt(booking.user_id, 10);
        if (!Number.isNaN(uid)) {
          const uRes = await pool.query("SELECT name FROM users WHERE id = $1", [uid]);
          if (uRes.rows.length > 0) userName = uRes.rows[0].name;
        }

        return res.json({
          message: "✅ Entry Approved",
          action: "entry",
          booking: {
            ...formatBooking(booking),
            status: 'Checked-In',
            entryTime: now,
            userName,
            vehicleNo: booking.vehicle_no,
            vehicleType: booking.vehicle_type
          }
        });
      }

      // Exit scan
      if (booking.status === 'Checked-In') {
        const now = new Date();
        await pool.query(
          "UPDATE bookings SET status = $1, exit_time = $2 WHERE id = $3",
          ['Completed', now, booking.id]
        );

        if (booking.slot_id) {
          await pool.query(
            "UPDATE parking_slots SET slot_status = 'AVAILABLE', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [booking.slot_id]
          );
        }

        // Reclaim slot back to vehicle capacity
        const pid = parseInt(booking.parking_id, 10);
        if (!Number.isNaN(pid)) {
          const parkingRes = await pool.query("SELECT * FROM parkings WHERE id = $1", [pid]);
          if (parkingRes.rows.length > 0) {
            const parking = parkingRes.rows[0];
            let slots = typeof parking.slots === 'string' ? JSON.parse(parking.slots) : parking.slots;
            if (Array.isArray(slots)) {
              const slotData = slots.find(s => s.type.toLowerCase() === booking.vehicle_type.toLowerCase());
              if (slotData) {
                slotData.available = Math.min(slotData.total, slotData.available + 1);
                await pool.query("UPDATE parkings SET slots = $1 WHERE id = $2", [JSON.stringify(slots), pid]);
              }
            }
          }
        }

        let userName = "Parker";
        const uid = parseInt(booking.user_id, 10);
        if (!Number.isNaN(uid)) {
          const uRes = await pool.query("SELECT name FROM users WHERE id = $1", [uid]);
          if (uRes.rows.length > 0) userName = uRes.rows[0].name;
        }

        return res.json({
          message: "✅ Exit Approved",
          action: "exit",
          booking: {
            ...formatBooking(booking),
            status: 'Completed',
            exitTime: now,
            userName,
            vehicleNo: booking.vehicle_no,
            vehicleType: booking.vehicle_type
          }
        });
      }

      if (booking.status === 'Completed' && booking.exit_time) {
        return res.status(400).json({ error: "❌ Booking Already Used (Exit Complete)." });
      }

      return res.status(400).json({ error: "❌ Booking Expired or Invalid." });

    } else {
      // Mock db verification
      const db = readDB();
      const booking = db.bookings?.find(b => b.verification_token === token || b._id === token);
      if (!booking) {
        return res.status(404).json({ error: "❌ Invalid QR Code / Ticket not found." });
      }

      if (booking.status === 'Completed' && !booking.entry_time) {
        booking.status = 'Checked-In';
        booking.entry_time = new Date().toISOString();
        writeDB(db);

        const user = db.users?.find(u => u._id === booking.userId);
        const userName = user ? user.name : "Parker";

        return res.json({
          message: "✅ Entry Approved",
          action: "entry",
          booking: {
            ...booking,
            userName,
            vehicleNo: booking.vehicle_no || "Unknown",
            vehicleType: booking.vehicleType
          }
        });
      }

      if (booking.status === 'Checked-In') {
        booking.status = 'Completed';
        booking.exit_time = new Date().toISOString();
        
        // Reclaim slot
        const parking = db.parkings?.find(p => p._id === booking.parkingId);
        if (parking && Array.isArray(parking.slots)) {
          const slotData = parking.slots.find(s => s.type.toLowerCase() === booking.vehicleType.toLowerCase());
          if (slotData) {
            slotData.available = Math.min(slotData.total, slotData.available + 1);
          }
        }
        writeDB(db);

        const user = db.users?.find(u => u._id === booking.userId);
        const userName = user ? user.name : "Parker";

        return res.json({
          message: "✅ Exit Approved",
          action: "exit",
          booking: {
            ...booking,
            userName,
            vehicleNo: booking.vehicle_no || "Unknown",
            vehicleType: booking.vehicleType
          }
        });
      }

      if (booking.status === 'Completed' && booking.exit_time) {
        return res.status(400).json({ error: "❌ Booking Already Used (Exit Complete)." });
      }

      return res.status(400).json({ error: "❌ Booking Expired or Invalid." });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/history/:userId", async (req, res) => {
  try {
    if (usePostgres) {
      const result = await pool.query(
        "SELECT * FROM bookings WHERE user_id = $1 ORDER BY date DESC",
        [req.params.userId.toString()]
      );
      res.json(result.rows.map(formatBooking));
    } else {
      const data = await BookingMock.find({ userId: req.params.userId }).sort({ date: -1 });
      res.json(data);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/rate/:id", async (req, res) => {
  try {
    const { rating } = req.body;
    
    if (usePostgres) {
      const pid = parseInt(req.params.id, 10);
      if (Number.isNaN(pid)) {
        return res.status(400).json({ error: "Invalid parking ID" });
      }
      const parkingRes = await pool.query("SELECT * FROM parkings WHERE id = $1", [pid]);
      if (parkingRes.rows.length === 0) {
        return res.status(404).json({ error: "Parking spot not found" });
      }

      const parking = parkingRes.rows[0];
      const totalRatings = parking.total_ratings || 0;
      const currentRating = parseFloat(parking.rating) || 0;
      
      const newRating = ((currentRating * totalRatings) + parseFloat(rating)) / (totalRatings + 1);
      const newTotal = totalRatings + 1;

      const updatedRes = await pool.query(
        "UPDATE parkings SET rating = $1, total_ratings = $2 WHERE id = $3 RETURNING *",
        [newRating, newTotal, pid]
      );

      res.json(formatParking(updatedRes.rows[0]));
    } else {
      const parking = await ParkingMock.findById(req.params.id);
      if (!parking) return res.status(404).json({ error: "Not found" });

      const totalRatings = parking.totalRatings || 0;
      const currentRating = parking.rating || 0;
      parking.rating = ((currentRating * totalRatings) + rating) / (totalRatings + 1);
      parking.totalRatings = totalRatings + 1;

      await parking.save();
      res.json(parking);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Park Owners AI Monitoring API (owner-isolated)
app.use("/api/owners/ai-monitoring", createAiMonitoringRouter({ pool, authenticateToken }));

// Park Owners Property Verification & Portfolio APIs (owner-isolated)
app.use("/api/owners/verifications", createOwnerVerificationRouter({ pool, authenticateToken }));
app.use("/api/owners/account-portfolio", createOwnerAccountPortfolioRouter({ pool, authenticateToken }));

// Admin Property Verification Review API
app.use("/api/admin/verifications", createAdminVerificationRouter({ pool, authenticateToken }));

// Park Owners Profile API
app.use("/api/owners", createParkOwnerRouter({ pool, authenticateToken }));

// Registered Vehicle Management API
app.use("/api/vehicles", createVehicleRouter({ pool, authenticateToken }));

// Location-Based Find Parking Search & Geocoding API
app.use("/api/parking", createParkingSearchRouter({ pool, authenticateToken }));

// JSON 404 Handler (prevents HTML error responses for missing API routes)
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Startup: Initialize DB before accepting requests
const startServer = async () => {
  try {
    await initDb();
    app.listen(PORT, () =>
      console.log(`Server started on port ${PORT} (Engine: ${usePostgres ? "PostgreSQL" : "Local JSON Mock"})`)
    );
  } catch (err) {
    process.exit(1);
  }
};

startServer();

// Graceful Shutdown
const shutdown = async (signal) => {
  console.log(`Received ${signal}. Gracefully shutting down backend server...`);
  try {
    await pool.end();
    console.log("Database connection pool closed successfully.");
    process.exit(0);
  } catch (err) {
    console.error("Error closing database connection pool:", err.message);
    process.exit(1);
  }
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));