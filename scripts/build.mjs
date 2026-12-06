import {mkdir,readFile,writeFile,cp,rm,access} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {origin,paths,priority,home,service,contactPage,notFound,esc} from '../src/site.mjs';

export const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const releaseChecks=['contentApproved','mediaRightsConfirmed','contactConfiguredAndTestedInStaging','privacyNoticeApproved','backupAndRollbackReady','inboxAccessReady','hostingAndHttpsReady','searchConsoleVerificationPreserved'];
export async function assertProductionReady() {
  const matrix=JSON.parse(await readFile(resolve(root,'docs/matrice-migration.json'),'utf8'));
  const missing=matrix.routes.filter(r=>r.implementation!=='implemented'||!paths.includes(r.path));
  if(matrix.routes.length!==17||paths.length!==17||new Set(paths).size!==17||missing.length) throw Error(`Production bloquée : couverture des 17 URL historiques incomplète (${missing.map(r=>r.path).join(', ')}).`);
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
ExpiresByType text/css "access plus 1 hour"
ExpiresByType application/javascript "access plus 1 hour"
</IfModule>
`;
}
export async function build({production=false,outDir=resolve(root,'dist')}={}) {
  if(production) await assertProductionReady();
  if(resolve(outDir)!==resolve(root,'dist')) throw Error('Répertoire de sortie non autorisé.');
  await rm(outDir,{recursive:true,force:true}); await mkdir(outDir,{recursive:true});
  await cp(resolve(root,'src/assets'),resolve(outDir,'assets'),{recursive:true});
  await cp(resolve(root,'design/accueil/assets'),resolve(outDir,'assets'),{recursive:true});
  const pages=renderPages(!production);
  for(const page of pages) await writeFile(resolve(outDir,page.path==='/'?'index.html':page.path.slice(1)+'.html'),page.html);
  await writeFile(resolve(outDir,'404.html'),notFound(!production));
  await mkdir(resolve(outDir,'api'),{recursive:true});
  for(const name of ['contact.php','contact-lib.php','contact-mail.php']) await cp(resolve(root,'server',name),resolve(outDir,'api',name));
  await mkdir(resolve(outDir,'api/vendor/phpmailer/src'),{recursive:true});
  for(const name of ['src/PHPMailer.php','src/SMTP.php','src/Exception.php','LICENSE','VERSION']) {
    await cp(resolve(root,'server/vendor/phpmailer',name),resolve(outDir,'api/vendor/phpmailer',name));
  }
  await writeFile(resolve(outDir,'api/vendor/.htaccess'),'Require all denied\n');
  await writeFile(resolve(outDir,'.htaccess'),apacheRules(production));
  await writeFile(resolve(outDir,'robots.txt'),production?`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`:'User-agent: *\nDisallow: /\n');
  if(production) await writeFile(resolve(outDir,'sitemap.xml'),sitemap());
  await writeFile(resolve(outDir,'build-info.json'),JSON.stringify({mode:production?'production':'preview',routes:paths},null,2));
  return pages;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try {const pages=await build({production:process.argv.includes('--production')});console.log(`${pages.length} pages générées dans dist/ (${process.argv.includes('--production')?'production':'préproduction non indexable'}).`);}catch(error){console.error(error.message);process.exitCode=1;}
}
