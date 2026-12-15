import {mkdir,readFile,writeFile,cp,rm,access,readdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {origin,paths,priority,home,service,contactPage,notFound,esc} from '../src/site.mjs';
import {prepareMedia} from './prepare-media.mjs';
import {setMediaIndex} from '../src/media.mjs';
import {generateAdminConfig} from './generate-admin-config.mjs';
import {publishedMediaIndex} from '../src/admin/media-resolver.js';

export const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const releaseChecks=['contentApproved','mediaRightsConfirmed','contactConfiguredAndTestedInStaging','privacyNoticeApproved','backupAndRollbackReady','inboxAccessReady','hostingAndHttpsReady','searchConsoleVerificationPreserved'];
export async function assertRoutesReady() {
  const matrix=JSON.parse(await readFile(resolve(root,'docs/matrice-migration.json'),'utf8'));
  const missing=matrix.routes.filter(r=>r.implementation!=='implemented'||!paths.includes(r.path));
  if(matrix.routes.length!==17||paths.length!==17||new Set(paths).size!==17||missing.length) throw Error(`Production bloquée : couverture des 17 URL historiques incomplète (${missing.map(r=>r.path).join(', ')}).`);
}
export async function assertProductionReady() {
  await assertRoutesReady();
  let approval;
  try {approval=JSON.parse(await readFile(resolve(root,'config/release.json'),'utf8'));}
  catch {throw Error('Production bloquée : validations de publication absentes dans config/release.json.');}
  for(const key of releaseChecks) if(approval[key]!==true) throw Error(`Production bloquée : prérequis ${key} non validé.`);
  try {await access(resolve(root,'private/contact.php'));}
  catch {throw Error('Production bloquée : configuration privée du formulaire absente.');}
}
export function renderPages(preview=true) {
  return [{path:'/',html:home(preview)},...priority.map(p=>({path:p.path,html:service(p,preview)})),{path:'/contact',html:contactPage(preview)}];
}
export function sitemap() {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map(p=>`<url><loc>${esc(origin+p)}</loc></url>`).join('')}</urlset>`;
}
export function apacheRules(production=false) {
  const slugs=paths.filter(p=>p!=='/').map(p=>p.slice(1)).join('|');
  const target=production?origin:'';
  return `Options -Indexes -MultiViews
DirectoryIndex index.html
ErrorDocument 404 /404.html
<IfModule mod_headers.c>
Header always set X-Content-Type-Options "nosniff"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
Header always set X-Frame-Options "SAMEORIGIN"
${production?'':'Header always set X-Robots-Tag "noindex, nofollow"'}
</IfModule>
<FilesMatch "^(\\.|contact-(?:lib|mail)\\.php|build-info\\.json)">
Require all denied
</FilesMatch>
RewriteEngine On
RewriteRule ^home/?$ ${target}/ [R=301,L]
# Canonicalise direct HTML requests, never internal rewrites.
RewriteCond %{THE_REQUEST} "\\s/+index\\.html(?:[?\\s])" [NC]
RewriteRule ^index\\.html$ ${target}/ [R=301,L]
RewriteCond %{THE_REQUEST} "\\s/+([^?\\s]+)\\.html(?:[?\\s])" [NC]
RewriteRule ^(${slugs})\\.html$ ${target}/$1 [R=301,L]
RewriteRule ^(${slugs})/$ ${target}/$1 [R=301,L]
${production?'RewriteCond %{HTTPS} !=on [OR]\nRewriteCond %{HTTP_HOST} !^www\\.jlm-chauffage\\.com$ [NC]\nRewriteRule ^ https://www.jlm-chauffage.com%{REQUEST_URI} [R=301,L,NE]':''}
# Flat files avoid mod_dir adding slashes to the historical addresses.
RewriteRule ^(${slugs})$ $1.html [END]
<IfModule mod_expires.c>
ExpiresActive On
ExpiresByType image/jpeg "access plus 7 days"
ExpiresByType image/png "access plus 7 days"
ExpiresByType image/webp "access plus 7 days"
ExpiresByType text/css "access plus 1 hour"
ExpiresByType application/javascript "access plus 1 hour"
</IfModule>
`;
}
// Un seul relevé validé pour le comparateur et le bilan.
async function installTariffs(outDir) {
  const snapshot=JSON.parse(await readFile(resolve(root,'src/content/tarifs-chauffage.json'),'utf8'));
  const {revision,years}=snapshot;
  if(!Number.isSafeInteger(revision)||revision<1||!Object.keys(years).length) throw Error('Révision tarifaire absente');
  const publicHost=value=>{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||/[<>"'\s]/.test(value)) throw Error('Source tarifaire incorrecte');
    return url.hostname.replace(/^www\./,'');
  };
  for(const [year,prices] of Object.entries(years)){
    if(!/^20\d\d$/.test(year)||Object.keys(prices).sort().join()!=='gas,logs,oil,pellets,power,propane') throw Error('Relevé incomplet : '+year);
    for(const [key,row] of Object.entries(prices)){
      const {price,period,checked,url}=row;
      const fields=key==='power'?['product','secondUrl','secondPrice']:[];
      if(Object.keys(row).some(k=>!['price','period','checked','url',...fields].includes(k))||
         !Number.isFinite(price)||price<=0||Number(price.toFixed(['gas','power','oil'].includes(key)?4:2))!==price||
         typeof period!=='string'||!/^20\d\d(?:-(?:T[1-4]|(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?))?$/.test(period)||
         !/^20\d\d-\d\d-\d\d$/.test(checked)||new Date(checked).toISOString().slice(0,10)!==checked)
        throw Error('Tarif invalide : '+key);
      const host=publicHost(url);
      if(key==='power'&&(row.secondPrice!==price||publicHost(row.secondUrl)===host||row.product!=='EDF Tarif Bleu Base 9 kVA hors abonnement'))
        throw Error('Tarif électrique non confirmé');
    }
  }
  const token='JLM_TARIFS_SEMAINE_V1';
  const encoded=encodeURIComponent(JSON.stringify(years)).replaceAll("'","%27");
  for(const file of ['assets/calcul-chauffage.js','assets/simulateur/bilan.html']){
    const path=resolve(outDir,file);
    const template=await readFile(path,'utf8');
    if(template.split(token).length!==2) throw Error('Emplacement tarifaire absent ou ambigu : '+file);
    const result=template.replace(token,encoded);
    await writeFile(path,result);
    if(file.endsWith('.html')){
      const hash=createHash('sha256').update(result).digest('hex').slice(0,16);
      const url='/assets/simulateur/bilan-'+hash+'.html';
      await writeFile(resolve(outDir,'.'+url),result);
      console.log('Tarifs JLM : révision '+revision+' / '+url);
      return url;
    }
  }
}

export async function build({production=false,contentRelease=false,outDir=resolve(root,'dist')}={}) {
  if(contentRelease) {
    production=true;
    await assertRoutesReady();
    const {validateConfig}=await import('./deploy-content.mjs');
    let settings;
    try {settings=JSON.parse(await readFile(resolve(root,'config/publication.json'),'utf8'));}
    catch {throw Error('Publication du contenu bloquée : configuration de publication absente.');}
    validateConfig(settings);
    if(settings.enabled!==true) throw Error('Publication du contenu désactivée.');
  } else if(production) await assertProductionReady();
  if(resolve(outDir)!==resolve(root,'dist')) throw Error('Répertoire de sortie non autorisé.');
  await rm(outDir,{recursive:true,force:true}); await mkdir(outDir,{recursive:true});
  await cp(resolve(root,'src/assets'),resolve(outDir,'assets'),{recursive:true,filter:source=>!source.startsWith(resolve(root,'src/assets/uploads'))});
  await cp(resolve(root,'design/accueil/assets'),resolve(outDir,'assets'),{recursive:true});
  const media=await prepareMedia({rootDir:root,outputDir:resolve(outDir,'assets/generated')});
  setMediaIndex(media);
  await cp(resolve(root,'src/admin'),resolve(outDir,'admin'),{recursive:true});
  await writeFile(resolve(outDir,'admin/media-index.json'),JSON.stringify(publishedMediaIndex(media))+'\n');
  const {runtime:admin}=await generateAdminConfig({rootDir:root,outputDir:resolve(outDir,'admin')});
  const vendor=resolve(outDir,'admin/vendor');
  await mkdir(vendor,{recursive:true});
  const decap=resolve(root,'node_modules/decap-cms/dist');
  for(const name of await readdir(decap)) {
    if(name==='decap-cms.js'||name.endsWith('.decap-cms.js')||name.endsWith('.decap-cms.js.LICENSE.txt')||name==='decap-cms.js.LICENSE.txt'||name==='cms.css'||name.endsWith('.wasm')) await cp(resolve(decap,name),resolve(vendor,name));
  }
  await cp(resolve(root,'node_modules/decap-cms-locales/dist/esm/fr/index.js'),resolve(vendor,'locale-fr.js'));
  await cp(resolve(root,'node_modules/decap-cms-locales/LICENSE'),resolve(vendor,'LICENSE-locales.txt'));
  const tariffFrame=await installTariffs(outDir);
  const pages=renderPages(!production);
  const home=pages.find(page=>page.path==='/');
  if(!home.html.includes('<div id="framewrap">')) throw Error('Bilan absent de l’accueil');
  home.html=home.html.replace('<div id="framewrap">','<div id="framewrap" data-src="'+tariffFrame+'">');
  const assetHashes=new Map();
  const versionAssets=async html=>{
    for(const [,url] of html.matchAll(/(?:src|href)="(\/assets\/[A-Za-z0-9_-]+\.(?:css|js))"/g)) {
      if(!assetHashes.has(url)) assetHashes.set(url,createHash('sha256').update(await readFile(resolve(outDir,'.'+url))).digest('hex').slice(0,12));
      html=html.replaceAll(`"${url}"`,`"${url}?v=${assetHashes.get(url)}"`);
    }
    return html;
  };
  for(const page of pages) {page.html=await versionAssets(page.html);await writeFile(resolve(outDir,page.path==='/'?'index.html':page.path.slice(1)+'.html'),page.html);}
  await writeFile(resolve(outDir,'404.html'),await versionAssets(notFound(!production)));
  await mkdir(resolve(outDir,'api'),{recursive:true});
  for(const name of ['contact.php','contact-lib.php','contact-mail.php']) await cp(resolve(root,'server',name),resolve(outDir,'api',name));
  await mkdir(resolve(outDir,'api/vendor/phpmailer/src'),{recursive:true});
  for(const name of ['src/PHPMailer.php','src/SMTP.php','src/Exception.php','LICENSE','VERSION']) {
    await cp(resolve(root,'server/vendor/phpmailer',name),resolve(outDir,'api/vendor/phpmailer',name));
  }
  await writeFile(resolve(outDir,'api/vendor/.htaccess'),'Require all denied\n');
  await writeFile(resolve(outDir,'.htaccess'),apacheRules(production));
  await writeFile(resolve(outDir,'robots.txt'),production?`User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${origin}/sitemap.xml\n`:'User-agent: *\nDisallow: /\n');
  if(production) await writeFile(resolve(outDir,'sitemap.xml'),sitemap());
  await writeFile(resolve(outDir,'build-info.json'),JSON.stringify({mode:production?'production':'preview',contentRelease,adminEnabled:admin.enabled,routes:paths},null,2));
  return pages;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try {const production=process.argv.includes('--production')||process.argv.includes('--content-release');const pages=await build({production,contentRelease:process.argv.includes('--content-release')});console.log(`${pages.length} pages générées dans dist/ (${production?'production':'préproduction non indexable'}).`);}catch(error){console.error(error.message);process.exitCode=1;}
}
