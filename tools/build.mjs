import {origin as publicBase, legacy, canonical, noindex, homeOnline, faqMarkup, publishPages} from './public-pages.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { feedbackConfig, connectPolicy } from './feedback-config.mjs';
import { completeDemo } from './demo-fixture.mjs';
import {workerAsset} from './worker-assets.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
// HTML normalizes CRLF before CSP hashing; hash and embed the same LF bytes.
const read=async p=>(await fs.readFile(path.join(root,p),'utf8')).replace(/\r\n?/g,'\n');
const put=async(p,data)=>{
 const file=path.join(root,p);
 await fs.mkdir(path.dirname(file),{recursive:true});
 await fs.writeFile(file,data);
};
await fs.mkdir(path.join(root,'site/downloads'),{recursive:true});
await fs.mkdir(path.join(root,'release'),{recursive:true});
const hash=s=>createHash('sha256').update(s).digest('base64');
const safeScript=s=>s.replace(/<\/script/gi,'<\\/script');
const parser=(await read('vendor/xlsx.full.min.js'))+'\n'+await read('src/parser-worker.js');
const feedback={...feedbackConfig(''),batchOnClose:true};
const batch=feedbackConfig(process.env.PBIS_BATCH_ENDPOINT||'https://formspree.io/f/mvkgydrn');
// Batch mode keeps a structured JSON fallback; the separate opinion Excel worker is unused.
const feedbackWorker=feedback.batchOnClose?'':(await read('vendor/xlsx.full.min.js'))+'\n'+await read('src/feedback-model.js')+'\n'+await read('src/feedback-worker.js');
const demo=completeDemo(root);
const config="window.PBIS_HOME='index.html';\nwindow.PBIS_DEMO_ACCOUNT="+await read('data/demo-account.json')+';\nwindow.PBIS_PARSER='+JSON.stringify(parser)+';\nwindow.PBIS_FEEDBACK='+JSON.stringify(feedback)+';\nwindow.PBIS_BATCH='+JSON.stringify(batch)+';\nwindow.PBIS_FEEDBACK_WORKER='+JSON.stringify(feedbackWorker)+';';
const qpdfMeta=JSON.parse(await read('vendor/qpdf-provenance.json'));
for(const file of ['qpdf.js','qpdf.wasm']){
 const buf=await fs.readFile(path.join(root,'vendor',file));
 if(createHash('sha256').update(buf).digest('hex')!==qpdfMeta.files[file])throw Error('Revisa la integridad del componente PDF.');
}
const pdfCryptoWorker=await read('vendor/qpdf.js')+'\nconst PBIS_QPDF_WASM='+JSON.stringify((await fs.readFile(path.join(root,'vendor/qpdf.wasm'))).toString('base64'))+';\n'+await read('src/pdf-crypto-worker.js');
const termsScript='window.PBIS_TERMS_TEXT='+JSON.stringify(await read('docs/CONDICIONES_USO.md'))+';\n'+await read('src/usage-terms.js');
const scripts=[config+'\nwindow.PBIS_PDF_CRYPTO_WORKER='+JSON.stringify(pdfCryptoWorker)+';',termsScript,await read('src/lazy-resources.js'),await read('src/brand.js'),await read('src/consultation-ui.js'),await read('src/global-reference.js'),await read('src/core.js'),await read('src/raw-wave1.js'),await read('src/protected-project.js'),await read('src/access-audit.js'),await read('src/audit-connection.js'),await read('src/project-accounts.js'),await read('src/project-admin.js'),await read('src/student-network.js'),await read('src/class-network.js'),await read('src/roster-review.js'),await read('src/review-batch.js'),await read('src/linked-feedback.js'),await read('src/feedback-model.js'),await read('src/feedback.js'),await read('vendor/jspdf.umd.min.js'),await read('src/pdf-crypto.js'),await read('src/pdf-export.js'),await read('src/comparison.js'),await read('src/integration.js'),await read('src/private-charts.js'),await read('src/private-home.js'),await read('src/app.js')].map(safeScript);
scripts.splice(scripts.length-1,0,safeScript(await read('src/class-network-layout.js')),safeScript(await read('src/class-network-arco.js')));
const fontStyles=(await Promise.all([400,500,600,700].map(async weight=>`@font-face{font-family:'Space Grotesk';font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/ttf;base64,${(await fs.readFile(path.join(root,'vendor/space-grotesk-'+weight+'.ttf'))).toString('base64')}) format('truetype')}`))).join('\n');
const policy="default-src 'none'; script-src 'wasm-unsafe-eval' "+scripts.map(s=>"'sha256-"+hash(s)+"'").join(' ')+"; style-src 'unsafe-inline'; img-src data:; worker-src blob:; child-src blob:; connect-src "+connectPolicy(batch)+" https://script.google.com https://script.googleusercontent.com https://report.pbis.es/global-reference.json; font-src data:; object-src 'none'; base-uri 'none'; form-action 'none'";
const css=fontStyles+'\n'+await read('src/app.css')+'\n'+await read('src/feedback.css')+'\n'+await read('src/protected-project.css')+'\n'+await read('src/relaunch.css')+'\n'+await read('src/class-network-arco.css');
const offlineDemoConfig=safeScript('window.PBIS_DEMO_DATA='+JSON.stringify(demo)+';');
const localVersion=JSON.parse(await read('package.json')).version;
const updateSource=safeScript((await read('src/offline-update.js')).replace('__PBIS_VERSION__',localVersion));
const updateURL=[publicBase,legacy].map(base=>base+'downloads/manifest.json').join(' ');
const offlineScripts=[scripts[0],offlineDemoConfig,...scripts.slice(1),updateSource];
const offlinePolicy=policy.replace('connect-src ','connect-src '+updateURL+' ').replace(/script-src [^;]+/,"script-src 'wasm-unsafe-eval' "+offlineScripts.map(s=>"'sha256-"+hash(s)+"'").join(' '));
const html=(await read('src/app.html')).replace('<!--CSP-->',()=>`<meta http-equiv="Content-Security-Policy" content="${offlinePolicy}">`).replace('<!--STYLE-->',()=>`<style>${css}</style>`).replace('<!--SCRIPTS-->',()=>offlineScripts.map(s=>`<script>${s}</script>`).join('\n'));
await put('release/PBIS.html',html);
const legalDocs=[['avisoLegal','Aviso legal y condiciones','CONDICIONES_USO.md'],['privacidad','Privacidad','PRIVACIDAD.md'],['cookies','Cookies y almacenamiento','COOKIES.md']];
const legalDialogs=(await Promise.all(legalDocs.map(async([id,title,file])=>`<dialog class="legal-dialog" id="${id}" aria-labelledby="${id}-title"><div class="legal-top"><h2 id="${id}-title">${title}</h2><button type="button" data-close aria-label="Cerrar ${title.toLowerCase()}">Cerrar ×</button></div><div class="legal-body">${markdown(await read('docs/'+file))}</div></dialog>`))).join('\n');
// Team is public editorial content, kept separate from school data and calculations.
const teamSection=await read('site-src/equipo-pbis/equipo-pbis.html');
const teamManifest=JSON.parse(await read('site-src/equipo-pbis/assets-manifest.json'));
const teamAssets=await Promise.all(teamManifest.map(async entry=>{
 if(!/^assets\/[a-z0-9-]+\.(?:jpg|png)$/.test(entry.archivo))throw Error('Ruta de foto de equipo no admitida.');
 const data=await fs.readFile(path.join(root,'site-src/equipo-pbis',entry.archivo));
 if(createHash('sha256').update(data).digest('hex')!==entry.sha256)throw Error('Foto de equipo alterada: '+entry.archivo);
 return {url:'assets/equipo-pbis/'+path.posix.basename(entry.archivo),data,mime:entry.archivo.endsWith('.png')?'image/png':'image/jpeg'};
}));
const awaitableFavicon=await read('site-src/assets/pbis-favicon.svg');
const questions=JSON.parse(await read('site-src/faqs.json'));
const homeTemplate=(await read('site-src/index.html')).replace('id="faqCol"></div>',()=>`id="faqCol">${faqMarkup(questions)}</div>`).replace('<!--PBIS_TEAM_SECTION-->',()=>teamSection).replace('<!--PBIS_LEGAL_DIALOGS-->',()=>legalDialogs).replace('<!--PBIS_FAVICON-->',()=>`<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(awaitableFavicon).toString('base64')}">`);
const cssFile=fontStyles+'\n'+await read('site-src/site.css')+'\n'+await read('site-src/equipo-pbis/equipo-pbis.css'),jsFile=await read('vendor/d3.v7.8.5.min.js')+'\n'+await read('site-src/site.js')+'\n'+await read('site-src/contact.js');
const imageBytes=await fs.readFile(path.join(root,'site-src/assets/ficha-grupo-ejemplo.png'));
// One presentation for web and local use. Embed resources so the downloaded
// home does not need a server or Internet; only optional web links go online.

