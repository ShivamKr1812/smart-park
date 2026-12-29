import React from 'react';
import {
  LayoutDashboard,
  MapPin,
  CalendarCheck,
  MessageSquare,
  User,
  Landmark,
  Settings2,
  ShieldAlert,
  Cpu,
  LogOut,
  Car,
  Cctv,
  CarFront,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

function getInitials(name) {
  const clean = String(name || '').trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Sidebar({
  currentUser,
  currentPage,
  setCurrentPage,
  isExpanded,
  setIsExpanded,
  onLogout
}) {
  const role = currentUser?.role || 'parker';

  const navByRole = {
    parker: [
      { id: 'dashboard', label: 'Find Parking', icon: MapPin },
      { id: 'history', label: 'My Bookings', icon: CalendarCheck },
      { id: 'support', label: 'Chat Support', icon: MessageSquare },
      { id: 'profile', label: 'Profile & Wallet', icon: User }
    ],
    owner: [
      { id: 'owner-dashboard', label: 'Garages & Spots', icon: Landmark },
      { id: 'owner-pricing', label: 'Pricing Grid', icon: Settings2 },
      { id: 'owner-ai-monitoring', label: 'AI Monitoring', icon: Cctv },
      { id: 'owner-vehicle-management', label: 'Real-Time Vehicle Management', icon: CarFront },
      { id: 'profile', label: 'Profile & Wallet', icon: User }
    ],
    admin: [
      { id: 'admin', label: 'Admin Console', icon: LayoutDashboard },
      { id: 'admin-complaints', label: 'Complaints', icon: ShieldAlert },
      { id: 'admin-ai', label: 'AI Insights', icon: Cpu },
      { id: 'profile', label: 'Profile', icon: User }
    ]
  };

  const items = navByRole[role] || navByRole.parker;

  const roleSubtitle =
    role === 'admin'
      ? 'Admin Workspace'
      : role === 'owner'
      ? 'Owner Workspace'
      : 'Parker Portal';

  const userInitials = getInitials(currentUser?.name || currentUser?.email);

  return (
    <aside className={`sp-sidebar ${isExpanded ? 'expanded' : 'collapsed'}`}>
      {/* Brand Header + Collapse/Expand Toggle */}
      <div className="sp-sidebar-brand">
        <div className="sp-sidebar-brand-left">
          <div className="sp-sidebar-logo" title={!isExpanded ? 'PARKEASEAI' : undefined}>
            <Car size={22} />
          </div>
          {isExpanded && (
            <div className="sp-sidebar-brand-text">
              <span className="sp-sidebar-title">
                PARK<span style={{ color: '#f97316' }}>EASEAI</span>
              </span>
              <span className="sp-sidebar-subtitle">{roleSubtitle}</span>
            </div>
          )}
        </div>

        <div className="sp-sidebar-item-wrap">
          <button
            type="button"
            className="sp-sidebar-toggle"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
            title={isExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
          >
            {isExpanded ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>
          {!isExpanded && <span className="sp-sidebar-tooltip">Expand Sidebar</span>}
        </div>
      </div>

      {/* Section Label */}
      {isExpanded && <div className="sp-sidebar-section">Navigation</div>}

      {/* Nav Items */}
      <nav className="sp-sidebar-nav">
        {items.map((item) => {
          const Icon = item.icon;
          const isProfileChild =
            item.id === 'profile' &&
            (currentPage === 'owner-account-details' ||
              currentPage === 'owner-ownership-verification');
          const isActive = currentPage === item.id || isProfileChild;
          return (
            <div key={item.id} className="sp-sidebar-item-wrap">
              <button
                type="button"
                className={`sp-sidebar-item ${isActive ? 'active' : ''}`}
                onClick={() => setCurrentPage(item.id)}
                title={!isExpanded ? item.label : undefined}
              >
                <span className="sp-sidebar-icon">
                  <Icon size={18} />
                </span>
                {isExpanded && (
                  <span className="sp-sidebar-label">{item.label}</span>
                )}
              </button>
              {!isExpanded && (
                <span className="sp-sidebar-tooltip">{item.label}</span>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer: User Avatar + Sign Out + Copyright */}
      <div className="sp-sidebar-footer">
        <div className="sp-sidebar-item-wrap">
          <button
            type="button"
            className="sp-sidebar-user"
            onClick={() => setCurrentPage('profile')}
            title={!isExpanded ? currentUser?.name || 'Profile & Wallet' : undefined}
          >
            <span className="sp-sidebar-avatar">{userInitials}</span>
            {isExpanded && (
              <div className="sp-sidebar-user-meta">
                <span className="sp-sidebar-user-name">
                  {currentUser?.name || 'Account'}
                </span>
                <span className="sp-sidebar-user-role">{role}</span>
              </div>
            )}
          </button>
          {!isExpanded && (
            <span className="sp-sidebar-tooltip">
              {currentUser?.name ? `${currentUser.name} (${role})` : 'Profile & Wallet'}
            </span>
          )}
        </div>

        <div className="sp-sidebar-item-wrap">
          <button
            type="button"
            className="sp-sidebar-item sp-sidebar-logout"
            onClick={onLogout}
            title={!isExpanded ? 'Sign Out' : undefined}
          >
            <span className="sp-sidebar-icon">
              <LogOut size={18} />
            </span>
            {isExpanded && <span className="sp-sidebar-label">Sign Out</span>}
          </button>
          {!isExpanded && <span className="sp-sidebar-tooltip">Sign Out</span>}
        </div>

        {isExpanded && (
          <div className="sp-sidebar-copy">© 2026 PARKEASEAI. All Rights Reserved.</div>
        )}
      </div>
    </aside>
  );
}
