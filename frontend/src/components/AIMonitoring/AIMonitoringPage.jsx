import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Building2,
  Layers,
  CarFront,
  CheckCircle2,
  Cctv,
  AlertTriangle,
  RefreshCw,
  Wifi,
  WifiOff,
  AlertCircle
} from 'lucide-react';
import { monitoringService } from './monitoringService';
import FacilityOverviewSection from './FacilityOverviewSection';
import CameraMonitoringSection from './CameraMonitoringSection';
import OccupancyVisualization from './OccupancyVisualization';
import AnprRecognitionSection from './AnprRecognitionSection';
import AiAlertsPanel from './AiAlertsPanel';
import DetectionActivityTable from './DetectionActivityTable';
import './AIMonitoring.css';

export default function AIMonitoringPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedFacilityId, setSelectedFacilityId] = useState('ALL');
  const [selectedCameraId, setSelectedCameraId] = useState('');

  const loadMonitoring = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const snapshot = await monitoringService.getSnapshot();
      setData(snapshot);
    } catch (err) {
      setError(err.message || 'Unable to load AI Monitoring telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMonitoring();
    const unsubscribe = monitoringService.subscribeToUpdates((updated) => {
      if (updated) setData(updated);
    });
    return () => unsubscribe();
  }, [loadMonitoring]);

  const isDemo = monitoringService.isDemoMode();
  const facilities = useMemo(() => data?.facilities || [], [data]);

  const scopedCameras = useMemo(() => {
    const all = data?.cameras || [];
    return selectedFacilityId === 'ALL'
      ? all
      : all.filter((c) => c.facilityId === selectedFacilityId);
  }, [data, selectedFacilityId]);

  const scopedAnpr = useMemo(() => {
    const all = data?.anprEvents || [];
    return all.filter((evt) => {
      if (selectedFacilityId !== 'ALL' && evt.facilityId !== selectedFacilityId) return false;
      if (selectedCameraId && evt.cameraId !== selectedCameraId) return false;
      return true;
    });
  }, [data, selectedFacilityId, selectedCameraId]);

  const scopedAlerts = useMemo(() => {
    const all = data?.alerts || [];
    return selectedFacilityId === 'ALL'
      ? all
      : all.filter((a) => a.facilityId === selectedFacilityId);
  }, [data, selectedFacilityId]);

  const scopedActivity = useMemo(() => {
    const all = data?.activity || [];
    return all.filter((row) => {
      if (selectedFacilityId !== 'ALL' && row.facilityId !== selectedFacilityId) return false;
      if (selectedCameraId && row.cameraId !== selectedCameraId) return false;
      return true;
    });
  }, [data, selectedFacilityId, selectedCameraId]);

  const scopedSummary = useMemo(() => {
    if (!data?.summary) {
      return {
        totalFacilities: 0,
        totalSlots: 0,
        occupiedSlots: 0,
        availableSlots: 0,
        vehiclesDetected: 0,
        connectedCameras: 0,
        disconnectedCameras: 0,
        activeAlerts: 0
      };
    }
    if (selectedFacilityId === 'ALL') return data.summary;

    const fac = facilities.find((f) => f.id === selectedFacilityId);
    if (!fac) return data.summary;

    const connectedCameras = scopedCameras.filter((c) => c.status === 'Connected').length;
    return {
      totalFacilities: 1,
      totalSlots: fac.totalSlots,
      occupiedSlots: fac.occupiedSlots,
      availableSlots: fac.availableSlots,
      vehiclesDetected: scopedActivity.length,
      connectedCameras,
      disconnectedCameras: scopedCameras.length - connectedCameras,
      activeAlerts: scopedAlerts.length
    };
  }, [data, selectedFacilityId, facilities, scopedCameras, scopedActivity, scopedAlerts]);

  const formattedUpdated = data?.lastUpdated
    ? new Date(data.lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : '--:--:--';

  const statCards = [
    {
      label: 'Total Parking Facilities',
      value: scopedSummary.totalFacilities,
      desc: selectedFacilityId === 'ALL' ? 'Monitored owner sites' : 'Selected facility',
      icon: Building2,
      color: 'var(--primary)',
      bg: 'var(--primary-light)',
      status: scopedSummary.totalFacilities > 0 ? 'Active' : 'Empty'
    },
    {
      label: 'Total Parking Slots',
      value: scopedSummary.totalSlots,
      desc: 'Configured parking bays',
      icon: Layers,
      color: 'var(--primary)',
      bg: 'var(--primary-light)',
      status: 'Capacity'
    },
    {
      label: 'Occupied Slots',
      value: scopedSummary.occupiedSlots,
      desc: `${scopedSummary.totalSlots > 0 ? Math.round((scopedSummary.occupiedSlots / scopedSummary.totalSlots) * 100) : 0}% utilization`,
      icon: CarFront,
      color: 'var(--danger)',
      bg: 'var(--danger-bg)',
      status: 'In Use'
    },
    {
      label: 'Available Slots',
      value: scopedSummary.availableSlots,
      desc: 'Ready for incoming vehicles',
      icon: CheckCircle2,
      color: 'var(--success)',
      bg: 'var(--success-bg)',
      status: 'Open'
    },
    {
      label: 'Vehicles Detected',
      value: scopedSummary.vehiclesDetected,
      desc: isDemo ? 'Simulated detection events' : 'Recorded entry/exit logs',
      icon: CarFront,
      color: 'var(--secondary)',
      bg: 'var(--secondary-light)',
      status: isDemo ? 'Demo' : 'Live'
    },
    {
      label: 'Connected Cameras',
      value: scopedSummary.connectedCameras,
      desc: 'Active surveillance nodes',
      icon: Wifi,
      color: 'var(--success)',
      bg: 'var(--success-bg)',
      status: scopedSummary.connectedCameras > 0 ? 'Online' : 'None'
    },
    {
      label: 'Disconnected Cameras',
      value: scopedSummary.disconnectedCameras,
      desc: 'Offline or unlinked feeds',
      icon: WifiOff,
      color: 'var(--warning)',
      bg: 'var(--warning-bg)',
      status: scopedSummary.disconnectedCameras > 0 ? 'Attention' : 'Clear'
    },
    {
      label: 'Active AI Alerts',
      value: scopedSummary.activeAlerts,
      desc: isDemo ? 'Simulated alert events' : 'Live alert queue',
      icon: AlertTriangle,
      color: 'var(--danger)',
      bg: 'var(--danger-bg)',
      status: scopedSummary.activeAlerts > 0 ? 'Review' : 'Clear'
    }
  ];

  return (
    <div className="aim-container">
      {/* Page Header */}
      <header className="aim-header">
        <div>
          <div className="aim-header-title-row">
            <h2 style={{ fontSize: '1.7rem', fontWeight: '800' }}>AI Monitoring</h2>
            <span className={`aim-mode-pill ${isDemo ? 'demo' : 'live'}`}>
              <Cctv size={13} /> {isDemo ? 'DEMO MODE' : 'LIVE MODE'}
            </span>
            <span className="badge badge-success">
              {isDemo ? 'Simulated Telemetry Active' : 'PostgreSQL Live Sync'}
            </span>
          </div>
          <p className="text-muted text-sm font-light" style={{ marginTop: '0.2rem' }}>
            Intelligent parking surveillance and real-time occupancy monitoring.
          </p>
        </div>

        <div className="aim-header-controls">
          <select
            className="aim-select"
            aria-label="Select Parking Facility"
            value={selectedFacilityId}
            onChange={(e) => {
              setSelectedFacilityId(e.target.value);
              setSelectedCameraId('');
            }}
            disabled={!data?.hasFacilities}
          >
            <option value="ALL">All Registered Facilities</option>
            {facilities.map((fac) => (
              <option key={fac.id} value={fac.id}>
                {fac.name}
              </option>
            ))}
          </select>

          <span className="text-xs text-muted font-mono">Updated: {formattedUpdated}</span>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadMonitoring}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </header>

      {/* AI Surveillance Visual Banner */}
      <div className="aim-hero-banner">
        <img
          src={`${process.env.PUBLIC_URL || ''}/ai-monitoring-banner.jpg`}
          alt="Smart Parking AI Surveillance & Occupancy Vision"
          className="aim-hero-banner-img"
        />
        <div className="aim-hero-banner-overlay" />
        <div className="aim-hero-banner-content">
          <div>
            <span className={`aim-mode-pill ${isDemo ? 'demo' : 'live'}`} style={{ marginBottom: '0.45rem' }}>
              <Cctv size={13} /> {isDemo ? 'DEMO PREVIEW' : 'LIVE SURVEILLANCE'}
            </span>
            <h3 className="aim-hero-banner-title">
              AI Vision &amp; Automated Bay Telemetry
            </h3>
            <p className="aim-hero-banner-sub">
              Real-time camera feeds, ANPR plate verification, and smart occupancy analytics across your facilities.
            </p>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="glass-card" style={{ borderColor: 'var(--danger)' }}>
          <div className="flex-between">
            <span style={{ color: 'var(--danger)', fontWeight: '600', fontSize: '0.88rem' }}>
              <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
              {error}
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={loadMonitoring}>
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data ? (
        <div className="aim-stats-grid">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="skeleton" style={{ height: '108px' }} />
          ))}
        </div>
      ) : data && !data.hasFacilities ? (
        /* Live Mode Empty State when Owner has 0 facilities */
        <div className="glass-card aim-empty-state" style={{ padding: '4rem 1.5rem' }}>
          <Building2 size={46} style={{ margin: '0 auto 1rem auto', opacity: 0.45 }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: '800', marginBottom: '0.4rem' }}>
            No parking facilities registered yet.
          </h3>
          <p className="text-sm text-muted" style={{ maxWidth: '460px', margin: '0 auto' }}>
            Register your parking facility to start AI Monitoring.
          </p>
        </div>
      ) : data ? (
        <>
          {/* Statistics Cards */}
          <div className="aim-stats-grid">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="glass-card flex-between">
                  <div style={{ minWidth: 0 }}>
                    <span className="text-muted text-xs font-mono uppercase tracking-wider">
                      {card.label}
                    </span>
                    <h3 style={{ fontSize: '1.65rem', fontWeight: '800', marginTop: '0.2rem' }}>
                      {card.value}
                    </h3>
                    <span className="text-xs text-muted">{card.desc}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem' }}>
                    <div
                      className="aim-stat-icon"
                      style={{ color: card.color, background: card.bg }}
                    >
                      <Icon size={20} />
                    </div>
                    <span className="text-xs font-semibold" style={{ color: card.color }}>
                      {card.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Facility-wise Monitoring */}
          <FacilityOverviewSection
            facilities={facilities}
            selectedFacilityId={selectedFacilityId}
            onSelectFacility={(id) => {
              setSelectedFacilityId(id);
              setSelectedCameraId('');
            }}
            isDemo={isDemo}
          />

          {/* Camera Monitoring */}
          <CameraMonitoringSection
            cameras={scopedCameras}
            selectedCameraId={selectedCameraId}
            onSelectCamera={setSelectedCameraId}
            isDemo={isDemo}
          />

          {/* Parking Occupancy Visualization */}
          <OccupancyVisualization
            facilities={facilities}
            selectedFacilityId={selectedFacilityId}
          />

          {/* ANPR Vehicle Recognition + AI Alerts */}
          <div className="aim-split-two">
            <AnprRecognitionSection events={scopedAnpr} isDemo={isDemo} />
            <AiAlertsPanel alerts={scopedAlerts} isDemo={isDemo} />
          </div>

          {/* Recent Vehicle Detection Activity */}
          <DetectionActivityTable
            activity={scopedActivity}
            facilities={facilities}
            selectedFacilityId={selectedFacilityId}
            isDemo={isDemo}
          />
        </>
      ) : null}
    </div>
  );
}
