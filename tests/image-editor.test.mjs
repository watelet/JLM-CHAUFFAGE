import test from 'node:test';
import assert from 'node:assert/strict';
import {fromJS,Map,List} from 'immutable';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import createClass from 'create-react-class';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {registerImageEditor,updateImageValue,imageValidation,pointFromPointer} from '../src/admin/image-editor.js';
import {createAdminConfig} from '../scripts/generate-admin-config.mjs';

const original={src:'/assets/uploads/photo.webp',alt:'Installation de chauffage',width:392,height:392,caption:'Légende conservée',href:'/climatisation',position:'top',srcset:[{src:'/assets/photo.webp',width:392}]};
const field=fromJS({name:'hero',widget:'jlm-image',image_context:'hero-legacy',fields:[{name:'src',widget:'image',choose_url:true}]});
function setup(value=original,{context='hero-legacy',resolver=(src,getAsset,field)=>getAsset(src,field)}={}) {
  const registered=[],native=function NativeImage(){return React.createElement('span',null,'Sélecteur natif');};
  const revisions=[],changes=[],opened=[],removed=[];
  const createRevision=()=>{const value=`00000000-0000-4000-8000-${String(revisions.length+1).padStart(12,'0')}`;revisions.push(value);return value;};
  const CMS={getWidget:name=>name==='image'?{control:native}:null,registerWidget:(...args)=>registered.push(args)};
  const Control=registerImageEditor(CMS,React.createElement,{resolveAsset:resolver,createClass,createRevision});
  const props={value:fromJS(value),field:field.set('image_context',context),getAsset:src=>src,onChange:next=>{changes.push(next);props.value=next;},forID:'photo-test',classNameWrapper:'native',onOpenMediaLibrary:options=>{opened.push(options);return 'media-opened';},onRemoveInsertedMedia:id=>{removed.push(id);return 'media-consumed';},onAddAsset:()=>{},mediaPaths:fromJS({})};
  const instance=new Control(props);instance.setState=patch=>Object.assign(instance.state,patch);instance.props=props;
  return {Control,instance,props,native,registered,revisions,changes,opened,removed};
}
const nodes=tree=>{const all=[];function visit(node){if(!node||typeof node!=='object')return;all.push(node);for(const child of React.Children.toArray(node.props?.children))visit(child);}visit(tree);return all;};
const nativeControl=harness=>nodes(harness.instance.render()).find(node=>node.type===harness.native);
// Exercise the actual equal-path branch of the pinned native selector. It does
// not emit onChange for an equal path, which is the regression being fixed.
const nativeSource=await readFile(new URL('../node_modules/decap-cms-widget-file/src/withFileControl.js',import.meta.url),'utf8');
const nativeUpdateBody=nativeSource.match(/componentDidUpdate\(\) \{([\s\S]*?)\n    \}\n\n    componentWillUnmount/);
assert.ok(nativeUpdateBody,'Le cycle natif Decap doit être revu si son implémentation change.');
const nativeDidUpdate=vm.runInNewContext(`(function(){${nativeUpdateBody[1]}\n})`);

test('chaque objet image, y compris les listes, reçoit un éditeur complet avec contexte et champs préservés',async()=>{
  const {config}=await createAdminConfig();
  const walk=function*(fields){for(const item of fields){yield item;if(item.fields)yield*walk(item.fields);if(item.field)yield*walk([item.field]);}};
  let count=0;
  for(const collection of config.collections)for(const file of collection.files)for(const item of walk(file.fields))if(item.widget==='jlm-image'){
    count++;assert.ok(['homehero','homecard','pro','hero-legacy','hero','gallery','logo'].includes(item.image_context));
    for(const key of ['src','alt','caption','href','fit','position','framing','revision'])assert.ok(item.fields.some(field=>field.name===key),key);
    assert.equal(item.fields.find(field=>field.name==='src').widget,'image');
    assert.equal(item.fields.find(field=>field.name==='framing').default,undefined);
    assert.equal(item.fields.find(field=>field.name==='revision').widget,'hidden');
    assert.equal(item.fields.find(field=>field.name==='revision').default,undefined);
  }
  assert.ok(count>=20);
  const home=config.collections[0].files.find(file=>file.name==='accueil');
  assert.equal(home.fields.find(item=>item.name==='hero').fields.find(item=>item.name==='image').image_context,'homehero');
  assert.equal(home.fields.find(item=>item.name==='gallery').fields.find(item=>item.name==='images').field.widget,'jlm-image');
  const climate=config.collections[0].files.find(file=>file.name==='climatisation');
  assert.equal(climate.fields.find(item=>item.name==='hero').image_context,'hero-legacy');
});

