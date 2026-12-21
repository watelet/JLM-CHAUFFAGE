// Pinned update of the existing PHP portal only. No PHP file enters the CMS release allowlist.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Client from 'ssh2-sftp-client';
import { canPublishCommit, connectionOptions, validateConfig, scopedSftpClient, publicDirectory, assertExistingPublicSite, protectDirectory, checkAtomicReplacement, putVerified, publicGet } from './deploy-content.mjs';

const env=process.env, destination=publicDirectory+'/espace-prive.php';
const hash=data=>createHash('sha256').update(data).digest('hex');
const previous='15396c067f58de5ba41917e86dfce06ad34d53eab476e932ba0d6dfc1c927be7';
const permitted='9866b1e6d3909c0f6453ddfb3e81d5b82d7774028948c052776150ad997358ac';
let client, installed=false, phase='configuration', backup;
try {
  const config=validateConfig(JSON.parse(await readFile('config/publication.json','utf8')));
  if(!await canPublishCommit(env)) throw Error();
  const data=await readFile('server/espace-prive.php');
  if(hash(data)!==permitted) throw Error();
  client=scopedSftpClient(new Client('hydroplan'), config.sftpRoot??publicDirectory);
  phase='identification';
  await client.connect(connectionOptions(env));
  await assertExistingPublicSite(client);
  phase='installation';
  if(await client.exists(destination)!=='-') throw Error();
  const old=await client.get(destination);
  if(hash(old)!==previous && hash(old)!==permitted) throw Error();
  if(hash(old)===previous) {
    const dir=publicDirectory+'/.hp-stage-'+env.GITHUB_RUN_ID+'-'+(env.GITHUB_RUN_ATTEMPT||1);
    await protectDirectory(client,dir,fetch,env.GITHUB_SHA);
    await checkAtomicReplacement(client,dir);
    backup=dir+'/previous.php';
    await putVerified(client,old,backup,0o644);
    await putVerified(client,data,dir+'/espace-prive.php',0o644);
    if(!await canPublishCommit(env) || await client.exists(destination)!=='-' || hash(await client.get(destination))!==previous) throw Error();
    await client.posixRename(dir+'/espace-prive.php',destination);
    installed=true;
  }
  if(hash(await client.get(destination))!==permitted) throw Error();
  phase='connexion';
  for(const query of ['','?p=admin','?p=logiciel']){
    const r=await publicGet('/espace-prive.php'+query,fetch,env.GITHUB_SHA);
    const html=await r.text();
    if(!/no-store/i.test(r.headers.get('cache-control')) || !/noindex/i.test(r.headers.get('x-robots-tag'))) throw Error();
    if(query==='?p=logiciel'?r.status!==401||html.length!==0:r.status!==200||!html.includes('id="hp-login"')) throw Error();
    if(query==='?p=admin' && !html.includes('Accéder à la gestion des utilisateurs')) throw Error();
    console.log('Contrôle anonyme',query||'connexion',r.status);
  }
  console.log('Portail vérifié, aucun message envoyé.');
} catch {
  if(installed && await client.exists(destination)==='-' && hash(await client.get(destination))===permitted && hash(await client.get(backup))===previous) {
    await client.posixRename(backup,destination);
    if(hash(await client.get(destination))!==previous) throw Error('Restauration à contrôler');
    console.log('Portail précédent restauré et vérifié.');
  }
  console.error('Installation HydroPlan interrompue pendant la phase',phase);
  process.exitCode=1;
} finally {
  if(client) await client.end().catch(()=>{});
}
