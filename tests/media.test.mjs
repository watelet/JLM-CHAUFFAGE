import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, basename} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {collectMediaReferences, optimizeImage, prepareMedia} from '../scripts/prepare-media.mjs';
import {safeMediaPath, setMediaIndex, resolveMedia} from '../src/media.mjs';

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'jlm-media-test-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const assets = join(root, 'src/assets'), content = join(root, 'src/content'), output = join(root, 'output');
  await Promise.all([mkdir(join(assets, 'uploads'), {recursive:true}), mkdir(content, {recursive:true})]);
  return {root, assets, content, output};
}
const photo = (width, height, background = {r:30,g:100,b:160}) => sharp({create:{width,height,channels:3,background}}).png().toBuffer();
async function optimise(t, data, {name = 'photo.png', contain = false} = {}) {
  const work = await workspace(t), source = join(work.assets, name), sourceUrl = '/assets/' + name;
  await writeFile(source, data);
  const result = await optimizeImage({source, sourceUrl, outputDir:work.output, contain});
  return {...work, source, sourceUrl, result};
}
async function outputData(work, variant = work.result) { return readFile(join(work.output, basename(variant.src))); }

test('Les photos sont réduites en variantes WebP mesurées, plafonnées à 1600 px sans recadrage', async t => {
  const work = await optimise(t, await photo(2400, 1800));
  assert.deepEqual(work.result.srcset.map(item => item.width), [360,640,960,1600]);
  assert.equal(work.result.width, 1600); assert.equal(work.result.height, 1200);
  assert.equal(work.result.source, '/assets/photo.png');
  for (const variant of work.result.variants) {
    const data = await outputData(work, variant), metadata = await sharp(data).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.width, variant.width); assert.equal(metadata.height, variant.height);
    assert.equal(metadata.width / metadata.height, 4 / 3);
    assert.equal(variant.bytes, data.length);
    assert.ok(metadata.width <= 1600 && metadata.height <= 1600);
    assert.match(variant.src, new RegExp(`-${createHash('sha256').update(data).digest('hex').slice(0,16)}-${metadata.width}\\.webp$`));
  }
});

test('Une petite image conserve sa taille ; un portrait très haut ne produit pas de variantes dupliquées', async t => {
  const small = await optimise(t, await photo(120, 80));
  assert.equal(small.result.width, 120); assert.equal(small.result.height, 80);
  assert.deepEqual(small.result.srcset.map(item => item.width), [120]);
  const portrait = await optimise(t, await photo(1000, 5000));
  assert.equal(portrait.result.width, 320); assert.equal(portrait.result.height, 1600);
  assert.deepEqual(portrait.result.srcset.map(item => item.width), [320]);
  assert.equal((await readdir(portrait.output)).length, 1);
});

test('L’orientation EXIF est appliquée aux pixels et les métadonnées privées sont supprimées', async t => {
  const width = 80, height = 40, raw = Buffer.alloc(width * height * 3);
  const colours = [[255,0,0],[0,255,0],[0,0,255],[255,255,0]];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const colour = colours[(y >= height / 2 ? 2 : 0) + (x >= width / 2 ? 1 : 0)];
    for (let c = 0; c < 3; c++) raw[(y * width + x) * 3 + c] = colour[c];
  }
  const source = await sharp(raw, {raw:{width,height,channels:3}}).withMetadata({orientation:6}).withExifMerge({IFD0:{Artist:'Private person',ImageDescription:'Private location'}}).png().toBuffer();
  const inputMetadata = await sharp(source).metadata();
  assert.equal(inputMetadata.orientation, 6); assert.ok(inputMetadata.exif); assert.ok(inputMetadata.icc);
  const work = await optimise(t, source, {contain:true}), data = await outputData(work), metadata = await sharp(data).metadata();
  assert.deepEqual([work.result.width,work.result.height], [40,80]);
  assert.deepEqual([work.result.original.width,work.result.original.height], [40,80]);
  for (const key of ['orientation','exif','icc','iptc','xmp']) assert.equal(metadata[key], undefined, key);
  assert.equal(data.includes(Buffer.from('Private')), false);
  const {data:pixels, info} = await sharp(data).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const pixel = (x,y) => [...pixels.subarray((y*info.width+x)*3, (y*info.width+x)*3+3)];
  assert.deepEqual(pixel(5,5), [0,0,255]);
  assert.deepEqual(pixel(35,5), [255,0,0]);
  assert.deepEqual(pixel(5,75), [255,255,0]);
  assert.deepEqual(pixel(35,75), [0,255,0]);
});

test('Les orientations EXIF 5, 6, 7 et 8 inversent correctement les dimensions', async t => {
  for (const orientation of [5,6,7,8]) {
    const data = await sharp(await photo(80,40)).withMetadata({orientation}).png().toBuffer();
    const work = await optimise(t, data);
    assert.deepEqual([work.result.width,work.result.height], [40,80], `orientation ${orientation}`);
  }
});