test('ouvrir ou changer le format de l’aperçu ne modifie ni cadrage ni métadonnées ni brouillon',()=>{
  const {instance,props,Control,registered}=setup();
  assert.equal(registered[0][0].name,'jlm-image');assert.equal(registered[0][0].allowMapValue,true);
  const before=props.value;
  assert.ok(renderToStaticMarkup(React.createElement(Control,props)).includes('Ajuster l’image dans son cadre'));
  instance.render();instance.setState({viewport:'mobile'});instance.render();
  assert.equal(props.value,before);assert.equal(props.value.has('framing'),false);
  assert.deepEqual(props.value.toJS(),original);
});

test('le sélecteur natif conserve les callbacks, le champ et les AssetProxy du brouillon',()=>{
  const asset={url:'blob:https://www.jlm-chauffage.com/draft-photo',fileObj:{name:'draft.webp'},toString(){return this.url;}};
  let received;
  const {instance,props,native,revisions,opened}=setup(original,{resolver:(src,getAsset,field)=>{received=field;return getAsset(src,field);}});
  props.getAsset=()=>asset;
  const tree=instance.render(),control=nodes(tree).find(node=>node.type===native);
  assert.equal(control.props.getAsset(original.src,control.props.field),asset);
  assert.equal(received.get('name'),'src');
  assert.equal(control.props.onAddAsset,props.onAddAsset);
  const options={controlID:'native-photo',field:control.props.field};
  assert.equal(control.props.onOpenMediaLibrary(options),'media-opened');
  assert.equal(opened[0],options);
  assert.equal(revisions.length,0);
  control.props.onChange('/assets/uploads/remplacement.webp');
  assert.deepEqual(props.value.toJS(),{...original,src:'/assets/uploads/remplacement.webp',revision:revisions[0]});
  assert.equal(nodes(tree).find(node=>node.type==='img').props.src,asset.url);
});

test('réinsérer le même chemin crée une révision dans le brouillon même sans onChange natif',()=>{
  const harness=setup(),{props,revisions,changes,removed}=harness;
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'same-photo'});
  props.mediaPaths=fromJS({'same-photo':original.src});
  const control=nativeControl(harness);
  let nativeChanges=0;
  nativeDidUpdate.call({controlID:'same-photo',props:{...control.props,onChange:()=>{nativeChanges++;}}});
  assert.equal(nativeChanges,0,'le sélecteur natif ne signale pas de changement de chemin');
  assert.equal(changes.length,1);
  assert.equal(revisions.length,1);
  assert.deepEqual(props.value.toJS(),{...original,revision:revisions[0]});
  assert.deepEqual(removed,['same-photo']);
  assert.equal(imageValidation(props.value).error,false);
});

test('un nouveau chemin ne reçoit qu’une révision entre onChange et consommation native',()=>{
  const harness=setup(),{props,revisions,changes,removed}=harness;
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'new-photo'});
  const next='/assets/uploads/nouvelle-photo.webp';
  props.mediaPaths=fromJS({'new-photo':next});
  nativeDidUpdate.call({controlID:'new-photo',props:nativeControl(harness).props});
  assert.equal(changes.length,1);
  assert.equal(revisions.length,1);
  assert.equal(props.value.get('src'),next);
  nativeDidUpdate.call({controlID:'new-photo',props:nativeControl(harness).props});
  assert.equal(revisions.length,1,'la consommation ne doit pas compter comme une seconde sélection');
  assert.equal(changes.length,1);
  assert.deepEqual(removed,['new-photo']);
  for(const [key,value]of Object.entries(original))if(key!=='src')assert.deepEqual(props.value.toJS()[key],value,key);
});

