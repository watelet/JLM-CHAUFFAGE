import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { readFile, readdir, lstat, mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname, posix, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { editorialDigests, publicationHistory, makePublicationReceipt } from './publication-receipt.mjs';

export const repository = 'watelet/JLM-CHAUFFAGE';
export const publicOrigin = 'https://www.jlm-chauffage.com';
export const publicDirectory = '/jlm-production-20261206/public';
export const historicalRoutes = Object.freeze(['/', '/contact', '/prestations', '/climatisation', '/les-pompes-a-chaleur-pac', '/les-chaudieres-gaz', '/les-chaudieres-fioul', '/les-centrales-dair', '/reseaux-incendie', '/le-traitement-de-leau', '/les-poeles-a-gaz', '/newpage', '/newpage25da59e1', '/notion-bruit-acoustique', '/newpageff6c84e2', '/partenaires', '/mentions-legales']);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pageFile = route => route === '/' ? 'index.html' : route.slice(1) + '.html';
const protectedRules = Buffer.from('Require all denied\nOptions -Indexes\n');
const adminSecurityRules = Buffer.from(`Options -Indexes
<IfModule mod_headers.c>
  Header always set X-Robots-Tag "noindex, nofollow, noarchive"
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "same-origin"
  Header always set Cache-Control "no-store"
</IfModule>
`);
const staticExtensions = new Set(['.html', '.css', '.js', '.mjs', '.json', '.yml', '.yaml', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.woff', '.woff2', '.ttf', '.otf', '.wasm', '.map', '.txt', '.md', '.webmanifest']);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const fail = code => { throw new PublicationError(code); };
const sftpReadConcurrency = 8, httpReadConcurrency = 4;
export class PublicationError extends Error {
  constructor(code) { super(code); this.name = 'PublicationError'; this.code = code; }
}
function validCommit(value) { return /^[0-9a-f]{40}$/i.test(value || ''); }
function entityDecode(value) { return value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'); }

/** Stop scheduling on failure, but drain every started read before returning. */
async function mapReads(items, concurrency, read) {
  const results = new Array(items.length);
  let next = 0, failure;
  const worker = async () => {
    while (!failure && next < items.length) {
      const index = next++;
      try { results[index] = await read(items[index], index); }
      catch (error) { failure ??= { error }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  if (failure) throw failure.error;
  return results;
}

export function validateConfig(config) {
  if (config?.enabled !== true) fail('PUBLICATION_NOT_ACTIVATED');
  if (config.repository !== repository || config.branch !== 'main' || config.publicOrigin !== publicOrigin || config.publicDirectory !== publicDirectory) fail('PUBLICATION_TARGET_NOT_ALLOWED');
  if (config.sftpRoot !== undefined && config.sftpRoot !== '/' && config.sftpRoot !== publicDirectory) fail('SFTP_ROOT_NOT_ALLOWED');
  return config;
}
/** The physical deployment target stays fixed even when SFTP exposes it as /. */
export function sftpPathFor(logicalPath, sftpRoot = publicDirectory) {
  if (sftpRoot !== '/' && sftpRoot !== publicDirectory) fail('SFTP_ROOT_NOT_ALLOWED');
  if (typeof logicalPath !== 'string' || logicalPath.includes('\\') || posix.normalize(logicalPath) !== logicalPath
      || (logicalPath !== publicDirectory && (!logicalPath.startsWith(publicDirectory + '/') || logicalPath.endsWith('/')))) fail('REMOTE_PATH_NOT_ALLOWED');
  const relative = logicalPath.slice(publicDirectory.length);
  if (relative.split('/').filter(Boolean).some(part => !/^[a-zA-Z0-9_@+.-]+$/.test(part) || part === '.' || part === '..')) fail('REMOTE_PATH_NOT_ALLOWED');
  return sftpRoot === '/' ? relative || '/' : logicalPath;
}

/** No shell/exec capability is passed through this narrow SFTP adapter. */
export function scopedSftpClient(client, sftpRoot = publicDirectory) {
  const remote = value => sftpPathFor(value, sftpRoot);
  return {
    connect: options => client.connect(options),
    end: () => client.end(),
    exists: path => client.exists(remote(path)),
    get: path => client.get(remote(path)),
    put: (data, path) => client.put(data, remote(path)),
    mkdir: (path, recursive) => client.mkdir(remote(path), recursive),
    chmod: (path, mode) => client.chmod(remote(path), mode),
    delete: path => client.delete(remote(path)),
    ...(typeof client.posixRename === 'function' ? {posixRename: (from, to) => client.posixRename(remote(from), remote(to))} : {}),
  };
}

export function hostVerifierFor(pin) {
  if (typeof pin !== 'string' || !/^SHA256:[A-Za-z0-9+/]{43}=?$/.test(pin)) fail('SSH_HOST_KEY_PIN_REQUIRED');
  const expected = Buffer.from(pin.slice(7), 'base64');
  if (expected.length !== 32) fail('SSH_HOST_KEY_PIN_INVALID');
  return key => {
    if (!Buffer.isBuffer(key)) return false;
    const actual = createHash('sha256').update(key).digest();
    return timingSafeEqual(actual, expected);
  };
}
export function connectionOptions(env) {
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/.test(env.IONOS_SFTP_HOST || '') || !env.IONOS_SFTP_USER || !env.IONOS_SFTP_PASSWORD) fail('SSH_CREDENTIALS_REQUIRED');
  if (env.IONOS_SFTP_PORT && env.IONOS_SFTP_PORT !== '22') fail('SSH_PORT_NOT_ALLOWED');
  return {
    host: env.IONOS_SFTP_HOST,
    port: 22,
    username: env.IONOS_SFTP_USER,
    password: env.IONOS_SFTP_PASSWORD,
    hostVerifier: hostVerifierFor(env.IONOS_SFTP_HOST_KEY_SHA256),
    readyTimeout: 20000,
    keepaliveInterval: 15000,
    keepaliveCountMax: 3,
  };
}
export function validateContext(env) {
  if (env.GITHUB_REPOSITORY !== repository || env.GITHUB_REF !== 'refs/heads/main' || !validCommit(env.GITHUB_SHA)) fail('ONLY_MAIN_CAN_PUBLISH');
  if (!/^[0-9]+$/.test(env.GITHUB_RUN_ID || '') || !/^[0-9]+$/.test(env.GITHUB_RUN_ATTEMPT || '1')) fail('GITHUB_RUN_REQUIRED');
  if (!env.GITHUB_TOKEN) fail('GITHUB_READ_TOKEN_REQUIRED');
}
async function githubJson(path, env, fetchImpl) {
  const response = await fetchImpl(`https://api.github.com/repos/${repository}/${path}`, {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'X-GitHub-Api-Version': '2022-11-28' },
    redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) fail('GITHUB_COMPARISON_UNAVAILABLE');
  return response.json();
}
async function referencedUploads(projectRoot) {
  const references = new Set();
  const inspect = value => {
    if (typeof value === 'string' && value.startsWith('/assets/uploads/')) references.add('src' + value);
    else if (value && typeof value === 'object') for (const child of Object.values(value)) inspect(child);
  };
  const walk = async directory => {
    const stat = await lstat(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail('PUBLICATION_CONTENT_NOT_REGULAR');
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) fail('PUBLICATION_CONTENT_NOT_REGULAR');
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && entry.name.endsWith('.json')) inspect(JSON.parse(await readFile(path, 'utf8')));
    }
  };
  await walk(resolve(projectRoot, 'src/content'));
  return references;
}
function doesNotAffectPublication(path, uploads) {
  if (!safeRelative(path)) return false;
  if (['README.md', 'AGENTS.md', 'LICENSE', 'LICENSE.md'].includes(path)) return true;
  // The migration matrix is consumed by the production build, unlike other docs.
  if (path.startsWith('tests/') || (path.startsWith('docs/') && path !== 'docs/matrice-migration.json')) return true;
  // Upload originals are excluded from dist. Only images referenced by the
  // triggering commit's content are optimized and published.
  return /^src\/assets\/uploads\/[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:jpe?g|png|webp)$/i.test(path) && !uploads.has(path);
}
export async function canPublishCommit(env, fetchImpl = fetch, projectRoot = root) {
  validateContext(env);
  const data = await githubJson('git/ref/heads/main', env, fetchImpl);
  if (!validCommit(data?.object?.sha)) fail('GITHUB_HEAD_INVALID');
  const latest = data.object.sha.toLowerCase(), source = env.GITHUB_SHA.toLowerCase();
  if (latest === source) return true;
  // Compare immutable commits, never fetch or build a newer, unapproved checkout.
  const comparison = await githubJson(`compare/${source}...${latest}?per_page=1`, env, fetchImpl);
  if (comparison.status !== 'ahead' || comparison.base_commit?.sha !== source || comparison.merge_base_commit?.sha !== source) return false;
  // GitHub returns at most 300 files on the comparison's first page. Refuse
  // the boundary too, since an omitted 301st file could be publishable.
  if (!Array.isArray(comparison.files) || !comparison.files.length || comparison.files.length >= 300) fail('GITHUB_COMPARISON_INCOMPLETE');
  const uploads = await referencedUploads(projectRoot);
  return comparison.files.every(file => {
    if (!['added', 'removed', 'modified', 'renamed', 'copied', 'changed', 'unchanged'].includes(file.status)) return false;
    if (!doesNotAffectPublication(file.filename, uploads)) return false;
    if (file.status === 'renamed' && typeof file.previous_filename !== 'string') return false;
    return file.previous_filename === undefined || doesNotAffectPublication(file.previous_filename, uploads);
  });
}
function safeRelative(path) {
  return typeof path === 'string' && !path.includes('\\') && posix.normalize(path) === path && !path.startsWith('/') && path.split('/').every(part => /^[a-zA-Z0-9_@+.-]+$/.test(part) && !part.startsWith('.'));
}
export function allowedPublicFile(path) {
  // This proof is created only after the actual HTTP audit, never by a build.
  if (path === 'admin/publication-status.json') return false;
  if (path === 'admin/.htaccess') return true;
  if (!safeRelative(path)) return false;
  if (['robots.txt', 'sitemap.xml', '404.html', ...historicalRoutes.map(pageFile)].includes(path)) return true;
  if (!path.startsWith('assets/') && !path.startsWith('admin/')) return false;
  if (path.startsWith('assets/uploads/') || /(?:^|\/)(?:private|config|uploads)(?:\/|$)/i.test(path)) return false;
  return staticExtensions.has(extname(path).toLowerCase());
}
export function publicationOrder(a, b) {
  const rank = file => file.path.startsWith('assets/') ? 0 : file.path === 'admin/.htaccess' ? 0.5 : file.path.startsWith('admin/') && !file.path.endsWith('.html') ? 1 : file.path.startsWith('admin/') ? 2 : file.path === 'index.html' ? 5 : file.path.endsWith('.html') ? 4 : 3;
  return rank(a) - rank(b) || a.path.localeCompare(b.path, 'en');
}
export async function collectRelease(projectRoot = root) {
  const dist = resolve(projectRoot, 'dist');
  const info = JSON.parse(await readFile(resolve(dist, 'build-info.json'), 'utf8'));
  if (info.mode !== 'production' || !Array.isArray(info.routes) || JSON.stringify([...info.routes].sort()) !== JSON.stringify([...historicalRoutes].sort())) fail('INVALID_PRODUCTION_BUILD');
  const files = [];
  const collect = async relative => {
    const path = resolve(dist, relative), stat = await lstat(path);
    if (stat.isSymbolicLink()) fail('SYMLINK_IN_RELEASE');
    if (stat.isDirectory()) {
      for (const name of (await readdir(path)).sort()) await collect(relative + '/' + name);
      return;
    }
    if (!stat.isFile() || !allowedPublicFile(relative)) fail('UNEXPECTED_PUBLIC_FILE');
    const data = await readFile(path);
    if (relative === 'admin/.htaccess' && !data.equals(adminSecurityRules)) fail('INVALID_ADMIN_SECURITY_RULES');
    files.push({ path: relative, data, bytes: data.length, sha256: sha256(data) });
  };
  for (const path of [...historicalRoutes.map(pageFile), '404.html', 'robots.txt', 'sitemap.xml', 'assets', 'admin']) await collect(path);
  const byPath = new Map(files.map(file => [file.path, file]));
  if (!byPath.has('admin/.htaccess')) fail('ADMIN_SECURITY_RULES_REQUIRED');
  for (const route of historicalRoutes) {
    const html = byPath.get(pageFile(route)).data.toString();
    if (!html.includes(`<link rel="canonical" href="${publicOrigin + route}">`) || !html.includes('<meta name="robots" content="index, follow">') || html.includes('Version de travail')) fail('INVALID_PUBLIC_PAGE');
  }
  if (!byPath.get('robots.txt').data.toString().includes(`Sitemap: ${publicOrigin}/sitemap.xml`) || /^Disallow:\s*\/$/m.test(byPath.get('robots.txt').data.toString())) fail('INVALID_PUBLIC_ROBOTS');
  for (const route of historicalRoutes) if (!byPath.get('sitemap.xml').data.toString().includes(`<loc>${publicOrigin + route}</loc>`)) fail('INVALID_PUBLIC_SITEMAP');
  files.sort(publicationOrder);
  return files;
}
async function readRemote(client, path) {
  const data = await client.get(path);
  if (!Buffer.isBuffer(data)) fail('REMOTE_READ_NOT_BINARY');
  return data;
}
/** Read-only identity checks finish before any staging/backup directory is made. */
export async function assertExistingPublicSite(client) {
  if (await client.exists(publicDirectory) !== 'd') fail('PUBLIC_DIRECTORY_NOT_FOUND');
  await mapReads(historicalRoutes, sftpReadConcurrency, async route => {
    const path = publicDirectory + '/' + pageFile(route);
    if (await client.exists(path) !== '-') fail('PUBLIC_SITE_SENTINEL_MISSING');
    const html = (await readRemote(client, path)).toString('utf8');
    if (!html.includes(`<link rel="canonical" href="${publicOrigin + route}">`)
        || !html.includes('<meta name="robots" content="index, follow">')
        || html.includes('Version de travail')) fail('PUBLIC_SITE_SENTINEL_MISMATCH');
  });
  // Earlier full installations may retain this non-sensitive build receipt.
  // Content-only releases never require or replace it.
  const receiptPath = publicDirectory + '/build-info.json';
  const receiptType = await client.exists(receiptPath);
  if (receiptType !== false) {
    if (receiptType !== '-') fail('PUBLIC_SITE_RECEIPT_INVALID');
    let receipt;
    try { receipt = JSON.parse((await readRemote(client, receiptPath)).toString('utf8')); }
    catch { fail('PUBLIC_SITE_RECEIPT_INVALID'); }
    if (receipt?.mode !== 'production' || !Array.isArray(receipt.routes)
        || JSON.stringify([...receipt.routes].sort()) !== JSON.stringify([...historicalRoutes].sort())) fail('PUBLIC_SITE_RECEIPT_INVALID');
  }
}

/** Cache only within this connection/run; shared promises also deduplicate checks. */
function inspectDirectory(client, directory, directories) {
  sftpPathFor(directory);
  if (!directories.has(directory)) {
    const inspection = (async () => {
      if (directory !== publicDirectory && !await inspectDirectory(client, posix.dirname(directory), directories)) return false;
      const type = await client.exists(directory);
      if (type !== false && type !== 'd') fail('REMOTE_DIRECTORY_NOT_SAFE');
      return type === 'd';
    })();
    directories.set(directory, inspection);
  }
  return directories.get(directory);
}
async function ensureDirectory(client, directory, mode = 0o755, directories = new Map()) {
  sftpPathFor(directory);
  if (!await inspectDirectory(client, publicDirectory, directories)) fail('PUBLIC_DIRECTORY_NOT_FOUND');
  const relative = directory.slice(publicDirectory.length).replace(/^\//, '');
  let current = publicDirectory;
  for (const component of relative.split('/').filter(Boolean)) {
    current += '/' + component;
    if (!await inspectDirectory(client, current, directories)) {
      await client.mkdir(current, false); await client.chmod(current, mode);
      directories.set(current, Promise.resolve(true));
    }
  }
}
export async function putVerified(client, data, destination, mode = 0o644, directories = new Map()) {
  await ensureDirectory(client, posix.dirname(destination), 0o755, directories);
  await client.put(data, destination);
  await client.chmod(destination, mode);
  if (sha256(await readRemote(client, destination)) !== sha256(data)) fail('UPLOAD_HASH_MISMATCH');
}
export async function publicGet(path, fetchImpl, commit) {
  const url = new URL(path, publicOrigin);
  if (url.origin !== publicOrigin) fail('PUBLIC_AUDIT_ORIGIN_NOT_ALLOWED');
  url.searchParams.set('publication-check', commit);
  return fetchImpl(url.toString(), { headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'JLM-Publication-Verification/1.0' }, redirect: 'manual', signal: AbortSignal.timeout(25000) });
}
export async function protectDirectory(client, directory, fetchImpl, commit) {
  if (await client.exists(directory)) fail('PUBLICATION_DIRECTORY_ALREADY_EXISTS');
  await client.mkdir(directory, false);
  await client.chmod(directory, 0o700);
  // The access denial is written before any draft, previous version or manifest.
  await client.put(protectedRules, directory + '/.htaccess');
  await client.chmod(directory + '/.htaccess', 0o600);
  const marker = Buffer.from('publication-protection-' + randomBytes(12).toString('hex'));
  await client.put(marker, directory + '/probe.txt');
  await client.chmod(directory + '/probe.txt', 0o600);
  const path = directory.slice(publicDirectory.length) + '/probe.txt';
  const response = await publicGet(path, fetchImpl, commit);
  if (![403, 404].includes(response.status)) fail('PUBLICATION_DIRECTORY_NOT_PRIVATE');
  const body = Buffer.from(await response.arrayBuffer());
  if (body.includes(marker)) fail('PUBLICATION_DIRECTORY_NOT_PRIVATE');
}
export async function checkAtomicReplacement(client, directory) {
  if (typeof client.posixRename !== 'function') fail('ATOMIC_RENAME_UNAVAILABLE');
  const source = directory + '/rename-source.txt', target = directory + '/rename-target.txt';
  await client.put(Buffer.from('new'), source);
  await client.put(Buffer.from('old'), target);
  await client.posixRename(source, target);
  if ((await readRemote(client, target)).toString() !== 'new') fail('ATOMIC_RENAME_UNAVAILABLE');
}
function localReferences(html) {
  const refs = [];
  for (const match of html.matchAll(/(?:src|href)="([^\"]+)"/g)) refs.push(entityDecode(match[1]));
  for (const match of html.matchAll(/srcset="([^\"]+)"/g)) for (const candidate of entityDecode(match[1]).split(',')) refs.push(candidate.trim().split(/\s+/)[0]);
  return refs.filter(ref => ref.startsWith('/') || ref.startsWith('#'));
}
// A broken connection can interrupt either fetch() or a later body read.
// Only repeat an idempotent public GET; never retry a bad status, hash or SEO check.
async function readForAudit(path, fetchImpl, commit) {
  for (let attempt=0;;attempt++) {
    try {
      const response=await publicGet(path, fetchImpl, commit);
      return {response, body:Buffer.from(await response.arrayBuffer())};
    } catch (error) {
      if (error instanceof PublicationError) throw error;
      const code=error?.cause?.code || error?.code;
      const timeout=error?.name==='TimeoutError';
      const transient=timeout || ['ECONNRESET','EAI_AGAIN','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','EPIPE'].includes(code);
      if (!transient || attempt===1) {
        const category=timeout?'TIMEOUT':transient?'CONNECTION':'READ';
        const scope=path.startsWith('/assets/')?'ASSET':path.startsWith('/admin/')?'ADMIN':'PAGE';
        fail('PUBLIC_'+scope+'_'+category+'_FAILED');
      }
      await new Promise(resolve=>setTimeout(resolve,750));
    }
  }
}
export async function auditPublicRelease(files, commit, fetchImpl = fetch) {
  const byPath = new Map(files.map(file => [file.path, file]));
  const htmlByRoute = new Map(), assets = new Set(), checks = [];
  let portalChecked = false;
  const pages = await mapReads(historicalRoutes, httpReadConcurrency, async route => {
    const {response,body} = await readForAudit(route, fetchImpl, commit);
    const expected = byPath.get(pageFile(route));
    if (response.status !== 200 || sha256(body) !== expected.sha256) fail('PUBLIC_PAGE_MISMATCH');
    const html = body.toString();
    if (!html.includes(`<link rel="canonical" href="${publicOrigin + route}">`) || !html.includes('<meta name="robots" content="index, follow">') || /noindex/i.test(response.headers.get('x-robots-tag') || '')) fail('PUBLIC_SEO_MISMATCH');
    return { route, html, check: { path: route, status: 200, sha256: expected.sha256 } };
  });
  for (const { route, html, check } of pages) {
    htmlByRoute.set(route, html); checks.push(check);
  }
  for (const [route, html] of htmlByRoute) {
    for (const reference of localReferences(html)) {
      const address = new URL(reference, publicOrigin + route);
      if (address.pathname.startsWith('/assets/')) { assets.add(address.pathname.slice(1)); continue; }
      if (reference === '/espace-prive.php') {
        if (!portalChecked) {
          const {response,body} = await readForAudit(reference, fetchImpl, commit);
          if (response.status !== 200 || !body.toString().includes('id="hp-login"')
              || !/no-store/i.test(response.headers.get('cache-control') || '')
              || !/noindex/i.test(response.headers.get('x-robots-tag') || '')) fail('PRIVATE_PORTAL_UNAVAILABLE');
          portalChecked = true;
        }
        continue;
      }
      if (!htmlByRoute.has(address.pathname)) fail('PUBLIC_INTERNAL_LINK_INVALID');
      if (address.hash && !htmlByRoute.get(address.pathname).includes(`id="${decodeURIComponent(address.hash.slice(1))}"`)) fail('PUBLIC_ANCHOR_MISSING');
    }
  }
  if(portalChecked) {
    const path='assets/hydroplan-catalogue.json';
    const {response,body} = await readForAudit('/'+path,fetchImpl,commit);
    if (response.status!==200 || sha256(body)!==byPath.get(path)?.sha256) fail('CATALOGUE_MISMATCH');
    checks.push({path:'/'+path,status:response.status,sha256:sha256(body)});
  }
  const adminDependencies=['admin/admin.js','admin/previews.js','admin/preview.css','admin/media-index.json','admin/media-resolver.js','admin/image-editor.js','admin/image-editor.css','admin/image-framing.js'];
  const resources = await mapReads(['robots.txt', 'sitemap.xml', 'admin/index.html', 'admin/config.yml', ...adminDependencies, ...assets], httpReadConcurrency, async path => {
    const expected = byPath.get(path);
    if (!expected) fail('PUBLIC_RESOURCE_NOT_IN_MANIFEST');
    const {response,body} = await readForAudit('/' + path, fetchImpl, commit);
    if (response.status !== 200 || sha256(body) !== expected.sha256) fail('PUBLIC_RESOURCE_MISMATCH');
    return { path: '/' + path, status: 200, sha256: expected.sha256 };
  });
  checks.push(...resources);
  const {response:missing,body:missingBody} = await readForAudit('/verification-publication-' + commit.slice(0, 12), fetchImpl, commit);
  if (missing.status !== 404 || sha256(missingBody) !== byPath.get('404.html').sha256) fail('PUBLIC_404_MISMATCH');
  checks.push({ path: 'verification-404', status: 404 });
  return checks;
}
async function rollback(client, attempted, backupDirectory, stageDirectory, directories) {
  const failed = [];
  for (const file of [...attempted].reverse()) {
    try {
      const target = publicDirectory + '/' + file.path;
      if (file.previous !== null) {
        const source = backupDirectory + '/' + file.path;
        if (sha256(await readRemote(client, source)) !== sha256(file.previous)) fail('BACKUP_HASH_MISMATCH');
        const temporary = stageDirectory + '/rollback/' + file.path;
        await putVerified(client, file.previous, temporary, 0o644, directories);
        await client.posixRename(temporary, target);
        if (sha256(await readRemote(client, target)) !== sha256(file.previous)) fail('ROLLBACK_HASH_MISMATCH');
      } else if (!file.path.startsWith('assets/')) {
        // Only a file first created by this failed attempt can be removed.
        if (await client.exists(target) === '-') await client.delete(target);
      }
    } catch { failed.push(file.path); }
  }
  return { complete: failed.length === 0, failed, backupDirectory };
}

/** No SFTP call occurs before all release, target, key and main-branch guards pass. */
export async function publishContent({ projectRoot = root, env = process.env, config, clientFactory, fetchImpl = fetch, receiptInputs } = {}) {
  config ??= JSON.parse(await readFile(resolve(projectRoot, 'config/publication.json'), 'utf8'));
  validateConfig(config); validateContext(env);
  const options = connectionOptions(env);
  const files = await collectRelease(projectRoot);
  const report = { commit: env.GITHUB_SHA, publicDirectory, sftpRoot: config.sftpRoot ?? publicDirectory, status: 'pending', files: files.length, changed: 0, phase: 'preflight', checks: [], rollback: null, formReceipt: 'manual_verification_required' };
  if (!await canPublishCommit(env, fetchImpl, projectRoot)) return { ...report, status: 'skipped', reason: 'NEWER_PUBLICATION_INPUTS' };
  const [contentDigests, commits] = receiptInputs
    ? await receiptInputs()
    : await Promise.all([editorialDigests(projectRoot), publicationHistory(projectRoot, env.GITHUB_SHA)]);
  const startedAt = new Date().toISOString();
  const suffix = `${env.GITHUB_SHA.slice(0, 12)}-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT || '1'}`;
  const stageDirectory = `${publicDirectory}/.publication-stage-${suffix}`;
  const backupDirectory = `${publicDirectory}/.publication-backup-${suffix}`;
  const createClient = clientFactory || (async () => { const { default: SftpClient } = await import('ssh2-sftp-client'); return new SftpClient('jlm-publication'); });
  const client = scopedSftpClient(await createClient(), config.sftpRoot ?? publicDirectory);
  const directories = new Map();
  const attempted = [];
  let connected = false, receiptReady = false;
  const receiptPath = publicDirectory + '/admin/publication-status.json';
  const publishReceipt = async (state, reason) => {
    const type = await client.exists(receiptPath);
    if (type !== false && type !== '-') fail('PUBLICATION_RECEIPT_NOT_REGULAR');
    const publicFiles = Object.fromEntries(historicalRoutes.map(route => {
      const file = files.find(item => item.path === pageFile(route));
      return [route, file.sha256];
    }));
    const receipt = makePublicationReceipt({env, state, startedAt, contentDigests, files:publicFiles, commits, reason});
    const data = Buffer.from(JSON.stringify(receipt) + '\n');
    const temporary = stageDirectory + '/publication-status.json';
    await putVerified(client, data, temporary, 0o644, directories);
    await ensureDirectory(client, posix.dirname(receiptPath), 0o755, directories);
    await client.posixRename(temporary, receiptPath);
    const response = await publicGet('/admin/publication-status.json', fetchImpl, env.GITHUB_SHA);
    if (response.status !== 200 || sha256(Buffer.from(await response.arrayBuffer())) !== sha256(data)) fail('PUBLICATION_RECEIPT_NOT_VISIBLE');
  };
  try {
    await client.connect(options); connected = true;
    report.phase = 'identify-target';
    await assertExistingPublicSite(client);
    directories.set(publicDirectory, Promise.resolve(true));
    report.phase = 'inventory';
    const inventory = await mapReads(files, sftpReadConcurrency, async file => {
      const target = publicDirectory + '/' + file.path;
      // Inventory never creates a directory or writes a file. Missing parents
      // are created sequentially only after every read and backup has finished.
      const parentExists = await inspectDirectory(client, posix.dirname(target), directories);
      const type = parentExists ? await client.exists(target) : false;
      if (type !== false && type !== '-') fail('REMOTE_TARGET_NOT_SAFE');
      const previous = type === false ? null : await readRemote(client, target);
      if (previous !== null && sha256(previous) === file.sha256) return null;
      if (historicalRoutes.map(pageFile).includes(file.path) && previous === null) fail('HISTORICAL_PAGE_MISSING');
      return { ...file, previous };
    });
    // mapReads preserves release order regardless of individual read latency.
    const changed = inventory.filter(Boolean);
    report.changed = changed.length;
    report.phase = 'prepare';
    await protectDirectory(client, stageDirectory, fetchImpl, env.GITHUB_SHA);
    directories.set(stageDirectory, Promise.resolve(true));
    await protectDirectory(client, backupDirectory, fetchImpl, env.GITHUB_SHA);
    directories.set(backupDirectory, Promise.resolve(true));
    await checkAtomicReplacement(client, stageDirectory);
    receiptReady = true;
    await publishReceipt('publishing');
    report.phase = 'stage';
    for (const file of changed) await putVerified(client, file.data, stageDirectory + '/' + file.path, 0o644, directories);
    const manifest = Buffer.from(JSON.stringify({ commit: env.GITHUB_SHA, files: files.map(({ path, bytes, sha256 }) => ({ path, bytes, sha256 })) }, null, 2));
    await putVerified(client, manifest, stageDirectory + '/manifest.json', 0o600, directories);
    for (const file of changed) if (file.previous !== null) await putVerified(client, file.previous, backupDirectory + '/' + file.path, 0o600, directories);
    await putVerified(client, Buffer.from(JSON.stringify({ commit: env.GITHUB_SHA, files: changed.map(file => ({ path: file.path, existed: file.previous !== null, sha256: file.previous === null ? null : sha256(file.previous) })) }, null, 2)), backupDirectory + '/manifest.json', 0o600, directories);
    if (!await canPublishCommit(env, fetchImpl, projectRoot)) {
      await publishReceipt('superseded', 'NEWER_PUBLICATION_INPUTS');
      return { ...report, status: 'skipped', reason: 'NEWER_PUBLICATION_INPUTS', stageDirectory, backupDirectory };
    }
    report.phase = 'publish';
    for (const file of changed) {
      await ensureDirectory(client, posix.dirname(publicDirectory + '/' + file.path), 0o755, directories);
      attempted.push(file); // Also covers a lost acknowledgement after a successful rename.
      await client.posixRename(stageDirectory + '/' + file.path, publicDirectory + '/' + file.path);
      if (sha256(await readRemote(client, publicDirectory + '/' + file.path)) !== file.sha256) fail('PUBLISHED_HASH_MISMATCH');
    }
    report.phase = 'verify';
    report.checks = await auditPublicRelease(files, env.GITHUB_SHA, fetchImpl);
    report.status = 'published'; report.phase = 'complete';
    // Content is already publicly verified. A lost receipt acknowledgement must
    // not roll it back and leave a success receipt describing restored pages.
    try { await publishReceipt('published'); }
    catch { report.receiptStatusUnavailable = true; }
    report.stageDirectory = stageDirectory; report.backupDirectory = backupDirectory;
    return report;
  } catch (error) {
    report.status = 'failed'; report.error = error instanceof PublicationError ? error.code : 'PUBLICATION_OPERATION_FAILED';
    if (attempted.length) report.rollback = await rollback(client, attempted, backupDirectory, stageDirectory, directories);
    if (receiptReady) {
      try { await publishReceipt('failed', report.rollback?.complete === false ? 'ROLLBACK_INCOMPLETE' : 'PUBLICATION_FAILED'); }
      catch { report.receiptStatusUnavailable = true; }
    }
    report.stageDirectory = stageDirectory; report.backupDirectory = backupDirectory;
    return report;
  } finally {
    if (connected) { try { await client.end(); } catch { /* Do not expose connection details. */ } }
  }
}
export async function main() {
  let report;
  try { report = await publishContent(); }
  catch (error) { report = { status: 'failed', phase: 'preflight', error: error instanceof PublicationError ? error.code : 'PUBLICATION_CONFIGURATION_UNAVAILABLE' }; }
  const reportDirectory = resolve(root, '.local/publication');
  await mkdir(reportDirectory, { recursive: true, mode: 0o700 });
  await writeFile(resolve(reportDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify({ commit: report.commit, status: report.status, reason: report.reason, phase: report.phase, files: report.files, changed: report.changed, checks: report.checks?.length || 0, error: report.error, rollbackComplete: report.rollback?.complete, receiptStatusUnavailable:report.receiptStatusUnavailable === true }));
  if (report.status === 'failed') process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
