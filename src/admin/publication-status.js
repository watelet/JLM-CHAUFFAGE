// This module is shared with the publisher. It never contains an access token
// and only persists content fingerprints, never editable text or images.
const pages = {
  'home.json': '/', 'contact-page.json': '/contact',
  'pages/prestations.json': '/prestations', 'pages/climatisation.json': '/climatisation',
  'pages/les-pompes-a-chaleur-pac.json': '/les-pompes-a-chaleur-pac',
  'pages/les-chaudieres-gaz.json': '/les-chaudieres-gaz',
  'pages/les-chaudieres-fioul.json': '/les-chaudieres-fioul',
  'pages/les-centrales-dair.json': '/les-centrales-dair',
  'pages/reseaux-incendie.json': '/reseaux-incendie',
  'pages/le-traitement-de-leau.json': '/le-traitement-de-leau',
  'pages/les-poeles-a-gaz.json': '/les-poeles-a-gaz', 'pages/newpage.json': '/newpage',
  'pages/newpage25da59e1.json': '/newpage25da59e1',
  'pages/notion-bruit-acoustique.json': '/notion-bruit-acoustique',
  'pages/newpageff6c84e2.json': '/newpageff6c84e2', 'pages/partenaires.json': '/partenaires',
  'pages/mentions-legales.json': '/mentions-legales',
};
export const PUBLIC_ROUTES = Object.freeze(Object.values(pages));
export const CONTENT_ROUTES = Object.freeze(Object.fromEntries([
  ...Object.entries(pages), ['site-content.json', '/'], ['system-pages.json', '/'], ['analytics-copy.json', '/'],
].map(([file, route]) => ['src/content/' + file, route])));
export const EDITABLE_CONTENT_FILES = Object.freeze(Object.keys(CONTENT_ROUTES));
export const STORAGE_KEY = 'jlm-publication-pending-v1';
export const STALE_AFTER_MS = 30 * 60 * 1000;
const STATUS_URL = '/admin/publication-status.json';
const GITHUB_REFS = 'https://api.github.com/repos/watelet/JLM-CHAUFFAGE/git/ref/heads/';
const SHA = /^[a-f0-9]{64}$/, COMMIT = /^[a-f0-9]{40}$/, DIGITS = /^[0-9]+$/;
const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace(/(?:\.(\d{1,3}))?Z$/, (_, fraction = '') => '.' + fraction.padEnd(3, '0') + 'Z');
const exactKeys = (value, keys) => Object.keys(value).length === keys.length && keys.every(key => has(value, key));
const identity = receipt => receipt ? `${receipt.commit}:${receipt.runId}:${receipt.runAttempt}` : null;

export function canonicalJson(value) {
  const ancestors = new Set();
  function encode(item) {
    if (item === null || typeof item === 'boolean' || typeof item === 'string') return JSON.stringify(item);
    if (typeof item === 'number' && Number.isFinite(item)) return JSON.stringify(item);
    if (!Array.isArray(item) && !plainObject(item)) throw new TypeError('Only JSON values can be fingerprinted.');
    if (ancestors.has(item)) throw new TypeError('Circular JSON is not supported.');
    if (Object.getOwnPropertySymbols(item).length) throw new TypeError('Symbol keys are not JSON.');
    ancestors.add(item);
    let result;
    if (Array.isArray(item)) {
      if (Object.keys(item).length !== item.length || !Array.from({ length: item.length }, (_, i) => has(item, i)).every(Boolean)) throw new TypeError('Sparse or extended arrays are not JSON.');
      result = '[' + item.map(encode).join(',') + ']';
    } else result = '{' + Object.keys(item).sort().map(key => JSON.stringify(key) + ':' + encode(item[key])).join(',') + '}';
    ancestors.delete(item);
    return result;
  }
  return encode(value);
}
async function bytesDigest(value) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', value);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function contentDigest(value) { return bytesDigest(new TextEncoder().encode(canonicalJson(value))); }

