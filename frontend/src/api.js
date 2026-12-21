import { localApi } from './utils/localFallbackApi.js';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

function isLocalhost() {
  return (
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname)
  );
}

// Use browser-backed demo store immediately if deployed on a static host without VITE_API_URL
let apiMode = API_BASE || isLocalhost() ? 'live' : 'demo';

export function isApiConfigured() {
  return Boolean(API_BASE) || isLocalhost();
}

export function getApiMode() {
  return apiMode;
}

function setApiMode(nextMode) {
  if (apiMode === nextMode) return;
  apiMode = nextMode;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rethinkr-api-mode', { detail: nextMode }));
  }
}

function shouldFallbackToLocal(err) {
  // Real validation / permission errors (400/403/422) from FastAPI must NOT be masked
  if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500 && err.status !== 404) {
    return false;
  }
  return true;
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  let resp;
  try {
    resp = await fetch(url, options);
  } catch (networkErr) {
    const err = new Error(networkErr?.message || 'Network error reaching backend API.');
    err.isNetwork = true;
    throw err;
  }

  const contentType = resp.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!isJson) {
    const err = new Error(
      resp.ok
        ? `Expected JSON from ${path} but received ${contentType || 'non-JSON response'}.`
        : `API error (${resp.status})`
    );
    err.status = resp.status;
    err.isStaticFallback = true;
    throw err;
  }

  const data = await resp.json();
  if (!resp.ok) {
    const msg = typeof data === 'object' && data?.detail ? data.detail : `Request failed (${resp.status})`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
  return data;
}

async function callWithFallback(path, options, fallbackFn) {
  if (apiMode === 'demo' && !API_BASE && !isLocalhost()) {
    return fallbackFn();
  }
  try {
    const result = await request(path, options);
    setApiMode('live');
    return result;
  } catch (err) {
    if (shouldFallbackToLocal(err)) {
      setApiMode('demo');
      return fallbackFn();
    }
    throw err;
  }
}

export const api = {
  health: () => callWithFallback('/api/health', undefined, () => localApi.health()),

  getUsers: (role) =>
    callWithFallback(
      role ? `/api/users?role=${encodeURIComponent(role)}` : '/api/users',
      undefined,
      () => localApi.getUsers(role)
    ),

  createUser: (payload) =>
    callWithFallback(
      '/api/users',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => localApi.createUser(payload)
    ),

  estimate: (payload) =>
    callWithFallback(
      '/api/estimate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => localApi.estimate(payload)
    ),

  scanImage: (file, weightKg, hint, fileHash = '') => {
    const fd = new FormData();
    fd.append('image', file);
    const numericWeight = Number(weightKg);
    if (Number.isFinite(numericWeight) && numericWeight > 0) {
      fd.append('weight_kg', String(numericWeight));
    }
    fd.append('hint', hint || '');
    if (fileHash) {
      fd.append('file_hash', fileHash);
    }
    return callWithFallback(
      '/api/ai/scan',
      {
        method: 'POST',
        body: fd,
      },
      () =>
        localApi.scanImage(
          file,
          Number.isFinite(numericWeight) && numericWeight > 0 ? numericWeight : null,
          hint,
          fileHash
        )
    );
  },

  getListings: ({ plasticType = 'ALL', status = 'ALL', search = '' } = {}) => {
    const params = new URLSearchParams();
    if (plasticType && plasticType !== 'ALL') params.set('plastic_type', plasticType);
    if (status && status !== 'ALL') params.set('status', status);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return callWithFallback(
      `/api/listings${qs ? `?${qs}` : ''}`,
      undefined,
      () => localApi.getListings({ plasticType, status, search })
    );
  },

  getListing: (id) =>
    callWithFallback(`/api/listings/${id}`, undefined, () => localApi.getListing(id)),

  createListing: (payload) =>
    callWithFallback(
      '/api/listings',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => localApi.createListing(payload)
    ),

  submitOffer: (listingId, payload) =>
    callWithFallback(
      `/api/listings/${listingId}/offers`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => localApi.submitOffer(listingId, payload)
    ),

  acceptOffer: (listingId, offerId) =>
    callWithFallback(
      `/api/listings/${listingId}/offers/${offerId}/accept`,
      { method: 'POST' },
      () => localApi.acceptOffer(listingId, offerId)
    ),

  updateStatus: (listingId, payload) =>
    callWithFallback(
      `/api/listings/${listingId}/status`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => localApi.updateStatus(listingId, payload)
    ),

  getPassport: (batchCode) =>
    callWithFallback(
      `/api/passport/${encodeURIComponent(batchCode)}`,
      undefined,
      () => localApi.getPassport(batchCode)
    ),

  getImpact: () =>
    callWithFallback('/api/dashboard/impact', undefined, () => localApi.getImpact()),
};

export function assetUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return path;
  return `${API_BASE}${path}`;
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ROLE_LABELS = {
  household: 'Household',
  shop: 'Shop / Small Business',
  shg: 'Self-Help Group (SHG)',
  collector: 'Waste Collector',
  recycler: 'Verified Recycler',
  buyer: 'Buyer / Entrepreneur',
  municipality: 'Municipal Body',
};