const homePolicy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src https://formspree.io/f/mqpqrynj; form-action https://formspree.io/f/mqpqrynj; base-uri 'none'; object-src 'none'";
const localScript=safeScript(jsFile)+'\n;'+updateSource;
let localHome=(await read('site-src/local-home.html'))
 .replace('<!--PBIS_SHARED_HOME-->',()=>homeTemplate)
 .replace('<!--PBIS_MEASUREMENT_SETTINGS-->','').replace('<!--PBIS_MEASUREMENT-->','')
 .replace('<!--PBIS_HOME_CSP-->',()=>`<meta http-equiv="Content-Security-Policy" content="${homePolicy.replace('connect-src ','connect-src '+updateURL+' ').replace("script-src 'self'","script-src 'sha256-"+hash(localScript)+"'")}">`)
 .replace('<link rel="stylesheet" href="site.css">',()=>`<style>${cssFile}</style>`)
 .replace('<script src="site.js" defer></script>','')
 .replace('</body>',()=>`<script>${localScript}</script></body>`)
 .replace('src="assets/ficha-grupo-ejemplo.png"',()=>`src="data:image/png;base64,${imageBytes.toString('base64')}"`)
 .replaceAll('href="DEMO.html#guia"','href="PBIS.html#demo"').replaceAll('href="DEMO.html#demo"','href="PBIS.html#demo"')
 .replace(/href="((?:downloads\/|assets\/)[^"]+|opiniones\.html)"/g,(_,url)=>`href="${publicBase}${url}"`)
 .replace('</div>\n    </section>\n    <section id="ayuda"','</div>\n      <p class="download-connection-note">Esta copia ya funciona en tu equipo. Las nuevas descargas y la documentación web requieren conexión.</p>\n    </section>\n    <section id="ayuda"');