export function validateReceipt(value, now = Date.now()) {
  if (!plainObject(value) || value.schema !== 1 || !['publishing', 'published', 'failed', 'superseded'].includes(value.state)) throw new Error('Invalid publication receipt.');
  const required = ['schema', 'state', 'commit', 'runId', 'runAttempt', 'startedAt', 'updatedAt'];
  const allowed = value.state === 'published' ? [...required, 'publishedAt', 'contentDigests', 'files', 'commits'] : [...required, ...(has(value, 'reason') ? ['reason'] : [])];
  if (!exactKeys(value, allowed) || !COMMIT.test(value.commit) || typeof value.runId !== 'string' || !DIGITS.test(value.runId) || typeof value.runAttempt !== 'string' || !DIGITS.test(value.runAttempt)) throw new Error('Invalid publication receipt.');
  if (![value.startedAt, value.updatedAt].every(iso) || Date.parse(value.updatedAt) < Date.parse(value.startedAt) || Date.parse(value.updatedAt) > now + 60000) throw new Error('Invalid publication time.');
  if (value.state === 'published') {
    if (!iso(value.publishedAt) || Date.parse(value.publishedAt) < Date.parse(value.startedAt) || Date.parse(value.publishedAt) > Date.parse(value.updatedAt)) throw new Error('Invalid publication time.');
    if (!plainObject(value.contentDigests) || !exactKeys(value.contentDigests, EDITABLE_CONTENT_FILES) || !Object.values(value.contentDigests).every(hash => typeof hash === 'string' && SHA.test(hash))) throw new Error('Invalid content fingerprints.');
    if (!plainObject(value.files) || !exactKeys(value.files, PUBLIC_ROUTES) || !Object.values(value.files).every(hash => typeof hash === 'string' && SHA.test(hash))) throw new Error('Invalid public fingerprints.');
    if (!Array.isArray(value.commits) || !value.commits.length || value.commits.length > 100 || value.commits.some(commit => typeof commit !== 'string' || !COMMIT.test(commit)) || new Set(value.commits).size !== value.commits.length || !value.commits.includes(value.commit)) throw new Error('Invalid publication ancestry.');
  } else if (has(value, 'reason')) {
    const reasons = value.state === 'failed' ? ['PUBLICATION_FAILED', 'ROLLBACK_INCOMPLETE'] : value.state === 'superseded' ? ['NEWER_PUBLICATION_INPUTS'] : [];
    if (!reasons.includes(value.reason)) throw new Error('Invalid publication reason.');
  }
  return value;
}

function readPending(storage) {
  if (!storage) return [];
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return [];
  if (raw.length > 18000) throw new Error('Invalid pending publication.');
  const value = JSON.parse(raw);
  if (!plainObject(value) || !exactKeys(value, ['schema', 'pending']) || value.schema !== 1 || !Array.isArray(value.pending) || value.pending.length > EDITABLE_CONTENT_FILES.length) throw new Error('Invalid pending publication.');
  const fields = ['id', 'file', 'digest', 'requestedAt', 'publishConfirmed', 'baseline', 'expectedCommit'];
  const files = new Set();
  for (const item of value.pending) {
    if (!plainObject(item) || !exactKeys(item, fields) || !/^[a-f0-9-]{36}$/.test(item.id) || !has(CONTENT_ROUTES, item.file) || files.has(item.file) || !SHA.test(item.digest) || !iso(item.requestedAt) || typeof item.publishConfirmed !== 'boolean' || !(item.expectedCommit === null || typeof item.expectedCommit === 'string' && COMMIT.test(item.expectedCommit)) || !(item.baseline === null || /^[a-f0-9]{40}:[0-9]+:[0-9]+$/.test(item.baseline))) throw new Error('Invalid pending publication.');
    files.add(item.file);
  }
  return value.pending;
}
function entryInfo(entry, config) {
  const file = entry?.get?.('path'), collection = entry?.get?.('collection'), slug = entry?.get?.('slug');
  if (!has(CONTENT_ROUTES, file) || !/^[a-z0-9_-]+$/.test(collection || '') || !/^[a-z0-9_-]+$/.test(slug || '')) throw new Error('Unknown editable entry.');
  const configured = config?.collections?.find(item => item.name === collection)?.files?.find(item => item.name === slug && item.file === file);
  if (!configured) throw new Error('Unknown editable entry.');
  const data = entry.get('data');
  // Decap's pinned JSON formatter uses JSON.stringify. Optional undefined
  // fields are omitted there, and undefined array entries become null.
  const serialized = JSON.stringify(data?.toJS ? data.toJS() : data);
  return { file, branch: `cms/${collection}/${slug}`, data: JSON.parse(serialized) };
}
function safeStorage() { try { return globalThis.localStorage; } catch { return undefined; } }
function dateLabel(value) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

