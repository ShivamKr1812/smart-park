import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Navigation, X, Plus, Minus } from 'lucide-react';

const DEFAULT_CENTER = [28.5700, 77.3200];

export default function ParkingMap({
  userLocation,
  parkings = [],
  selectedParkingId = null,
  activeRoute = null,
  activeCategory = null,
  onSelectParking,
  onShowDirections,
  onClearRoute,
  onBookParking,
  onViewDetails,
  onRequestNearMe
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const userLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerByIdRef = useRef({});

  // Keep latest callbacks in refs so Leaflet popup handlers never go stale
  const callbacksRef = useRef({});
  callbacksRef.current = {
    onSelectParking,
    onShowDirections,
    onBookParking,
    onViewDetails
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = userLocation
      ? [userLocation.latitude, userLocation.longitude]
      : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 13,
      zoomControl: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    userLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Render user location marker + accuracy circle
  useEffect(() => {
    const map = mapRef.current;
    const layer = userLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!userLocation) return;

    const latLng = [userLocation.latitude, userLocation.longitude];
    const userIcon = L.divIcon({
      className: 'pe-user-marker',
      html: `<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.28);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });

    L.marker(latLng, { icon: userIcon, zIndexOffset: 1000 })
      .bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;">
          <strong>Your Location</strong><br/>
          ${userLocation.label ? `<span>${userLocation.label}</span><br/>` : ''}
          ${userLocation.accuracy ? `<span style="color:#64748b;">Accuracy: ±${Math.round(userLocation.accuracy)} m</span>` : ''}
        </div>`
      )
      .addTo(layer);

    if (userLocation.accuracy && userLocation.accuracy <= 2000) {
      L.circle(latLng, {
        radius: userLocation.accuracy,
        color: '#2563eb',
        fillColor: '#3b82f6',
        fillOpacity: 0.1,
        weight: 1
      }).addTo(layer);
    }
  }, [userLocation]);

  // Render parking site markers and fit map bounds when search results change
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerByIdRef.current = {};

    const coordsList = [];
    if (userLocation) {
      coordsList.push([userLocation.latitude, userLocation.longitude]);
    }

    parkings.forEach((p) => {
      if (p.latitude === null || p.longitude === null || p.latitude === undefined || p.longitude === undefined) {
        return;
      }

      const siteId = p.id || p._id;
      const isSelected = String(selectedParkingId) === String(siteId);
      const isRouteDest = activeRoute && String(activeRoute.destination?.id) === String(siteId);
      const available = Number(p.availableSlots ?? 0);
      const total = Number(p.totalSlots ?? 0);
      const price = p.pricePerHour ?? p.price ?? 0;

      const bgColor = isSelected || isRouteDest
        ? '#f97316'
        : available <= 0
        ? '#ef4444'
        : available <= 3
        ? '#f59e0b'
        : '#10b981';

      const icon = L.divIcon({
        className: 'pe-parking-pin',
        html: `<div style="
          background:${bgColor};
          color:#fff;
          font-weight:800;
          font-size:11px;
          padding:4px 8px;
          border-radius:999px;
          border:2px solid #fff;
          box-shadow:0 3px 10px rgba(0,0,0,0.28);
          white-space:nowrap;
          transform:${isSelected ? 'scale(1.18)' : 'scale(1)'};
        ">P ₹${price}</div>`,
        iconSize: [58, 26],
        iconAnchor: [29, 13]
      });

      const marker = L.marker([p.latitude, p.longitude], {
        icon,
        zIndexOffset: isSelected ? 900 : 100
      });

      const popupEl = document.createElement('div');
      popupEl.style.cssText = 'font-family:sans-serif;min-width:200px;font-size:12px;line-height:1.45;';
      popupEl.innerHTML = `
        <div style="font-weight:800;font-size:13px;color:#0f172a;margin-bottom:2px;">${p.name || p.title}</div>
        <div style="color:#64748b;font-size:11px;margin-bottom:6px;">${p.address || p.location || ''}</div>
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span>Category: <strong>${activeCategory || p.vehicleCategory || 'ALL'}</strong></span>
          <strong>₹${price}/hr</strong>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
          <span>Slots: <strong style="color:${available > 0 ? '#10b981' : '#ef4444'}">${available > 0 ? `${available} / ${total}` : 'Parking Full'}</strong></span>
          ${p.distanceKm !== null && p.distanceKm !== undefined ? `<span><strong>${p.distanceKm} km</strong></span>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button data-action="directions" style="flex:1;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;font-weight:600;font-size:11px;">Directions</button>
          <button data-action="details" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;font-weight:600;font-size:11px;">Details</button>
          <button data-action="book" ${available <= 0 ? 'disabled' : ''} style="flex:1;padding:5px 8px;border:none;border-radius:6px;background:${available > 0 ? '#2563eb' : '#94a3b8'};color:#fff;cursor:${available > 0 ? 'pointer' : 'not-allowed'};font-weight:700;font-size:11px;">Book</button>
        </div>
      `;

      popupEl.querySelector('[data-action="directions"]')?.addEventListener('click', () => {
        callbacksRef.current.onShowDirections?.(p);
      });
      popupEl.querySelector('[data-action="details"]')?.addEventListener('click', () => {
        callbacksRef.current.onViewDetails?.(p);
      });
      popupEl.querySelector('[data-action="book"]')?.addEventListener('click', () => {
        callbacksRef.current.onBookParking?.(p);
      });

      marker.bindPopup(popupEl);
      marker.on('click', () => {
        callbacksRef.current.onSelectParking?.(siteId);
      });

      marker.addTo(layer);
      markerByIdRef.current[String(siteId)] = marker;
      coordsList.push([p.latitude, p.longitude]);
    });

    if (!activeRoute && coordsList.length > 0) {
      if (coordsList.length === 1) {
        map.setView(coordsList[0], 14);
      } else {
        map.fitBounds(L.latLngBounds(coordsList), { padding: [36, 36], maxZoom: 15 });
      }
    }
  }, [parkings, userLocation, selectedParkingId, activeRoute, activeCategory]);

  // Pan to selected parking and open its popup when card triggers Show on Map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedParkingId) return;
    const marker = markerByIdRef.current[String(selectedParkingId)];
    if (marker) {
      map.panTo(marker.getLatLng(), { animate: true });
      marker.openPopup();
    }
  }, [selectedParkingId]);

  // Render in-app route polyline when Directions are active
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!activeRoute || !Array.isArray(activeRoute.geometry) || activeRoute.geometry.length === 0) {
      return;
    }

    const polyline = L.polyline(activeRoute.geometry, {
      color: '#2563eb',
      weight: 5,
      opacity: 0.85
    }).addTo(layer);

    map.fitBounds(polyline.getBounds(), { padding: [45, 45] });
  }, [activeRoute]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (userLocation && map) {
      map.setView([userLocation.latitude, userLocation.longitude], 14, { animate: true });
    } else {
      onRequestNearMe?.();
    }
  };

  return (
    <div className="glass-card" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
      {/* Top Map Info Overlay */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          zIndex: 500,
          background: 'rgba(255,255,255,0.94)',
          color: '#0f172a',
          padding: '6px 12px',
          borderRadius: '999px',
          boxShadow: '0 2px 10px rgba(0,0,0,0.12)',
          fontSize: '0.75rem',
          fontWeight: '700',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}
      >
        <span>In-App Map • {parkings.length} Nearby Sites</span>
      </div>

      {/* Custom Map Zoom & Current Location Controls */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          zIndex: 500,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px'
        }}
      >
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          title="Zoom In"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#0f172a',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0,0,0,0.12)'
          }}
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          title="Zoom Out"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#0f172a',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0,0,0,0.12)'
          }}
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          title="Current Location"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            background: '#2563eb',
            color: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0,0,0,0.18)'
          }}
        >
          <LocateFixed size={16} />
        </button>
      </div>

      {/* Active In-App Directions Summary Bar */}
      {activeRoute && (
        <div
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            right: '12px',
            zIndex: 500,
            background: 'rgba(15, 23, 42, 0.94)',
            color: '#fff',
            padding: '0.75rem 1rem',
            borderRadius: '10px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem' }}>
            <Navigation size={16} color="#60a5fa" />
            <div>
              <strong>Route to {activeRoute.destination?.name}</strong>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
                {activeRoute.distanceKm} km • Est. {activeRoute.durationMinutes} min ({activeRoute.provider?.toUpperCase()})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearRoute}
            style={{
              background: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.4rem 0.75rem',
              fontSize: '0.75rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem'
            }}
          >
            <X size={13} /> Clear Route
          </button>
        </div>
      )}

      {/* Map Canvas */}
      <div
        ref={containerRef}
        style={{ width: '100%', height: '420px', minHeight: '360px', zIndex: 1 }}
      />
    </div>
  );
}
