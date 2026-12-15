import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { publishContent, canPublishCommit, collectRelease, allowedPublicFile, hostVerifierFor, connectionOptions, validateConfig, sftpPathFor, scopedSftpClient, historicalRoutes, publicDirectory, publicOrigin, repository } from '../scripts/deploy-content.mjs';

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
  for(const name of ['admin.js','previews.js','preview.css','media-index.json','media-resolver.js','image-editor.js','image-editor.css','image-framing.js']) await put('admin/'+name,'TEST_ADMIN_DEPENDENCY');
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
    this.options = options; this.files = new Map(); this.directories = new Set([publicDirectory, publicDirectory + '/assets', publicDirectory + '/admin', publicDirectory + '/api']); this.links = new Set(); this.events = []; this.transportCalls = []; this.connectCount = 0;
    for (const route of historicalRoutes) this.files.set(publicDirectory + '/' + routeFile(route), Buffer.from(`<!doctype html><html><head><link rel="canonical" href="${publicOrigin + route}"><meta name="robots" content="index, follow"></head><body>old page ${route}</body></html>`));
    this.files.set(publicDirectory + '/404.html', Buffer.from('old 404'));
    this.files.set(publicDirectory + '/assets/styles.css', Buffer.from('old stylesheet'));
    this.files.set(publicDirectory + '/assets/ancienne-photo.jpg', Buffer.from('old photo retained'));
    this.files.set(publicDirectory + '/api/contact.php', Buffer.from('LIVE SMTP CODE UNCHANGED'));
    this.files.set(publicDirectory + '/.htaccess', Buffer.from('LIVE ROUTING UNCHANGED'));
    this.initial = new Map([...this.files].map(([key, value]) => [key, Buffer.from(value)]));
  }
  transportPath(path, method) {
    this.transportCalls.push({method,path});
    if (!this.options.chroot) return path;
    assert.ok(path.startsWith('/'), 'virtual SFTP path must be absolute');
    return publicDirectory + (path === '/' ? '' : path);
  }
  async connect(options) { this.connectCount++; assert.equal(options.port, 22); assert.equal(options.hostVerifier(hostKey), true); this.events.push({ type: 'connect' }); }
  async end() { this.events.push({ type: 'end' }); }
  async exists(path) { path=this.transportPath(path,'exists'); return this.links.has(path) ? 'l' : this.directories.has(path) ? 'd' : this.files.has(path) ? '-' : false; }
  async mkdir(path) { path=this.transportPath(path,'mkdir'); this.directories.add(path); this.events.push({ type: 'mkdir', path }); }
  async chmod(path, mode) { path=this.transportPath(path,'chmod'); this.events.push({ type: 'chmod', path, mode }); }
  async put(data, path) {
    path=this.transportPath(path,'put');
    const protectedDirectory = path.match(/^(.*\/\.publication-(?:stage|backup)-[^/]+)\//)?.[1];
    if (protectedDirectory && !path.endsWith('/.htaccess')) assert.ok(this.files.has(protectedDirectory + '/.htaccess'), 'protection required before writing content');
    this.files.set(path, Buffer.from(this.options.corruptUpload && path.includes('/.publication-stage-') && path.endsWith('/assets/generated/photo.webp') ? 'corrupted transfer' : data));
    this.events.push({ type: 'put', path });
  }
  async get(path) { path=this.transportPath(path,'get'); if (!this.files.has(path)) throw Error('missing test path'); return Buffer.from(this.files.get(path)); }
  async posixRename(from, to) {
    from=this.transportPath(from,'rename-from');to=this.transportPath(to,'rename-to');
    if (!this.files.has(from)) throw Error('missing source');
    const rollback = from.includes('/rollback/');
    const publication = from.includes('/.publication-stage-') && !to.includes('/.publication-');
    if (publication && !rollback && this.options.failRename === to && !this.failedOnce) { this.failedOnce = true; throw Error('simulated dropped transfer'); }
    this.files.set(to, this.files.get(from)); this.files.delete(from);
    if (to.endsWith('/admin/publication-status.json')) (this.receipts ??= []).push(JSON.parse(this.files.get(to).toString()));
    this.events.push({ type: to.endsWith('/admin/publication-status.json') ? 'receipt' : rollback ? 'rollback' : publication ? 'publish' : 'rename', from, to });
  }
  async delete(path) { path=this.transportPath(path,'delete'); this.files.delete(path); this.events.push({ type: 'delete', path }); }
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
async function run(f, client, fetchOptions = {}, envChanges = {}, configChanges = {}) { return publishContent({ projectRoot: f.directory, config: {...config,...configChanges}, env: { ...env, ...envChanges }, clientFactory: async () => client, fetchImpl: fakeFetch(client, fetchOptions), receiptInputs:async()=>[{'src/content/home.json':'c'.repeat(64)},[commit]] }); }
function assertPreviousPages(client) { for (const route of historicalRoutes) assert.deepEqual(client.files.get(publicDirectory + '/' + routeFile(route)), client.initial.get(publicDirectory + '/' + routeFile(route))); }
function assertSensitiveUntouched(client) {
  for (const path of ['api/contact.php', '.htaccess', 'assets/ancienne-photo.jpg']) assert.deepEqual(client.files.get(publicDirectory + '/' + path), client.initial.get(publicDirectory + '/' + path));
}
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
function observeTransport(client, { readDelay = () => 1, failGet, httpPending = () => 0 } = {}) {
  const observed = { pendingReads: 0, maximumReads: 0, pendingWrites: 0, maximumWrites: 0, completedReads: [], firstMutationReads: null, violations: [] };
  for (const method of ['exists', 'get']) {
    const original = client[method].bind(client);
    client[method] = async path => {
      observed.pendingReads++; observed.maximumReads = Math.max(observed.maximumReads, observed.pendingReads);
      try {
        await delay(readDelay(method, path));
        if (method === 'get' && path === failGet) throw Error('simulated inventory read failure');
        return await original(path);
      } finally { observed.pendingReads--; observed.completedReads.push({ method, path }); }
    };
  }
  for (const method of ['mkdir', 'chmod', 'put', 'posixRename', 'delete', 'end']) {
    const original = client[method].bind(client);
    client[method] = async (...args) => {
      if (observed.pendingReads || httpPending()) observed.violations.push({ method, reads: observed.pendingReads, http: httpPending() });
      observed.firstMutationReads ??= [...observed.completedReads];
      observed.pendingWrites++; observed.maximumWrites = Math.max(observed.maximumWrites, observed.pendingWrites);
      try { await delay(1); return await original(...args); }
      finally { observed.pendingWrites--; }
    };
  }
  return observed;
}
function installRemoteRelease(client, files) {
  for (const file of files) {
    const path = publicDirectory + '/' + file.path;
    client.files.set(path, Buffer.from(file.data));
    for (let parent = dirname(path); parent.startsWith(publicDirectory); parent = dirname(parent)) client.directories.add(parent);
  }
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
    assert.deepEqual(client.receipts.map(receipt=>receipt.state), ['publishing','published']);
    assert.equal(client.receipts[0].contentDigests, undefined);
    const receipt=client.receipts.at(-1);
    assert.equal(receipt.commit,commit);
    assert.deepEqual(receipt.commits,[commit]);
    assert.equal(receipt.files['/'],createHash('sha256').update(client.files.get(publicDirectory+'/index.html')).digest('hex'));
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
    assert.deepEqual(client.receipts.map(receipt=>receipt.state),['publishing','failed']);
    assert.equal(client.receipts.at(-1).files,undefined);
    assert.equal(client.receipts.at(-1).reason,'PUBLICATION_FAILED');
  } finally { await f.cleanup(); }
});

