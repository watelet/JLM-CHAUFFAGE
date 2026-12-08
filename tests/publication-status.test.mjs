import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { canonicalJson, contentDigest, validateReceipt, createPublicationMonitor, CONTENT_ROUTES, EDITABLE_CONTENT_FILES, PUBLIC_ROUTES, STORAGE_KEY, STALE_AFTER_MS } from '../src/admin/publication-status.js';

const NOW = Date.parse('2026-12-08T10:00:00.000Z');
const main = 'a'.repeat(40), draft = 'b'.repeat(40), old = 'c'.repeat(40), later = 'd'.repeat(40);
const home = 'src/content/home.json', contact = 'src/content/contact-page.json';
const html = '<!doctype html><title>Le site publié</title>', hash = value => createHash('sha256').update(value).digest('hex');
const config = { collections: [{ name: 'pages', files: EDITABLE_CONTENT_FILES.map((file, i) => ({ file, name: i === 0 ? 'accueil' : 'page' + i })) }] };
const entry = (file, data) => {
  const fileConfig = config.collections[0].files.find(item => item.file === file);
  const value = { path: file, collection: 'pages', slug: fileConfig?.name || 'unknown', data: { toJS: () => data } };
  return { get: key => value[key] };
};
const storage = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; };
async function published(overrides = {}, data = {}) {
  const base = {
    schema: 1, state: 'published', commit: main, runId: '23', runAttempt: '1',
    startedAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW + 1000).toISOString(), publishedAt: new Date(NOW + 1000).toISOString(),
    contentDigests: Object.fromEntries(await Promise.all(EDITABLE_CONTENT_FILES.map(async file => [file, await contentDigest(data[file] ?? { unchanged: true })]))),
    files: Object.fromEntries(PUBLIC_ROUTES.map(route => [route, hash(html)])), commits: [main, draft],
  };
  return { ...base, ...overrides };
}
function progress(state = 'publishing', overrides = {}) {
  return { schema: 1, state, commit: main, runId: '23', runAttempt: '1', startedAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString(), ...overrides };
}
function harness({ store = storage(), events } = {}) {
  const handlers = {}, calls = [], views = [];
  const state = { receipt: null, clock: NOW + 1000, draftCommit: draft, mainCommit: main, page: html, networkFailure: false, githubFailure: false };
  const monitor = createPublicationMonitor({ storage: store, eventTarget: events, now: () => state.clock, onChange: view => views.push(view), fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.startsWith('https://api.github.com/')) {
      if (state.githubFailure) return new Response('Unavailable', { status: 503 });
      const branch = url.split('/git/ref/heads/')[1];
      return Response.json({ ref: 'refs/heads/' + branch, object: { sha: branch === 'main' ? state.mainCommit : state.draftCommit } });
    }
    if (state.networkFailure) throw new Error('Temporary outage');
    if (url === '/admin/publication-status.json') return state.receipt ? Response.json(state.receipt) : new Response('Not found', { status: 404 });
    return new Response(state.page, { status: 200 });
  } });
  monitor.register({ registerEventListener: ({ name, handler }) => { handlers[name] = handler; } }, config);
  return { monitor, handlers, state, calls, views, store };
}

test('les empreintes utilisent un JSON déterministe, strict et commun aux vingt fichiers éditables', async () => {
  assert.equal(canonicalJson({ z: [3, { b: false, a: 'é' }], a: null }), '{"a":null,"z":[3,{"a":"é","b":false}]}');
  assert.equal(await contentDigest({ b: 2, a: 1 }), hash('{"a":1,"b":2}'));
  assert.equal(await contentDigest({ b: 2, a: 1 }), await contentDigest({ a: 1, b: 2 }));
  assert.notEqual(await contentDigest([1, 2]), await contentDigest([2, 1]));
  for (const bad of [undefined, NaN, Infinity, new Date(), 1n, { a: undefined }, [undefined], new Array(2)]) assert.throws(() => canonicalJson(bad));
  const circular = {}; circular.self = circular; assert.throws(() => canonicalJson(circular));
  const registry = JSON.parse(await readFile(new URL('../src/content/page-registry.json', import.meta.url)));
  assert.equal(EDITABLE_CONTENT_FILES.length, 20);
  assert.deepEqual(PUBLIC_ROUTES, registry.pages.map(page => page.path));
  for (const page of registry.pages) assert.equal(CONTENT_ROUTES['src/content/' + page.file], page.path);
});