for(const asset of teamAssets)localHome=localHome.replaceAll('src="'+asset.url+'"','src="data:'+asset.mime+';base64,'+asset.data.toString('base64')+'"');
await put('release/index.html',localHome);
// Local operator tools: never part of site/ or the four centre downloads.
// This separates UI only; Google still controls access to the private registry.
await fs.mkdir(path.join(root,'direccion-local'),{recursive:true});
const directorScripts=[safeScript('window.PBIS_DIRECTOR_TOOLS=true;'),...offlineScripts];
const directorPolicy=offlinePolicy.replace(/script-src [^;]+/,"script-src 'wasm-unsafe-eval' "+directorScripts.map(s=>"'sha256-"+hash(s)+"'").join(' '));
const directorHtml=(await read('src/app.html')).replace('<!--CSP-->',()=>`<meta http-equiv="Content-Security-Policy" content="${directorPolicy}">`).replace('<!--STYLE-->',()=>`<style>${css}</style>`).replace('<!--SCRIPTS-->',()=>directorScripts.map(s=>`<script>${s}</script>`).join('\n')).replace('<title>PBIS · Consulta local</title>','<title>PBIS · Dirección general local</title>');
await put('direccion-local/PBIS.html',directorHtml);
await put('direccion-local/index.html',localHome);
// Both editions offer the same synthetic demo; imported files never enter the build.
await put('site/demo-data.json',JSON.stringify(demo));
const fingerprint=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,12);
const demoConfig=safeScript("window.PBIS_DEMO_URL='demo-data.json?v="+fingerprint(JSON.stringify(demo))+"';");
// Online visits load static worker code only when Excel or encrypted PDF is used.
// The downloaded application above still embeds both workers for file:// use.
const workerAssets={};
await fs.mkdir(path.join(root,'site/assets/workers'),{recursive:true});
let previousWorkers={};
try{previousWorkers=JSON.parse(await read('site/worker-assets.json'));}catch(error){if(error.code!=='ENOENT')throw error;}
for(const [kind,source] of Object.entries({parser,pdf:pdfCryptoWorker})){
 const entry=workerAsset(kind,source);workerAssets[kind]=entry;
 await put('site/'+entry.url,source);
}
// Remove only obsolete, previously generated worker files within this fixed directory.
for(const [kind,entry] of Object.entries(previousWorkers)){
 if(!['parser','pdf'].includes(kind)||!new RegExp('^assets/workers/'+kind+'\\.[a-f0-9]{12}\\.js$').test(entry.url))throw Error('Ruta de recurso no admitida.');
 if(entry.url!==workerAssets[kind].url)await fs.rm(path.join(root,'site',entry.url),{force:true});
}
await put('site/worker-assets.json',JSON.stringify(workerAssets,null,2)+'\n');
const onlineConfig=config.replace('window.PBIS_PARSER='+JSON.stringify(parser)+';',()=> 'window.PBIS_WORKER_ASSETS='+JSON.stringify(workerAssets)+';');
async function viewerPage(nested,isDemo){
 const extra=nested?"window.PBIS_WEB_ROOT='../';window.PBIS_HOME='../';"+(isDemo?"window.PBIS_OPEN_DEMO=true;":""):"";
 const demoScripts=[safeScript(onlineConfig+extra),nested?demoConfig.replace("'demo-data.json","'../demo-data.json"):demoConfig,...scripts.slice(1)];
const demoPolicy=policy.replace(/script-src [^;]+/, "script-src 'wasm-unsafe-eval' "+demoScripts.map(s=>"'sha256-"+hash(s)+"'").join(' ')).replace(/connect-src ([^;]+)/,(_,destinations)=>`connect-src 'self' ${destinations==='\'none\''?'':destinations}`.trim());
const demoHtml=(await read('src/app.html')).replace('<!--CSP-->',()=>`<meta http-equiv="Content-Security-Policy" content="${demoPolicy}">`).replace('<!--STYLE-->',()=>`<style>${css}</style>`).replace('<!--SCRIPTS-->',()=>demoScripts.map(s=>`<script>${s}</script>`).join('\n')).replace('<title>PBIS · Consulta local</title>','<title>PBiS · Consulta de fichas</title>');
 const label=isDemo?'Demo de convivencia escolar con datos simulados':'Acceso al área privada';
 return demoHtml.replace('<title>PBiS · Consulta de fichas</title>',()=>'<title>PBiS · '+label+'</title>'+canonical(isDemo?'demo/':'acceso/')+(isDemo?'':noindex))
   .replace('Consulta local de relaciones y convivencia escolar.',isDemo?'Explora las relaciones del aula con los datos simulados de PBiS.':'Acceso de tutoría y coordinación a las fichas del centro.');
}
for(const [route,nested,isDemo] of [['DEMO.html',false,true],['PBIS.html',false,false],['demo/index.html',true,true],['acceso/index.html',true,false]]){
 await put('site/'+route,await viewerPage(nested,isDemo));
}
await put('site/.nojekyll','');
await put('site/_headers',await read('site-src/_headers'));
const cssUrl='site.css?v='+fingerprint(cssFile),jsUrl='site.js?v='+fingerprint(jsFile);
const socialImage=await fs.readFile(path.join(root,'site-src/assets/pbis-social.png'));
const imageUrl='assets/pbis-social.png?v='+fingerprint(socialImage);
// The public homepage may embed only its measurement page. No Google script
// permissions on the homepage, in the private viewer or in offline downloads.
const onlinePolicy=homePolicy+"; frame-src 'self'";
const consentScript=await read('site-src/analytics.js');
const consentUI=(await read('site-src/analytics.html')).replace('analytics.js','analytics.js?v='+fingerprint(consentScript));
// The portable distribution removes the two online-only consent blocks.
const onlineOnly=html=>'<!--PBIS_ANALYTICS_START-->'+html+'<!--PBIS_ANALYTICS_END-->';
const home=homeOnline(homeTemplate,questions).replace('<!--PBIS_HOME_CSP-->',()=>`<meta http-equiv="Content-Security-Policy" content="${onlinePolicy}">`)
 .replace('<!--PBIS_MEASUREMENT_SETTINGS-->',onlineOnly('<button type="button" id="analytics-settings" hidden>Configurar cookies</button>'))
 .replace('<!--PBIS_MEASUREMENT-->',()=>onlineOnly(consentUI))
 .replaceAll('site.css',cssUrl).replaceAll('site.js',jsUrl).replaceAll('assets/pbis-social.png',imageUrl);