test('Un reçu de réussite ne peut pas être embarqué dans les fichiers à publier',async()=>{
  assert.equal(allowedPublicFile('admin/publication-status.json'),false);
  const f=await fixture();
  try{
    await f.put('admin/publication-status.json',JSON.stringify({state:'published'}));
    await assert.rejects(collectRelease(f.directory),/UNEXPECTED_PUBLIC_FILE/);
  }finally{await f.cleanup();}
});

test('Une confirmation du reçu perdue après audit ne restaure pas le site derrière un reçu vert',async()=>{
  const f=await fixture(),client=new FakeSftp();
  try{
    const baseFetch=fakeFetch(client);
    const fetchImpl=async address=>{
      const url=new URL(address);
      if(url.pathname==='/admin/publication-status.json' && client.receipts?.at(-1)?.state==='published') throw new Error('receipt response lost');
      return baseFetch(address);
    };
    const report=await publishContent({projectRoot:f.directory,config,env,clientFactory:async()=>client,fetchImpl,receiptInputs:async()=>[{'src/content/home.json':'c'.repeat(64)},[commit]]});
    assert.equal(report.status,'published');
    assert.equal(report.receiptStatusUnavailable,true);
    assert.equal(report.rollback,null);
    assert.equal(client.events.some(event=>event.type==='rollback'),false);
    const receipt=client.receipts.at(-1);
    assert.equal(receipt.state,'published');
    assert.equal(receipt.files['/'],createHash('sha256').update(client.files.get(publicDirectory+'/index.html')).digest('hex'));
    assertSensitiveUntouched(client);
  }finally{await f.cleanup();}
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


test('La racine SFTP virtuelle est explicite et ne modifie jamais la cible physique autorisée',()=>{
  assert.equal(sftpPathFor(publicDirectory),publicDirectory);
  assert.equal(sftpPathFor(publicDirectory+'/assets/photo.webp'),publicDirectory+'/assets/photo.webp');
  assert.equal(sftpPathFor(publicDirectory,'/'),'/');
  assert.equal(sftpPathFor(publicDirectory+'/assets/photo.webp','/'),'/assets/photo.webp');
  assert.equal(sftpPathFor(publicDirectory+'/.publication-stage-test/.htaccess','/'),'/.publication-stage-test/.htaccess');
  assert.doesNotThrow(()=>validateConfig({...config,sftpRoot:'/'}));
  for(const sftpRoot of ['',null,'/other-site',publicDirectory+'/assets'])assert.throws(()=>validateConfig({...config,sftpRoot}),/SFTP_ROOT_NOT_ALLOWED/);
  assert.throws(()=>validateConfig({...config,publicDirectory:'/',sftpRoot:'/'}),/PUBLICATION_TARGET_NOT_ALLOWED/);
  for(const bad of ['/','/private/contact.php',publicDirectory+'-other/index.html',publicDirectory+'/../private/contact.php',publicDirectory+'/assets/../../private/contact.php',publicDirectory+'/assets//photo.webp',publicDirectory+'/assets/./photo.webp',publicDirectory+'\\private\\contact.php']){
    assert.throws(()=>sftpPathFor(bad,'/'),/REMOTE_PATH_NOT_ALLOWED/,bad);
  }
  const adapter=scopedSftpClient({},'/');
  assert.equal(adapter.exec,undefined);assert.equal(adapter.shell,undefined);assert.equal(adapter.posixRename,undefined);
});

test('Un compte chrooté publie et restaure par les seuls chemins virtuels sans accéder au privé',async()=>{
  const f=await fixture();
  try{
    for(const failRename of [undefined,publicDirectory+'/les-chaudieres-gaz.html']){
      const client=new FakeSftp({chroot:true,failRename});
      const report=await run(f,client,{},{},{sftpRoot:'/'});
      assert.equal(report.publicDirectory,publicDirectory);assert.equal(report.sftpRoot,'/');
      assert.equal(report.status,failRename?'failed':'published');
      if(failRename){assert.equal(report.rollback.complete,true);assertPreviousPages(client);}
      assertSensitiveUntouched(client);
      assert.ok(client.transportCalls.some(call=>call.path==='/index.html' && call.method==='get'));
      assert.ok(client.transportCalls.some(call=>call.path.startsWith('/.publication-stage-') && call.method==='put'));
      for(const call of client.transportCalls){
        assert.ok(call.path.startsWith('/'));assert.equal(call.path.startsWith(publicDirectory),false,call.path);
        assert.equal(call.path.includes('/private/'),false);assert.equal(call.path.includes('/api/'),false);assert.equal(call.path.includes('contact.php'),false);
      }
      const firstWrite=client.transportCalls.findIndex(call=>['put','mkdir','chmod','delete','rename-from','rename-to'].includes(call.method));
      for(const route of historicalRoutes)assert.ok(client.transportCalls.slice(0,firstWrite).some(call=>call.method==='get' && call.path==='/'+routeFile(route)),route);
    }
  }finally{await f.cleanup();}
});

test('Sans option chroot, une racine SFTP différente échoue sans tentative de secours ni écriture',async()=>{
  const f=await fixture(),client=new FakeSftp({chroot:true});
  try{
    const report=await run(f,client);
    assert.equal(report.error,'PUBLIC_DIRECTORY_NOT_FOUND');
    assert.deepEqual(client.transportCalls,[{method:'exists',path:publicDirectory}]);
    assert.equal(client.events.some(event=>['put','mkdir','chmod','publish','rollback'].includes(event.type)),false);
  }finally{await f.cleanup();}
});

test('Les sentinelles du site refusent une mauvaise racine avant toute écriture',async()=>{
  const f=await fixture();
  try{
    for(const kind of ['wrong-canonical','preview','missing-route','symlink-route','invalid-receipt']){
      const client=new FakeSftp({chroot:true});
      if(kind==='wrong-canonical')client.files.set(publicDirectory+'/index.html',Buffer.from('<link rel="canonical" href="https://other.invalid/"><meta name="robots" content="index, follow">'));
      if(kind==='preview')client.files.set(publicDirectory+'/contact.html',Buffer.from(`<link rel="canonical" href="${publicOrigin}/contact"><meta name="robots" content="noindex, nofollow">`));
      if(kind==='missing-route')client.files.delete(publicDirectory+'/prestations.html');
      if(kind==='symlink-route')client.links.add(publicDirectory+'/prestations.html');
      if(kind==='invalid-receipt')client.files.set(publicDirectory+'/build-info.json',Buffer.from(JSON.stringify({mode:'preview',routes:historicalRoutes})));
      const report=await run(f,client,{},{},{sftpRoot:'/'});
      assert.equal(report.status,'failed',kind);assert.equal(report.phase,'identify-target',kind);
      assert.match(report.error,/PUBLIC_SITE_(?:SENTINEL_(?:MISSING|MISMATCH)|RECEIPT_INVALID)/,kind);
      assert.equal(client.transportCalls.some(call=>!['exists','get'].includes(call.method)),false,kind);
      assertSensitiveUntouched(client);
    }
    const client=new FakeSftp({chroot:true});
    client.files.set(publicDirectory+'/build-info.json',Buffer.from(JSON.stringify({mode:'production',routes:historicalRoutes})));
    const report=await run(f,client,{},{},{sftpRoot:'/'});
    assert.equal(report.status,'published');
    assert.equal(client.files.get(publicDirectory+'/build-info.json').toString(),JSON.stringify({mode:'production',routes:historicalRoutes}));
  }finally{await f.cleanup();}
});

test('L’inventaire borne les lectures à huit, compare tous les contenus et termine avant toute écriture', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    for (let index = 0; index < 24; index++) await f.put(`assets/test-${String(index).padStart(2, '0')}.js`, `new content ${index}`);
    const files = await collectRelease(f.directory);
    installRemoteRelease(client, files);
    const changedPath = publicDirectory + '/assets/test-04.js';
    const changedFile = files.find(file => file.path === 'assets/test-04.js');
    client.files.set(changedPath, Buffer.from('old content 4'));
    assert.equal(client.files.get(changedPath).length, changedFile.bytes, 'equal sizes must not bypass content hashing');
    const observed = observeTransport(client);
    const report = await run(f, client);
    assert.equal(report.status, 'published'); assert.equal(report.changed, 1);
    assert.ok(observed.maximumReads > 1); assert.ok(observed.maximumReads <= 8);
    assert.equal(observed.pendingReads, 0); assert.equal(observed.maximumWrites, 1); assert.deepEqual(observed.violations, []);
    for (const file of files) assert.ok(observed.firstMutationReads.some(read => read.method === 'get' && read.path === publicDirectory + '/' + file.path), file.path);
    for (const directory of ['assets', 'assets/generated', 'admin', 'admin/vendor']) {
      assert.equal(client.transportCalls.filter(call => call.method === 'exists' && call.path === publicDirectory + '/' + directory).length, 1, directory);
    }
    for (let index = 0; index < 24; index++) {
      if (index === 4) continue;
      const path = publicDirectory + `/assets/test-${String(index).padStart(2, '0')}.js`;
      assert.equal(client.transportCalls.filter(call => call.method === 'get' && call.path === path).length, 1, 'every unchanged asset is read and hashed');
    }
    assert.deepEqual(client.events.filter(event => event.type === 'publish').map(event => event.to), [changedPath]);
    assert.deepEqual(client.files.get(changedPath), changedFile.data);

    // A validated directory from the previous connection must not be trusted
    // after a subsequent run encounters a link at the same path.
    client.links.add(publicDirectory + '/admin/vendor');
    const mutationCount = client.events.filter(event => ['put', 'mkdir', 'chmod', 'publish'].includes(event.type)).length;
    const second = await run(f, client, {}, { GITHUB_RUN_ATTEMPT: '2' });
    assert.equal(second.error, 'REMOTE_DIRECTORY_NOT_SAFE'); assert.equal(second.phase, 'inventory');
    assert.equal(client.events.filter(event => ['put', 'mkdir', 'chmod', 'publish'].includes(event.type)).length, mutationCount);
  } finally { await f.cleanup(); }
});

