const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { resolveParkOwnerIdByUserId } = require("./parkingOwners");

const VALID_VERIFICATION_STATUSES = [
  "NOT_SUBMITTED",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "ACTION_REQUIRED"
];

const VALID_VERIFICATION_TYPES = ["OWNERSHIP", "AUTHORIZATION"];

const ALLOWED_DOCUMENT_TYPES = {
  OWNERSHIP: [
    "Property Ownership Document",
    "Registry / Sale Deed",
    "Other Ownership Proof"
  ],
  AUTHORIZATION: [
    "Lease / Rent Agreement",
    "Authorization Letter",
    "Other Authorization Proof"
  ]
};

const MAX_DOC_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per document
const MAX_DOCS_PER_SUBMISSION = 5;

const PRIVATE_VERIFICATION_DIR = path.join(
  __dirname,
  "..",
  "private_uploads",
  "verifications"
);

function ensurePrivateVerificationDir() {
  if (!fs.existsSync(PRIVATE_VERIFICATION_DIR)) {
    fs.mkdirSync(PRIVATE_VERIFICATION_DIR, { recursive: true });
  }
}

/**
 * Verify actual file magic bytes against claimed extension/MIME type.
 */
function detectMagicMime(filePath) {
  const fd = fs.openSync(filePath, "r");
  try {
    const header = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    if (bytesRead < 4) return null;

    // PDF: %PDF-
    if (
      header[0] === 0x25 &&
      header[1] === 0x50 &&
      header[2] === 0x44 &&
      header[3] === 0x46
    ) {
      return "application/pdf";
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    ) {
      return "image/png";
    }
    // JPEG: FF D8 FF
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return "image/jpeg";
    }
    // WEBP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      header.slice(0, 4).toString("ascii") === "RIFF" &&
      header.slice(8, 12).toString("ascii") === "WEBP"
    ) {
      return "image/webp";
    }
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function cleanupUploadedFiles(files) {
  if (!Array.isArray(files)) return;
  for (const file of files) {
    if (file?.path && fs.existsSync(file.path)) {
      try {
        fs.unlinkSync(file.path);
      } catch (_) {}
    }
  }
}

const verificationStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensurePrivateVerificationDir();
    cb(null, PRIVATE_VERIFICATION_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".pdf", ".png", ".jpg", ".jpeg", ".webp"].includes(ext)
      ? ext
      : "";
    const randomToken = crypto.randomBytes(16).toString("hex");
    cb(null, `${Date.now()}-${randomToken}${safeExt}`);
  }
});

const verificationUpload = multer({
  storage: verificationStorage,
  limits: {
    fileSize: MAX_DOC_SIZE_BYTES,
    files: MAX_DOCS_PER_SUBMISSION
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp"
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Unsupported file format. Only PDF, PNG, JPG, JPEG, and WEBP documents are allowed."
        )
      );
    }
  }
}).array("documents", MAX_DOCS_PER_SUBMISSION);

/**
 * Initialize/migrate PostgreSQL schema for property ownership verification.
 * Reuses existing `users` and `parkings` tables without duplicating property records.
 */
