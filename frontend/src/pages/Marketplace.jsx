import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  MapPin,
  MessageSquarePlus,
  QrCode,
  Scale,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { api, assetUrl, formatINR, ROLE_LABELS } from '../api.js';
import { PlasticBadge, StatusBadge } from '../components/StatusBadge.jsx';
import QrModal from '../components/QrModal.jsx';

const PLASTIC_FILTERS = ['ALL', 'PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER'];

export default function Marketplace({ activeUser, showToast }) {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [plasticFilter, setPlasticFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [offerModalListing, setOfferModalListing] = useState(null);
  const [qrListing, setQrListing] = useState(null);

  // Offer form state
  const [offerRate, setOfferRate] = useState('');
  const [pickupPref, setPickupPref] = useState('Collector Pickup');
  const [offerMessage, setOfferMessage] = useState('');
  const [savingOffer, setSavingOffer] = useState(false);

  const loadListings = async () => {
    setLoading(true);
    try {
      const data = await api.getListings({
        plasticType: plasticFilter,
        status: statusFilter,
        search,
      });
      if (!Array.isArray(data)) {
        throw new Error('Unexpected response format from /api/listings.');
      }
      setListings(data);
    } catch (err) {
      setListings([]);
      showToast(err.message || 'Could not load marketplace.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadListings, 150);
    return () => clearTimeout(t);
  }, [plasticFilter, statusFilter, search]);

  const openOfferModal = (listing) => {
    setOfferModalListing(listing);
    setOfferRate(String(Math.round(listing.estimated_rate_per_kg)));
    setPickupPref(listing.pickup_mode || 'Collector Pickup');
    setOfferMessage('');
  };

  const handleSubmitOffer = async (e) => {
    e.preventDefault();
    if (!activeUser || !offerModalListing) return;
    setSavingOffer(true);
    try {
      await api.submitOffer(offerModalListing.id, {
        buyer_id: activeUser.id,
        rate_per_kg: Number(offerRate),
        pickup_preference: pickupPref,
        message: offerMessage,
      });
      showToast(`Offer of ₹${offerRate}/kg submitted for ${offerModalListing.batch_code}!`, 'success');
      setOfferModalListing(null);
      await loadListings();
    } catch (err) {
      showToast(err.message || 'Failed to submit offer.', 'error');
    } finally {
      setSavingOffer(false);
    }
  };

  const handleAcceptOffer = async (listingId, offerId) => {
    try {
      await api.acceptOffer(listingId, offerId);
      showToast('Offer accepted! Coordinate pickup in the Logistics tab.', 'success');
      await loadListings();
    } catch (err) {
      showToast(err.message || 'Could not accept offer.', 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Smart Buyer Marketplace</h1>
          <p className="page-subtitle">
            Browse verified plastic listings, compare buyer offers, see smart buyer matches, and inspect
            each batch&rsquo;s QR Plastic Impact Passport.
          </p>
        </div>
        <Link to="/scan" className="btn btn-primary">
          + List Plastic Batch
        </Link>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem' }}>
        <div className="filter-bar" style={{ marginBottom: '0.75rem' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search
              size={16}
              color="#64748b"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              placeholder="Search by batch ID, village, or material..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem 0.55rem 2.2rem',
                borderRadius: 10,
                border: '1px solid #d5d8e6',
              }}
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '0.55rem 0.8rem',
              borderRadius: 10,
              border: '1px solid #d5d8e6',
              background: '#fff',
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="Listed">Open for Offers (Listed)</option>
            <option value="Offer Accepted">Offer Accepted</option>
            <option value="Collector Assigned">Collector Assigned</option>
            <option value="Picked Up">Picked Up</option>
            <option value="Delivered to Recycler">Delivered to Recycler</option>
            <option value="Recycled & Verified">Recycled &amp; Verified</option>
          </select>
        </div>
        <div className="row-wrap">
          {PLASTIC_FILTERS.map((p) => (
            <button
              key={p}
              type="button"
              className={`chip ${plasticFilter === p ? 'active' : ''}`}
              onClick={() => setPlasticFilter(p)}
            >
              {p === 'ALL' ? 'All Plastics' : p}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card text-muted">Loading marketplace listings...</div>
      ) : listings.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
          <h3>No matching batches found</h3>
          <p className="text-sm text-muted">Try clearing filters or list a new batch from the AI Scanner.</p>
        </div>
      ) : (
        <div className="grid-3">
          {listings.map((item) => {
            const offers = Array.isArray(item.offers) ? item.offers : [];
            const smartMatches = Array.isArray(item.smart_matches) ? item.smart_matches : [];
            const topOffer = offers[0];
            const isSeller = activeUser?.id === item.seller_id;
            return (
              <article key={item.id} className="card listing-card">
                {item.image_path ? (
                  <img src={assetUrl(item.image_path)} alt={item.title} className="listing-thumb" />
                ) : (
                  <div className="listing-thumb-placeholder">
                    <PlasticBadge type={item.plastic_type} />
                    <span>{item.quality_grade}</span>
                    <span className="text-xs text-muted">{item.batch_code}</span>
                  </div>
                )}

                <div className="row-between">
                  <div className="row-wrap">
                    <PlasticBadge type={item.plastic_type} />
                    <StatusBadge status={item.status} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setQrListing(item)}
                    title="Show QR Plastic Impact Passport"
                  >
                    <QrCode size={15} /> QR
                  </button>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: '0.3rem' }}>{item.title}</h3>
                  <div className="meta-row">
                    <span className="meta-item"><Scale size={14} /> {item.weight_kg} kg</span>
                    <span className="meta-item"><MapPin size={14} /> {item.location}</span>
                    <span className="meta-item">
                      <User size={14} /> {item.seller?.name || 'Seller'}
                    </span>
                  </div>
                </div>

                <div className="card card-lavender" style={{ padding: '0.65rem 0.8rem' }}>
                  <div className="row-between">
                    <div>
                      <span className="text-xs text-muted">Est. Value Range</span>
                      <div className="fw-700" style={{ color: '#0f7a4a', fontSize: '1.05rem' }}>
                        {formatINR(item.estimated_min_value)} – {formatINR(item.estimated_max_value)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="text-xs text-muted">Best Offer</span>
                      <div className="fw-700 text-sm">
                        {topOffer ? `₹${topOffer.rate_per_kg}/kg` : 'No offers yet'}
                      </div>
                    </div>
                  </div>
                </div>

                {smartMatches.length > 0 && item.status === 'Listed' && (
                  <p className="text-xs text-muted" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkles size={13} color="#7c3aed" />
                    Top match: <strong>{smartMatches[0].name}</strong> ({smartMatches[0].match_score}%)
                  </p>
                )}

                {/* Existing offers list */}
                {offers.length > 0 && (
                  <div className="stack-sm">
                    <span className="text-xs fw-700 text-muted">
                      Offers ({offers.length})
                    </span>
                    {offers.slice(0, 3).map((offer) => (
                      <div
                        key={offer.id}
                        style={{
                          background: offer.status === 'Accepted' ? '#e6f6ee' : '#f8fafc',
                          border: `1px solid ${offer.status === 'Accepted' ? '#a7f3d0' : '#e2e8f0'}`,
                          borderRadius: 10,
                          padding: '0.5rem 0.65rem',
                        }}
                      >
                        <div className="row-between">
                          <div>
                            <strong className="text-sm">₹{offer.rate_per_kg}/kg</strong>{' '}
                            <span className="text-xs text-muted">({formatINR(offer.total_amount)})</span>
                            <div className="text-xs text-muted">
                              {offer.buyer_name} • {offer.pickup_preference}
                            </div>
                          </div>
                          {offer.status === 'Accepted' ? (
                            <span className="badge badge-status-verified">
                              <CheckCircle2 size={11} /> Accepted
                            </span>
                          ) : item.status === 'Listed' && offer.status === 'Pending' && (isSeller || activeUser?.role === 'municipality') ? (
                            <button
                              type="button"
                              className="btn btn-emerald btn-sm"
                              onClick={() => handleAcceptOffer(item.id, offer.id)}
                            >
                              Accept
                            </button>
                          ) : (
                            <span className="badge badge-other">{offer.status}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="row-wrap" style={{ marginTop: 'auto', paddingTop: '0.25rem' }}>
                  {item.status === 'Listed' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openOfferModal(item)}
                      style={{ flex: 1 }}
                    >
                      <MessageSquarePlus size={15} /> Submit Offer
                    </button>
                  )}
                  <Link
                    to={`/passport/${item.batch_code}`}
                    className="btn btn-secondary btn-sm"
                    style={{ flex: item.status === 'Listed' ? undefined : 1 }}
                  >
                    Track Passport
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Submit Offer Modal */}
      {offerModalListing && (
        <div className="modal-backdrop" onClick={() => setOfferModalListing(null)} role="dialog" aria-modal="true">
          <form
            className="modal-panel form-grid"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitOffer}
          >
            <div className="modal-header" style={{ marginBottom: 0 }}>
              <div>
                <h3>Submit Buyer Offer</h3>
                <p className="text-sm text-muted" style={{ margin: '2px 0 0' }}>
                  {offerModalListing.title} ({offerModalListing.weight_kg} kg {offerModalListing.plastic_type})
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOfferModalListing(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="card card-lavender" style={{ padding: '0.7rem 0.9rem' }}>
              <span className="text-xs text-muted">
                Submitting as: <strong>{activeUser?.name}</strong> ({ROLE_LABELS[activeUser?.role] || activeUser?.role})
              </span>
              <div className="text-xs text-muted">
                Estimated market range: {formatINR(offerModalListing.estimated_min_value)}–{formatINR(offerModalListing.estimated_max_value)}
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="offer-rate">Your Offer Rate (₹ / kg)</label>
                <input
                  id="offer-rate"
                  type="number"
                  min="1"
                  step="0.5"
                  value={offerRate}
                  onChange={(e) => setOfferRate(e.target.value)}
                  required
                />
                <div className="helper-text">
                  Total payout est.: <strong>{formatINR((Number(offerRate) || 0) * offerModalListing.weight_kg)}</strong>
                </div>
              </div>
              <div className="field">
                <label htmlFor="offer-pickup">Pickup Preference</label>
                <select id="offer-pickup" value={pickupPref} onChange={(e) => setPickupPref(e.target.value)}>
                  <option value="Collector Pickup">Collector Pickup</option>
                  <option value="Buyer Pickup">Buyer Pickup</option>
                  <option value="Seller Drop-off">Seller Drop-off</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="offer-msg">Message / Pickup Window</label>
              <textarea
                id="offer-msg"
                rows="2"
                placeholder="e.g., Can collect tomorrow morning and pay via UPI on weighing."
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
              />
            </div>

            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setOfferModalListing(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-emerald" disabled={savingOffer}>
                {savingOffer ? 'Submitting...' : 'Send Offer'}
              </button>
            </div>
          </form>
        </div>
      )}

      <QrModal listing={qrListing} onClose={() => setQrListing(null)} />
    </div>
  );
}