test('un reçu incomplet, contradictoire ou contenant des champs inconnus est rejeté', async () => {
  const value = await published();
  assert.equal(validateReceipt(value, NOW + 2000), value);
  for (const bad of [
    { ...value, token: 'forbidden' }, { ...value, files: {} }, { ...value, contentDigests: { [home]: 'a'.repeat(64) } },
    { ...value, commits: [draft] }, { ...value, commits: [main, main] }, { ...value, commits: new Array(101).fill(main) },
    { ...value, publishedAt: '2026-02-31T10:00:00.000Z' }, { ...value, publishedAt: new Date(NOW + 90000).toISOString() },
    { ...progress(), contentDigests: value.contentDigests }, { ...progress('failed'), reason: 'SMTP password' },
  ]) assert.throws(() => validateReceipt(bad, NOW + 2000));
  assert.equal(validateReceipt(progress('failed', { reason: 'ROLLBACK_INCOMPLETE' }), NOW + 2000).state, 'failed');
});

test('prePublish seul ne confirme jamais une mise en ligne, même avec un reçu et un contenu identiques', async () => {
  const h = harness(), data = { h1: 'Une nouvelle page' }, item = entry(home, data);
  h.state.receipt = await published({}, { [home]: data });
  await h.monitor.refresh();
  assert.equal(h.monitor.view().label, 'Site mis à jour');
  assert.equal(await h.handlers.prePublish({ entry: item }), undefined);
  await h.monitor.refresh();
  assert.equal(h.monitor.view().label, 'Publication en cours');
  assert.equal(h.monitor.view().pendingCount, 1);
  await h.handlers.postPublish({ entry: item });
  assert.notEqual(h.monitor.view().state, 'published', 'the baseline run cannot confirm a new request');
});

test('seuls postPublish, le commit attendu, les données attendues et la page publique concordants confirment le site', async () => {
  const h = harness(), data = { h1: 'Texte privé avant publication' }, item = entry(home, data);
  await h.monitor.refresh();
  await h.handlers.prePublish({ entry: item });
  const stored = h.store.getItem(STORAGE_KEY);
  assert.equal(stored.includes(data.h1), false);
  assert.equal(stored.includes('token'), false);
  assert.equal(JSON.parse(stored).pending[0].expectedCommit, draft);
  h.state.receipt = await published({ commit: old, commits: [old] }, { [home]: data });
  await h.handlers.postPublish({ entry: item });
  assert.notEqual(h.monitor.view().state, 'published', 'old build with same JSON cannot confirm replaced image bytes');
  h.state.receipt = await published({}, { [home]: { h1: 'Une autre modification' } });
  await h.monitor.refresh(); assert.notEqual(h.monitor.view().state, 'published');
  h.state.receipt = await published({}, { [home]: data });
  h.state.page = 'page still in cache';
  await h.monitor.refresh(); assert.equal(h.monitor.view().label, 'Vérification en attente');
  h.state.page = html;
  await h.monitor.refresh();
  assert.equal(h.monitor.view().label, 'Site mis à jour');
  assert.equal(h.monitor.view().pendingCount, 0);
  assert.deepEqual(JSON.parse(h.store.getItem(STORAGE_KEY)).pending, []);
  assert.ok(h.calls.some(call => call.url.startsWith('/?publication-check=')));
  assert.ok(h.calls.every(call => call.options.cache === 'no-store' && !call.options.headers.Authorization));
  assert.equal(h.calls.filter(call => call.url.startsWith('https:')).length, 1);
});

