import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  MapPin,
  QrCode,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { api, formatINR } from '../api.js';
import { PlasticBadge, StatusBadge } from '../components/StatusBadge.jsx';

const FLOW_ORDER = [
  'Offer Accepted',
  'Collector Assigned',
  'Picked Up',
  'Delivered to Recycler',
  'Recycled & Verified',
];

export default function Logistics({ users, activeUser, showToast }) {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [collectorChoice, setCollectorChoice] = useState({});
  const [updatingId, setUpdatingId] = useState(null);

  const safeUsers = Array.isArray(users) ? users : [];
  const collectors = safeUsers.filter((u) => u.role === 'collector' || u.role === 'buyer');
  const recyclers = safeUsers.filter((u) => u.role === 'recycler' || u.role === 'municipality');

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.getListings();
      if (!Array.isArray(data)) {
        throw new Error('Unexpected response format from /api/listings.');
      }
      setListings(data.filter((l) => l.status !== 'Listed'));
    } catch (err) {
      setListings([]);
      showToast(err.message || 'Could not load logistics batches.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAdvance = async (listing, nextStatus) => {
    setUpdatingId(listing.id);
    try {
      let actorId = activeUser?.id || 1;
      if (nextStatus === 'Recycled & Verified' && !['recycler', 'municipality'].includes(activeUser?.role)) {
        if (recyclers[0]) {
          actorId = recyclers[0].id;
        }
      }

      const assignedId =
        nextStatus === 'Collector Assigned'
          ? Number(collectorChoice[listing.id] || collectors[0]?.id || actorId)
          : listing.assigned_collector_id;

      await api.updateStatus(listing.id, {
        status: nextStatus,
        actor_id: actorId,
        location: listing.location,
        notes: noteDrafts[listing.id] || `Moved to ${nextStatus} via Logistics hub.`,
        assigned_collector_id: assignedId || null,
        final_payout: nextStatus === 'Recycled & Verified' ? listing.final_payout || listing.estimated_rate_per_kg * listing.weight_kg : null,
      });

      showToast(
        nextStatus === 'Recycled & Verified'
          ? `${listing.batch_code} confirmed recycled! Added to Impact Dashboard.`
          : `${listing.batch_code} updated to "${nextStatus}".`,
        'success'
      );
      setNoteDrafts((prev) => ({ ...prev, [listing.id]: '' }));
      await loadData();
    } catch (err) {
      showToast(err.message || 'Status update failed.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Smart Collection &amp; Logistics</h1>
          <p className="page-subtitle">
            Assign registered waste collectors, track pickup and delivery, and let verified recyclers confirm
            final processing so the Impact Dashboard updates accurately.
          </p>
        </div>
        <Link to="/marketplace" className="btn btn-secondary">
          View Open Listings
        </Link>
      </div>

      <div className="card card-amber" style={{ padding: '0.8rem 1rem' }}>
        <p className="text-sm" style={{ margin: 0 }}>
          <strong>Strict Impact Integrity:</strong> Only batches marked <strong>&ldquo;Recycled &amp; Verified&rdquo;</strong> by a Recycler or Municipal Body count toward recycled kg, earnings, and CO₂ saved.
          {!['recycler', 'municipality'].includes(activeUser?.role) && (
            <span> (Tip: switch to <em>Godavari Polymer Recyclers</em> in the top bar — or confirm using the demo recycler check.)</span>
          )}
        </p>
      </div>

      {loading ? (
        <div className="card text-muted">Loading active shipments...</div>
      ) : listings.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
          <h3>No active deliveries yet</h3>
          <p className="text-sm text-muted">Accept an offer in the Marketplace to coordinate pickup here.</p>
        </div>
      ) : (
        <div className="stack-md">
          {listings.map((item) => {
            const currentIdx = FLOW_ORDER.indexOf(item.status);
            const nextStatus = currentIdx >= 0 && currentIdx < FLOW_ORDER.length - 1 ? FLOW_ORDER[currentIdx + 1] : null;
            return (
              <div key={item.id} className="card stack-md">
                <div className="row-between">
                  <div>
                    <div className="row-wrap mb-1">
                      <span className="fw-700 text-sm" style={{ color: '#5b21b6' }}>{item.batch_code}</span>
                      <PlasticBadge type={item.plastic_type} />
                      <StatusBadge status={item.status} />
                    </div>
                    <h3 style={{ fontSize: '1.12rem' }}>{item.title}</h3>
                    <div className="meta-row mt-1">
                      <span className="meta-item"><MapPin size={14} /> {item.location}</span>
                      <span className="meta-item">{item.weight_kg} kg • {item.quality_grade}</span>
                      <span className="meta-item">Mode: <strong>{item.pickup_mode}</strong></span>
                      <span className="meta-item">
                        Payout: <strong style={{ color: '#0f7a4a' }}>{formatINR(item.final_payout || item.estimated_rate_per_kg * item.weight_kg)}</strong>
                      </span>
                    </div>
                  </div>
                  <Link to={`/passport/${item.batch_code}`} className="btn btn-secondary btn-sm">
                    <QrCode size={15} /> Open QR Passport
                  </Link>
                </div>

                {/* Progress steps */}
                <div className="row-wrap" style={{ gap: '0.45rem' }}>
                  {FLOW_ORDER.map((stage, idx) => {
                    const done = idx <= currentIdx;
                    return (
                      <span
                        key={stage}
                        className="badge"
                        style={{
                          background: done ? (stage === 'Recycled & Verified' ? '#d1fae5' : '#ede9fe') : '#f1f5f9',
                          color: done ? (stage === 'Recycled & Verified' ? '#065f46' : '#5b21b6') : '#94a3b8',
                          border: `1px solid ${done ? 'transparent' : '#e2e8f0'}`,
                        }}
                      >
                        {done ? <CheckCircle2 size={11} /> : null}
                        {stage}
                      </span>
                    );
                  })}
                </div>

                {item.assigned_collector && (
                  <p className="text-sm text-muted" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserCheck size={15} color="#7c3aed" />
                    Assigned Collector: <strong>{item.assigned_collector.name}</strong> ({item.assigned_collector.phone || item.assigned_collector.location})
                  </p>
                )}

                {nextStatus && (
                  <div className="card card-lavender" style={{ padding: '0.85rem' }}>
                    <div className="row-wrap" style={{ alignItems: 'flex-end' }}>
                      {nextStatus === 'Collector Assigned' && collectors.length > 0 && (
                        <div className="field" style={{ flex: '1 1 200px' }}>
                          <label>Assign Collector</label>
                          <select
                            value={collectorChoice[item.id] || collectors[0]?.id}
                            onChange={(e) => setCollectorChoice((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          >
                            {collectors.map((c) => (
                              <option key={c.id} value={c.id}>{c.name} ({c.location})</option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="field" style={{ flex: '2 1 240px' }}>
                        <label>Update Note for QR Timeline</label>
                        <input
                          type="text"
                          placeholder={
                            nextStatus === 'Recycled & Verified'
                              ? 'Confirmed net weight processed into flakes/pellets...'
                              : 'Pickup time, vehicle note, or gate handover...'
                          }
                          value={noteDrafts[item.id] || ''}
                          onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        />
                      </div>
                      <button
                        type="button"
                        className={`btn ${nextStatus === 'Recycled & Verified' ? 'btn-emerald' : 'btn-primary'}`}
                        disabled={updatingId === item.id}
                        onClick={() => handleAdvance(item, nextStatus)}
                      >
                        {nextStatus === 'Recycled & Verified' ? <ShieldCheck size={16} /> : <Truck size={16} />}
                        {updatingId === item.id
                          ? 'Updating...'
                          : nextStatus === 'Recycled & Verified'
                          ? 'Confirm Recycled'
                          : `Mark: ${nextStatus}`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
