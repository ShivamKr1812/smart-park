import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import './App.css';
import AuthPage from './components/AuthPage';
import OwnerDashboard from './components/OwnerDashboard';
import ParkerDashboard from './components/ParkerDashboard';
import AdminDashboard from './components/AdminDashboard'; // We will create this next
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import ProfilePage from './components/ProfilePage';
import HistoryPage from './components/HistoryPage';
import SupportPage from './components/SupportPage';
import LandingPage from './components/LandingPage';
import BookingPage from './components/BookingPage';
import AIMonitoringPage from './components/AIMonitoring/AIMonitoringPage';
import OwnershipVerificationPage from './components/OwnershipVerificationPage';
import OwnerAccountDetailsPage from './components/OwnerAccountDetailsPage';

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('smartpark-user');
    return saved ? JSON.parse(saved) : null;
  });
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [searchPreFill, setSearchPreFill] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'signup'

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('smartpark-theme') === 'dark';
  });
  const [sidebarExpanded, setSidebarExpanded] = useState(() => {
    return localStorage.getItem('smartpark-sidebar-expanded') !== 'false';
  });

  // Persist sidebar expanded/collapsed state
  useEffect(() => {
    localStorage.setItem('smartpark-sidebar-expanded', String(sidebarExpanded));
  }, [sidebarExpanded]);

  // Apply dark mode to the HTML root element and persist
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('smartpark-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Verify/refresh authenticated session from HTTP-only cookie on load
  useEffect(() => {
    const saved = localStorage.getItem('smartpark-user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?._id && String(parsed._id).startsWith('google-oauth-id-')) return;
      } catch (_) {}
    }

    let active = true;
    (async () => {
      try {
        const { api } = await import('./api');
        const res = await api.getProfile();
        if (active && res.data) {
          setCurrentUser(res.data);
          localStorage.setItem('smartpark-user', JSON.stringify(res.data));
        }
      } catch (err) {
        if (active) {
          const msg = String(err?.message || '');
          // Only log out on explicit auth failure (401/404), not transient network/offline backend errors
          if (/authentication required|invalid or expired|not found|401|404/i.test(msg)) {
            const { setAuthToken } = await import('./api');
            setAuthToken('');
            setCurrentUser(null);
            localStorage.removeItem('smartpark-user');
          }
        }
      }
    })();
    return () => { active = false; };
  }, []);

  const handleLoginSuccess = async (user) => {
    const { token, ...safeUser } = user || {};
    if (token) {
      const { setAuthToken } = await import('./api');
      setAuthToken(token);
    }
    setCurrentUser(safeUser);
    localStorage.setItem('smartpark-user', JSON.stringify(safeUser));
    setAuthModalOpen(false);

    // Redirect appropriately based on role
    if (safeUser.role === 'admin') {
      setCurrentPage('admin');
    } else if (safeUser.role === 'owner') {
      setCurrentPage('owner-dashboard');
    } else {
      setCurrentPage('dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      const { api } = await import('./api');
      await api.logout();
    } catch (err) {
      console.error("Logout request failed:", err.message);
    }
    setCurrentUser(null);
    localStorage.removeItem('smartpark-user');
    setCurrentPage('dashboard');
  };

  const handleDeleteAccount = async () => {
    const { api } = await import('./api');
    await api.deleteAccount();
    setCurrentUser(null);
    localStorage.removeItem('smartpark-user');
    setCurrentPage('dashboard');
  };

  const toggleDark = () => setDarkMode(prev => !prev);

  const handleSelectPage = (page) => {
    setCurrentPage(page);
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  // Trigger login modal from landing page search
  const handleLandingGetStarted = (searchVal) => {
    setSearchPreFill(searchVal);
    setAuthMode('login');
    setAuthModalOpen(true);
  };

  // Determine active view to render
  const renderPage = () => {
    if (!currentUser) {
      return <LandingPage onLoginSuccess={handleLoginSuccess} />;
    }

    if (location.pathname.startsWith('/booking/')) {
      return (
        <Routes>
          <Route path="/booking/:parkingSiteId" element={<BookingPage currentUser={currentUser} />} />
        </Routes>
      );
    }

    if (currentPage === 'profile') {
      return (
        <ProfilePage
          currentUser={currentUser}
          onNavigatePage={handleSelectPage}
          onUserUpdate={async (updated) => {
            setCurrentUser(updated);
            localStorage.setItem('smartpark-user', JSON.stringify(updated));
            try {
              const { api } = await import('./api');
              const res = await api.updateUser(updated._id, {
                name: updated.name,
                phone: updated.phone,
                wallet: updated.wallet,
                vehicles: updated.vehicles
              });
              if (res.data) {
                setCurrentUser(res.data);
                localStorage.setItem('smartpark-user', JSON.stringify(res.data));
              }
            } catch (err) {
              console.error("Failed to sync profile coordinates to database:", err.message);
            }
          }}
          onDeleteAccount={handleDeleteAccount}
        />
      );
    }

    if (currentUser.role === 'admin') {
      return <AdminDashboard currentUser={currentUser} activeSection={currentPage} />;
    }

    if (currentUser.role === 'owner') {
      if (currentPage === 'owner-ai-monitoring') {
        return <AIMonitoringPage currentUser={currentUser} />;
      }
      if (currentPage === 'owner-ownership-verification') {
        return (
          <OwnershipVerificationPage
            currentUser={currentUser}
            onBackToProfile={() => handleSelectPage('profile')}
            onGoToGarages={() => handleSelectPage('owner-dashboard')}
          />
        );
      }
      if (currentPage === 'owner-account-details') {
        return (
          <OwnerAccountDetailsPage
            currentUser={currentUser}
            onBackToProfile={() => handleSelectPage('profile')}
            onOpenVerification={() => handleSelectPage('owner-ownership-verification')}
            onUserUpdate={async (updated) => {
              setCurrentUser(updated);
              localStorage.setItem('smartpark-user', JSON.stringify(updated));
              const { api } = await import('./api');
              const res = await api.updateUser(updated._id, {
                name: updated.name,
                phone: updated.phone,
                wallet: updated.wallet,
                vehicles: updated.vehicles
              });
              if (res.data) {
                setCurrentUser(res.data);
                localStorage.setItem('smartpark-user', JSON.stringify(res.data));
              }
            }}
          />
        );
      }
      const initialTab =
        currentPage === 'owner-pricing' ? 'pricing' : 'spaces';
      return (
        <OwnerDashboard
          currentUser={currentUser}
          initialTab={initialTab}
          onTabChange={(tab) => {
            if (tab === 'pricing') setCurrentPage('owner-pricing');
            else setCurrentPage('owner-dashboard');
          }}
        />
      );
    }

    switch (currentPage) {
      case 'history':
        return (
          <HistoryPage
            currentUser={currentUser}
            onGoToDashboard={() => setCurrentPage('dashboard')}
          />
        );
      case 'support':
        return <SupportPage />;
      default:
        return (
          <ParkerDashboard
            currentUser={currentUser}
            preFilledSearch={searchPreFill}
            clearPreFill={() => setSearchPreFill('')}
          />
        );
    }
  };

  const getPageTitle = () => {
    if (!currentUser) return 'PARKEASEAI';
    if (location.pathname.startsWith('/booking/')) return 'Confirm Parking Booking';
    if (currentPage === 'profile') return 'Profile & Wallet';
    if (currentUser.role === 'admin') {
      if (currentPage === 'admin-complaints') return 'Customer Complaints';
      if (currentPage === 'admin-ai') return 'AI Insights Engine';
      return 'Admin Console';
    }
    if (currentUser.role === 'owner') {
      if (currentPage === 'owner-ai-monitoring') return 'AI Monitoring';
      if (currentPage === 'owner-ownership-verification') return 'Ownership & Authorization Verification';
      if (currentPage === 'owner-account-details') return 'Account Details — Property Portfolio';
      if (currentPage === 'owner-pricing') return 'Pricing Grid';
      return 'Owner Workspace — Garages & Spots';
    }
    if (currentPage === 'history') return 'My Bookings';
    if (currentPage === 'support') return 'Chat Support';
    return 'Find Parking';
  };

  return (
    <div className={currentUser ? "sp-shell" : "dashboard-layout"}>
      {currentUser ? (
        <>
          <Sidebar
            currentUser={currentUser}
            currentPage={currentPage}
            setCurrentPage={handleSelectPage}
            isExpanded={sidebarExpanded}
            setIsExpanded={setSidebarExpanded}
            onLogout={handleLogout}
          />
          <div className={`sp-main-column ${sidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
            <Navbar
              currentUser={currentUser}
              currentPage={currentPage}
              setCurrentPage={handleSelectPage}
              onLogout={handleLogout}
              darkMode={darkMode}
              toggleDark={toggleDark}
              isSidebarExpanded={sidebarExpanded}
              toggleSidebar={() => setSidebarExpanded((prev) => !prev)}
              pageTitle={getPageTitle()}
            />
            <main className="sp-content">
              {renderPage()}
            </main>
          </div>
        </>
      ) : (
        <main style={{ width: '100%', minHeight: '100vh' }}>{renderPage()}</main>
      )}

      {/* Interactive Auth Overlay Modal */}
      {authModalOpen && (
        <div className="modal-overlay" onClick={() => setAuthModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <AuthPage
              initialMode={authMode}
              onLoginSuccess={handleLoginSuccess}
              onClose={() => setAuthModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Nav Bar (visible on parker dashboards when logged in) */}
      {currentUser && currentUser.role === 'parker' && (
        <div className="mobile-bottom-nav">
          <button
            className={`mobile-nav-btn${currentPage === 'dashboard' ? ' active' : ''}`}
            onClick={() => handleSelectPage('dashboard')}
          >
            🏠 <span>Explore</span>
          </button>
          <button
            className={`mobile-nav-btn${currentPage === 'history' ? ' active' : ''}`}
            onClick={() => handleSelectPage('history')}
          >
            📋 <span>Bookings</span>
          </button>

          {/* Floating Action Button to quickly jump to Search */}
          <button
            className="mobile-nav-fab"
            onClick={() => {
              handleSelectPage('dashboard');
              const searchInputEl = document.querySelector('.search-input');
              if (searchInputEl) searchInputEl.focus();
            }}
          >
            🔍
          </button>

          <button
            className={`mobile-nav-btn${currentPage === 'profile' ? ' active' : ''}`}
            onClick={() => handleSelectPage('profile')}
          >
            👤 <span>Profile</span>
          </button>
          <button
            className={`mobile-nav-btn${currentPage === 'support' ? ' active' : ''}`}
            onClick={() => handleSelectPage('support')}
          >
            💬 <span>Help</span>
          </button>
        </div>
      )}
    </div>
  );
}