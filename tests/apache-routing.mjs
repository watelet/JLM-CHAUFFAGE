// Explicit local integration check; not loaded by node --test tests/*.test.mjs.
// Requires a native Apache 2.4 installation. No PHP handler or real mail transport.
import {readFile,writeFile,mkdir,mkdtemp,cp,access,rm} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {request} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const binary=process.env.JLM_TEST_APACHE_BIN||'/usr/sbin/httpd';
const moduleDir=process.env.JLM_TEST_APACHE_MODULES||'/usr/libexec/apache2';
const quoted=value=>'"'+value.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';

async function unusedPort() {
  const server=createServer();
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  const {port}=server.address();
  await new Promise((ok,no)=>server.close(error=>error?no(error):ok()));
  return port;
}
async function stop(child) {
  if(child.exitCode!==null||child.signalCode!==null)return;
  const exited=new Promise(ok=>child.once('exit',ok));
  child.kill('SIGTERM');
  await Promise.race([exited,delay(4000)]);
  if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await exited;}
}

export async function checkApache() {
  await access(binary);
  const info=JSON.parse(await readFile(resolve(root,'dist/build-info.json'),'utf8'));
  assert.equal(info.mode,'preview','Construire une préproduction avant ce contrôle local.');
  const {apacheRules}=await import('../scripts/build.mjs');
  assert.equal(typeof apacheRules,'function','Le build doit exporter apacheRules(production=false).');
  const parent=resolve(root,'.local/apache-test');
  await mkdir(parent,{recursive:true});
  // macOS privacy protection can prevent httpd from reading ~/Documents.
  // Copy non-sensitive fixtures to the OS temporary directory, retain only the report.
  const run=await mkdtemp(resolve(tmpdir(),'jlm-apache-'));
  const preview=resolve(run,'preview'),production=resolve(run,'production'),locked=resolve(run,'locked');
  for(const directory of [preview,production,locked]) {
    await cp(resolve(root,'dist'),directory,{recursive:true});
    // An Apache without PHP must never serve the actual endpoint source, even locally.
    await writeFile(resolve(directory,'api/contact.php'),'LOCAL FIXTURE — PHP execution not tested.');
    await writeFile(resolve(directory,'api/contact-lib.php'),'PRIVATE_LIBRARY_FIXTURE');
    await writeFile(resolve(directory,'api/contact-mail.php'),'PRIVATE_LIBRARY_FIXTURE');
    for(const name of ['PHPMailer.php','SMTP.php','Exception.php']) {
      await writeFile(resolve(directory,'api/vendor/phpmailer/src',name),'PRIVATE_LIBRARY_FIXTURE');
    }
  }
  await writeFile(resolve(production,'.htaccess'),apacheRules(true));
  const original=await readFile(resolve(locked,'.htaccess'),'utf8');
  await writeFile(resolve(locked,'.htaccess'),'Require all denied\n'+original);
  const port=await unusedPort();
  const modules=['mpm_event','unixd','authz_core','authz_host','dir','mime','rewrite','headers','expires','log_config'];
  for(const name of modules)await access(resolve(moduleDir,'mod_'+name+'.so'));
  const virtual=(name,directory)=>`<VirtualHost 127.0.0.1:${port}>\nServerName ${name}\nDocumentRoot ${quoted(directory)}\n<Directory ${quoted(directory)}>\nAllowOverride All\nRequire all granted\n</Directory>\n</VirtualHost>\n`;
  const conf=[
    'ServerRoot '+quoted(run), 'PidFile '+quoted(resolve(run,'httpd.pid')),
    `Listen 127.0.0.1:${port}`, 'ServerName localhost',
    ...modules.map(name=>`LoadModule ${name}_module ${quoted(resolve(moduleDir,'mod_'+name+'.so'))}`),
    `User #${process.getuid()}`,`Group #${process.getgid()}`,
    'ErrorLog '+quoted(resolve(run,'error.log')), 'LogLevel warn',
    'TypesConfig /dev/null','AddType text/html .html','AddType text/css .css',
    'AddType application/javascript .js','AddType image/jpeg .jpg .jpeg','AddType image/png .png',
    '<Directory />','AllowOverride None','Require all denied','</Directory>',
    virtual('preview.local',preview),virtual('www.jlm-chauffage.com',production),virtual('locked.local',locked),
  ].join('\n')+'\n';
  const config=resolve(run,'httpd.conf');await writeFile(config,conf);
  const child=spawn(binary,['-f',config,'-DFOREGROUND'],{stdio:['ignore','pipe','pipe']});
  let diagnostics='',spawnError;
  child.stdout.on('data',data=>{diagnostics+=data;});child.stderr.on('data',data=>{diagnostics+=data;});
  child.on('error',error=>{spawnError=error;});
  const checks=[];
  async function check(path,status,{host='preview.local',location=null,denyText=null}={}) {
    // Native HTTP lets us select a virtual host without DNS or contacting the real domain.
    const response=await new Promise((ok,no)=>{
      const req=request({hostname:'127.0.0.1',port,path,headers:{Host:host},signal:AbortSignal.timeout(4000)},res=>{
        const chunks=[];res.on('data',data=>chunks.push(data));res.on('end',()=>ok({status:res.statusCode,headers:new Map(Object.entries(res.headers)),body:Buffer.concat(chunks).toString()}));res.on('error',no);
      });req.on('error',no);req.end();
    });
    const body=response.body;
    assert.equal(response.status,status,`${host}${path}: ${body.slice(0,200)}`);
    if(location!==null){
      const actual=response.headers.get('location');
      const expected=location.startsWith('http')?location:`http://${host}${location}`;
      assert.equal(actual,expected,`${host}${path}: Location`);
    }
    if(denyText)assert.ok(!body.includes(denyText),`${path}: contenu privé exposé`);
    if(status===200&&host==='preview.local')assert.match(response.headers.get('x-robots-tag')||'',/noindex/);
    checks.push({host,path,status:response.status,location:response.headers.get('location')});
  }
  try {
    let ready=false;
    for(let i=0;i<60;i++) {
      if(spawnError)throw spawnError;
      if(child.exitCode!==null)throw Error('Apache a quitté : '+diagnostics);
      try {await fetch(`http://127.0.0.1:${port}/`,{headers:{Host:'preview.local'},signal:AbortSignal.timeout(200)});ready=true;break;}catch{}
      await delay(50);
    }
    if(!ready)throw Error('Apache ne répond pas : '+diagnostics);
    for(const path of info.routes) {
      await check(path,200);
      if(path!=='/') {
        await check(path+'/',301,{location:path});
        await check(path+'.html',301,{location:path});
      }
    }
    await check('/index.html',301,{location:'/'});
    await check('/home',301,{location:'/'});await check('/home/',301,{location:'/'});
    await check('/page-inexistante-test-jlm',404);
    for(const host of ['preview.local','www.jlm-chauffage.com']) {
      for(const path of ['/.htaccess','/api/contact-lib.php','/api/contact-mail.php',
        '/api/vendor/phpmailer/src/PHPMailer.php','/api/vendor/phpmailer/src/SMTP.php','/api/vendor/phpmailer/src/Exception.php',
        '/api/vendor/phpmailer/LICENSE','/api/vendor/phpmailer/VERSION'])await check(path,403,{host,denyText:'PRIVATE_LIBRARY_FIXTURE'});
    }
    await check('/private/contact.php',404);
    await check('/home',301,{host:'www.jlm-chauffage.com',location:'https://www.jlm-chauffage.com/'});
    await check('/climatisation',301,{host:'www.jlm-chauffage.com',location:'https://www.jlm-chauffage.com/climatisation'});
    for(const path of ['/','/contact','/assets/logo-jlm.png','/api/contact.php'])await check(path,403,{host:'locked.local',denyText:'LOCAL FIXTURE'});
    const report={checkedAt:new Date().toISOString(),server:'Apache local',routes:info.routes.length,checks,
      limitations:['Aucun déploiement IONOS.','PHP non exécuté ; aucun envoi de mail.','Les règles de production sont testées ici en HTTP, sans suivre les redirections vers le domaine public.'],
      result:'passed'};
    await writeFile(resolve(parent,'report-latest.json'),JSON.stringify(report,null,2)+'\n');
    return {result:'passed',routes:info.routes.length,checks:checks.length,report:resolve(parent,'report-latest.json')};
  } catch(error) {
    let errorLog='';try{errorLog=await readFile(resolve(run,'error.log'),'utf8');}catch{}
    throw Error(error.message+'\n'+diagnostics+'\n'+errorLog.slice(-4000));
  } finally {await stop(child);await rm(run,{recursive:true,force:true});}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try{console.log(JSON.stringify(await checkApache(),null,2));}catch(error){console.error(error.message);process.exitCode=1;}
}
