import React from 'react';
import { Shield, Eye, BatteryCharging, Zap, Accessibility } from 'lucide-react';

const DEFAULT_VEHICLE_TYPES = ['CAR', 'BIKE', 'EV', 'TRUCK'];
const VEHICLE_LABELS = { CAR: 'Car', BIKE: 'Bike', EV: 'EV', TRUCK: 'Truck' };
const VEHICLE_ICONS = { CAR: '🚘', BIKE: '🏍️', EV: '⚡', TRUCK: '🚚' };

const AMENITY_OPTIONS = [
  { code: 'COVERED_PARKING', label: 'Covered Parking', Icon: Shield },
  { code: 'CCTV', label: 'CCTV Surveillance', Icon: Eye },
  { code: 'EV_CHARGING', label: 'EV Charging Ports', Icon: BatteryCharging },
  { code: 'VALET', label: 'Valet Service', Icon: Zap },
  { code: 'DISABLED_FRIENDLY', label: 'Disabled Friendly', Icon: Accessibility }
];

export default function FilterBar({
  filters,
  setFilters,
  availableCategories,
  registeredVehicles = [],
  hasRegisteredVehicles = false,
  selectedVehicleId = '',
  onSelectVehicle,
  hasLocation = false
}) {
  const categories =
    Array.isArray(availableCategories) && availableCategories.length > 0
      ? availableCategories
      : DEFAULT_VEHICLE_TYPES;

  const setVehicleCategory = (type) => {
    setFilters({ ...filters, vehicleType: type });
    if (onSelectVehicle && selectedVehicleId) {
      const selected = registeredVehicles.find((v) => String(v.id) === String(selectedVehicleId));
      if (type !== 'All' && selected && selected.vehicleType.toUpperCase() !== type.toUpperCase()) {
        onSelectVehicle('');
      }
    }
  };

  const handleChange = (e) =>
    setFilters({ ...filters, [e.target.name]: e.target.value });

  const handleCheckbox = (e) =>
    setFilters({ ...filters, [e.target.name]: e.target.checked });

  const toggleAmenity = (code) => {
    const current = Array.isArray(filters.amenities) ? filters.amenities : [];
    const next = current.includes(code)
      ? current.filter((c) => c !== code)
      : [...current, code];
    setFilters({ ...filters, amenities: next });
  };

  return (
    <div className="glass-card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        
        {/* Dynamic Vehicle Type Selection */}
        <div style={{ flex: 1, minWidth: '250px' }}>
          <span className="text-muted text-xs font-semibold uppercase tracking-wider" style={{ display: 'block', marginBottom: '0.45rem' }}>
            {hasRegisteredVehicles ? 'Your Vehicle Categories' : 'Vehicle Category'}
          </span>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${filters.vehicleType === 'All' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setVehicleCategory('All')}
              style={{ borderRadius: '8px', padding: '0.42rem 0.85rem' }}
            >
              🌐 All
            </button>
            {categories.map((vt) => {
              const catKey = vt.toUpperCase();
              const label = VEHICLE_LABELS[catKey] || vt;
              const isSelected = filters.vehicleType.toUpperCase() === catKey;
              return (
                <button
                  type="button"
                  key={catKey}
                  className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setVehicleCategory(catKey)}
                  style={{ borderRadius: '8px', padding: '0.42rem 0.85rem' }}
                >
                  {VEHICLE_ICONS[catKey] || '🚘'} {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Individual Registered Vehicle Selector (shown only when user has registered vehicles) */}
        {hasRegisteredVehicles && registeredVehicles.length > 0 && onSelectVehicle && (
          <div style={{ minWidth: '210px' }}>
            <span className="text-muted text-xs font-semibold uppercase tracking-wider" style={{ display: 'block', marginBottom: '0.45rem' }}>
              Select Registered Vehicle
            </span>
            <select
              value={selectedVehicleId}
              onChange={(e) => onSelectVehicle(e.target.value)}
              style={{ padding: '0.46rem 0.75rem', borderRadius: '8px', fontSize: '0.82rem' }}
            >
              <option value="">Any Registered Vehicle</option>
              {registeredVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brand} {v.model} ({v.vehicleType}) — {v.registrationNumber}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Search Radius */}
        {hasLocation && (
          <div style={{ width: '115px' }}>
            <span className="text-muted text-xs font-semibold uppercase tracking-wider" style={{ display: 'block', marginBottom: '0.45rem' }}>Radius</span>
            <select
              name="radius"
              value={filters.radius || '10'}
              onChange={handleChange}
              style={{ padding: '0.46rem 0.65rem', borderRadius: '8px', fontSize: '0.82rem' }}
            >
              <option value="2">2 km</option>
              <option value="5">5 km</option>
              <option value="10">10 km</option>
              <option value="25">25 km</option>
              <option value="50">50 km</option>
            </select>
          </div>
        )}

        {/* Max price per hour */}
        <div style={{ width: '140px' }}>
          <span className="text-muted text-xs font-semibold uppercase tracking-wider" style={{ display: 'block', marginBottom: '0.45rem' }}>Max Price (₹/hr)</span>
          <input
            type="number"
            name="maxPrice"
            value={filters.maxPrice}
            onChange={handleChange}
            placeholder="e.g. 80"
            min="0"
            style={{ padding: '0.46rem 0.75rem', borderRadius: '8px', fontSize: '0.82rem' }}
          />
        </div>

        {/* Sort By */}
        <div style={{ width: '165px' }}>
          <span className="text-muted text-xs font-semibold uppercase tracking-wider" style={{ display: 'block', marginBottom: '0.45rem' }}>Sort By</span>
          <select
            name="sortBy"
            value={filters.sortBy || (hasLocation ? 'distance' : 'price_asc')}
            onChange={handleChange}
            style={{ padding: '0.46rem 0.65rem', borderRadius: '8px', fontSize: '0.82rem' }}
          >
            {hasLocation && <option value="distance">Nearest First</option>}
            <option value="price_asc">Lowest Price First</option>
            <option value="price_desc">Highest Price First</option>
            <option value="availability">Highest Availability</option>
            <option value="rating">Top Rated</option>
          </select>
        </div>

        {/* Availability Switch Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingBottom: '0.45rem' }}>
          <input
            type="checkbox"
            id="availableOnly"
            name="availableOnly"
            checked={filters.availableOnly}
            onChange={handleCheckbox}
            style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
          />
          <label htmlFor="availableOnly" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text)', cursor: 'pointer' }}>
            Available Slots Only
          </label>
        </div>

      </div>

      {/* Advanced Amenities Filters Section */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
        <span className="text-muted text-xs font-semibold uppercase tracking-wider" style={{ display: 'block', marginBottom: '0.45rem' }}>Specific Amenities (AND logic)</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.1rem', alignItems: 'center' }}>
          {AMENITY_OPTIONS.map(({ code, label, Icon }) => {
            const checked = Array.isArray(filters.amenities) && filters.amenities.includes(code);
            return (
              <label key={code} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: '500', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleAmenity(code)}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                />
                <Icon size={12} /> {label}
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
