import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { api } from '../api';
import BookingFlow from './BookingFlow';

const toSlotLabel = (cat) => {
  const map = { CAR: 'Car', BIKE: 'Bike', EV: 'EV', TRUCK: 'Truck' };
  return map[String(cat || '').toUpperCase()] || 'Car';
};

export default function BookingPage({ currentUser }) {
  const { parkingSiteId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const navState = location.state || {};
  const initialCategory = navState.vehicleCategory || 'CAR';

  const [site, setSite] = useState(null);
  const [availability, setAvailability] = useState(null);
  const [registeredVehicles, setRegisteredVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadBookingContext = async () => {
    setLoading(true);
    setError('');
    try {
      const [siteRes, availRes, pricingRes, vehiclesRes] = await Promise.all([
        api.getParkingById(parkingSiteId, initialCategory),
        api.getParkingAvailability(parkingSiteId, { vehicleType: initialCategory }),
        api.getParkingPricing(parkingSiteId),
        api.getVehicles().catch(() => ({ data: { vehicles: [] } }))
      ]);

      const siteData = siteRes.data.data;
      const pricingMap = pricingRes.data.pricing || {};
      setSite({
        ...siteData,
        _id: String(siteData.id),
        pricing: {
          ...siteData.pricing,
          Car: pricingMap.CAR || siteData.pricing?.Car,
          Bike: pricingMap.BIKE || siteData.pricing?.Bike,
          EV: pricingMap.EV || siteData.pricing?.EV,
          Truck: pricingMap.TRUCK || siteData.pricing?.Truck
        }
      });
      setAvailability(availRes.data);
      setRegisteredVehicles(vehiclesRes.data?.vehicles || []);
    } catch (err) {
      setError(err.message || 'Failed to load parking site details for booking.');
    }
    setLoading(false);
  };

  useEffect(() => {
    loadBookingContext();
  }, [parkingSiteId]);

  const selectedVehicle =
    navState.selectedVehicle ||
    registeredVehicles.find((v) => String(v.id) === String(navState.vehicleId)) ||
    null;

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', width: '100%' }}>
      <button
        type="button"
        className="btn btn-outline btn-sm mb-4"
        onClick={() => navigate('/')}
        style={{ gap: '0.4rem' }}
      >
        <ArrowLeft size={14} /> Back to Find Parking
      </button>

      {loading ? (
        <div className="glass-card" style={{ padding: '2rem', textAlign: 'center' }}>
          Loading live parking availability and category pricing...
        </div>
      ) : error ? (
        <div className="glass-card" style={{ padding: '1.5rem', color: 'var(--danger)' }}>
          <AlertTriangle size={18} /> {error}
        </div>
      ) : site ? (
        <div className="glass-card" style={{ padding: '1.5rem' }}>
          {availability && (
            <div
              className="flex-between mb-4"
              style={{
                padding: '0.7rem 0.9rem',
                borderRadius: '8px',
                background: availability.isFull ? 'var(--danger-bg)' : 'var(--surface-2)',
                fontSize: '0.8rem'
              }}
            >
              <span>
                Live Compatible Availability ({availability.vehicleCategory || initialCategory}):{' '}
                <strong>{availability.availableSlots} / {availability.totalSlots}</strong>
              </span>
              {availability.isFull && <strong style={{ color: 'var(--danger)' }}>Parking Full</strong>}
            </div>
          )}

          <BookingFlow
            parking={site}
            currentUser={currentUser}
            onClose={() => navigate('/')}
            onBookingSuccess={loadBookingContext}
            initialVehicleType={toSlotLabel(initialCategory)}
            registeredVehicles={registeredVehicles}
            selectedVehicle={selectedVehicle}
          />
        </div>
      ) : null}
    </div>
  );
}
