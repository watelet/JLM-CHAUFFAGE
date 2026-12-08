import test from 'node:test';
import assert from 'node:assert/strict';
import {fromJS} from 'immutable';
import createClass from 'create-react-class';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {registerImageEditor,updateImageValue,imageValidation,pointFromPointer} from '../src/admin/image-editor.js';
import {createAdminConfig} from '../scripts/generate-admin-config.mjs';

const original={src:'/assets/uploads/photo.webp',alt:'Installation de chauffage',width:392,height:392,caption:'Légende conservée',href:'/climatisation',position:'top',srcset:[{src:'/assets/photo.webp',width:392}]};
const field=fromJS({name:'hero',widget:'jlm-image',image_context:'hero-legacy',fields:[{name:'src',widget:'image',choose_url:true}]});
function setup(value=original,{context='hero-legacy',resolver=(src,getAsset,field)=>getAsset(src,field)}={}) {
  const registered=[],native=function NativeImage(){return React.createElement('span',null,'Sélecteur natif');};
  const CMS={getWidget:name=>name==='image'?{control:native}:null,registerWidget:(...args)=>registered.push(args)};
  const Control=registerImageEditor(CMS,React.createElement,{resolveAsset:resolver,createClass});
  const props={value:fromJS(value),field:field.set('image_context',context),getAsset:src=>src,onChange:next=>{props.value=next;},forID:'photo-test',classNameWrapper:'native',onOpenMediaLibrary:()=>{},onAddAsset:()=>{},mediaPaths:fromJS({})};
  const instance=new Control(props);instance.setState=patch=>Object.assign(instance.state,patch);instance.props=props;
  return {Control,instance,props,native,registered};
}
const nodes=tree=>{const all=[];function visit(node){if(!node||typeof node!=='object')return;all.push(node);for(const child of React.Children.toArray(node.props?.children))visit(child);}visit(tree);return all;};

test('chaque objet image, y compris les listes, reçoit un éditeur complet avec contexte et champs préservés',async()=>{
  const {config}=await createAdminConfig();
  const walk=function*(fields){for(const item of fields){yield item;if(item.fields)yield*walk(item.fields);if(item.field)yield*walk([item.field]);}};
  let count=0;
  for(const collection of config.collections)for(const file of collection.files)for(const item of walk(file.fields))if(item.widget==='jlm-image'){
    count++;assert.ok(['homehero','homecard','pro','hero-legacy','hero','gallery','logo'].includes(item.image_context));
    for(const key of ['src','alt','caption','href','fit','position','framing'])assert.ok(item.fields.some(field=>field.name===key),key);
    assert.equal(item.fields.find(field=>field.name==='src').widget,'image');
    assert.equal(item.fields.find(field=>field.name==='framing').default,undefined);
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
  const {instance,props,native}=setup(original,{resolver:(src,getAsset,field)=>{received=field;return getAsset(src,field);}});
  props.getAsset=()=>asset;
  const tree=instance.render(),control=nodes(tree).find(node=>node.type===native);
  assert.equal(control.props.getAsset(original.src,control.props.field),asset);
  assert.equal(received.get('name'),'src');
  assert.equal(control.props.onAddAsset,props.onAddAsset);
  assert.equal(control.props.onOpenMediaLibrary,props.onOpenMediaLibrary);
  control.props.onChange('/assets/uploads/remplacement.webp');
  assert.deepEqual(props.value.toJS(),{...original,src:'/assets/uploads/remplacement.webp'});
  assert.equal(nodes(tree).find(node=>node.type==='img').props.src,asset.url);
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
