import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Droplets,
  QrCode,
  Recycle,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  WifiOff,
} from 'lucide-react';
import { api, formatINR } from '../api.js';
import { useLanguage } from '../i18n/LanguageContext.jsx';

export default function Home() {
  const { t } = useLanguage();
  const [impact, setImpact] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.getImpact().then(setImpact).catch(() => {});
    api.health().then(setHealth).catch(() => {});
  }, []);

  const summary = impact?.summary;
  const features = t('home.features');
  const steps = t('home.steps');

  return (
    <div className="stack-lg">
      <section className="hero">
        <div>
          <span className="hero-eyebrow">
            <Sparkles size={14} /> {t('home.eyebrow')}
          </span>
          <h1>
            {t('home.heroTitlePrefix')}{' '}
            <span className="hero-accent">{t('home.heroTitleAccent')}</span>{' '}
            {t('home.heroTitleSuffix')}
          </h1>
          <p className="hero-lead">{t('home.heroLead')}</p>
          <div className="hero-ctas">
            <Link to="/scan" className="btn btn-primary">
              <Camera size={18} /> {t('home.ctaScan')}
            </Link>
            <Link to="/marketplace" className="btn btn-dark">
              <Store size={18} /> {t('home.ctaMarket')}
            </Link>
            <Link to="/passport/RTK-2026-1001" className="btn btn-secondary">
              <QrCode size={18} /> {t('home.ctaPassport')}
            </Link>
          </div>
        </div>

        <aside className="hero-stats-card">
          <div className="row-between">
            <span className="text-sm fw-700" style={{ color: '#c4b5fd' }}>
              {t('home.snapshotTitle')}
            </span>
            <span className="badge" style={{ background: 'rgba(16,185,129,0.2)', color: '#6ee7b7' }}>
              <ShieldCheck size={12} /> {t('home.recyclerConfirmed')}
            </span>
          </div>
          <div className="hero-stat-grid">
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? `${summary.verified_recycled_kg} ${t('common.kg')}` : '—'}</div>
              <div className="hero-stat-label">{t('home.statRecycled')}</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? formatINR(summary.verified_earnings_inr) : '—'}</div>
              <div className="hero-stat-label">{t('home.statEarnings')}</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? `${summary.verified_co2_saved_kg} ${t('common.kg')}` : '—'}</div>
              <div className="hero-stat-label">{t('home.statCo2')}</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? `${summary.in_progress_kg} ${t('common.kg')}` : '—'}</div>
              <div className="hero-stat-label">{t('home.statPipeline')}</div>
            </div>
          </div>
          <p className="text-xs" style={{ color: '#c4b5fd', margin: '0.9rem 0 0' }}>
            {t('home.snapshotNote')}
          </p>
        </aside>
      </section>

      {/* 6 Core Features */}
      <section>
        <div className="row-between mb-2">
          <div>
            <h2>{t('home.featuresTitle')}</h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              {t('home.featuresSubtitle')}
            </p>
          </div>
          <Link to="/scan" className="btn btn-ghost btn-sm">
            {t('home.tryScanner')} <ArrowRight size={15} />
          </Link>
        </div>
        <div className="grid-3">
          {(Array.isArray(features) ? features : []).map((f) => (
            <div key={f.num} className="card">
              <div className="feature-head">
                <span className="feature-num">{f.num}</span>
                <h3>{f.title}</h3>
              </div>
              <p className="text-sm text-muted" style={{ margin: 0 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 8-Step Flow */}
      <section className="card">
        <div className="row-between mb-2">
          <h2>{t('home.stepsTitle')}</h2>
          <Link to="/dashboard" className="btn btn-secondary btn-sm">
            {t('home.openDashboard')}
          </Link>
        </div>
        <div className="grid-4">
          {(Array.isArray(steps) ? steps : []).map(([title, desc]) => (
            <div key={title} className="card card-lavender step-card">
              <h4>{title}</h4>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Story + Architecture/Offline Status */}
      <section className="grid-2">
        <div className="card card-dark">
          <div className="row-wrap mb-1">
            <Droplets size={20} color="#6ee7b7" />
            <h3>{t('home.storyTitle')}</h3>
          </div>
          <p className="text-sm" style={{ color: '#e9e5f9', margin: '0.5rem 0 0.75rem' }}>
            {t('home.storyBody')}
          </p>
          <p className="text-sm" style={{ color: '#c4b5fd', fontStyle: 'italic', margin: 0 }}>
            {t('home.storyQuote')}
          </p>
        </div>

        <div className="card">
          <div className="row-wrap mb-1">
            <WifiOff size={18} color="#7c3aed" />
            <h3>{t('home.techTitle')}</h3>
          </div>
          <ul className="text-sm text-muted" style={{ paddingLeft: '1.1rem', margin: '0.4rem 0 0.85rem' }}>
            <li><strong>{t('home.techBullet1Label')}</strong> {t('home.techBullet1')}</li>
            <li><strong>{t('home.techBullet2Label')}</strong> {t('home.techBullet2')}</li>
            <li><strong>{t('home.techAiLabel')}</strong> {health?.integrations?.gemini_api || t('home.checking')}</li>
            <li><strong>{t('home.techCircularLabel')}</strong> {health?.integrations?.watsonx_ai || t('home.checking')}</li>
            <li><strong>{t('home.techDbLabel')}</strong> {health?.integrations?.database || t('home.checking')}</li>
          </ul>
          <div className="row-wrap">
            <span className="badge badge-status-verified">
              <CheckCircle2 size={12} /> {health?.mode === 'browser-demo' ? t('home.badgeDemo') : t('home.badgeFullstack')}
            </span>
            <span className="badge badge-hdpe"><Recycle size={12} /> {t('home.badgeQr')}</span>
            <span className="badge badge-pp"><Truck size={12} /> {t('home.badgeRoles')}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
