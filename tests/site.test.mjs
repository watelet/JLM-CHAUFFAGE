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
  const known=new Set([...paths,'/espace-prive.php']);
  for(const path of paths){const html=await(await fetch(base+path)).text();for(const match of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {const url=match[1].split('#')[0]||'/';if(url.startsWith('/assets/'))assert.equal((await fetch(base+url)).status,200,url);else assert.ok(known.has(url),'Route non développée liée en local: '+url);}}
});
test('Redirections et vraie 404, aucune exposition des fichiers PHP dans aperçu',async()=>{
  for(const [path,target] of [['/home','/'],['/home/','/'],['/climatisation/','/climatisation']]){const res=await fetch(base+path,{redirect:'manual'});assert.equal(res.status,301);assert.equal(res.headers.get('location'),target);}
  for(const path of ['/inconnue','/espace-prive.php','/api/contact-lib.php','/api/contact-mail.php','/api/vendor/phpmailer/src/PHPMailer.php','/api/vendor/phpmailer/VERSION','/.htaccess','/private/contact.php','/sitemap.xml'])assert.equal((await fetch(base+path)).status,404,path);
});
test('Aucun succès simulé pour un envoi sur aperçu non configuré',async()=>{
  const response=await fetch(base+'/api/contact.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nom:'Test',email:'test@example.com'})});assert.equal(response.status,503);assert.equal((await response.json()).ok,false);
});
test('La compilation de production reste bloquée tant que la recette n’est pas validée',async()=>{
  await assert.rejects(assertProductionReady(),/Production bloquée/);
  assert.ok((await readFile(resolve(root,'dist/robots.txt'),'utf8')).includes('Disallow: /'));
});

test('Les 17 URL historiques sont couvertes, avec métadonnées uniques et pages atteignables',async()=>{
  const matrix=JSON.parse(await readFile(resolve(root,'docs/matrice-migration.json'),'utf8'));
  assert.equal(paths.length,17);assert.equal(new Set(paths).size,17);
  assert.deepEqual([...paths].sort(),matrix.routes.map(r=>r.path).sort());
  const titles=new Set(),descriptions=new Set(),graph=new Map();
  for(const path of paths){
    const html=await(await fetch(base+path)).text();
    const title=html.match(/<title>(.*?)<\/title>/s)?.[1];const description=html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title&&description);assert.ok(!titles.has(title),path);assert.ok(!descriptions.has(description),path);titles.add(title);descriptions.add(description);
    const links=[...html.matchAll(/href="(\/[^"]*)"/g)].map(m=>m[1]);
    graph.set(path,links.map(l=>l.split('#')[0]).filter(l=>paths.includes(l)));
    for(const href of links){
      const [target,anchor]=href.split('#');
      if(anchor&&paths.includes(target||path)){
        const dest=target&&target!==path?await(await fetch(base+target)).text():html;
        assert.ok(dest.includes(`id="${anchor}"`),`${path} → ${href}`);
      }
    }
    assert.ok(!new RegExp(`<a[^>]+href="${origin}/`).test(html),`Lien interne encore absolu : ${path}`);
  }
  const visited=new Set(),queue=['/'];while(queue.length){const path=queue.shift();if(visited.has(path))continue;visited.add(path);queue.push(...graph.get(path));}
  assert.deepEqual([...visited].sort(),[...paths].sort());
});

test('Le rendu de production et le sitemap préservent les 17 canoniques sans publier',async()=>{
  const {renderPages,sitemap}=await import('../scripts/build.mjs');
  const pages=renderPages(false);assert.equal(pages.length,17);
  for(const page of pages){assert.ok(page.html.includes('content="index, follow"'));assert.ok(!page.html.includes('Version de travail'));assert.ok(!page.html.includes('noindex'));}
  const locations=[...sitemap().matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(locations.sort(),paths.map(p=>origin+p).sort());
});

test('Les formes alternatives de pages convergent vers les URL historiques',async()=>{
  for(const path of paths.filter(p=>p!=='/'))for(const suffix of ['/', '.html']){
    const res=await fetch(base+path+suffix,{redirect:'manual'});assert.equal(res.status,301);assert.equal(res.headers.get('location'),path);
  }
  const index=await fetch(base+'/index.html',{redirect:'manual'});assert.equal(index.status,301);assert.equal(index.headers.get('location'),'/');
});

test('La validation Search Console existante reste dans le head des 17 pages, sans lever la garde de publication',async()=>{
  // Public verification value observed on the existing site, not a new ownership grant.
  const expected='BnwiiU7e5velWl2yQpRg3RK9RknrsFdLNjqnb1_7e5U';
  const settings=JSON.parse(await readFile(resolve(root,'src/content/site-settings.json'),'utf8'));
  assert.equal(settings.googleSiteVerification,expected);
  const {renderPages}=await import('../scripts/build.mjs');
  for(const preview of [true,false]){
    const pages=renderPages(preview);
    assert.equal(pages.length,17);
    assert.deepEqual(pages.map(page=>page.path).sort(),[...paths].sort());
    for(const page of pages){
      const head=page.html.match(/<head>(.*?)<\/head>/s)?.[1];
      assert.ok(head,`${page.path}: head absent`);
      const verification=[...head.matchAll(/<meta name="google-site-verification" content="([^"]*)">/g)];
      assert.equal(verification.length,1,`${page.path}: une seule validation attendue`);
      assert.equal(verification[0][1],expected,page.path);
      assert.ok(head.includes(`content="${preview?'noindex, nofollow':'index, follow'}"`),page.path);
    }
  }
  await assert.rejects(assertProductionReady(),/Production bloquée/);
});

test('Le portail HydroPlan est distinct du CMS et reste hors sitemap',async()=>{
  for (const path of paths) {
    const html=await(await fetch(base+path)).text();
    assert.match(html,/href="\/espace-prive\.php" rel="nofollow"/);
  }
  assert.match(await readFile(resolve(root,'src/admin/index.html'),'utf8'), /href="\/espace-prive\.php\?p=admin"/);
  assert.doesNotMatch(await readFile(resolve(root,'dist/sitemap.xml'),'utf8').catch(()=>''),/espace-prive/);
});