test('Les logos en mode contain gardent les transparences et leurs pixels sans perte', async t => {
  const raw = Buffer.from([255,0,0,0, 0,255,0,255, 0,0,255,255, 255,255,0,255]);
  const source = await sharp(raw,{raw:{width:2,height:2,channels:4}}).png().toBuffer();
  const work = await optimise(t, source, {contain:true});
  const {data, info} = await sharp(await outputData(work)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels], [2,2,4]);
  assert.equal(data[3], 0);
  assert.deepEqual([...data.subarray(4)], [...raw.subarray(4)]);
});

test('Les adresses sont stables à entrée identique et changent avec les pixels ou l’encodage', async t => {
  const work = await optimise(t, await photo(480,320));
  const repeated = await optimizeImage({source:work.source, sourceUrl:work.sourceUrl, outputDir:work.output});
  assert.deepEqual(repeated, work.result);
  const lossless = await optimizeImage({source:work.source, sourceUrl:work.sourceUrl, outputDir:work.output, contain:true});
  assert.notEqual(lossless.src, work.result.src);
  await writeFile(work.source, await photo(480,320,{r:200,g:40,b:80}));
  const replaced = await optimizeImage({source:work.source, sourceUrl:work.sourceUrl, outputDir:work.output});
  assert.notEqual(replaced.src, work.result.src);
});

test('SVG, GIF et HEIC déguisés, fichier vide, image corrompue et WebP animé sont refusés', async t => {
  const work = await workspace(t), source = join(work.assets, 'fake.jpg');
  const frames = Buffer.alloc(10 * 20 * 3);
  for (let i=0;i<200;i++) frames[i*3+(i<100?0:2)] = 255;
  const animated = await sharp(frames,{raw:{width:10,height:20,channels:3,pageHeight:10}}).webp({lossless:true,delay:[100,100],loop:0}).toBuffer();
  assert.equal((await sharp(animated).metadata()).pages, 2);
  const invalid = [
    Buffer.alloc(0), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),
    Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
    Buffer.from([0,0,0,24,...Buffer.from('ftypheic'),0,0,0,0,...Buffer.from('mif1heic')]),
    Buffer.from([0xff,0xd8,0xff,0xe0,0,16,0,0]), animated
  ];
  for (const data of invalid) {
    await writeFile(source, data);
    await assert.rejects(optimizeImage({source, sourceUrl:'/assets/fake.jpg', outputDir:work.output}));
  }
  await assert.rejects(readdir(work.output), {code:'ENOENT'});
});

test('Une déclaration APNG est refusée même si le décodeur PNG ne signale pas les frames', async t => {
  const plain = await photo(8,8), animationChunk = Buffer.alloc(20);
  animationChunk.writeUInt32BE(8,0); animationChunk.write('acTL',4,'ascii'); animationChunk.writeUInt32BE(2,8);
  const animated = Buffer.concat([plain.subarray(0,33), animationChunk, plain.subarray(33)]);
  const work = await workspace(t), source = join(work.assets, 'animated.png');
  await writeFile(source, animated);
  await assert.rejects(optimizeImage({source,sourceUrl:'/assets/animated.png',outputDir:work.output}), /animée/);
});

test('Les bornes de 20 Mo et 40 mégapixels sont appliquées avant génération', async t => {
  const work = await workspace(t), source = join(work.assets, 'large.png');
  const file = await open(source,'w');
  await file.truncate(20*1024*1024+1); await file.close();
  await assert.rejects(optimizeImage({source,sourceUrl:'/assets/large.png',outputDir:work.output}), /20 Mo/);
  // A solid PNG compresses to little data but declares more than 40 million pixels.
  const oversized = await sharp({create:{width:6400,height:6400,channels:3,background:'white'}}).png().toBuffer();
  assert.ok(oversized.length < 20*1024*1024);
  await writeFile(source, oversized);
  await assert.rejects(optimizeImage({source,sourceUrl:'/assets/large.png',outputDir:work.output}), /pixel|mégapixel/i);
  await assert.rejects(readdir(work.output), {code:'ENOENT'});
});

