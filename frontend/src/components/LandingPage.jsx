import React, { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';

export default function LandingPage({ onLoginSuccess }) {
  const [isLoginView, setIsLoginView] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Mobile OTP verification state
  const [otpSent, setOtpSent] = useState(false);
  const [otpVal, setOtpVal] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpInfo, setOtpInfo] = useState('');

  const [form, setForm] = useState({
    email: '',
    password: '',
    name: '',
    phone: '',
    role: 'parker'
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
    if (name === 'phone') {
      setOtpVerified(false);
      setOtpSent(false);
      setOtpVal('');
      setOtpInfo('');
    }
  };

  const handleSendOtp = async () => {
    if (!form.phone) {
      setError('Please enter your 10-digit mobile number first.');
      return;
    }
    setError('');
    setOtpInfo('');
    setOtpLoading(true);
    try {
      const { api } = await import('../api');
      const res = await api.sendOtp(form.phone);
      setOtpSent(true);
      setOtpVerified(false);
      setOtpInfo(
        res.data.devOtp
          ? `OTP sent to +91 ${res.data.phone} (Dev OTP: ${res.data.devOtp})`
          : `OTP sent to +91 ${res.data.phone}. Valid for 5 minutes.`
      );
    } catch (err) {
      setError(err.message || 'Failed to send OTP.');
    }
    setOtpLoading(false);
  };

  const handleVerifyOtp = async () => {
    if (!otpVal.trim()) {
      setError('Please enter the 6-digit OTP.');
      return;
    }
    setError('');
    setOtpLoading(true);
    try {
      const { api } = await import('../api');
      await api.verifyOtp(form.phone, otpVal.trim());
      setOtpVerified(true);
      setOtpSent(false);
      setOtpInfo('');
    } catch (err) {
      setError(err.message || 'Invalid OTP.');
    }
    setOtpLoading(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.email || !form.password || (!isLoginView && (!form.name || !form.phone))) {
      setError('Please fill in all required fields.');
      return;
    }

    if (!isLoginView && !otpVerified) {
      setError('Please verify your mobile number via OTP first.');
      return;
    }

    setLoading(true);
    try {
      const { api } = await import('../api');
      let res;
      if (isLoginView) {
        res = await api.login({
          email: form.email,
          username: form.email,
          password: form.password,
          role: form.role
        });
      } else {
        res = await api.signup(form);
      }
      if (onLoginSuccess) onLoginSuccess(res.data);
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    }
    setLoading(false);
  };

  const handleGoogleLogin = () => {
    setLoading(true);
    setTimeout(() => {
      const mockName =
        form.role === 'admin'
          ? 'Admin User'
          : form.role === 'owner'
          ? 'Shivam Owner'
          : 'Parker User';
      const mockEmail = form.role + '@smartpark.com';
      if (onLoginSuccess) {
        onLoginSuccess({
          _id: 'google-oauth-id-' + Math.floor(Math.random() * 1000),
          name: mockName,
          email: mockEmail,
          role: form.role,
          phone: '9999999999',
          wallet: 450
        });
      }
      setLoading(false);
    }, 500);
  };

  return (
    <div
      className="pe-bg-page"
      style={{
        backgroundImage: `url(${process.env.PUBLIC_URL || ''}/parkease-bg.jpg)`
      }}
    >
      <div className="pe-bg-overlay" />

      {/* Centered Modal Login / Register Card */}
      <div className="pe-modal-card">
        <div className="pe-auth-card">
          {/* Brand Wordmark */}
          <div className="pe-auth-brand" style={{ textAlign: 'center' }}>
            <div className="pe-auth-logo">
              <span style={{ color: '#1e3a5f' }}>PARK</span>
              <span style={{ color: '#f97316' }}>EASEAI</span>
            </div>
            <p className="pe-auth-tagline">Smarter Parking. Smarter Cities.</p>
          </div>

          <div className="pe-auth-heading" style={{ textAlign: 'center' }}>
            <h1>{isLoginView ? 'Sign In' : 'Create Account'}</h1>
            <p>
              {isLoginView
                ? 'Access your PARKEASEAI account'
                : 'Register your Parker, Owner, or Admin profile'}
            </p>
          </div>

          {error && (
            <div className="pe-auth-error">
              {error}
            </div>
          )}

          {/* Role Selector Tabs */}
          <div className="pe-role-tabs">
            {['parker', 'owner', 'admin'].map((role) => (
              <button
                key={role}
                type="button"
                className={`pe-role-tab ${form.role === role ? 'active' : ''}`}
                onClick={() => setForm({ ...form, role })}
              >
                {role}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="pe-auth-form">
            {!isLoginView && (
              <>
                <div className="pe-field">
                  <label>Full Name</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="Enter your full name"
                    value={form.name}
                    onChange={handleChange}
                  />
                </div>

                <div className="pe-field">
                  <label>Mobile Number</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="tel"
                      name="phone"
                      placeholder="Enter your mobile number"
                      value={form.phone}
                      onChange={handleChange}
                      style={{ flex: 1 }}
                    />
                    {!otpVerified && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleSendOtp}
                        disabled={otpLoading}
                        style={{ borderRadius: '8px', padding: '0 0.9rem' }}
                      >
                        {otpLoading ? 'Sending...' : otpSent ? 'Resend' : 'Send OTP'}
                      </button>
                    )}
                  </div>
                </div>

                {otpInfo && !otpVerified && (
                  <div style={{ color: '#2563eb', fontSize: '0.75rem', fontWeight: 600 }}>
                    {otpInfo}
                  </div>
                )}

                {otpSent && (
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                      value={otpVal}
                      onChange={(e) => setOtpVal(e.target.value.replace(/\D/g, ''))}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="pe-submit-btn"
                      style={{ width: 'auto', padding: '0 1rem' }}
                      onClick={handleVerifyOtp}
                      disabled={otpLoading}
                    >
                      {otpLoading ? '...' : 'Verify'}
                    </button>
                  </div>
                )}

                {otpVerified && (
                  <div style={{ color: '#10b981', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}>
                    <ShieldCheck size={14} /> Mobile number verified
                  </div>
                )}
              </>
            )}

            <div className="pe-field">
              <label>Email address or Username</label>
              <input
                type="text"
                name="email"
                placeholder="Enter your email or username"
                value={form.email}
                onChange={handleChange}
                autoComplete="username"
              />
            </div>

            <div className="pe-field">
              <label>Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={handleChange}
                  autoComplete={isLoginView ? 'current-password' : 'new-password'}
                  style={{ paddingRight: '2.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: '#64748b',
                    cursor: 'pointer',
                    display: 'flex'
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className={`pe-submit-btn ${form.email && form.password ? 'ready' : ''}`}
              disabled={loading}
            >
              {loading
                ? 'Signing In...'
                : isLoginView
                ? 'Continue'
                : 'Create Account'}
            </button>
          </form>

          <div className="pe-auth-divider">
            <span />
            <small>or</small>
            <span />
          </div>

          <button
            type="button"
            className="btn btn-outline w-full"
            onClick={handleGoogleLogin}
            disabled={loading}
            style={{ borderRadius: '8px', height: '42px', fontSize: '0.85rem' }}
          >
            <span>🌐</span> Continue with Google
          </button>

          <div className="pe-auth-switch">
            {isLoginView ? 'New to PARKEASEAI?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsLoginView((prev) => !prev);
                setError('');
                setOtpInfo('');
              }}
            >
              {isLoginView ? 'Create Account' : 'Sign In'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
