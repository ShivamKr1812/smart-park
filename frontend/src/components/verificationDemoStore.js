// Centralized Demo/Live toggle + realistic sample verification dataset
// Flip VERIFICATION_DEMO_MODE to false (or set REACT_APP_VERIFICATION_DEMO_MODE=false)
// to load live PostgreSQL records from /api/owners/verifications/*.
const envVerifDemo = process.env.REACT_APP_VERIFICATION_DEMO_MODE;
export const VERIFICATION_DEMO_MODE =
  envVerifDemo !== undefined ? envVerifDemo !== 'false' : true;

function daysAgoIso(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function buildSampleDocSvgDataUrl({ title, docType, propertyName, propertyId, status, filename }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="540" viewBox="0 0 840 540">
    <rect width="840" height="540" fill="#f8fafc"/>
    <rect x="28" y="28" width="784" height="484" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="28" y="28" width="784" height="76" rx="16" fill="#1e3a5f"/>
    <text x="56" y="74" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#ffffff">PARKEASE AI — SAMPLE VERIFICATION DOCUMENT</text>
    <text x="56" y="146" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#f97316">${docType}</text>
    <text x="56" y="182" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#0f172a">${propertyName}</text>
    <text x="56" y="212" font-family="Arial, sans-serif" font-size="14" fill="#475569">Property ID: PROP-${propertyId}   |   File: ${filename}</text>
    <line x1="56" y1="238" x2="784" y2="238" stroke="#e2e8f0" stroke-width="1.5"/>
    <text x="56" y="276" font-family="Arial, sans-serif" font-size="14" fill="#334155">${title}</text>
    <text x="56" y="308" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Status: ${status} (Demo Mode Preview Document)</text>
    <rect x="56" y="345" width="728" height="120" rx="10" fill="#f1f5f9" stroke="#cbd5e1" stroke-dasharray="6 4"/>
    <text x="80" y="392" font-family="Arial, sans-serif" font-size="13" fill="#475569">This is a simulated verification document preview for demonstration purposes.</text>
    <text x="80" y="420" font-family="Arial, sans-serif" font-size="13" fill="#475569">Switch VERIFICATION_DEMO_MODE = false to load private uploaded files from PostgreSQL.</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

let demoPropertiesStore = [
  {
    id: '101',
    title: 'Apex Corporate Hub Parking',
    location: 'Plot 14, Sector 62, Noida, UP',
    price: 50,
    phone: '9876543210',
    totalCapacity: 48,
    verificationStatus: 'APPROVED',
    verificationType: 'OWNERSHIP',
    verificationRemarks: 'Verified Registry / Sale Deed matches registered facility address.',
    lastSubmittedAt: daysAgoIso(12),
    lastReviewedAt: daysAgoIso(10),
    documents: [
      {
        id: 1001,
        verificationId: 1,
        parkingId: 101,
        verificationType: 'OWNERSHIP',
        documentType: 'Registry / Sale Deed',
        description: 'Registered commercial parking sale deed (Pages 1-4)',
        originalFilename: 'Apex_Hub_Sale_Deed.svg',
        mimeType: 'image/svg+xml',
        fileSize: 412800,
        status: 'APPROVED',
        uploadedAt: daysAgoIso(12),
        demoPreviewUrl: buildSampleDocSvgDataUrl({
          title: 'Registered Commercial Property Ownership Deed — Sector 62, Noida',
          docType: 'Registry / Sale Deed',
          propertyName: 'Apex Corporate Hub Parking',
          propertyId: '101',
          status: 'APPROVED',
          filename: 'Apex_Hub_Sale_Deed.svg'
        })
      }
    ],
    history: [
      {
        id: 1,
        action: 'APPROVED',
        previousStatus: 'PENDING',
        newStatus: 'APPROVED',
        remarks: 'Verified Registry / Sale Deed matches registered facility address.',
        createdAt: daysAgoIso(10)
      },
      {
        id: 2,
        action: 'SUBMITTED',
        previousStatus: 'NOT_SUBMITTED',
        newStatus: 'PENDING',
        remarks: '1 ownership document(s) submitted for review.',
        createdAt: daysAgoIso(12)
      }
    ]
  },
  {
    id: '102',
    title: 'Metro Plaza Multi-Level Garage',
    location: 'Block B, Connaught Place, New Delhi',
    price: 80,
    phone: '9876543210',
    totalCapacity: 72,
    verificationStatus: 'PENDING',
    verificationType: 'AUTHORIZATION',
    verificationRemarks: '',
    lastSubmittedAt: daysAgoIso(1),
    lastReviewedAt: null,
    documents: [
      {
        id: 1002,
        verificationId: 2,
        parkingId: 102,
        verificationType: 'AUTHORIZATION',
        documentType: 'Lease / Rent Agreement',
        description: '5-year commercial parking operator lease agreement',
        originalFilename: 'Metro_Plaza_Lease_Agreement.svg',
        mimeType: 'image/svg+xml',
        fileSize: 628400,
        status: 'PENDING',
        uploadedAt: daysAgoIso(1),
        demoPreviewUrl: buildSampleDocSvgDataUrl({
          title: 'Commercial Operating Lease Agreement — Connaught Place',
          docType: 'Lease / Rent Agreement',
          propertyName: 'Metro Plaza Multi-Level Garage',
          propertyId: '102',
          status: 'PENDING',
          filename: 'Metro_Plaza_Lease_Agreement.svg'
        })
      },
      {
        id: 1003,
        verificationId: 2,
        parkingId: 102,
        verificationType: 'AUTHORIZATION',
        documentType: 'Authorization Letter',
        description: 'Signed NOC from Metro Plaza Society Board',
        originalFilename: 'Metro_Plaza_NOC_Letter.svg',
        mimeType: 'image/svg+xml',
        fileSize: 215040,
        status: 'PENDING',
        uploadedAt: daysAgoIso(1),
        demoPreviewUrl: buildSampleDocSvgDataUrl({
          title: 'Signed Property Operator Authorization Letter — Metro Plaza',
          docType: 'Authorization Letter',
          propertyName: 'Metro Plaza Multi-Level Garage',
          propertyId: '102',
          status: 'PENDING',
          filename: 'Metro_Plaza_NOC_Letter.svg'
        })
      }
    ],
    history: [
      {
        id: 3,
        action: 'SUBMITTED',
        previousStatus: 'NOT_SUBMITTED',
        newStatus: 'PENDING',
        remarks: '2 authorization document(s) submitted for review.',
        createdAt: daysAgoIso(1)
      }
    ]
  },
  {
    id: '103',
    title: 'CyberGreen Tech Park Bay',
    location: 'Phase II, DLF Cyber City, Gurugram',
    price: 60,
    phone: '9876543210',
    totalCapacity: 35,
    verificationStatus: 'ACTION_REQUIRED',
    verificationType: 'AUTHORIZATION',
    verificationRemarks: 'Authorization Letter is missing property owner signature and stamp. Please upload a signed copy.',
    lastSubmittedAt: daysAgoIso(5),
    lastReviewedAt: daysAgoIso(3),
    documents: [
      {
        id: 1004,
        verificationId: 3,
        parkingId: 103,
        verificationType: 'AUTHORIZATION',
        documentType: 'Authorization Letter',
        description: 'Initial authorization letter draft',
        originalFilename: 'CyberGreen_Auth_Draft.svg',
        mimeType: 'image/svg+xml',
        fileSize: 184320,
        status: 'ACTION_REQUIRED',
        uploadedAt: daysAgoIso(5),
        demoPreviewUrl: buildSampleDocSvgDataUrl({
          title: 'Authorization Letter (Pending Signature & Stamp)',
          docType: 'Authorization Letter',
          propertyName: 'CyberGreen Tech Park Bay',
          propertyId: '103',
          status: 'ACTION_REQUIRED',
          filename: 'CyberGreen_Auth_Draft.svg'
        })
      }
    ],
    history: [
      {
        id: 4,
        action: 'ACTION_REQUIRED',
        previousStatus: 'PENDING',
        newStatus: 'ACTION_REQUIRED',
        remarks: 'Authorization Letter is missing property owner signature and stamp. Please upload a signed copy.',
        createdAt: daysAgoIso(3)
      },
      {
        id: 5,
        action: 'SUBMITTED',
        previousStatus: 'NOT_SUBMITTED',
        newStatus: 'PENDING',
        remarks: '1 authorization document(s) submitted for review.',
        createdAt: daysAgoIso(5)
      }
    ]
  },
  {
    id: '104',
    title: 'Indirapuram Express Lot',
    location: 'Ahinsa Khand 2, Ghaziabad, UP',
    price: 40,
    phone: '9876543210',
    totalCapacity: 30,
    verificationStatus: 'REJECTED',
    verificationType: 'OWNERSHIP',
    verificationRemarks: 'Uploaded electricity bill is not accepted as ownership proof. Submit Registry / Sale Deed.',
    lastSubmittedAt: daysAgoIso(7),
    lastReviewedAt: daysAgoIso(6),
    documents: [
      {
        id: 1005,
        verificationId: 4,
        parkingId: 104,
        verificationType: 'OWNERSHIP',
        documentType: 'Other Ownership Proof',
        description: 'Utility bill copy',
        originalFilename: 'Utility_Bill_Scan.svg',
        mimeType: 'image/svg+xml',
        fileSize: 145200,
        status: 'REJECTED',
        uploadedAt: daysAgoIso(7),
        demoPreviewUrl: buildSampleDocSvgDataUrl({
          title: 'Rejected Document — Utility Bill Not Valid Ownership Proof',
          docType: 'Other Ownership Proof',
          propertyName: 'Indirapuram Express Lot',
          propertyId: '104',
          status: 'REJECTED',
          filename: 'Utility_Bill_Scan.svg'
        })
      }
    ],
    history: [
      {
        id: 6,
        action: 'REJECTED',
        previousStatus: 'PENDING',
        newStatus: 'REJECTED',
        remarks: 'Uploaded electricity bill is not accepted as ownership proof. Submit Registry / Sale Deed.',
        createdAt: daysAgoIso(6)
      },
      {
        id: 7,
        action: 'SUBMITTED',
        previousStatus: 'NOT_SUBMITTED',
        newStatus: 'PENDING',
        remarks: '1 ownership document(s) submitted for review.',
        createdAt: daysAgoIso(7)
      }
    ]
  },
  {
    id: '105',
    title: 'Noida City Center Deck',
    location: 'Sector 32, Noida, UP',
    price: 45,
    phone: '9876543210',
    totalCapacity: 60,
    verificationStatus: 'NOT_SUBMITTED',
    verificationType: null,
    verificationRemarks: '',
    lastSubmittedAt: null,
    lastReviewedAt: null,
    documents: [],
    history: []
  }
];

function computeSummary(properties) {
  const summary = {
    totalProperties: properties.length,
    approvedProperties: 0,
    pendingProperties: 0,
    rejectedProperties: 0,
    actionRequiredProperties: 0,
    notSubmittedProperties: 0
  };
  for (const p of properties) {
    const st = String(p.verificationStatus || 'NOT_SUBMITTED').toUpperCase();
    if (st === 'APPROVED') summary.approvedProperties += 1;
    else if (st === 'PENDING') summary.pendingProperties += 1;
    else if (st === 'REJECTED') summary.rejectedProperties += 1;
    else if (st === 'ACTION_REQUIRED') summary.actionRequiredProperties += 1;
    else summary.notSubmittedProperties += 1;
  }
  return summary;
}

function hydrateWithDocStatus(prop) {
  const count = prop.documents?.length || 0;
  return {
    ...prop,
    documentCount: count,
    documentSubmissionStatus:
      count > 0 ? `${count} Document${count === 1 ? '' : 's'} Submitted` : 'No Documents Uploaded'
  };
}

export function getDemoVerificationData() {
  const properties = demoPropertiesStore.map(hydrateWithDocStatus);
  return {
    properties,
    summary: computeSummary(properties)
  };
}

export function getDemoOwnerPortfolio(currentUser) {
  const data = getDemoVerificationData();
  return {
    account: {
      id: currentUser?._id || '1001',
      name: currentUser?.name || 'Punit Suman',
      email: currentUser?.email || 'owner@parkease.ai',
      phone: currentUser?.phone || '9876543210',
      phoneVerified: Boolean(currentUser?.phoneVerified ?? true),
      role: 'owner',
      wallet: Number(currentUser?.wallet ?? 450),
      accountStatus: 'ACTIVE',
      createdAt: currentUser?.createdAt || daysAgoIso(30)
    },
    verificationSummary: data.summary,
    properties: data.properties
  };
}

export function submitDemoPropertyVerification(parkingId, verificationType, stagedDocs) {
  const now = new Date().toISOString();
  demoPropertiesStore = demoPropertiesStore.map((prop) => {
    if (prop.id !== String(parkingId)) return prop;
    const prevStatus = prop.verificationStatus || 'NOT_SUBMITTED';
    const action =
      prevStatus === 'NOT_SUBMITTED' ? 'SUBMITTED' : 'RESUBMITTED';
    const newDocs = stagedDocs.map((d, idx) => ({
      id: Date.now() + idx,
      verificationId: Date.now(),
      parkingId: Number(prop.id),
      verificationType,
      documentType: d.documentType,
      description: d.description || '',
      originalFilename: d.file.name,
      mimeType: d.file.type,
      fileSize: d.file.size,
      status: 'PENDING',
      uploadedAt: now,
      demoPreviewUrl: URL.createObjectURL(d.file)
    }));

    return {
      ...prop,
      verificationStatus: 'PENDING',
      verificationType,
      verificationRemarks: '',
      lastSubmittedAt: now,
      documents: [...newDocs, ...(prop.documents || [])],
      history: [
        {
          id: Date.now(),
          action,
          previousStatus: prevStatus,
          newStatus: 'PENDING',
          remarks: `${newDocs.length} ${verificationType.toLowerCase()} document(s) submitted for review (Demo Mode).`,
          createdAt: now
        },
        ...(prop.history || [])
      ]
    };
  });

  return {
    message: 'Verification documents submitted in Demo Mode! Status updated to Pending Review.',
    ...getDemoVerificationData()
  };
}