async function initPropertyVerificationSchema(client) {
  ensurePrivateVerificationDir();

  await client.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
  `);

  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS verification_status VARCHAR(30) NOT NULL DEFAULT 'NOT_SUBMITTED';
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS verification_type VARCHAR(30) DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS verification_remarks TEXT DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS verification_submitted_at TIMESTAMPTZ DEFAULT NULL;
  `);
  await client.query(`
    ALTER TABLE parkings ADD COLUMN IF NOT EXISTS verification_reviewed_at TIMESTAMPTZ DEFAULT NULL;
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_parkings_verification_status
    ON parkings(verification_status);
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS property_verifications (
      id SERIAL PRIMARY KEY,
      parking_id INTEGER NOT NULL REFERENCES parkings(id) ON DELETE CASCADE,
      owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      verification_type VARCHAR(30) NOT NULL CHECK (verification_type IN ('OWNERSHIP', 'AUTHORIZATION')),
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'ACTION_REQUIRED')),
      admin_remarks TEXT DEFAULT NULL,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TIMESTAMPTZ DEFAULT NULL
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_prop_verif_parking_id
    ON property_verifications(parking_id, submitted_at DESC);
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_prop_verif_owner_id
    ON property_verifications(owner_user_id, status);
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS property_verification_documents (
      id SERIAL PRIMARY KEY,
      verification_id INTEGER NOT NULL REFERENCES property_verifications(id) ON DELETE CASCADE,
      parking_id INTEGER NOT NULL REFERENCES parkings(id) ON DELETE CASCADE,
      owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      verification_type VARCHAR(30) NOT NULL CHECK (verification_type IN ('OWNERSHIP', 'AUTHORIZATION')),
      document_type VARCHAR(120) NOT NULL,
      description TEXT DEFAULT NULL,
      original_filename VARCHAR(255) NOT NULL,
      stored_filename VARCHAR(255) NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      file_size INTEGER NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'ACTION_REQUIRED')),
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_prop_verif_docs_parking
    ON property_verification_documents(parking_id, uploaded_at DESC);
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS property_verification_history (
      id SERIAL PRIMARY KEY,
      parking_id INTEGER NOT NULL REFERENCES parkings(id) ON DELETE CASCADE,
      verification_id INTEGER REFERENCES property_verifications(id) ON DELETE SET NULL,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action VARCHAR(40) NOT NULL,
      previous_status VARCHAR(30) DEFAULT NULL,
      new_status VARCHAR(30) NOT NULL,
      remarks TEXT DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_prop_verif_hist_parking
    ON property_verification_history(parking_id, created_at DESC);
  `);
}

function computeTotalCapacity(slotsRaw) {
  let slots = [];
  if (Array.isArray(slotsRaw)) slots = slotsRaw;
  else if (typeof slotsRaw === "string") {
    try {
      const parsed = JSON.parse(slotsRaw);
      if (Array.isArray(parsed)) slots = parsed;
    } catch (_) {}
  }
  return slots.reduce((sum, s) => sum + Math.max(0, parseInt(s?.total, 10) || 0), 0);
}

async function fetchOwnerPropertiesQuery(clientOrPool, uid, parkOwnerId) {
  if (parkOwnerId) {
    return clientOrPool.query(
      `SELECT * FROM parkings
       WHERE owner_id = $1 OR park_owner_id = $2
       ORDER BY id DESC`,
      [String(uid), parkOwnerId]
    );
  }
  return clientOrPool.query(
    `SELECT * FROM parkings
     WHERE owner_id = $1
     ORDER BY id DESC`,
    [String(uid)]
  );
}

async function checkPropertyOwnership(clientOrPool, parkingId, uid) {
  const parkOwnerId = await resolveParkOwnerIdByUserId(clientOrPool, uid);
  const res = await clientOrPool.query("SELECT * FROM parkings WHERE id = $1", [parkingId]);
  if (res.rows.length === 0) return { notFound: true, property: null };
  const row = res.rows[0];
  const belongsToOwner =
    String(row.owner_id) === String(uid) ||
    (parkOwnerId && Number(row.park_owner_id) === Number(parkOwnerId));
  if (!belongsToOwner) return { forbidden: true, property: null };
  return { property: row };
}

function formatDocumentRow(doc, isAdmin = false) {
  const basePath = isAdmin
    ? `/api/admin/verifications/documents/${doc.id}/file`
    : `/api/owners/verifications/documents/${doc.id}/file`;
  return {
    id: doc.id,
    verificationId: doc.verification_id,
    parkingId: doc.parking_id,
    verificationType: doc.verification_type,
    documentType: doc.document_type,
    description: doc.description || "",
    originalFilename: doc.original_filename,
    mimeType: doc.mime_type,
    fileSize: Number(doc.file_size || 0),
    status: doc.status,
    uploadedAt: doc.uploaded_at,
    secureFilePath: basePath
  };
}

