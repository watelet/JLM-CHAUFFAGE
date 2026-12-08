import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publishedMediaIndex,createMediaResolver} from '../src/admin/media-resolver.js';

const source='/assets/uploads/salon.webp';
const optimized='/assets/generated/salon-1234567890abcdef-1600.webp';
const index={schema:1,images:{[source]:{src:optimized,width:1600,height:900}}};
const proxy=(path,url,extra={})=>({path,url,...extra,toString(){return this.url;}});

test('Un média publié réutilisé conserve son chemin JSON et affiche sa version optimisée',()=>{
  const asset=proxy(source,source);
  const resolve=createMediaResolver(index);
  assert.equal(resolve(source,()=>asset),optimized);
  assert.equal(resolve(source),optimized);
  assert.equal(asset.url,source);
  assert.equal(resolve('/assets/climatisation-salon.jpg'),'/assets/climatisation-salon.jpg');
});

test('Les nouveaux blobs, File et indicateurs de chargement Decap restent prioritaires et inchangés',()=>{
  const resolve=createMediaResolver(index);
  for(const asset of [proxy(source,'blob:https://www.jlm-chauffage.com/new'),proxy(source,source,{fileObj:{}}),proxy('empty.svg','data:image/svg+xml,test'),proxy(source,'https://cdn.example.test/resolved.webp')]) {
    assert.equal(resolve(source,()=>asset),asset);
  }
});

test('Un import non publié est chargé par le backend Decap avec son champ et son nom relatif',()=>{
  const resolve=createMediaResolver({schema:1,images:{}});
  const draft=proxy('src/assets/uploads/salon.webp','blob:https://www.jlm-chauffage.com/draft');
  const field={name:'src'},calls=[];
  assert.equal(resolve(source,(path,actualField)=>{
    calls.push([path,actualField]);
    return path===source?proxy(source,source):draft;
  },field),draft);
  assert.deepEqual(calls,[[source,field],['salon.webp',field]]);
  assert.equal(resolve(source,path=>proxy(path,path)),null);
  for (const fallback of ['salon.webp','src/assets/uploads/salon.webp']) {
    assert.equal(resolve(source,()=>proxy('src/assets/uploads/salon.webp',fallback)),null);
    assert.equal(createMediaResolver(index)(source,()=>proxy('src/assets/uploads/salon.webp',fallback)),optimized);
  }
  assert.equal(resolve(source),null);
});

test('La table publique ne contient que les chemins optimisés et dimensions autorisés',()=>{
  assert.deepEqual(publishedMediaIndex({[source]:{src:optimized,width:1600,height:900,secret:'never',source,srcset:[]}}),index);
  for(const invalid of [{schema:2,images:{}},{schema:1,images:[]},{schema:1,images:{[source]:{src:'https://external.test/a.webp',width:1,height:1}}},{schema:1,images:{[source]:{src:optimized,width:2000,height:1}}}]) {
    assert.throws(()=>createMediaResolver(invalid),/invalide/);
  }
  const resolve=createMediaResolver(index);
  for(const invalid of ['https://external.test/a.jpg','/assets/uploads/../photo.webp','//external.test/photo.jpg']) assert.equal(resolve(invalid),null);
});
