import React, { useState } from 'react';
import { Cctv, CameraOff, Maximize2, X, Wifi, WifiOff, Clock } from 'lucide-react';

const CAMERA_CATEGORIES = ['All', 'Entrance Camera', 'Exit Camera', 'Parking Area Camera'];

function formatTime(iso) {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'N/A';
  }
}

export default function CameraMonitoringSection({ cameras, selectedCameraId, onSelectCamera, isDemo }) {
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [expandedCamera, setExpandedCamera] = useState(null);

  const visibleCameras = cameras.filter((cam) =>
    categoryFilter === 'All' ? true : cam.category === categoryFilter
  );

  return (
    <section className="glass-card">
      <div className="aim-section-header">
        <div>
          <h3 className="aim-section-title">
            <Cctv size={19} color="var(--primary)" /> Camera Monitoring
          </h3>
          <p className="text-muted text-xs">
            {isDemo
              ? 'Simulated IP camera placeholders for Entrance, Exit, and Parking Area lanes.'
              : 'Live camera hardware status and authorized streams for your facilities.'}
          </p>
        </div>

        <div className="aim-filter-pills">
          {CAMERA_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`aim-pill-btn ${categoryFilter === cat ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {cameras.length === 0 ? (
        <div className="aim-empty-state">
          <CameraOff size={38} style={{ margin: '0 auto 0.75rem auto', opacity: 0.45 }} />
          <h4 style={{ fontSize: '0.98rem', fontWeight: '700' }}>
            No camera connected to this facility.
          </h4>
          <p className="text-xs text-muted mt-1">
            Connect an authorized IP / ANPR camera stream in future hardware integration to inspect live previews.
          </p>
        </div>
      ) : visibleCameras.length === 0 ? (
        <div className="aim-empty-state">
          <p className="text-sm">No cameras match the selected category filter.</p>
        </div>
      ) : (
        <div className="aim-cameras-grid">
          {visibleCameras.map((cam) => {
            const isConnected = cam.status === 'Connected';
            const isSelected = selectedCameraId === cam.id;

            return (
              <div
                key={cam.id}
                className="glass-card"
                style={{
                  border: isSelected ? '1.5px solid var(--secondary)' : '1px solid var(--border)',
                  cursor: 'pointer'
                }}
                onClick={() => onSelectCamera(isSelected ? '' : cam.id)}
              >
                <div className="aim-camera-preview">
                  <div className="aim-camera-preview-grid" />
                  <span className="aim-camera-tag">
                    {cam.isSimulated ? 'SIMULATED PREVIEW' : 'LIVE STREAM'}
                  </span>
                  <button
                    type="button"
                    className="aim-camera-expand"
                    title="Expand Camera Preview"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedCamera(cam);
                    }}
                  >
                    <Maximize2 size={14} />
                  </button>

                  {isConnected ? (
                    <>
                      <Cctv size={32} color="#38bdf8" />
                      <span style={{ fontSize: '0.72rem', fontWeight: '700', marginTop: '0.45rem' }}>
                        {cam.isSimulated
                          ? 'Simulated Camera Footage Placeholder'
                          : 'Authorized Stream Ready'}
                      </span>
                      <span style={{ fontSize: '0.66rem', opacity: 0.72 }}>
                        {cam.category} • {cam.resolution || '1080p'}
                      </span>
                    </>
                  ) : (
                    <>
                      <CameraOff size={32} color="#f87171" />
                      <span style={{ fontSize: '0.72rem', fontWeight: '700', marginTop: '0.45rem', color: '#fca5a5' }}>
                        Signal Offline
                      </span>
                      <span style={{ fontSize: '0.66rem', opacity: 0.72 }}>
                        Check camera power or RTSP link
                      </span>
                    </>
                  )}
                </div>

                <div className="flex-between mb-2">
                  <div style={{ minWidth: 0 }}>
                    <h4 style={{ fontSize: '0.92rem', fontWeight: '700' }}>{cam.name}</h4>
                    <span className="text-xs text-muted font-mono">{cam.id}</span>
                  </div>
                  <span className={`badge ${isConnected ? 'badge-success' : 'badge-danger'}`}>
                    {isConnected ? <Wifi size={12} style={{ marginRight: '0.25rem' }} /> : <WifiOff size={12} style={{ marginRight: '0.25rem' }} />}
                    {cam.status}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem', fontSize: '0.76rem' }}>
                  <div className="flex-between">
                    <span className="text-muted">Facility</span>
                    <strong>{cam.facilityName}</strong>
                  </div>
                  <div className="flex-between">
                    <span className="text-muted">Location</span>
                    <span>{cam.location}</span>
                  </div>
                  <div className="flex-between">
                    <span className="text-muted">Last Vehicle</span>
                    <span className="font-mono" style={{ fontWeight: '700' }}>
                      {cam.lastDetectedVehicle || 'None'}
                    </span>
                  </div>
                  <div className="flex-between">
                    <span className="text-muted">Last Detection</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Clock size={12} /> {formatTime(cam.lastDetectionAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {expandedCamera && (
        <div className="modal-overlay" onClick={() => setExpandedCamera(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '640px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between mb-4">
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>{expandedCamera.name}</h3>
                <p className="text-xs text-muted">
                  {expandedCamera.id} • {expandedCamera.facilityName} ({expandedCamera.category})
                </p>
              </div>
              <button
                type="button"
                className="sp-icon-btn"
                onClick={() => setExpandedCamera(null)}
                title="Close Preview"
              >
                <X size={18} />
              </button>
            </div>

            <div className="aim-camera-preview" style={{ height: '270px' }}>
              <div className="aim-camera-preview-grid" />
              <span className="aim-camera-tag">
                {expandedCamera.isSimulated
                  ? 'SIMULATED PREVIEW — NOT A LIVE CAMERA FEED'
                  : 'AUTHORIZED CAMERA FEED'}
              </span>
              {expandedCamera.status === 'Connected' ? (
                <>
                  <Cctv size={44} color="#38bdf8" />
                  <span style={{ fontSize: '0.85rem', fontWeight: '700', marginTop: '0.6rem' }}>
                    {expandedCamera.location}
                  </span>
                  <span style={{ fontSize: '0.72rem', opacity: 0.78, marginTop: '0.25rem' }}>
                    {expandedCamera.fps || 'Simulated Placeholder'} • Last Plate:{' '}
                    {expandedCamera.lastDetectedVehicle || 'N/A'}
                  </span>
                </>
              ) : (
                <>
                  <CameraOff size={44} color="#f87171" />
                  <span style={{ fontSize: '0.85rem', fontWeight: '700', marginTop: '0.6rem', color: '#fca5a5' }}>
                    Camera Disconnected
                  </span>
                </>
              )}
            </div>

            <div className="flex-between text-xs text-muted">
              <span>Status: {expandedCamera.status}</span>
              <span>Last Detection: {formatTime(expandedCamera.lastDetectionAt)}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
