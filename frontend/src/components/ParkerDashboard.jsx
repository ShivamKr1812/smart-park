import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import FilterBar from './FilterBar';
import ParkingCard from './ParkingCard';
import ParkingMap from './ParkingMap';
import { api } from '../api';
import { Search, MapPin, Navigation, Map, List, AlertTriangle, X, Clock, ShieldCheck } from 'lucide-react';

export default function ParkerDashboard({ currentUser, preFilledSearch, clearPreFill }) {
  const navigate = useNavigate();

  const [parkings, setParkings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState('');
  const [searchQuery, setSearchQuery] = useState(preFilledSearch || '');
  const [viewMode, setViewMode] = useState('split'); // 'split' (map top + list below) | 'map' | 'list'

  // Browser GPS & Manual Location states (never invent coordinates!)
  const [isLocating, setIsLocating] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const [userLocation, setUserLocation] = useState(null); // { latitude, longitude, accuracy, label }
  const [locationQuality, setLocationQuality] = useState(null); // { poorAccuracy, warning }

  // Manual place search via backend configurable geocoder
  const [manualQuery, setManualQuery] = useState('');
  const [manualResults, setManualResults] = useState([]);
  const [manualSearching, setManualSearching] = useState(false);

  // Dynamic registered vehicle categories from PostgreSQL (/api/vehicles/categories)
  const [availableCategories, setAvailableCategories] = useState(['CAR', 'BIKE', 'EV', 'TRUCK']);
  const [registeredVehicles, setRegisteredVehicles] = useState([]);
  const [hasRegisteredVehicles, setHasRegisteredVehicles] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  // Unified search filters & pagination
  const [filters, setFilters] = useState({
    vehicleType: 'All',
    maxPrice: '',
    availableOnly: false,
    amenities: [],
    radius: '10',
    sortBy: 'price_asc'
  });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  // Selected site, in-app route directions, and details modal
  const [selectedParkingId, setSelectedParkingId] = useState(null);
  const [activeRoute, setActiveRoute] = useState(null);
  const [routeError, setRouteError] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [detailSite, setDetailSite] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [favorites, setFavorites] = useState(() => {
    const saved = localStorage.getItem('smartpark-favorites');
    return saved ? JSON.parse(saved) : [];
  });

  const cardRefs = useRef({});
  const mapSectionRef = useRef(null);

  useEffect(() => {
    if (preFilledSearch) {
      setSearchQuery(preFilledSearch);
      clearPreFill();
    }
  }, [preFilledSearch, clearPreFill]);

  // Fetch user's registered fleet categories
  useEffect(() => {
    if (currentUser?._id && !String(currentUser._id).startsWith('google-oauth-id-')) {
      fetchVehicleCategories();
    }
  }, [currentUser?._id]);

  // Fetch filtered parking sites whenever search query, location, filters, or page changes
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchNearbyParkings();
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, userLocation, filters, selectedVehicleId, page]);

  const fetchVehicleCategories = async () => {
    try {
      const res = await api.getVehicleCategories();
      const data = res.data;
      setHasRegisteredVehicles(Boolean(data.hasRegisteredVehicles));
      setAvailableCategories(
        Array.isArray(data.categories) && data.categories.length > 0
          ? data.categories
          : ['CAR', 'BIKE', 'EV', 'TRUCK']
      );
      setRegisteredVehicles(Array.isArray(data.vehicles) ? data.vehicles : []);
    } catch (err) {
      console.error('Failed to load vehicle categories:', err.message);
    }
  };

  const fetchNearbyParkings = async () => {
    setLoading(true);
    setSearchError('');
    try {
      const params = {
        page,
        limit: 10
      };
      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (userLocation) {
        params.latitude = userLocation.latitude;
        params.longitude = userLocation.longitude;
        if (userLocation.accuracy) params.accuracy = userLocation.accuracy;
        params.radius = filters.radius || '10';
      }
      if (filters.vehicleType && filters.vehicleType !== 'All') {
        params.vehicleType = filters.vehicleType.toUpperCase();
      }
      if (selectedVehicleId) {
        params.vehicleId = selectedVehicleId;
      }
      if (filters.maxPrice !== '') {
        params.maxPrice = filters.maxPrice;
      }
      if (filters.availableOnly) {
        params.availableOnly = 'true';
      }
      if (Array.isArray(filters.amenities) && filters.amenities.length > 0) {
        params.amenities = filters.amenities.join(',');
      }
      if (filters.sortBy) {
        if (filters.sortBy === 'distance' && !userLocation) {
          params.sortBy = 'price_asc';
        } else {
          params.sortBy = filters.sortBy;
        }
      }

      const res = await api.searchNearbyParkings(params);
      const payload = res.data;
      setParkings(payload.data || []);
      setPagination(payload.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
      if (payload.searchLocation?.poorAccuracy) {
        setLocationQuality({
          poorAccuracy: true,
          warning: payload.searchLocation.warning
        });
      } else {
        setLocationQuality(null);
      }

      if (payload.vehicleContext) {
        setHasRegisteredVehicles(Boolean(payload.vehicleContext.hasRegisteredVehicles));
        if (Array.isArray(payload.vehicleContext.categories)) {
          setAvailableCategories(payload.vehicleContext.categories);
        }
      }
    } catch (err) {
      setSearchError(err.message || 'Failed to load parking sites.');
      setParkings([]);
    }
    setLoading(false);
  };

  // Phase 2: Find Near Me using Browser Geolocation API
  const handleFindNearMe = () => {
    if (!navigator.geolocation) {
      setGpsDenied(true);
      setGpsMessage('Geolocation is not supported by your browser. Please search your location manually below.');
      return;
    }

    setIsLocating(true);
    setGpsDenied(false);
    setGpsMessage('');
    setActiveRoute(null);
    setRouteError('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        let label = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
        try {
          const rev = await api.reverseGeocode(latitude, longitude, accuracy);
          if (rev.data?.location?.locality || rev.data?.location?.displayName) {
            label = rev.data.location.locality || rev.data.location.displayName;
          }
        } catch (_) {}

        setUserLocation({ latitude, longitude, accuracy, label });
        setFilters((prev) => ({ ...prev, sortBy: 'distance' }));
        setPage(1);
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        setGpsDenied(true);
        if (err.code === 1) {
          setGpsMessage('Location permission was denied. Allow GPS access or search and select a location manually.');
        } else if (err.code === 3) {
          setGpsMessage('Location detection timed out. Retry GPS or pick a location manually.');
        } else {
          setGpsMessage('Unable to detect your GPS location. Please choose a location manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Manual place search using configurable backend geocoder
  const handleManualPlaceSearch = async (e) => {
    e.preventDefault();
    if (!manualQuery.trim() || manualQuery.trim().length < 2) return;
    setManualSearching(true);
    setSearchError('');
    try {
      const res = await api.geocodeLocation(manualQuery.trim());
      setManualResults(res.data.data || []);
    } catch (err) {
      setSearchError(err.message || 'Location search failed.');
    }
    setManualSearching(false);
  };

  const handleChooseManualPlace = (place) => {
    setUserLocation({
      latitude: place.latitude,
      longitude: place.longitude,
      accuracy: null,
      label: place.displayName
    });
    setGpsDenied(false);
    setGpsMessage('');
    setManualResults([]);
    setActiveRoute(null);
    setFilters((prev) => ({ ...prev, sortBy: 'distance' }));
    setPage(1);
  };

  const handleSelectVehicle = (vehicleId) => {
    setSelectedVehicleId(vehicleId);
    setPage(1);
    if (!vehicleId) return;
    const found = registeredVehicles.find((v) => String(v.id) === String(vehicleId));
    if (found) {
      setFilters((prev) => ({ ...prev, vehicleType: found.vehicleType }));
    }
  };

  const handleFiltersChange = (nextFilters) => {
    setPage(1);
    setFilters(nextFilters);
  };

  // Marker click -> highlight & scroll to corresponding parking card
  const handleSelectParkingFromMap = (siteId) => {
    setSelectedParkingId(siteId);
    const el = cardRefs.current[String(siteId)];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Card "Show on Map" -> highlight & scroll up to map
  const handleShowOnMap = (parking) => {
    const siteId = parking.id || parking._id;
    setSelectedParkingId(siteId);
    if (viewMode === 'list') setViewMode('split');
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // In-app Directions (never redirects to Google Maps!)
  const handleShowDirections = async (parking) => {
    if (!userLocation) {
      setRouteError('Detect your location ("Find Near Me") or select a manual location first to view route directions.');
      return;
    }
    const siteId = parking.id || parking._id;
    setRouteLoading(true);
    setRouteError('');
    setSelectedParkingId(siteId);
    if (viewMode === 'list') setViewMode('split');

    try {
      const res = await api.getParkingDirections(siteId, userLocation.latitude, userLocation.longitude);
      setActiveRoute(res.data);
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setRouteError(err.message || 'Unable to fetch route directions right now.');
    }
    setRouteLoading(false);
  };

  const handleViewDetails = async (parking) => {
    const siteId = parking.id || parking._id;
    setDetailLoading(true);
    try {
      const cat = filters.vehicleType !== 'All' ? filters.vehicleType : undefined;
      const res = await api.getParkingById(siteId, cat);
      setDetailSite(res.data.data || parking);
    } catch {
      setDetailSite(parking);
    }
    setDetailLoading(false);
  };

  // Navigate to /booking/:parkingSiteId via React Router
  const handleBookParking = (parking, vehicleCategory) => {
    const siteId = parking.id || parking._id;
    const activeCat =
      (vehicleCategory && vehicleCategory !== 'All' ? vehicleCategory : null) ||
      (filters.vehicleType !== 'All' ? filters.vehicleType : null) ||
      parking.vehicleCategory ||
      'CAR';
    navigate(`/booking/${siteId}`, {
      state: {
        vehicleCategory: String(activeCat).toUpperCase(),
        vehicleId: selectedVehicleId || null,
        selectedVehicle:
          registeredVehicles.find((v) => String(v.id) === String(selectedVehicleId)) || null
      }
    });
  };

  const toggleFavorite = (id) => {
    setFavorites(prev => {
      const updated = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id];
      localStorage.setItem('smartpark-favorites', JSON.stringify(updated));
      return updated;
    });
  };

  const handleRate = async (parkingId, rating) => {
    try {
      await api.rateParking(parkingId, rating);
      fetchNearbyParkings();
    } catch {
      alert('Failed to save rating');
    }
  };

  const activeCategoryLabel =
    filters.vehicleType && filters.vehicleType !== 'All'
      ? filters.vehicleType.toUpperCase()
      : null;

  return (
    <div style={{ width: '100%' }}>
      {/* Top Banner Greetings & Balance */}
      <div className="flex-between pb-4 mb-4" style={{ borderBottom: '1px solid var(--border)' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--text)' }}>
            Welcome, {currentUser?.name?.split(' ')[0] || 'Parker'}
          </h2>
          <p className="text-muted text-xs" style={{ marginTop: '0.15rem' }}>
            Find nearby verified parking bays, view live slot counts, and navigate inside ParkEase AI.
          </p>
        </div>

        <div className="glass-card flex-between" style={{ padding: '0.5rem 1rem', borderRadius: '10px', gap: '0.9rem' }}>
          <div style={{ textAlign: 'left' }}>
            <span className="text-muted" style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block' }}>Wallet Balance</span>
            <div style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--primary)' }}>₹{currentUser?.wallet ?? 450}</div>
          </div>
          <div style={{ width: '1px', height: '24px', background: 'var(--border)' }} />
          <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--secondary)', cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => navigate('/profile')}>
            + Top Up
          </span>
        </div>
      </div>

      {/* Hero Interactive Search & Find Near Me Toolbar */}
      <div className="glass-card mb-4" style={{ padding: '0.85rem 1rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '0.6rem', border: '1px solid var(--border)', padding: '0.6rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--surface-solid)', minWidth: '220px' }}>
          <Search size={18} className="text-muted" />
          <input
            type="text"
            className="search-input"
            placeholder="Search parking site name, area, or city..."
            value={searchQuery}
            onChange={e => { setPage(1); setSearchQuery(e.target.value); }}
            style={{ border: 'none', background: 'transparent', padding: 0 }}
          />
          {searchQuery && (
            <button type="button" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }} onClick={() => { setPage(1); setSearchQuery(''); }}>✕</button>
          )}
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleFindNearMe}
          disabled={isLocating}
          style={{ padding: '0.75rem 1.2rem', borderRadius: 'var(--radius-md)', gap: '0.45rem' }}
        >
          <Navigation size={15} /> {isLocating ? 'Detecting GPS...' : 'Find Near Me'}
        </button>

        {/* Map + List / Map Only / List Only toggle */}
        <div style={{ display: 'flex', gap: '0.35rem', padding: '0.25rem', borderRadius: '999px', border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'split' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setViewMode('split')}
            style={{ padding: '0.4rem 0.85rem', borderRadius: '999px' }}
          >
            Map + List
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'map' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setViewMode('map')}
            style={{ padding: '0.4rem 0.85rem', borderRadius: '999px' }}
          >
            <Map size={12} /> Map
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setViewMode('list')}
            style={{ padding: '0.4rem 0.85rem', borderRadius: '999px' }}
          >
            <List size={12} /> List
          </button>
        </div>
      </div>

      {/* Active User Location Banner / Poor Accuracy Warning */}
      {userLocation && (
        <div className="glass-card mb-4 flex-between" style={{ padding: '0.65rem 1rem', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem' }}>
            <MapPin size={15} color="#2563eb" />
            <span>
              Searching near: <strong>{userLocation.label}</strong>
              {userLocation.accuracy ? ` (±${Math.round(userLocation.accuracy)} m)` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {locationQuality?.poorAccuracy && (
              <span style={{ color: '#d97706', fontSize: '0.75rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <AlertTriangle size={13} /> Low GPS accuracy — retry or enter place manually
              </span>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setUserLocation(null);
                setActiveRoute(null);
                setFilters((prev) => ({ ...prev, sortBy: 'price_asc' }));
              }}
            >
              Clear Location
            </button>
          </div>
        </div>
      )}

      {/* GPS Denied / Manual Place Search Fallback */}
      {(gpsDenied || !userLocation) && (
        <div className="glass-card mb-4" style={{ padding: '0.9rem 1rem' }}>
          {gpsMessage && (
            <div style={{ color: '#b45309', fontSize: '0.8rem', fontWeight: '600', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <AlertTriangle size={15} /> {gpsMessage}
            </div>
          )}
          <form onSubmit={handleManualPlaceSearch} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Or enter area/city manually (e.g. Sector 18 Noida, Connaught Place)..."
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              style={{ flex: 1, minWidth: '220px', padding: '0.5rem 0.85rem' }}
            />
            <button type="submit" className="btn btn-outline btn-sm" disabled={manualSearching}>
              {manualSearching ? 'Searching...' : 'Search Area'}
            </button>
          </form>
          {manualResults.length > 0 && (
            <div style={{ marginTop: '0.65rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {manualResults.map((place, idx) => (
                <button
                  key={`${place.latitude}-${place.longitude}-${idx}`}
                  type="button"
                  onClick={() => handleChooseManualPlace(place)}
                  style={{
                    textAlign: 'left',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                    color: 'var(--text)'
                  }}
                >
                  📍 {place.displayName}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Horizontal Filter Bar */}
      <div className="mb-4">
        <FilterBar
          filters={filters}
          setFilters={handleFiltersChange}
          availableCategories={availableCategories}
          registeredVehicles={registeredVehicles}
          hasRegisteredVehicles={hasRegisteredVehicles}
          selectedVehicleId={selectedVehicleId}
          onSelectVehicle={handleSelectVehicle}
          hasLocation={Boolean(userLocation)}
        />
      </div>

      {/* Errors / Route Status */}
      {(searchError || routeError) && (
        <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', fontSize: '0.82rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{searchError || routeError}</span>
          <button type="button" onClick={() => { setSearchError(''); setRouteError(''); }} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {routeLoading && (
        <div className="badge badge-warning mb-4" style={{ padding: '0.5rem 0.9rem' }}>
          Calculating in-app driving route...
        </div>
      )}

      {/* Interactive Map at TOP (Phase 3 & 4) */}
      {(viewMode === 'split' || viewMode === 'map') && (
        <div ref={mapSectionRef} className="mb-6">
          <ParkingMap
            userLocation={userLocation}
            parkings={parkings}
            selectedParkingId={selectedParkingId}
            activeRoute={activeRoute}
            activeCategory={activeCategoryLabel}
            onSelectParking={handleSelectParkingFromMap}
            onShowDirections={handleShowDirections}
            onClearRoute={() => { setActiveRoute(null); setRouteError(''); }}
            onBookParking={handleBookParking}
            onViewDetails={handleViewDetails}
            onRequestNearMe={handleFindNearMe}
          />
        </div>
      )}

      {/* Scrollable Parking List Immediately BELOW the Map (Phase 4) */}
      {(viewMode === 'split' || viewMode === 'list') && (
        <div>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="skeleton" style={{ height: '140px', width: '100%' }} />
              <div className="skeleton" style={{ height: '140px', width: '100%' }} />
            </div>
          ) : parkings.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.65rem' }}>🔍</div>
              <h3 style={{ fontSize: '1.05rem' }}>No parking sites found</h3>
              <p className="text-muted text-xs" style={{ marginTop: '0.25rem' }}>
                {userLocation
                  ? `No verified parking facilities within ${filters.radius} km matching your filters. Try expanding the radius or clearing filters.`
                  : 'Try adjusting your filters or clicking "Find Near Me" to search nearby.'}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm mt-4"
                style={{ borderRadius: '8px' }}
                onClick={() => {
                  setSearchQuery('');
                  setSelectedVehicleId('');
                  setPage(1);
                  setFilters({
                    vehicleType: 'All',
                    maxPrice: '',
                    availableOnly: false,
                    amenities: [],
                    radius: '25',
                    sortBy: userLocation ? 'distance' : 'price_asc'
                  });
                }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="flex-between mb-4">
                <span className="text-xs font-mono text-muted uppercase tracking-wider">
                  Showing {parkings.length} of {pagination.total} parking sites
                </span>
              </div>

              <div className="cards-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                {parkings.map((p) => {
                  const siteId = p.id || p._id;
                  return (
                    <div
                      key={siteId}
                      ref={(el) => { cardRefs.current[String(siteId)] = el; }}
                    >
                      <ParkingCard
                        parking={p}
                        isOwner={false}
                        activeCategory={filters.vehicleType}
                        isSelected={String(selectedParkingId) === String(siteId)}
                        onBook={handleBookParking}
                        onRate={handleRate}
                        isFav={favorites.includes(siteId)}
                        onFavToggle={() => toggleFavorite(siteId)}
                        onShowOnMap={handleShowOnMap}
                        onShowDirections={handleShowDirections}
                        onViewDetails={handleViewDetails}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {pagination.totalPages > 1 && (
                <div className="flex-between mt-6" style={{ justifyContent: 'center', gap: '0.75rem' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <span className="text-xs font-semibold text-muted">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* In-App Site Details Modal */}
      {(detailSite || detailLoading) && (
        <div className="modal-overlay" onClick={() => setDetailSite(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            {detailLoading && !detailSite ? (
              <p className="text-muted text-sm">Loading site details...</p>
            ) : detailSite && (
              <div>
                <div className="flex-between pb-3 mb-4" style={{ borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: '800' }}>{detailSite.name || detailSite.title}</h3>
                    <p className="text-muted text-xs">{detailSite.address || detailSite.location}</p>
                  </div>
                  <button type="button" onClick={() => setDetailSite(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}>
                    <X size={18} />
                  </button>
                </div>

                {detailSite.description && (
                  <p className="text-sm text-muted mb-4">{detailSite.description}</p>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.82rem', marginBottom: '1rem' }}>
                  {detailSite.parkOwner && (
                    <div className="flex-between">
                      <span className="text-muted">Operator</span>
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <ShieldCheck size={14} color="#10b981" /> {detailSite.parkOwner.businessName}
                      </strong>
                    </div>
                  )}
                  {(detailSite.openingTime || detailSite.operatingHours) && (
                    <div className="flex-between">
                      <span className="text-muted">Operating Hours</span>
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Clock size={13} /> {detailSite.operatingHours || `${detailSite.openingTime} - ${detailSite.closingTime}`}
                      </strong>
                    </div>
                  )}
                  <div className="flex-between">
                    <span className="text-muted">Available Compatible Slots</span>
                    <strong>{detailSite.availableSlots} / {detailSite.totalSlots}</strong>
                  </div>
                </div>

                {detailSite.pricing && (
                  <div style={{ marginBottom: '1rem' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: '700', marginBottom: '0.5rem' }}>Category-Specific Hourly Pricing</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                      {Object.entries(detailSite.pricing).map(([cat, rate]) => (
                        <div key={cat} style={{ padding: '0.5rem 0.75rem', background: 'var(--surface-2)', borderRadius: '8px', fontSize: '0.78rem' }} className="flex-between">
                          <span>{cat}</span>
                          <strong>₹{rate?.hourly ?? 0}/hr</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const target = detailSite;
                      setDetailSite(null);
                      handleShowDirections(target);
                    }}
                  >
                    Show Directions
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={(detailSite.availableSlots ?? 0) <= 0}
                    onClick={() => {
                      const target = detailSite;
                      setDetailSite(null);
                      handleBookParking(target);
                    }}
                  >
                    Book Parking
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
