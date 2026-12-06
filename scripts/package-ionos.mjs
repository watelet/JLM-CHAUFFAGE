import {readFile, readdir, mkdir, writeFile, lstat, chmod} from 'node:fs/promises';
import {resolve, dirname, posix} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const digest = value => createHash('sha256').update(value).digest('hex');
const safeRoute = route => route === '/' || /^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(route);

async function collect(directory, prefix = '') {
  const found = [];
  for (const name of (await readdir(directory)).sort()) {
    const path = resolve(directory, name);
    const info = await lstat(path);
    if (info.isSymbolicLink()) throw Error('Paquet refusé : lien symbolique.');
    const relative = prefix + name;
    if (info.isDirectory()) found.push(...await collect(path, relative + '/'));
    else if (info.isFile()) found.push({path:relative, data:await readFile(path)});
    else throw Error('Paquet refusé : type de fichier non régulier.');
  }
  return found;
}

function protection(authUserFile, stagingOrigin) {
  if (!authUserFile && !stagingOrigin) return {
    mode:'deny-all',
    rules:'# Préproduction verrouillée : définir le chemin privé .htpasswd avant ouverture.\nRequire all denied\n',
  };
  if (!authUserFile || !stagingOrigin) throw Error('Fournir ensemble --auth-user-file et --staging-origin.');
  // Only a pathname is accepted, never password material or an Apache expression.
  if (!/^\/[A-Za-z0-9_./-]+\/\.htpasswd$/.test(authUserFile)
      || posix.normalize(authUserFile) !== authUserFile
      || !authUserFile.includes('/private/')) {
    throw Error('AuthUserFile doit être un chemin absolu normalisé vers private/.htpasswd.');
  }
  let url;
  try { url = new URL(stagingOrigin); } catch { throw Error('Origine de préproduction invalide.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash
      || url.pathname !== '/' || !/^[a-z0-9.-]+$/.test(url.hostname)
      || ['jlm-chauffage.com','www.jlm-chauffage.com'].includes(url.hostname)) {
    throw Error('Utiliser une origine HTTPS de préproduction distincte du site public, sans chemin.');
  }
  return {
    mode:'http-basic',
    rules:`# Préproduction : authentification obligatoire, identifiants hors de public/.\nAuthType Basic\nAuthName "Preproduction JLM"\nAuthUserFile "${authUserFile}"\n<RequireAll>\nRequire valid-user\nRequire expr "%{HTTPS} == 'on'"\n</RequireAll>\nRewriteEngine On\nRewriteCond %{HTTP_HOST} !^${url.hostname.replace(/\./g,'\\.')}\$ [NC]\nRewriteRule ^ - [F,END]\n`,
  };
}

// POSIX ustar archive, stable ordering, timestamps and ownership. No shell command.
function archive(entries) {
  const chunks = [];
  const directories = new Set(['']);
  for (const entry of entries) {
    const components = entry.path.split('/');
    for(let i=1;i<components.length;i++) directories.add(components.slice(0,i).join('/')+'/');
  }
  const directoryEntries = [...directories].sort().map(path=>({path,data:Buffer.alloc(0),directory:true}));
  for (const entry of [...directoryEntries,...entries]) {
    const header = Buffer.alloc(512);
    const path = 'jlm-preproduction/' + entry.path;
    if (Buffer.byteLength(path) > 100) throw Error('Nom trop long pour le paquet ustar.');
    header.write(path, 0, 100, 'utf8');
    const number = (value, offset, length) => header.write(value.toString(8).padStart(length-1, '0') + '\0', offset, length, 'ascii');
    number(entry.directory ? (entry.path.startsWith('private/') ? 0o700 : 0o755) : (entry.path.startsWith('private/') ? 0o600 : 0o644), 100, 8);
    number(0,108,8); number(0,116,8); number(entry.data.length,124,12); number(0,136,12);
    header.fill(32,148,156); header.write(entry.directory?'5':'0',156,1); header.write('ustar\0',257,6); header.write('00',263,2);
    const sum = header.reduce((total,value) => total + value, 0);
    header.write(sum.toString(8).padStart(6,'0') + '\0 ',148,8);
    chunks.push(header, entry.data, Buffer.alloc((512-entry.data.length%512)%512));
  }
  return Buffer.concat([...chunks, Buffer.alloc(1024)]);
}

async function immutableWrite(path, data, mode = 0o600) {
  await mkdir(dirname(path), {recursive:true, mode:0o700});
  try { await writeFile(path,data,{flag:'wx',mode}); }
  catch(error) {
    if (error.code !== 'EEXIST') throw error;
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || !Buffer.from(await readFile(path)).equals(Buffer.from(data))) throw error;
  }
  // Enforce deployment modes even with a restrictive umask or an older package.
  await chmod(path, mode);
}

