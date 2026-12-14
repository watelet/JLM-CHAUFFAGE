import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeFraming, framingStyle, imageFrameGeometry } from '../src/admin/image-framing.js';
import { registerPreviews } from '../src/admin/previews.js';
import { home, service, homeContent, siteContent, priority, esc } from '../src/site.mjs';
import { usePreparedMedia } from './helpers/render-media.mjs';

usePreparedMedia();

const h = (type, props, ...children) => ({ type, props: props || {}, children });
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...(tree.children || []).flatMap(nodes)];
}
function editImages(value, edit) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.src === 'string') edit(value);
  else for (const child of Object.values(value)) editImages(child, edit);
}
function restore(object, snapshot) {
  for (const key of Object.keys(object)) delete object[key];
  Object.assign(object, snapshot);
}

test('les positions et le zoom restent numériques, bornés et sans mutation du contenu', () => {
  const image = { fit: 'cover', position: 'top', framing: { x: -40, y: 180, zoom: 8 } };
  const snapshot = structuredClone(image);
  assert.deepEqual(normalizeFraming(image), { fit: 'cover', x: 0, y: 100, zoom: 3, explicit: true });
  assert.deepEqual(image, snapshot);
  assert.deepEqual(framingStyle(image), { objectFit: 'cover', objectPosition: '0% 100%', transform: 'scale(3)', transformOrigin: '0% 100%' });
  assert.deepEqual(normalizeFraming({framing:{x:Infinity,y:'20; background:url(x)',zoom:NaN}}), { fit:'cover',x:50,y:50,zoom:1,explicit:true });
  for (const invalid of [null, [], 'top', false]) assert.equal(normalizeFraming({framing:invalid}).explicit,false);
  assert.doesNotThrow(()=>normalizeFraming({position:'__proto__'}));
  assert.equal(normalizeFraming({framing:{zoom:0.2}}).zoom,1);
});

test('voir l’image entière neutralise le zoom et les cadrages existants sont conservés sans réglage', () => {
  assert.deepEqual(normalizeFraming({fit:'contain',framing:{x:15,y:90,zoom:3}}), {fit:'contain',x:15,y:90,zoom:1,explicit:true});
  assert.equal(framingStyle({fit:'contain',framing:{zoom:3}}).transform,'none');
  for (const [position,x,y] of [['top',50,0],['bottom',50,100],['left',0,50],['right',100,50],['center 30%',50,30]]) {
    assert.deepEqual(normalizeFraming({position}),{fit:'cover',x,y,zoom:1,explicit:false});
  }
  assert.equal(normalizeFraming({}, {context:'homehero',viewportWidth:1440}).y,46);
  assert.equal(normalizeFraming({}, {context:'homehero',viewportWidth:390}).y,43);
  assert.equal(normalizeFraming({}, {context:'homecard',cardIndex:0}).y,40);
  assert.equal(normalizeFraming({}, {context:'homecard',cardIndex:2}).y,35);
  assert.equal(normalizeFraming({}, {context:'logo'}).fit,'contain');
  assert.equal(normalizeFraming({framing:{zoom:2}}, {context:'logo'}).zoom,1);
});

test('les miniatures utilisent les proportions du cadre réel pour ordinateur et mobile', () => {
  assert.deepEqual(imageFrameGeometry('homecard',{viewportWidth:1440}),{width:380,height:224,ratio:380/224});
  assert.deepEqual(imageFrameGeometry('homecard',{viewportWidth:390}),{width:350,height:214,ratio:350/214});
  assert.equal(imageFrameGeometry('homehero',{viewportWidth:1440}).height,430);
  assert.equal(imageFrameGeometry('homehero',{viewportWidth:1000}).height,420);
  assert.equal(imageFrameGeometry('homehero',{viewportWidth:390}).height,300);
  assert.equal(imageFrameGeometry('hero-legacy',{viewportWidth:1440}).height,420);
  assert.equal(imageFrameGeometry('hero-legacy',{viewportWidth:390}).height,270);
  assert.equal(imageFrameGeometry('hero',{viewportWidth:390}).ratio,4/3);
  assert.equal(imageFrameGeometry('gallery',{viewportWidth:390}).ratio,8/5);
  assert.equal(imageFrameGeometry('pro',{viewportWidth:390}).height,235);
  const natural={width:1672,height:941,fit:'contain'};
  assert.ok(Math.abs(imageFrameGeometry('gallery',{frameWidth:350,image:natural}).ratio-1672/941)<1e-12);
  assert.equal(imageFrameGeometry('hero',{frameWidth:350,image:natural}).ratio,4/3,'contain keeps the hero frame fixed');
});

test('tous les emplacements photo et logo de l’accueil respectent contain et le cadrage explicite', () => {
  const oldHome=structuredClone(homeContent),oldSite=structuredClone(siteContent);
  try {
    // Two logos, the hero, the professional photo and the editable lists.
    const expectedImages = 4 + homeContent.services.cards.length + (homeContent.gallery?.images?.length || 0);
    for (const fit of ['contain','cover']) {
      editImages(homeContent,image=>Object.assign(image,{fit,framing:{x:23,y:71,zoom:2}}));
      editImages(siteContent.brand,image=>Object.assign(image,{fit,framing:{x:23,y:71,zoom:2}}));
      const html=home(false), images=[...html.matchAll(/<img\b[^>]*>/g)].map(match=>match[0]);
      assert.equal(images.length,expectedImages);
      for (const img of images) {
        assert.ok(img.includes(`object-fit:${fit}`),img);
        assert.ok(img.includes('object-position:23% 71%'),img);
        assert.ok(img.includes('transform-origin:23% 71%'),img);
        assert.ok(img.includes(fit==='contain'?'transform:none':'transform:scale(2)'),img);
      }
      assert.equal((html.match(/class="logo-frame"/g)||[]).length,2);
    }
  } finally {restore(homeContent,oldHome);restore(siteContent,oldSite);}
});