await put('site/analytics.js',consentScript);
const measureScript=await read('site-src/analytics-frame.js');
const gaDestinations='https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com';
const measurePolicy=`default-src 'none'; script-src 'sha256-${hash(measureScript)}' https://www.googletagmanager.com/gtag/js; connect-src ${gaDestinations}; img-src ${gaDestinations}; base-uri 'none'; form-action 'none'`;
await fs.mkdir(path.join(root,'site/medicion'),{recursive:true});
await put('site/medicion/index.html',`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${measurePolicy}"><title>PBiS</title>${noindex}<script>${measureScript}</script></html>`);
await put('site/index.html',home);await put('site/site.css',cssFile);await put('site/site.js',jsFile);
// Preserve the captured report as a binary asset; text normalization would corrupt it.
await fs.mkdir(path.join(root,'site/assets'),{recursive:true});
await fs.copyFile(path.join(root,'site-src/assets/ficha-grupo-ejemplo.png'),path.join(root,'site/assets/ficha-grupo-ejemplo.png'));
await fs.mkdir(path.join(root,'site/assets/equipo-pbis'),{recursive:true});
for(const asset of teamAssets)await put('site/'+asset.url,asset.data);
function escape(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function markdown(text){
 const inline=s=>escape(s).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,'<a href="$2" rel="noreferrer">$1</a>').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');
 const lines=text.split(/\r?\n/),out=[];let list=null;
 const endList=()=>{if(list){out.push(`</${list}>`);list=null;}};
 for(let i=0;i<lines.length;i++){const line=lines[i];if(!line.trim()){endList();continue;}
  if(line.startsWith('```')){endList();const code=[];while(++i<lines.length&&!lines[i].startsWith('```'))code.push(lines[i]);out.push('<pre><code>'+escape(code.join('\n'))+'</code></pre>');continue;}
  if(line.startsWith('|')&&/^\|[\s:|-]+\|\s*$/.test(lines[i+1]||'')){endList();const cells=s=>s.trim().slice(1,-1).split('|').map(x=>x.trim());out.push('<div class="table-scroll"><table><thead><tr>'+cells(line).map(x=>`<th>${inline(x)}</th>`).join('')+'</tr></thead><tbody>');i++;while(lines[i+1]?.startsWith('|')){i++;out.push('<tr>'+cells(lines[i]).map(x=>`<td>${inline(x)}</td>`).join('')+'</tr>');}out.push('</tbody></table></div>');continue;}
  const item=line.match(/^(?:([-*]) |(\d+)\. )(.*)/);if(item){const kind=item[1]?'ul':'ol';if(list!==kind){endList();out.push(`<${kind}>`);list=kind;}out.push(`<li>${inline(item[3])}</li>`);continue;}
  endList();const heading=line.match(/^(#{1,3}) (.*)/);out.push(heading?`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`:`<p>${inline(line)}</p>`);
 }endList();return out.join('\n');
}
const methodology=await read('docs/METODOLOGIA.md');
// The local conditions page is also available offline beside the application.
const termsPage=`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Condiciones de uso · PBIS</title><style>body{font:17px system-ui;line-height:1.65;color:#2b211d;background:#f7f2ec;max-width:800px;margin:auto;padding:24px}h1{line-height:1.2}h2{font-size:1.3em;margin-top:28px}a{color:#a9442a}:focus-visible{outline:3px solid #a9442a}</style><main><a href="index.html">← Volver a PBIS</a>${markdown(await read('docs/CONDICIONES_USO.md'))}</main></html>`;
await put('release/condiciones.html',termsPage);await put('site/condiciones.html',termsPage);await put('direccion-local/condiciones.html',termsPage);
const offlineDocuments=[];
for(const [file,target,title]of [['PRIVACIDAD.md','privacidad.html','Privacidad'],['COOKIES.md','cookies.html','Cookies y almacenamiento'],['GUIA.md','guia.html','Guía de uso'],['METODOLOGIA.md','metodologia.html','Metodología']]){
 const page=termsPage.replace('<title>Condiciones de uso · PBIS</title>',`<title>${title} · PBIS</title>`).replace(markdown(await read('docs/CONDICIONES_USO.md')),markdown(await read('docs/'+file)));
 await put('release/'+target,page);await put('direccion-local/'+target,page);if(target==='cookies.html')await put('site/'+target,page);offlineDocuments.push(['PBIS/'+target,page]);
}

const docs=["condiciones.html","cookies.html"];
for(const [source,target,sourceTitle]of[['PROYECTOS_PROTEGIDOS.md','proyectos-protegidos.html','Proyectos protegidos'],['PROMPTS_ADMINISTRACION_PROYECTOS.md','prompts-proyectos.html','Prompts de proyectos'],['GUIA.md','guia.html','Guía de uso'],['PRIVACIDAD.md','privacidad.html','Privacidad y alcance'],['METODOLOGIA.md','metodologia.html','Metodología'],['OPINIONES.md','opiniones.html','Opiniones'],['FEEDBACK_DATOS.md','feedback-datos.html','Datos de las valoraciones'],['AUDITORIA_PBIS_RADARS_20261016.md','auditoria.html','Auditoría funcional'],['PROMPTS_MEJORA_PILOTO.md','prompts.html','Prompts de mejora y validación']]){
const historical=/^(PROMPTS_|FEEDBACK_DATOS|AUDITORIA_)/.test(source),title=historical?'Guía de uso':sourceTitle;
const text=await read('docs/'+(historical?'GUIA.md':source));
docs.push(target);
 await put('site/'+target,`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · PBIS</title><link rel="stylesheet" href="${cssUrl}"><style>.document{max-width:850px;margin:40px auto;padding:20px 28px 80px}.document h1{font:650 42px system-ui;line-height:1.05;margin:40px 0}.document h2{font:650 28px system-ui;margin:35px 0 15px}.document h3{margin:25px 0 10px}.document p{line-height:1.75;margin:12px 0;color:var(--muted)}.document pre{overflow:auto;padding:14px;background:var(--lilac);border-radius:8px;font-size:12px;line-height:1.7}.document pre code{padding:0}.document code{background:var(--lilac);padding:2px 5px;border-radius:4px;overflow-wrap:anywhere}.back{font-size:13px;font-weight:bold}</style><main class="document"><a class="back" href="index.html">← PBIS · Volver a la web</a>${markdown(text)}</main></html>`);
}
const provenance=`Portada: D3 7.8.5 (ISC) y tipografía Space Grotesk (SIL OFL), distribuidos localmente con sus licencias.\n\nCifrado PDF: qpdf 12.4.2 vía @soulehshaikh99/qpdf-wasm 0.4.1.\nOrigen: https://github.com/soulehshaikh99/qpdf-wasm\nLicencias y avisos en LICENSE-qpdf.txt. AES-256, PDF Standard Security Handler R6.\n\nPDF local: jsPDF 4.2.1, licencia MIT adjunta.\nOrigen: https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js\nSHA-256: e6551fcdc32f09d6853b2c5126d18d01d9447e0da618a41a11ebeee0f6c20d54\n\nPBIS LOCAL 0.14.2 — COMPONENTES\n\nCódigo de la aplicación: fuentes en src y tools del proyecto PBIS.\nLector Excel: SheetJS Community Edition 0.20.3.\nOrigen: https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js\nDocumentación: https://docs.sheetjs.com/docs/getting-started/installation/standalone/\nLicencia Apache 2.0 adjunta.\nSHA-256 del lector: ${createHash('sha256').update(await read('vendor/xlsx.full.min.js')).digest('hex')}\n\nLa distribución incluye solo el ejemplo sintético incorporado, nunca archivos cargados por usuarios.\nLas cuentas de evaluación se incluyen en el programa. No usarlas como control de seguridad para datos reales.\nEl titular del producto debe determinar la licencia comercial, titularidad y condiciones antes de comercializar.\n`;
await put('release/COMPONENTES.txt',provenance);
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(buffer){let crc=0xffffffff;for(const b of buffer)crc=crcTable[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function zip(files){const parts=[],central=[];let offset=0;for(const [filename,body]of files){const name=Buffer.from(filename),data=Buffer.from(body),packed=deflateRawSync(data),crc=crc32(data),head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt16LE(0x800,6);head.writeUInt16LE(8,8);head.writeUInt16LE(23869,12);head.writeUInt32LE(crc,14);head.writeUInt32LE(packed.length,18);head.writeUInt32LE(data.length,22);head.writeUInt16LE(name.length,26);parts.push(head,name,packed);const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(8,10);c.writeUInt16LE(23869,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);central.push(c,name);offset+=head.length+name.length+packed.length;}const dir=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...parts,dir,end]);}
const manifest={version:localVersion,edition:'evaluacion',feedbackEnabled:!!batch.endpoint,demoIncluded:true,demoFeedback:false,built:new Date().toISOString().slice(0,10),files:[]};
for(const platform of ['Windows','macOS','Linux','Universal']){
const intro=`PBiS · ${platform} · ${localVersion}
Extrae todo el ZIP y abre index.html o PBIS.html en tu navegador.
Puedes seguir sin conexión. Si eliges buscar actualizaciones, se consultará la versión en GitHub Pages.
Los archivos de versiones anteriores se abren con las claves entregadas para esas copias.
Guarda las claves por separado. Consulta GUIA.md y PROYECTOS_PROTEGIDOS.md.
`;
const files=[['PBIS/PBIS.html',html],['PBIS/index.html',localHome],['PBIS/EMPIEZA-AQUI.txt',intro],['PBIS/condiciones.html',termsPage],['PBIS/CONDICIONES_USO.md',await read('docs/CONDICIONES_USO.md')],['PBIS/GUIA.md',await read('docs/GUIA.md')],['PBIS/PROYECTOS_PROTEGIDOS.md',await read('docs/PROYECTOS_PROTEGIDOS.md')],['PBIS/REGISTRO_ACCESOS.md',await read('audit-service/README.md')],['PBIS/OPINIONES.md',await read('docs/OPINIONES.md')],['PBIS/PRIVACIDAD.md',await read('docs/PRIVACIDAD.md')],['PBIS/METODOLOGIA.md',methodology],['PBIS/COMPONENTES.txt',provenance],['PBIS/EXPORTACION_PDF.md',await read('docs/EXPORTACION_PDF.md')],['PBIS/LICENSE-jsPDF.txt',await read('vendor/LICENSE-jsPDF.txt')],['PBIS/LICENSE-qpdf.txt',await read('vendor/LICENSE-qpdf.txt')],['PBIS/LICENSE-SheetJS.txt',await read('vendor/LICENSE-SheetJS.txt')]];
files.push(...offlineDocuments,['PBIS/LICENSE-d3.txt',await read('vendor/LICENSE-d3.txt')],['PBIS/LICENSE-space-grotesk.txt',await read('vendor/LICENSE-space-grotesk.txt')]);

const bytes=zip(files),name=`PBIS-${platform}.zip`;await put('site/downloads/'+name,bytes);manifest.files.push({name,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
// The embedded synthetic demo is sufficient for public use. Remove only known
// generated downloads, including leftovers from an earlier build; keep sources.
for(const name of ['perfiles_evaluacion.xlsx','datos_evaluacion.pbis','datos_evaluacion.xlsx','llave_evaluacion.xlsx']){
  await fs.rm(path.join(root,'site/downloads',name),{force:true});
}
await put('site/downloads/manifest.json',JSON.stringify(manifest,null,2));
await put('site/downloads/SHA256SUMS.txt',manifest.files.map(f=>`${f.sha256}  ${f.name}`).join('\n')+'\n');
await put('release/manifest.json',JSON.stringify(manifest,null,2));
console.log(JSON.stringify({appBytes:Buffer.byteLength(html),downloads:manifest.files.map(f=>({name:f.name,bytes:f.size}))},null,2));



await put('site/assets/pbis-social.png',socialImage);
await publishPages({read,put,css:cssUrl,docs});
