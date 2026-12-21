// Initial installation or re-delivery of the very same approved portal. No PHP file enters the CMS release allowlist.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Client from 'ssh2-sftp-client';
import { canPublishCommit, connectionOptions, validateConfig, scopedSftpClient, publicDirectory, assertExistingPublicSite, protectDirectory, checkAtomicReplacement, putVerified, publicGet } from './deploy-content.mjs';

const env=process.env, destination=publicDirectory+'/espace-prive.php';
const hash=data=>createHash('sha256').update(data).digest('hex');
const permitted='1baec67684ec9f0ff1e42165f658925a20910708372fe4b457b41239fb302685';
let client, installed=false, phase='configuration';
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
  const type=await client.exists(destination);
  const refresh=env.HP_RELEASE==='v4';
  if(refresh) {
    // Refuse drift or an absent installation. Never read or overwrite the private storage.
    const expected=(await readFile('releases/hydroplan-v4.sha256','utf8')).trim();
    if(type!=='-' || hash(await client.get(destination))!==permitted ||
      !/^[0-9a-f]{64}$/.test(expected) || !data.toString().includes("const SOFTWARE = '"+expected+"';")) throw Error();
  }
  if(type===false || refresh) {
    const dir=publicDirectory+'/.hp-stage-'+env.GITHUB_RUN_ID+'-'+(env.GITHUB_RUN_ATTEMPT||1);
    await protectDirectory(client,dir,fetch,env.GITHUB_SHA);
    await checkAtomicReplacement(client,dir);
    await putVerified(client,data,dir+'/espace-prive.php',0o644);
    if(!await canPublishCommit(env)) throw Error();
    if(refresh ? (await client.exists(destination)!=='-' || hash(await client.get(destination))!==permitted)
               : await client.exists(destination)) throw Error();
    await client.posixRename(dir+'/espace-prive.php',destination);
    installed=!refresh;
  } else if(type!=='-') throw Error();
  if(hash(await client.get(destination))!==permitted) throw Error();
  phase='connexion';
  for(const query of ['','?p=admin','?p=logiciel']){
    const r=await publicGet('/espace-prive.php'+query,fetch,env.GITHUB_SHA);
    const html=await r.text();
    if(!/no-store/i.test(r.headers.get('cache-control')) || !/noindex/i.test(r.headers.get('x-robots-tag'))) throw Error();
    if(query==='?p=logiciel'?r.status!==401||html.length!==0:r.status!==200||!html.includes('id="hp-login"')) throw Error();
    console.log('Contrôle anonyme',query||'connexion',r.status);
  }
  if(refresh) {
    const r=await publicGet('/espace-prive.php?p=livraison',fetch,env.GITHUB_SHA);
    if(r.status!==200) throw Error();
    console.log((await r.text()).includes('Livraison initiale')?'Livraison disponible pour une heure':'Aucun dépôt requis ou indisponible');
  }
  console.log('Portail vérifié, aucun message envoyé.');
} catch {
  if(installed && await client.exists(destination)==='-' && hash(await client.get(destination))===permitted) await client.delete(destination);
  console.error('Installation HydroPlan interrompue pendant la phase',phase);
  process.exitCode=1;
} finally {
  if(client) await client.end().catch(()=>{});
}
