import React from 'react';
import {
  LayoutDashboard,
  MapPin,
  CalendarCheck,
  MessageSquare,
  User,
  Landmark,
  Settings2,
  QrCode,
  ShieldAlert,
  Cpu,
  LogOut,
  Car
} from 'lucide-react';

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
      { id: 'owner-scanner', label: 'QR Scanner', icon: QrCode },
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

  return (
    <aside className={`sp-sidebar ${isExpanded ? 'expanded' : 'collapsed'}`}>
      {/* Brand Header */}
      <div className="sp-sidebar-brand">
        <div className="sp-sidebar-logo">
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

      {/* Section Label */}
      {isExpanded && <div className="sp-sidebar-section">Navigation</div>}

      {/* Nav Items */}
      <nav className="sp-sidebar-nav">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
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

      {/* Footer */}
      <div className="sp-sidebar-footer">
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
        {isExpanded && (
          <div className="sp-sidebar-copy">© 2026 PARKEASEAI. All Rights Reserved.</div>
        )}
      </div>
    </aside>
  );
}
