const express = require("express");
const { resolveParkOwnerIdByUserId } = require("./parkingOwners");

function parseSlotsFallback(rawSlots) {
  let slots = [];
  if (Array.isArray(rawSlots)) {
    slots = rawSlots;
  } else if (typeof rawSlots === "string") {
    try {
      const parsed = JSON.parse(rawSlots);
      if (Array.isArray(parsed)) slots = parsed;
    } catch (_) {
      slots = [];
    }
  }

  let total = 0;
  let available = 0;
  const slotLayout = [];

  for (const item of slots) {
    const category = String(item?.type || "CAR").toUpperCase();
    const itemTotal = Math.max(0, parseInt(item?.total, 10) || 0);
    const itemAvail = Math.max(
      0,
      Math.min(itemTotal, item?.available !== undefined ? parseInt(item.available, 10) : itemTotal)
    );
    total += itemTotal;
    available += itemAvail;

    for (let i = 1; i <= itemTotal; i++) {
      slotLayout.push({
        id: `${category}-${i}`,
        slotNumber: `${category}-${String(i).padStart(2, "0")}`,
        vehicleCategory: category,
        status: i <= itemAvail ? "AVAILABLE" : "OCCUPIED"
      });
    }
  }

  return {
    total,
    available,
    occupied: Math.max(0, total - available),
    reserved: 0,
    unavailable: 0,
    slotLayout
  };
}

