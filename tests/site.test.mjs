import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build,assertProductionReady,root} from '../scripts/build.mjs';
import {createPreviewServer} from '../scripts/preview.mjs';
import {paths,origin} from '../src/site.mjs';

let server,base;
before(async()=>{await build();server=createPreviewServer();await new Promise((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r);});base=`http://127.0.0.1:${server.address().port}`;});
after(()=>new Promise(r=>server.close(r)));
test('Les routes développées répondent avec HTML complet et canonical historique',async()=>{
  for(const path of paths){const res=await fetch(base+path);assert.equal(res.status,200);const html=await res.text();assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1);assert.ok(html.includes(`href="${origin+path}"`));assert.ok(html.includes('noindex, nofollow'));assert.ok(html.includes('<html lang="fr">'));assert.ok(!html.includes('Maquette d’accueil'));}
});
test('Liens et médias locaux résolus, aucune page métier perdue silencieusement',async()=>{
  const known=new Set(paths);
  for(const path of paths){const html=await(await fetch(base+path)).text();for(const match of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {const url=match[1].split('#')[0]||'/';if(url.startsWith('/assets/'))assert.equal((await fetch(base+url)).status,200,url);else assert.ok(known.has(url),'Route non développée liée en local: '+url);}}
});
test('Redirections et vraie 404, aucune exposition des fichiers PHP dans aperçu',async()=>{
  for(const [path,target] of [['/home','/'],['/home/','/'],['/climatisation/','/climatisation']]){const res=await fetch(base+path,{redirect:'manual'});assert.equal(res.status,301);assert.equal(res.headers.get('location'),target);}
  for(const path of ['/inconnue','/api/contact-lib.php','/.htaccess','/private/contact.php','/sitemap.xml'])assert.equal((await fetch(base+path)).status,404,path);
});
test('Aucun succès simulé pour un envoi sur aperçu non configuré',async()=>{
  const response=await fetch(base+'/api/contact.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nom:'Test',email:'test@example.com'})});assert.equal(response.status,503);assert.equal((await response.json()).ok,false);
});
test('La compilation de production refuse de remplacer 17 pages par un lot partiel',async()=>{
  await assert.rejects(assertProductionReady(),/Production bloquée/);
  assert.ok((await readFile(resolve(root,'dist/robots.txt'),'utf8')).includes('Disallow: /'));
});
