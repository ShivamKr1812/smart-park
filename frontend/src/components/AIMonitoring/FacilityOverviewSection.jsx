import React from 'react';
import { Building2, MapPin, Cctv, CheckCircle2 } from 'lucide-react';

export default function FacilityOverviewSection({
  facilities,
  selectedFacilityId,
  onSelectFacility,
  isDemo
}) {
  return (
    <section className="glass-card">
      <div className="aim-section-header">
        <div>
          <h3 className="aim-section-title">
            <Building2 size={19} color="var(--primary)" /> Facility-wise Monitoring
          </h3>
          <p className="text-muted text-xs">
            Click a facility card to scope camera feeds, occupancy grid, and detection logs.
          </p>
        </div>
        {selectedFacilityId !== 'ALL' && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onSelectFacility('ALL')}
          >
            Show All Facilities
          </button>
        )}
      </div>

      <div className="aim-facilities-grid">
        {facilities.map((fac) => {
          const isSelected = selectedFacilityId === fac.id;
          const barColor =
            fac.occupancyPercent >= 80
              ? 'var(--danger)'
              : fac.occupancyPercent >= 55
              ? 'var(--warning)'
              : 'var(--success)';

          return (
            <div
              key={fac.id}
              role="button"
              tabIndex={0}
              className={`glass-card aim-facility-card ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectFacility(isSelected ? 'ALL' : fac.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectFacility(isSelected ? 'ALL' : fac.id);
                }
              }}
            >
              <div className="flex-between mb-2">
                <div style={{ minWidth: 0 }}>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: '700' }}>{fac.name}</h4>
                  <div
                    className="text-xs text-muted"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.15rem' }}
                  >
                    <MapPin size={12} /> {fac.location || 'Location not set'}
                  </div>
                </div>
                <span className={`badge ${fac.connectedCameras > 0 ? 'badge-success' : 'badge-warning'}`}>
                  {isDemo ? 'Simulated' : fac.status || 'ACTIVE'}
                </span>
              </div>

              <div style={{ margin: '0.8rem 0' }}>
                <div className="flex-between text-xs mb-1">
                  <span className="text-muted">Occupancy</span>
                  <strong>
                    {fac.occupiedSlots}/{fac.totalSlots} ({fac.occupancyPercent}%)
                  </strong>
                </div>
                <div className="aim-progress-track">
                  <div
                    className="aim-progress-fill"
                    style={{ width: `${fac.occupancyPercent}%`, background: barColor }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0.5rem',
                  fontSize: '0.75rem',
                  paddingTop: '0.6rem',
                  borderTop: '1px solid var(--border)'
                }}
              >
                <div>
                  <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                    Available
                  </span>
                  <strong style={{ color: 'var(--success)' }}>{fac.availableSlots}</strong>
                </div>
                <div>
                  <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                    Cameras
                  </span>
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Cctv size={12} /> {fac.connectedCameras}
                  </strong>
                </div>
                <div>
                  <span className="text-muted" style={{ display: 'block', fontSize: '0.68rem' }}>
                    Status
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontWeight: '600' }}>
                    <CheckCircle2 size={12} color="var(--primary)" />{' '}
                    {fac.connectedCameras > 0 ? 'Active' : 'No Cam'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