test('une photo remplacée au même chemin attend sa révision publiée, son commit et le nouvel HTML', async () => {
  const h = harness();
  const previous = { hero: { image: { src: '/assets/uploads/photo.webp', alt: 'Installation conservée', revision: '11111111-1111-4111-8111-111111111111' } } };
  const next = structuredClone(previous);
  next.hero.image.revision = '22222222-2222-4222-8222-222222222222';
  const oldHtml = '<img src="/assets/generated/photo-1111111111111111-640.webp" alt="Installation conservée">';
  const newHtml = '<img src="/assets/generated/photo-2222222222222222-640.webp" alt="Installation conservée">';
  const files = Object.fromEntries(PUBLIC_ROUTES.map(route => [route, hash(html)]));
  const oldReceipt = await published({ commit: old, commits: [old], runId: '22', files: { ...files, '/': hash(oldHtml) } }, { [home]: previous });
  const nextReceipt = await published({ files: { ...files, '/': hash(newHtml) } }, { [home]: next });
  const item = entry(home, next);
  assert.equal(previous.hero.image.src, next.hero.image.src);
  assert.notEqual(await contentDigest(previous), await contentDigest(next));
  h.state.receipt = oldReceipt;
  h.state.page = oldHtml;
  await h.monitor.refresh();

  await h.handlers.prePublish({ entry: item });
  const pending = () => JSON.parse(h.store.getItem(STORAGE_KEY)).pending;
  const assertWaiting = message => {
    assert.notEqual(h.monitor.view().state, 'published', message);
    assert.equal(h.monitor.view().pendingCount, 1, message);
    assert.equal(pending().length, 1, message);
  };
  assert.equal(pending()[0].expectedCommit, draft);
  assert.equal(pending()[0].digest, await contentDigest(next));
  h.state.receipt = nextReceipt;
  h.state.page = newHtml;
  await h.monitor.refresh();
  assertWaiting('even a matching release cannot clear a request without postPublish');
  assert.equal(pending()[0].publishConfirmed, false);

  h.state.receipt = oldReceipt;
  h.state.page = oldHtml;
  await h.handlers.postPublish({ entry: item });
  assertWaiting('the previous photo publication must not confirm the replacement');
  assert.equal(pending()[0].publishConfirmed, true);
  h.state.receipt = { ...nextReceipt, commits: [main, old] };
  await h.monitor.refresh();
  assertWaiting('matching data without the expected draft commit is insufficient');
  h.state.receipt = { ...nextReceipt, contentDigests: { ...nextReceipt.contentDigests, [home]: await contentDigest(previous) } };
  await h.monitor.refresh();
  assertWaiting('matching ancestry with the previous image revision is insufficient');
  h.state.receipt = nextReceipt;
  await h.monitor.refresh();
  assertWaiting('a cached page still pointing at the old binary must not confirm the release');
  h.state.page = newHtml;
  await h.monitor.refresh();
  assert.equal(h.monitor.view().state, 'published');
  assert.equal(h.monitor.view().pendingCount, 0);
  assert.deepEqual(pending(), []);
  assert.ok(h.calls.some(call => call.url === '/?publication-check=' + main));
  assert.ok(h.calls.every(call => !call.options.method || call.options.method === 'GET'), 'the monitor never starts a publication');
});

test('un échec, un reçu absent, un délai prolongé et une panne réseau ne deviennent jamais verts', async () => {
  const h = harness(), item = entry(home, { title: 'En cours' });
  await h.handlers.prePublish({ entry: item }); await h.handlers.postPublish({ entry: item });
  assert.equal(h.monitor.view().label, 'Vérification en attente');
  h.state.receipt = progress('failed', { reason: 'PUBLICATION_FAILED', updatedAt: new Date(NOW + 1000).toISOString() });
  await h.monitor.refresh(); assert.equal(h.monitor.view().state, 'failed');
  h.state.receipt = progress(); h.state.clock += STALE_AFTER_MS + 1;
  await h.monitor.refresh(); assert.equal(h.monitor.view().label, 'Vérification en attente');
  h.state.networkFailure = true;
  await h.monitor.refresh(); assert.equal(h.monitor.view().label, 'Vérification en attente');
  assert.equal(h.monitor.view().pendingCount, 1);
});

