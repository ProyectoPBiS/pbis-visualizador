import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {verifyWorkerAsset} from './worker-assets.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function zipEntries(bytes){
  const entries=new Map();let offset=0;
  while(offset+4<=bytes.length&&bytes.readUInt32LE(offset)===0x04034b50){
    const method=bytes.readUInt16LE(offset+8),size=bytes.readUInt32LE(offset+18),nameSize=bytes.readUInt16LE(offset+26),extra=bytes.readUInt16LE(offset+28);
    const name=bytes.subarray(offset+30,offset+30+nameSize).toString('utf8'),start=offset+30+nameSize+extra;
    if(method!==8||entries.has(name)||name.includes('..')||name.includes('\\')||!name.startsWith('PBIS/'))throw new Error('Entrada ZIP no admitida.');
    entries.set(name,inflateRawSync(bytes.subarray(start,start+size)));offset=start+size;
  }
  return entries;
}
// Public landing only. Never ship GA in either viewer, local edition or worker.
// The offline cookie notice can still mention cookie names in plain text.
export function checkAnalyticsIsolation(name,bytes){
  const source=bytes.toString();
  if(/googletagmanager\.com|google-analytics\.com|analytics\.google\.com|\banalytics(?:-frame)?\.js\b|medicion\/index\.html|\bgtag\s*\(|\bdataLayer\b|pbis\.analytics\.choice|G-Q0CJPXP9XK/i.test(source))
    throw new Error('Google Analytics fuera de la portada: '+name);
  if(/\/(?:PBIS|DEMO)\.html$/.test(name)){
    const csp=source.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1];
    const directives=csp?.split(';').map(rule=>rule.trim())||[];
    const frames=directives.find(rule=>rule.startsWith('frame-src ')) ||
      directives.find(rule=>rule.startsWith('child-src ')) || directives.find(rule=>rule.startsWith('default-src '));
    if(!["frame-src 'none'","child-src blob:","default-src 'none'"].includes(frames))
      throw new Error('El visualizador debe bloquear marcos externos: '+name);
  }
}
export function verifyRelease(directory=root){
  const read=name=>fs.readFileSync(path.join(directory,name));
  for(const name of ['site/PBIS.html','site/DEMO.html','site/demo/index.html','site/acceso/index.html','release/PBIS.html','release/index.html','direccion-local/PBIS.html','direccion-local/index.html'])
    checkAnalyticsIsolation(name,read(name));
  const manifest=JSON.parse(read('site/downloads/manifest.json')),checks=read('site/downloads/SHA256SUMS.txt').toString();
  const names=['PBIS-Windows.zip','PBIS-macOS.zip','PBIS-Linux.zip','PBIS-Universal.zip'];
  if(JSON.stringify(manifest.files.map(file=>file.name).sort())!==JSON.stringify(names.sort()))throw new Error('Descargas no previstas.');
  if(checks!==manifest.files.map(file=>file.sha256+'  '+file.name).join('\n')+'\n')throw new Error('SHA256SUMS no coincide con el manifiesto.');
  const packageVersion=JSON.parse(read('package.json')).version;
  if(manifest.version!==packageVersion)throw new Error('Versión de descarga desactualizada.');
  const zipAllowed=['PBIS.html','index.html','condiciones.html','CONDICIONES_USO.md','EMPIEZA-AQUI.txt','GUIA.md','PROYECTOS_PROTEGIDOS.md','REGISTRO_ACCESOS.md','OPINIONES.md','PRIVACIDAD.md','METODOLOGIA.md','COMPONENTES.txt','LICENSE-SheetJS.txt','LICENSE-jsPDF.txt','LICENSE-qpdf.txt','EXPORTACION_PDF.md'].map(name=>'PBIS/'+name).sort();
  zipAllowed.push('PBIS/metodologia.html','PBIS/privacidad.html','PBIS/cookies.html','PBIS/guia.html','PBIS/LICENSE-d3.txt','PBIS/LICENSE-space-grotesk.txt');zipAllowed.sort();
  for(const file of manifest.files){
    const bytes=read('site/downloads/'+file.name);
    if(bytes.length!==file.size||sha(bytes)!==file.sha256)throw new Error('Descarga alterada: '+file.name);
    if(file.name.endsWith('.zip')){
      const entries=zipEntries(bytes);
      if(JSON.stringify([...entries.keys()].sort())!==JSON.stringify(zipAllowed))throw new Error('Contenido ZIP no previsto.');
      for(const entry of ['index.html','PBIS.html']){
        const html=entries.get('PBIS/'+entry);
        if(!html.equals(read('release/'+entry)))throw new Error('Descarga sin sincronizar: '+entry);
        if(!html.includes('pbis-updates')||!html.includes("const current='"+manifest.version+"'"))throw new Error('Comprobación de versión ausente o desactualizada: '+entry);
      }
    }
  }
  const allowed=new Set(['404.html','robots.txt','sitemap.xml','assets/pbis-social.png','demo/index.html','acceso/index.html','aislamiento-en-el-aula/index.html','como-leer-un-sociograma/index.html','_headers','.nojekyll','cookies.html','condiciones.html','index.html','PBIS.html','DEMO.html','demo-data.json','site.css','site.js','assets/ficha-grupo-ejemplo.png','guia.html','proyectos-protegidos.html','prompts-proyectos.html','privacidad.html','metodologia.html','opiniones.html','feedback-datos.html','auditoria.html','prompts.html','downloads/manifest.json','downloads/SHA256SUMS.txt',...names.map(name=>'downloads/'+name)]);
  const workers=JSON.parse(read('site/worker-assets.json'));
  if(JSON.stringify(Object.keys(workers).sort())!==JSON.stringify(['parser','pdf']))throw Error('Recursos de aplicación no previstos.');
  allowed.add('worker-assets.json');
  allowed.add('analytics.js');
  allowed.add('medicion/index.html');
  for(const [kind,entry] of Object.entries(workers)){
    if(!new RegExp('^assets/workers/'+kind+'\\.[a-f0-9]{12}\\.js$').test(entry.url))throw Error('Ruta de recurso no admitida.');
    const source=read('site/'+entry.url);
    checkAnalyticsIsolation(entry.url,source);
    verifyWorkerAsset(kind,entry,source);allowed.add(entry.url);
  }
  for(const name of ['PBIS.html','DEMO.html','demo/index.html','acceso/index.html']){
    if(!read('site/'+name).toString().includes('window.PBIS_WORKER_ASSETS='+JSON.stringify(workers)+';'))throw Error('Recursos sin sincronizar: '+name);
  }
  const teamAssets=JSON.parse(read('site-src/equipo-pbis/assets-manifest.json'));
  for(const asset of teamAssets){
    if(!/^assets\/[a-z0-9-]+\.(?:jpg|png)$/.test(asset.archivo))throw new Error('Ruta de equipo no admitida.');
    const name='assets/equipo-pbis/'+path.posix.basename(asset.archivo);
    allowed.add(name);
    if(sha(read('site/'+name))!==asset.sha256)throw new Error('Foto de equipo alterada: '+name);
  }
  function walk(relative=''){
    for(const entry of fs.readdirSync(path.join(directory,'site',relative),{withFileTypes:true})){
      const name=path.posix.join(relative,entry.name);
      if(entry.isSymbolicLink())throw new Error('Enlace simbólico en publicación.');
      if(entry.isDirectory())walk(name);
      else if(!allowed.has(name))throw new Error('Archivo público no previsto: '+name);
    }
  }
  walk();
  for(const name of allowed)if(!fs.existsSync(path.join(directory,'site',name)))throw Error('Falta el recurso '+name);
  const preview=read('site/assets/pbis-social.png');
  if(preview.readUInt32BE(0)!==0x89504e47||preview.readUInt32BE(16)!==1200||preview.readUInt32BE(20)!==630)throw Error('Revisa la tarjeta social.');
  for(const name of ['PBIS.html','acceso/index.html']){
    if(!read('site/'+name).includes('content="noindex, nofollow"'))throw Error('Falta noindex en el acceso.');
  }
  return {version:manifest.version,downloads:manifest.files.length,verified:true};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(verifyRelease()));
