import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Printer, X } from 'lucide-react';
import { assetUrl, formatINR } from '../api.js';
import { PlasticBadge, StatusBadge } from './StatusBadge.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

export default function QrModal({ listing, onClose }) {
  const { t, qualityLabel } = useLanguage();
  if (!listing) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{t('qrModal.title')}</h3>
            <p className="text-sm text-muted" style={{ margin: '2px 0 0' }}>
              {t('qrModal.batchId')} <strong>{listing.batch_code}</strong>
            </p>
          </div>
          <button className="btn btn-secondary btn-sm no-print" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <div className="card card-lavender" style={{ textAlign: 'center', marginBottom: '1rem' }}>
          <img
            src={listing.qr_data_url || assetUrl(listing.qr_image_url)}
            alt={`QR code for ${listing.batch_code}`}
            style={{
              width: 210,
              height: 210,
              background: '#fff',
              padding: 10,
              borderRadius: 14,
              border: '1px solid #d8c8fb',
              margin: '0 auto 0.75rem',
              display: 'block',
            }}
          />
          <div className="row-wrap" style={{ justifyContent: 'center', marginBottom: '0.4rem' }}>
            <PlasticBadge type={listing.plastic_type} />
            <StatusBadge status={listing.status} />
          </div>
          <p className="fw-700" style={{ margin: '0.35rem 0 0.15rem' }}>{listing.title}</p>
          <p className="text-sm text-muted" style={{ margin: 0 }}>
            {listing.weight_kg} {t('common.kg')} • {qualityLabel(listing.quality_grade)} • {t('qrModal.est')} {formatINR((Number(listing.estimated_rate_per_kg) || 0) * (Number(listing.weight_kg) || 0))} (₹{listing.estimated_rate_per_kg}/{t('common.kg')})
          </p>
          <p className="text-xs text-muted" style={{ margin: '0.5rem 0 0' }}>
            {t('qrModal.helper')}
          </p>
        </div>

        <div className="row-wrap no-print" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={16} /> {t('qrModal.printLabel')}
          </button>
          <Link
            to={`/passport/${listing.batch_code}`}
            className="btn btn-emerald"
            onClick={onClose}
          >
            <ExternalLink size={16} /> {t('qrModal.openPassport')}
          </Link>
        </div>
      </div>
    </div>
  );
}
