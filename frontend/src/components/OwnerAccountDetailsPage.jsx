import React, { useState, useEffect, useCallback } from 'react';
import {
  User,
  Building2,
  MapPin,
  FileText,
  Eye,
  ShieldCheck,
  ArrowLeft,
  RefreshCw,
  Edit2,
  X,
  Download,
  History
} from 'lucide-react';
import { api } from '../api';
import {
  getStatusMeta,
  formatDateTime,
  formatFileSize,
  loadSecureDocumentPreview
} from './verificationUi';
import {
  VERIFICATION_DEMO_MODE,
  getDemoOwnerPortfolio
} from './verificationDemoStore';

export default function OwnerAccountDetailsPage({
  currentUser,
  onUserUpdate,
  onBackToProfile,
  onOpenVerification
}) {
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Personal Account Editing (fields supported by existing /user/update API: name, phone)
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [form, setForm] = useState({
    name: currentUser?.name || '',
    phone: currentUser?.phone || ''
  });

  // Property Details + Documents Modal
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [previewModal, setPreviewModal] = useState(null);

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let payload;
      if (VERIFICATION_DEMO_MODE) {
        payload = getDemoOwnerPortfolio(currentUser);
      } else {
        const res = await api.getOwnerAccountPortfolio();
        payload = res.data;
      }
      setPortfolio(payload);
      if (payload?.account) {
        setForm({
          name: payload.account.name || '',
          phone: payload.account.phone || ''
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to load owner account details.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  const handleSavePersonal = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setSaveSuccess('');
    try {
      if (onUserUpdate) {
        await onUserUpdate({
          ...currentUser,
          name: form.name.trim(),
          phone: form.phone.trim()
        });
      }
      setEditing(false);
      setSaveSuccess('Account details updated successfully.');
      await loadPortfolio();
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update account details.');
    } finally {
      setSaving(false);
    }
  };

  const openDocument = async (doc) => {
    try {
      const preview = await loadSecureDocumentPreview(doc);
      setPreviewModal(preview);
    } catch (err) {
      setError(err.message || 'Unable to open document.');
    }
  };

  const closePreview = () => {
    if (previewModal && !previewModal.isLocal && previewModal.objectUrl) {
      URL.revokeObjectURL(previewModal.objectUrl);
    }
    setPreviewModal(null);
  };

  const account = portfolio?.account || {
    id: currentUser?._id || '—',
    name: currentUser?.name || 'Owner',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    phoneVerified: currentUser?.phoneVerified,
    accountStatus: 'ACTIVE',
    createdAt: currentUser?.createdAt || null
  };
  const summary = portfolio?.verificationSummary || {
    totalProperties: 0,
    approvedProperties: 0,
    pendingProperties: 0,
    rejectedProperties: 0,
    actionRequiredProperties: 0,
    notSubmittedProperties: 0
  };
  const properties = portfolio?.properties || [];

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Page Header */}
      <div
        className="flex-between pb-4"
        style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: '1rem' }}
      >
        <div>
          <h2 style={{ fontSize: '1.7rem', fontWeight: '800' }}>Account Details</h2>
          <p className="text-muted text-sm font-light">
            Owner profile information, verification summary, and registered parking property portfolio.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {onBackToProfile && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onBackToProfile}>
              <ArrowLeft size={14} /> Profile &amp; Wallet
            </button>
          )}
          {onOpenVerification && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenVerification()}>
              <ShieldCheck size={14} /> Ownership Verification
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={loadPortfolio} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="badge badge-success w-full justify-center py-2" style={{ fontSize: '0.88rem' }}>
          ✓ {saveSuccess}
        </div>
      )}

      {error && (
        <div
          className="glass-card"
          style={{ borderColor: 'var(--danger)', background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: '0.85rem' }}
        >
          {error}
        </div>
      )}

      {/* Section A: Personal Account Details */}
      <section className="glass-card">
        <div className="flex-between pb-3 mb-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <User size={19} color="var(--primary)" />
            <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>A. Personal Account Details</h3>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setEditing((prev) => !prev)}
          >
            <Edit2 size={13} /> {editing ? 'Cancel' : 'Edit Profile'}
          </button>
        </div>

        <form onSubmit={handleSavePersonal}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem'
            }}
          >
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Owner Name</label>
              <input
                type="text"
                value={editing ? form.name : account.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                disabled={!editing}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Email Address</label>
              <input type="email" value={account.email} disabled />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Phone Number</label>
              <input
                type="tel"
                value={editing ? form.phone : account.phone || 'Not provided'}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                disabled={!editing}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Account ID</label>
              <input type="text" className="font-mono" value={`OWN-${account.id}`} disabled />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Account Created</label>
              <input type="text" value={formatDateTime(account.createdAt)} disabled />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Account Status &amp; Verification</label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.7rem 0.9rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface-2)'
                }}
              >
                <span className="badge badge-success">{account.accountStatus}</span>
                <span className="text-xs text-muted">
                  {summary.approvedProperties}/{summary.totalProperties} properties verified
                </span>
              </div>
            </div>
          </div>

          {editing && (
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save Account Changes'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Section B: My Registered Properties */}
      <section className="glass-card">
        <div className="flex-between pb-3 mb-4" style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Building2 size={19} color="var(--primary)" />
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>
                B. My Registered Properties ({properties.length})
              </h3>
            </div>
            <p className="text-xs text-muted mt-1">
              Synced directly from your Garages &amp; Spots registrations and property verification records.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span className="badge badge-success">{summary.approvedProperties} Approved</span>
            <span className="badge badge-warning">{summary.pendingProperties} Pending</span>
            {summary.rejectedProperties + summary.actionRequiredProperties > 0 && (
              <span className="badge badge-danger">
                {summary.rejectedProperties + summary.actionRequiredProperties} Action Needed
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: '160px' }} />
        ) : properties.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', border: '2px dashed var(--border)', borderRadius: 'var(--radius-md)' }}>
            <Building2 size={36} style={{ margin: '0 auto 0.7rem auto', opacity: 0.4 }} />
            <h4 style={{ fontSize: '1rem', fontWeight: '700' }}>No properties registered yet</h4>
            <p className="text-xs text-muted mt-1">
              Use Garages &amp; Spots to register your parking properties.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
            {properties.map((prop) => {
              const stMeta = getStatusMeta(prop.verificationStatus);
              return (
                <div
                  key={prop.id}
                  className="glass-card"
                  style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.85rem' }}
                >
                  <div>
                    <div className="flex-between" style={{ alignItems: 'flex-start', gap: '0.5rem' }}>
                      <div>
                        <h4 style={{ fontSize: '1rem', fontWeight: '800' }}>{prop.title}</h4>
                        <div className="text-xs text-muted" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.15rem' }}>
                          <MapPin size={12} /> {prop.location}
                        </div>
                      </div>
                      <span className={`badge ${stMeta.badgeClass}`}>{stMeta.label}</span>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '0.5rem',
                        marginTop: '0.8rem',
                        padding: '0.7rem',
                        borderRadius: '10px',
                        background: 'var(--surface-2)',
                        fontSize: '0.75rem'
                      }}
                    >
                      <div>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.66rem' }}>
                          Property ID
                        </span>
                        <strong className="font-mono">PROP-{prop.id}</strong>
                      </div>
                      <div>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.66rem' }}>
                          Capacity
                        </span>
                        <strong>{prop.totalCapacity} Slots</strong>
                      </div>
                      <div>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.66rem' }}>
                          Submitted Docs
                        </span>
                        <strong>{prop.documentCount} File{prop.documentCount === 1 ? '' : 's'}</strong>
                      </div>
                      <div>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.66rem' }}>
                          Last Verification Update
                        </span>
                        <strong>{formatDateTime(prop.lastReviewedAt || prop.lastSubmittedAt)}</strong>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', paddingTop: '0.65rem', borderTop: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => setSelectedProperty(prop)}
                    >
                      <Eye size={13} /> View Property Details
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => setSelectedProperty(prop)}
                    >
                      <FileText size={13} /> View Documents ({prop.documentCount})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Property Details & Documents Modal */}
      {selectedProperty && (
        <div className="modal-overlay" onClick={() => setSelectedProperty(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800' }}>{selectedProperty.title}</h3>
                <p className="text-xs text-muted">
                  PROP-{selectedProperty.id} • {selectedProperty.location}
                </p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setSelectedProperty(null)}>
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '0.65rem',
                padding: '0.85rem',
                borderRadius: 'var(--radius-md)',
                background: 'var(--surface-2)',
                marginBottom: '1rem',
                fontSize: '0.78rem'
              }}
            >
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>Base Tariff</span>
                <strong>₹{selectedProperty.price}/hr</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>Contact Phone</span>
                <strong>{selectedProperty.phone || '—'}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>Total Capacity</span>
                <strong>{selectedProperty.totalCapacity} Slots</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>Verification</span>
                <span className={`badge ${getStatusMeta(selectedProperty.verificationStatus).badgeClass}`}>
                  {getStatusMeta(selectedProperty.verificationStatus).label}
                </span>
              </div>
            </div>

            {selectedProperty.verificationRemarks && (
              <div
                style={{
                  marginBottom: '1rem',
                  padding: '0.75rem',
                  borderRadius: '10px',
                  background:
                    selectedProperty.verificationStatus === 'APPROVED'
                      ? 'var(--success-bg)'
                      : 'var(--danger-bg)',
                  color:
                    selectedProperty.verificationStatus === 'APPROVED'
                      ? 'var(--success)'
                      : 'var(--danger)',
                  fontSize: '0.8rem'
                }}
              >
                <strong>Admin Remarks:</strong> {selectedProperty.verificationRemarks}
              </div>
            )}

            <div className="flex-between mb-2">
              <h4 style={{ fontSize: '0.95rem', fontWeight: '700' }}>
                Verification Documents ({selectedProperty.documents?.length || 0})
              </h4>
              {onOpenVerification && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const id = selectedProperty.id;
                    setSelectedProperty(null);
                    onOpenVerification(id);
                  }}
                >
                  Manage in Verification
                </button>
              )}
            </div>

            {!selectedProperty.documents || selectedProperty.documents.length === 0 ? (
              <p className="text-xs text-muted mb-4">
                No documents submitted for this property yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.2rem' }}>
                {selectedProperty.documents.map((doc) => (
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
                        {doc.verificationType} • {formatFileSize(doc.fileSize)} • {formatDateTime(doc.uploadedAt)}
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
                        onClick={() => openDocument(doc)}
                      >
                        <Eye size={12} /> View
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <h4
              style={{
                fontSize: '0.92rem',
                fontWeight: '700',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <History size={15} /> Submission History
            </h4>
            {!selectedProperty.history || selectedProperty.history.length === 0 ? (
              <p className="text-xs text-muted">No submission history recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {selectedProperty.history.map((h) => (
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

      {/* Secure Document Preview Modal */}
      {previewModal && (
        <div className="modal-overlay" onClick={closePreview}>
          <div
            className="modal-content"
            style={{ maxWidth: '760px', maxHeight: '92vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <strong style={{ fontSize: '0.95rem' }}>{previewModal.filename}</strong>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <a
                  href={previewModal.objectUrl}
                  download={previewModal.filename}
                  className="btn btn-outline btn-sm"
                >
                  <Download size={13} /> Download
                </a>
                <button type="button" className="sp-icon-btn" onClick={closePreview}>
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