test('la dernière publication du même fichier remplace la précédente, et chaque fichier reste suivi', async () => {
  const h = harness(), first = entry(home, { title: 'Version 1' }), second = entry(home, { title: 'Version 2' }), other = entry(contact, { title: 'Contact modifié' });
  await h.handlers.prePublish({ entry: first }); await h.handlers.postPublish({ entry: first });
  h.state.draftCommit = later;
  await h.handlers.prePublish({ entry: second }); await h.handlers.postPublish({ entry: second });
  await h.handlers.prePublish({ entry: other }); await h.handlers.postPublish({ entry: other });
  assert.equal(h.monitor.view().pendingCount, 2);
  h.state.receipt = await published({}, { [home]: { title: 'Version 1' }, [contact]: { title: 'Contact modifié' } });
  await h.monitor.refresh(); assert.equal(h.monitor.view().pendingCount, 2);
  h.state.receipt = await published({ commits: [main, later] }, { [home]: { title: 'Version 2' }, [contact]: { title: 'Contact modifié' } });
  await h.monitor.refresh(); assert.equal(h.monitor.view().pendingCount, 0); assert.equal(h.monitor.view().state, 'published');
});

test('le rechargement reprend les empreintes en attente sans texte ni faux succès', async () => {
  const store = storage(), first = harness({ store }), data = { title: 'Retrouver ma publication' }, item = entry(home, data);
  await first.handlers.prePublish({ entry: item }); await first.handlers.postPublish({ entry: item });
  const reopened = harness({ store });
  assert.equal(reopened.monitor.view().pendingCount, 1);
  reopened.state.receipt = await published({ commits: [main, old] }, { [home]: data });
  await reopened.monitor.refresh(); assert.notEqual(reopened.monitor.view().state, 'published');
  reopened.state.receipt = await published({}, { [home]: data });
  await reopened.monitor.refresh(); assert.equal(reopened.monitor.view().state, 'published');
});

test('les champs optionnels suivent le JSON réellement enregistré par Decap', async () => {
  const h = harness(), data = { title: 'Une page', optionalImage: undefined, sections: [{ title: 'Partie', caption: undefined }], optionalValues: [undefined, 'texte'] }, item = entry(home, data);
  const formatter = await readFile(new URL('../node_modules/decap-cms-core/src/formats/json.ts', import.meta.url), 'utf8');
  assert.ok(formatter.includes('JSON.stringify(orderKeys(data, sortedKeys), null, 2)'));
  await h.handlers.prePublish({ entry: item }); await h.handlers.postPublish({ entry: item });
  h.state.receipt = await published({}, { [home]: JSON.parse(JSON.stringify(data)) });
  await h.monitor.refresh();
  assert.equal(h.monitor.view().state, 'published');
  assert.throws(() => canonicalJson(data), 'the shared JSON canonicalizer remains strict');
});

test('un événement retardé d’une version remplacée ne confirme ni ne bloque la demande suivante', async () => {
  const h = harness(), first = entry(home, { title: 'Texte identique' }), second = entry(home, { title: 'Texte identique' });
  await h.handlers.prePublish({ entry: first });
  h.state.draftCommit = later;
  await h.handlers.prePublish({ entry: second });
  await h.handlers.postPublish({ entry: first });
  h.state.receipt = await published({}, { [home]: { title: 'Texte identique' } });
  await h.monitor.refresh();
  assert.notEqual(h.monitor.view().state, 'published');
  assert.equal(JSON.parse(h.store.getItem(STORAGE_KEY)).pending[0].publishConfirmed, false);
  await h.handlers.postPublish({ entry: second });
  h.state.receipt = await published({ commits: [main, later] }, { [home]: { title: 'Texte identique' } });
  await h.monitor.refresh();
  assert.equal(h.monitor.view().state, 'published');
});

