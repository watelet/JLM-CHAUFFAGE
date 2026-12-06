import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { publishContent, canPublishCommit, collectRelease, allowedPublicFile, hostVerifierFor, connectionOptions, validateConfig, historicalRoutes, publicDirectory, publicOrigin, repository } from '../scripts/deploy-content.mjs';

const commit = 'a'.repeat(40), otherCommit = 'b'.repeat(40), hostKey = Buffer.from('local test host key');
const config = { enabled: true, repository, branch: 'main', publicOrigin, publicDirectory };
const env = { GITHUB_REPOSITORY: repository, GITHUB_REF: 'refs/heads/main', GITHUB_SHA: commit, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', GITHUB_TOKEN: 'test-read-token', IONOS_SFTP_HOST: 'test.invalid', IONOS_SFTP_USER: 'test-user', IONOS_SFTP_PASSWORD: 'test-password', IONOS_SFTP_HOST_KEY_SHA256: 'SHA256:' + createHash('sha256').update(hostKey).digest('base64').replace(/=+$/, '') };
const routeFile = route => route === '/' ? 'index.html' : route.slice(1) + '.html';

async function fixture() {
  const directory = await mkdtemp(resolve(tmpdir(), 'jlm-content-publication-'));
  const put = async (path, data) => { const destination = resolve(directory, 'dist', path); await mkdir(dirname(destination), { recursive: true }); await writeFile(destination, data); };
  for (const route of historicalRoutes) await put(routeFile(route), `<!doctype html><html><head><link rel="canonical" href="${publicOrigin + route}"><meta name="robots" content="index, follow"><link href="/assets/styles.css" rel="stylesheet"></head><body id="haut"><h1>${route}</h1><a href="/contact">Contact</a><a href="#haut">Haut</a><img src="/assets/generated/photo.webp" alt="Test"></body></html>`);
  await put('404.html', '<h1>Page introuvable</h1>');
  await put('assets/styles.css', 'body { color: #123; }');
  await put('assets/generated/photo.webp', 'new optimized image');
  await put('admin/index.html', '<h1>Administration</h1>');
  await put('admin/config.yml', 'backend: {name: github}');
  await put('admin/.htaccess', await readFile(new URL('../src/admin/.htaccess', import.meta.url)));
  await put('admin/vendor/chunk.js', 'export const cms = true;');
  await put('admin/vendor/module.wasm', 'compiled module');
  await put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${publicOrigin}/sitemap.xml\n`);
  await put('sitemap.xml', `<urlset>${historicalRoutes.map(route => `<url><loc>${publicOrigin + route}</loc></url>`).join('')}</urlset>`);
  await put('build-info.json', JSON.stringify({ mode: 'production', contentRelease: true, routes: historicalRoutes }));
  await put('api/contact.php', '<?php // must never be published');
  await put('.htaccess', 'ROOT RULES MUST NEVER BE PUBLISHED');
  await mkdir(resolve(directory, 'src/content/pages'), { recursive: true });
  await writeFile(resolve(directory, 'src/content/pages/home.json'), JSON.stringify({ image: { src: '/assets/uploads/referenced.jpg' } }));
  return { directory, put, cleanup: () => rm(directory, { recursive: true, force: true }) };
}
class FakeSftp {
  constructor(options = {}) {
    this.options = options; this.files = new Map(); this.directories = new Set([publicDirectory, publicDirectory + '/assets', publicDirectory + '/admin', publicDirectory + '/api']); this.links = new Set(); this.events = []; this.connectCount = 0;
    for (const route of historicalRoutes) this.files.set(publicDirectory + '/' + routeFile(route), Buffer.from('old page ' + route));
    this.files.set(publicDirectory + '/404.html', Buffer.from('old 404'));
    this.files.set(publicDirectory + '/assets/styles.css', Buffer.from('old stylesheet'));
    this.files.set(publicDirectory + '/assets/ancienne-photo.jpg', Buffer.from('old photo retained'));
    this.files.set(publicDirectory + '/api/contact.php', Buffer.from('LIVE SMTP CODE UNCHANGED'));
    this.files.set(publicDirectory + '/.htaccess', Buffer.from('LIVE ROUTING UNCHANGED'));
    this.initial = new Map([...this.files].map(([key, value]) => [key, Buffer.from(value)]));
  }
  async connect(options) { this.connectCount++; assert.equal(options.port, 22); assert.equal(options.hostVerifier(hostKey), true); this.events.push({ type: 'connect' }); }
  async end() { this.events.push({ type: 'end' }); }
  async exists(path) { return this.links.has(path) ? 'l' : this.directories.has(path) ? 'd' : this.files.has(path) ? '-' : false; }
  async mkdir(path) { this.directories.add(path); this.events.push({ type: 'mkdir', path }); }
  async chmod(path, mode) { this.events.push({ type: 'chmod', path, mode }); }
  async put(data, path) {
    const protectedDirectory = path.match(/^(.*\/\.publication-(?:stage|backup)-[^/]+)\//)?.[1];
    if (protectedDirectory && !path.endsWith('/.htaccess')) assert.ok(this.files.has(protectedDirectory + '/.htaccess'), 'protection required before writing content');
    this.files.set(path, Buffer.from(this.options.corruptUpload && path.includes('/.publication-stage-') && path.endsWith('/assets/generated/photo.webp') ? 'corrupted transfer' : data));
    this.events.push({ type: 'put', path });
  }
  async get(path) { if (!this.files.has(path)) throw Error('missing test path'); return Buffer.from(this.files.get(path)); }
  async posixRename(from, to) {
    if (!this.files.has(from)) throw Error('missing source');
    const rollback = from.includes('/rollback/');
    const publication = from.includes('/.publication-stage-') && !to.includes('/.publication-');
    if (publication && !rollback && this.options.failRename === to && !this.failedOnce) { this.failedOnce = true; throw Error('simulated dropped transfer'); }
    this.files.set(to, this.files.get(from)); this.files.delete(from);
    this.events.push({ type: rollback ? 'rollback' : publication ? 'publish' : 'rename', from, to });
  }
  async delete(path) { this.files.delete(path); this.events.push({ type: 'delete', path }); }
}
function fakeFetch(client, { heads = [commit], publicFailure = false, exposeStage = false, changes = [{ filename: 'src/content/pages/home.json', status: 'modified' }], comparison = {}, comparisonStatus = 200 } = {}) {
  let headCalls = 0;
  return async address => {
    const url = new URL(address);
    if (url.hostname === 'api.github.com') {
      if (url.pathname.includes('/compare/')) {
        assert.ok(url.pathname.startsWith(`/repos/${repository}/compare/${commit}...`));
        return new Response(JSON.stringify({ status: 'ahead', base_commit: { sha: commit }, merge_base_commit: { sha: commit }, files: changes, ...comparison }), { status: comparisonStatus });
      }
      return new Response(JSON.stringify({ object: { sha: heads[Math.min(headCalls++, heads.length - 1)] } }), { status: 200 });
    }
    assert.equal(url.origin, publicOrigin);
    if (url.pathname.startsWith('/.publication-')) return new Response(exposeStage ? client.files.get(publicDirectory + url.pathname) : 'Forbidden', { status: exposeStage ? 200 : 403 });
    if (url.pathname.startsWith('/verification-publication-')) return new Response(client.files.get(publicDirectory + '/404.html'), { status: 404 });
    const path = historicalRoutes.includes(url.pathname) ? routeFile(url.pathname) : url.pathname.slice(1);
    if (publicFailure && path === 'contact.html') return new Response('incorrect public content', { status: 200 });
    const data = client.files.get(publicDirectory + '/' + path);
    return new Response(data || 'Not found', { status: data ? 200 : 404 });
  };
}
async function run(f, client, fetchOptions = {}, envChanges = {}) { return publishContent({ projectRoot: f.directory, config, env: { ...env, ...envChanges }, clientFactory: async () => client, fetchImpl: fakeFetch(client, fetchOptions) }); }
function assertPreviousPages(client) { for (const route of historicalRoutes) assert.deepEqual(client.files.get(publicDirectory + '/' + routeFile(route)), client.initial.get(publicDirectory + '/' + routeFile(route))); }
function assertSensitiveUntouched(client) {
  for (const path of ['api/contact.php', '.htaccess', 'assets/ancienne-photo.jpg']) assert.deepEqual(client.files.get(publicDirectory + '/' + path), client.initial.get(publicDirectory + '/' + path));
}

test('La publication reste désactivée sans configuration et sans empreinte SSH vérifiée', () => {
  assert.throws(() => validateConfig({ ...config, enabled: false }), /NOT_ACTIVATED/);
  assert.throws(() => validateConfig({ ...config, publicDirectory: '/autre-site' }), /TARGET_NOT_ALLOWED/);
  assert.throws(() => connectionOptions({ ...env, IONOS_SFTP_HOST_KEY_SHA256: '' }), /PIN_REQUIRED/);
  const verifier = hostVerifierFor(env.IONOS_SFTP_HOST_KEY_SHA256);
  assert.equal(verifier(hostKey), true);
  assert.equal(verifier(Buffer.from('different server key')), false);
  assert.equal(verifier('not a raw server key'), false);
});

test('Le paquet exclut PHP, configuration privée, photos originales et chemins détournés', async () => {
  for (const path of ['api/contact.php', '.htaccess', 'private/contact.php', 'config/admin.json', 'admin/auth.php', 'assets/uploads/photo.jpg', 'assets/../private/password.txt', 'assets/.env', 'admin/vendor/.htaccess', 'admin/.htaccess.bak', 'admin/../.htaccess']) assert.equal(allowedPublicFile(path), false, path);
  for (const path of ['assets/generated/photo.webp', 'admin/vendor/chunk.js', 'admin/vendor/module.wasm', 'admin/config.yml', 'admin/.htaccess']) assert.equal(allowedPublicFile(path), true, path);
  const f = await fixture();
  try {
    const files = await collectRelease(f.directory);
    assert.ok(!files.some(file => file.path.includes('.php') || file.path === '.htaccess'));
    await f.put('admin/auth.php', '<?php');
    await assert.rejects(collectRelease(f.directory), /UNEXPECTED_PUBLIC_FILE/);
  } finally { await f.cleanup(); }
});

test('Seules les règles de protection fixes de l’administration sont publiables', async () => {
  const f = await fixture();
  try {
    const files = await collectRelease(f.directory);
    const rules = files.find(file => file.path === 'admin/.htaccess');
    assert.ok(rules);
    assert.deepEqual(rules.data, await readFile(new URL('../src/admin/.htaccess', import.meta.url)));
    await f.put('admin/.htaccess', rules.data.toString().replace('no-store', 'public'));
    await assert.rejects(collectRelease(f.directory), /INVALID_ADMIN_SECURITY_RULES/);
    await rm(resolve(f.directory, 'dist/admin/.htaccess'));
    await assert.rejects(collectRelease(f.directory), /ADMIN_SECURITY_RULES_REQUIRED/);
  } finally { await f.cleanup(); }
});

test('Une branche de brouillon ou une version dépassée ne se connecte jamais à IONOS', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    await assert.rejects(run(f, client, {}, { GITHUB_REF: 'refs/heads/cms/draft' }), /ONLY_MAIN/);
    const report = await run(f, client, { heads: [otherCommit] });
    assert.equal(report.status, 'skipped'); assert.equal(client.connectCount, 0); assertPreviousPages(client);
  } finally { await f.cleanup(); }
});

test('Un commit documentaire ou une photo inutilisée ne perd pas la publication demandée', async () => {
  const f = await fixture();
  try {
    for (const heads of [[otherCommit], [commit, otherCommit]]) {
      const client = new FakeSftp();
      const report = await run(f, client, { heads, changes: [
        { filename: 'docs/administration.md', status: 'modified' },
        { filename: 'tests/site.test.mjs', status: 'modified' },
        { filename: 'src/assets/uploads/unpublished-photo.jpg', status: 'added' },
      ] });
      assert.equal(report.status, 'published');
      assert.equal(report.commit, commit, 'the original approved commit remains the published version');
      const manifest = JSON.parse(client.files.get(report.stageDirectory + '/manifest.json').toString());
      assert.equal(manifest.commit, commit);
      assert.ok(!client.events.some(event => event.path?.includes('unpublished-photo')));
      assertSensitiveUntouched(client);
    }
  } finally { await f.cleanup(); }
});

test('Tous les intrants publiables sont comparés, y compris les images référencées et les renommages', async () => {
  const f = await fixture();
  try {
    const changes = [
      { filename: 'src/content/pages/home.json', status: 'modified' },
      { filename: 'src/assets/uploads/referenced.jpg', status: 'modified' },
      { filename: 'src/assets/uploads/referenced.jpg', status: 'removed' },
      { filename: 'src/assets/uploads/new.jpg', previous_filename: 'src/assets/uploads/referenced.jpg', status: 'renamed' },
      { filename: 'docs/old-source.md', previous_filename: 'src/site.mjs', status: 'renamed' },
      { filename: 'src/assets/styles.css', status: 'modified' },
      { filename: 'src/admin/config.yml', status: 'modified' },
      { filename: 'design/accueil/assets/logo.png', status: 'modified' },
      { filename: 'scripts/build.mjs', status: 'modified' },
      { filename: 'config/admin.example.json', status: 'modified' },
      { filename: 'package-lock.json', status: 'modified' },
      { filename: 'docs/matrice-migration.json', status: 'modified' },
      { filename: '.github/workflows/publish.yml', status: 'modified' },
    ];
    for (const change of changes) {
      assert.equal(await canPublishCommit(env, fakeFetch(null, { heads: [otherCommit], changes: [change] }), f.directory), false, change.filename);
    }
    const client = new FakeSftp();
    const report = await run(f, client, { heads: [commit, otherCommit], changes: [changes[1]] });
    assert.equal(report.status, 'skipped');
    assert.equal(report.reason, 'NEWER_PUBLICATION_INPUTS');
    assert.equal(client.events.filter(event => event.type === 'publish').length, 0);
    assertPreviousPages(client);
  } finally { await f.cleanup(); }
});

test('Une comparaison tronquée, indisponible ou une branche réécrite ne permet aucune publication', async () => {
  const f = await fixture();
  try {
    for (const comparison of [
      { status: 'behind' }, { status: 'diverged' },
      { base_commit: { sha: otherCommit } }, { merge_base_commit: { sha: otherCommit } },
    ]) {
      assert.equal(await canPublishCommit(env, fakeFetch(null, { heads: [otherCommit], changes: [{ filename: 'README.md', status: 'modified' }], comparison }), f.directory), false);
    }
    for (const changes of [null, [], Array.from({ length: 300 }, (_, i) => ({ filename: `docs/${i}.md`, status: 'modified' }))]) {
      const client = new FakeSftp();
      await assert.rejects(run(f, client, { heads: [otherCommit], changes }), /GITHUB_COMPARISON_INCOMPLETE/);
      assert.equal(client.connectCount, 0);
    }
    const client = new FakeSftp();
    await assert.rejects(run(f, client, { heads: [otherCommit], comparisonStatus: 503 }), /GITHUB_COMPARISON_UNAVAILABLE/);
    assert.equal(client.connectCount, 0);
  } finally { await f.cleanup(); }
});

test('Les ressources sont publiées avant les pages, avec sauvegarde et vérification publique complète', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    const report = await run(f, client);
    assert.equal(report.status, 'published'); assert.ok(report.checks.length >= 24);
    const published = client.events.filter(event => event.type === 'publish').map(event => event.to.slice(publicDirectory.length + 1));
    assert.ok(published.indexOf('assets/generated/photo.webp') < published.indexOf('contact.html'));
    assert.ok(published.indexOf('admin/.htaccess') < published.indexOf('admin/config.yml'));
    assert.ok(published.indexOf('admin/.htaccess') < published.indexOf('admin/index.html'));
    assert.equal(published.at(-1), 'index.html');
    assert.deepEqual(client.files.get(report.backupDirectory + '/contact.html'), client.initial.get(publicDirectory + '/contact.html'));
    assert.equal(client.events.filter(event => event.type === 'delete').length, 0);
    assertSensitiveUntouched(client);
    assert.equal(report.formReceipt, 'manual_verification_required');
  } finally { await f.cleanup(); }
});

test('Un transfert corrompu est rejeté avant le remplacement des pages', async () => {
  const f = await fixture(), client = new FakeSftp({ corruptUpload: true });
  try {
    const report = await run(f, client);
    assert.equal(report.status, 'failed'); assert.equal(report.error, 'UPLOAD_HASH_MISMATCH');
    assert.equal(client.events.filter(event => event.type === 'publish').length, 0); assertPreviousPages(client); assertSensitiveUntouched(client);
  } finally { await f.cleanup(); }
});

test('Une panne de remplacement restaure les anciens fichiers et conserve les nouvelles photos inutilisées', async () => {
  const f = await fixture(), client = new FakeSftp({ failRename: publicDirectory + '/les-chaudieres-gaz.html' });
  try {
    const report = await run(f, client);
    assert.equal(report.status, 'failed'); assert.equal(report.rollback.complete, true); assertPreviousPages(client); assertSensitiveUntouched(client);
    assert.deepEqual(client.files.get(publicDirectory + '/assets/styles.css'), client.initial.get(publicDirectory + '/assets/styles.css'));
    assert.ok(client.files.has(publicDirectory + '/assets/generated/photo.webp'));
    assert.ok(client.events.some(event => event.type === 'rollback'));
  } finally { await f.cleanup(); }
});

test('Un contrôle public incorrect déclenche le retour aux pages sauvegardées', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    const report = await run(f, client, { publicFailure: true });
    assert.equal(report.error, 'PUBLIC_PAGE_MISMATCH'); assert.equal(report.rollback.complete, true); assertPreviousPages(client); assertSensitiveUntouched(client);
  } finally { await f.cleanup(); }
});

test('Une version devenue dépassée pendant le transfert ne remplace aucun contenu public', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    const report = await run(f, client, { heads: [commit, otherCommit] });
    assert.equal(report.status, 'skipped'); assert.equal(client.events.filter(event => event.type === 'publish').length, 0); assertPreviousPages(client); assertSensitiveUntouched(client);
  } finally { await f.cleanup(); }
});

test('Les sauvegardes accessibles par HTTP et les dossiers distants symboliques bloquent la publication', async () => {
  const f = await fixture();
  try {
    const exposed = new FakeSftp();
    const report = await run(f, exposed, { exposeStage: true });
    assert.equal(report.error, 'PUBLICATION_DIRECTORY_NOT_PRIVATE'); assertPreviousPages(exposed);
    const linked = new FakeSftp(); linked.links.add(publicDirectory + '/assets');
    const linkedReport = await run(f, linked);
    assert.equal(linkedReport.error, 'REMOTE_DIRECTORY_NOT_SAFE'); assertPreviousPages(linked);
  } finally { await f.cleanup(); }
});