export function createPublicationMonitor({ fetchImpl = globalThis.fetch, storage = safeStorage(), eventTarget = globalThis.window, now = () => Date.now(), onChange = () => {}, pollMs = 5000, requestTimeoutMs = 10000 } = {}) {
  let pending = [], receipt = null, readFailed = true, storageFailed = !storage, trackingFailed = false, busy = 0;
  let interval = null, refreshPromise = null, stopped = false, revision = 0, configured = null;
  const entryIds = new WeakMap();
  try { pending = readPending(storage); } catch { storageFailed = true; trackingFailed = true; }
  function emit() {
    let state = 'waiting', label = 'Vérification en attente', detail = 'La confirmation de mise en ligne du site est en cours de lecture.';
    const recent = pending.length && pending.every(item => now() - Date.parse(item.requestedAt) < STALE_AFTER_MS);
    const relevantFailure = receipt?.state === 'failed' && (!pending.length || pending.some(item => item.baseline !== identity(receipt) && Date.parse(receipt.updatedAt) >= Date.parse(item.requestedAt)));
    if (busy) { state = 'publishing'; label = 'Publication en cours'; detail = 'Vos modifications sont transmises pour publication. La mise en ligne sera vérifiée.'; }
    else if (trackingFailed) detail = 'Le suivi de cette demande n’a pas pu être établi. La mise en ligne n’est pas encore confirmée.';
    else if (readFailed) detail = pending.length ? 'La confirmation du serveur est indisponible. Vos modifications ne sont pas encore confirmées en ligne.' : 'La confirmation du serveur est indisponible pour le moment.';
    else if (relevantFailure) {
      state = 'failed'; label = 'Publication non confirmée';
      detail = receipt.reason === 'ROLLBACK_INCOMPLETE' ? 'La publication a rencontré une erreur. L’état du site doit être vérifié avant toute nouvelle publication.' : 'La dernière publication a échoué. Les changements demandés ne sont pas confirmés sur le site.';
    } else if (pending.length) {
      if (recent && pending.every(item => item.expectedCommit)) { state = 'publishing'; label = 'Publication en cours'; }
      detail = pending.some(item => !item.publishConfirmed) ? 'La validation de la demande de publication est attendue. Aucune mise en ligne n’est encore confirmée.' : pending.some(item => !item.expectedCommit) ? 'L’identification de cette version n’a pas pu être confirmée. La vérification automatique ne peut pas attester sa mise en ligne.' : 'Les modifications sont enregistrées. Les vérifications et la mise en ligne doivent encore être confirmées.';
      if (!recent) { state = 'waiting'; label = 'Vérification en attente'; detail = 'La mise en ligne prend plus de temps que prévu. Vérifiez à nouveau sans republier vos changements.'; }
      if (receipt?.state === 'publishing' && now() - Date.parse(receipt.updatedAt) >= STALE_AFTER_MS) { state = 'waiting'; label = 'Vérification en attente'; detail = 'La dernière confirmation du serveur est ancienne. Vérifiez à nouveau sans republier vos changements.'; }
    } else if (receipt?.state === 'published') { state = 'published'; label = 'Site mis à jour'; detail = `Dernière mise en ligne vérifiée le ${dateLabel(receipt.publishedAt)}.`; }
    else if (receipt && now() - Date.parse(receipt.updatedAt) < STALE_AFTER_MS) { state = 'publishing'; label = 'Publication en cours'; detail = receipt.state === 'superseded' ? 'Une version plus récente doit être vérifiée et mise en ligne.' : 'Le serveur prépare les pages et vérifie leur mise en ligne.'; }
    else detail = 'Aucune confirmation récente de mise en ligne n’est disponible. Vous pouvez vérifier à nouveau.';
    if (storageFailed) detail += ' Le suivi ne peut pas être conservé après fermeture de cet onglet.';
    const view = { state, label, detail, pendingCount: pending.length, retry: state !== 'published', publishedAt: !pending.length && !readFailed && receipt?.state === 'published' ? receipt.publishedAt : null };
    onChange(view);
    return view;
  }
  function updatePending(mutator) {
    let current = pending;
    if (storage && !storageFailed) { try { current = readPending(storage); } catch { storageFailed = true; } }
    pending = mutator(current);
    revision++;
    if (storage && !storageFailed) { try { storage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, pending })); } catch { storageFailed = true; } }
    emit();
  }
  async function request(url, json = true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetchImpl(url, { cache: 'no-store', credentials: url.startsWith('/') ? 'same-origin' : 'omit', redirect: 'error', signal: controller.signal, headers: { Accept: json ? 'application/json' : 'text/html' } });
      if (!response.ok) throw new Error('Publication verification unavailable.');
      if (json) {
        const text = await response.text();
        if (text.length > 65536) throw new Error('Publication receipt too large.');
        return JSON.parse(text);
      }
      return response.arrayBuffer();
    } finally { clearTimeout(timer); }
  }
  async function branchHead(branch) {
    try {
      const value = await request(GITHUB_REFS + branch);
      return value?.ref === 'refs/heads/' + branch && typeof value?.object?.sha === 'string' && COMMIT.test(value.object.sha) ? value.object.sha : null;
    } catch { return null; }
  }
  function replaceById(id, transform) { updatePending(items => items.map(item => item.id === id ? transform(item) : item)); }
  async function beforePublish({ entry }) {
    busy++; trackingFailed = false; emit();
    try {
      const info = entryInfo(entry, configured), id = globalThis.crypto.randomUUID();
      const item = { id, file: info.file, digest: await contentDigest(info.data), requestedAt: new Date(now()).toISOString(), publishConfirmed: false, baseline: identity(receipt), expectedCommit: null };
      entryIds.set(entry, id);
      updatePending(items => [...items.filter(value => value.file !== info.file), item]);
      const expectedCommit = await branchHead(info.branch);
      replaceById(id, value => ({ ...value, expectedCommit }));
    } catch { trackingFailed = true; }
    finally { busy--; emit(); }
    // Returning field data would change the entry inside Decap.
  }
  async function afterPublish({ entry }) {
    busy++; emit();
    try {
      const info = entryInfo(entry, configured), digest = await contentDigest(info.data), id = entryIds.get(entry);
      const current = pending.find(item => item.file === info.file && item.digest === digest && (!id || item.id === id));
      if (!current && id) return; // A later request for this file superseded this event.
      if (!current) throw new Error('Publication event has no matching request.');
      replaceById(current.id, value => ({ ...value, publishConfirmed: true }));
    } catch { trackingFailed = true; }
    finally { busy--; emit(); }
    await refresh();
  }
  async function refresh() {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      try {
        const value = validateReceipt(await request(STATUS_URL), now());
        receipt = value; readFailed = false;
        const version = revision;
        if (value.state === 'published' && !busy && !trackingFailed) {
          const candidates = pending.filter(item => item.publishConfirmed && item.expectedCommit && value.commits.includes(item.expectedCommit) && value.contentDigests[item.file] === item.digest && (!item.baseline || identity(value) !== item.baseline));
          const routes = [...new Set(candidates.map(item => CONTENT_ROUTES[item.file]))];
          for (const route of routes) {
            const query = new URLSearchParams({ 'publication-check': value.commit });
            const bytes = await request(route + '?' + query, false);
            if (await bytesDigest(bytes) !== value.files[route]) throw new Error('Published page differs from receipt.');
          }
          if (candidates.length && version === revision) {
            const ids = new Set(candidates.map(item => item.id));
            updatePending(items => items.filter(item => !ids.has(item.id)));
          }
        }
      } catch { readFailed = true; }
      return emit();
    })().finally(() => { refreshPromise = null; });
    return refreshPromise;
  }
  function storageChanged(event) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    try { pending = readPending(storage); revision++; trackingFailed = false; readFailed = true; emit(); void refresh(); }
    catch { storageFailed = true; trackingFailed = true; emit(); }
  }
  return {
    register(CMS, config) {
      configured = config;
      CMS.registerEventListener({ name: 'prePublish', handler: beforePublish });
      CMS.registerEventListener({ name: 'postPublish', handler: afterPublish });
    },
    start() {
      if (interval !== null) return;
      stopped = false; emit(); void refresh();
      interval = setInterval(() => { if (!stopped) void refresh(); }, pollMs);
      eventTarget?.addEventListener?.('storage', storageChanged);
    },
    stop() { stopped = true; clearInterval(interval); interval = null; eventTarget?.removeEventListener?.('storage', storageChanged); },
    refresh, view: emit,
  };
}