function formatHistoryRow(h) {
  return {
    id: h.id,
    parkingId: h.parking_id,
    verificationId: h.verification_id,
    action: h.action,
    previousStatus: h.previous_status,
    newStatus: h.new_status,
    remarks: h.remarks || "",
    createdAt: h.created_at
  };
}

function buildVerificationSummary(properties) {
  const summary = {
    totalProperties: properties.length,
    approvedProperties: 0,
    pendingProperties: 0,
    rejectedProperties: 0,
    actionRequiredProperties: 0,
    notSubmittedProperties: 0
  };
  for (const p of properties) {
    const st = String(p.verificationStatus || "NOT_SUBMITTED").toUpperCase();
    if (st === "APPROVED") summary.approvedProperties += 1;
    else if (st === "PENDING") summary.pendingProperties += 1;
    else if (st === "REJECTED") summary.rejectedProperties += 1;
    else if (st === "ACTION_REQUIRED") summary.actionRequiredProperties += 1;
    else summary.notSubmittedProperties += 1;
  }
  return summary;
}

async function hydrateOwnerProperties(pool, uid) {
  const parkOwnerId = await resolveParkOwnerIdByUserId(pool, uid);
  const propRes = await fetchOwnerPropertiesQuery(pool, uid, parkOwnerId);
  const propRows = propRes.rows;

  if (propRows.length === 0) {
    return { properties: [], summary: buildVerificationSummary([]) };
  }

  const propIds = propRows.map((p) => p.id);
  const [docsRes, histRes, subsRes] = await Promise.all([
    pool.query(
      `SELECT * FROM property_verification_documents
       WHERE parking_id = ANY($1::int[])
       ORDER BY uploaded_at DESC, id DESC`,
      [propIds]
    ),
    pool.query(
      `SELECT * FROM property_verification_history
       WHERE parking_id = ANY($1::int[])
       ORDER BY created_at DESC, id DESC`,
      [propIds]
    ),
    pool.query(
      `SELECT * FROM property_verifications
       WHERE parking_id = ANY($1::int[])
       ORDER BY submitted_at DESC, id DESC`,
      [propIds]
    )
  ]);

  const docsByProp = new Map();
  for (const d of docsRes.rows) {
    if (!docsByProp.has(d.parking_id)) docsByProp.set(d.parking_id, []);
    docsByProp.get(d.parking_id).push(formatDocumentRow(d, false));
  }

  const histByProp = new Map();
  for (const h of histRes.rows) {
    if (!histByProp.has(h.parking_id)) histByProp.set(h.parking_id, []);
    histByProp.get(h.parking_id).push(formatHistoryRow(h));
  }

  const subsByProp = new Map();
  for (const s of subsRes.rows) {
    if (!subsByProp.has(s.parking_id)) subsByProp.set(s.parking_id, []);
    subsByProp.get(s.parking_id).push({
      id: s.id,
      verificationType: s.verification_type,
      status: s.status,
      adminRemarks: s.admin_remarks || "",
      submittedAt: s.submitted_at,
      reviewedAt: s.reviewed_at
    });
  }

  const properties = propRows.map((p) => {
    const docs = docsByProp.get(p.id) || [];
    const history = histByProp.get(p.id) || [];
    const submissions = subsByProp.get(p.id) || [];
    const latestSubmission = submissions[0] || null;
    const verificationStatus = p.verification_status || "NOT_SUBMITTED";

    return {
      id: String(p.id),
      title: p.title,
      location: p.location,
      city: p.city || null,
      state: p.state || null,
      price: Number(p.price || 0),
      phone: p.phone || "",
      parkingStatus: p.parking_status || "ACTIVE",
      totalCapacity: computeTotalCapacity(p.slots),
      slots: typeof p.slots === "string" ? JSON.parse(p.slots) : p.slots || [],
      createdAt: p.created_at,
      verificationStatus,
      verificationType: p.verification_type || latestSubmission?.verificationType || null,
      verificationRemarks: p.verification_remarks || latestSubmission?.adminRemarks || "",
      lastSubmittedAt: p.verification_submitted_at || latestSubmission?.submittedAt || null,
      lastReviewedAt: p.verification_reviewed_at || latestSubmission?.reviewedAt || null,
      documentCount: docs.length,
      documentSubmissionStatus:
        docs.length > 0 ? `${docs.length} Document${docs.length === 1 ? "" : "s"} Submitted` : "No Documents Uploaded",
      documents: docs,
      submissions,
      history
    };
  });

  return {
    properties,
    summary: buildVerificationSummary(properties)
  };
}

