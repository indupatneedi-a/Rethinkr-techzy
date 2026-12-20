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

const FEATURES = [
  { num: 1, title: 'AI Plastic Scanner', desc: 'Upload or snap plastic photos to identify probable resin types like PET, HDPE, PP, LDPE, PVC, or PS.' },
  { num: 2, title: 'Quality & Value Estimator', desc: 'Assesses visible condition and combines weight with indicative Indian market rates in ₹.' },
  { num: 3, title: 'Circular Product Ideas', desc: 'Suggests recycling, reuse, and upcycling options (IBM watsonx.ai-ready modular engine).' },
  { num: 4, title: 'Smart Buyer Marketplace', desc: 'Connects households, shops, SHGs, and collectors with buyers & recyclers submitting real offers.' },
  { num: 5, title: 'Collection & Logistics', desc: 'Coordinates collector pickup or drop-off with clear stage updates through delivery.' },
  { num: 6, title: 'QR Plastic Impact Passport', desc: 'Every batch gets a unique scannable QR code tracing it from listing to verified recycling.' },
];

const STEPS = [
  ['1. Register by Role', 'Household, shop, SHG, waste collector, buyer, or recycler.'],
  ['2. Scan Plastic', 'Capture a compressed photo; AI identifies resin category.'],
  ['3. Estimate Value', 'Assess condition & enter weight (kg) for ₹ market range.'],
  ['4. Circular Options', 'See recycling, reuse, and upcycling opportunities.'],
  ['5. List & Receive Offers', 'Smart buyer matching & competitive offer bidding.'],
  ['6. Pickup & Delivery', 'Coordinate registered collectors or direct drop-off.'],
  ['7. QR Impact Passport', 'Track every handoff transparently with a batch QR tag.'],
  ['8. Verified Impact', 'Counted as recycled only after recycler confirmation.'],
];

export default function Home() {
  const [impact, setImpact] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.getImpact().then(setImpact).catch(() => {});
    api.health().then(setHealth).catch(() => {});
  }, []);

  const summary = impact?.summary;

  return (
    <div className="stack-lg">
      <section className="hero">
        <div>
          <span className="hero-eyebrow">
            <Sparkles size={14} /> Innovision AP 2026 • Smart Governance, Cities &amp; Infrastructure
          </span>
          <h1>
            Transform Plastic Waste into an{' '}
            <span className="hero-accent">Identifiable, Valuable</span> &amp; Reusable Resource.
          </h1>
          <p className="hero-lead">
            RETHINKR combines AI plastic identification, ₹ value estimation, circular recommendations,
            an offer-based buyer marketplace, and a QR-based Plastic Impact Passport — built for
            households, shops, SHGs, collectors, and recyclers even on low-bandwidth connections.
          </p>
          <div className="hero-ctas">
            <Link to="/scan" className="btn btn-primary">
              <Camera size={18} /> Scan Plastic Waste
            </Link>
            <Link to="/marketplace" className="btn btn-dark">
              <Store size={18} /> Browse Marketplace
            </Link>
            <Link to="/passport/RTK-2026-1001" className="btn btn-secondary">
              <QrCode size={18} /> View Sample QR Passport
            </Link>
          </div>
        </div>

        <aside className="hero-stats-card">
          <div className="row-between">
            <span className="text-sm fw-700" style={{ color: '#c4b5fd' }}>
              Verified Impact Snapshot
            </span>
            <span className="badge" style={{ background: 'rgba(16,185,129,0.2)', color: '#6ee7b7' }}>
              <ShieldCheck size={12} /> Recycler Confirmed
            </span>
          </div>
          <div className="hero-stat-grid">
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? `${summary.verified_recycled_kg} kg` : '—'}</div>
              <div className="hero-stat-label">Verified Plastic Recycled</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? formatINR(summary.verified_earnings_inr) : '—'}</div>
              <div className="hero-stat-label">Verified Payouts Earned</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? `${summary.verified_co2_saved_kg} kg` : '—'}</div>
              <div className="hero-stat-label">Est. CO₂ Avoided</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-value">{summary ? `${summary.in_progress_kg} kg` : '—'}</div>
              <div className="hero-stat-label">Active Pipeline (Unconfirmed)</div>
            </div>
          </div>
          <p className="text-xs" style={{ color: '#c4b5fd', margin: '0.9rem 0 0' }}>
            Only recycler-confirmed batches count toward recycled totals, preventing double-counting or greenwashing.
          </p>
        </aside>
      </section>

      {/* 6 Core Features */}
      <section>
        <div className="row-between mb-2">
          <div>
            <h2>Six Core Capabilities</h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Every slide feature from our RETHINKR blueprint is live and interactive in this prototype.
            </p>
          </div>
          <Link to="/scan" className="btn btn-ghost btn-sm">
            Try Scanner <ArrowRight size={15} />
          </Link>
        </div>
        <div className="grid-3">
          {FEATURES.map((f) => (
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
          <h2>How RETHINKR Works (8-Step Flow)</h2>
          <Link to="/dashboard" className="btn btn-secondary btn-sm">
            Open Impact Dashboard
          </Link>
        </div>
        <div className="grid-4">
          {STEPS.map(([title, desc]) => (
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
            <h3>Why We Started RETHINKR</h3>
          </div>
          <p className="text-sm" style={{ color: '#e9e5f9', margin: '0.5rem 0 0.75rem' }}>
            Inspired by seeing plastic waste pile up next to village farmland and contaminate local lakes
            and sacred rivers like the Ganga — Team TechZy set out to turn everyday plastic waste from an
            environmental burden into a clear, traceable source of income.
          </p>
          <p className="text-sm" style={{ color: '#c4b5fd', fontStyle: 'italic', margin: 0 }}>
            &ldquo;One day, we aim to see clear water, blooming lotus flowers, and thriving ecosystems —
            where every recyclable piece of plastic is identified, valued, recovered, and given a new purpose.&rdquo;
          </p>
        </div>

        <div className="card">
          <div className="row-wrap mb-1">
            <WifiOff size={18} color="#7c3aed" />
            <h3>Offline-Ready &amp; Tech Stack Status</h3>
          </div>
          <ul className="text-sm text-muted" style={{ paddingLeft: '1.1rem', margin: '0.4rem 0 0.85rem' }}>
            <li><strong>Low-bandwidth first:</strong> Browser canvas compresses photos before upload.</li>
            <li><strong>Offline drafts:</strong> Save plastic listings locally and sync when internet returns.</li>
            <li><strong>AI Scanner:</strong> {health?.integrations?.gemini_api || 'Checking...'}</li>
            <li><strong>Circular Engine:</strong> {health?.integrations?.watsonx_ai || 'Checking...'}</li>
            <li><strong>Database:</strong> {health?.integrations?.database || 'Checking...'}</li>
          </ul>
          <div className="row-wrap">
            <span className="badge badge-status-verified">
              <CheckCircle2 size={12} /> {health?.mode === 'browser-demo' ? 'React + Live Browser Demo' : 'FastAPI + React'}
            </span>
            <span className="badge badge-hdpe"><Recycle size={12} /> QR Traceability</span>
            <span className="badge badge-pp"><Truck size={12} /> Role-Based Flow</span>
          </div>
        </div>
      </section>
    </div>
  );
}