test('Une erreur de lecture arrête la file et attend les lectures en vol avant de fermer sans écrire', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    for (let index = 0; index < 24; index++) await f.put(`assets/a-${String(index).padStart(2, '0')}.js`, `content ${index}`);
    const files = await collectRelease(f.directory); installRemoteRelease(client, files);
    const failGet = publicDirectory + '/assets/a-00.js';
    const observed = observeTransport(client, { failGet, readDelay: (method, path) => method === 'get' && path.includes('/assets/a-') ? path === failGet ? 1 : 15 : 1 });
    const report = await run(f, client);
    assert.equal(report.status, 'failed'); assert.equal(report.phase, 'inventory');
    assert.equal(report.error, 'PUBLICATION_OPERATION_FAILED'); assert.equal(report.rollback, null);
    assert.ok(observed.maximumReads > 1); assert.ok(observed.maximumReads <= 8);
    assert.equal(observed.pendingReads, 0); assert.deepEqual(observed.violations, []);
    const assetReads = observed.completedReads.filter(read => read.method === 'get' && read.path.includes('/assets/a-'));
    assert.ok(assetReads.length > 1 && assetReads.length <= 8, 'only already-started workers finish after the failure');
    assert.equal(client.events.some(event => ['put', 'mkdir', 'chmod', 'publish', 'rollback'].includes(event.type)), false);
    assert.equal(client.events.at(-1).type, 'end');
    const countAtReturn = observed.completedReads.length;
    await delay(20); assert.equal(observed.completedReads.length, countAtReturn, 'no late read survives connection teardown');
  } finally { await f.cleanup(); }
});