test('Les chemins autorisés excluent URL externes, remontées de répertoire et extensions exécutables', async t => {
  for (const value of ['/assets/photo.jpg','/assets/photo.jpeg','/assets/logo.png','/assets/uploads/Photo_1.webp']) assert.equal(safeMediaPath(value),true,value);
  const invalid = ['/assets/../private/photo.jpg','/assets/uploads/../photo.png','/assets/photo..png','/assets/%2e%2e/photo.jpg','https://outside.invalid/a.png','//outside.invalid/a.png','/assets/uploads/a.php','/assets/a.svg','/assets/a.gif','/assets/a.heic','/assets/a.png?x=1','/assets/a.png#x','/assets/uploads/nested/a.png','/assets/\\a.png'];
  for (const value of invalid) {
    assert.equal(safeMediaPath(value),false,value);
    assert.throws(() => collectMediaReferences({image:{src:value}}), /non autorisé/);
  }
  const work = await workspace(t), source = join(work.assets,'photo.png'); await writeFile(source,await photo(20,20));
  await assert.rejects(optimizeImage({source,sourceUrl:'https://outside.invalid/photo.png',outputDir:work.output}), /non autorisé/);
});

test('Le parcours des contenus déduplique les références et conserve le mode contain', async t => {
  const references = collectMediaReferences({hero:{src:'/assets/photo.png'}, gallery:[{src:'/assets/photo.png',fit:'contain'},{src:'/assets/uploads/logo.webp'}]});
  assert.deepEqual([...references], [['/assets/photo.png',{contain:true}],['/assets/uploads/logo.webp',{contain:false}]]);
  const work = await workspace(t);
  await writeFile(join(work.assets,'photo.png'), await photo(60,40));
  await writeFile(join(work.content,'home.json'),JSON.stringify({hero:{src:'/assets/photo.png',alt:'Description',width:999,height:888},gallery:[{src:'/assets/photo.png',fit:'contain'}]}));
  const index = await prepareMedia({rootDir:work.root,outputDir:work.output});
  assert.deepEqual(Object.keys(index), ['/assets/photo.png']);
  assert.deepEqual([index['/assets/photo.png'].width,index['/assets/photo.png'].height], [60,40]);
  assert.equal((await readdir(work.output)).length,1);
  setMediaIndex(index); t.after(() => setMediaIndex({}));
  const resolved = resolveMedia({src:'/assets/photo.png',width:999,height:888,alt:'Description',fit:'contain'});
  assert.deepEqual([resolved.width,resolved.height], [60,40]);
  assert.equal(resolved.alt,'Description'); assert.equal(resolved.fit,'contain');
  assert.equal(resolved.src,index['/assets/photo.png'].src);
});

test('Les images absentes et liens symboliques dans médias ou contenus bloquent la préparation', async t => {
  const work = await workspace(t), contentPath = join(work.content,'page.json');
  await writeFile(contentPath,JSON.stringify({image:{src:'/assets/photo.png'}}));
  await assert.rejects(prepareMedia({rootDir:work.root,outputDir:work.output}), /absente/);
  const outside = join(work.root,'outside.png'); await writeFile(outside,await photo(20,20));
  await symlink(outside,join(work.assets,'photo.png'));
  await assert.rejects(prepareMedia({rootDir:work.root,outputDir:work.output}), /non régulier/);
  await assert.rejects(optimizeImage({source:join(work.assets,'photo.png'),sourceUrl:'/assets/photo.png',outputDir:work.output}), /non régulier/);
  await rm(join(work.assets,'photo.png'));
  await writeFile(join(work.assets,'photo.png'),await photo(20,20));
  await symlink(contentPath,join(work.content,'linked.json'));
  await assert.rejects(prepareMedia({rootDir:work.root,outputDir:work.output}), /symbolique/);
});

test('Un dossier uploads symbolique est refusé, même si sa cible reste dans le projet', async t => {
  const work = await workspace(t);
  const replacement = join(work.assets,'replacement'); await mkdir(replacement); await writeFile(join(replacement,'photo.png'),await photo(20,20));
  await rm(join(work.assets,'uploads'),{recursive:true}); await symlink(replacement,join(work.assets,'uploads'));
  await writeFile(join(work.content,'page.json'),JSON.stringify({src:'/assets/uploads/photo.png'}));
  await assert.rejects(prepareMedia({rootDir:work.root,outputDir:work.output}), /Dossier média non régulier/);
});

test('Le rendu refuse les dimensions incohérentes et les variantes injectées hors médiathèque', () => {
  setMediaIndex({});
  assert.throws(() => resolveMedia({src:'/assets/photo.png',width:0,height:40}), /préparer/);
  assert.throws(() => resolveMedia({src:'/assets/photo.png',width:40,height:40,srcset:[{src:'https://outside.invalid/a.png',width:40}]}), /responsive/);
  assert.throws(() => resolveMedia({src:'/assets/photo.png',width:40,height:40,srcset:[{src:'/assets/photo.png',width:80}]}), /responsive/);
  assert.throws(() => setMediaIndex({'/assets/photo.png':{src:'https://outside.invalid/a.png',width:40,height:40}}), /Index/);
  assert.deepEqual(resolveMedia({src:'/assets/photo.png',width:40,height:40,alt:'Texte'}), {src:'/assets/photo.png',width:40,height:40,alt:'Texte'});
});