test('le rendu public laisse les positions CSS historiques actives et cadre les anciens héros de service', () => {
  const originalImage=homeContent.hero.image,defaultImage=structuredClone(originalImage);
  delete defaultImage.fit;
  delete defaultImage.framing;
  let html;
  try {homeContent.hero.image=defaultImage;html=home(false);}
  finally {homeContent.hero.image=originalImage;}
  const hero=/<div class="photo-frame">(<img[^>]+>)/.exec(html)?.[1];
  assert.ok(hero);assert.equal(hero.includes('style='),false,'default home crop remains responsive CSS');
  const page=structuredClone(priority.find(page=>page.path==='/climatisation'));
  page.hero={...page.hero,fit:'cover',framing:{x:10,y:80,zoom:1.75}};
  const rendered=service(page,false);
  assert.match(rendered,/<div class="legacy-hero-frame"><img[^>]+object-position:10% 80%[^>]+transform:scale\(1.75\)/);
  assert.ok(rendered.includes('<link rel="canonical" href="https://www.jlm-chauffage.com/climatisation">'));
  assert.ok(rendered.includes(`<title>${esc(page.title)}</title>`));
});

test('l’aperçu partage le même cadrage et résout les médias sans altérer leur URL éditoriale', () => {
  const previews=new Map(),resolutions=[];
  const CMS={registerPreviewStyle(){},registerPreviewTemplate:(name,fn)=>previews.set(name,fn)};
  const config={collections:[{files:[{name:'accueil'},{name:'climatisation'}]}]};
  registerPreviews(CMS,h,config,{resolveAsset:(src,getAsset)=>{resolutions.push(src);return getAsset(src);}});
  const data=structuredClone(homeContent);
  // This preview test exercises the gallery explicitly, even when the editor
  // has legitimately removed every photo from the current homepage gallery.
  data.gallery={title:'Galerie témoin',intro:'',images:[{
    src:'/assets/preview-fixture.png',width:80,height:60,alt:'Photo témoin de l’aperçu'
  }]};
  data.hero.image.framing={x:22,y:63,zoom:2.2};
  const original=JSON.stringify(data);
  const tree=previews.get('accueil')({entry:{getIn:()=>({toJS:()=>data})},getAsset:src=>'blob:preview-'+src});
  const all=nodes(tree),imgs=all.filter(node=>node.type==='img');
  const hero=imgs.find(node=>node.props.src==='blob:preview-'+data.hero.image.src);
  assert.deepEqual(hero.props.style,framingStyle(data.hero.image,{context:'homehero'}));
  for (const context of ['homehero','homecard','pro','gallery']) assert.ok(all.some(node=>node.type==='figure'&&node.props.className.includes('preview-image-'+context)));
  assert.ok(all.some(node=>node.props.className==='preview-cards preview-service-cards'));
  assert.equal(JSON.stringify(data),original);
  assert.ok(resolutions.includes(data.hero.image.src));
  const page=structuredClone(priority.find(page=>page.path==='/climatisation'));
  const pageTree=previews.get('climatisation')({entry:{getIn:()=>({toJS:()=>page})},getAsset:src=>src});
  assert.ok(nodes(pageTree).some(node=>node.props.className?.includes('preview-image-hero-legacy')));
  for (const figure of all.filter(node=>node.type==='figure')) {
    const frame=figure.children.find(child=>child?.props?.className==='preview-image-frame');
    assert.equal(frame?.children[0]?.type,'img','every transformed preview image stays inside a clipping frame');
  }
});

test('l’aperçu accepte une galerie vide sans masquer les autres photos de l’accueil', () => {
  const previews=new Map();
  const CMS={registerPreviewStyle(){},registerPreviewTemplate:(name,fn)=>previews.set(name,fn)};
  registerPreviews(CMS,h,{collections:[{files:[{name:'accueil'}]}]});
  const data=structuredClone(homeContent);
  data.gallery={title:'Galerie vide',intro:'',images:[]};
  const tree=previews.get('accueil')({entry:{getIn:()=>({toJS:()=>data})},getAsset:src=>src});
  const all=nodes(tree);
  assert.equal(all.some(node=>node.type==='figure'&&node.props.className?.includes('preview-image-gallery')),false);
  for (const context of ['homehero','homecard','pro']) assert.ok(all.some(node=>node.type==='figure'&&node.props.className?.includes('preview-image-'+context)));
});

test('le zoom est contenu par les cadres publics et les galeries contain utilisent la taille naturelle chargée', async () => {
  const css=await readFile(new URL('../src/assets/illustrations.css',import.meta.url),'utf8');
  const preview=await readFile(new URL('../src/admin/preview.css',import.meta.url),'utf8');
  for(const selector of ['.logo-frame','.pro-photo','.legacy-hero-frame','.media-frame']) {
    const block=css.slice(css.indexOf(selector),css.indexOf('}',css.indexOf(selector)));
    assert.match(block,/overflow:\s*hidden/,selector);
  }
  assert.match(preview,/\.preview-image-frame\{[^}]*overflow:hidden/);
  assert.match(preview,/\.preview-image-gallery\.preview-image-contain \.preview-image-frame\{[^}]*aspect-ratio:auto/);
  assert.match(preview,/\.preview-image-gallery\.preview-image-contain img\{[^}]*height:auto/);
  assert.match(preview,/@media\(max-width:800px\)/,'preview breakpoint matches the public layout');
});
