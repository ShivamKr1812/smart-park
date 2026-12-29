import React, { useState, useEffect } from 'react';
import ParkingForm from './ParkingForm';
import ParkingCard from './ParkingCard';
import { api } from '../api';
import { Landmark, Clock, AlertCircle, RefreshCw, Star, ShieldCheck, Settings2, Search, Building2 } from 'lucide-react';

export default function OwnerDashboard({ currentUser, initialTab = 'spaces', onTabChange }) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'spaces' | 'pricing'

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [parkings, setParkings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editData, setEditData] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [verifFilter, setVerifFilter] = useState('ALL');

  // Selected Parking for Pricing view
  const [selectedParkingId, setSelectedParkingId] = useState('');
  const [pricingForm, setPricingForm] = useState(null);

  // Stats summaries
  const [stats, setStats] = useState({
    totalCapacity: 0,
    activeBookingsCount: 0,
    totalRevenue: 0,
    avgRating: 4.8
  });

  useEffect(() => {
    fetchParkings();
  }, []);

  const fetchParkings = async () => {
    setLoading(true);
    try {
      const res = await api.getOwnerParkings(currentUser._id);
      const data = res.data || [];
      setParkings(data);
      if (data.length > 0 && !selectedParkingId) {
        setSelectedParkingId(data[0]._id);
        setPricingForm(data[0].pricing || {
          Car: { hourly: 50, daily: 300 },
          Bike: { hourly: 20, daily: 100 },
          EV: { hourly: 60, daily: 400 },
          Truck: { hourly: 100, daily: 700 }
        });
      }
      
      // Calculate Stats
      let capacitySum = 0;
      data.forEach(p => {
        p.slots?.forEach(s => {
          capacitySum += Number(s.total || 0);
        });
      });

      setStats(prev => ({
        ...prev,
        totalCapacity: capacitySum
      }));
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const handleFormSubmit = async (formData) => {
    try {
      if (editData) {
        await api.updateParking(editData._id, formData);
        setEditData(null);
      } else {
        await api.addParking(formData, currentUser._id);
      }
      fetchParkings();
      setActiveTab('spaces');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this parking listing?")) return;
    try {
      await api.deleteParking(id);
      fetchParkings();
    } catch(err) {
      alert("Failed to delete listing.");
    }
  };

  // Pricing Tab triggers
  const handleSelectParkingForPricing = (id) => {
    setSelectedParkingId(id);
    const p = parkings.find(park => park._id === id);
    if (p) {
      setPricingForm(p.pricing || {
        Car: { hourly: 50, daily: 300 },
        Bike: { hourly: 20, daily: 100 },
        EV: { hourly: 60, daily: 400 },
        Truck: { hourly: 100, daily: 700 }
      });
    }
  };

  const handlePricingFieldChange = (type, field, val) => {
    const num = Number(val) || 0;
    setPricingForm(prev => ({
      ...prev,
      [type]: {
        ...prev[type],
        [field]: num
      }
    }));
  };

  const savePricingUpdate = async () => {
    try {
      const p = parkings.find(park => park._id === selectedParkingId);
      if (!p) return;
      
      const payload = {
        title: p.title,
        location: p.location,
        price: pricingForm.Car?.hourly || p.price,
        phone: p.phone,
        slots: p.slots,
        pricing: pricingForm
      };

      await api.updateParking(selectedParkingId, payload);
      alert("✅ Pricing grid updated successfully!");
      fetchParkings();
    } catch (err) {
      alert("Failed to update prices: " + err.message);
    }
  };

  const filteredParkings = parkings.filter((p) => {
    const matchesVerif =
      verifFilter === 'ALL' ||
      String(p.verificationStatus || 'NOT_SUBMITTED').toUpperCase() === verifFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      String(p.title || '').toLowerCase().includes(q) ||
      String(p.location || '').toLowerCase().includes(q);
    return matchesVerif && matchesQuery;
  });

  const approvedCount = parkings.filter(
    (p) => String(p.verificationStatus || '').toUpperCase() === 'APPROVED'
  ).length;

  return (
    <div style={{ width: '100%' }}>
      
      {/* Top Header */}
      <div className="flex-between pb-4 mb-6" style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '1.7rem', fontWeight: '800' }}>Manage Listed Spaces</h2>
            <span className="badge badge-success">Owner Workspace</span>
          </div>
          <p className="text-muted text-sm font-light" style={{ marginTop: '0.2rem' }}>
            Deploy garages, configure vehicle-wise slot capacities &amp; tariffs, and track verification readiness.
          </p>
        </div>
        <button className="btn btn-outline btn-sm" onClick={fetchParkings} disabled={loading}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh Telemetry
        </button>
      </div>

      {/* Tabs navigation menu */}
      <div className="sp-tabs">
        <button 
          className={`sp-tab ${activeTab === 'spaces' ? 'active' : ''}`}
          onClick={() => switchTab('spaces')}
        >
          <Landmark size={15} /> Garages & Spots
        </button>
        <button 
          className={`sp-tab ${activeTab === 'pricing' ? 'active' : ''}`}
          onClick={() => switchTab('pricing')}
        >
          <Settings2 size={15} /> Pricing Grid
        </button>
      </div>

      {/* Spaces tab panel */}
      {activeTab === 'spaces' && (
        <div className="flex flex-col gap-6" style={{ width: '100%' }}>
          
          {/* Stats row */}
          <div className="stats-row" style={{ marginBottom: 0 }}>
            <div className="glass-card owner-stat-card flex-between">
              <div>
                <span className="text-muted text-xs font-mono uppercase tracking-wider">Total Slot Capacity</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: '800', marginTop: '0.2rem' }}>{stats.totalCapacity} Slots</h3>
                <span className="text-xs text-muted">Across {parkings.length} {parkings.length === 1 ? 'garage' : 'garages'}</span>
              </div>
              <div style={{ color: 'var(--primary)', background: 'var(--primary-light)', padding: '0.8rem', borderRadius: '12px' }}>
                <Landmark size={20} />
              </div>
            </div>

            <div className="glass-card owner-stat-card accent-orange flex-between">
              <div>
                <span className="text-muted text-xs font-mono uppercase tracking-wider">Operational Status</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: '800', marginTop: '0.2rem', color: 'var(--success)' }}>Active</h3>
                <span className="text-xs text-muted">Live listing management</span>
              </div>
              <div style={{ color: 'var(--secondary)', background: 'var(--secondary-light)', padding: '0.8rem', borderRadius: '12px' }}>
                <Clock size={20} />
              </div>
            </div>

            <div className="glass-card owner-stat-card accent-green flex-between">
              <div>
                <span className="text-muted text-xs font-mono uppercase tracking-wider">Registered Garages</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: '800', marginTop: '0.2rem', color: 'var(--primary)' }}>
                  {parkings.length} {parkings.length === 1 ? 'Site' : 'Sites'}
                </h3>
                <span className="text-xs text-muted">{approvedCount} verified &amp; bookable</span>
              </div>
              <div style={{ color: 'var(--success)', background: 'var(--success-bg)', padding: '0.8rem', borderRadius: '12px' }}>
                <ShieldCheck size={20} />
              </div>
            </div>

            <div className="glass-card owner-stat-card accent-amber flex-between">
              <div>
                <span className="text-muted text-xs font-mono uppercase tracking-wider">Avg Customer Rating</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: '800', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  {stats.avgRating} <Star size={16} fill="#fbbf24" color="#fbbf24" />
                </h3>
                <span className="text-xs text-muted">Parker feedback score</span>
              </div>
              <div style={{ color: 'var(--accent)', background: 'var(--accent-light)', padding: '0.8rem', borderRadius: '12px' }}>
                <Star size={20} />
              </div>
            </div>
          </div>

          <div className="owner-spaces-grid">
            {/* Left Col Form */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <ParkingForm 
                onSubmit={handleFormSubmit} 
                initialData={editData} 
                onCancel={() => setEditData(null)} 
              />
            </div>

            {/* Right Col Listing catalog */}
            <div className="glass-card">
              <div className="flex-between mb-4 pb-3" style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.18rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Building2 size={18} color="var(--primary)" /> Registered Parking Lots
                    <span className="badge" style={{ background: 'var(--primary-light)', color: 'var(--primary)', fontSize: '0.72rem' }}>
                      {filteredParkings.length}
                    </span>
                  </h3>
                  <p className="text-xs text-muted mt-1">
                    Manage active listings, edit tariffs, or check verification readiness.
                  </p>
                </div>

                {parkings.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ position: 'relative', minWidth: '190px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input
                        type="text"
                        placeholder="Search garage or area..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        style={{ padding: '0.45rem 0.75rem 0.45rem 2rem', fontSize: '0.8rem' }}
                      />
                    </div>
                    <select
                      value={verifFilter}
                      onChange={(e) => setVerifFilter(e.target.value)}
                      style={{ width: 'auto', padding: '0.45rem 0.75rem', fontSize: '0.8rem' }}
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="APPROVED">Approved</option>
                      <option value="PENDING">Pending Review</option>
                      <option value="NOT_SUBMITTED">Not Submitted</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="ACTION_REQUIRED">Requires Changes</option>
                    </select>
                  </div>
                )}
              </div>
              
              {loading ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                  <div className="skeleton" style={{ height: '240px', width: '100%' }} />
                  <div className="skeleton" style={{ height: '240px', width: '100%' }} />
                </div>
              ) : parkings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3.5rem 1.25rem', border: '2px dashed var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--surface-2)' }}>
                  <div style={{ width: '56px', height: '56px', borderRadius: '16px', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem auto' }}>
                    <Landmark size={26} />
                  </div>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: '800' }}>No garages registered yet</h4>
                  <p className="text-xs text-muted mt-1" style={{ maxWidth: '340px', margin: '0.35rem auto 0 auto' }}>
                    Fill in the <strong>List New Garage</strong> form on the left to deploy your first parking facility.
                  </p>
                </div>
              ) : filteredParkings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                  <AlertCircle size={30} style={{ margin: '0 auto 0.6rem auto', opacity: 0.4 }} />
                  <p className="text-sm">No registered garages match your search or filter.</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(285px, 1fr))', gap: '1rem' }}>
                  {filteredParkings.map(p => (
                    <ParkingCard 
                      key={p._id} 
                      parking={p} 
                      isOwner={true} 
                      onEdit={(item) => {
                        setEditData(item);
                        setActiveTab('spaces');
                      }}
                      onDelete={handleDelete}
                      onRate={() => {}}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* Pricing Matrix Tab */}
      {activeTab === 'pricing' && (
        <div className="glass-card" style={{ maxWidth: '680px', margin: '0 auto' }}>
          <h3 style={{ fontSize: '1.3rem', fontWeight: '800', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Settings2 size={20} color="var(--primary)" /> Pricing Management System
          </h3>
          <p className="text-muted text-xs mb-4">Set customized hourly and daily parking tariffs for different vehicle types.</p>
          
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-muted">Select Garage Outcrop</label>
              <select 
                value={selectedParkingId} 
                onChange={(e) => handleSelectParkingForPricing(e.target.value)}
              >
                {parkings.map(p => (
                  <option key={p._id} value={p._id}>{p.title} ({p.location})</option>
                ))}
              </select>
            </div>

            {pricingForm && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem' }}>
                {['Car', 'Bike', 'EV', 'Truck'].map(type => {
                  const rates = pricingForm[type] || { hourly: 0, daily: 0 };
                  const labelEmojis = { Car: '🚘', Bike: '🏍️', EV: '⚡', Truck: '🚚' };
                  return (
                    <div 
                      key={type}
                      style={{
                        background: 'var(--surface-2)',
                        padding: '1rem',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border)',
                        display: 'grid',
                        gridTemplateColumns: '1.5fr 1fr 1fr',
                        gap: '1rem',
                        alignItems: 'center'
                      }}
                    >
                      <strong style={{ fontSize: '0.9rem' }}>{labelEmojis[type]} {type} Segment</strong>
                      
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-muted">Hourly Rate (₹)</label>
                        <input 
                          type="number" 
                          value={rates.hourly} 
                          onChange={(e) => handlePricingFieldChange(type, 'hourly', e.target.value)}
                        />
                      </div>
                      
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-muted">Daily Rate (₹)</label>
                        <input 
                          type="number" 
                          value={rates.daily} 
                          onChange={(e) => handlePricingFieldChange(type, 'daily', e.target.value)}
                        />
                      </div>
                    </div>
                  );
                })}

                <button className="btn btn-primary mt-4" onClick={savePricingUpdate}>
                  Save Pricing Grid
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