function streamPrivateDocument(res, doc) {
  const filePath = path.join(PRIVATE_VERIFICATION_DIR, path.basename(doc.stored_filename));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, error: "Stored document file not found." });
  }
  res.setHeader("Content-Type", doc.mime_type || "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${encodeURIComponent(doc.original_filename || "document")}"`
  );
  res.setHeader("Cache-Control", "no-store");
  return res.sendFile(filePath);
}

function createOwnerVerificationRouter({ pool, authenticateToken }) {
  const router = express.Router();
  router.use(authenticateToken);

  const requireOwner = (req, res, next) => {
    if (req.user?.role !== "owner") {
      return res.status(403).json({
        success: false,
        error: "Access denied. Owner authentication required."
      });
    }
    const uid = parseInt(req.user.id, 10);
    if (!Number.isInteger(uid) || uid <= 0) {
      return res.status(401).json({ success: false, error: "Invalid owner session." });
    }
    req.ownerUid = uid;
    return next();
  };

  // GET /api/owners/verifications/properties
  router.get("/properties", requireOwner, async (req, res) => {
    try {
      const data = await hydrateOwnerProperties(pool, req.ownerUid);
      return res.json({ success: true, ...data });
    } catch (err) {
      console.error("[Owner Verifications List Error]:", err.message);
      return res.status(500).json({ success: false, error: "Failed to load property verifications." });
    }
  });

  // GET /api/owners/verifications/properties/:parkingId
  router.get("/properties/:parkingId", requireOwner, async (req, res) => {
    try {
      const parkingId = parseInt(req.params.parkingId, 10);
      if (!Number.isInteger(parkingId) || parkingId <= 0) {
        return res.status(400).json({ success: false, error: "Invalid property ID." });
      }
      const ownership = await checkPropertyOwnership(pool, parkingId, req.ownerUid);
      if (ownership.notFound) {
        return res.status(404).json({ success: false, error: "Property not found." });
      }
      if (ownership.forbidden) {
        return res.status(403).json({ success: false, error: "You do not have access to this property." });
      }

      const data = await hydrateOwnerProperties(pool, req.ownerUid);
      const property = data.properties.find((p) => p.id === String(parkingId));
      return res.json({ success: true, property });
    } catch (err) {
      console.error("[Owner Verification Detail Error]:", err.message);
      return res.status(500).json({ success: false, error: "Failed to load property verification details." });
    }
  });

  // GET /api/owners/verifications/documents
  router.get("/documents", requireOwner, async (req, res) => {
    try {
      const docsRes = await pool.query(
        `SELECT d.*, p.title AS property_title
         FROM property_verification_documents d
         JOIN parkings p ON p.id = d.parking_id
         WHERE d.owner_user_id = $1
         ORDER BY d.uploaded_at DESC, d.id DESC`,
        [req.ownerUid]
      );
      return res.json({
        success: true,
        documents: docsRes.rows.map((row) => ({
          ...formatDocumentRow(row, false),
          propertyTitle: row.property_title
        }))
      });
    } catch (err) {
      console.error("[Owner Verification Documents Error]:", err.message);
      return res.status(500).json({ success: false, error: "Failed to load verification documents." });
    }
  });

  // GET /api/owners/verifications/documents/:docId/file
  router.get("/documents/:docId/file", requireOwner, async (req, res) => {
    try {
      const docId = parseInt(req.params.docId, 10);
      if (!Number.isInteger(docId) || docId <= 0) {
        return res.status(400).json({ success: false, error: "Invalid document ID." });
      }
      const docRes = await pool.query(
        `SELECT d.*
         FROM property_verification_documents d
         JOIN parkings p ON p.id = d.parking_id
         WHERE d.id = $1 AND (d.owner_user_id = $2 OR p.owner_id = $3)`,
        [docId, req.ownerUid, String(req.ownerUid)]
      );
      if (docRes.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: "Document not found or access denied."
        });
      }
      return streamPrivateDocument(res, docRes.rows[0]);
    } catch (err) {
      console.error("[Owner Verification File Error]:", err.message);
      return res.status(500).json({ success: false, error: "Failed to retrieve document." });
    }
  });

  // POST /api/owners/verifications/properties/:parkingId/submit
  router.post("/properties/:parkingId/submit", requireOwner, (req, res) => {
    verificationUpload(req, res, async (uploadErr) => {
      const uploadedFiles = req.files || [];
      if (uploadErr) {
        cleanupUploadedFiles(uploadedFiles);
        return res.status(400).json({
          success: false,
          error: uploadErr.message || "File upload failed."
        });
      }

      const parkingId = parseInt(req.params.parkingId, 10);
      if (!Number.isInteger(parkingId) || parkingId <= 0) {
        cleanupUploadedFiles(uploadedFiles);
        return res.status(400).json({ success: false, error: "Invalid property ID." });
      }

      if (uploadedFiles.length === 0) {
        return res.status(400).json({
          success: false,
          error: "Please attach at least one ownership or authorization document."
        });
      }

      const verificationType = String(req.body?.verificationType || "")
        .trim()
        .toUpperCase();
      if (!VALID_VERIFICATION_TYPES.includes(verificationType)) {
        cleanupUploadedFiles(uploadedFiles);
        return res.status(400).json({
          success: false,
          error: "verificationType must be OWNERSHIP or AUTHORIZATION."
        });
      }

      let documentsMeta = [];
      if (req.body?.documentsMeta) {
        try {
          const parsed = JSON.parse(req.body.documentsMeta);
          if (Array.isArray(parsed)) documentsMeta = parsed;
        } catch (_) {
          cleanupUploadedFiles(uploadedFiles);
          return res.status(400).json({
            success: false,
            error: "Invalid documentsMeta payload."
          });
        }
      }

      // Verify actual magic bytes of every uploaded file
      const verifiedFileMimes = [];
      for (const file of uploadedFiles) {
        const detectedMime = detectMagicMime(file.path);
        if (!detectedMime) {
          cleanupUploadedFiles(uploadedFiles);
          return res.status(400).json({
            success: false,
            error: `Invalid or corrupted file content for "${file.originalname}". Only authentic PDF, PNG, JPG, or WEBP files are accepted.`
          });
        }
        verifiedFileMimes.push(detectedMime);
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const ownership = await checkPropertyOwnership(client, parkingId, req.ownerUid);
        if (ownership.notFound) {
          await client.query("ROLLBACK");
          cleanupUploadedFiles(uploadedFiles);
          return res.status(404).json({ success: false, error: "Property not found." });
        }
        if (ownership.forbidden) {
          await client.query("ROLLBACK");
          cleanupUploadedFiles(uploadedFiles);
          return res.status(403).json({
            success: false,
            error: "Forbidden: You can only submit verification for your own properties."
          });
        }

        const prevStatus = ownership.property.verification_status || "NOT_SUBMITTED";
        const actionType =
          prevStatus === "REJECTED" || prevStatus === "ACTION_REQUIRED" || prevStatus === "PENDING"
            ? "RESUBMITTED"
            : "SUBMITTED";

        const subRes = await client.query(
          `INSERT INTO property_verifications (parking_id, owner_user_id, verification_type, status)
           VALUES ($1, $2, $3, 'PENDING')
           RETURNING *`,
          [parkingId, req.ownerUid, verificationType]
        );
        const submission = subRes.rows[0];

        const allowedDocTypes = ALLOWED_DOCUMENT_TYPES[verificationType];
        const insertedDocs = [];

        for (let i = 0; i < uploadedFiles.length; i++) {
          const file = uploadedFiles[i];
          const meta = documentsMeta[i] || {};
          const rawDocType = String(meta.documentType || "").trim();
          const docType = rawDocTypesafe(rawDocType, allowedDocTypes);
          const description =
            typeof meta.description === "string" ? meta.description.trim().slice(0, 500) : null;

          const docRes = await client.query(
            `INSERT INTO property_verification_documents (
               verification_id, parking_id, owner_user_id, verification_type,
               document_type, description, original_filename, stored_filename,
               mime_type, file_size, status
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING')
             RETURNING *`,
            [
              submission.id,
              parkingId,
              req.ownerUid,
              verificationType,
              docType,
              description || null,
              file.originalname,
              file.filename,
              verifiedFileMimes[i],
              file.size
            ]
          );
          insertedDocs.push(formatDocumentRow(docRes.rows[0], false));
        }

        await client.query(
          `UPDATE parkings
           SET verification_status = 'PENDING',
               verification_type = $1,
               verification_remarks = NULL,
               verification_submitted_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [verificationType, parkingId]
        );

        await client.query(
          `INSERT INTO property_verification_history (
             parking_id, verification_id, actor_user_id, action, previous_status, new_status, remarks
           )
           VALUES ($1, $2, $3, $4, $5, 'PENDING', $6)`,
          [
            parkingId,
            submission.id,
            req.ownerUid,
            actionType,
            prevStatus,
            `${uploadedFiles.length} ${verificationType.toLowerCase()} document(s) submitted for review.`
          ]
        );

        await client.query("COMMIT");

        return res.status(201).json({
          success: true,
          message: "Verification documents submitted successfully and queued for admin review.",
          submission: {
            id: submission.id,
            parkingId: String(parkingId),
            verificationType,
            status: "PENDING",
            submittedAt: submission.submitted_at,
            documents: insertedDocs
          }
        });
      } catch (txErr) {
        await client.query("ROLLBACK");
        cleanupUploadedFiles(uploadedFiles);
        console.error("[Owner Verification Submit Error]:", txErr.message);
        return res.status(500).json({
          success: false,
          error: "Failed to submit property verification documents."
        });
      } finally {
        client.release();
      }
    });
  });

  return router;
}

