import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  LogIn,
  QrCode,
  Recycle,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { api, ROLE_LABELS } from '../api.js';

const ROLES = ['household', 'shop', 'shg', 'collector', 'recycler', 'buyer', 'municipality'];

function normalizeDigits(str) {
  return String(str || '').replace(/\D/g, '');
}

export default function WelcomeAuth({
  users,
  onAuthenticated,
  onEnterAsViewer,
  showToast,
}) {
  const [tab, setTab] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('household');
  const [location, setLocation] = useState('Kakinada, AP');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const safeUsers = Array.isArray(users) ? users : [];
  const demoUsers = (() => {
    const household = safeUsers.find((u) => u.email === 'indu@rethinkr.local') || safeUsers.find((u) => u.role === 'household');
    const recycler = safeUsers.find((u) => u.email === 'ops@godavarirecyclers.local') || safeUsers.find((u) => u.role === 'recycler');
    const picked = [household, recycler].filter(Boolean);
    const unique = picked.filter((u, idx, arr) => arr.findIndex((x) => x.id === u.id) === idx);
    if (unique.length >= 2) return unique.slice(0, 2);
    for (const u of safeUsers) {
      if (unique.length >= 2) break;
      if (!unique.some((x) => x.id === u.id)) unique.push(u);
    }
    return unique;
  })();

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    const raw = identifier.trim();
    if (!raw) {
      setError('Enter your registered email or phone number, or click "Open as Viewer" below.');
      return;
    }

    const lower = raw.toLowerCase();
    const digits = normalizeDigits(raw);

    const matched = safeUsers.find((u) => {
      const uEmail = String(u.email || '').trim().toLowerCase();
      const uDigits = normalizeDigits(u.phone);
      if (uEmail && uEmail === lower) return true;
      if (digits.length >= 6 && uDigits && uDigits.endsWith(digits.slice(-10))) return true;
      return false;
    });

    if (!matched) {
      setError('No account found with that email or phone number. Try Sign Up or click "Open as Viewer".');
      return;
    }

    onAuthenticated?.(matched, 'login');
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanLoc = location.trim() || 'Kakinada, AP';

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      setError('Please enter an email ID or phone number — or skip using "Open as Viewer".');
      return;
    }

    const phoneDigits = normalizeDigits(cleanPhone);
    const emailForApi = cleanEmail || `${phoneDigits || Date.now()}@phone.rethinkr.local`;

    setBusy(true);
    try {
      const res = await api.createUser({
        name: cleanName,
        email: emailForApi,
        phone: cleanPhone,
        role,
        location: cleanLoc,
        organization: '',
        accepted_materials: ['buyer', 'recycler', 'collector', 'municipality'].includes(role)
          ? 'PET,HDPE,PP,LDPE'
          : '',
      });
      if (!res?.user) {
        throw new Error('Could not complete sign up. Please try again.');
      }
      onAuthenticated?.(res.user, res.existing ? 'login' : 'signup');
    } catch (err) {
      const msg = err?.message || 'Sign up failed. Please try again.';
      setError(msg);
      showToast?.(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        {/* Left: Brand & Value Highlights */}
        <section className="auth-brand-panel">
          <div className="auth-brand-top">
            <img src="/icon.svg" alt="RETHINKR logo" className="auth-logo" />
            <div>
              <span className="auth-brand-name">RETHINKR</span>
              <span className="auth-brand-sub">Team TechZy • Innovision AP 2026</span>
            </div>
          </div>

          <span className="auth-eyebrow">
            <Sparkles size={13} /> Smart Governance, Cities &amp; Infrastructure
          </span>

          <h1>
            Transform Plastic Waste into an{' '}
            <span style={{ color: '#c4b5fd' }}>Identifiable &amp; Valuable</span> Resource.
          </h1>

          <p className="auth-lead">
            Scan plastic waste with AI, estimate fair market value in ₹, connect with verified
            buyers &amp; collectors, and trace every batch with a QR Plastic Impact Passport.
          </p>

          <div className="auth-highlights">
            <div className="auth-highlight-item">
              <Recycle size={18} color="#6ee7b7" />
              <div>
                <strong>AI Scanner &amp; ₹ Estimator</strong>
                <span>PET, HDPE, PP, LDPE, PVC &amp; PS with circular reuse ideas.</span>
              </div>
            </div>
            <div className="auth-highlight-item">
              <QrCode size={18} color="#c4b5fd" />
              <div>
                <strong>QR Plastic Impact Passport</strong>
                <span>Full traceability from household pickup to recycling.</span>
              </div>
            </div>
            <div className="auth-highlight-item">
              <ShieldCheck size={18} color="#6ee7b7" />
              <div>
                <strong>Verified Impact Integrity</strong>
                <span>Processed totals update only after recycler confirmation.</span>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Sign In / Sign Up / Open as Viewer */}
        <section className="auth-card">
          <div className="auth-card-head">
            <h2>Welcome to RETHINKR</h2>
            <p className="text-sm text-muted" style={{ margin: '0.25rem 0 0' }}>
              Log in, create an account, or jump straight in as a viewer without email or phone.
            </p>
          </div>

          {/* Primary instant bypass */}
          <button
            type="button"
            className="btn btn-emerald auth-viewer-btn"
            onClick={onEnterAsViewer}
          >
            <Eye size={18} />
            <span>Open as Viewer (Skip Sign In)</span>
            <ArrowRight size={16} />
          </button>

          <div className="auth-divider">
            <span>or continue with your account</span>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
              onClick={() => {
                setTab('login');
                setError('');
              }}
            >
              <LogIn size={15} /> Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'signup'}
              className={`auth-tab ${tab === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setTab('signup');
                setError('');
              }}
            >
              <UserPlus size={15} /> Sign Up
            </button>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          {tab === 'login' ? (
            <form className="form-grid" onSubmit={handleLogin}>
              <div className="field">
                <label htmlFor="auth-identifier">Email ID or Phone Number</label>
                <input
                  id="auth-identifier"
                  type="text"
                  placeholder="e.g., indu@rethinkr.local or 6281433584"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                <LogIn size={16} /> Log In to RETHINKR
              </button>

              {demoUsers.length > 0 && (
                <div className="auth-demo-box">
                  <span className="text-xs fw-700 text-muted">Demo Test Accounts (1-tap):</span>
                  <div className="auth-demo-grid">
                    {demoUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        className="auth-demo-chip"
                        onClick={() => onAuthenticated?.(u, 'login')}
                      >
                        <strong>{u.name.split(' ')[0]}</strong>
                        <span>{ROLE_LABELS[u.role] || u.role}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form className="form-grid" onSubmit={handleSignUp}>
              <div className="field">
                <label htmlFor="signup-name">Full Name</label>
                <input
                  id="signup-name"
                  type="text"
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="signup-email">Email ID (optional if phone given)</label>
                  <input
                    id="signup-email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="signup-phone">Phone / WhatsApp (optional if email given)</label>
                  <input
                    id="signup-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="signup-role">Your Role</label>
                  <select id="signup-role" value={role} onChange={(e) => setRole(e.target.value)}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="signup-location">Village / City</label>
                  <input
                    id="signup-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={busy} style={{ width: '100%' }}>
                <UserPlus size={16} /> {busy ? 'Creating Account...' : 'Create Account & Enter'}
              </button>
            </form>
          )}

          <p className="text-xs text-muted" style={{ textAlign: 'center', margin: '0.2rem 0 0' }}>
            Viewer access lets you explore everything instantly — zero email or phone needed.
          </p>
        </section>
      </div>
    </div>
  );
}
