import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {root} from './build.mjs';
import {paths} from '../src/site.mjs';

const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm','.yml':'application/yaml','.json':'application/json','.txt':'text/plain; charset=utf-8','.xml':'application/xml'};
export function createPreviewServer() {
  const base=resolve(root,'dist');
  return createServer(async(req,res)=>{
    res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
    let path;try{path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end('Adresse invalide');return;}
    if(path==='/api/contact.php') {
      req.resume();res.writeHead(req.method==='POST'?503:405,{'Content-Type':'application/json','Allow':'POST'});
      res.end(JSON.stringify({ok:false,message:'L’envoi n’est pas encore activé sur cette version de travail. Vous pouvez nous joindre au 03 83 25 72 00.'}));return;
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});res.end();return;}
    if(path==='/home'||path==='/home/'){res.writeHead(301,{'Location':'/'});res.end();return;}
    if(path==='/api'||path.startsWith('/api/')||path.includes('\\')||path.split('/').some(s=>s.startsWith('.'))||path.endsWith('.php')) {res.writeHead(404);res.end('Introuvable');return;}
    const canonical=path==='/index.html'?'/':path.endsWith('.html')?path.slice(0,-5):path.endsWith('/')&&path!=='/'?path.slice(0,-1):null;
    if(canonical&&paths.includes(canonical)){res.writeHead(301,{'Location':canonical});res.end();return;}
    if(path==='/build-info.json'){res.writeHead(404);res.end();return;}
    let file=resolve(base,path==='/'?'index.html':paths.includes(path)?path.slice(1)+'.html':'.'+path);
    if(file!==base&&!file.startsWith(base+sep)){res.writeHead(404);res.end();return;}
    try {
      const info=await stat(file);
      if(info.isDirectory()) {
        if(path!=='/'&&!path.endsWith('/')){res.writeHead(301,{'Location':path+'/'});res.end();return;}
        file=resolve(file,'index.html');
      }
      const data=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(req.method==='HEAD'?undefined:data);
    }catch{res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});res.end(req.method==='HEAD'?undefined:await readFile(resolve(base,'404.html')));}
  });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const port=Number(process.env.PORT||8766);createPreviewServer().listen(port,'127.0.0.1',()=>console.log(`Aperçu local : http://127.0.0.1:${port}/ — aucun envoi d’email dans cet aperçu Node.`));}