test('Les dossiers imbriqués symboliques sont refusés avant la lecture des fichiers et avant toute création', async () => {
  const f = await fixture(), client = new FakeSftp();
  try {
    for (let index = 0; index < 12; index++) await f.put(`assets/linked/nested/image-${index}.webp`, 'photo');
    client.links.add(publicDirectory + '/assets/linked');
    const observed = observeTransport(client);
    const report = await run(f, client);
    assert.equal(report.error, 'REMOTE_DIRECTORY_NOT_SAFE'); assert.equal(report.phase, 'inventory');
    assert.equal(client.transportCalls.filter(call => call.method === 'exists' && call.path === publicDirectory + '/assets/linked').length, 1);
    assert.equal(client.transportCalls.some(call => call.path.startsWith(publicDirectory + '/assets/linked/')), false);
    assert.equal(client.events.some(event => ['put', 'mkdir', 'chmod', 'publish'].includes(event.type)), false);
    assert.deepEqual(observed.violations, []); assert.equal(observed.pendingReads, 0);
  } finally { await f.cleanup(); }
});

test('Les lectures HTTP restent bornées à six et se terminent avant un éventuel retour aux sauvegardes', async () => {
  const f = await fixture();
  try {
    for (const failurePath of [null, '/contact', '/assets/styles.css']) {
      const client = new FakeSftp();
      let pending = 0, maximum = 0;
      const observed = observeTransport(client, { httpPending: () => pending });
      const baseFetch = fakeFetch(client);
      const fetchImpl = async address => {
        const url = new URL(address);
        const response = await baseFetch(address);
        if (url.hostname === 'api.github.com') return response;
        pending++; maximum = Math.max(maximum, pending);
        return {
          status: response.status, headers: response.headers,
          arrayBuffer: async () => {
            try {
              await delay(url.pathname === failurePath ? 1 : 10);
              return url.pathname === failurePath ? Buffer.from('invalid public bytes') : await response.arrayBuffer();
            } finally { pending--; }
          },
        };
      };
      const report = await publishContent({ projectRoot: f.directory, config, env, clientFactory: async () => client, fetchImpl, receiptInputs:async()=>[{'src/content/home.json':'c'.repeat(64)},[commit]] });
      assert.ok(maximum > 1 && maximum <= 6); assert.equal(pending, 0); assert.deepEqual(observed.violations, []);
      assert.equal(observed.maximumWrites, 1);
      if (failurePath) {
        assert.equal(report.error, failurePath === '/contact' ? 'PUBLIC_PAGE_MISMATCH' : 'PUBLIC_RESOURCE_MISMATCH');
        assert.equal(report.rollback.complete, true); assertPreviousPages(client); assertSensitiveUntouched(client);
      } else {
        assert.equal(report.status, 'published');
        assert.deepEqual(report.checks.slice(0, historicalRoutes.length).map(check => check.path), historicalRoutes, 'report order must not depend on response latency');
        assert.ok(report.checks.some(check => check.path === '/assets/generated/photo.webp'));
        assert.equal(report.checks.at(-1).status, 404);
      }
    }
  } finally { await f.cleanup(); }
});

test('Le contrôle public tolère une seule coupure de lecture et restaure la sauvegarde si elle persiste', async () => {
  const f=await fixture();
  try {
    for(const persistent of [false,true]) {
      const client=new FakeSftp(), read=fakeFetch(client);
      let calls=0;
      const fetchImpl=async address=>{
        const response=await read(address);
        if(new URL(address).pathname==='/contact' && (++calls===1 || persistent)) {
          return {status:200, headers:response.headers, arrayBuffer:async()=>{
            throw new TypeError('terminated',{cause:{code:'UND_ERR_SOCKET'}});
          }};
        }
        return response;
      };
      const report=await publishContent({projectRoot:f.directory,config,env,clientFactory:async()=>client,fetchImpl,receiptInputs:async()=>[{'src/content/home.json':'c'.repeat(64)},[commit]]});
      assert.equal(calls,2);
      assert.equal(report.status,persistent?'failed':'published');
      if(persistent){
        assert.equal(report.error,'PUBLIC_PAGE_CONNECTION_FAILED');
        assert.equal(report.rollback.complete,true);
        assertPreviousPages(client);
      }else assert.ok(report.checks.some(c=>c.path==='/contact' && c.status===200));
    }
  }finally{await f.cleanup()}
});
