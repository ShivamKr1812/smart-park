import React, { useState, useEffect } from 'react';
import { MapPin, Phone, Heart, Star, Navigation, Eye, Edit2, Trash2 } from 'lucide-react';
import { getStatusMeta } from './verificationUi';

const vehicleEmoji = {
  CAR: '🚘',
  BIKE: '🏍️',
  EV: '⚡',
  TRUCK: '🚚',
  Car: '🚘',
  Bike: '🏍️',
  Truck: '🚚'
};

const AMENITY_BADGES = {
  COVERED_PARKING: '🛡️ Covered Parking',
  CCTV: '📹 CCTV',
  EV_CHARGING: '⚡ EV Charging',
  VALET: '🤵 Valet',
  DISABLED_FRIENDLY: '♿ Accessible'
};

const StarRating = ({ rating, totalRatings, onRate }) => {
  const [hover, setHover] = useState(0);
  const display = rating || 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          style={{ background: 'transparent', border: 'none', padding: 0, cursor: onRate ? 'pointer' : 'default', outline: 'none' }}
          onMouseEnter={() => onRate && setHover(star)}
          onMouseLeave={() => onRate && setHover(0)}
          onClick={() => onRate && onRate(star)}
        >
          <Star 
            size={14} 
            fill={star <= (hover || display) ? '#fbbf24' : 'none'} 
            color={star <= (hover || display) ? '#fbbf24' : 'var(--text-light)'} 
          />
        </button>
      ))}
      <span style={{ fontSize: '0.8rem', fontWeight: '700', marginLeft: '0.2rem', color: 'var(--text)' }}>
        {display.toFixed(1)}
      </span>
      {totalRatings > 0 && (
        <span className="text-muted" style={{ fontSize: '0.75rem' }}>
          ({totalRatings})
        </span>
      )}
    </div>
  );
};

