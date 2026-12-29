import React, { useState, useEffect, useCallback } from 'react';
import { Activity, ShieldAlert, Cpu, ArrowUpRight, CheckCircle2, User, RefreshCw, BarChart, ShieldCheck, Eye, X, Download } from 'lucide-react';
import { api } from '../api';
import { getStatusMeta, formatDateTime, formatFileSize, loadSecureDocumentPreview } from './verificationUi';

export default function AdminDashboard({ activeSection = 'admin' }) {
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    usersCount: 0,
    ownersCount: 0,
    parkingsCount: 0,
    bookingsCount: 0,
    totalRevenue: 0
  });

  const [complaints, setComplaints] = useState([
    { id: 1, user: "Karan Johar", issue: "QR Scanner rejected gate code at Sector 62", status: "Open", date: "June 28" },
    { id: 2, user: "Nisha Patel", issue: "Double charge of ₹120 debited from wallet", status: "Resolved", date: "June 27" },
    { id: 3, user: "Rahul Sen", issue: "EV Charger was offline at basement spot B4", status: "Open", date: "June 29" }
  ]);

  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiInsight, setAiInsight] = useState(null);

  // Admin Property Verification Queue
  const [verifications, setVerifications] = useState([]);
  const [verifFilter, setVerifFilter] = useState('ALL');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [docPreview, setDocPreview] = useState(null);

  const loadVerifications = useCallback(async (status = verifFilter) => {
    try {
      const res = await api.getAdminVerifications(status);
      setVerifications(res.data?.verifications || []);
    } catch (_) {}
  }, [verifFilter]);

  useEffect(() => {
    fetchGlobalStats();
    loadVerifications();
  }, [loadVerifications]);

  const fetchGlobalStats = async () => {
    setLoading(true);
    try {
      // Simulate retrieving aggregate data
      const parkingsRes = await api.getAllParkings();
      const parkings = parkingsRes.data || [];
      
      setStats({
        usersCount: 148,
        ownersCount: 22,
        parkingsCount: parkings.length || 6,
        bookingsCount: 423,
        totalRevenue: 54980
      });
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const handleAdminReview = async (decision) => {
    if (!reviewTarget) return;
    if ((decision === 'REJECT' || decision === 'ACTION_REQUIRED') && reviewRemarks.trim().length < 3) {
      alert('Please enter a reason/remarks when rejecting or requesting changes.');
      return;
    }
    setReviewSubmitting(true);
    try {
      await api.reviewPropertyVerification(reviewTarget.parkingId, decision, reviewRemarks.trim());
      setReviewTarget(null);
      setReviewRemarks('');
      await loadVerifications();
    } catch (err) {
      alert(err.message || 'Failed to submit review decision.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const openAdminDoc = async (doc) => {
    try {
      const preview = await loadSecureDocumentPreview(doc);
      setDocPreview(preview);
    } catch (err) {
      alert(err.message || 'Failed to open verification document.');
    }
  };

  const handleResolveComplaint = (id) => {
    setComplaints(prev => prev.map(c => c.id === id ? { ...c, status: "Resolved" } : c));
  };

  const runAiAnalysis = () => {
    setAiAnalyzing(true);
    setAiInsight(null);
    setTimeout(() => {
      setAiInsight({
        occupancy: "Sector 15 City Center experiences peak occupancy (94%) on Fridays between 17:00 and 20:00. Recommend scaling up surge coefficients by 1.2x to control congestion.",
        revenue: "Revenues grew 18.5% week-over-week. Top contributing sector: Mall Tectonic Parking Garage.",
        complaints: "Basement charger downtime forms 70% of active hardware reports. Advise routing immediate dispatch to technician."
      });
      setAiAnalyzing(false);
    }, 2000);
  };

  return (
    <div style={{ width: '100%' }}>
      {/* Top Header */}
      <div className="flex-between pb-4 mb-6" style={{ borderBottom: '1px solid var(--border)' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800' }}>Admin Console</h2>
          <p className="text-muted text-sm">Oversee global parkers, owners, transaction histories, and AI parameters.</p>
        </div>
        <button className="btn btn-outline btn-sm" onClick={fetchGlobalStats} disabled={loading}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh Data
        </button>
      </div>

      {/* Stats Cards Row */}
      <div className="stats-row">
        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">Registered Users</span>
            <h3 style={{ fontSize: '2rem', fontWeight: '800', marginTop: '0.2rem' }}>{stats.usersCount}</h3>
          </div>
          <div style={{ color: 'var(--primary)', background: 'var(--primary-light)', padding: '0.8rem', borderRadius: '12px' }}>
            <User size={20} />
          </div>
        </div>

        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">Active Bookings</span>
            <h3 style={{ fontSize: '2rem', fontWeight: '800', marginTop: '0.2rem' }}>{stats.bookingsCount}</h3>
          </div>
          <div style={{ color: 'var(--secondary)', background: 'var(--secondary-light)', padding: '0.8rem', borderRadius: '12px' }}>
            <Activity size={20} />
          </div>
        </div>

        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">Registered Garages</span>
            <h3 style={{ fontSize: '2rem', fontWeight: '800', marginTop: '0.2rem' }}>{stats.parkingsCount}</h3>
          </div>
          <div style={{ color: 'var(--accent)', background: 'var(--accent-light)', padding: '0.8rem', borderRadius: '12px' }}>
            <BarChart size={20} />
          </div>
        </div>

        <div className="glass-card flex-between">
          <div>
            <span className="text-muted text-xs font-mono uppercase tracking-wider">Total System Revenue</span>
            <h3 style={{ fontSize: '2rem', fontWeight: '800', marginTop: '0.2rem' }}>₹{stats.totalRevenue}</h3>
          </div>
          <div style={{ color: 'var(--success)', background: 'var(--success-bg)', padding: '0.8rem', borderRadius: '12px' }}>
            <ArrowUpRight size={20} />
          </div>
        </div>
      </div>

      {/* Main dashboard splits */}
      <div className="dashboard-grid">
        {/* Left Column: Complaints & Support queues */}
        {(activeSection === 'admin' || activeSection === 'admin-complaints') && (
        <div className={`${activeSection === 'admin-complaints' ? 'col-12' : 'col-8'} flex flex-col gap-6`}>
          <div className="glass-card">
            <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldAlert size={18} className="text-muted" /> Active Customer Complaints
            </h3>
            
            <div style={{ overflowX: 'auto' }}>
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Issue Description</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {complaints.map(c => (
                    <tr key={c.id}>
                      <td style={{ fontWeight: '600' }}>{c.user}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{c.issue}</td>
                      <td>{c.date}</td>
                      <td>
                        <span className={`badge ${c.status === 'Resolved' ? 'badge-success' : 'badge-warning'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {c.status === 'Open' ? (
                          <button className="btn btn-primary btn-sm" onClick={() => handleResolveComplaint(c.id)}>
                            Resolve
                          </button>
                        ) : (
                          <span style={{ color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                            <CheckCircle2 size={12} /> Closed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )}

        {/* Right Column: AI Analytical Insights */}
        {(activeSection === 'admin' || activeSection === 'admin-ai') && (
        <div className={activeSection === 'admin-ai' ? 'col-12' : 'col-4'}>
          <div className="glass-card" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ fontSize: '1.2rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Cpu size={18} className="text-muted" /> AI Insights Engine
              </h3>
              <p className="text-muted text-xs mb-6">Run predictive calculations on city parking density and occupancy behaviors.</p>

              {aiAnalyzing && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  <div className="skeleton" style={{ height: '50px', width: '100%' }} />
                  <div className="skeleton" style={{ height: '40px', width: '90%' }} />
                  <div className="skeleton" style={{ height: '60px', width: '95%' }} />
                </div>
              )}

              {aiInsight && !aiAnalyzing && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ padding: '1rem', background: 'var(--primary-light)', borderLeft: '3px solid var(--primary)', borderRadius: '0.5rem', fontSize: '0.8rem', lineHeight: '1.5' }}>
                    <strong>Density surges:</strong> {aiInsight.occupancy}
                  </div>
                  <div style={{ padding: '1rem', background: 'var(--secondary-light)', borderLeft: '3px solid var(--secondary)', borderRadius: '0.5rem', fontSize: '0.8rem', lineHeight: '1.5' }}>
                    <strong>Revenue tracks:</strong> {aiInsight.revenue}
                  </div>
                  <div style={{ padding: '1rem', background: 'var(--accent-light)', borderLeft: '3px solid var(--accent)', borderRadius: '0.5rem', fontSize: '0.8rem', lineHeight: '1.5' }}>
                    <strong>Hardware health:</strong> {aiInsight.complaints}
                  </div>
                </div>
              )}

              {!aiInsight && !aiAnalyzing && (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-light)' }}>
                  <Cpu size={30} style={{ margin: '0 auto 1rem auto', opacity: '0.4' }} />
                  <p className="text-xs">No analysis compiled yet. Run telemetry below.</p>
                </div>
              )}
            </div>

            <button 
              className="btn btn-primary w-full mt-6" 
              onClick={runAiAnalysis}
              disabled={aiAnalyzing}
            >
              {aiAnalyzing ? 'Analyzing System...' : 'Run Telemetry Scan'}
            </button>
          </div>
        </div>
        )}
      </div>

      {/* Property Ownership Verification Review Queue */}
      {activeSection === 'admin' && (
        <div className="glass-card mt-6">
          <div className="flex-between mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShieldCheck size={18} color="var(--primary)" /> Property Ownership Verifications
              </h3>
              <p className="text-xs text-muted">
                Review owner-submitted ownership or authorization proofs before garages go live.
              </p>
            </div>
            <select
              style={{ width: 'auto', padding: '0.45rem 0.75rem', fontSize: '0.8rem' }}
              value={verifFilter}
              onChange={(e) => {
                setVerifFilter(e.target.value);
                loadVerifications(e.target.value);
              }}
            >
              <option value="ALL">All Submitted</option>
              <option value="PENDING">Pending Review</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="ACTION_REQUIRED">Requires Changes</option>
            </select>
          </div>

          {verifications.length === 0 ? (
            <p className="text-xs text-muted">No property verification submissions found.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th>Owner</th>
                    <th>Type</th>
                    <th>Docs</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {verifications.map((v) => {
                    const stMeta = getStatusMeta(v.verificationStatus);
                    return (
                      <tr key={v.parkingId}>
                        <td>
                          <strong>{v.title}</strong>
                          <div className="text-xs text-muted">{v.location}</div>
                        </td>
                        <td>
                          <div>{v.ownerName}</div>
                          <div className="text-xs text-muted">{v.ownerEmail}</div>
                        </td>
                        <td>{v.verificationType || '—'}</td>
                        <td>{v.documents?.length || 0}</td>
                        <td>
                          <span className={`badge ${stMeta.badgeClass}`}>{stMeta.label}</span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setReviewTarget(v);
                              setReviewRemarks(v.verificationRemarks || '');
                            }}
                          >
                            <Eye size={13} /> Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {reviewTarget && (
        <div className="modal-overlay" onClick={() => setReviewTarget(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>{reviewTarget.title}</h3>
                <p className="text-xs text-muted">
                  Owner: {reviewTarget.ownerName} ({reviewTarget.ownerEmail}) • {reviewTarget.verificationType}
                </p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setReviewTarget(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
              {(reviewTarget.documents || []).map((doc) => (
                <div
                  key={doc.id}
                  className="flex-between"
                  style={{ padding: '0.65rem 0.8rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700' }}>
                      {doc.documentType} — {doc.originalFilename}
                    </div>
                    <div className="text-xs text-muted">
                      {formatFileSize(doc.fileSize)} • {formatDateTime(doc.uploadedAt)}
                      {doc.description ? ` • ${doc.description}` : ''}
                    </div>
                  </div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openAdminDoc(doc)}>
                    <Eye size={12} /> View File
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-1 mb-4">
              <label className="text-xs font-semibold text-muted">
                Review Remarks (required for Reject / Request Changes)
              </label>
              <textarea
                rows={3}
                placeholder="Enter approval note or rejection/revision reason..."
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={reviewSubmitting}
                onClick={() => handleAdminReview('REJECT')}
              >
                Reject
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={reviewSubmitting}
                onClick={() => handleAdminReview('ACTION_REQUIRED')}
              >
                Request Changes
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={reviewSubmitting}
                onClick={() => handleAdminReview('APPROVE')}
              >
                Approve Property
              </button>
            </div>
          </div>
        </div>
      )}

      {docPreview && (
        <div
          className="modal-overlay"
          onClick={() => {
            URL.revokeObjectURL(docPreview.objectUrl);
            setDocPreview(null);
          }}
        >
          <div className="modal-content" style={{ maxWidth: '760px' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex-between mb-3">
              <strong>{docPreview.filename}</strong>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <a href={docPreview.objectUrl} download={docPreview.filename} className="btn btn-outline btn-sm">
                  <Download size={13} /> Download
                </a>
                <button
                  type="button"
                  className="sp-icon-btn"
                  onClick={() => {
                    URL.revokeObjectURL(docPreview.objectUrl);
                    setDocPreview(null);
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            {docPreview.mimeType === 'application/pdf' ? (
              <iframe title={docPreview.filename} src={docPreview.objectUrl} style={{ width: '100%', height: '65vh', border: '1px solid var(--border)' }} />
            ) : (
              <img src={docPreview.objectUrl} alt={docPreview.filename} style={{ maxWidth: '100%', maxHeight: '65vh', display: 'block', margin: '0 auto' }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
