import {createServer} from 'node:http';
import {readFile, readdir} from 'node:fs/promises';
import {extname, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {renderPages, root} from './build.mjs';
import {notFound, paths} from '../src/site.mjs';

const types = {'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.avif':'image/avif','.svg':'image/svg+xml','.woff2':'font/woff2'};
const csp = "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'; frame-src 'none'";

// Rendering fixtures is not a production build: no dist/, release approval or
// private configuration is read or written. assertProductionReady stays intact.
async function fixtures() {
  const pages = new Map(renderPages(false).map(page => [page.path, Buffer.from(page.html)]));
  const assets = new Map();
  for (const directory of ['src/assets', 'design/accueil/assets']) {
    const base = resolve(root, directory);
    for (const name of await readdir(base, {recursive:true})) {
      const type = types[extname(name)];
      if (!type || name.split(/[\\/]/).some(part => part.startsWith('.'))) continue;
      const data = await readFile(resolve(base, name));
      assets.set('/assets/' + name.replaceAll('\\', '/'), {data, type});
    }
  }
  return {pages, assets, missing:Buffer.from(notFound(false))};
}

export async function startAuditServer({port = 0} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Port local invalide.');
  const {pages, assets, missing} = await fixtures();
  let origin;
  const server = createServer((req, res) => {
    const send = (status, data, type='text/plain; charset=utf-8', cache='no-store') => {
      const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const compressed = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && body.length > 256 && /^(text\/|application\/(javascript|json))/.test(type);
      const payload = compressed ? gzipSync(body) : body;
      res.writeHead(status, {'Content-Type':type, 'Content-Length':payload.length, 'Cache-Control':cache, 'Vary':'Accept-Encoding', ...(compressed ? {'Content-Encoding':'gzip'} : {})});
      res.end(req.method === 'HEAD' ? undefined : payload);
    };
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-JLM-Audit', 'local-fixture-no-publication-no-mail');
    if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== new URL(origin).host) {
      req.resume(); send(421, 'Serveur réservé à 127.0.0.1.'); return;
    }
    if (!req.url?.startsWith('/') || req.url.startsWith('//')) {
      req.resume(); send(400, 'Requête locale requise.'); return;
    }
    let path;
    try { path = decodeURIComponent(new URL(req.url, origin).pathname); }
    catch { req.resume(); send(400, 'Adresse invalide.'); return; }
    if (path === '/api/contact.php') {
      req.resume(); send(503, JSON.stringify({ok:false, message:'Audit local : aucun envoi de données ni email.'}), 'application/json'); return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      req.resume(); res.setHeader('Allow', 'GET, HEAD'); send(405, 'Méthode refusée.'); return;
    }
    if (path.includes('\\') || path.split('/').some(part => part.startsWith('.'))) {
      send(404, missing, 'text/html; charset=utf-8'); return;
    }
    const canonical = path === '/home' || path === '/home/' || path === '/index.html' ? '/' : path.endsWith('.html') ? path.slice(0, -5) : path.endsWith('/') && path !== '/' ? path.slice(0, -1) : null;
    if (canonical && paths.includes(canonical)) {
      res.writeHead(301, {'Location':canonical}); res.end(); return;
    }
    if (pages.has(path)) { send(200, pages.get(path), 'text/html; charset=utf-8'); return; }
    // Crawlability is measured against a fixture on loopback only. These robots
    // rules are never written into an uploadable build or deployed publicly.
    if (path === '/robots.txt') { send(200, 'User-agent: *\nAllow: /\n'); return; }
    const asset = assets.get(path);
    if (asset) {
      send(200, asset.data, asset.type, /^image\//.test(asset.type) ? 'public, max-age=604800' : 'public, max-age=3600'); return;
    }
    send(404, missing, 'text/html; charset=utf-8');
  });
  server.on('connect', (_req, socket) => socket.destroy());
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', accept);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  return {origin, server, close:() => new Promise((accept, reject) => server.close(error => error ? reject(error) : accept()))};
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const instance = await startAuditServer({port:Number(process.env.JLM_AUDIT_PORT || 8767)});
  console.log(`Fixture de mesure uniquement : ${instance.origin} — formulaire 503, aucun fichier de publication.`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await instance.close(); process.exit(0); });
}
