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
import { api, assetUrl, formatINR } from '../api.js';
import { PlasticBadge, StatusBadge } from '../components/StatusBadge.jsx';
import QrModal from '../components/QrModal.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const PLASTIC_FILTERS = ['ALL', 'PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER'];
const PICKUP_MODES = ['Collector Pickup', 'Buyer Pickup', 'Seller Drop-off'];

export default function Marketplace({ activeUser, showToast }) {
  const { t, roleLabel, statusLabel, qualityLabel, pickupLabel } = useLanguage();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [plasticFilter, setPlasticFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [offerModalListing, setOfferModalListing] = useState(null);
  const [qrListing, setQrListing] = useState(null);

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
    const timer = setTimeout(loadListings, 150);
    return () => clearTimeout(timer);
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
      showToast(`₹${offerRate}/${t('common.kg')} ✓`, 'success');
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
      showToast(`${statusLabel('Offer Accepted')} ✓`, 'success');
      await loadListings();
    } catch (err) {
      showToast(err.message || 'Could not accept offer.', 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>{t('marketplace.title')}</h1>
          <p className="page-subtitle">{t('marketplace.subtitle')}</p>
        </div>
        <Link to="/scan" className="btn btn-primary">
          {t('marketplace.listBatchBtn')}
        </Link>
      </div>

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
              placeholder={t('marketplace.searchPlaceholder')}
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
            <option value="ALL">{t('marketplace.allStatuses')}</option>
            <option value="Listed">{t('marketplace.openForOffers')}</option>
            <option value="Offer Accepted">{statusLabel('Offer Accepted')}</option>
            <option value="Collector Assigned">{statusLabel('Collector Assigned')}</option>
            <option value="Picked Up">{statusLabel('Picked Up')}</option>
            <option value="Delivered to Recycler">{statusLabel('Delivered to Recycler')}</option>
            <option value="Recycled & Verified">{statusLabel('Recycled & Verified')}</option>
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
              {p === 'ALL' ? t('marketplace.allPlastics') : p}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card text-muted">{t('marketplace.loading')}</div>
      ) : listings.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
          <h3>{t('marketplace.emptyTitle')}</h3>
          <p className="text-sm text-muted">{t('marketplace.emptySub')}</p>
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
                    <span>{qualityLabel(item.quality_grade)}</span>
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
                  >
                    <QrCode size={15} /> {t('marketplace.qrBtn')}
                  </button>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: '0.3rem' }}>{item.title}</h3>
                  <div className="meta-row">
                    <span className="meta-item"><Scale size={14} /> {item.weight_kg} {t('common.kg')}</span>
                    <span className="meta-item"><MapPin size={14} /> {item.location}</span>
                    <span className="meta-item">
                      <User size={14} /> {item.seller?.name || t('marketplace.sellerFallback')}
                    </span>
                  </div>
                </div>

                <div className="card card-lavender" style={{ padding: '0.65rem 0.8rem' }}>
                  <div className="row-between">
                    <div>
                      <span className="text-xs text-muted">{t('marketplace.estValueRange')}</span>
                      <div className="text-xs fw-700" style={{ color: '#064e3b' }}>
                        {item.plastic_type} • {qualityLabel(item.quality_grade)}
                      </div>
                      <div className="fw-700" style={{ color: '#0f7a4a', fontSize: '1.05rem' }}>
                        {Number(Number(item.estimated_rate_per_kg || 0).toFixed(2))} ₹/{t('common.kg')}
                      </div>
                      <span className="text-xs text-muted">
                        {t('scanner.indicativeRate')}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="text-xs text-muted">{t('marketplace.bestOffer')}</span>
                      <div className="fw-700 text-sm">
                        {topOffer ? `₹${topOffer.rate_per_kg}/${t('common.kg')}` : t('marketplace.noOffers')}
                      </div>
                    </div>
                  </div>
                </div>

                {smartMatches.length > 0 && item.status === 'Listed' && (
                  <p className="text-xs text-muted" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkles size={13} color="#7c3aed" />
                    {t('marketplace.topMatch')} <strong>{smartMatches[0].name}</strong> ({smartMatches[0].match_score}%)
                  </p>
                )}

                {offers.length > 0 && (
                  <div className="stack-sm">
                    <span className="text-xs fw-700 text-muted">
                      {t('marketplace.offers')} ({offers.length})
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
                            <strong className="text-sm">₹{offer.rate_per_kg}/{t('common.kg')}</strong>{' '}
                            <span className="text-xs text-muted">({formatINR(offer.total_amount)})</span>
                            <div className="text-xs text-muted">
                              {offer.buyer_name} • {pickupLabel(offer.pickup_preference)}
                            </div>
                          </div>
                          {offer.status === 'Accepted' ? (
                            <span className="badge badge-status-verified">
                              <CheckCircle2 size={11} /> {statusLabel('Accepted')}
                            </span>
                          ) : item.status === 'Listed' && offer.status === 'Pending' && (isSeller || activeUser?.role === 'municipality') ? (
                            <button
                              type="button"
                              className="btn btn-emerald btn-sm"
                              onClick={() => handleAcceptOffer(item.id, offer.id)}
                            >
                              {t('marketplace.acceptBtn')}
                            </button>
                          ) : (
                            <span className="badge badge-other">{statusLabel(offer.status)}</span>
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
                      <MessageSquarePlus size={15} /> {t('marketplace.submitOfferBtn')}
                    </button>
                  )}
                  <Link
                    to={`/passport/${item.batch_code}`}
                    className="btn btn-secondary btn-sm"
                    style={{ flex: item.status === 'Listed' ? undefined : 1 }}
                  >
                    {t('marketplace.trackPassportBtn')}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {offerModalListing && (
        <div className="modal-backdrop" onClick={() => setOfferModalListing(null)} role="dialog" aria-modal="true">
          <form
            className="modal-panel form-grid"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitOffer}
          >
            <div className="modal-header" style={{ marginBottom: 0 }}>
              <div>
                <h3>{t('marketplace.modalTitle')}</h3>
                <p className="text-sm text-muted" style={{ margin: '2px 0 0' }}>
                  {offerModalListing.title} ({offerModalListing.weight_kg} {t('common.kg')} {offerModalListing.plastic_type})
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOfferModalListing(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="card card-lavender" style={{ padding: '0.7rem 0.9rem' }}>
              <span className="text-xs text-muted">
                {t('marketplace.submittingAs')} <strong>{activeUser?.name}</strong> ({roleLabel(activeUser?.role)})
              </span>
              <div className="text-xs text-muted">
                {t('marketplace.estRangeLabel')} {Number(Number(offerModalListing.estimated_rate_per_kg || 0).toFixed(2))} ₹/{t('common.kg')}
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="offer-rate">{t('marketplace.offerRateLabel')}</label>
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
                  {t('marketplace.totalPayoutEst')} <strong>{formatINR((Number(offerRate) || 0) * offerModalListing.weight_kg)}</strong>
                </div>
              </div>
              <div className="field">
                <label htmlFor="offer-pickup">{t('marketplace.pickupPrefLabel')}</label>
                <select id="offer-pickup" value={pickupPref} onChange={(e) => setPickupPref(e.target.value)}>
                  {PICKUP_MODES.map((m) => (
                    <option key={m} value={m}>{pickupLabel(m)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="offer-msg">{t('marketplace.msgLabel')}</label>
              <textarea
                id="offer-msg"
                rows="2"
                placeholder={t('marketplace.msgPlaceholder')}
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
              />
            </div>

            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setOfferModalListing(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-emerald" disabled={savingOffer}>
                {savingOffer ? t('marketplace.submitting') : t('marketplace.sendOffer')}
              </button>
            </div>
          </form>
        </div>
      )}

      <QrModal listing={qrListing} onClose={() => setQrListing(null)} />
    </div>
  );
}
