import React, { useState } from 'react';
import { ScanLine, CarFront, Clock, Maximize2, X } from 'lucide-react';

function authBadgeClass(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'authorized' || s === 'booked') return 'badge-success';
  if (s === 'unauthorized') return 'badge-danger';
  return 'badge-warning';
}

export default function AnprRecognitionSection({ events, isDemo }) {
  const [expandedCapture, setExpandedCapture] = useState(null);

  return (
    <section className="glass-card">
      <div className="aim-section-header">
        <div>
          <h3 className="aim-section-title">
            <ScanLine size={19} color="var(--primary)" /> ANPR Vehicle Recognition
          </h3>
          <p className="text-muted text-xs">
            {isDemo
              ? 'Simulated number plate recognition samples (not connected to live OCR).'
              : 'Live Automatic Number Plate Recognition events from connected AI engines.'}
          </p>
        </div>
        {isDemo && (
          <span className="badge badge-warning">Simulated ANPR</span>
        )}
      </div>

      {events.length === 0 ? (
        <div className="aim-empty-state">
          <ScanLine size={34} style={{ margin: '0 auto 0.65rem auto', opacity: 0.45 }} />
          <h4 style={{ fontSize: '0.94rem', fontWeight: '700' }}>
            No ANPR recognition service connected
          </h4>
          <p className="text-xs text-muted mt-1">
            Connect a camera + ANPR inference pipeline to capture live vehicle plates and confidence scores.
          </p>
        </div>
      ) : (
        <div className="aim-anpr-list">
          {events.map((evt) => (
            <div key={evt.id} className="aim-anpr-card">
              <div
                className="aim-plate-capture"
                role={evt.capturedImageUrl ? 'button' : undefined}
                tabIndex={evt.capturedImageUrl ? 0 : undefined}
                style={{ cursor: evt.capturedImageUrl ? 'pointer' : 'default' }}
                onClick={() => evt.capturedImageUrl && setExpandedCapture(evt)}
                onKeyDown={(e) => {
                  if (evt.capturedImageUrl && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setExpandedCapture(evt);
                  }
                }}
                title={evt.capturedImageUrl ? 'Click to enlarge capture' : undefined}
              >
                {evt.capturedImageUrl ? (
                  <>
                    <img
                      src={evt.capturedImageUrl}
                      alt={`${evt.vehicleType} ${evt.vehicleNumber}`}
                      className="aim-plate-capture-img"
                    />
                    <span className="aim-plate-capture-tag">
                      {evt.isSimulated ? 'SIMULATED' : 'LIVE'}
                    </span>
                    <span className="aim-plate-capture-zoom">
                      <Maximize2 size={11} />
                    </span>
                  </>
                ) : (
                  <>
                    <CarFront size={20} color="#38bdf8" />
                    <span style={{ fontSize: '0.6rem', opacity: 0.8 }}>
                      {evt.isSimulated ? 'Simulated Capture' : 'Captured Frame'}
                    </span>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', minWidth: 0 }}>
                <div className="flex-between" style={{ gap: '0.5rem' }}>
                  <span className="aim-plate-badge">{evt.vehicleNumber}</span>
                  <span className={`badge ${authBadgeClass(evt.authorizationStatus)}`}>
                    {evt.authorizationStatus}
                  </span>
                </div>

                <div className="flex-between text-xs text-muted">
                  <span>
                    {evt.vehicleType} • {evt.facilityName}
                  </span>
                  <span style={{ fontWeight: '700', color: 'var(--primary)' }}>
                    {evt.confidence}% confidence
                  </span>
                </div>

                <div className="flex-between text-xs text-muted">
                  <span>{evt.cameraName}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Clock size={12} />{' '}
                    {evt.timestamp ? new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {expandedCapture && (
        <div className="modal-overlay" onClick={() => setExpandedCapture(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '620px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-3 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: '800' }}>
                  {expandedCapture.vehicleNumber} ({expandedCapture.vehicleType})
                </h4>
                <p className="text-xs text-muted">
                  {expandedCapture.facilityName} • {expandedCapture.cameraName}
                </p>
              </div>
              <button
                type="button"
                className="sp-icon-btn"
                onClick={() => setExpandedCapture(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ position: 'relative', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border)' }}>
              <img
                src={expandedCapture.capturedImageUrl}
                alt={expandedCapture.vehicleNumber}
                style={{ width: '100%', display: 'block', maxHeight: '60vh', objectFit: 'cover' }}
              />
              <span className="aim-plate-capture-tag" style={{ fontSize: '0.68rem', padding: '0.22rem 0.55rem' }}>
                {expandedCapture.isSimulated ? 'SIMULATED CAPTURE PREVIEW' : 'LIVE CAPTURE'}
              </span>
            </div>

            <div className="flex-between text-xs text-muted mt-3">
              <span>Confidence: {expandedCapture.confidence}%</span>
              <span>Status: {expandedCapture.authorizationStatus}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