test('les notifications répétées d’une insertion sont idempotentes, une nouvelle insertion du même chemin reste possible',()=>{
  const harness=setup(),{props,revisions,changes,removed}=harness;
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'same-photo'});
  props.mediaPaths=fromJS({'same-photo':original.src});
  for(let i=0;i<3;i++)nativeDidUpdate.call({controlID:'same-photo',props:nativeControl(harness).props});
  assert.equal(changes.length,1);assert.equal(revisions.length,1);
  assert.deepEqual(removed,['same-photo','same-photo','same-photo'],'le callback natif reste délégué');
  props.mediaPaths=props.mediaPaths.set('same-photo','');
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'same-photo'});
  assert.equal(changes.length,1,'rouvrir le sélecteur ne modifie pas la page');
  props.mediaPaths=props.mediaPaths.set('same-photo',original.src);
  nativeDidUpdate.call({controlID:'same-photo',props:nativeControl(harness).props});
  assert.equal(changes.length,2);assert.equal(revisions.length,2);
  assert.equal(props.value.get('revision'),revisions[1]);
  assert.notEqual(revisions[0],revisions[1]);
});

test('la garde est posée avant le rerendu synchrone provoqué par la modification du brouillon',()=>{
  const harness=setup(),{props,revisions,changes}=harness;
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'same-photo'});
  props.mediaPaths=fromJS({'same-photo':original.src});
  const onChange=props.onChange;
  props.onChange=value=>{onChange(value);nativeDidUpdate.call({controlID:'same-photo',props:nativeControl(harness).props});};
  nativeDidUpdate.call({controlID:'same-photo',props:nativeControl(harness).props});
  assert.equal(changes.length,1);assert.equal(revisions.length,1);
});

test('parcourir puis annuler, vider une notification ou changer l’aperçu ne crée pas de révision',()=>{
  const harness=setup(),{instance,props,revisions,changes}=harness;
  const before=props.value;
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'cancelled'});
  nativeDidUpdate.call({controlID:'cancelled',props:nativeControl(harness).props});
  assert.equal(nativeControl(harness).props.onRemoveInsertedMedia('cancelled'),'media-consumed');
  instance.setState({viewport:'mobile'});instance.render();instance.setState({viewport:'desktop'});instance.render();
  assert.equal(props.value,before);assert.equal(changes.length,0);assert.equal(revisions.length,0);
});

test('le mode désactivé ne crée ni révision ni ouverture de bibliothèque tout en consommant la notification native',()=>{
  const harness=setup(),{props,revisions,changes,opened,removed}=harness;
  const before=props.value;props.isDisabled=true;
  props.mediaPaths=fromJS({'disabled-photo':original.src});
  const control=nativeControl(harness);
  control.props.onOpenMediaLibrary({controlID:'disabled-photo'});
  control.props.onChange('/assets/uploads/interdit.webp');
  nativeDidUpdate.call({controlID:'disabled-photo',props:control.props});
  assert.equal(props.value,before);assert.equal(changes.length,0);assert.equal(revisions.length,0);assert.equal(opened.length,0);
  assert.deepEqual(removed,['disabled-photo']);
});

