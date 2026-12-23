// Pinned update of the existing PHP portal only. No PHP file enters the CMS release allowlist.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import Client from 'ssh2-sftp-client';
import { canPublishCommit, connectionOptions, validateConfig, scopedSftpClient, publicDirectory, assertExistingPublicSite, protectDirectory, checkAtomicReplacement, putVerified, publicGet } from './deploy-content.mjs';

const env=process.env, destination=publicDirectory+'/espace-prive.php';
const hash=data=>createHash('sha256').update(data).digest('hex');
const previous='9866b1e6d3909c0f6453ddfb3e81d5b82d7774028948c052776150ad997358ac';
const permitted='1f52121b443eae3362732521beb34fb3dc7a7bda38b77cc8724aefc99efebff5';

// Le seul ajout traité par cette migration est le lien de l'ancien atelier.
// Le reste du portail doit correspondre octet pour octet à la version approuvée.
// Aucun contenu distant ni adresse privée ne doit apparaître dans les journaux.
function previousPortal(bytes) {
  if(hash(bytes)===previous) return true;
  const ref=execFileSync('git',['show','106f327c21be7ec3abcc2f5587b72948623792b1:server/espace-prive.php']);
  if(hash(ref)!==previous) throw Error();
  const base=ref.toString('utf8'), live=bytes.toString('utf8');
  if(!Buffer.from(live).equals(bytes)) return false;
  const link=/<a(?:[ \t]+(?:class|target|rel|title|aria-label|referrerpolicy|href)="[^"<>]*")+\s*>\s*Outils\s*(?:·|&middot;|&#183;)\s*HydroPlan\s*<\/a>/gu;
  const matches=[...live.matchAll(link)];
  if(matches.length===1) {
    const found=matches[0], a=found.index,b=a+found[0].length;
    const dest=[...found[0].matchAll(/\shref="([^"]+)"/g)];
    if(dest.length===1&&hash(dest[0][1].replace(/\/$/,''))==='b304cddbfc7e315490b068fb81a4c81a2004a195053d041722ba78f928e57efa'){
      const lhs=live.slice(0,a),rhs=live.slice(b);
      for(const left of [lhs,lhs.trimEnd()]) for(const right of [rhs,rhs.trimStart()]){
        if(left+right===base && a>base.indexOf('<nav>') && left.length<=base.indexOf('</nav>')) return true;
      }
    }
  }
  const lines=base.split('\n'), other=live.split('\n');
  let i=0,k=0;
  while(i<lines.length&&lines[i]===other[i]) i++;
  while(k<Math.min(lines.length-i,other.length-i)&&lines.at(-1-k)===other.at(-1-k)) k++;
  console.error('Divergence avec la référence publique, début / fin / lignes ajoutées / liens reconnus',i+1,lines.length-k,other.length-lines.length,matches.length);
  return false;
}

let original;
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
  phase='présence du portail';
  if(await client.exists(destination)!=='-') throw Error();
  const old=await client.get(destination);
  original=hash(old);
  if(original!==permitted) {
    phase='comparaison de la version en ligne';
    if(!previousPortal(old)) throw Error();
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
  console.error('Installation HydroPlan interrompue pendant la phase',phase);
  process.exitCode=1;
} finally {
  if(client) await client.end().catch(()=>{});
}
