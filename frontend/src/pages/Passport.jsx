import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Leaf,
  MapPin,
  Printer,
  Recycle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { api, assetUrl, formatDate, formatINR } from '../api.js';
import { PlasticBadge, StatusBadge } from '../components/StatusBadge.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

export default function Passport({ showToast }) {
  const { t, statusLabel, qualityLabel, pickupLabel, roleLabel } = useLanguage();
  const { batchCode } = useParams();
  const navigate = useNavigate();
  const [passport, setPassport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lookupCode, setLookupCode] = useState(batchCode || 'RTK-2026-1001');

  useEffect(() => {
    const code = batchCode || 'RTK-2026-1001';
    setLookupCode(code);
    setLoading(true);
    api.getPassport(code)
      .then((data) => {
        if (!data || typeof data !== 'object' || !data.batch_code) {
          throw new Error('Unexpected response format from passport API.');
        }
        setPassport(data);
      })
      .catch((err) => {
        setPassport(null);
        showToast(err.message || 'Passport not found.', 'error');
      })
      .finally(() => setLoading(false));
  }, [batchCode]);

  const handleLookup = (e) => {
    e.preventDefault();
    if (lookupCode.trim()) {
      navigate(`/passport/${encodeURIComponent(lookupCode.trim().toUpperCase())}`);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header no-print">
        <div>
          <Link to="/marketplace" className="btn btn-ghost btn-sm mb-1">
            <ArrowLeft size={15} /> {t('passport.backToMarket')}
          </Link>
          <h1>{t('passport.title')}</h1>
          <p className="page-subtitle">{t('passport.subtitle')}</p>
        </div>

        <form className="row-wrap" onSubmit={handleLookup}>
          <input
            type="text"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder={t('passport.lookupPlaceholder')}
            style={{
              padding: '0.52rem 0.8rem',
              borderRadius: 10,
              border: '1px solid #d5d8e6',
              background: '#fff',
              width: 190,
            }}
          />
          <button type="submit" className="btn btn-dark btn-sm">
            <Search size={15} /> {t('passport.lookUpBtn')}
          </button>
          {passport && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
              <Printer size={15} /> {t('passport.printBtn')}
            </button>
          )}
        </form>
      </div>

      {loading ? (
        <div className="card text-muted">{t('passport.loading')}</div>
      ) : !passport ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem' }}>
          <h3>{t('passport.notFoundTitle')}</h3>
          <p className="text-sm text-muted">{t('passport.notFoundSub')}</p>
        </div>
      ) : (
        <div className="split-layout">
          <div className="stack-md">
            <div className="card card-dark" style={{ padding: '1.5rem' }}>
              <div className="row-between mb-2">
                <div>
                  <span className="text-xs" style={{ color: '#c4b5fd', letterSpacing: '0.06em', fontWeight: 700 }}>
                    {t('passport.cardLabel')}
                  </span>
                  <h2 style={{ marginTop: 2 }}>{passport.batch_code}</h2>
                </div>
                {passport.is_verified_recycled ? (
                  <span className="badge" style={{ background: '#10b981', color: '#fff' }}>
                    <ShieldCheck size={13} /> {t('passport.verifiedRecycled')}
                  </span>
                ) : (
                  <span className="badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
                    <Clock size={13} /> {t('passport.inProgress')}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '1.1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <img
                  src={passport.qr_data_url || assetUrl(passport.qr_image_url)}
                  alt={`QR Code for ${passport.batch_code}`}
                  style={{
                    width: 148,
                    height: 148,
                    background: '#fff',
                    padding: 8,
                    borderRadius: 14,
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: 180 }}>
                  <h3 style={{ marginBottom: '0.35rem' }}>{passport.title}</h3>
                  <div className="row-wrap mb-1">
                    <PlasticBadge type={passport.plastic_type} />
                    <StatusBadge status={passport.status} />
                  </div>
                  <p className="text-sm" style={{ color: '#ddd6fe', margin: '0.35rem 0 0' }}>
                    {passport.weight_kg} {t('common.kg')} • {qualityLabel(passport.quality_grade)}
                  </p>
                  <p className="text-xs" style={{ color: '#c4b5fd', margin: '0.25rem 0 0', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <MapPin size={12} /> {passport.location}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="card card-emerald">
                {passport.final_payout ? (
                  <>
                    <div className="text-xs fw-700" style={{ color: '#065f46' }}>
                      {t('passport.confirmedPayout')}
                    </div>
                    <div className="value-highlight">
                      {formatINR(passport.final_payout)}
                    </div>
                    <div className="text-xs text-muted">
                      {Number(Number(passport.estimated_rate_per_kg || 0).toFixed(2))} ₹/{t('common.kg')} • {t('scanner.indicativeRate')}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs fw-700" style={{ color: '#065f46' }}>
                      {t('scanner.estMarketRate')}
                    </div>
                    <div className="text-sm fw-700" style={{ color: '#064e3b' }}>
                      {passport.plastic_type} • {qualityLabel(passport.quality_grade)}
                    </div>
                    <div className="value-highlight">
                      {Number(Number(passport.estimated_rate_per_kg || 0).toFixed(2))} ₹/{t('common.kg')}
                    </div>
                    <div className="text-xs text-muted">
                      {t('scanner.indicativeRate')}
                    </div>
                  </>
                )}
              </div>
              <div className="card card-lavender">
                <div className="text-xs fw-700" style={{ color: '#5b21b6' }}>
                  {passport.is_verified_recycled ? t('passport.co2Avoided') : t('passport.co2Potential')}
                </div>
                <div className="value-highlight" style={{ color: '#5b21b6' }}>
                  ~{passport.co2_potential_kg} {t('common.kg')}
                </div>
              </div>
            </div>

            <div className="card">
              <h3 className="mb-1">{t('passport.batchDetails')}</h3>
              <div className="stack-sm text-sm">
                <div className="row-between"><span className="text-muted">{t('passport.seller')}</span><strong>{passport.seller?.name}</strong></div>
                <div className="row-between"><span className="text-muted">{t('passport.pickupMode')}</span><strong>{pickupLabel(passport.pickup_mode)}</strong></div>
                <div className="row-between"><span className="text-muted">{t('passport.aiConfidence')}</span><strong>{passport.ai_confidence || 0}%</strong></div>
                <div className="row-between"><span className="text-muted">{t('passport.listedOn')}</span><strong>{formatDate(passport.created_at)}</strong></div>
                {passport.recycler_confirmed_at && (
                  <div className="row-between">
                    <span className="text-muted">{t('passport.recyclerVerified')}</span>
                    <strong style={{ color: '#0f7a4a' }}>{formatDate(passport.recycler_confirmed_at)}</strong>
                  </div>
                )}
              </div>
              {passport.ai_summary && (
                <p className="text-xs text-muted mt-2" style={{ marginBottom: 0 }}>
                  <strong>{t('passport.scanSummary')}</strong> {passport.ai_summary}
                </p>
              )}
              {passport.image_path && (
                <img
                  src={assetUrl(passport.image_path)}
                  alt={passport.title}
                  className="scan-preview mt-2"
                />
              )}
            </div>
          </div>

          <div className="stack-md">
            <div className="card">
              <div className="row-between mb-2">
                <h3>{t('passport.timelineTitle')}</h3>
                <span className="text-xs text-muted">{passport.events?.length || 0} {t('passport.recordedEvents')}</span>
              </div>

              <div className="timeline">
                {(Array.isArray(passport.events) ? passport.events : []).map((ev) => {
                  const isVerified = ev.stage === 'Recycled & Verified';
                  return (
                    <div key={ev.id} className={`timeline-item ${isVerified ? 'verified' : ''}`}>
                      <span className="timeline-dot" />
                      <div className="row-between">
                        <strong className="text-sm" style={{ color: isVerified ? '#065f46' : '#1a0540' }}>
                          {isVerified && <CheckCircle2 size={14} style={{ verticalAlign: -2, marginRight: 4 }} />}
                          {statusLabel(ev.stage)}
                        </strong>
                        <span className="text-xs text-muted">{formatDate(ev.created_at)}</span>
                      </div>
                      <p className="text-sm" style={{ margin: '0.25rem 0' }}>{ev.notes}</p>
                      <span className="text-xs text-muted">
                        {t('passport.byLabel')} <strong>{ev.actor_name}</strong> ({roleLabel(ev.actor_role)}) • {ev.location}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {Array.isArray(passport.circular_recommendations?.recycling) && (
              <div className="card">
                <div className="row-wrap mb-1">
                  <Recycle size={18} color="#0f7a4a" />
                  <h3>{t('passport.circularDestTitle')}</h3>
                </div>
                <p className="text-xs text-muted" style={{ margin: '0 0 0.75rem' }}>
                  {passport.circular_recommendations.source_label}
                </p>
                <div className="grid-2">
                  {passport.circular_recommendations.recycling.slice(0, 2).map((item) => (
                    <div key={item.title} className="card card-emerald" style={{ padding: '0.7rem 0.85rem' }}>
                      <strong className="text-sm">{item.title}</strong>
                      <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>{item.detail}</p>
                    </div>
                  ))}
                  {(Array.isArray(passport.circular_recommendations.upcycling) ? passport.circular_recommendations.upcycling : []).slice(0, 2).map((item) => (
                    <div key={item.title} className="card card-lavender" style={{ padding: '0.7rem 0.85rem' }}>
                      <strong className="text-sm" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Leaf size={13} /> {item.title}
                      </strong>
                      <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>{item.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
