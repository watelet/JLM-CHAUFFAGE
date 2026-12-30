// Pinned update of the existing PHP portal only. No PHP file enters the CMS release allowlist.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Client from 'ssh2-sftp-client';
import { canPublishCommit, connectionOptions, validateConfig, scopedSftpClient, publicDirectory, assertExistingPublicSite, protectDirectory, checkAtomicReplacement, putVerified, publicGet } from './deploy-content.mjs';

const env=process.env, destination=publicDirectory+'/espace-prive.php';
const hash=data=>createHash('sha256').update(data).digest('hex');
const previous='cf79d0c4b44e0d9dfb26bbfdeed3d61ee675f8ead56ce6f2b8838741acd7b34b';
const permitted='956e4038b45894f7c006b299d37b44ab8e084fcdd474e722707e06fc2ad75e82';
let original;
let client, installed=false, phase='configuration', backup;
try {
  const config=validateConfig(JSON.parse(await readFile('config/publication.json','utf8')));
  if(!await canPublishCommit(env)) throw Error();
  const data=await readFile('server/espace-prive.php');
  if(hash(data)!==permitted) throw Error();
  client=scopedSftpClient(new Client('klimaprojet'), config.sftpRoot??publicDirectory);
  phase='identification';
  await client.connect(connectionOptions(env));
  await assertExistingPublicSite(client);
  phase='présence du portail';
  if(await client.exists(destination)!=='-') throw Error();
  const old=await client.get(destination);
  original=hash(old);
  if(original!==permitted) {
    phase='comparaison de la version en ligne';
    if(original!==previous) throw Error();
    phase='protection de la sauvegarde';
    const dir=publicDirectory+'/.hp-stage-'+env.GITHUB_RUN_ID+'-'+(env.GITHUB_RUN_ATTEMPT||1);
    await protectDirectory(client,dir,fetch,env.GITHUB_SHA);
    phase='contrôle du remplacement atomique';
    await checkAtomicReplacement(client,dir);
    phase='sauvegarde et préparation';
    backup=dir+'/previous.php';
    await putVerified(client,old,backup,0o644);
    await putVerified(client,data,dir+'/espace-prive.php',0o644);
    phase='contrôle des modifications concurrentes';
    if(!await canPublishCommit(env) || await client.exists(destination)!=='-' || hash(await client.get(destination))!==original) throw Error();
    phase='remplacement';
    await client.posixRename(dir+'/espace-prive.php',destination);
    installed=true;
  }
  if(hash(await client.get(destination))!==permitted) throw Error();
  phase='connexion';
  for(const query of ['','?p=admin','?p=logiciel']){
    const r=await publicGet('/espace-prive.php'+query,fetch,env.GITHUB_SHA);
    const html=await r.text();
    if(!/no-store/i.test(r.headers.get('cache-control')) || !/noindex/i.test(r.headers.get('x-robots-tag'))) throw Error();
    if(r.status!==200||!html.includes('id="hp-login"')||html.includes('name="hp-session"')) throw Error();
    if(query==='?p=admin' && !html.includes('Accéder à la gestion des utilisateurs')) throw Error();
    console.log('Contrôle anonyme',query||'connexion',r.status);
  }
  console.log('Portail vérifié, aucun message envoyé.');
} catch {
  if(installed && await client.exists(destination)==='-' && hash(await client.get(destination))===permitted && hash(await client.get(backup))===original) {
    await client.posixRename(backup,destination);
    if(hash(await client.get(destination))!==original) throw Error('Restauration à contrôler');
    console.log('Portail précédent restauré et vérifié.');
  }
  console.error('Installation KlimaProjet interrompue pendant la phase',phase);
  process.exitCode=1;
} finally {
  if(client) await client.end().catch(()=>{});
}
