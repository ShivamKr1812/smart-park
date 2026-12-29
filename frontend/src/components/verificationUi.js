import { api } from '../api';

export const VERIFICATION_STATUS_META = {
  NOT_SUBMITTED: {
    label: 'Not Submitted',
    badgeClass: 'badge-warning',
    tone: 'var(--text-muted)',
    bg: 'var(--surface-2)'
  },
  PENDING: {
    label: 'Pending Review',
    badgeClass: 'badge-warning',
    tone: 'var(--warning)',
    bg: 'var(--warning-bg)'
  },
  APPROVED: {
    label: 'Approved',
    badgeClass: 'badge-success',
    tone: 'var(--success)',
    bg: 'var(--success-bg)'
  },
  REJECTED: {
    label: 'Rejected',
    badgeClass: 'badge-danger',
    tone: 'var(--danger)',
    bg: 'var(--danger-bg)'
  },
  ACTION_REQUIRED: {
    label: 'Requires Changes',
    badgeClass: 'badge-danger',
    tone: 'var(--secondary)',
    bg: 'var(--secondary-light)'
  }
};

export const DOCUMENT_TYPE_OPTIONS = {
  OWNERSHIP: [
    'Property Ownership Document',
    'Registry / Sale Deed',
    'Other Ownership Proof'
  ],
  AUTHORIZATION: [
    'Lease / Rent Agreement',
    'Authorization Letter',
    'Other Authorization Proof'
  ]
};

export const ALLOWED_DOC_MIMES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp'
];

export const MAX_DOC_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCS_COUNT = 5;

export function getStatusMeta(status) {
  const key = String(status || 'NOT_SUBMITTED').toUpperCase();
  return VERIFICATION_STATUS_META[key] || VERIFICATION_STATUS_META.NOT_SUBMITTED;
}

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

export async function loadSecureDocumentPreview(doc) {
  if (doc?.demoPreviewUrl) {
    return {
      objectUrl: doc.demoPreviewUrl,
      mimeType: doc.mimeType || 'image/svg+xml',
      filename: doc.originalFilename || 'document.svg',
      isLocal: true
    };
  }
  const blob = await api.fetchSecureDocumentBlob(doc.secureFilePath);
  const objectUrl = URL.createObjectURL(blob);
  return {
    objectUrl,
    mimeType: blob.type || doc.mimeType,
    filename: doc.originalFilename,
    isLocal: false
  };
}
