import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert, CameraOff, Activity, Clock } from 'lucide-react';

const ALERT_CATEGORIES = [
  'All',
  'Unauthorized vehicle detected',
  'Unknown number plate',
  'Camera disconnected',
  'Parking occupancy threshold exceeded',
  'Unexpected vehicle activity'
];

function severityBadgeClass(severity) {
  const s = String(severity || '').toLowerCase();
  if (s === 'high') return 'badge-danger';
  if (s === 'medium') return 'badge-warning';
  return 'badge-success';
}

function getAlertIcon(category) {
  const c = String(category || '').toLowerCase();
  if (c.includes('camera')) return CameraOff;
  if (c.includes('unauthorized')) return ShieldAlert;
  if (c.includes('occupancy')) return Activity;
  return AlertTriangle;
}

export default function AiAlertsPanel({ alerts, isDemo }) {
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('ALL');

  const highCount = alerts.filter((a) => String(a.severity).toLowerCase() === 'high').length;
  const medCount = alerts.filter((a) => String(a.severity).toLowerCase() === 'medium').length;
  const lowCount = alerts.filter((a) => String(a.severity).toLowerCase() === 'low').length;

  const filteredAlerts = alerts.filter((a) => {
    const matchesCat = categoryFilter === 'All' ? true : a.category === categoryFilter;
    const matchesSev =
      severityFilter === 'ALL'
        ? true
        : String(a.severity || '').toUpperCase() === severityFilter;
    return matchesCat && matchesSev;
  });

  return (
    <section className="glass-card">
      <div className="aim-section-header">
        <div>
          <h3 className="aim-section-title">
            <AlertTriangle size={19} color="var(--secondary)" /> AI Alerts Panel
          </h3>
          <p className="text-muted text-xs">
            {isDemo
              ? 'Simulated security, occupancy, and hardware alerts for preview.'
              : 'Live operational alerts from connected monitoring services.'}
          </p>
        </div>

        <select
          className="aim-select"
          style={{ minWidth: '185px' }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          {ALERT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'All' ? 'All Alert Categories' : cat}
            </option>
          ))}
        </select>
      </div>

      {alerts.length > 0 && (
        <div className="aim-alert-chips">
          <button
            type="button"
            className={`aim-alert-chip ${severityFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setSeverityFilter('ALL')}
          >
            All ({alerts.length})
          </button>
          <button
            type="button"
            className={`aim-alert-chip high ${severityFilter === 'HIGH' ? 'active' : ''}`}
            onClick={() => setSeverityFilter(severityFilter === 'HIGH' ? 'ALL' : 'HIGH')}
          >
            <span className="aim-legend-dot" style={{ background: severityFilter === 'HIGH' ? '#ffffff' : '#ef4444' }} />
            High ({highCount})
          </button>
          <button
            type="button"
            className={`aim-alert-chip medium ${severityFilter === 'MEDIUM' ? 'active' : ''}`}
            onClick={() => setSeverityFilter(severityFilter === 'MEDIUM' ? 'ALL' : 'MEDIUM')}
          >
            <span className="aim-legend-dot" style={{ background: severityFilter === 'MEDIUM' ? '#ffffff' : '#f59e0b' }} />
            Medium ({medCount})
          </button>
          <button
            type="button"
            className={`aim-alert-chip low ${severityFilter === 'LOW' ? 'active' : ''}`}
            onClick={() => setSeverityFilter(severityFilter === 'LOW' ? 'ALL' : 'LOW')}
          >
            <span className="aim-legend-dot" style={{ background: severityFilter === 'LOW' ? '#ffffff' : '#0ea5e9' }} />
            Low ({lowCount})
          </button>
        </div>
      )}

      {alerts.length === 0 ? (
        <div className="aim-empty-state">
          <AlertTriangle size={34} style={{ margin: '0 auto 0.65rem auto', opacity: 0.45 }} />
          <h4 style={{ fontSize: '0.94rem', fontWeight: '700' }}>No active AI alerts</h4>
          <p className="text-xs text-muted mt-1">
            Real-time anomaly alerts will appear here once monitoring cameras and AI detectors are connected.
          </p>
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="aim-empty-state">
          <p className="text-sm">No alerts found for the selected category.</p>
        </div>
      ) : (
        <div className="aim-alerts-list">
          {filteredAlerts.map((alert) => {
            const Icon = getAlertIcon(alert.category);
            const sevClass = String(alert.severity || 'low').toLowerCase();

            return (
              <div key={alert.id} className={`aim-alert-item ${sevClass}`}>
                <div className={`aim-alert-icon-box ${sevClass}`}>
                  <Icon size={16} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex-between" style={{ gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.86rem' }}>{alert.title}</strong>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                      <span className="badge" style={{ background: 'var(--surface-solid)', borderColor: 'var(--border)', fontSize: '0.66rem' }}>
                        {alert.isSimulated ? 'Simulated' : 'Live'}
                      </span>
                      <span className={`badge ${severityBadgeClass(alert.severity)}`}>
                        {alert.severity}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-muted mt-1">{alert.description}</p>
                  <div className="flex-between text-xs text-muted mt-2">
                    <span className="badge" style={{ background: 'var(--surface-solid)', borderColor: 'var(--border)', fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                      {alert.facilityName}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Clock size={11} />{' '}
                      {alert.timestamp ? new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
