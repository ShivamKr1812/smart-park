import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Building2,
  MapPin,
  FileText,
  Upload,
  Eye,
  Trash2,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  Plus,
  History,
  Download
} from 'lucide-react';
import { api } from '../api';
import {
  DOCUMENT_TYPE_OPTIONS,
  ALLOWED_DOC_MIMES,
  MAX_DOC_FILE_BYTES,
  MAX_DOCS_COUNT,
  getStatusMeta,
  formatFileSize,
  formatDateTime,
  loadSecureDocumentPreview
} from './verificationUi';
import {
  VERIFICATION_DEMO_MODE,
  getDemoVerificationData,
  submitDemoPropertyVerification
} from './verificationDemoStore';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All Properties' },
  { key: 'NOT_SUBMITTED', label: 'Not Submitted' },
  { key: 'PENDING', label: 'Pending Review' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'ACTION_REQUIRED', label: 'Requires Changes' }
];

export default function OwnershipVerificationPage({
  onBackToProfile,
  onGoToGarages,
  initialPropertyId = null
}) {
  const [properties, setProperties] = useState([]);
  const [summary, setSummary] = useState({
    totalProperties: 0,
    approvedProperties: 0,
    pendingProperties: 0,
    rejectedProperties: 0,
    actionRequiredProperties: 0,
    notSubmittedProperties: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals
  const [submitModalProp, setSubmitModalProp] = useState(null);
  const [detailModalProp, setDetailModalProp] = useState(null);
  const [previewModal, setPreviewModal] = useState(null); // { objectUrl, mimeType, filename, isLocal }

  // Submission form state
  const [verificationType, setVerificationType] = useState('OWNERSHIP');
  const [stagedDocs, setStagedDocs] = useState([]); // [{ id, file, documentType, description, localUrl }]
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [replaceIndex, setReplaceIndex] = useState(null);
  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);

  const loadProperties = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let propsList = [];
      let summaryObj = null;

      if (VERIFICATION_DEMO_MODE) {
        const demo = getDemoVerificationData();
        propsList = demo.properties;
        summaryObj = demo.summary;
      } else {
        const res = await api.getOwnerVerificationProperties();
        propsList = res.data.properties || [];
        summaryObj = res.data.summary;
      }

      setProperties(propsList);
      setSummary(
        summaryObj || {
          totalProperties: propsList.length,
          approvedProperties: 0,
          pendingProperties: 0,
          rejectedProperties: 0,
          actionRequiredProperties: 0,
          notSubmittedProperties: 0
        }
      );

      if (initialPropertyId) {
        const matched = propsList.find((p) => p.id === String(initialPropertyId));
        if (matched) setDetailModalProp(matched);
      }
    } catch (err) {
      setError(err.message || 'Failed to load property verifications.');
    } finally {
      setLoading(false);
    }
  }, [initialPropertyId]);

  useEffect(() => {
    loadProperties();
  }, [loadProperties]);

  const cleanupStagedUrls = useCallback((docs) => {
    docs.forEach((d) => {
      if (d.localUrl) URL.revokeObjectURL(d.localUrl);
    });
  }, []);

  const closeSubmitModal = () => {
    cleanupStagedUrls(stagedDocs);
    setStagedDocs([]);
    setFormError('');
    setSubmitModalProp(null);
    setReplaceIndex(null);
  };

  const openSubmitModal = (prop) => {
    cleanupStagedUrls(stagedDocs);
    const initialType = prop.verificationType || 'OWNERSHIP';
    setVerificationType(initialType);
    setStagedDocs([]);
    setFormError('');
    setSubmitModalProp(prop);
  };

  const validateFile = (file) => {
    if (!ALLOWED_DOC_MIMES.includes(file.type)) {
      return `"${file.name}" is not supported. Upload PDF, PNG, JPG, JPEG, or WEBP files only.`;
    }
    if (file.size > MAX_DOC_FILE_BYTES) {
      return `"${file.name}" exceeds the 5 MB per-file limit.`;
    }
    return null;
  };

  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setFormError('');
    if (stagedDocs.length + files.length > MAX_DOCS_COUNT) {
      setFormError(`You can upload up to ${MAX_DOCS_COUNT} documents per submission.`);
      return;
    }

    const defaultDocType = DOCUMENT_TYPE_OPTIONS[verificationType][0];
    const nextDocs = [];
    for (const file of files) {
      const errMsg = validateFile(file);
      if (errMsg) {
        setFormError(errMsg);
        return;
      }
      nextDocs.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        documentType: defaultDocType,
        description: '',
        localUrl: URL.createObjectURL(file)
      });
    }
    setStagedDocs((prev) => [...prev, ...nextDocs]);
  };

  const handleReplaceFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || replaceIndex === null) return;

    setFormError('');
    const errMsg = validateFile(file);
    if (errMsg) {
      setFormError(errMsg);
      setReplaceIndex(null);
      return;
    }

    setStagedDocs((prev) =>
      prev.map((item, idx) => {
        if (idx !== replaceIndex) return item;
        if (item.localUrl) URL.revokeObjectURL(item.localUrl);
        return {
          ...item,
          file,
          localUrl: URL.createObjectURL(file)
        };
      })
    );
    setReplaceIndex(null);
  };

  const handleRemoveStagedDoc = (index) => {
    setStagedDocs((prev) => {
      const target = prev[index];
      if (target?.localUrl) URL.revokeObjectURL(target.localUrl);
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleVerificationTypeChange = (nextType) => {
    setVerificationType(nextType);
    const defaultDocType = DOCUMENT_TYPE_OPTIONS[nextType][0];
    setStagedDocs((prev) =>
      prev.map((item) => ({
        ...item,
        documentType: DOCUMENT_TYPE_OPTIONS[nextType].includes(item.documentType)
          ? item.documentType
          : defaultDocType
      }))
    );
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    if (!submitModalProp) return;
    setFormError('');

    if (stagedDocs.length === 0) {
      setFormError('Please select at least one document to submit for verification.');
      return;
    }

    const confirmMsg =
      submitModalProp.verificationStatus === 'PENDING'
        ? `Resubmit verification documents for "${submitModalProp.title}"?`
        : `Submit ${stagedDocs.length} ${verificationType.toLowerCase()} document(s) for "${submitModalProp.title}"?`;
    if (!window.confirm(confirmMsg)) return;

    setSubmitting(true);
    try {
      if (VERIFICATION_DEMO_MODE) {
        const demoRes = submitDemoPropertyVerification(
          submitModalProp.id,
          verificationType,
          stagedDocs
        );
        setSuccessMsg(demoRes.message);
        setStagedDocs([]);
        setFormError('');
        setSubmitModalProp(null);
        setReplaceIndex(null);
        setProperties(demoRes.properties);
        setSummary(demoRes.summary);
        setTimeout(() => setSuccessMsg(''), 5000);
        return;
      }

      const formData = new FormData();
      formData.append('verificationType', verificationType);
      formData.append(
        'documentsMeta',
        JSON.stringify(
          stagedDocs.map((d) => ({
            documentType: d.documentType,
            description: d.description
          }))
        )
      );
      stagedDocs.forEach((d) => {
        formData.append('documents', d.file);
      });

      const res = await api.submitPropertyVerification(submitModalProp.id, formData);
      setSuccessMsg(
        res.data?.message ||
          `Documents submitted for "${submitModalProp.title}". Status is now Pending Review.`
      );
      closeSubmitModal();
      await loadProperties();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setFormError(err.message || 'Failed to submit verification documents.');
    } finally {
      setSubmitting(false);
    }
  };

  const openRemoteDocument = async (doc) => {
    try {
      const preview = await loadSecureDocumentPreview(doc);
      setPreviewModal({ ...preview, isLocal: false });
    } catch (err) {
      setError(err.message || 'Unable to open document preview.');
    }
  };

  const closePreviewModal = () => {
    if (previewModal && !previewModal.isLocal && previewModal.objectUrl) {
      URL.revokeObjectURL(previewModal.objectUrl);
    }
    setPreviewModal(null);
  };

  const actionIssuesCount = summary.rejectedProperties + summary.actionRequiredProperties;
  const filteredProperties = properties.filter((p) =>
    statusFilter === 'ALL' ? true : p.verificationStatus === statusFilter
  );

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Top Header */}
      <div
        className="flex-between pb-4"
        style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: '1rem' }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '1.7rem', fontWeight: '800' }}>
              Ownership &amp; Authorization Verification
            </h2>
            <span className={`badge ${VERIFICATION_DEMO_MODE ? 'badge-warning' : 'badge-success'}`}>
              {VERIFICATION_DEMO_MODE ? 'DEMO MODE' : 'LIVE MODE'}
            </span>
            <span className="badge badge-success">Property-wise Compliance</span>
          </div>
          <p className="text-muted text-sm font-light" style={{ marginTop: '0.25rem', maxWidth: '720px' }}>
            Each registered parking facility must be verified independently via ownership or
            authorization documents before it can be approved for public bookings.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {onBackToProfile && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onBackToProfile}>
              <ArrowLeft size={14} /> Profile &amp; Wallet
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadProperties}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div
          className="glass-card"
          style={{
            borderColor: 'var(--success)',
            background: 'var(--success-bg)',
            color: 'var(--success)',
            fontWeight: '600',
            fontSize: '0.88rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <CheckCircle2 size={18} /> {successMsg}
        </div>
      )}

      {error && (
        <div
          className="glass-card"
          style={{
            borderColor: 'var(--danger)',
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            fontWeight: '600',
            fontSize: '0.88rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span>
            <ShieldAlert size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {error}
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadProperties}>
            Retry
          </button>
        </div>
      )}

      {/* Overall Verification Summary */}
      <div className="stats-row" style={{ marginBottom: 0 }}>
        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">
              Total Properties
            </span>
            <h3 style={{ fontSize: '1.8rem', fontWeight: '800', marginTop: '0.2rem' }}>
              {summary.totalProperties}
            </h3>
            <span className="text-xs text-muted">
              {summary.notSubmittedProperties} not submitted
            </span>
          </div>
          <div
            style={{
              color: 'var(--primary)',
              background: 'var(--primary-light)',
              padding: '0.8rem',
              borderRadius: '12px'
            }}
          >
            <Building2 size={20} />
          </div>
        </div>

        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">
              Approved Properties
            </span>
            <h3
              style={{
                fontSize: '1.8rem',
                fontWeight: '800',
                marginTop: '0.2rem',
                color: 'var(--success)'
              }}
            >
              {summary.approvedProperties}
            </h3>
            <span className="text-xs text-muted">Live for public bookings</span>
          </div>
          <div
            style={{
              color: 'var(--success)',
              background: 'var(--success-bg)',
              padding: '0.8rem',
              borderRadius: '12px'
            }}
          >
            <ShieldCheck size={20} />
          </div>
        </div>

        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">
              Pending Review
            </span>
            <h3
              style={{
                fontSize: '1.8rem',
                fontWeight: '800',
                marginTop: '0.2rem',
                color: 'var(--warning)'
              }}
            >
              {summary.pendingProperties}
            </h3>
            <span className="text-xs text-muted">Awaiting admin decision</span>
          </div>
          <div
            style={{
              color: 'var(--warning)',
              background: 'var(--warning-bg)',
              padding: '0.8rem',
              borderRadius: '12px'
            }}
          >
            <Clock size={20} />
          </div>
        </div>

        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">
              Rejected / Action Needed
            </span>
            <h3
              style={{
                fontSize: '1.8rem',
                fontWeight: '800',
                marginTop: '0.2rem',
                color: actionIssuesCount > 0 ? 'var(--danger)' : 'var(--text)'
              }}
            >
              {actionIssuesCount}
            </h3>
            <span className="text-xs text-muted">Requires resubmission</span>
          </div>
          <div
            style={{
              color: 'var(--danger)',
              background: 'var(--danger-bg)',
              padding: '0.8rem',
              borderRadius: '12px'
            }}
          >
            <AlertTriangle size={20} />
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="sp-tabs" style={{ marginBottom: 0 }}>
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`sp-tab ${statusFilter === f.key ? 'active' : ''}`}
            onClick={() => setStatusFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Property Cards Grid */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton" style={{ height: '220px' }} />
          ))}
        </div>
      ) : properties.length === 0 ? (
        <div
          className="glass-card"
          style={{ textAlign: 'center', padding: '3.5rem 1.5rem', border: '2px dashed var(--border)' }}
        >
          <Building2 size={42} style={{ margin: '0 auto 0.9rem auto', opacity: 0.4 }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>
            No garages or properties registered yet
          </h3>
          <p className="text-muted text-sm mt-1" style={{ maxWidth: '460px', margin: '0.4rem auto 1.2rem auto' }}>
            Register your parking facility under Garages &amp; Spots first, then return here to submit ownership or authorization proofs.
          </p>
          {onGoToGarages && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onGoToGarages}>
              Go to Garages &amp; Spots
            </button>
          )}
        </div>
      ) : filteredProperties.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
          <p className="text-muted text-sm">No properties match the selected verification status.</p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))',
            gap: '1.15rem'
          }}
        >
          {filteredProperties.map((prop) => {
            const stMeta = getStatusMeta(prop.verificationStatus);
            const isActionNeeded =
              prop.verificationStatus === 'REJECTED' ||
              prop.verificationStatus === 'ACTION_REQUIRED';
            const canUpdate = prop.verificationStatus !== 'NOT_SUBMITTED';

            return (
              <div
                key={prop.id}
                className="glass-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.9rem',
                  borderColor: isActionNeeded ? 'var(--danger-border)' : 'var(--border)'
                }}
              >
                <div>
                  <div className="flex-between" style={{ alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <h4 style={{ fontSize: '1.05rem', fontWeight: '800' }}>{prop.title}</h4>
                      <div
                        className="text-xs text-muted"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.2rem' }}
                      >
                        <MapPin size={12} /> {prop.location}
                      </div>
                    </div>
                    <span className={`badge ${stMeta.badgeClass}`}>{stMeta.label}</span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '0.6rem',
                      marginTop: '0.9rem',
                      padding: '0.75rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--surface-2)',
                      fontSize: '0.76rem'
                    }}
                  >
                    <div>
                      <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                        Property ID
                      </span>
                      <strong className="font-mono">PROP-{prop.id}</strong>
                    </div>
                    <div>
                      <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                        Total Capacity
                      </span>
                      <strong>{prop.totalCapacity} Slots</strong>
                    </div>
                    <div>
                      <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                        Documents
                      </span>
                      <strong>{prop.documentSubmissionStatus}</strong>
                    </div>
                    <div>
                      <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                        Last Submitted
                      </span>
                      <strong>{formatDateTime(prop.lastSubmittedAt)}</strong>
                    </div>
                  </div>

                  {isActionNeeded && prop.verificationRemarks && (
                    <div
                      style={{
                        marginTop: '0.8rem',
                        padding: '0.65rem 0.8rem',
                        borderRadius: '10px',
                        background: 'var(--danger-bg)',
                        border: '1px solid var(--danger-border)',
                        color: 'var(--danger)',
                        fontSize: '0.76rem'
                      }}
                    >
                      <strong>Admin Feedback:</strong> {prop.verificationRemarks}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '0.5rem',
                    paddingTop: '0.75rem',
                    borderTop: '1px solid var(--border)'
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => setDetailModalProp(prop)}
                  >
                    <Eye size={14} /> View Details
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${isActionNeeded ? 'btn-secondary' : 'btn-primary'}`}
                    style={{ flex: 1.25 }}
                    onClick={() => openSubmitModal(prop)}
                  >
                    <Upload size={14} />{' '}
                    {canUpdate ? 'Update Documents' : 'Submit Documents'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Submit / Update Documents Modal */}
      {submitModalProp && (
        <div className="modal-overlay" onClick={closeSubmitModal}>
          <div
            className="modal-content"
            style={{ maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800' }}>
                  {submitModalProp.verificationStatus === 'NOT_SUBMITTED'
                    ? 'Submit Verification Documents'
                    : 'Update Verification Documents'}
                </h3>
                <p className="text-xs text-muted">
                  {submitModalProp.title} (PROP-{submitModalProp.id}) • {submitModalProp.location}
                </p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={closeSubmitModal}>
                <X size={18} />
              </button>
            </div>

            {submitModalProp.verificationRemarks &&
              (submitModalProp.verificationStatus === 'REJECTED' ||
                submitModalProp.verificationStatus === 'ACTION_REQUIRED') && (
                <div
                  style={{
                    marginBottom: '1rem',
                    padding: '0.75rem',
                    borderRadius: '10px',
                    background: 'var(--danger-bg)',
                    border: '1px solid var(--danger-border)',
                    color: 'var(--danger)',
                    fontSize: '0.8rem'
                  }}
                >
                  <strong>Previous Admin Remark:</strong> {submitModalProp.verificationRemarks}
                </div>
              )}

            <form onSubmit={handleSubmitVerification} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Verification Type Selector */}
              <div>
                <label className="text-xs font-semibold text-muted" style={{ display: 'block', marginBottom: '0.45rem' }}>
                  Select Verification Relationship
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={() => handleVerificationTypeChange('OWNERSHIP')}
                    style={{
                      padding: '0.8rem',
                      borderRadius: 'var(--radius-md)',
                      border:
                        verificationType === 'OWNERSHIP'
                          ? '2px solid var(--primary)'
                          : '1px solid var(--border)',
                      background:
                        verificationType === 'OWNERSHIP' ? 'var(--primary-light)' : 'var(--surface-2)',
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <strong style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text)' }}>
                      1. Property Ownership
                    </strong>
                    <span className="text-xs text-muted">
                      Property ownership deed, Registry / Sale Deed
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleVerificationTypeChange('AUTHORIZATION')}
                    style={{
                      padding: '0.8rem',
                      borderRadius: 'var(--radius-md)',
                      border:
                        verificationType === 'AUTHORIZATION'
                          ? '2px solid var(--primary)'
                          : '1px solid var(--border)',
                      background:
                        verificationType === 'AUTHORIZATION'
                          ? 'var(--primary-light)'
                          : 'var(--surface-2)',
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <strong style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text)' }}>
                      2. Property Authorization
                    </strong>
                    <span className="text-xs text-muted">
                      Lease / Rent Agreement, Owner Authorization Letter
                    </span>
                  </button>
                </div>
              </div>

              {/* Hidden file inputs */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={handleFilesSelected}
              />
              <input
                ref={replaceInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={handleReplaceFile}
              />

              {/* Upload Dropzone Trigger */}
              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: '2px dashed var(--primary)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.35rem',
                  textAlign: 'center',
                  background: 'var(--surface-2)',
                  cursor: 'pointer'
                }}
              >
                <Upload size={26} color="var(--primary)" style={{ margin: '0 auto 0.5rem auto' }} />
                <div style={{ fontSize: '0.88rem', fontWeight: '700' }}>
                  Click to attach {verificationType === 'OWNERSHIP' ? 'Ownership' : 'Authorization'} documents
                </div>
                <p className="text-xs text-muted mt-1">
                  Accepted: PDF, PNG, JPG, JPEG, WEBP • Max 5 MB per file • Up to {MAX_DOCS_COUNT} files
                </p>
              </div>

              {formError && (
                <div
                  style={{
                    background: 'var(--danger-bg)',
                    border: '1px solid var(--danger-border)',
                    color: 'var(--danger)',
                    padding: '0.7rem 0.85rem',
                    borderRadius: '10px',
                    fontSize: '0.8rem'
                  }}
                >
                  {formError}
                </div>
              )}

              {/* Staged Documents List */}
              {stagedDocs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div className="flex-between">
                    <span className="text-xs font-semibold text-muted">
                      Selected Documents ({stagedDocs.length}/{MAX_DOCS_COUNT})
                    </span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={stagedDocs.length >= MAX_DOCS_COUNT}
                    >
                      <Plus size={13} /> Add More
                    </button>
                  </div>

                  {stagedDocs.map((doc, idx) => (
                    <div
                      key={doc.id}
                      style={{
                        padding: '0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.6rem'
                      }}
                    >
                      <div className="flex-between" style={{ gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                          <FileText size={16} color="var(--primary)" />
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.82rem',
                                fontWeight: '700',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {doc.file.name}
                            </div>
                            <span className="text-xs text-muted">
                              {formatFileSize(doc.file.size)}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem' }}
                            onClick={() =>
                              setPreviewModal({
                                objectUrl: doc.localUrl,
                                mimeType: doc.file.type,
                                filename: doc.file.name,
                                isLocal: true
                              })
                            }
                          >
                            <Eye size={12} /> Preview
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem' }}
                            onClick={() => {
                              setReplaceIndex(idx);
                              replaceInputRef.current?.click();
                            }}
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{
                              padding: '0.3rem 0.5rem',
                              color: 'var(--danger)',
                              borderColor: 'var(--danger-border)'
                            }}
                            onClick={() => handleRemoveStagedDoc(idx)}
                            title="Remove document"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '0.5rem' }}>
                        <select
                          style={{ padding: '0.48rem 0.65rem', fontSize: '0.78rem' }}
                          value={doc.documentType}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStagedDocs((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, documentType: val } : item))
                            );
                          }}
                        >
                          {DOCUMENT_TYPE_OPTIONS[verificationType].map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          placeholder="Optional description (e.g. Page 1-3 signed)"
                          style={{ padding: '0.48rem 0.65rem', fontSize: '0.78rem' }}
                          value={doc.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStagedDocs((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, description: val } : item))
                            );
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={closeSubmitModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submitting || stagedDocs.length === 0}
                >
                  {submitting ? 'Submitting...' : 'Submit for Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Property Verification Detail Modal */}
      {detailModalProp && (
        <div className="modal-overlay" onClick={() => setDetailModalProp(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800' }}>{detailModalProp.title}</h3>
                <p className="text-xs text-muted">
                  PROP-{detailModalProp.id} • {detailModalProp.location} • {detailModalProp.totalCapacity} Slots
                </p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setDetailModalProp(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="flex-between mb-4">
              <div>
                <span className="text-xs text-muted" style={{ display: 'block' }}>
                  Current Verification Status
                </span>
                <span className={`badge ${getStatusMeta(detailModalProp.verificationStatus).badgeClass}`}>
                  {getStatusMeta(detailModalProp.verificationStatus).label}
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="text-xs text-muted" style={{ display: 'block' }}>
                  Verification Type
                </span>
                <strong style={{ fontSize: '0.85rem' }}>
                  {detailModalProp.verificationType || 'Not Selected'}
                </strong>
              </div>
            </div>

            {detailModalProp.verificationRemarks && (
              <div
                style={{
                  marginBottom: '1rem',
                  padding: '0.75rem',
                  borderRadius: '10px',
                  background:
                    detailModalProp.verificationStatus === 'APPROVED'
                      ? 'var(--success-bg)'
                      : 'var(--danger-bg)',
                  color:
                    detailModalProp.verificationStatus === 'APPROVED'
                      ? 'var(--success)'
                      : 'var(--danger)',
                  fontSize: '0.8rem'
                }}
              >
                <strong>Review Remarks:</strong> {detailModalProp.verificationRemarks}
              </div>
            )}

            {/* Submitted Documents */}
            <h4 style={{ fontSize: '0.92rem', fontWeight: '700', marginBottom: '0.6rem' }}>
              Submitted Documents ({detailModalProp.documents?.length || 0})
            </h4>
            {!detailModalProp.documents || detailModalProp.documents.length === 0 ? (
              <p className="text-xs text-muted mb-4">No verification documents uploaded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1.2rem' }}>
                {detailModalProp.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex-between"
                    style={{
                      padding: '0.65rem 0.85rem',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      gap: '0.5rem'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: '700' }}>
                        {doc.documentType} — {doc.originalFilename}
                      </div>
                      <div className="text-xs text-muted">
                        {formatFileSize(doc.fileSize)} • {formatDateTime(doc.uploadedAt)}
                        {doc.description ? ` • ${doc.description}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className={`badge ${getStatusMeta(doc.status).badgeClass}`}>
                        {getStatusMeta(doc.status).label}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.72rem' }}
                        onClick={() => openRemoteDocument(doc)}
                      >
                        <Eye size={12} /> View
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Submission & Review History */}
            <h4
              style={{
                fontSize: '0.92rem',
                fontWeight: '700',
                marginBottom: '0.6rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <History size={15} /> Submission &amp; Review History
            </h4>
            {!detailModalProp.history || detailModalProp.history.length === 0 ? (
              <p className="text-xs text-muted">No submission history recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {detailModalProp.history.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      padding: '0.6rem 0.8rem',
                      borderRadius: '8px',
                      background: 'var(--surface-2)',
                      fontSize: '0.76rem'
                    }}
                  >
                    <div className="flex-between">
                      <strong>
                        {h.action} ({h.previousStatus || 'NONE'} → {h.newStatus})
                      </strong>
                      <span className="text-muted">{formatDateTime(h.createdAt)}</span>
                    </div>
                    {h.remarks && <div className="text-muted mt-1">{h.remarks}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Document File Preview Modal */}
      {previewModal && (
        <div className="modal-overlay" onClick={closePreviewModal}>
          <div
            className="modal-content"
            style={{ maxWidth: '760px', maxHeight: '92vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <strong style={{ fontSize: '0.95rem' }}>{previewModal.filename}</strong>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <a
                  href={previewModal.objectUrl}
                  download={previewModal.filename}
                  className="btn btn-outline btn-sm"
                >
                  <Download size={13} /> Download
                </a>
                <button type="button" className="sp-icon-btn" onClick={closePreviewModal}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {previewModal.mimeType === 'application/pdf' ? (
              <iframe
                title={previewModal.filename}
                src={previewModal.objectUrl}
                style={{ width: '100%', height: '68vh', border: '1px solid var(--border)', borderRadius: '8px' }}
              />
            ) : (
              <img
                src={previewModal.objectUrl}
                alt={previewModal.filename}
                style={{
                  maxWidth: '100%',
                  maxHeight: '68vh',
                  display: 'block',
                  margin: '0 auto',
                  borderRadius: '8px',
                  border: '1px solid var(--border)'
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