async function materializePackage(directory, entries) {
  await mkdir(directory, {recursive:true, mode:0o700});
  const directories = new Map([[directory, 0o700]]);
  for (const entry of entries) {
    const parts = entry.path.split('/');
    for (let i=1;i<parts.length;i++) {
      directories.set(resolve(directory,...parts.slice(0,i)), parts[0] === 'public' ? 0o755 : 0o700);
    }
  }
  for (const [path, mode] of directories) {
    await mkdir(path, {recursive:true, mode});
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink()) throw Error('Paquet refusé : dossier de destination non régulier.');
    await chmod(path, mode);
  }
  for (const entry of entries) {
    await immutableWrite(resolve(directory,entry.path), entry.data, entry.path.startsWith('public/') ? 0o644 : 0o600);
  }
}

export async function packagePreview({sourceDir=resolve(root,'dist'),destinationDir=resolve(root,'.local'),authUserFile=null,stagingOrigin=null}={}) {
  const access = protection(authUserFile,stagingOrigin);
  const inputs = await collect(sourceDir);
  const files = new Map(inputs.map(entry => [entry.path,entry.data]));
  const info = JSON.parse(files.get('build-info.json')?.toString() || '{}');
  if (info.mode !== 'preview' || !Array.isArray(info.routes) || !info.routes.length
      || info.routes.some(route => typeof route !== 'string' || !safeRoute(route))
      || new Set(info.routes).size !== info.routes.length) {
    throw Error('Paquet refusé : une construction de préproduction valide est nécessaire.');
  }
  const allowed = new Set(['.htaccess','robots.txt','build-info.json','404.html',
    'api/contact.php','api/contact-lib.php','api/contact-mail.php','api/vendor/.htaccess',
    ...['src/PHPMailer.php','src/SMTP.php','src/Exception.php','LICENSE','VERSION'].map(name=>'api/vendor/phpmailer/'+name)]);
  for (const route of info.routes) {
    const candidates = route === '/' ? ['index.html'] : [route.slice(1)+'.html',route.slice(1)+'/index.html'];
    const present = candidates.filter(path => files.has(path));
    if (present.length !== 1) throw Error(`Paquet refusé : fichier de page manquant ou ambigu pour ${route}.`);
    allowed.add(present[0]);
  }
  for (const file of allowed) if (!files.has(file)) throw Error(`Paquet refusé : ${file} manque.`);
  for (const entry of inputs) {
    const publicAsset=/^assets\/[a-zA-Z0-9_-]+\.(?:css|js|jpg|jpeg|png|webp|avif|svg|woff2)$/.test(entry.path)
      || /^assets\/generated\/[a-zA-Z0-9_.-]+\.webp$/.test(entry.path);
    const adminFile=/^admin\/(?:index\.html|\.htaccess|(?:admin|previews)\.js|(?:admin|preview)\.css|config\.yml|runtime-config\.json)$/.test(entry.path)
      || /^admin\/vendor\/[A-Za-z0-9_.-]+\.(?:js|css|wasm|txt)$/.test(entry.path);
    if (!allowed.has(entry.path) && !publicAsset && !adminFile) {
      throw Error(`Paquet refusé : fichier inattendu ${entry.path}.`);
    }
    if (entry.path.endsWith('.html') && !/<meta\s+name="robots"\s+content="noindex, nofollow(?:, noarchive)?"/i.test(entry.data.toString())) {
      throw Error(`Paquet refusé : page indexable ${entry.path}.`);
    }
  }
  if (!/^Disallow:\s*\/$/m.test(files.get('robots.txt').toString())
      || !files.get('.htaccess').toString().includes('X-Robots-Tag "noindex, nofollow"')) {
    throw Error('Paquet refusé : protections d’indexation absentes.');
  }
  if (files.get('api/vendor/.htaccess').toString().trim() !== 'Require all denied') {
    throw Error('Paquet refusé : accès HTTP aux dépendances PHP non verrouillé.');
  }
  files.set('.htaccess',Buffer.from(access.rules + '\n' + files.get('.htaccess').toString()));
  const entries = [...files].map(([path,data]) => ({path:'public/'+path,data}));
  entries.push({path:'private/contact.example.php',data:await readFile(resolve(root,'config/contact.example.php'))});
  entries.push({path:'private/.htaccess',data:Buffer.from('Require all denied\n')});
  entries.push({path:'INSTALLATION.txt',data:Buffer.from(
    'PRÉPRODUCTION JLM — NE PAS CHARGER SUR LE DOMAINE PUBLIC\n\n' +
    'Racine du sous-domaine de test : public/ uniquement. private/ reste hors de toute racine Web.\n' +
    'Aucun mot de passe, aucune configuration active et aucun message client ne sont inclus.\n' +
    'Créer private/.htpasswd sur la cible ; compléter private/contact.php séparément.\n' +
    `Protection du paquet : ${access.mode}. HTTPS et refus sans identifiants à tester sur IONOS.\n` +
    'L’expédition du formulaire reste désactivée en l’absence de configuration privée complète.\n' +
    'Ne pas déposer cette archive, INSTALLATION.txt ou manifest.json dans public/.\n' +
    'Voir docs/preparation-ionos.md dans le dépôt. Ce paquet ne valide ni la cible ni la réception réelle.\n')});
  entries.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const manifest = {format:1,mode:'preview',protection:access.mode,routes:info.routes,
    publicBytes:entries.filter(e=>e.path.startsWith('public/')).reduce((n,e)=>n+e.data.length,0),
    files:entries.map(e=>({path:e.path,bytes:e.data.length,sha256:digest(e.data)}))};
  entries.push({path:'manifest.json',data:Buffer.from(JSON.stringify(manifest,null,2)+'\n')});
  entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const tar = archive(entries);
  const sha256 = digest(tar);
  const name = 'ionos-preproduction-' + sha256.slice(0,16);
  const directory = resolve(destinationDir,name);
  // A later ZIP/upload of this directory must preserve the same public/private
  // permissions as the TAR, particularly Apache-readable .htaccess files.
  await materializePackage(directory, entries);
  const archivePath = resolve(destinationDir,name+'.tar');
  await immutableWrite(archivePath,tar);
  await immutableWrite(archivePath+'.sha256',sha256+'  '+name+'.tar\n');
  return {directory,archive:archivePath,sha256,publicBytes:manifest.publicBytes,files:manifest.files.length,routes:info.routes.length,protection:access.mode};
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2), options = {};
    for(let i=0;i<args.length;i+=2) {
      if (!['--auth-user-file','--staging-origin'].includes(args[i]) || !args[i+1]) throw Error('Options : --auth-user-file CHEMIN --staging-origin https://SOUS-DOMAINE');
      options[args[i]==='--auth-user-file'?'authUserFile':'stagingOrigin'] = args[i+1];
    }
    console.log(JSON.stringify(await packagePreview(options),null,2));
  } catch(error) {console.error(error.message);process.exitCode=1;}
}
