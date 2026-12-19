const QUEUE_KEY = 'rethinkr_offline_drafts_v1';

export function getOfflineDrafts() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveOfflineDraft(draft) {
  const drafts = getOfflineDrafts();
  const entry = {
    ...draft,
    draft_id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    saved_at: new Date().toISOString(),
  };
  drafts.unshift(entry);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(drafts));
  window.dispatchEvent(new CustomEvent('rethinkr-drafts-changed'));
  return entry;
}

export function removeOfflineDraft(draftId) {
  const remaining = getOfflineDrafts().filter((d) => d.draft_id !== draftId);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  window.dispatchEvent(new CustomEvent('rethinkr-drafts-changed'));
  return remaining;
}

export function clearOfflineDrafts() {
  localStorage.setItem(QUEUE_KEY, JSON.stringify([]));
  window.dispatchEvent(new CustomEvent('rethinkr-drafts-changed'));
}
