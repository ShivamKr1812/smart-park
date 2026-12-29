import React, { useState, useEffect } from 'react';
import { LocateFixed, MapPin, RefreshCw, Building2, Plus } from 'lucide-react';
import { api } from '../api';

const VEHICLE_TYPES = ['Car', 'Bike', 'EV', 'Truck'];
const VEHICLE_EMOJIS = { Car: '🚘', Bike: '🏍️', EV: '⚡', Truck: '🚚' };

export default function ParkingForm({ onSubmit, initialData, onCancel }) {
  const [form, setForm] = useState({
    title: '',
    location: '',
    price: '',
    phone: '',
    latitude: '',
    longitude: '',
    city: '',
    state: '',
    slots: [], // Array of { type: 'Car', total: 10, available: 10 }
    pricing: {
      Car: { hourly: 50, daily: 300 },
      Bike: { hourly: 20, daily: 100 },
      EV: { hourly: 60, daily: 400 },
      Truck: { hourly: 100, daily: 700 }
    }
  });

  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    if (initialData) {
      const defaultPrice = Number(initialData.price) || 50;
      setForm({
        ...initialData,
        latitude: initialData.latitude ?? '',
        longitude: initialData.longitude ?? '',
        city: initialData.city || '',
        state: initialData.state || '',
        pricing: initialData.pricing || {
          Car: { hourly: defaultPrice, daily: defaultPrice * 6 },
          Bike: { hourly: Math.round(defaultPrice * 0.4), daily: Math.round(defaultPrice * 2.4) },
          EV: { hourly: Math.round(defaultPrice * 1.2), daily: Math.round(defaultPrice * 7.2) },
          Truck: { hourly: Math.round(defaultPrice * 2.0), daily: Math.round(defaultPrice * 12.0) }
        }
      });
      setLocationError('');
    }
  }, [initialData]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser. Enter address manually.');
      return;
    }

    setLocating(true);
    setLocationError('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        let resolvedAddress = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        let resolvedCity = '';
        let resolvedState = '';

        try {
          const rev = await api.reverseGeocode(latitude, longitude, accuracy);
          const loc = rev.data?.location;
          if (loc) {
            resolvedAddress =
              loc.displayName || loc.locality || resolvedAddress;
            resolvedCity = loc.city || '';
            resolvedState = loc.state || '';
          }
        } catch (_) {
          // Keep coordinate fallback if reverse-geocode is unavailable
        }

        setForm((prev) => ({
          ...prev,
          location: resolvedAddress,
          latitude,
          longitude,
          city: resolvedCity || prev.city,
          state: resolvedState || prev.state
        }));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) {
          setLocationError('Location permission denied. Allow GPS access or enter address manually.');
        } else if (err.code === 3) {
          setLocationError('Location request timed out. Retry or enter address manually.');
        } else {
          setLocationError('Unable to fetch current location. Please enter address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => {
      const updated = { ...prev, [name]: value };
      // Keep primary price input in sync with Car hourly rate
      if (name === 'price') {
        const primary = Number(value) || 50;
        updated.pricing = {
          ...prev.pricing,
          Car: { hourly: primary, daily: primary * 6 }
        };
      }
      return updated;
    });
  };

  const handleSlotChange = (type, value) => {
    const total = parseInt(value) || 0;
    const existingSlots = [...form.slots];
    const index = existingSlots.findIndex(s => s.type === type);
    
    if (index >= 0) {
      if (total === 0) {
        existingSlots.splice(index, 1);
      } else {
        existingSlots[index].total = total;
        existingSlots[index].available = total; 
      }
    } else if (total > 0) {
      existingSlots.push({ type, total, available: total });
    }
    
    setForm({ ...form, slots: existingSlots });
  };

  const getSlotValue = (type) => {
    const slot = form.slots.find(s => s.type === type);
    return slot ? slot.total : '';
  };

  const handlePriceChange = (type, field, value) => {
    const valNum = Number(value) || 0;
    setForm(prev => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        [type]: {
          ...prev.pricing[type],
          [field]: valNum
        }
      }
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title || !form.location || !form.price || form.slots.length === 0) {
      alert("Please fill all required fields and register at least one vehicle slot.");
      return;
    }
    onSubmit(form);
    if (!initialData) {
      setForm({
        title: '',
        location: '',
        price: '',
        phone: '',
        latitude: '',
        longitude: '',
        city: '',
        state: '',
        slots: [],
        pricing: {
          Car: { hourly: 50, daily: 300 },
          Bike: { hourly: 20, daily: 100 },
          EV: { hourly: 60, daily: 400 },
          Truck: { hourly: 100, daily: 700 }
        }
      });
    }
  };

  return (
    <div className="glass-card" style={{ border: '1px solid var(--border)', borderTop: '3px solid var(--secondary)', background: 'var(--surface-solid)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--secondary-light)', color: 'var(--secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Building2 size={18} />
        </div>
        <div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
            {initialData ? 'Edit Garage Details' : 'List New Garage'}
          </h3>
          <span className="text-xs text-muted">
            {initialData ? 'Update slots, tariffs, or coordinates' : 'Register property, slots & tariffs'}
          </span>
        </div>
      </div>
      
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div className="owner-form-section-title">1. Property Info &amp; Location</div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-muted">Garage Title / Name</label>
          <input 
            name="title" 
            value={form.title} 
            onChange={handleChange} 
            placeholder="e.g. City Center Plaza Lot" 
            required
          />
        </div>
        
        <div className="flex flex-col gap-1">
          <div className="flex-between" style={{ gap: '0.5rem' }}>
            <label className="text-xs font-semibold text-muted">Physical Address / Locality</label>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ padding: '0.28rem 0.65rem', fontSize: '0.72rem', gap: '0.3rem' }}
              onClick={handleUseCurrentLocation}
              disabled={locating}
            >
              {locating ? (
                <>
                  <RefreshCw size={12} className="animate-spin" /> Detecting...
                </>
              ) : (
                <>
                  <LocateFixed size={12} color="var(--secondary)" /> Use Current Location
                </>
              )}
            </button>
          </div>
          <input 
            name="location" 
            value={form.location} 
            onChange={handleChange} 
            placeholder="Type address manually or click Use Current Location" 
            required
          />
          {form.latitude !== '' && form.longitude !== '' && (
            <div
              className="flex-between"
              style={{
                marginTop: '0.25rem',
                padding: '0.42rem 0.65rem',
                borderRadius: '8px',
                background: 'var(--success-bg)',
                color: 'var(--success)',
                fontSize: '0.72rem',
                fontWeight: '600'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <MapPin size={12} /> Current Location: {Number(form.latitude).toFixed(5)},{' '}
                {Number(form.longitude).toFixed(5)}
              </span>
              <button
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  fontSize: '0.7rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  textDecoration: 'underline'
                }}
                onClick={() =>
                  setForm((prev) => ({ ...prev, latitude: '', longitude: '', city: '', state: '' }))
                }
              >
                Clear GPS
              </button>
            </div>
          )}
          {locationError && (
            <span style={{ fontSize: '0.72rem', color: 'var(--danger)', marginTop: '0.15rem' }}>
              {locationError}
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-muted">Base Tariff (₹ / Hour)</label>
            <input 
              name="price" 
              type="number" 
              value={form.price} 
              onChange={handleChange} 
              placeholder="e.g. 50" 
              min="0"
              required
            />
          </div>
          
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-muted">Contact Phone Coordinates</label>
            <input 
              name="phone" 
              value={form.phone} 
              onChange={handleChange} 
              placeholder="e.g. 9876543210" 
              required
            />
          </div>
        </div>

        {/* Slot Capacity Grids */}
        <div className="owner-form-section-title">2. Terminal Slot Capacities</div>
        <div className="flex flex-col gap-1.5">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45rem' }}>
            {VEHICLE_TYPES.map(vt => (
              <div 
                key={vt} 
                className="owner-slot-tile"
              >
                <span style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                  {VEHICLE_EMOJIS[vt]}
                </span>
                <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '600', marginBottom: '0.3rem' }}>
                  {vt}
                </span>
                <input 
                  type="number" 
                  min="0"
                  style={{ width: '100%', padding: '0.3rem', textAlign: 'center', fontSize: '0.8rem' }}
                  placeholder="0"
                  value={getSlotValue(vt)}
                  onChange={(e) => handleSlotChange(vt, e.target.value)}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Dynamic Pricing matrix */}
        <div className="owner-form-section-title">3. Tariff Settings by Vehicle Type (₹)</div>
        <div className="flex flex-col gap-1.5">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {VEHICLE_TYPES.map(vt => {
              const rates = form.pricing[vt] || { hourly: 0, daily: 0 };
              return (
                <div 
                  key={vt} 
                  style={{ 
                    display: 'grid', 
                    gridTemplateColumns: '1.2fr 1fr 1fr', 
                    gap: '0.4rem', 
                    alignItems: 'center', 
                    background: 'var(--surface-2)', 
                    padding: '0.5rem', 
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)' 
                  }}
                >
                  <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text)' }}>
                    {VEHICLE_EMOJIS[vt]} {vt} Price
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Hr:</span>
                    <input 
                      type="number" 
                      min="0"
                      style={{ width: '100%', padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                      value={rates.hourly}
                      onChange={(e) => handlePriceChange(vt, 'hourly', e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Day:</span>
                    <input 
                      type="number" 
                      min="0"
                      style={{ width: '100%', padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                      value={rates.daily}
                      onChange={(e) => handlePriceChange(vt, 'daily', e.target.value)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
          {initialData && (
            <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn btn-primary" style={{ flex: 2 }}>
            <Plus size={16} /> {initialData ? 'Update Garage' : 'Deploy Listing'}
          </button>
        </div>
      </form>
    </div>
  );
}
