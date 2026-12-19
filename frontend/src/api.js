const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function isApiConfigured() {
  return Boolean(API_BASE) || ['localhost', '127.0.0.1'].includes(window.location.hostname);
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const resp = await fetch(url, options);
  const contentType = resp.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!isJson) {
    const text = await resp.text().catch(() => '');
    if (!resp.ok) {
      throw new Error(text ? `API error (${resp.status})` : `Request failed (${resp.status})`);
    }
    // On static hosts like Netlify, an unset or misconfigured VITE_API_URL hits
    // the SPA fallback (/* -> /index.html 200) and returns text/html instead of JSON.
    throw new Error(
      `Expected JSON from ${path} but received ${contentType || 'non-JSON response'}. ` +
      'Check that VITE_API_URL points to your deployed RETHINKR FastAPI backend.'
    );
  }

  const data = await resp.json();
  if (!resp.ok) {
    const msg = typeof data === 'object' && data?.detail ? data.detail : `Request failed (${resp.status})`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  getUsers: (role) => request(role ? `/api/users?role=${encodeURIComponent(role)}` : '/api/users'),
  createUser: (payload) =>
    request('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  estimate: (payload) =>
    request('/api/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  scanImage: (file, weightKg, hint) => {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('weight_kg', String(weightKg || 5));
    fd.append('hint', hint || '');
    return request('/api/ai/scan', {
      method: 'POST',
      body: fd,
    });
  },
  getListings: ({ plasticType = 'ALL', status = 'ALL', search = '' } = {}) => {
    const params = new URLSearchParams();
    if (plasticType && plasticType !== 'ALL') params.set('plastic_type', plasticType);
    if (status && status !== 'ALL') params.set('status', status);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return request(`/api/listings${qs ? `?${qs}` : ''}`);
  },
  getListing: (id) => request(`/api/listings/${id}`),
  createListing: (payload) =>
    request('/api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  submitOffer: (listingId, payload) =>
    request(`/api/listings/${listingId}/offers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  acceptOffer: (listingId, offerId) =>
    request(`/api/listings/${listingId}/offers/${offerId}/accept`, {
      method: 'POST',
    }),
  updateStatus: (listingId, payload) =>
    request(`/api/listings/${listingId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getPassport: (batchCode) => request(`/api/passport/${encodeURIComponent(batchCode)}`),
  getImpact: () => request('/api/dashboard/impact'),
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
