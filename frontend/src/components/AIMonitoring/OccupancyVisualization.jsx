import React, { useState, useEffect } from 'react';
import { Layers } from 'lucide-react';

function slotStatusClass(status) {
  const upper = String(status || '').toUpperCase();
  if (upper === 'AVAILABLE') return 'available';
  if (upper === 'OCCUPIED') return 'occupied';
  if (upper === 'RESERVED') return 'reserved';
  return 'unavailable';
}

export default function OccupancyVisualization({ facilities, selectedFacilityId }) {
  const [activeLayoutFacilityId, setActiveLayoutFacilityId] = useState('');

  useEffect(() => {
    if (selectedFacilityId !== 'ALL') {
      setActiveLayoutFacilityId(selectedFacilityId);
    } else if (facilities.length > 0) {
      setActiveLayoutFacilityId((prev) =>
        facilities.some((f) => f.id === prev) ? prev : facilities[0].id
      );
    }
  }, [selectedFacilityId, facilities]);

  const scopedFacilities =
    selectedFacilityId === 'ALL'
      ? facilities
      : facilities.filter((f) => f.id === selectedFacilityId);

  const totals = scopedFacilities.reduce(
    (acc, f) => {
      acc.total += f.totalSlots;
      acc.occupied += f.occupiedSlots;
      acc.available += f.availableSlots;
      acc.reserved += f.reservedSlots;
      acc.unavailable += f.unavailableSlots;
      return acc;
    },
    { total: 0, occupied: 0, available: 0, reserved: 0, unavailable: 0 }
  );

  const occupancyPct = totals.total > 0 ? Math.round((totals.occupied / totals.total) * 100) : 0;
  const activeFacility =
    scopedFacilities.find((f) => f.id === activeLayoutFacilityId) || scopedFacilities[0];

  return (
    <section className="glass-card">
      <div className="aim-section-header">
        <div>
          <h3 className="aim-section-title">
            <Layers size={19} color="var(--primary)" /> Parking Occupancy Visualization
          </h3>
          <p className="text-muted text-xs">
            Slot-level availability breakdown across your selected parking facilities.
          </p>
        </div>

        <div className="aim-slot-legend">
          <span className="aim-legend-item">
            <span className="aim-legend-dot" style={{ background: 'var(--success)' }} /> Available
          </span>
          <span className="aim-legend-item">
            <span className="aim-legend-dot" style={{ background: 'var(--danger)' }} /> Occupied
          </span>
          <span className="aim-legend-item">
            <span className="aim-legend-dot" style={{ background: 'var(--warning)' }} /> Reserved
          </span>
          <span className="aim-legend-item">
            <span className="aim-legend-dot" style={{ background: 'var(--text-light)' }} /> Unavailable
          </span>
        </div>
      </div>

      <div className="aim-occ-stats-grid">
        <div className="aim-occ-stat total">
          <span className="text-xs text-muted">Total Slots</span>
          <div style={{ fontSize: '1.3rem', fontWeight: '800' }}>{totals.total}</div>
        </div>
        <div className="aim-occ-stat occupied">
          <span className="text-xs text-muted">Occupied</span>
          <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#ef4444' }}>
            {totals.occupied}
          </div>
        </div>
        <div className="aim-occ-stat available">
          <span className="text-xs text-muted">Available</span>
          <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#10b981' }}>
            {totals.available}
          </div>
        </div>
        <div className="aim-occ-stat reserved">
          <span className="text-xs text-muted">Reserved</span>
          <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#f59e0b' }}>
            {totals.reserved}
          </div>
        </div>
        <div className="aim-occ-stat unavailable">
          <span className="text-xs text-muted">Unavailable</span>
          <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#64748b' }}>
            {totals.unavailable}
          </div>
        </div>
        <div className="aim-occ-stat rate">
          <span className="text-xs text-muted">Occupancy %</span>
          <div style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--primary)' }}>
            {occupancyPct}%
          </div>
        </div>
      </div>

      {totals.total > 0 && (
        <div className="aim-occ-segment-bar" title="Available / Occupied / Reserved / Unavailable distribution">
          <div style={{ width: `${(totals.available / totals.total) * 100}%`, background: '#10b981' }} />
          <div style={{ width: `${(totals.occupied / totals.total) * 100}%`, background: '#ef4444' }} />
          <div style={{ width: `${(totals.reserved / totals.total) * 100}%`, background: '#f59e0b' }} />
          <div style={{ width: `${(totals.unavailable / totals.total) * 100}%`, background: '#64748b' }} />
        </div>
      )}

      {scopedFacilities.length > 1 && (
        <div className="sp-tabs" style={{ marginBottom: '0.75rem' }}>
          {scopedFacilities.map((fac) => (
            <button
              key={fac.id}
              type="button"
              className={`sp-tab ${activeFacility?.id === fac.id ? 'active' : ''}`}
              onClick={() => setActiveLayoutFacilityId(fac.id)}
            >
              {fac.name} ({fac.occupiedSlots}/{fac.totalSlots})
            </button>
          ))}
        </div>
      )}

      {activeFacility && activeFacility.slots?.length > 0 ? (
        <>
          <div className="flex-between text-xs text-muted">
            <span>
              Layout for <strong>{activeFacility.name}</strong>
            </span>
            <span>{activeFacility.occupancyPercent}% occupied</span>
          </div>
          <div className="aim-slot-grid">
            {activeFacility.slots.map((slot) => (
              <div
                key={slot.id}
                className={`aim-slot-tile ${slotStatusClass(slot.status)}`}
                title={`${slot.slotNumber} (${slot.vehicleCategory}) — ${slot.status}`}
              >
                <span>{slot.slotNumber}</span>
                <span style={{ fontSize: '0.58rem', opacity: 0.85 }}>{slot.vehicleCategory}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="aim-empty-state">
          <p className="text-sm">No slot layout records available for this facility.</p>
        </div>
      )}
    </section>
  );
}