function rawDocTypesafe(rawDocType, allowedList) {
  if (!rawDocType) return allowedList[0];
  const matched = allowedList.find((t) => t.toLowerCase() === rawDocType.toLowerCase());
  return matched || rawDocType.slice(0, 100);
}

function createOwnerAccountPortfolioRouter({ pool, authenticateToken }) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get("/", async (req, res) => {
    try {
      if (req.user?.role !== "owner") {
        return res.status(403).json({
          success: false,
          error: "Access denied. Owner account required."
        });
      }

      const uid = parseInt(req.user.id, 10);
      if (!Number.isInteger(uid) || uid <= 0) {
        return res.status(401).json({ success: false, error: "Invalid user session." });
      }

      const [userRes, parkOwnerRes, hydrated] = await Promise.all([
        pool.query(
          `SELECT id, name, email, phone, phone_verified, role, wallet, created_at
           FROM users
           WHERE id = $1`,
          [uid]
        ),
        pool.query("SELECT * FROM park_owners WHERE user_id = $1", [uid]),
        hydrateOwnerProperties(pool, uid)
      ]);

      if (userRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Owner account not found." });
      }

      const u = userRes.rows[0];
      const po = parkOwnerRes.rows[0] || null;

      return res.json({
        success: true,
        account: {
          id: String(u.id),
          name: u.name,
          email: u.email,
          phone: u.phone || "",
          phoneVerified: Boolean(u.phone_verified),
          role: u.role,
          wallet: Number(u.wallet || 0),
          accountStatus: "ACTIVE",
          createdAt: u.created_at
        },
        businessProfile: po
          ? {
              id: po.id,
              ownerName: po.owner_name,
              businessName: po.business_name,
              contactNumber: po.contact_number,
              email: po.email,
              verificationStatus: po.verification_status
            }
          : null,
        verificationSummary: hydrated.summary,
        properties: hydrated.properties
      });
    } catch (err) {
      console.error("[Owner Account Portfolio Error]:", err.message);
      return res.status(500).json({
        success: false,
        error: "Failed to load owner account portfolio."
      });
    }
  });

  return router;
}

