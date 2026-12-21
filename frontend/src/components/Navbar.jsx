import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Camera,
  Eye,
  Globe2,
  Home,
  BarChart3,
  LogOut,
  Store,
  Truck,
  UserCircle,
  WifiOff,
  QrCode,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.home', shortKey: 'nav.home', icon: Home },
  { to: '/scan', labelKey: 'nav.scan', shortKey: 'nav.scanShort', icon: Camera },
  { to: '/marketplace', labelKey: 'nav.marketplace', shortKey: 'nav.marketShort', icon: Store },
  { to: '/logistics', labelKey: 'nav.logistics', shortKey: 'nav.logistics', icon: Truck },
  { to: '/dashboard', labelKey: 'nav.impact', shortKey: 'nav.impact', icon: BarChart3 },
  { to: '/profile', labelKey: 'nav.profile', shortKey: 'nav.profile', icon: UserCircle },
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
  const { activeLanguage, setLanguage, options, t, roleLabel } = useLanguage();
  const safeUsers = Array.isArray(users) ? users : [];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <img src="/icon.svg" alt="RETHINKR logo" className="brand-mark" />
            <span>
              RETHINKR
              <span className="brand-sub">{t('common.brandSub')}</span>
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
                  <span>{t(item.labelKey)}</span>
                  {item.to === '/dashboard' && draftCount > 0 && (
                    <span className="badge badge-status-assigned">{draftCount}</span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="nav-actions">
            {!isOnline ? (
              <span className="offline-pill" title={t('common.offline')}>
                <WifiOff size={13} /> {t('common.offline')}
              </span>
            ) : apiMode === 'demo' ? (
              <span
                className="text-xs fw-700 hide-mobile"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#5b21b6',
                  background: '#ede9fe',
                  padding: '0.24rem 0.6rem',
                  borderRadius: 999,
                }}
              >
                <span className="online-dot" style={{ background: '#7c3aed' }} /> {t('common.demoMode')}
              </span>
            ) : (
              <span
                className="text-xs text-muted hide-mobile"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <span className="online-dot" /> {t('common.live')}
              </span>
            )}

            {/* Quick Language Switcher (English / Telugu / Hindi only) */}
            <div className="lang-switcher-pill" title={t('common.changeLanguage')}>
              <Globe2 size={13} color="#5b21b6" />
              <select
                aria-label={t('common.changeLanguage')}
                value={activeLanguage}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {options.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>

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
                <Eye size={12} /> {t('common.viewer')}
              </span>
            )}

            {safeUsers.length > 0 && (
              <div className="role-switcher hide-mobile" title={t('common.activeDemoUser')}>
                <UserCircle size={15} color="#5b21b6" />
                <select
                  aria-label={t('common.activeDemoUser')}
                  value={activeUser?.id || ''}
                  onChange={(e) => {
                    const selected = safeUsers.find((u) => String(u.id) === e.target.value);
                    if (selected) onSwitchUser(selected);
                  }}
                >
                  {safeUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({roleLabel(u.role)})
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
                title={entryMode === 'viewer' ? t('common.backToLogin') : t('common.signOut')}
                aria-label={entryMode === 'viewer' ? t('common.backToLogin') : t('common.signOut')}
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
              <span>{t(item.shortKey)}</span>
            </NavLink>
          );
        })}
        <NavLink
          to="/passport/RTK-2026-1001"
          className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        >
          <QrCode size={18} />
          <span>{t('nav.qrShort')}</span>
        </NavLink>
      </nav>
    </>
  );
}