test('un échec ancien ne remplace pas le suivi d’une nouvelle demande par une erreur sans rapport', async () => {
  const h = harness();
  h.state.receipt = progress('failed', { reason: 'PUBLICATION_FAILED' });
  await h.monitor.refresh(); assert.equal(h.monitor.view().state, 'failed');
  const item = entry(home, { title: 'Nouvelle demande après l’échec' });
  await h.handlers.prePublish({ entry: item }); await h.handlers.postPublish({ entry: item });
  assert.equal(h.monitor.view().label, 'Publication en cours');
  h.state.receipt = progress('failed', { commit: old, runId: '22', reason: 'PUBLICATION_FAILED' });
  await h.monitor.refresh();
  assert.equal(h.monitor.view().label, 'Publication en cours', 'failure older than the current request is not attributed to it');
});

test('une panne GitHub ne remplace jamais le commit du brouillon par celui de main, même lors d’une relance', async () => {
  const h = harness(), data = { title: 'Identification de version' }, item = entry(home, data);
  h.state.githubFailure = true;
  await h.handlers.prePublish({ entry: item }); await h.handlers.postPublish({ entry: item });
  h.state.receipt = await published({}, { [home]: data });
  const count = h.calls.filter(call => call.url.startsWith('https:')).length;
  await h.monitor.refresh(); await h.monitor.refresh();
  assert.equal(h.calls.filter(call => call.url.startsWith('https:')).length, count);
  assert.notEqual(h.monitor.view().state, 'published');
  h.state.githubFailure = false;
  await h.monitor.refresh();
  assert.notEqual(h.monitor.view().state, 'published');
  assert.equal(h.calls.filter(call => call.url.startsWith('https:')).length, 1);
  assert.ok(!h.calls.some(call => call.url.endsWith('/main')));
  assert.equal(JSON.parse(h.store.getItem(STORAGE_KEY)).pending[0].expectedCommit, null);
});

test('un autre onglet reprend une publication et un onglet inactif affiche la dernière date réellement vérifiée', async () => {
  const store = storage(), events = new Map();
  const idle = harness({ store, events: { addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) } });
  idle.state.receipt = await published(); idle.state.clock += 86400000;
  idle.monitor.start();
  try {
    await idle.monitor.refresh();
    assert.equal(idle.monitor.view().state, 'published');
    assert.match(idle.monitor.view().detail, /Dernière mise en ligne vérifiée/);
    const active = harness({ store }), item = entry(home, { title: 'Autre onglet' });
    await active.handlers.prePublish({ entry: item }); await active.handlers.postPublish({ entry: item });
    events.get('storage')({ key: STORAGE_KEY }); await idle.monitor.refresh();
    assert.equal(idle.monitor.view().pendingCount, 1);
    assert.notEqual(idle.monitor.view().state, 'published');
  } finally { idle.monitor.stop(); }
});

test('les chemins hors configuration et le stockage corrompu ne peuvent pas produire de confirmation', async () => {
  const h = harness(), unknown = entry('src/content/../../private/config.json', { secret: 'never persist' });
  await h.handlers.prePublish({ entry: unknown });
  assert.equal(h.calls.length, 0); assert.notEqual(h.monitor.view().state, 'published');
  const store = storage(); store.setItem(STORAGE_KEY, '{"schema":1,"pending":[{"file":"private.json"}]}');
  const invalid = harness({ store });
  invalid.state.receipt = await published();
  await invalid.monitor.refresh();
  assert.notEqual(invalid.monitor.view().state, 'published');
  assert.match(invalid.monitor.view().detail, /suivi ne peut pas être conservé/);
  const source = await readFile(new URL('../src/admin/admin.js', import.meta.url), 'utf8');
  assert.ok(source.indexOf('publicationMonitor.register(window.CMS,config)') < source.indexOf('window.CMS.init('));
  assert.ok(source.includes('Modifications enregistrées. Mise en ligne en cours.'));
});
