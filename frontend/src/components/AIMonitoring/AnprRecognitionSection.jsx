import React from 'react';
import { ScanLine, CarFront, Clock } from 'lucide-react';

function authBadgeClass(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'authorized' || s === 'booked') return 'badge-success';
  if (s === 'unauthorized') return 'badge-danger';
  return 'badge-warning';
}

export default function AnprRecognitionSection({ events, isDemo }) {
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
              <div className="aim-plate-capture">
                <CarFront size={20} color="#38bdf8" />
                <span style={{ fontSize: '0.6rem', opacity: 0.8 }}>
                  {evt.isSimulated ? 'Simulated Capture' : 'Captured Frame'}
                </span>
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
    </section>
  );
}
