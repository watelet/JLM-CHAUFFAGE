import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {createAdminConfig,generateAdminConfig,validateAdminSettings} from '../scripts/generate-admin-config.mjs';
import {registerPreviews} from '../src/admin/previews.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const readJson=async file=>JSON.parse(await readFile(path.join(ROOT,file),'utf8'));
const field=(fields,name)=>{const found=fields.find(item=>item.name===name);assert.ok(found,`Champ manquant : ${name}`);return found;};
function* walk(fields){for(const item of fields){yield item;if(item.fields)yield* walk(item.fields);if(item.field)yield item.field;}}
function assertCovered(value,fields,location='') {
  for(const [key,item] of Object.entries(value)) {
    const configField=field(fields,key);
    if(Array.isArray(item))for(const entry of item)if(entry && typeof entry==='object')assertCovered(entry,configField.fields || configField.field?.fields,`${location}.${key}`);
    else assert.ok(configField.field,`Liste de textes non éditable : ${location}.${key}`);
    if(item && typeof item==='object' && !Array.isArray(item))assertCovered(item,configField.fields,`${location}.${key}`);
  }
}

test('l’administration couvre les 17 pages, les éléments communs et la page 404 sans exposer la configuration technique',async()=>{
  const {config,runtime}=await createAdminConfig();
  const pages=config.collections.find(c=>c.name==='pages').files;
  const registry=await readJson('src/content/page-registry.json');
  assert.equal(pages.length,17);
  assert.deepEqual(pages.map(p=>p.file),registry.pages.map(p=>'src/content/'+p.file));
  const files=config.collections.flatMap(c=>c.files);
  assert.ok(files.some(f=>f.file==='src/content/site-content.json'));
  assert.ok(files.some(f=>f.file==='src/content/system-pages.json'));
  assert.ok(!files.some(f=>/registry|settings|config\//.test(f.file)));
  for(const file of files)assertCovered(await readJson(file.file),file.fields,file.name);
  assert.equal(config.backend.name,'turbo-github');
  assert.equal(config.publish_mode,'editorial_workflow');
  assert.equal(config.backend.branch,'main');
  assert.equal(config.locale,'fr');
  assert.equal(runtime.enabled,false);
  assert.equal(runtime.turboSiteId,'');
  assert.equal(config.backend.turbo_site_id,'CONFIGURATION_REQUISE');
});

test('les routes et ancres SEO restent masquées et les sections ne peuvent pas être supprimées',async()=>{
  const {config}=await createAdminConfig();
  for(const collection of config.collections)for(const file of collection.files)for(const item of walk(file.fields)){
    if(['path','kind','id','width','height','srcset'].includes(item.name))assert.equal(item.widget,'hidden');
    if(item.name==='sections'){
      assert.equal(item.allow_add,false);assert.equal(item.allow_remove,false);assert.equal(item.allow_reorder,false);
      assert.equal(item.min,item.max);
    }
  }
});

test('la sélection des images accepte les visuels existants et les uploads optimisés, sans recadrage imposé',async()=>{
  const {config}=await createAdminConfig();
  assert.equal(config.media_folder,'src/assets/uploads');
  assert.equal(config.public_folder,'/assets/uploads');
  assert.deepEqual(config.media_processing,{enabled:true,format:{enabled:true,default:'webp'},quality:82,strip_metadata:true,width:null,height:null});
  for(const collection of config.collections)for(const file of collection.files)for(const item of walk(file.fields))if(item.widget==='image'){
    assert.equal(item.choose_url,true);
    const pattern=new RegExp(item.pattern[0]);
    // withFileControl.getValidateValue() passes only the basename to Decap's
    // generic pattern validator. A regex requiring /assets/ rejects every image.
    for(const value of ['/assets/logo-jlm.png','/assets/uploads/installation.webp','/assets/PHOTO.JPEG'])assert.ok(pattern.test(path.posix.basename(value)),value);
    for(const bad of ['script.svg','fichier.php','image.jpg.exe','javascript:alert(1)'])assert.equal(pattern.test(bad),false,bad);
  }
});

test('les repères nécessaires aux messages du formulaire restent obligatoires',async()=>{
  const {config}=await createAdminConfig();
  const contact=config.collections[0].files.find(f=>f.name==='contact');
  const messages=field(contact.fields,'messages').fields;
  const source=(await readJson('src/content/contact-page.json')).messages;
  for(const [key,value] of Object.entries(source)){
    const tokens=value.match(/\{[a-zA-Z]+\}/g) || [];
    if(!tokens.length)continue;
    const pattern=new RegExp(field(messages,key).pattern[0]);
    assert.ok(pattern.test(value));
    for(const token of tokens)assert.equal(pattern.test(value.replaceAll(token,'')),false,`${key} : ${token}`);
  }
});

test('une activation incomplète ou un lien de statistiques contenant un secret est refusé',()=>{
  assert.throws(()=>validateAdminSettings({enabled:true}),/identifiant/);
  assert.throws(()=>validateAdminSettings({enabled:'true'}),/booléen/);
  assert.throws(()=>validateAdminSettings({turboSiteId:'CONFIGURATION_REQUISE'}),/UUID/);
  assert.throws(()=>validateAdminSettings({branch:'preview'}),/main/);
  assert.throws(()=>validateAdminSettings({token:'private'}),/inconnu/);
  for(const bad of ['http://analytics.example.test','javascript:alert(1)','https://login:password@example.test','https://example.test/?token_auth=secret','https://example.test/#secret'])assert.throws(()=>validateAdminSettings({matomoUrl:bad}));
  assert.equal(validateAdminSettings({matomoUrl:'https://stats.example.test/matomo/'}).matomoUrl,'https://stats.example.test/matomo/');
  assert.equal(validateAdminSettings({enabled:true,turboSiteId:'8d73c7b6-6b2b-47bd-95cb-a37345f4618e'}).enabled,true);
});

test('la génération dans le répertoire de sortie ne modifie pas la configuration source',async()=>{
  const before=await readFile(path.join(ROOT,'src/admin/config.yml'),'utf8');
  const outputDir=await mkdtemp(path.join(os.tmpdir(),'jlm-admin-'));
  try{
    await generateAdminConfig({outputDir,settings:{enabled:true,turboSiteId:'8d73c7b6-6b2b-47bd-95cb-a37345f4618e'}});
    const runtime=JSON.parse(await readFile(path.join(outputDir,'runtime-config.json'),'utf8'));
    const config=JSON.parse(await readFile(path.join(outputDir,'config.yml'),'utf8'));
    assert.equal(runtime.enabled,true);
    assert.equal(config.backend.turbo_site_id,runtime.turboSiteId);
    assert.equal(await readFile(path.join(ROOT,'src/admin/config.yml'),'utf8'),before);
  }finally{await rm(outputDir,{recursive:true,force:true});}
});

test('chaque fichier possède un aperçu avec les textes et images en cours de modification',async()=>{
  const {config}=await createAdminConfig();
  const previews=new Map();const styles=[];
  const CMS={registerPreviewStyle:value=>styles.push(value),registerPreviewTemplate:(name,fn)=>previews.set(name,fn)};
  const h=(type,props,...children)=>({type,props:props || {},children});
  registerPreviews(CMS,h,config);
  assert.deepEqual(styles,['/admin/preview.css']);
  assert.equal(previews.size,config.collections.flatMap(c=>c.files).length);
  for(const collection of config.collections)for(const file of collection.files){
    assert.equal(collection.editor.preview,true);
    const data=await readJson(file.file);
    const tree=previews.get(file.name)({entry:{getIn:()=>({toJS:()=>data})},getAsset:src=>src});
    const serialized=JSON.stringify(tree);
    assert.ok(serialized.includes('Aperçu du contenu en cours d’édition'));
    if(file.name==='accueil')assert.ok(serialized.includes(data.hero.image.src));
    if(data.h1)assert.ok(serialized.includes(data.h1));
    assert.equal(serialized.includes('dangerouslySetInnerHTML'),false);
  }
  const hostile={h1:'<script>alert(1)</script>',hero:{src:'javascript:alert(1)',alt:'x'},sections:[]};
  const tree=previews.get('prestations')({entry:{getIn:()=>({toJS:()=>hostile})},getAsset:()=>{throw new Error('Une URL non locale ne doit pas être résolue.');}});
  assert.ok(JSON.stringify(tree).includes('Image à vérifier'));
});


test('le portail ne charge pas le CMS sans connexion configurée et refuse une configuration contradictoire',async()=>{
  const script=await readFile(path.join(ROOT,'src/admin/admin.js'),'utf8');
  async function portal(runtime,config){
    const elements=new Map();const requested=[];const scripts=[];
    for(const name of ['open-editor','editor-status','statistics-link','statistics-status'])elements.set(name,{disabled:name==='open-editor',hidden:name==='statistics-link',textContent:'',classList:{add(){}}});
    const document={getElementById:name=>elements.get(name),head:{append:item=>scripts.push(item)},createElement:()=>({}),body:{classList:{add(){},remove(){}}}};
    const context=vm.createContext({document,URL,setTimeout,clearTimeout,window:{location:{reload(){}}},fetch:async url=>{requested.push(url);return {ok:true,json:async()=>url.endsWith('runtime-config.json')?runtime:config};}});
    vm.runInContext(script,context);
    await new Promise(resolve=>setTimeout(resolve,0));
    return {elements,requested,scripts};
  }
  const disabled=await portal({enabled:false,turboSiteId:'',matomoUrl:''});
  assert.equal(disabled.elements.get('open-editor').disabled,true);
  assert.equal(disabled.elements.get('statistics-link').hidden,true);
  assert.equal(disabled.scripts.length,0);
  assert.deepEqual(disabled.requested,['/admin/runtime-config.json']);
  const unsafe=await portal({enabled:true,turboSiteId:'incorrect',matomoUrl:'javascript:alert(1)'});
  assert.equal(unsafe.elements.get('open-editor').disabled,true);
  assert.equal(unsafe.elements.get('statistics-link').hidden,true);
  const mismatch=await portal({enabled:true,turboSiteId:'8d73c7b6-6b2b-47bd-95cb-a37345f4618e',matomoUrl:''},{backend:{name:'github'}});
  assert.equal(mismatch.elements.get('open-editor').disabled,false);
  await mismatch.elements.get('open-editor').onclick();
  assert.equal(mismatch.scripts.length,0);
  assert.match(mismatch.elements.get('editor-status').textContent,/n’a pas pu être ouverte/);
});


test('la validation réelle du widget Decap accepte toutes les images existantes avant enregistrement',async()=>{
  const {config}=await createAdminConfig();
  // Evaluate the tiny public validation adapter from the installed pinned
  // package, without mounting React or calling a backend.
  const fileControl=await readFile(new URL('../node_modules/decap-cms-widget-file/src/withFileControl.js',import.meta.url),'utf8');
  const body=fileControl.match(/getValidateValue = \(\) => \{([\s\S]*?)\n    \};/);
  assert.ok(body,'Adapter getValidateValue de Decap introuvable : vérifier la nouvelle version.');
  const control=vm.runInNewContext('({getValidateValue:function(){'+body[1]+'}})',{basename:path.posix.basename,isMultiple:Array.isArray});
  let images=0;
  function validate(value,fields){
    for(const entry of fields){
      const current=value?.[entry.name];
      if(entry.widget==='image' && current){
        const candidate=control.getValidateValue.call({props:{value:current}});
        assert.ok(new RegExp(entry.pattern[0]).test(candidate),`Enregistrement refusé : ${current} -> ${candidate}`);
        images++;
      }
      if(entry.fields && Array.isArray(current))for(const item of current)validate(item,entry.fields);
      else if(entry.fields && current && typeof current==='object')validate(current,entry.fields);
    }
  }
  for(const collection of config.collections)for(const file of collection.files)validate(await readJson(file.file),file.fields);
  assert.ok(images>=8);
});
