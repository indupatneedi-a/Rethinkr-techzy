import { localApi } from './utils/localFallbackApi.js';
import { classifyPlasticOnDevice } from './utils/onDeviceClassifier.js';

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
        : path === '/api/ai/scan' && resp.status === 404
          ? 'Automatic scanner endpoint (/api/ai/scan) was not found on this server (404). Deploy the Netlify Function with GEMINI_API_KEY or start the FastAPI backend / set VITE_API_URL.'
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

  scanImage: async (file, weightKg, fileHash = '') => {
    const GEMINI_CACHE_KEY = 'rethinkr_gemini_scan_cache_v4';
    const readCache = () => {
      try {
        const raw = localStorage.getItem(GEMINI_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    };
    const writeCache = (cache) => {
      try {
        const keys = Object.keys(cache);
        if (keys.length > 40) {
          keys.slice(0, keys.length - 40).forEach((k) => delete cache[k]);
        }
        localStorage.setItem(GEMINI_CACHE_KEY, JSON.stringify(cache));
      } catch {
        // Ignore storage quota errors
      }
    };

    if (fileHash) {
      const cache = readCache();
      const cached = cache[fileHash];
      if (cached && cached.ai_source === 'gemini-api' && !cached.is_simulated) {
        return { ...cached, cached: true };
      }
    }

    const fd = new FormData();
    fd.append('image', file);
    const numericWeight = Number(weightKg);
    if (Number.isFinite(numericWeight) && numericWeight > 0) {
      fd.append('weight_kg', String(numericWeight));
    }
    if (fileHash) {
      fd.append('file_hash', fileHash);
    }
    // Tier 1: Call real Gemini multimodal endpoint (/api/ai/scan on FastAPI or Netlify Function).
    // Tier 2: If Gemini/backend is unavailable (404, 503 missing key, 502 error, offline),
    // automatically run real on-device TensorFlow.js MobileNet v2 neural network inference
    // directly in the browser so the user never hits a broken API error.
    try {
      const result = await request('/api/ai/scan', {
        method: 'POST',
        body: fd,
      });

      if (fileHash && result && result.ai_source === 'gemini-api' && !result.is_simulated) {
        const cache = readCache();
        cache[fileHash] = result;
        writeCache(cache);
      }
      return result;
    } catch {
      return classifyPlasticOnDevice(file, fileHash);
    }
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
