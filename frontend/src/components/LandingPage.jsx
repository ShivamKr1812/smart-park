import React, { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';

export default function LandingPage({ onLoginSuccess }) {
  const [isLoginView, setIsLoginView] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // OTP mock for signup
  const [otpSent, setOtpSent] = useState(false);
  const [otpVal, setOtpVal] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);

  const [form, setForm] = useState({
    email: '',
    password: '',
    name: '',
    phone: '',
    role: 'parker'
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSendOtp = () => {
    if (!form.phone) {
      setError('Please enter your phone number first.');
      return;
    }
    setOtpSent(true);
    setError('');
    alert('Verification code sent to +91 ' + form.phone + ' (Code is 1234)');
  };

  const handleVerifyOtp = () => {
    if (otpVal === '1234') {
      setOtpVerified(true);
      setOtpSent(false);
      setError('');
    } else {
      setError('Invalid OTP code. Enter 1234 to verify.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.email || !form.password || (!isLoginView && (!form.name || !form.phone))) {
      setError('Please fill in all required fields.');
      return;
    }

    if (!isLoginView && !otpVerified) {
      setError('Please verify your phone number with OTP (Code: 1234).');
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
                        style={{ borderRadius: '8px', padding: '0 0.9rem' }}
                      >
                        Verify
                      </button>
                    )}
                  </div>
                </div>

                {otpSent && (
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      placeholder="Enter OTP (1234)"
                      value={otpVal}
                      onChange={(e) => setOtpVal(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="pe-submit-btn"
                      style={{ width: 'auto', padding: '0 1rem' }}
                      onClick={handleVerifyOtp}
                    >
                      OK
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