export default function ParkingCard({
  parking,
  isOwner,
  activeCategory,
  isSelected = false,
  onEdit,
  onDelete,
  onBook,
  onRate,
  isFav,
  onFavToggle,
  onShowOnMap,
  onShowDirections,
  onViewDetails
}) {
  const defaultSlot =
    activeCategory && activeCategory !== 'All'
      ? parking.slots?.find((s) => s.type?.toUpperCase() === activeCategory.toUpperCase())?.type || activeCategory
      : parking.slots?.[0]?.type || 'Car';

  const [selectedVehicle, setSelectedVehicle] = useState(defaultSlot);

  useEffect(() => {
    if (activeCategory && activeCategory !== 'All') {
      const matched = parking.slots?.find((s) => s.type?.toUpperCase() === activeCategory.toUpperCase());
      setSelectedVehicle(matched ? matched.type : activeCategory);
    }
  }, [activeCategory, parking.slots]);

  const handleCall = (e) => {
    e.stopPropagation();
    window.location.href = `tel:${parking.phone}`;
  };

  const siteId = parking.id || parking._id;
  const siteTitle = parking.name || parking.title;
  const siteAddress = parking.address || parking.location || '';

  const activeSlot = parking.slots?.find(
    (s) => s.type?.toUpperCase() === String(selectedVehicle).toUpperCase()
  );
  const totalSlots = activeSlot ? Number(activeSlot.total || 0) : Number(parking.totalSlots || 0);
  const availableSlots = activeSlot ? Number(activeSlot.available || 0) : Number(parking.availableSlots || 0);
  const isParkingFull = availableSlots <= 0;
  const occupancyPercentage = totalSlots > 0 ? ((totalSlots - availableSlots) / totalSlots) * 100 : 100;

  const slotKeyMap = { CAR: 'Car', BIKE: 'Bike', EV: 'EV', TRUCK: 'Truck' };
  const pricingKey = slotKeyMap[String(selectedVehicle).toUpperCase()] || selectedVehicle;
  const pricing = parking.pricing || {};
  const activeRate = pricing[pricingKey] || pricing[selectedVehicle] || {};
  const hourlyPrice = Number(
    activeRate.hourly ?? parking.pricePerHour ?? parking.price ?? 0
  );

  const amenities = Array.isArray(parking.amenities) ? parking.amenities : [];
  const hasEv = amenities.includes('EV_CHARGING');

  return (
    <div
      className="glass-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0',
        padding: '0',
        overflow: 'hidden',
        height: '100%',
        border: isSelected ? '2px solid var(--primary)' : undefined,
        boxShadow: isSelected ? '0 0 0 3px rgba(37,99,235,0.15)' : undefined
      }}
    >
      {/* Visual Image Header */}
      <div style={{ height: '140px', background: 'var(--surface-2)', position: 'relative', overflow: 'hidden', borderBottom: '1px solid var(--border)' }}>
        {parking.imageUrl ? (
          <img
            src={parking.imageUrl}
            alt={siteTitle}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, var(--primary-light), var(--secondary-light))', opacity: '0.7' }} />
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: '0.1' }}>
              <pattern id="cardGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--text)" strokeWidth="1" />
              </pattern>
              <rect width="100%" height="100%" fill="url(#cardGrid)" />
            </svg>
          </>
        )}

        {/* Dynamic Badge overlay */}
        <div style={{ position: 'absolute', top: '12px', left: '12px', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span className={`badge ${isParkingFull ? 'badge-danger' : 'badge-success'}`}>
            {isParkingFull ? '🔴 Parking Full' : '🟢 Open'}
          </span>
          {isOwner && parking.verificationStatus && (
            <span className={`badge ${getStatusMeta(parking.verificationStatus).badgeClass}`}>
              {getStatusMeta(parking.verificationStatus).label}
            </span>
          )}
          {hasEv && <span className="badge badge-warning" style={{ background: '#eff6ff', color: '#3b82f6', borderColor: '#bfdbfe' }}>⚡ EV Charging</span>}
        </div>

        {/* Favorite heart toggle button */}
        {!isOwner && onFavToggle && (
          <button 
            type="button"
            onClick={onFavToggle}
            style={{ position: 'absolute', top: '12px', right: '12px', background: 'var(--surface-solid)', border: 'none', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: 'var(--shadow-sm)' }}
          >
            <Heart 
              size={16} 
              fill={isFav ? 'var(--danger)' : 'none'} 
              color={isFav ? 'var(--danger)' : 'var(--text-muted)'} 
            />
          </button>
        )}

        <div style={{ position: 'absolute', bottom: '12px', left: '12px', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text)', fontWeight: '700', fontSize: '0.85rem', background: 'var(--surface-solid)', border: '1px solid var(--border)', padding: '3px 9px', borderRadius: '8px', boxShadow: 'var(--shadow-sm)' }}>
          <MapPin size={14} className="text-muted" />
          <span>{siteAddress.split(',')[0]}</span>
        </div>
        
        {parking.distanceKm !== null && parking.distanceKm !== undefined && (
          <div style={{ position: 'absolute', bottom: '12px', right: '12px', fontSize: '0.75rem', fontWeight: '700', background: 'var(--surface-solid)', padding: '2px 8px', borderRadius: '4px' }}>
            {parking.distanceKm} km
          </div>
        )}
      </div>

      {/* Main card details content */}
      <div style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', flex: 1 }}>
        
        {/* Title + Price */}
        <div className="flex-between">
          <h4 style={{ fontSize: '1.05rem', fontWeight: '800', lineHeight: '1.3' }}>{siteTitle}</h4>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--primary)' }}>₹{hourlyPrice}</span>
            <span className="text-muted" style={{ fontSize: '0.7rem' }}>/hr</span>
          </div>
        </div>

        {/* Star Rating details */}
        <StarRating
          rating={parking.rating}
          totalRatings={parking.totalRatings}
          onRate={onRate ? (val) => onRate(siteId, val) : null}
        />

        {/* Address and details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.75rem' }}>
          <div style={{ color: 'var(--text-muted)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <MapPin size={13} /> {siteAddress}
            </span>
          </div>
          {parking.phone && (
            <div className="flex-between cursor-pointer" onClick={handleCall} style={{ color: 'var(--text-muted)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Phone size={13} /> {parking.phone}
              </span>
            </div>
          )}
        </div>

        {/* Real Amenities badges from PostgreSQL */}
        {amenities.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', margin: '0.2rem 0' }}>
            {amenities.map((code) => (
              <span key={code} style={{ fontSize: '0.68rem', background: 'var(--surface-2)', padding: '2px 7px', borderRadius: '4px', color: 'var(--text-muted)' }}>
                {AMENITY_BADGES[code] || code}
              </span>
            ))}
          </div>
        )}

        {/* Slots selection pill badges */}
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', margin: '0.2rem 0' }}>
          {parking.slots?.map(slot => {
            const available = Number(slot.available || 0) > 0;
            const isSlotSelected = String(selectedVehicle).toUpperCase() === String(slot.type).toUpperCase();
            return (
              <button
                key={slot.type}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedVehicle(slot.type);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.4rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1.5px solid',
                  borderColor: isSlotSelected ? 'var(--primary)' : 'var(--border)',
                  background: isSlotSelected ? 'var(--primary-light)' : 'transparent',
                  color: available ? 'var(--text)' : 'var(--text-light)',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: '600'
                }}
              >
                <span>{vehicleEmoji[slot.type] || '🅿️'}</span>
                <span>{slot.type}</span>
                <span style={{ color: available ? 'var(--primary)' : 'var(--danger)' }}>
                  {slot.available}/{slot.total}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Slot availability progress bar */}
        <div style={{ marginTop: '0.2rem' }}>
          <div className="flex-between text-muted" style={{ fontSize: '0.68rem', marginBottom: '0.2rem' }}>
            <span>Available ({selectedVehicle}): {availableSlots} / {totalSlots}</span>
            <strong>{isParkingFull ? 'Parking Full' : `${Math.round(occupancyPercentage)}% Filled`}</strong>
          </div>
          <div style={{ height: '5px', background: 'var(--surface-3)', borderRadius: '99px', overflow: 'hidden' }}>
            <div 
              style={{ 
                height: '100%', 
                width: `${occupancyPercentage}%`, 
                background: occupancyPercentage > 85 ? 'var(--danger)' : occupancyPercentage > 60 ? 'var(--warning)' : 'var(--success)', 
                transition: 'width 0.3s ease' 
              }} 
            />
          </div>
        </div>

        {/* Actions Button Grid (100% In-App — zero external map redirects) */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.8rem', marginTop: '0.4rem' }}>
          {isOwner ? (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => onEdit(parking)}>
                <Edit2 size={13} /> Edit
              </button>
              <button className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={() => onDelete(siteId)}>
                <Trash2 size={13} /> Delete
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                {onShowOnMap && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ flex: 1, gap: '0.25rem' }}
                    onClick={() => onShowOnMap(parking)}
                  >
                    <MapPin size={13} /> Show on Map
                  </button>
                )}
                {onShowDirections && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ flex: 1, gap: '0.25rem' }}
                    onClick={() => onShowDirections(parking)}
                  >
                    <Navigation size={13} /> Show Directions
                  </button>
                )}
                {onViewDetails && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ gap: '0.25rem' }}
                    onClick={() => onViewDetails(parking)}
                  >
                    <Eye size={13} /> Details
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isParkingFull}
                style={{ width: '100%', padding: '0.6rem', opacity: isParkingFull ? 0.6 : 1 }}
                onClick={() => onBook(parking, selectedVehicle)}
              >
                {isParkingFull ? 'Parking Full' : 'Book Parking'}
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
