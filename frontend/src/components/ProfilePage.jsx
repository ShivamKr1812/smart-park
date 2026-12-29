import React, { useState, useEffect, useRef } from 'react';
import { User, ShieldCheck, Car, Wallet, Plus, CreditCard, Sparkles, RefreshCw, Trash2, Edit2 } from 'lucide-react';
import { api } from '../api';
import { VERIFICATION_DEMO_MODE, getDemoVerificationData } from './verificationDemoStore';

const EMPTY_VEHICLE_FORM = {
  vehicleType: 'CAR',
  brand: '',
  model: '',
  registrationNumber: '',
  color: '',
  fuelType: 'Petrol'
};

export default function ProfilePage({ currentUser, onUserUpdate, onDeleteAccount, onNavigatePage }) {
  const isOwner = currentUser?.role === 'owner';
  const isAdmin = currentUser?.role === 'admin';
  const [activeSubTab, setActiveSubTab] = useState(isOwner ? 'wallet' : 'account'); // 'account', 'vehicles', 'wallet'
  const [ownerSummary, setOwnerSummary] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  
  // Account Form state
  const [form, setForm] = useState({
    name: currentUser?.name || 'Shivam Kumar',
    email: currentUser?.email || 'shivam@park.com',
    phone: currentUser?.phone || '9876543210'
  });

  // Wallet State
  const [rechargeAmt, setRechargeAmt] = useState('');
  const [recharging, setRecharging] = useState(false);
  const [walletHistory, setWalletHistory] = useState([
    { id: 1, type: "Top Up", amt: 500, date: "June 25", status: "Success" },
    { id: 2, type: "Booking Fee", amt: -60, date: "June 26", status: "Completed" },
    { id: 3, type: "Refund Credit", amt: 120, date: "June 27", status: "Success" }
  ]);

  // Registered Vehicles state (PostgreSQL backed via /api/vehicles)
  const [vehicles, setVehicles] = useState([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(false);
  const [vehicleSaving, setVehicleSaving] = useState(false);
  const [vehicleError, setVehicleError] = useState('');
  const [vehicleSuccess, setVehicleSuccess] = useState('');
  const [editingVehicleId, setEditingVehicleId] = useState(null);
  const [vehicleForm, setVehicleForm] = useState({ ...EMPTY_VEHICLE_FORM });
  const [showVehicleForm, setShowVehicleForm] = useState(true);
  const vehicleFormRef = useRef(null);
  const brandInputRef = useRef(null);

  const isMockGoogleUser = Boolean(
    currentUser?._id && String(currentUser._id).startsWith('google-oauth-id-')
  );

  const fetchVehicles = async () => {
    if (isMockGoogleUser) {
      setVehicleError('Please sign in with email/password (not simulated Google login) to sync vehicles with PostgreSQL.');
      return;
    }
    setVehiclesLoading(true);
    setVehicleError('');
    try {
      const res = await api.getVehicles();
      setVehicles(res.data.vehicles || []);
    } catch (err) {
      const msg = err.message || 'Failed to load registered vehicles.';
      if (msg === 'Failed to fetch') {
        setVehicleError('Cannot reach backend server (http://localhost:5000). Make sure the backend is running.');
      } else {
        setVehicleError(msg);
      }
    }
    setVehiclesLoading(false);
  };

  useEffect(() => {
    if (!isOwner && currentUser?._id && !isMockGoogleUser) {
      fetchVehicles();
    }
  }, [currentUser?._id, isOwner]);

  useEffect(() => {
    if (!isOwner && activeSubTab === 'vehicles' && currentUser?._id && !isMockGoogleUser) {
      fetchVehicles();
    }
  }, [activeSubTab, isOwner]);

  useEffect(() => {
    if (!isOwner) return;
    if (VERIFICATION_DEMO_MODE) {
      setOwnerSummary(getDemoVerificationData().summary);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        const res = await api.getOwnerVerificationProperties();
        if (mounted && res.data?.summary) {
          setOwnerSummary(res.data.summary);
        }
      } catch (_) {}
    })();
    return () => {
      mounted = false;
    };
  }, [isOwner]);

  const initials = (form.name || form.email || 'U').slice(0, 2).toUpperCase();
  const roleLabel = isAdmin ? 'Admin' : isOwner ? 'Park Owner' : 'Parker';

  const handleSaveAccount = () => {
    setEditing(false);
    setSaved(true);
    if (onUserUpdate) {
      onUserUpdate({
        ...currentUser,
        name: form.name,
        phone: form.phone
      });
    }
    setTimeout(() => setSaved(false), 3000);
  };

  const resetVehicleForm = () => {
    setEditingVehicleId(null);
    setVehicleForm({ ...EMPTY_VEHICLE_FORM });
  };

  const handleVehicleFieldChange = (field, value) => {
    setVehicleForm((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'vehicleType' && value === 'EV') {
        updated.fuelType = 'Electric';
      }
      return updated;
    });
  };

  const handleSubmitVehicle = async (e) => {
    e.preventDefault();
    setVehicleError('');
    setVehicleSuccess('');

    if (
      !vehicleForm.brand.trim() ||
      !vehicleForm.model.trim() ||
      !vehicleForm.registrationNumber.trim() ||
      !vehicleForm.color.trim()
    ) {
      setVehicleError('Please fill in brand, model, registration number, and color.');
      return;
    }

    setVehicleSaving(true);
    try {
      if (editingVehicleId) {
        const res = await api.updateVehicle(editingVehicleId, vehicleForm);
        setVehicles((prev) => prev.map((v) => (v.id === editingVehicleId ? res.data.vehicle : v)));
        setVehicleSuccess('Vehicle updated successfully.');
      } else {
        const res = await api.addVehicle(vehicleForm);
        setVehicles((prev) => [...prev, res.data.vehicle]);
        setVehicleSuccess('Vehicle registered successfully.');
      }
      resetVehicleForm();
      setTimeout(() => setVehicleSuccess(''), 3000);
    } catch (err) {
      setVehicleError(err.message || 'Failed to save vehicle.');
    }
    setVehicleSaving(false);
  };

  const handleAddMoreClick = () => {
    resetVehicleForm();
    setVehicleError('');
    setVehicleSuccess('');
    setShowVehicleForm(true);
    setTimeout(() => {
      vehicleFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      brandInputRef.current?.focus();
    }, 50);
  };

  const handleEditVehicle = (vehicle) => {
    setVehicleError('');
    setVehicleSuccess('');
    setEditingVehicleId(vehicle.id);
    setShowVehicleForm(true);
    setVehicleForm({
      vehicleType: vehicle.vehicleType,
      brand: vehicle.brand,
      model: vehicle.model,
      registrationNumber: vehicle.registrationNumber,
      color: vehicle.color,
      fuelType: vehicle.fuelType
    });
    setTimeout(() => {
      vehicleFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      brandInputRef.current?.focus();
    }, 50);
  };

  const handleDeleteVehicle = async (vehicle) => {
    if (!window.confirm(`Remove ${vehicle.brand} ${vehicle.model} (${vehicle.registrationNumber})?`)) {
      return;
    }
    setVehicleError('');
    setVehicleSuccess('');
    try {
      await api.deleteVehicle(vehicle.id);
      setVehicles((prev) => prev.filter((v) => v.id !== vehicle.id));
      if (editingVehicleId === vehicle.id) resetVehicleForm();
      setVehicleSuccess('Vehicle removed successfully.');
      setTimeout(() => setVehicleSuccess(''), 3000);
    } catch (err) {
      setVehicleError(err.message || 'Failed to delete vehicle.');
    }
  };

  const handleWalletRecharge = () => {
    const amt = parseFloat(rechargeAmt);
    if (isNaN(amt) || amt <= 0) {
      alert("Please enter a valid positive top up value.");
      return;
    }
    setRecharging(true);
    setTimeout(() => {
      const updatedBalance = Number(currentUser?.wallet || 0) + amt;
      if (onUserUpdate) {
        onUserUpdate({
          ...currentUser,
          wallet: updatedBalance
        });
      }
      setWalletHistory(prev => [
        { id: Date.now(), type: "Top Up", amt, date: "Today", status: "Success" },
        ...prev
      ]);
      setRechargeAmt('');
      setRecharging(false);
      alert(`💳 Successfully topped up ₹${amt} to your digital wallet!`);
    }, 1500);
  };

  return (
    <div style={{ width: '100%' }}>
      {/* Upper header */}
      <div className="glass-card mb-8" style={{ padding: '2rem', display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'center' }}>
        <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary), var(--secondary))', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', fontWeight: '800' }}>
          {initials}
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800' }}>{form.name}</h2>
          <p className="text-muted text-sm">{form.email}</p>
          <span className="badge badge-success mt-2">{roleLabel} Profile</span>
        </div>

        {/* Dynamic sub tab picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', minWidth: '195px' }}>
          <button
            className={`btn btn-sm ${!isOwner && activeSubTab === 'account' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => {
              if (isOwner && onNavigatePage) onNavigatePage('owner-account-details');
              else setActiveSubTab('account');
            }}
          >
            👤 Account Details
          </button>
          {isOwner ? (
            <button
              className="btn btn-sm btn-outline"
              onClick={() => onNavigatePage && onNavigatePage('owner-ownership-verification')}
            >
              🛡️ Ownership Verification
            </button>
          ) : (
            <button
              className={`btn btn-sm ${activeSubTab === 'vehicles' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveSubTab('vehicles')}
            >
              🚘 My Vehicles
            </button>
          )}
          <button
            className={`btn btn-sm ${activeSubTab === 'wallet' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveSubTab('wallet')}
          >
            💳 Wallet & Payments
          </button>
        </div>
      </div>

      {saved && (
        <div className="badge badge-success mb-4 w-full justify-center py-2" style={{ fontSize: '0.9rem' }}>
          ✓ Account configurations saved successfully!
        </div>
      )}

      {/* Sub tabs displays */}
      <div className="dashboard-grid">
        
        {/* Main interactive panel */}
        <div className={isAdmin ? 'col-8' : 'col-12'}>
          {activeSubTab === 'account' && (
            <div className="glass-card">
              <div className="flex-between mb-6 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800' }}>Personal Coordinates</h3>
                <button className="btn btn-outline btn-sm" onClick={() => setEditing(!editing)}>
                  {editing ? 'Cancel' : 'Edit Credentials'}
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-muted">Full Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    disabled={!editing}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-muted">Registered Email Address</label>
                  <input
                    type="email"
                    value={form.email}
                    disabled
                  />
                  <span className="text-muted" style={{ fontSize: '0.65rem' }}>Email coordinates cannot be altered.</span>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-muted">Comm Phone Coordinates</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={e => setForm({ ...form, phone: e.target.value })}
                    disabled={!editing}
                  />
                </div>
              </div>

              {editing && (
                <button className="btn btn-primary w-full mt-6" onClick={handleSaveAccount}>
                  Save Profile Settings
                </button>
              )}
            </div>
          )}

          {activeSubTab === 'vehicles' && (
            <div className="glass-card">
              <div className="flex-between" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.2rem' }}>My Registered Fleet ({vehicles.length})</h3>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleAddMoreClick}
                    style={{ gap: '0.35rem' }}
                  >
                    <Plus size={14} /> Add More Vehicle
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={fetchVehicles}
                    disabled={vehiclesLoading}
                    style={{ gap: '0.35rem' }}
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                </div>
              </div>

              {vehicleError && (
                <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger)', padding: '0.7rem 0.9rem', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', marginBottom: '1rem' }}>
                  {vehicleError}
                </div>
              )}

              {vehicleSuccess && (
                <div className="badge badge-success mb-4 w-full justify-center py-2" style={{ fontSize: '0.85rem' }}>
                  {vehicleSuccess}
                </div>
              )}
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginBottom: '2rem' }}>
                {vehiclesLoading ? (
                  <p className="text-muted text-sm">Loading registered vehicles...</p>
                ) : vehicles.length === 0 ? (
                  <div style={{ padding: '1.25rem', background: 'var(--surface-2)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border)', textAlign: 'center' }}>
                    <p className="text-muted text-sm">No vehicles registered yet. Add your first vehicle below to personalize Find Parking categories.</p>
                  </div>
                ) : (
                  vehicles.map(v => (
                    <div key={v.id} className="flex-between p-4" style={{ background: 'var(--surface-2)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0 }}>
                        <div style={{ fontSize: '1.5rem' }}>{vehicleEmoji[v.vehicleType] || '🚘'}</div>
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: '0.92rem' }}>{v.brand} {v.model} ({v.color})</strong>
                          <div style={{ fontSize: '0.75rem', fontFamily: 'mono', color: 'var(--text-muted)', marginTop: '0.15rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                            <span>{v.registrationNumber}</span>
                            <span className="badge badge-success" style={{ fontSize: '0.65rem', padding: '0.1rem 0.45rem' }}>{v.vehicleType}</span>
                            <span>{v.fuelType}</span>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <button
                          type="button"
                          style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', padding: '0.25rem' }}
                          onClick={() => handleEditVehicle(v)}
                          title="Edit Vehicle"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          type="button"
                          style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.25rem' }}
                          onClick={() => handleDeleteVehicle(v)}
                          title="Remove Vehicle"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Add / Edit vehicle form */}
              {showVehicleForm && (
              <form ref={vehicleFormRef} onSubmit={handleSubmitVehicle} style={{ borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
                <div className="flex-between" style={{ marginBottom: '1rem' }}>
                  <h4 style={{ fontSize: '1rem' }}>{editingVehicleId ? 'Edit Vehicle Details' : 'Register New Vehicle'}</h4>
                  {editingVehicleId && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={resetVehicleForm}>
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '0.8rem' }}>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-muted">Vehicle Category</label>
                    <select 
                      value={vehicleForm.vehicleType} 
                      onChange={e => handleVehicleFieldChange('vehicleType', e.target.value)}
                    >
                      <option value="CAR">CAR</option>
                      <option value="BIKE">BIKE</option>
                      <option value="EV">EV</option>
                      <option value="TRUCK">TRUCK</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-muted">Fuel Type</label>
                    <select 
                      value={vehicleForm.fuelType} 
                      onChange={e => handleVehicleFieldChange('fuelType', e.target.value)}
                    >
                      <option value="Petrol">Petrol</option>
                      <option value="Diesel">Diesel</option>
                      <option value="CNG">CNG</option>
                      <option value="Electric">Electric</option>
                      <option value="Hybrid">Hybrid</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '0.8rem' }}>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-muted">Brand Name</label>
                    <input
                      ref={brandInputRef}
                      type="text"
                      placeholder="e.g. Hyundai / Tata / Honda"
                      value={vehicleForm.brand}
                      onChange={e => handleVehicleFieldChange('brand', e.target.value)}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-muted">Model Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Creta / Nexon EV / Activa"
                      value={vehicleForm.model}
                      onChange={e => handleVehicleFieldChange('model', e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1.2rem' }}>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-muted">Registration Number</label>
                    <input
                      type="text"
                      placeholder="e.g. UP16XX1234 or 22BH1234AA"
                      value={vehicleForm.registrationNumber}
                      onChange={e => handleVehicleFieldChange('registrationNumber', e.target.value)}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-muted">Vehicle Color</label>
                    <input
                      type="text"
                      placeholder="e.g. White / Black / Blue"
                      value={vehicleForm.color}
                      onChange={e => handleVehicleFieldChange('color', e.target.value)}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary w-full" style={{ gap: '0.3rem' }} disabled={vehicleSaving}>
                  <Plus size={16} /> {vehicleSaving ? 'Submitting...' : editingVehicleId ? 'Submit & Update Vehicle' : 'Submit & Register Vehicle'}
                </button>
              </form>
              )}
            </div>
          )}

          {activeSubTab === 'wallet' && (
            <div className="glass-card wallet-card-shell">
              <div className="wallet-hero-banner">
                <div>
                  <h3 style={{ fontSize: '1.25rem', color: '#ffffff', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                    <Wallet size={19} color="#fb923c" /> Wallet Gateway
                  </h3>
                  <p style={{ fontSize: '0.78rem', color: 'rgba(226, 232, 240, 0.82)', marginTop: '0.25rem' }}>
                    {isOwner
                      ? 'Manage your Owner Workspace wallet balance, payouts, and payment logs.'
                      : 'Recharge instantly via linked cards or UPI channels.'}
                  </p>
                </div>
                <div className="wallet-balance-box">
                  <span className="wallet-balance-label">Current Balance</span>
                  <strong className="wallet-balance-amount">
                    ₹{Number(currentUser?.wallet || 0).toFixed(2)}
                  </strong>
                </div>
              </div>

              {isOwner && ownerSummary && (
                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem'
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '0.84rem' }}>Property Verification Summary</strong>
                    <div className="text-xs text-muted">
                      {ownerSummary.approvedProperties} Approved • {ownerSummary.pendingProperties} Pending •{' '}
                      {ownerSummary.notSubmittedProperties} Not Submitted
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => onNavigatePage && onNavigatePage('owner-account-details')}
                    >
                      My Properties
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onNavigatePage && onNavigatePage('owner-ownership-verification')}
                    >
                      Verify Properties
                    </button>
                  </div>
                </div>
              )}

              <div className="wallet-recharge-box">
                <div className="wallet-recharge-row">
                  <input
                    type="number"
                    placeholder="Enter top up amount (₹)"
                    value={rechargeAmt}
                    onChange={e => setRechargeAmt(e.target.value)}
                    style={{ flex: 1 }}
                    min="1"
                  />
                  <button 
                    className="btn btn-primary" 
                    onClick={handleWalletRecharge}
                    disabled={recharging}
                    style={{ gap: '0.4rem' }}
                  >
                    {recharging ? <RefreshCw size={14} className="animate-spin" /> : <CreditCard size={14} />} Recharge
                  </button>
                </div>
                <div className="wallet-presets">
                  {[100, 250, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="wallet-preset-chip"
                      onClick={() => setRechargeAmt(String(amt))}
                    >
                      +₹{amt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transaction history list */}
              <div>
                <h4 style={{ fontSize: '0.95rem', marginBottom: '0.75rem', fontWeight: '800' }}>
                  Transaction History
                </h4>
                <div className="wallet-tx-list">
                  {walletHistory.map(w => {
                    const isCredit = w.amt > 0;
                    return (
                      <div key={w.id} className="wallet-tx-item">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div className={`wallet-tx-icon ${isCredit ? 'credit' : 'debit'}`}>
                            {isCredit ? '↑' : '↓'}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                            <strong style={{ fontSize: '0.84rem' }}>{w.type}</strong>
                            <span className="text-muted" style={{ fontSize: '0.72rem' }}>{w.date}</span>
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <strong style={{ fontSize: '0.9rem', color: isCredit ? 'var(--success)' : 'var(--danger)' }}>
                            {isCredit ? `+₹${w.amt}` : `-₹${Math.abs(w.amt)}`}
                          </strong>
                          <div>
                            <span className={`badge ${isCredit ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.62rem', padding: '1px 6px' }}>
                              {w.status}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Right side: Security settings / credentials badge (Admin only) */}
        {isAdmin && (
        <div className="col-4">
          <div className="glass-card" style={{ textAlign: 'center' }}>
            <div style={{ width: '45px', height: '45px', borderRadius: '12px', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem auto' }}>
              <ShieldCheck size={20} />
            </div>
            
            <h4 style={{ fontSize: '0.95rem', fontWeight: '800' }}>Security Coordinates</h4>
            <p className="text-muted text-xs mt-1 leading-relaxed">
              Your account coordinates are fully encrypted with JWT parameters and rate limiting guards.
            </p>
            
            <div style={{ borderTop: '1px solid var(--border)', marginTop: '1.2rem', paddingTop: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.75rem', textAlign: 'left' }}>
              <div className="flex-between">
                <span className="text-muted">Account State</span>
                <span className="badge badge-success">ACTIVE</span>
              </div>
              <div className="flex-between">
                <span className="text-muted">Verification Level</span>
                <strong>{currentUser?.phoneVerified ? 'Level 2 (OTP Verified)' : 'Level 1'}</strong>
              </div>
            </div>

            {onDeleteAccount && (
              <div style={{ borderTop: '1px solid var(--border)', marginTop: '1.2rem', paddingTop: '1.2rem' }}>
                <button
                  type="button"
                  className="btn btn-outline w-full"
                  disabled={deletingAccount}
                  style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)', gap: '0.4rem', fontSize: '0.8rem' }}
                  onClick={async () => {
                    if (!window.confirm('Are you sure you want to permanently delete your account? This cannot be undone.')) {
                      return;
                    }
                    setDeletingAccount(true);
                    try {
                      await onDeleteAccount();
                    } catch (err) {
                      alert(err.message || 'Failed to delete account.');
                      setDeletingAccount(false);
                    }
                  }}
                >
                  <Trash2 size={14} /> {deletingAccount ? 'Deleting...' : 'Delete Account'}
                </button>
              </div>
            )}
          </div>
        </div>
        )}

      </div>
    </div>
  );
}

const vehicleEmoji = { CAR: '🚘', BIKE: '🏍️', EV: '⚡', TRUCK: '🚚', Car: '🚘', Bike: '🏍️', Truck: '🚚' };
