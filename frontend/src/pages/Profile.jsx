import React, { useState } from 'react';
import { CheckCircle2, UserPlus, Users } from 'lucide-react';
import { api } from '../api.js';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const ROLES = ['household', 'shop', 'shg', 'collector', 'recycler', 'buyer', 'municipality'];

export default function Profile({ users, activeUser, onUserCreated, onSwitchUser, showToast }) {
  const { t, roleLabel } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('household');
  const [location, setLocation] = useState('Kakinada, AP');
  const [organization, setOrganization] = useState('');
  const [acceptedMaterials, setAcceptedMaterials] = useState('PET,HDPE,PP');
  const [saving, setSaving] = useState(false);

  const handleRegister = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.createUser({
        name,
        email,
        phone,
        role,
        location,
        organization,
        accepted_materials: ['buyer', 'recycler', 'collector', 'municipality'].includes(role)
          ? acceptedMaterials
          : '',
      });
      if (!res?.user) {
        throw new Error('Unexpected response from registration API.');
      }
      await onUserCreated?.(res.user);
      showToast(`${res.user.name} (${roleLabel(res.user.role)}) ✓`, 'success');
      setName('');
      setEmail('');
      setPhone('');
      setOrganization('');
    } catch (err) {
      showToast(err.message || 'Could not register user.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const safeUsers = Array.isArray(users) ? users : [];

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>{t('profile.title')}</h1>
          <p className="page-subtitle">{t('profile.subtitle')}</p>
        </div>
      </div>

      <div className="split-layout">
        <form className="card form-grid" onSubmit={handleRegister}>
          <div className="row-wrap">
            <UserPlus size={20} color="#7c3aed" />
            <h3>{t('profile.createTitle')}</h3>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="reg-name">{t('profile.fullName')}</label>
              <input id="reg-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder={t('profile.namePlaceholder')} />
            </div>
            <div className="field">
              <label htmlFor="reg-email">{t('profile.emailId')}</label>
              <input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="reg-role">{t('profile.role')}</label>
              <select id="reg-role" value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{roleLabel(r)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="reg-phone">{t('profile.phone')}</label>
              <input id="reg-phone" type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="reg-loc">{t('profile.location')}</label>
              <input id="reg-loc" type="text" required value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="reg-org">{t('profile.org')}</label>
              <input id="reg-org" type="text" value={organization} onChange={(e) => setOrganization(e.target.value)} />
            </div>
          </div>

          {['buyer', 'recycler', 'collector', 'municipality'].includes(role) && (
            <div className="field">
              <label htmlFor="reg-materials">{t('profile.acceptedPlastics')}</label>
              <input
                id="reg-materials"
                type="text"
                value={acceptedMaterials}
                onChange={(e) => setAcceptedMaterials(e.target.value)}
                placeholder="PET,HDPE,PP,LDPE"
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? t('profile.registering') : t('profile.registerBtn')}
          </button>
        </form>

        <div className="card stack-sm">
          <div className="row-wrap mb-1">
            <Users size={20} color="#7c3aed" />
            <h3>{t('profile.accountsTitle')} ({safeUsers.length})</h3>
          </div>
          {safeUsers.map((u) => {
            const isActive = activeUser?.id === u.id;
            return (
              <div
                key={u.id}
                className={`card ${isActive ? 'card-lavender' : ''}`}
                style={{ padding: '0.75rem 0.9rem', boxShadow: 'none' }}
              >
                <div className="row-between">
                  <div>
                    <strong className="text-sm">{u.name}</strong>{' '}
                    <span className="badge badge-hdpe" style={{ marginLeft: 4 }}>
                      {roleLabel(u.role)}
                    </span>
                    <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                      {u.location} • {u.email}
                    </div>
                  </div>
                  {isActive ? (
                    <span className="badge badge-status-verified">
                      <CheckCircle2 size={12} /> {t('profile.active')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        onSwitchUser(u);
                        showToast(`${u.name} (${roleLabel(u.role)})`, 'success');
                      }}
                    >
                      {t('profile.useRole')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
