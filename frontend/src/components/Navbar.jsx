import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Camera,
  Eye,
  Home,
  BarChart3,
  LogOut,
  Store,
  Truck,
  UserCircle,
  WifiOff,
  QrCode,
} from 'lucide-react';
import { ROLE_LABELS } from '../api.js';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/scan', label: 'AI Scanner', icon: Camera },
  { to: '/marketplace', label: 'Marketplace', icon: Store },
  { to: '/logistics', label: 'Logistics', icon: Truck },
  { to: '/dashboard', label: 'Impact', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export default function Navbar({
  users,
  activeUser,
  onSwitchUser,
  isOnline,
  apiMode,
  entryMode,
  onSignOut,
  draftCount,
}) {
  const safeUsers = Array.isArray(users) ? users : [];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <img src="/icon.svg" alt="RETHINKR logo" className="brand-mark" />
            <span>
              RETHINKR
              <span className="brand-sub">Team TechZy • Innovision AP</span>
            </span>
          </NavLink>

          <nav className="nav-links" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                  {item.to === '/dashboard' && draftCount > 0 && (
                    <span className="badge badge-status-assigned">{draftCount}</span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="nav-actions">
            {!isOnline ? (
              <span className="offline-pill" title="Working offline — drafts saved locally">
                <WifiOff size={13} /> Offline
              </span>
            ) : apiMode === 'demo' ? (
              <span
                className="text-xs fw-700"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#5b21b6',
                  background: '#ede9fe',
                  padding: '0.24rem 0.6rem',
                  borderRadius: 999,
                }}
                title="Running standalone in your browser with full interactive AI scan, marketplace, logistics, and QR passports"
              >
                <span className="online-dot" style={{ background: '#7c3aed' }} /> Demo Mode
              </span>
            ) : (
              <span
                className="text-xs text-muted"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                title="Connected to RETHINKR backend"
              >
                <span className="online-dot" /> Live
              </span>
            )}

            {entryMode === 'viewer' && (
              <span
                className="text-xs fw-700 hide-mobile"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  color: '#065f46',
                  background: '#d1fae5',
                  padding: '0.24rem 0.58rem',
                  borderRadius: 999,
                }}
              >
                <Eye size={12} /> Viewer
              </span>
            )}

            {safeUsers.length > 0 && (
              <div className="role-switcher" title="Switch active demo role to test every user journey">
                <UserCircle size={15} color="#5b21b6" />
                <select
                  aria-label="Active demo user"
                  value={activeUser?.id || ''}
                  onChange={(e) => {
                    const selected = safeUsers.find((u) => String(u.id) === e.target.value);
                    if (selected) onSwitchUser(selected);
                  }}
                >
                  {safeUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({ROLE_LABELS[u.role] || u.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {onSignOut && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onSignOut}
                title={entryMode === 'viewer' ? 'Back to Login / Sign Up' : 'Sign Out'}
                aria-label={entryMode === 'viewer' ? 'Back to Login / Sign Up' : 'Sign Out'}
                style={{ padding: '0.36rem 0.55rem' }}
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{item.label === 'AI Scanner' ? 'Scan' : item.label === 'Marketplace' ? 'Market' : item.label}</span>
            </NavLink>
          );
        })}
        <NavLink
          to="/passport/RTK-2026-1001"
          className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        >
          <QrCode size={18} />
          <span>QR</span>
        </NavLink>
      </nav>
    </>
  );
}
