import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const reference=createRequire(import.meta.url)('../src/global-reference.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../site');
const port=Number(process.env.PORT||8890);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.zip':'application/zip','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.txt':'text/plain; charset=utf-8'};
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Security-Policy',"frame-ancestors 'none'");
 res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
try{
 const url=new URL(req.url,'http://localhost'),requested=decodeURIComponent(url.pathname);
 if(requested==='/medicion/'||requested==='/medicion/index.html'){
  res.setHeader('Content-Security-Policy',"frame-ancestors 'self'");
  res.setHeader('X-Frame-Options','SAMEORIGIN');
 }
 if(requested==='/downloads/manifest.json')res.setHeader('Access-Control-Allow-Origin','*');
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
 const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'};
 // Optional local preview: only this validated aggregate is exposed, never its folder.
 if(requested==='/global-reference.json'&&process.env.PBIS_GLOBAL_REFERENCE_FILE){
  const raw=Buffer.from(JSON.stringify(reference.validate(JSON.parse(fs.readFileSync(process.env.PBIS_GLOBAL_REFERENCE_FILE,'utf8')))));
  res.writeHead(200,{...headers,'Content-Type':'application/json; charset=utf-8','Content-Length':raw.length});res.end(req.method==='HEAD'?undefined:raw);return;
 }
 const file=path.resolve(root,'.'+requested+(requested.endsWith('/')?'index.html':''));
 if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 if(!requested.endsWith('/')&&fs.statSync(file).isDirectory()){res.writeHead(308,{Location:'/'+requested.replace(/^\/+/, '')+'/'+url.search});res.end();return;}
 const stat=fs.statSync(file);if(!stat.isFile())throw Error();
 res.writeHead(200,{...headers,'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':stat.size});
 if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
}catch{res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});res.end(req.method==='HEAD'?undefined:fs.readFileSync(path.join(root,'404.html')));}}).listen(port,'127.0.0.1',()=>console.log('PBIS web local: http://127.0.0.1:'+server.address().port));
