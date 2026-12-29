function buildDemoSlots(prefix, config) {
  const slots = [];
  let idx = 1;
  const pushGroup = (count, vehicleCategory, status) => {
    for (let i = 0; i < count; i += 1) {
      slots.push({
        id: `${prefix}-${idx}`,
        slotNumber: `${prefix}-${String(idx).padStart(2, '0')}`,
        vehicleCategory,
        status
      });
      idx += 1;
    }
  };

  pushGroup(config.availableCar, 'CAR', 'AVAILABLE');
  pushGroup(config.occupiedCar, 'CAR', 'OCCUPIED');
  pushGroup(config.reservedCar, 'CAR', 'RESERVED');
  pushGroup(config.availableEv, 'EV', 'AVAILABLE');
  pushGroup(config.occupiedEv, 'EV', 'OCCUPIED');
  pushGroup(config.availableBike, 'BIKE', 'AVAILABLE');
  pushGroup(config.occupiedBike, 'BIKE', 'OCCUPIED');
  pushGroup(config.unavailable, 'CAR', 'UNAVAILABLE');
  return slots;
}

function isoMinutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

export function fetchDemoMonitoringData() {
  const facilities = [
    {
      id: 'demo-fac-1',
      name: 'Apex Corporate Hub Parking',
      location: 'Sector 62, Noida, UP',
      status: 'ACTIVE',
      slots: buildDemoSlots('A', {
        availableCar: 5,
        occupiedCar: 16,
        reservedCar: 3,
        availableEv: 2,
        occupiedEv: 4,
        availableBike: 1,
        occupiedBike: 4,
        unavailable: 1
      })
    },
    {
      id: 'demo-fac-2',
      name: 'Metro Plaza Multi-Level Garage',
      location: 'Connaught Place, New Delhi',
      status: 'ACTIVE',
      slots: buildDemoSlots('M', {
        availableCar: 6,
        occupiedCar: 22,
        reservedCar: 2,
        availableEv: 2,
        occupiedEv: 6,
        availableBike: 2,
        occupiedBike: 6,
        unavailable: 2
      })
    },
    {
      id: 'demo-fac-3',
      name: 'CyberGreen Tech Park Bay',
      location: 'DLF Cyber City, Gurugram, HR',
      status: 'ACTIVE',
      slots: buildDemoSlots('C', {
        availableCar: 6,
        occupiedCar: 9,
        reservedCar: 2,
        availableEv: 3,
        occupiedEv: 2,
        availableBike: 2,
        occupiedBike: 3,
        unavailable: 1
      })
    }
  ].map((fac) => {
    const totalSlots = fac.slots.length;
    const occupiedSlots = fac.slots.filter((s) => s.status === 'OCCUPIED').length;
    const availableSlots = fac.slots.filter((s) => s.status === 'AVAILABLE').length;
    const reservedSlots = fac.slots.filter((s) => s.status === 'RESERVED').length;
    const unavailableSlots = fac.slots.filter((s) => s.status === 'UNAVAILABLE').length;
    const occupancyPercent = Math.round((occupiedSlots / totalSlots) * 100);

    return {
      ...fac,
      totalSlots,
      occupiedSlots,
      availableSlots,
      reservedSlots,
      unavailableSlots,
      occupancyPercent
    };
  });

  const cameras = [
    {
      id: 'CAM-N62-ENT01',
      name: 'North Gate ANPR Entry',
      category: 'Entrance Camera',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      location: 'Main Boom Barrier — Lane 1',
      status: 'Connected',
      lastDetectedVehicle: 'UP 16 CD 8842',
      lastDetectionAt: isoMinutesAgo(2),
      fps: '24 FPS (Simulated)',
      resolution: '1080p HD (Placeholder)',
      isSimulated: true
    },
    {
      id: 'CAM-N62-BAY02',
      name: 'Basement Level-1 Overview',
      category: 'Parking Area Camera',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      location: 'B1 Central Aisle — Bays A01–A20',
      status: 'Connected',
      lastDetectedVehicle: 'DL 01 AB 4521',
      lastDetectionAt: isoMinutesAgo(5),
      fps: '15 FPS (Simulated)',
      resolution: '2K Wide (Placeholder)',
      isSimulated: true
    },
    {
      id: 'CAM-CP-ENT01',
      name: 'Outer Circle Entry Gate',
      category: 'Entrance Camera',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      location: 'Entry Ramp A',
      status: 'Connected',
      lastDetectedVehicle: 'DL 08 CZ 9012',
      lastDetectionAt: isoMinutesAgo(1),
      fps: '24 FPS (Simulated)',
      resolution: '1080p HD (Placeholder)',
      isSimulated: true
    },
    {
      id: 'CAM-CP-EXT02',
      name: 'Plaza Exit Lane Scanner',
      category: 'Exit Camera',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      location: 'Exit Barrier B',
      status: 'Disconnected',
      lastDetectedVehicle: 'HR 26 DK 1903',
      lastDetectionAt: isoMinutesAgo(47),
      fps: '0 FPS (Offline)',
      resolution: '1080p HD (Placeholder)',
      isSimulated: true
    },
    {
      id: 'CAM-GGN-ENT01',
      name: 'CyberHub Tower Entry',
      category: 'Entrance Camera',
      facilityId: 'demo-fac-3',
      facilityName: 'CyberGreen Tech Park Bay',
      location: 'Tower B Entry Gate',
      status: 'Connected',
      lastDetectedVehicle: 'HR 55 AT 3319',
      lastDetectionAt: isoMinutesAgo(6),
      fps: '24 FPS (Simulated)',
      resolution: '1080p HD (Placeholder)',
      isSimulated: true
    },
    {
      id: 'CAM-GGN-EXT01',
      name: 'Tower Exit & EV Bay Cam',
      category: 'Exit Camera',
      facilityId: 'demo-fac-3',
      facilityName: 'CyberGreen Tech Park Bay',
      location: 'EV Zone & Exit Gate',
      status: 'Connected',
      lastDetectedVehicle: 'MH 12 PQ 3390',
      lastDetectionAt: isoMinutesAgo(11),
      fps: '20 FPS (Simulated)',
      resolution: '1080p HD (Placeholder)',
      isSimulated: true
    }
  ];

  // Attach connected camera counts to facilities
  const enrichedFacilities = facilities.map((fac) => {
    const facCams = cameras.filter((c) => c.facilityId === fac.id);
    const connectedCount = facCams.filter((c) => c.status === 'Connected').length;
    return {
      ...fac,
      connectedCameras: connectedCount,
      totalCameras: facCams.length,
      monitoringStatus: connectedCount > 0 ? 'Simulated Monitoring Active' : 'No Camera Connected'
    };
  });

  const anprEvents = [
    {
      id: 'ANPR-901',
      vehicleNumber: 'DL 08 CZ 9012',
      vehicleType: 'Car',
      confidence: 98.6,
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      cameraId: 'CAM-CP-ENT01',
      cameraName: 'Outer Circle Entry Gate',
      timestamp: isoMinutesAgo(1),
      authorizationStatus: 'Authorized',
      recognitionStatus: 'Matched',
      capturedImageUrl: `${process.env.PUBLIC_URL || ''}/anpr-capture-1.jpg`,
      isSimulated: true
    },
    {
      id: 'ANPR-902',
      vehicleNumber: 'UP 16 CD 8842',
      vehicleType: 'EV',
      confidence: 97.2,
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      cameraId: 'CAM-N62-ENT01',
      cameraName: 'North Gate ANPR Entry',
      timestamp: isoMinutesAgo(2),
      authorizationStatus: 'Authorized',
      recognitionStatus: 'Matched',
      capturedImageUrl: `${process.env.PUBLIC_URL || ''}/anpr-capture-2.jpg`,
      isSimulated: true
    },
    {
      id: 'ANPR-903',
      vehicleNumber: 'HR 55 AT 3319',
      vehicleType: 'Car',
      confidence: 94.8,
      facilityId: 'demo-fac-3',
      facilityName: 'CyberGreen Tech Park Bay',
      cameraId: 'CAM-GGN-ENT01',
      cameraName: 'CyberHub Tower Entry',
      timestamp: isoMinutesAgo(6),
      authorizationStatus: 'Unauthorized',
      recognitionStatus: 'Flagged',
      capturedImageUrl: `${process.env.PUBLIC_URL || ''}/anpr-capture-3.jpg`,
      isSimulated: true
    },
    {
      id: 'ANPR-904',
      vehicleNumber: 'UNREADABLE-77X',
      vehicleType: 'Bike',
      confidence: 54.1,
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      cameraId: 'CAM-N62-BAY02',
      cameraName: 'Basement Level-1 Overview',
      timestamp: isoMinutesAgo(14),
      authorizationStatus: 'Pending Review',
      recognitionStatus: 'Low Confidence',
      capturedImageUrl: `${process.env.PUBLIC_URL || ''}/anpr-capture-4.jpg`,
      isSimulated: true
    }
  ];

  const alerts = [
    {
      id: 'ALT-101',
      category: 'Unauthorized vehicle detected',
      title: 'Unauthorized Vehicle Detected',
      description: 'Vehicle HR 55 AT 3319 entered Tower B without an active pass or booking.',
      facilityId: 'demo-fac-3',
      facilityName: 'CyberGreen Tech Park Bay',
      timestamp: isoMinutesAgo(6),
      severity: 'High',
      isSimulated: true
    },
    {
      id: 'ALT-102',
      category: 'Camera disconnected',
      title: 'Camera Disconnected',
      description: 'CAM-CP-EXT02 (Plaza Exit Lane Scanner) stopped sending heartbeat packets.',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      timestamp: isoMinutesAgo(47),
      severity: 'High',
      isSimulated: true
    },
    {
      id: 'ALT-103',
      category: 'Parking occupancy threshold exceeded',
      title: 'Occupancy Threshold Exceeded (>70%)',
      description: 'Metro Plaza Multi-Level Garage reached 71% occupancy during peak evening hours.',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      timestamp: isoMinutesAgo(9),
      severity: 'Medium',
      isSimulated: true
    },
    {
      id: 'ALT-104',
      category: 'Unknown number plate',
      title: 'Unknown Number Plate',
      description: 'Partial plate capture (54.1% confidence) at Basement Level-1 Overview.',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      timestamp: isoMinutesAgo(14),
      severity: 'Medium',
      isSimulated: true
    },
    {
      id: 'ALT-105',
      category: 'Unexpected vehicle activity',
      title: 'Unexpected Vehicle Activity',
      description: 'Vehicle parked across EV reserved bay A-25 without charging session.',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      timestamp: isoMinutesAgo(23),
      severity: 'Low',
      isSimulated: true
    }
  ];

  const activity = [
    {
      id: 'ACT-501',
      vehicleNumber: 'DL 08 CZ 9012',
      vehicleType: 'Car',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      cameraName: 'Outer Circle Entry Gate',
      cameraId: 'CAM-CP-ENT01',
      timestamp: isoMinutesAgo(1),
      recognitionStatus: 'Matched (98.6%)',
      authorizationStatus: 'Authorized',
      eventType: 'Entry',
      isSimulated: true
    },
    {
      id: 'ACT-502',
      vehicleNumber: 'UP 16 CD 8842',
      vehicleType: 'EV',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      cameraName: 'North Gate ANPR Entry',
      cameraId: 'CAM-N62-ENT01',
      timestamp: isoMinutesAgo(2),
      recognitionStatus: 'Matched (97.2%)',
      authorizationStatus: 'Authorized',
      eventType: 'Entry',
      isSimulated: true
    },
    {
      id: 'ACT-503',
      vehicleNumber: 'DL 01 AB 4521',
      vehicleType: 'Car',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      cameraName: 'Basement Level-1 Overview',
      cameraId: 'CAM-N62-BAY02',
      timestamp: isoMinutesAgo(5),
      recognitionStatus: 'Matched (96.5%)',
      authorizationStatus: 'Authorized',
      eventType: 'Entry',
      isSimulated: true
    },
    {
      id: 'ACT-504',
      vehicleNumber: 'HR 55 AT 3319',
      vehicleType: 'Car',
      facilityId: 'demo-fac-3',
      facilityName: 'CyberGreen Tech Park Bay',
      cameraName: 'CyberHub Tower Entry',
      cameraId: 'CAM-GGN-ENT01',
      timestamp: isoMinutesAgo(6),
      recognitionStatus: 'Flagged (94.8%)',
      authorizationStatus: 'Unauthorized',
      eventType: 'Entry',
      isSimulated: true
    },
    {
      id: 'ACT-505',
      vehicleNumber: 'MH 12 PQ 3390',
      vehicleType: 'EV',
      facilityId: 'demo-fac-3',
      facilityName: 'CyberGreen Tech Park Bay',
      cameraName: 'Tower Exit & EV Bay Cam',
      cameraId: 'CAM-GGN-EXT01',
      timestamp: isoMinutesAgo(11),
      recognitionStatus: 'Matched (99.1%)',
      authorizationStatus: 'Authorized',
      eventType: 'Exit',
      isSimulated: true
    },
    {
      id: 'ACT-506',
      vehicleNumber: 'UNREADABLE-77X',
      vehicleType: 'Bike',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      cameraName: 'Basement Level-1 Overview',
      cameraId: 'CAM-N62-BAY02',
      timestamp: isoMinutesAgo(14),
      recognitionStatus: 'Low Confidence (54.1%)',
      authorizationStatus: 'Pending Review',
      eventType: 'Entry',
      isSimulated: true
    },
    {
      id: 'ACT-507',
      vehicleNumber: 'KA 05 MN 7720',
      vehicleType: 'Car',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      cameraName: 'Outer Circle Entry Gate',
      cameraId: 'CAM-CP-ENT01',
      timestamp: isoMinutesAgo(27),
      recognitionStatus: 'Matched (97.9%)',
      authorizationStatus: 'Authorized',
      eventType: 'Entry',
      isSimulated: true
    },
    {
      id: 'ACT-508',
      vehicleNumber: 'UP 14 EF 6104',
      vehicleType: 'Bike',
      facilityId: 'demo-fac-1',
      facilityName: 'Apex Corporate Hub Parking',
      cameraName: 'North Gate ANPR Entry',
      cameraId: 'CAM-N62-ENT01',
      timestamp: isoMinutesAgo(35),
      recognitionStatus: 'Matched (95.4%)',
      authorizationStatus: 'Authorized',
      eventType: 'Exit',
      isSimulated: true
    },
    {
      id: 'ACT-509',
      vehicleNumber: 'HR 26 DK 1903',
      vehicleType: 'Truck',
      facilityId: 'demo-fac-2',
      facilityName: 'Metro Plaza Multi-Level Garage',
      cameraName: 'Plaza Exit Lane Scanner',
      cameraId: 'CAM-CP-EXT02',
      timestamp: isoMinutesAgo(47),
      recognitionStatus: 'Matched (96.0%)',
      authorizationStatus: 'Authorized',
      eventType: 'Exit',
      isSimulated: true
    }
  ];

  const totalSlots = enrichedFacilities.reduce((acc, f) => acc + f.totalSlots, 0);
  const occupiedSlots = enrichedFacilities.reduce((acc, f) => acc + f.occupiedSlots, 0);
  const availableSlots = enrichedFacilities.reduce((acc, f) => acc + f.availableSlots, 0);
  const reservedSlots = enrichedFacilities.reduce((acc, f) => acc + f.reservedSlots, 0);
  const unavailableSlots = enrichedFacilities.reduce((acc, f) => acc + f.unavailableSlots, 0);
  const connectedCameras = cameras.filter((c) => c.status === 'Connected').length;
  const disconnectedCameras = cameras.length - connectedCameras;

  return {
    mode: 'DEMO',
    hasFacilities: true,
    lastUpdated: new Date().toISOString(),
    summary: {
      totalFacilities: enrichedFacilities.length,
      totalSlots,
      occupiedSlots,
      availableSlots,
      reservedSlots,
      unavailableSlots,
      occupancyPercent: totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0,
      vehiclesDetected: activity.length,
      connectedCameras,
      disconnectedCameras,
      activeAlerts: alerts.length
    },
    facilities: enrichedFacilities,
    cameras,
    anprEvents,
    alerts,
    activity
  };
}
