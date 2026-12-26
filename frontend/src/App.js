import React, { useState, useEffect } from 'react';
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

export default function App() {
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
  const [sidebarExpanded, setSidebarExpanded] = useState(true);

  // Apply dark mode to the HTML root element and persist
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('smartpark-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    localStorage.setItem('smartpark-user', JSON.stringify(user));
    setAuthModalOpen(false);

    // Redirect appropriately based on role
    if (user.role === 'admin') {
      setCurrentPage('admin');
    } else if (user.role === 'owner') {
      setCurrentPage('owner-dashboard');
    } else {
      setCurrentPage('dashboard');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('smartpark-user');
    setCurrentPage('dashboard');
  };

  const toggleDark = () => setDarkMode(prev => !prev);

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

    if (currentPage === 'profile') {
      return (
        <ProfilePage
          currentUser={currentUser}
          onUserUpdate={async (updated) => {
            setCurrentUser(updated);
            localStorage.setItem('smartpark-user', JSON.stringify(updated));
            try {
              const { api } = await import('./api');
              await api.updateUser(updated._id, {
                name: updated.name,
                phone: updated.phone,
                wallet: updated.wallet,
                vehicles: updated.vehicles
              });
            } catch (err) {
              console.error("Failed to sync profile coordinates to database:", err.message);
            }
          }}
        />
      );
    }

    if (currentUser.role === 'admin') {
      return <AdminDashboard currentUser={currentUser} activeSection={currentPage} />;
    }

    if (currentUser.role === 'owner') {
      const initialTab =
        currentPage === 'owner-pricing'
          ? 'pricing'
          : currentPage === 'owner-scanner'
          ? 'scanner'
          : 'spaces';
      return (
        <OwnerDashboard
          currentUser={currentUser}
          initialTab={initialTab}
          onTabChange={(tab) => {
            if (tab === 'pricing') setCurrentPage('owner-pricing');
            else if (tab === 'scanner') setCurrentPage('owner-scanner');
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
    if (currentPage === 'profile') return 'Profile & Wallet';
    if (currentUser.role === 'admin') {
      if (currentPage === 'admin-complaints') return 'Customer Complaints';
      if (currentPage === 'admin-ai') return 'AI Insights Engine';
      return 'Admin Console';
    }
    if (currentUser.role === 'owner') {
      if (currentPage === 'owner-pricing') return 'Pricing Grid';
      if (currentPage === 'owner-scanner') return 'QR Scanner Simulator';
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
            setCurrentPage={setCurrentPage}
            isExpanded={sidebarExpanded}
            setIsExpanded={setSidebarExpanded}
            onLogout={handleLogout}
          />
          <div className={`sp-main-column ${sidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
            <Navbar
              currentUser={currentUser}
              currentPage={currentPage}
              setCurrentPage={setCurrentPage}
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
            onClick={() => setCurrentPage('dashboard')}
          >
            🏠 <span>Explore</span>
          </button>
          <button
            className={`mobile-nav-btn${currentPage === 'history' ? ' active' : ''}`}
            onClick={() => setCurrentPage('history')}
          >
            📋 <span>Bookings</span>
          </button>

          {/* Floating Action Button to quickly jump to Search */}
          <button
            className="mobile-nav-fab"
            onClick={() => {
              setCurrentPage('dashboard');
              const searchInputEl = document.querySelector('.search-input');
              if (searchInputEl) searchInputEl.focus();
            }}
          >
            🔍
          </button>

          <button
            className={`mobile-nav-btn${currentPage === 'profile' ? ' active' : ''}`}
            onClick={() => setCurrentPage('profile')}
          >
            👤 <span>Profile</span>
          </button>
          <button
            className={`mobile-nav-btn${currentPage === 'support' ? ' active' : ''}`}
            onClick={() => setCurrentPage('support')}
          >
            💬 <span>Help</span>
          </button>
        </div>
      )}
    </div>
  );
}