import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, cp, symlink, writeFile, readFile, rm, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve, join, dirname, basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import sharp from 'sharp';
import {collectRelease, historicalRoutes, publicOrigin, publicDirectory, repository} from '../scripts/deploy-content.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publication = {enabled:true, repository, branch:'main', publicOrigin, publicDirectory};

test('Construction publique isolée : activation explicite, médias optimisés et administration protégée', async t => {
  // Never read/copy the real private/, .local/ or active configuration files.
  const project = await mkdtemp(join(tmpdir(), 'jlm-build-integration-'));
  t.after(() => rm(project, {recursive:true, force:true}));
  await Promise.all([
    cp(join(root,'src'),join(project,'src'),{recursive:true}),
    cp(join(root,'design/accueil/assets'),join(project,'design/accueil/assets'),{recursive:true}),
    mkdir(join(project,'scripts'),{recursive:true}),
    mkdir(join(project,'docs'),{recursive:true}),
    mkdir(join(project,'config'),{recursive:true}),
    mkdir(join(project,'private'),{recursive:true}),
    mkdir(join(project,'dist'),{recursive:true}),
    mkdir(join(project,'server/vendor/phpmailer/src'),{recursive:true})
  ]);
  for (const name of ['build.mjs','prepare-media.mjs','generate-admin-config.mjs','deploy-content.mjs','publication-receipt.mjs']) await cp(join(root,'scripts',name),join(project,'scripts',name));
  await cp(join(root,'docs/matrice-migration.json'),join(project,'docs/matrice-migration.json'));
  await writeFile(join(project,'package.json'),'\{"type":"module"}\n');
  await symlink(join(root,'node_modules'),join(project,'node_modules'),'dir');
  await writeFile(join(project,'private/contact.php'),'PRIVATE_TEST_SENTINEL');
  for (const name of ['contact.php','contact-lib.php','contact-mail.php']) await writeFile(join(project,'server',name),'<?php /* SERVER_TEST_SENTINEL */');
  for (const name of ['src/PHPMailer.php','src/SMTP.php','src/Exception.php','LICENSE','VERSION']) await writeFile(join(project,'server/vendor/phpmailer',name),'TEST DEPENDENCY');
  const run = () => spawnSync(process.execPath,['scripts/build.mjs','--content-release'], {cwd:project, encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});

  await t.test('La configuration absente, désactivée ou visant une autre destination ne détruit pas la construction précédente', async () => {
    await writeFile(join(project,'dist/previous.txt'),'EXISTING_BUILD');
    let result = run();
    assert.notEqual(result.status,0); assert.match(result.stderr,/configuration de publication absente/);
    assert.equal(await readFile(join(project,'dist/previous.txt'),'utf8'),'EXISTING_BUILD');
    for (const invalid of [{...publication,enabled:false},{...publication,publicDirectory:'/another/public'}]) {
      await writeFile(join(project,'config/publication.json'),JSON.stringify(invalid));
      result = run(); assert.notEqual(result.status,0); assert.match(result.stderr,/PUBLICATION_/);
      assert.equal(await readFile(join(project,'dist/previous.txt'),'utf8'),'EXISTING_BUILD');
    }
  });

  await t.test('Un changement d’image produit des WebP sans publier le fichier original ni ses métadonnées', async () => {
    const uploads = join(project,'src/assets/uploads'); await mkdir(uploads,{recursive:true});
    const photo = await sharp({create:{width:2200,height:1800,channels:3,background:{r:20,g:100,b:160}}})
      .withMetadata({orientation:6}).withExifMerge({IFD0:{Artist:'PRIVATE_TEST_METADATA'}}).jpeg().toBuffer();
    await writeFile(join(uploads,'integration-photo.jpg'),photo);
    const home = JSON.parse(await readFile(join(project,'src/content/home.json'),'utf8'));
    home.hero.image.src='/assets/uploads/integration-photo.jpg';
    home.hero.image.width=1; home.hero.image.height=1;
    await writeFile(join(project,'src/content/home.json'),JSON.stringify(home));
    await writeFile(join(project,'config/publication.json'),JSON.stringify(publication));
    await writeFile(join(project,'config/analytics.json'),JSON.stringify({enabled:false}));
    const result = run(); assert.equal(result.status,0,result.stderr || result.error?.message);
    const info=JSON.parse(await readFile(join(project,'dist/build-info.json'),'utf8'));
    assert.equal(info.mode,'production'); assert.equal(info.contentRelease,true);
    assert.deepEqual([...info.routes].sort(),[...historicalRoutes].sort());
    const html = await readFile(join(project,'dist/index.html'),'utf8');
    const tariffs=JSON.parse(await readFile(join(project,'src/content/tarifs-chauffage.json'),'utf8'));
    const frame=html.match(/data-src="(\/assets\/simulateur\/bilan-[a-f0-9]+\.html)"/);
    assert.ok(frame,'Le bilan doit être versionné');
    for(const file of ['/assets/calcul-chauffage.js',frame[1],'/assets/simulateur/bilan.html']){
      const output=await readFile(join(project,'dist',file),'utf8');
      const embedded=output.match(/const token='(%7B[^']+)';/);
      assert.ok(embedded,file);
      assert.deepEqual(JSON.parse(decodeURIComponent(embedded[1])),tariffs.years,file);
    }
    assert.doesNotMatch(html,/PRIVATE_TEST_METADATA|\/assets\/uploads\/|jlm-analytics-config/);
    const sources=[...html.matchAll(/src="(\/assets\/generated\/integration-photo-[^"]+)"/g)].map(match=>match[1]);
    assert.ok(sources.length>0);
    const mediaIndex=JSON.parse(await readFile(join(project,'dist/admin/media-index.json'),'utf8'));
    assert.equal(mediaIndex.schema,1);
    assert.equal(mediaIndex.images['/assets/uploads/integration-photo.jpg'].src,sources[0]);
    assert.deepEqual(Object.keys(mediaIndex.images['/assets/uploads/integration-photo.jpg']).sort(),['height','src','width']);
    for (const source of sources) {
      const metadata=await sharp(await readFile(join(project,'dist',source.slice(1)))).metadata();
      assert.equal(metadata.format,'webp'); assert.ok(metadata.width<=1600 && metadata.height<=1600);
      assert.equal(metadata.orientation,undefined); assert.equal(metadata.exif,undefined); assert.equal(metadata.icc,undefined);
    }
    await assert.rejects(readdir(join(project,'dist/assets/uploads')),{code:'ENOENT'});
    await assert.rejects(readFile(join(project,'dist/private/contact.php')),{code:'ENOENT'});
  });

  await t.test('Le manifeste de publication préserve le SEO et exclut le formulaire, sa configuration et la configuration serveur globale', async () => {
    const files=await collectRelease(project), names=files.map(file=>file.path);
    for (const excluded of ['api/contact.php','api/contact-lib.php','api/contact-mail.php','private/contact.php','.htaccess','build-info.json','assets/uploads/integration-photo.jpg']) assert.equal(names.includes(excluded),false,excluded);
    for (const file of files) assert.doesNotMatch(file.data.toString(),/PRIVATE_TEST_SENTINEL|SERVER_TEST_SENTINEL/);
    for (const route of historicalRoutes) {
      const name=route==='/'?'index.html':route.slice(1)+'.html';
      const html=files.find(file=>file.path===name).data.toString();
      assert.ok(html.includes(`<link rel="canonical" href="${publicOrigin+route}">`));
      assert.ok(html.includes('<meta name="robots" content="index, follow">'));
      assert.ok(html.includes('name="google-site-verification"'));
      assert.doesNotMatch(html,/Version de travail/);
      for (const [,url] of html.matchAll(/(?:src|href)="(\/assets\/[A-Za-z0-9_-]+\.(?:css|js)[^"]*)"/g)) assert.match(url,/\?v=[a-f0-9]{12}$/);
    }
    assert.ok(files.find(file=>file.path==='contact.html').data.toString().includes('action="/api/contact.php"'));
    assert.match(files.find(file=>file.path==='robots.txt').data.toString(),/Disallow: \/admin\//);
    const adminRules=files.find(file=>file.path==='admin/.htaccess')?.data.toString();
    assert.ok(adminRules);
    assert.match(adminRules,/Cache-Control "no-store"/);
    assert.match(adminRules,/X-Robots-Tag "noindex, nofollow, noarchive"/);
    assert.match(files.find(file=>file.path==='admin/index.html').data.toString(),/name="robots" content="noindex, nofollow, noarchive"/);
    const runtime=JSON.parse(files.find(file=>file.path==='admin/runtime-config.json').data);
    assert.equal(runtime.enabled,false);
    assert.equal(runtime.turboSiteId,'');
    assert.ok(names.some(name=>name.startsWith('admin/vendor/') && basename(name)==='decap-cms.js'));
  });
});