test('la révision et les métadonnées survivent au sérialiseur Decap et au JSON enregistré',async()=>{
  const harness=setup(),{props,revisions}=harness;
  nativeControl(harness).props.onOpenMediaLibrary({controlID:'serialize-photo'});
  props.mediaPaths=fromJS({'serialize-photo':original.src});
  nativeDidUpdate.call({controlID:'serialize-photo',props:nativeControl(harness).props});
  const {config}=await createAdminConfig();
  const hero=config.collections[0].files.find(file=>file.name==='climatisation').fields.find(field=>field.name==='hero');
  const serializerSource=(await readFile(new URL('../node_modules/decap-cms-core/src/lib/serializeEntryValues.js',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');
  const {serializeValues,deserializeValues}=vm.runInNewContext(`${serializerSource}\n({serializeValues,deserializeValues})`,{Map,List,isNil:value=>value==null,getWidgetValueSerializer:()=>undefined});
  const fields=fromJS([hero]);
  const saved=JSON.parse(JSON.stringify(serializeValues(Map({hero:props.value}),fields).toJS()));
  assert.deepEqual(saved.hero,{...original,revision:revisions[0]});
  assert.deepEqual(deserializeValues(fromJS(saved),fields).toJS(),saved);
  assert.ok(imageValidation({...original,revision:'non-valide'}).error);
});

test('déplacement, zoom et recentrage changent seulement le cadrage, tout en gardant les données Immutable',()=>{
  const {instance,props}=setup();
  instance.frameChange({x:21,y:72,zoom:1.75});
  assert.deepEqual(props.value.get('framing').toJS(),{x:21,y:72,zoom:1.75});
  for(const [key,value]of Object.entries(original))assert.deepEqual(props.value.toJS()[key],value,key);
  instance.frameChange({x:500,y:-40,zoom:9});assert.deepEqual(props.value.get('framing').toJS(),{x:100,y:0,zoom:3});
  instance.frameChange({x:50,y:50,zoom:1});assert.deepEqual(props.value.get('framing').toJS(),{x:50,y:50,zoom:1});
  const fresh=updateImageValue(null,field,{src:'/assets/new.webp'});
  assert.equal(typeof fresh.set,'function');assert.equal(fresh.get('src'),'/assets/new.webp');
});

test('le mode image entière désactive le zoom et utilise les dimensions naturelles sans changer le JSON',()=>{
  const {instance,props}=setup({...original,fit:'contain'},{context:'gallery'});
  const before=props.value;
  let tree=instance.render();
  const img=nodes(tree).find(node=>node.type==='img');
  img.props.onLoad({currentTarget:{naturalWidth:1672,naturalHeight:941}});
  tree=instance.render();
  const frame=nodes(tree).find(node=>node.props.className?.startsWith('jlm-image-frame'));
  assert.equal(Number(frame.props.style.aspectRatio),1672/941);
  assert.equal(props.value,before);
  assert.ok(nodes(tree).filter(node=>node.type==='input'&&node.props.type==='range').every(node=>node.props.disabled));
  instance.fitChange('cover');instance.frameChange({zoom:2});instance.fitChange('contain');
  assert.equal(props.value.getIn(['framing','zoom']),1);
  assert.equal(props.value.get('width'),392);
});

test('les interactions de cadrage bornent les coordonnées et proposent un contrôle clavier',()=>{
  assert.deepEqual(pointFromPointer({clientX:160,clientY:20},{left:10,top:10,width:100,height:100}),{x:100,y:10});
  assert.equal(pointFromPointer({clientX:0,clientY:0},{width:0,height:100}),null);
  const {instance,props}=setup({...original,position:'center'});
  let prevented=false;
  instance.keyPosition({key:'ArrowRight',shiftKey:true,preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(props.value.getIn(['framing','x']),60);
  instance.pointerDown({button:0,pointerId:1,clientX:25,clientY:75,preventDefault(){},currentTarget:{getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){}}});
  assert.deepEqual(props.value.get('framing').toJS(),{x:25,y:75,zoom:1});
});

test('les images non résolues et les erreurs n’injectent pas de source ni de texte exécutable',()=>{
  const {instance}=setup({...original,alt:'<script>alert(1)</script>'},{resolver:()=>null});
  const tree=instance.render();assert.equal(nodes(tree).some(node=>node.type==='img'),false);
  assert.ok(nodes(tree).some(node=>node.type==='p'&&String(node.props.children).includes('indisponible')));
  const {Control,props}=setup({...original,caption:'<script>alert(1)</script>'});
  assert.equal(renderToStaticMarkup(React.createElement(Control,props)).includes('<script>'),false);
  for(const src of ['javascript:alert(1)','https://outside.test/photo.jpg','/assets/../private/photo.jpg'])assert.ok(imageValidation({...original,src}).error);
  for(const patch of [{alt:''},{framing:{x:1,y:2,zoom:9}},{href:'javascript:alert(1)'}])assert.ok(imageValidation({...original,...patch}).error);
  assert.equal(imageValidation({...original,framing:{x:0,y:100,zoom:3}}).error,false);
});

test('un échec réseau de l’aperçu peut être relancé sans changer le contenu',()=>{
  const {instance,props}=setup();
  const before=props.value;
  nodes(instance.render()).find(node=>node.type==='img').props.onError();
  const tree=instance.render();assert.equal(nodes(tree).some(node=>node.type==='img'),false);
  nodes(tree).find(node=>node.type==='button'&&node.props.children==='Réessayer l’aperçu').props.onClick();
  assert.ok(nodes(instance.render()).some(node=>node.type==='img'));
  assert.equal(props.value,before);
  const loading=setup(original,{resolver:()=>({path:'empty.svg',toString:()=>'/empty.svg'})});
  assert.ok(nodes(loading.instance.render()).some(node=>node.type==='p'&&node.props.children==='Chargement de l’image…'));
});
