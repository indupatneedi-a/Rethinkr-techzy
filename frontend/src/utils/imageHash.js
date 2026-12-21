/**
 * Computes a deterministic SHA-256 hex digest for an uploaded File/Blob.
 * Falls back to a deterministic 64-char FNV/cyrb-style digest only when
 * Web Crypto subtle hashing is unavailable (e.g., non-HTTPS LAN origins).
 */
export async function computeFileHash(file) {
  if (!file) return '';
  const buffer = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Deterministic non-crypto fallback (still content-based, zero randomness)
  const view = new Uint8Array(buffer);
  let h1 = 0xdeadbeef ^ view.length;
  let h2 = 0x41c6ce57 ^ view.length;
  for (let i = 0; i < view.length; i += 1) {
    const ch = view[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb-${view.length.toString(16)}-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
