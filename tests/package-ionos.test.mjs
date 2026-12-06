import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,stat,chmod} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {packagePreview} from '../scripts/package-ionos.mjs';

const html = '<!doctype html><meta name="robots" content="noindex, nofollow"><h1>JLM</h1>';
async function fixture(t) {
  const base = await mkdtemp(resolve(tmpdir(),'jlm-package-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const sourceDir=resolve(base,'dist'),destinationDir=resolve(base,'packages');
  await mkdir(resolve(sourceDir,'api'),{recursive:true});
  await mkdir(resolve(sourceDir,'assets'));
  const files={
    'index.html':html,'contact.html':html,'404.html':html,
    '.htaccess':'Header always set X-Robots-Tag "noindex, nofollow"\nRewriteEngine On\n',
    'robots.txt':'User-agent: *\nDisallow: /\n',
    'build-info.json':JSON.stringify({mode:'preview',routes:['/','/contact']}),
    'api/contact.php':'<?php /* fixture endpoint */',
    'api/contact-lib.php':'<?php /* fixture library */',
    'api/contact-mail.php':'<?php /* fixture transport */',
    'api/vendor/.htaccess':'Require all denied\n',
    'api/vendor/phpmailer/src/PHPMailer.php':'<?php /* fixture PHPMailer */',
    'api/vendor/phpmailer/src/SMTP.php':'<?php /* fixture SMTP */',
    'api/vendor/phpmailer/src/Exception.php':'<?php /* fixture Exception */',
    'api/vendor/phpmailer/LICENSE':'PHPMailer license fixture',
    'api/vendor/phpmailer/VERSION':'7.4.1\n',
    'assets/site.css':'body { color: #173b50; }',
  };
  for(const [path,data] of Object.entries(files)) {
    await mkdir(dirname(resolve(sourceDir,path)),{recursive:true});
    await writeFile(resolve(sourceDir,path),data);
  }
  return {sourceDir,destinationDir};
}
function tarFiles(buffer) {
  const entries = [];
  for(let offset=0;offset+512<=buffer.length;) {
    const header=buffer.subarray(offset,offset+512);
    if(header.every(byte=>byte===0)) break;
    const path=header.subarray(0,100).toString().replace(/\0.*$/s,'');
    const size=parseInt(header.subarray(124,136).toString().replace(/\0.*$/s,''),8);
    const expected=parseInt(header.subarray(148,154).toString(),8);
    const actual=[...header].reduce((sum,value,index)=>sum+(index>=148&&index<156?32:value),0);
    assert.equal(actual,expected,'checksum ustar');
    entries.push({path,mode:parseInt(header.subarray(100,108).toString(),8),type:header.subarray(156,157).toString()});
    offset+=512+Math.ceil(size/512)*512;
  }
  return entries;
}

test('Paquet reproductible, verrouillé par défaut, manifeste vérifiable et dossiers privés séparés',async t=>{
  const options=await fixture(t);
  const one=await packagePreview(options),two=await packagePreview(options);
  assert.equal(one.sha256,two.sha256);
  assert.equal(one.archive,two.archive);
  assert.equal(one.protection,'deny-all');
  const htaccess=await readFile(resolve(one.directory,'public/.htaccess'),'utf8');
  assert.match(htaccess,/Require all denied/);
  assert.match(htaccess,/X-Robots-Tag "noindex, nofollow"/);
  const manifest=JSON.parse(await readFile(resolve(one.directory,'manifest.json'),'utf8'));
  for(const entry of manifest.files) {
    const data=await readFile(resolve(one.directory,entry.path));
    assert.equal(data.length,entry.bytes);
    assert.equal(createHash('sha256').update(data).digest('hex'),entry.sha256);
  }
  assert.ok(manifest.files.some(e=>e.path==='private/contact.example.php'));
  for(const path of ['api/contact-mail.php','api/vendor/.htaccess','api/vendor/phpmailer/src/PHPMailer.php',
    'api/vendor/phpmailer/src/SMTP.php','api/vendor/phpmailer/src/Exception.php','api/vendor/phpmailer/LICENSE','api/vendor/phpmailer/VERSION']) {
    assert.ok(manifest.files.some(e=>e.path==='public/'+path),path);
  }
  assert.equal(await readFile(resolve(one.directory,'public/api/vendor/.htaccess'),'utf8'),'Require all denied\n');
  assert.ok(!manifest.files.some(e=>/\/(?:contact\.php|\.htpasswd)$/.test(e.path)&&!e.path.startsWith('public/api/')));
  const data=await readFile(one.archive);
  assert.equal(createHash('sha256').update(data).digest('hex'),one.sha256);
  const entries=tarFiles(data);
  assert.equal(entries.find(e=>e.path==='jlm-preproduction/private/').mode,0o700);
  assert.equal(entries.find(e=>e.path==='jlm-preproduction/private/contact.example.php').mode,0o600);
  assert.equal(entries.find(e=>e.path==='jlm-preproduction/public/index.html').mode,0o644);
  for (const entry of entries.filter(e=>e.path.startsWith('jlm-preproduction/public/'))) {
    assert.equal(entry.mode, entry.type === '5' ? 0o755 : 0o644, entry.path);
  }
});

test('Le dossier transférable conserve public644/755 et privé600/700, y compris après un ancien paquet',async t=>{
  const options=await fixture(t);
  const result=await packagePreview(options);
  const mode=async path=>(await stat(resolve(result.directory,path))).mode & 0o777;
  const publicDirectories=['public','public/api','public/api/vendor','public/api/vendor/phpmailer','public/api/vendor/phpmailer/src','public/assets'];
  const publicFiles=['public/.htaccess','public/index.html','public/api/contact.php','public/api/contact-lib.php','public/api/contact-mail.php',
    'public/api/vendor/.htaccess','public/api/vendor/phpmailer/src/PHPMailer.php','public/api/vendor/phpmailer/src/SMTP.php',
    'public/api/vendor/phpmailer/src/Exception.php','public/api/vendor/phpmailer/LICENSE','public/api/vendor/phpmailer/VERSION'];
  for (const path of publicDirectories) assert.equal(await mode(path),0o755,path);
  for (const path of publicFiles) assert.equal(await mode(path),0o644,path);
  assert.equal(await mode('private'),0o700);
  for (const path of ['private/contact.example.php','private/.htaccess','manifest.json','INSTALLATION.txt']) assert.equal(await mode(path),0o600,path);
  assert.equal((await stat(result.archive)).mode & 0o777,0o600);
  // Reproduce the old directory used to create the failing deployment ZIP.
  for (const path of publicFiles) await chmod(resolve(result.directory,path),0o600);
  for (const path of publicDirectories) await chmod(resolve(result.directory,path),0o700);
  const repaired=await packagePreview(options);
  assert.equal(repaired.sha256,result.sha256,'Permission repair must not change immutable artifact contents.');
  for (const path of publicDirectories) assert.equal(await mode(path),0o755,path);
  for (const path of publicFiles) assert.equal(await mode(path),0o644,path);
  assert.equal(await mode('private/contact.example.php'),0o600,'Private configuration remains private.');
});

test('HTTP Basic exige un chemin privé et HTTPS ; aucun mot de passe n’est embarqué',async t=>{
  const options=await fixture(t);
  const result=await packagePreview({...options,authUserFile:'/srv/jlm/private/.htpasswd',stagingOrigin:'https://preprod.example.org'});
  assert.equal(result.protection,'http-basic');
  const rules=await readFile(resolve(result.directory,'public/.htaccess'),'utf8');
  assert.match(rules,/AuthType Basic/);assert.match(rules,/Require valid-user/);
  assert.match(rules,/Require expr "%\{HTTPS\} == 'on'"/);
  assert.ok(rules.includes('RewriteCond %{HTTP_HOST} !^preprod\\.example\\.org$ [NC]'));
  assert.ok(!rules.includes('AuthUserFile "public/'));
  await assert.rejects(readFile(resolve(result.directory,'private/.htpasswd')),/ENOENT/);
});

test('Refus des destinations publiques, du HTTP, des chemins dangereux et paramètres incomplets',async t=>{
  const options=await fixture(t);
  for(const extra of [
    {authUserFile:'/srv/jlm/private/.htpasswd'},
    {authUserFile:'/srv/jlm/private/.htpasswd',stagingOrigin:'https://www.jlm-chauffage.com'},
    {authUserFile:'/srv/jlm/private/.htpasswd',stagingOrigin:'http://preprod.example.org'},
    {authUserFile:'/srv/jlm/public/.htpasswd',stagingOrigin:'https://preprod.example.org'},
    {authUserFile:'/srv/jlm/private/../.htpasswd',stagingOrigin:'https://preprod.example.org'},
    {authUserFile:'/srv/jlm/private/.htpasswd\nRequire all granted',stagingOrigin:'https://preprod.example.org'},
  ]) await assert.rejects(packagePreview({...options,...extra}));
});

test('Refus des fichiers secrets inattendus et liens symboliques dans dist',async t=>{
  const options=await fixture(t);
  await writeFile(resolve(options.sourceDir,'.env'),'DO_NOT_PACKAGE=value');
  await assert.rejects(packagePreview(options),/fichier inattendu/);
  await rm(resolve(options.sourceDir,'.env'));
  await symlink(resolve(options.sourceDir,'index.html'),resolve(options.sourceDir,'assets/linked.html'));
  await assert.rejects(packagePreview(options),/lien symbolique/);
});

test('Refus d’un mode production ou d’une page indexable dans un paquet de préproduction',async t=>{
  const options=await fixture(t);
  await writeFile(resolve(options.sourceDir,'build-info.json'),JSON.stringify({mode:'production',routes:['/','/contact']}));
  await assert.rejects(packagePreview(options),/construction de préproduction/);
  await writeFile(resolve(options.sourceDir,'build-info.json'),JSON.stringify({mode:'preview',routes:['/','/contact']}));
  await writeFile(resolve(options.sourceDir,'contact.html'),'<h1>Contact</h1>');
  await assert.rejects(packagePreview(options),/page indexable/);
});

test('Refus d’une page manquante et prise en charge du format dossier historique',async t=>{
  const options=await fixture(t);
  await rm(resolve(options.sourceDir,'contact.html'));
  await assert.rejects(packagePreview(options),/page manquant/);
  await mkdir(resolve(options.sourceDir,'contact'));
  await writeFile(resolve(options.sourceDir,'contact/index.html'),html);
  const result=await packagePreview(options);
  assert.equal(result.routes,2);
});

test('Refus d’un transport SMTP incomplet ou de dépendances accessibles sur le Web',async t=>{
  const options=await fixture(t);
  const dependency=resolve(options.sourceDir,'api/vendor/phpmailer/src/SMTP.php');
  const original=await readFile(dependency);
  await rm(dependency);
  await assert.rejects(packagePreview(options),/SMTP\.php manque/);
  await writeFile(dependency,original);
  await writeFile(resolve(options.sourceDir,'api/vendor/.htaccess'),'Require all granted\n');
  await assert.rejects(packagePreview(options),/accès HTTP aux dépendances PHP non verrouillé/);
});