function createAdminVerificationRouter({ pool, authenticateToken }) {
  const router = express.Router();
  router.use(authenticateToken);

  const requireAdmin = (req, res, next) => {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Admin privileges required to review property verifications."
      });
    }
    const adminUid = parseInt(req.user.id, 10);
    if (!Number.isInteger(adminUid) || adminUid <= 0) {
      return res.status(401).json({ success: false, error: "Invalid admin session." });
    }
    req.adminUid = adminUid;
    return next();
  };

  // GET /api/admin/verifications
  router.get("/", requireAdmin, async (req, res) => {
    try {
      const statusFilter = String(req.query.status || "ALL").trim().toUpperCase();
      const params = [];
      let whereClause = "WHERE p.verification_status != 'NOT_SUBMITTED'";
      if (statusFilter !== "ALL" && VALID_VERIFICATION_STATUSES.includes(statusFilter)) {
        params.push(statusFilter);
        whereClause = `WHERE p.verification_status = $1`;
      }

      const propsRes = await pool.query(
        `SELECT p.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone
         FROM parkings p
         LEFT JOIN users u ON u.id::text = p.owner_id
         ${whereClause}
         ORDER BY p.verification_submitted_at DESC NULLS LAST, p.id DESC`,
        params
      );

      if (propsRes.rows.length === 0) {
        return res.json({ success: true, verifications: [] });
      }

      const propIds = propsRes.rows.map((r) => r.id);
      const [docsRes, histRes] = await Promise.all([
        pool.query(
          `SELECT * FROM property_verification_documents
           WHERE parking_id = ANY($1::int[])
           ORDER BY uploaded_at DESC, id DESC`,
          [propIds]
        ),
        pool.query(
          `SELECT * FROM property_verification_history
           WHERE parking_id = ANY($1::int[])
           ORDER BY created_at DESC, id DESC`,
          [propIds]
        )
      ]);

      const docsByProp = new Map();
      for (const d of docsRes.rows) {
        if (!docsByProp.has(d.parking_id)) docsByProp.set(d.parking_id, []);
        docsByProp.get(d.parking_id).push(formatDocumentRow(d, true));
      }

      const histByProp = new Map();
      for (const h of histRes.rows) {
        if (!histByProp.has(h.parking_id)) histByProp.set(h.parking_id, []);
        histByProp.get(h.parking_id).push(formatHistoryRow(h));
      }

      const verifications = propsRes.rows.map((p) => ({
        parkingId: String(p.id),
        title: p.title,
        location: p.location,
        totalCapacity: computeTotalCapacity(p.slots),
        ownerId: p.owner_id,
        ownerName: p.owner_name || "Owner",
        ownerEmail: p.owner_email || "",
        ownerPhone: p.owner_phone || p.phone || "",
        verificationStatus: p.verification_status || "NOT_SUBMITTED",
        verificationType: p.verification_type || null,
        verificationRemarks: p.verification_remarks || "",
        submittedAt: p.verification_submitted_at,
        reviewedAt: p.verification_reviewed_at,
        documents: docsByProp.get(p.id) || [],
        history: histByProp.get(p.id) || []
      }));

      return res.json({ success: true, verifications });
    } catch (err) {
      console.error("[Admin Verifications List Error]:", err.message);
      return res.status(500).json({ success: false, error: "Failed to load verification requests." });
    }
  });

  // GET /api/admin/verifications/documents/:docId/file
  router.get("/documents/:docId/file", requireAdmin, async (req, res) => {
    try {
      const docId = parseInt(req.params.docId, 10);
      if (!Number.isInteger(docId) || docId <= 0) {
        return res.status(400).json({ success: false, error: "Invalid document ID." });
      }
      const docRes = await pool.query(
        "SELECT * FROM property_verification_documents WHERE id = $1",
        [docId]
      );
      if (docRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Document not found." });
      }
      return streamPrivateDocument(res, docRes.rows[0]);
    } catch (err) {
      console.error("[Admin Document Stream Error]:", err.message);
      return res.status(500).json({ success: false, error: "Failed to retrieve document." });
    }
  });

  // PUT /api/admin/verifications/:parkingId/review
  router.put("/:parkingId/review", requireAdmin, async (req, res) => {
    const parkingId = parseInt(req.params.parkingId, 10);
    if (!Number.isInteger(parkingId) || parkingId <= 0) {
      return res.status(400).json({ success: false, error: "Invalid property ID." });
    }

    const decision = String(req.body?.decision || "").trim().toUpperCase();
    const remarks = typeof req.body?.remarks === "string" ? req.body.remarks.trim() : "";

    const decisionToStatus = {
      APPROVE: "APPROVED",
      APPROVED: "APPROVED",
      REJECT: "REJECTED",
      REJECTED: "REJECTED",
      ACTION_REQUIRED: "ACTION_REQUIRED"
    };

    const nextStatus = decisionToStatus[decision];
    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        error: "decision must be APPROVE, REJECT, or ACTION_REQUIRED."
      });
    }

    if ((nextStatus === "REJECTED" || nextStatus === "ACTION_REQUIRED") && remarks.length < 3) {
      return res.status(400).json({
        success: false,
        error: "Please provide a clear reason/remarks when rejecting or requesting document changes."
      });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const pRes = await client.query("SELECT * FROM parkings WHERE id = $1 FOR UPDATE", [parkingId]);
      if (pRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ success: false, error: "Property not found." });
      }

      const property = pRes.rows[0];
      if (String(property.owner_id) === String(req.adminUid)) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          success: false,
          error: "Forbidden: Owners cannot approve or review their own properties."
        });
      }

      const prevStatus = property.verification_status || "NOT_SUBMITTED";
      if (prevStatus === "NOT_SUBMITTED") {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          error: "Cannot review a property that has not submitted verification documents."
        });
      }

      const latestSubRes = await client.query(
        `SELECT * FROM property_verifications
         WHERE parking_id = $1
         ORDER BY submitted_at DESC, id DESC
         LIMIT 1`,
        [parkingId]
      );
      const latestSub = latestSubRes.rows[0] || null;

      await client.query(
        `UPDATE parkings
         SET verification_status = $1,
             verification_remarks = $2,
             verification_reviewed_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $3`,
        [nextStatus, remarks || null, parkingId]
      );

      if (latestSub) {
        await client.query(
          `UPDATE property_verifications
           SET status = $1,
               admin_remarks = $2,
               reviewed_by = $3,
               reviewed_at = CURRENT_TIMESTAMP
           WHERE id = $4`,
          [nextStatus, remarks || null, req.adminUid, latestSub.id]
        );

        await client.query(
          `UPDATE property_verification_documents
           SET status = $1
           WHERE verification_id = $2`,
          [nextStatus, latestSub.id]
        );
      }

      await client.query(
        `INSERT INTO property_verification_history (
           parking_id, verification_id, actor_user_id, action, previous_status, new_status, remarks
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          parkingId,
          latestSub ? latestSub.id : null,
          req.adminUid,
          nextStatus,
          prevStatus,
          nextStatus,
          remarks || (nextStatus === "APPROVED" ? "Property ownership/authorization verified." : "")
        ]
      );

      await client.query("COMMIT");

      return res.json({
        success: true,
        message: `Property verification updated to ${nextStatus}.`,
        parkingId: String(parkingId),
        verificationStatus: nextStatus,
        remarks: remarks || ""
      });
    } catch (txErr) {
      await client.query("ROLLBACK");
      console.error("[Admin Verification Review Error]:", txErr.message);
      return res.status(500).json({ success: false, error: "Failed to review verification." });
    } finally {
      client.release();
    }
  });

  return router;
}

module.exports = {
  initPropertyVerificationSchema,
  createOwnerVerificationRouter,
  createOwnerAccountPortfolioRouter,
  createAdminVerificationRouter,
  VALID_VERIFICATION_STATUSES,
  VALID_VERIFICATION_TYPES,
  ALLOWED_DOCUMENT_TYPES,
  PRIVATE_VERIFICATION_DIR
};
