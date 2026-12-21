import React, { useEffect, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { AlertCircle, CheckCircle2, WifiOff } from 'lucide-react';
import { api, getApiMode } from './api.js';
import { getOfflineDrafts } from './utils/offlineQueue.js';
import Navbar from './components/Navbar.jsx';
import Home from './pages/Home.jsx';
import Scanner from './pages/Scanner.jsx';
import Marketplace from './pages/Marketplace.jsx';
import Logistics from './pages/Logistics.jsx';
import Passport from './pages/Passport.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Profile from './pages/Profile.jsx';
import WelcomeAuth from './pages/WelcomeAuth.jsx';
import LanguageSelect from './pages/LanguageSelect.jsx';
import RethinkrChatbot from './components/RethinkrChatbot.jsx';
import { useLanguage } from './i18n/LanguageContext.jsx';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error) {
    console.error('RETHINKR UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page-container" style={{ maxWidth: 640, paddingTop: '3rem' }}>
          <div className="card stack-md" style={{ textAlign: 'center' }}>
            <h2>Something went wrong</h2>
            <p className="text-sm text-muted">{this.state.message}</p>
            <div className="row-wrap" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload App
              </button>
              <a href="/" className="btn btn-secondary">
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ENTRY_MODE_KEY = 'rethinkr_entry_mode_v1';

export default function App() {
  const { language, resetLanguage, t } = useLanguage();
  const [users, setUsers] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [entryMode, setEntryMode] = useState(() => {
    try {
      const saved = localStorage.getItem(ENTRY_MODE_KEY);
      return saved === 'user' || saved === 'viewer' ? saved : null;
    } catch {
      return null;
    }
  });
  const [apiError, setApiError] = useState('');
  const [apiMode, setApiMode] = useState(getApiMode());
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [draftCount, setDraftCount] = useState(getOfflineDrafts().length);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    window.clearTimeout(window.__rtkToastTimer);
    window.__rtkToastTimer = window.setTimeout(() => setToast(null), 4000);
  };

  const loadUsers = async (selectUser = null) => {
    try {
      const list = await api.getUsers();
      if (!Array.isArray(list)) {
        throw new Error('Unexpected response format from /api/users (expected an array).');
      }
      setApiError('');
      setUsers(list);
      if (selectUser && typeof selectUser === 'object') {
        setActiveUser(selectUser);
        localStorage.setItem('rethinkr_active_user_id', String(selectUser.id));
        return;
      }
      const savedId = localStorage.getItem('rethinkr_active_user_id');
      const found = list.find((u) => String(u.id) === savedId);
      setActiveUser(found || list[0] || null);
    } catch (err) {
      setUsers([]);
      setApiError(
        err?.message || 'Unable to reach the RETHINKR backend API. Check VITE_API_URL in your deployment settings.'
      );
    }
  };

  useEffect(() => {
    loadUsers();
    const goOnline = () => {
      setIsOnline(true);
      loadUsers();
      showToast('Back online! You can sync any saved offline drafts from the Impact Dashboard.', 'success');
    };
    const goOffline = () => setIsOnline(false);
    const updateDrafts = () => setDraftCount(getOfflineDrafts().length);
    const updateApiMode = (e) => setApiMode(e?.detail || getApiMode());

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('rethinkr-drafts-changed', updateDrafts);
    window.addEventListener('rethinkr-api-mode', updateApiMode);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('rethinkr-drafts-changed', updateDrafts);
      window.removeEventListener('rethinkr-api-mode', updateApiMode);
    };
  }, []);

  const handleSwitchUser = (user) => {
    setActiveUser(user);
    localStorage.setItem('rethinkr_active_user_id', String(user.id));
  };

  const handleAuthenticated = async (user, action = 'login') => {
    await loadUsers(user);
    setEntryMode('user');
    try {
      localStorage.setItem(ENTRY_MODE_KEY, 'user');
    } catch {
      // Ignore storage restrictions
    }
    showToast(
      action === 'signup'
        ? `Account created! Welcome to RETHINKR, ${user.name}.`
        : `Welcome back, ${user.name}!`,
      'success'
    );
  };

  const handleEnterAsViewer = () => {
    setEntryMode('viewer');
    try {
      localStorage.setItem(ENTRY_MODE_KEY, 'viewer');
    } catch {
      // Ignore storage restrictions
    }
    showToast('Entered RETHINKR as a Viewer — explore everything freely!', 'info');
  };

  const handleSignOut = () => {
    setEntryMode(null);
    resetLanguage();
    try {
      localStorage.removeItem(ENTRY_MODE_KEY);
    } catch {
      // Ignore storage restrictions
    }
  };

  if (!entryMode) {
    return (
      <ErrorBoundary>
        <WelcomeAuth
          users={users}
          onAuthenticated={handleAuthenticated}
          onEnterAsViewer={handleEnterAsViewer}
          showToast={showToast}
        />
        {toast && (
          <div className={`toast ${toast.type}`} role="status">
            {toast.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
            <span>{toast.message}</span>
          </div>
        )}
      </ErrorBoundary>
    );
  }

  // Step 2: Immediately after Sign In, Sign Up, or Open as Viewer -> ask preferred language
  if (!language) {
    return (
      <ErrorBoundary>
        <LanguageSelect
          userLabel={entryMode === 'user' ? activeUser?.name : null}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="app-shell">
        <Navbar
          users={users}
          activeUser={activeUser}
          onSwitchUser={handleSwitchUser}
          isOnline={isOnline}
          apiMode={apiMode}
          entryMode={entryMode}
          onSignOut={handleSignOut}
          draftCount={draftCount}
        />

        {!isOnline && (
          <div className="banner-offline">
            <WifiOff size={15} />
            <span>{t('common.offlineBanner')}</span>
          </div>
        )}

        {isOnline && apiError && (
          <div className="banner-offline" role="alert">
            <AlertCircle size={15} />
            <span>{apiError}</span>
          </div>
        )}

        <main className="page-container">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route
              path="/scan"
              element={
                <Scanner
                  activeUser={activeUser}
                  isOnline={isOnline}
                  showToast={showToast}
                  onDraftSaved={() => setDraftCount(getOfflineDrafts().length)}
                />
              }
            />
            <Route
              path="/marketplace"
              element={<Marketplace activeUser={activeUser} showToast={showToast} />}
            />
            <Route
              path="/logistics"
              element={<Logistics users={users} activeUser={activeUser} showToast={showToast} />}
            />
            <Route path="/passport" element={<Passport showToast={showToast} />} />
            <Route path="/passport/:batchCode" element={<Passport showToast={showToast} />} />
            <Route
              path="/dashboard"
              element={
                <Dashboard
                  isOnline={isOnline}
                  showToast={showToast}
                  onDraftsChanged={() => setDraftCount(getOfflineDrafts().length)}
                />
              }
            />
            <Route
              path="/profile"
              element={
                <Profile
                  users={users}
                  activeUser={activeUser}
                  onUserCreated={(user) => loadUsers(user)}
                  onSwitchUser={handleSwitchUser}
                  showToast={showToast}
                />
              }
            />
            <Route path="*" element={<Home />} />
          </Routes>
        </main>

        <footer className="footer">
          <div className="footer-inner">
            <span>{t('common.footerText')}</span>
            <div className="row-wrap">
              <Link to="/passport/RTK-2026-1001" className="text-muted">{t('common.samplePassport')}</Link>
              <Link to="/dashboard" className="text-muted">{t('nav.impact')}</Link>
              <Link to="/profile" className="text-muted">{t('common.rolesLink')}</Link>
            </div>
          </div>
        </footer>

        {toast && (
          <div className={`toast ${toast.type}`} role="status">
            {toast.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
            <span>{toast.message}</span>
          </div>
        )}

        <RethinkrChatbot />
      </div>
    </ErrorBoundary>
  );
}
