import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Printer, X } from 'lucide-react';
import { assetUrl, formatINR } from '../api.js';
import { PlasticBadge, StatusBadge } from './StatusBadge.jsx';

export default function QrModal({ listing, onClose }) {
  if (!listing) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>QR Plastic Impact Passport</h3>
            <p className="text-sm text-muted" style={{ margin: '2px 0 0' }}>
              Batch ID: <strong>{listing.batch_code}</strong>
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
            {listing.weight_kg} kg • {listing.quality_grade} • Est. {formatINR(listing.estimated_min_value)}–{formatINR(listing.estimated_max_value)}
          </p>
          <p className="text-xs text-muted" style={{ margin: '0.5rem 0 0' }}>
            Attach this printed QR code to the plastic bag so collectors and recyclers can scan and verify every step.
          </p>
        </div>

        <div className="row-wrap no-print" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={16} /> Print QR Label
          </button>
          <Link
            to={`/passport/${listing.batch_code}`}
            className="btn btn-emerald"
            onClick={onClose}
          >
            <ExternalLink size={16} /> Open Full Passport
          </Link>
        </div>
      </div>
    </div>
  );
}
