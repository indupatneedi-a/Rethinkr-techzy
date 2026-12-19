import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CloudUpload,
  Coins,
  Leaf,
  PackageCheck,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api, formatDate, formatINR } from '../api.js';
import { getOfflineDrafts, removeOfflineDraft } from '../utils/offlineQueue.js';

export default function Dashboard({ isOnline, showToast, onDraftsChanged }) {
  const [impact, setImpact] = useState(null);
  const [drafts, setDrafts] = useState(getOfflineDrafts());
  const [syncing, setSyncing] = useState(false);

  const loadImpact = () => {
    api.getImpact()
      .then(setImpact)
      .catch(() => {});
  };

  useEffect(() => {
    loadImpact();
    const onChange = () => setDrafts(getOfflineDrafts());
    window.addEventListener('rethinkr-drafts-changed', onChange);
    return () => window.removeEventListener('rethinkr-drafts-changed', onChange);
  }, []);

  const syncSingleDraft = async (draft) => {
    if (!isOnline) {
      showToast('Still offline — reconnect to sync drafts.', 'error');
      return;
    }
    try {
      await api.createListing({
        seller_id: draft.seller_id || 1,
        title: draft.title,
        plastic_type: draft.plastic_type,
        quality_grade: draft.quality_grade,
        weight_kg: Number(draft.weight_kg),
        location: draft.location,
        notes: draft.notes || '',
        pickup_mode: draft.pickup_mode || 'Collector Pickup',
        ai_confidence: draft.ai_confidence || 0,
        ai_source: draft.ai_source || 'offline-sync',
        ai_summary: draft.ai_summary || '',
        image_path: draft.image_path || '',
      });
      removeOfflineDraft(draft.draft_id);
      onDraftsChanged?.();
      loadImpact();
      showToast(`Synced "${draft.title}" to the live marketplace!`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not sync draft.', 'error');
    }
  };

  const syncAllDrafts = async () => {
    if (!drafts.length) return;
    setSyncing(true);
    for (const d of [...drafts]) {
      await syncSingleDraft(d);
    }
    setSyncing(false);
  };

  const s = impact?.summary && typeof impact.summary === 'object' ? impact.summary : null;
  const pipelineObj =
    impact?.by_plastic_pipeline && typeof impact.by_plastic_pipeline === 'object' && !Array.isArray(impact.by_plastic_pipeline)
      ? impact.by_plastic_pipeline
      : {};
  const pipelineEntries = Object.entries(pipelineObj).sort((a, b) => b[1] - a[1]);
  const maxPipelineKg = Math.max(1, ...pipelineEntries.map(([, kg]) => Number(kg) || 0));
  const verifiedEntries =
    impact?.by_plastic_verified && typeof impact.by_plastic_verified === 'object'
      ? impact.by_plastic_verified
      : {};
  const recentEvents = Array.isArray(impact?.recent_events) ? impact.recent_events : [];

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Impact Dashboard</h1>
          <p className="page-subtitle">
            Real-time verified environmental and economic outcomes across the RETHINKR network.
            Processed kg and earnings update <strong>only after recycler confirmation</strong>.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadImpact}>
          <RefreshCw size={15} /> Refresh Metrics
        </button>
      </div>

      {/* Offline Draft Sync Queue */}
      {drafts.length > 0 && (
        <div className="card card-amber stack-sm">
          <div className="row-between">
            <div>
              <h3>Offline Draft Queue ({drafts.length})</h3>
              <p className="text-xs" style={{ margin: '2px 0 0' }}>
                Saved locally for low-internet areas. Sync now to publish listings and generate QR Impact Passports.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={syncAllDrafts}
              disabled={syncing || !isOnline}
            >
              <CloudUpload size={15} /> {syncing ? 'Syncing...' : 'Sync All Now'}
            </button>
          </div>
          {drafts.map((d) => (
            <div key={d.draft_id} className="card" style={{ padding: '0.7rem 0.9rem' }}>
              <div className="row-between">
                <div>
                  <strong className="text-sm">{d.title}</strong>
                  <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>
                    {d.plastic_type} • {d.quality_grade} • {d.weight_kg} kg • {d.location}
                  </p>
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-emerald btn-sm"
                    disabled={!isOnline}
                    onClick={() => syncSingleDraft(d)}
                  >
                    <CloudUpload size={14} /> Sync
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      removeOfflineDraft(d.draft_id);
                      onDraftsChanged?.();
                    }}
                    aria-label="Delete draft"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid-4">
        <div className="card kpi-card">
          <div className="kpi-icon green"><ShieldCheck size={20} /></div>
          <div className="kpi-value">{s ? `${s.verified_recycled_kg} kg` : '—'}</div>
          <div className="kpi-label">Verified Recycled Plastic</div>
          <span className="text-xs text-muted">{s?.verified_batches || 0} confirmed batch(es)</span>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon green"><Coins size={20} /></div>
          <div className="kpi-value">{s ? formatINR(s.verified_earnings_inr) : '—'}</div>
          <div className="kpi-label">Verified Earnings Paid Out</div>
          <span className="text-xs text-muted">Confirmed recycler payouts</span>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon"><Leaf size={20} /></div>
          <div className="kpi-value">{s ? `${s.verified_co2_saved_kg} kg` : '—'}</div>
          <div className="kpi-label">Est. CO₂ Emissions Avoided</div>
          <span className="text-xs text-muted">Based on resin factors</span>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon amber"><Scale size={20} /></div>
          <div className="kpi-value">{s ? `${s.in_progress_kg} kg` : '—'}</div>
          <div className="kpi-label">Active Pipeline (Unconfirmed)</div>
          <span className="text-xs text-muted">{s?.pending_offers || 0} pending offer(s)</span>
        </div>
      </div>

      {/* Charts + Activity */}
      <div className="split-layout">
        <div className="card stack-md">
          <div className="row-between">
            <h3>Plastic Volume Breakdown (kg)</h3>
            <span className="text-xs text-muted">Verified vs. total listed</span>
          </div>

          {pipelineEntries.length === 0 ? (
            <p className="text-sm text-muted">No batches recorded yet.</p>
          ) : (
            <div>
              {pipelineEntries.map(([resin, totalKg]) => {
                const verifiedKg = verifiedEntries[resin] || 0;
                const totalPct = Math.max(4, Math.round((totalKg / maxPipelineKg) * 100));
                const verPct = Math.round((verifiedKg / maxPipelineKg) * 100);
                return (
                  <div key={resin} style={{ marginBottom: '0.85rem' }}>
                    <div className="row-between text-xs mb-1" style={{ marginBottom: 4 }}>
                      <strong>{resin}</strong>
                      <span className="text-muted">
                        <strong style={{ color: '#0f7a4a' }}>{verifiedKg} kg verified</strong> / {totalKg} kg listed
                      </span>
                    </div>
                    <div className="bar-track" style={{ position: 'relative' }}>
                      <div className="bar-fill muted" style={{ width: `${totalPct}%`, position: 'absolute', inset: 0 }} />
                      {verPct > 0 && (
                        <div className="bar-fill" style={{ width: `${verPct}%`, position: 'absolute', inset: 0 }} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="card card-lavender" style={{ padding: '0.75rem 0.9rem' }}>
            <p className="text-xs" style={{ margin: 0 }}>
              <PackageCheck size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
              {impact?.note || 'Only recycler-confirmed batches count toward final recycled metrics.'}
            </p>
          </div>
        </div>

        <div className="card stack-sm">
          <div className="row-between mb-1">
            <h3>Recent QR Traceability Activity</h3>
            <Link to="/logistics" className="btn btn-ghost btn-sm">Manage Logistics</Link>
          </div>
          {recentEvents.map((ev) => (
            <Link
              key={ev.id}
              to={`/passport/${ev.batch_code}`}
              className="card"
              style={{ padding: '0.7rem 0.85rem', boxShadow: 'none' }}
            >
              <div className="row-between">
                <strong className="text-sm">{ev.stage}</strong>
                <span className="text-xs" style={{ color: '#5b21b6', fontWeight: 700 }}>{ev.batch_code}</span>
              </div>
              <p className="text-xs text-muted" style={{ margin: '2px 0' }}>{ev.notes}</p>
              <span className="text-xs text-muted">{ev.actor_name} • {formatDate(ev.created_at)}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
