import React from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const PLASTIC_CLASS = {
  PET: 'badge-pet',
  HDPE: 'badge-hdpe',
  PP: 'badge-pp',
  LDPE: 'badge-ldpe',
  PVC: 'badge-pvc',
  PS: 'badge-ps',
  OTHER: 'badge-other',
  UNCERTAIN: 'badge-status-listed',
};

const STATUS_CLASS = {
  'Listed': 'badge-status-listed',
  'Offer Accepted': 'badge-status-accepted',
  'Collector Assigned': 'badge-status-assigned',
  'Picked Up': 'badge-status-picked',
  'Delivered to Recycler': 'badge-status-delivered',
  'Recycled & Verified': 'badge-status-verified',
};

export function PlasticBadge({ type }) {
  const key = (type || 'OTHER').toUpperCase();
  const label = key === 'UNCERTAIN' ? 'Plastic type uncertain' : key;
  return <span className={`badge ${PLASTIC_CLASS[key] || 'badge-other'}`}>{label}</span>;
}

export function StatusBadge({ status }) {
  const { statusLabel } = useLanguage();
  return <span className={`badge ${STATUS_CLASS[status] || 'badge-status-listed'}`}>{statusLabel(status)}</span>;
}
