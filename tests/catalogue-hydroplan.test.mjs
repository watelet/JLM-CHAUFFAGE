import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {allowedPublicFile} from '../scripts/deploy-content.mjs';
test('Le déploiement CMS reste limité au catalogue statique',async()=>{
  assert.equal(allowedPublicFile('espace-prive.php'),false);
  assert.equal(allowedPublicFile('HydroPlan.html'),false);
  assert.equal(allowedPublicFile('assets/hydroplan-catalogue.json'),true);
  const digest=createHash('sha256').update(await readFile('server/espace-prive.php')).digest('hex');
  assert.ok((await readFile('scripts/install-hydroplan.mjs','utf8')).includes(digest));
});
test('Sept marques, sources propriétaires et puissances A-7 séparées des valeurs absentes',async()=>{
 const x=JSON.parse(await readFile('src/assets/hydroplan-catalogue.json','utf8'));
 const sites={'Mitsubishi Electric':['confort.mitsubishielectric.fr'],Vaillant:['www.vaillant.fr'],Ariston:['www.ariston.com'],Bosch:['www.bosch-homecomfort.com'],Daikin:['www.daikin.fr','easyspec.daikin.fr'],LG:['www.lg.com'],Atlantic:['www.atlantic.fr']};
 assert.match(x.date,/^\d{4}-\d{2}-\d{2}$/);
 const ids=new Set();
 for(const p of x.products) {
  assert.match(p.id,/^[a-zA-Z0-9._-]{1,60}$/);
  assert.ok(!ids.has(p.id));ids.add(p.id);
  assert.ok(p.name.startsWith(p.brand+' ') && p.name.length<=180);
  assert.ok(sites[p.brand]?.includes(new URL(p.url).hostname) && p.url.startsWith('https://'));
  assert.ok(['archive','documenté','à vérifier'].includes(p.state));
  assert.match(p.checked,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(p.checked<=x.date && p.kw.length===3 && p.kw.every(v=>v===null||Number.isFinite(v)&&v>0&&v<=1000));
 }
 assert.equal(new Set(x.products.map(p=>p.brand)).size,7);
 for(const id of ["m0","m1","m2","m3","m4","m5","m6","m7","dk0","dk1","dk2","dk4","dk5","dk6","va0","va1","va2","va3","va4","va5","va6","va8","me1","me50","me60","me2","bo1","bo2","lg0","lg1","lg2","lg3","lg4","lg5","lg6","lg7","ar0","ar1","ar2","ar3","ar4","ar5","ar6","ar7","ar8","at1","at2","arch0","arch1","arch2","arch3","arch4"]) assert.ok(ids.has(id));
});