function createAiMonitoringRouter({ pool, authenticateToken }) {
  const router = express.Router();

  router.use(authenticateToken);

  /**
   * GET /api/owners/ai-monitoring
   * Returns owner-isolated facility, slot occupancy, and vehicle entry/exit data.
   * Never accepts or trusts an ownerId from query/body — always uses req.user.id.
   */
  router.get("/", async (req, res) => {
    try {
      if (req.user?.role !== "owner") {
        return res.status(403).json({
          success: false,
          error: "Access denied. Owner account required for AI Monitoring."
        });
      }

      const uid = parseInt(req.user.id, 10);
      if (!Number.isInteger(uid) || uid <= 0) {
        return res.status(401).json({
          success: false,
          error: "Invalid authenticated owner session."
        });
      }

      const parkOwnerId = await resolveParkOwnerIdByUserId(pool, uid);

      const facilitiesRes = parkOwnerId
        ? await pool.query(
            `SELECT id, title, location, city, state, parking_status, slots
             FROM parkings
             WHERE owner_id = $1 OR park_owner_id = $2
             ORDER BY id ASC`,
            [String(uid), parkOwnerId]
          )
        : await pool.query(
            `SELECT id, title, location, city, state, parking_status, slots
             FROM parkings
             WHERE owner_id = $1
             ORDER BY id ASC`,
            [String(uid)]
          );

      const facilityRows = facilitiesRes.rows;

      if (facilityRows.length === 0) {
        return res.json({
          success: true,
          mode: "LIVE",
          hasFacilities: false,
          lastUpdated: new Date().toISOString(),
          summary: {
            totalFacilities: 0,
            totalSlots: 0,
            occupiedSlots: 0,
            availableSlots: 0,
            reservedSlots: 0,
            unavailableSlots: 0,
            occupancyPercent: 0,
            vehiclesDetected: 0,
            connectedCameras: 0,
            disconnectedCameras: 0,
            activeAlerts: 0
          },
          facilities: [],
          cameras: [],
          anprEvents: [],
          alerts: [],
          activity: []
        });
      }

      const siteIds = facilityRows.map((f) => f.id);
      const siteIdStrings = siteIds.map((id) => String(id));

      const [slotsRes, bookingsRes] = await Promise.all([
        pool.query(
          `SELECT id, parking_site_id, slot_number, vehicle_category, slot_status
           FROM parking_slots
           WHERE parking_site_id = ANY($1::int[])
           ORDER BY parking_site_id ASC, id ASC`,
          [siteIds]
        ),
        pool.query(
          `SELECT id, parking_id, parking_name, vehicle_type, vehicle_no, status, date, entry_time, exit_time
           FROM bookings
           WHERE parking_id = ANY($1::text[])
           ORDER BY COALESCE(entry_time, date) DESC
           LIMIT 100`,
          [siteIdStrings]
        )
      ]);

      const slotsBySite = new Map();
      for (const row of slotsRes.rows) {
        if (!slotsBySite.has(row.parking_site_id)) {
          slotsBySite.set(row.parking_site_id, []);
        }
        slotsBySite.get(row.parking_site_id).push(row);
      }

      let totalSlots = 0;
      let occupiedSlots = 0;
      let availableSlots = 0;
      let reservedSlots = 0;
      let unavailableSlots = 0;

      const facilities = facilityRows.map((site) => {
        const dbSlots = slotsBySite.get(site.id) || [];
        let counts;

        if (dbSlots.length > 0) {
          let avail = 0;
          let occ = 0;
          let resv = 0;
          let maint = 0;
          const layout = dbSlots.map((s) => {
            const st = String(s.slot_status || "AVAILABLE").toUpperCase();
            if (st === "AVAILABLE") avail += 1;
            else if (st === "OCCUPIED") occ += 1;
            else if (st === "RESERVED") resv += 1;
            else maint += 1;

            return {
              id: String(s.id),
              slotNumber: s.slot_number,
              vehicleCategory: s.vehicle_category,
              status: st === "MAINTENANCE" ? "UNAVAILABLE" : st
            };
          });

          counts = {
            total: dbSlots.length,
            available: avail,
            occupied: occ,
            reserved: resv,
            unavailable: maint,
            slotLayout: layout
          };
        } else {
          counts = parseSlotsFallback(site.slots);
        }

        totalSlots += counts.total;
        occupiedSlots += counts.occupied;
        availableSlots += counts.available;
        reservedSlots += counts.reserved;
        unavailableSlots += counts.unavailable;

        const occPct = counts.total > 0 ? Math.round((counts.occupied / counts.total) * 100) : 0;

        return {
          id: String(site.id),
          name: site.title,
          location: [site.location, site.city, site.state].filter(Boolean).join(", "),
          status: site.parking_status || "ACTIVE",
          totalSlots: counts.total,
          occupiedSlots: counts.occupied,
          availableSlots: counts.available,
          reservedSlots: counts.reserved,
          unavailableSlots: counts.unavailable,
          occupancyPercent: occPct,
          connectedCameras: 0,
          monitoringStatus: "No Camera Connected",
          slots: counts.slotLayout
        };
      });

      const activity = bookingsRes.rows.map((b) => {
        const eventTime = b.exit_time || b.entry_time || b.date;
        const eventType = b.exit_time ? "Exit" : b.entry_time ? "Entry" : "Booking";
        return {
          id: `BK-${b.id}`,
          vehicleNumber: b.vehicle_no || "Not Provided",
          vehicleType: b.vehicle_type || "Car",
          facilityId: String(b.parking_id),
          facilityName: b.parking_name || "Parking Facility",
          cameraName: "No Camera Connected",
          cameraId: null,
          timestamp: eventTime ? new Date(eventTime).toISOString() : null,
          recognitionStatus: "Manual / QR Record",
          authorizationStatus: b.status || "Booked",
          eventType
        };
      });

      const overallOccupancyPercent =
        totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0;

      return res.json({
        success: true,
        mode: "LIVE",
        hasFacilities: true,
        lastUpdated: new Date().toISOString(),
        summary: {
          totalFacilities: facilities.length,
          totalSlots,
          occupiedSlots,
          availableSlots,
          reservedSlots,
          unavailableSlots,
          occupancyPercent: overallOccupancyPercent,
          vehiclesDetected: activity.length,
          connectedCameras: 0,
          disconnectedCameras: 0,
          activeAlerts: 0
        },
        facilities,
        // No cameras, ANPR engines, or AI alerts are fabricated before hardware integration
        cameras: [],
        anprEvents: [],
        alerts: [],
        activity
      });
    } catch (err) {
      console.error("[Owner AI Monitoring Error]:", err.message);
      return res.status(500).json({
        success: false,
        error: "Failed to load AI monitoring telemetry."
      });
    }
  });

  return router;
}

module.exports = { createAiMonitoringRouter };
