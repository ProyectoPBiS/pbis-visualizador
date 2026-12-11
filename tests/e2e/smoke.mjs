// Regression journey for the local 0.13 redesign. Uses only synthetic files and intercepted mail.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),C=require('../../src/core.js'),X=require('../../vendor/xlsx.full.min.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const site=process.env.PBIS_TEST_SITE?path.resolve(process.env.PBIS_TEST_SITE):path.join(root,'site');
const server=http.createServer((req,res)=>{
 const file=path.resolve(site,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(site+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.json')?'application/json':'text/html; charset=utf-8');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
const page=await browser.newPage({viewport:{width:1360,height:1000}});
page.setDefaultTimeout(15000);
const errors=[],external=[],sent=[];
const demoData=JSON.parse(fs.readFileSync(path.join(site,'demo-data.json'),'utf8'));
const workbook=X.read(fs.readFileSync(path.join(root,'data/examples/datos_evaluacion.xlsx')),{type:'buffer'});
const sourceStudents=C.validateAndJoin(X.utils.sheet_to_json(workbook.Sheets.Datos),null,X.utils.sheet_to_json(workbook.Sheets.Grupos)).students;
const classRows=demoData.students.filter(s=>s.Centro==='Centro 3705'&&s.Curso==='1.º ESO'&&s.Grupo==='A');
const classIds=new Set(classRows.map(s=>s.ID));
const expectedMentionIds=classRows.filter(s=>(s.bullying_companeros_n||0)+(s.bullying_autorreporte==='Sí'?1:0)>=2).map(s=>s.ID).sort();
// Independent expectation: one directed observed nomination per source/target.
const expectedEdges=[];
for(const a of classRows)for(const edge of a.respondio==='No'?[]:a.relaciones_red||[])
 if(classIds.has(edge.id)&&edge.id!==a.ID&&['amistad','rechazo'].includes(edge.tipo))expectedEdges.push(['s:'+a.ID,'s:'+edge.id,edge.tipo==='amistad'?'pos':'neg',edge.intensidad===2?'3.5':'1.6']);
page.on('pageerror',error=>errors.push(error.message));
await page.addInitScript(()=>{for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,name,{get(){throw Error('Persistent storage forbidden');}});});
await page.route('**/*',async route=>{
 const request=route.request(),url=request.url();
 if(url.startsWith(origin+'/')||url.startsWith('file:'))return route.continue();
 if(url==='https://formspree.io/f/mvkgydrn'){sent.push(request.postDataJSON());return route.fulfill({status:sent.length===1?503:200,contentType:'application/json',body:JSON.stringify({ok:sent.length!==1})});}
 external.push(url);return route.abort();
});
async function demo(url){await page.goto(url);if(await page.locator('#entry-demo').isVisible())await page.locator('#entry-demo').click();await page.locator('#tab-group:enabled').waitFor();assert.equal(await page.locator('#tour-panel').count(),0);assert.equal(await page.locator('#course').inputValue(),'1.º ESO');assert.equal(await page.locator('#group').inputValue(),'A');}
async function login(account){await page.locator('#choose-coordinator').click();await page.locator('#username').fill(account.username);await page.locator('#password').fill(account.password);await page.locator('#login-terms').check();await page.locator('#login-form button[type=submit]').click();await page.locator('#coordinator-results').click();}
async function upload(){await page.locator('#file-data').setInputFiles(path.join(root,'data/examples/datos_evaluacion.xlsx'));await page.locator('#sheet-data').selectOption('Datos');await page.locator('#show-reports').click();}
try{
 await demo(origin+'/PBIS.html');
 for(const width of [1360,390,320]){
  await page.setViewportSize({width,height:1000});await page.locator('#tab-group').click();
  await page.locator('[data-result="bullying_two_total"]').click();
  assert.equal(await page.locator('.roster-table tbody tr').count(),expectedMentionIds.length);
  assert.deepEqual((await page.locator('.roster-table tbody tr[data-student-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.studentId))).sort(),expectedMentionIds);
  if(width<=720)await page.locator('#roster-sort-select').selectOption('bullying_peers');
  else await page.locator('[data-roster-sort="bullying_peers"]').click();
  assert.ok(await page.locator('.roster-table tbody tr').count()>0);
  assert.equal(await page.locator('#tab-review').count(),0);
  await page.locator('#tab-network').click();
  const panel=page.locator('.arco-network');
  assert.equal(await panel.locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),width===1360?'true':'false');
  if(width!==1360){
   for(const kind of ['pos','neg'])assert.equal(await panel.locator('[data-arco-layer="'+kind+'"]').getAttribute('aria-pressed'),'true','Returning to the same class preserves exploration');
   await panel.locator('[data-arco-layer="flag"]').click();
  }
  await panel.locator('[data-arco-layer="pos"]').click();await panel.locator('[data-arco-layer="neg"]').click();
  assert.equal(await panel.locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'false');
  assert.equal(await panel.locator('[data-arco-ring="flag"],[data-arco-kind="flag"]').count(),0);
  const signature=()=>panel.locator('[data-arco-from^="s:"]').evaluateAll(edges=>edges.map(e=>[e.dataset.arcoFrom,e.dataset.arcoTo,e.dataset.arcoKind,e.getAttribute('stroke-width')]));
  const positions=()=>panel.locator('.arco-student').evaluateAll(nodes=>nodes.map(n=>[n.dataset.arcoToken,n.getAttribute('transform')]));
  const before=await signature();assert.deepEqual([...before].sort(),[...expectedEdges].sort());
  const initial=await positions();await panel.locator('[data-arco-mutual]').check();assert.deepEqual(await positions(),initial);await panel.locator('[data-arco-mutual]').uncheck();assert.deepEqual(await signature(),before);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await panel.locator('[data-arco-token="s:00253"]').click();assert.equal(await panel.locator('[data-arco-picker]').inputValue(),'s:00253');
  assert.equal(await panel.locator('[data-arco-token="s:00253"].is-selected').count(),1);
  await panel.locator('[data-arco-token="s:00253"]').click();assert.equal(await panel.locator('[data-arco-picker]').inputValue(),'');assert.equal(await page.locator('#tab-network').getAttribute('aria-selected'),'true');

 }
 await page.locator('#logout').click();assert.equal(sent.length,0);
 const profiles=JSON.parse(fs.readFileSync(path.join(root,'data/profiles.json'),'utf8'));
 for(const account of profiles){
  await page.goto(origin+'/PBIS.html');
  if(account.role==='tutor'){
   // Legacy static accounts must no longer grant Excel access. Protected scopes are checked in protected.mjs.
   await page.locator('#choose-tutor').click();await page.locator('#username').fill(account.username);await page.locator('#password').fill(account.password);await page.locator('#login-terms').check();
   await page.locator('#tutor-project').setInputFiles(path.join(root,'data/examples/datos_evaluacion.xlsx'));await page.locator('#login-form button[type=submit]').click();
   await page.locator('#login-error').filter({hasText:'Excel no sirve'}).waitFor();assert.equal(await page.locator('#report-content').count(),0);continue;
  }
  await login(account);assert.equal(await page.locator('#tab-center').count(),1);await upload();await page.locator('#report-content .report').waitFor();await page.locator('#logout').click();
 }
 // Restored non-participation report: real UI, entirely synthetic Excel and intercepted mail.
 const absent=classRows.find(r=>r.respondio==='No'),sampleBook=X.utils.book_new();
 const excelRows=rows=>rows.map(r=>Object.fromEntries(Object.entries(r).filter(([,v])=>v===null||typeof v!=='object')));
 X.utils.book_append_sheet(sampleBook,X.utils.json_to_sheet(excelRows(demoData.students.filter(r=>r.Centro===absent.Centro))),'Datos');
 X.utils.book_append_sheet(sampleBook,X.utils.json_to_sheet(excelRows(demoData.groups.filter(r=>r.Centro===absent.Centro))),'Grupos');
 fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
 const samplePath=path.join(root,'test-results/participacion-simulada.xlsx');fs.writeFileSync(samplePath,X.write(sampleBook,{type:'buffer',bookType:'xlsx'}));
 await page.goto(origin+'/PBIS.html');await login(profiles.find(p=>p.role==='orientador'));
 await page.locator('#file-data').setInputFiles(samplePath);await page.locator('#sheet-data').selectOption('Datos');await page.locator('#show-reports').click();
 await page.locator('#tab-roster:enabled').waitFor();await page.locator('#tab-roster').click();
 if(await page.locator('#center').count())await page.locator('#center').selectOption(absent.Centro);await page.locator('#course').selectOption(absent.Curso);await page.locator('#group').selectOption(absent.Grupo);
 assert.equal(await page.locator('[data-roster-reason], [data-roster-reason-detail], .non-participation-report').count(),0);
 assert.match(await page.locator(`tr[data-student-id="${absent.ID}"]`).innerText(),/NO HA REALIZADO EL TEST/);
 for(const width of [390,320]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await page.locator('[data-app-feedback=roster]').click();await page.locator('#feedback-comment').fill('La lista se entiende bien.');await page.locator('#feedback-send').click();await page.locator('#feedback-close').click();
 await page.locator('#logout').click();await page.locator('#review-send-dialog').waitFor();assert.doesNotMatch(await page.locator('#review-preview-content').innerText(),/Ausencia|Código de estudiante/);assert.match(await page.locator('#review-preview-content').innerText(),/La lista se entiende bien/);assert.equal(sent.length,0);
 await page.locator('#review-preview-send').click();await page.locator('#close-status').filter({hasText:'No se ha podido confirmar'}).waitFor();assert.equal(sent.length,1);assert.equal(await page.locator('#tab-roster').count(),1);
 await page.locator('#close-status').getByRole('button',{name:'Revisar y reintentar',exact:true}).click();await page.locator('#review-preview-send').click();await page.locator('#choose-coordinator').waitFor();assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);
 const bundle=JSON.parse(sent[1].feedback_json);assert.equal(bundle.schemaVersion,'pbis.app-feedback.v1');assert.equal(sent[1].recordCount,'1');
 assert.doesNotMatch(sent[1].feedback_json,/studentId|nonParticipation|sourceSha256|password|"Nombre"|"Apellidos"|bullying_companeros_n/);
 await page.context().setOffline(true);await demo(pathToFileURL(path.join(root,'release/PBIS.html')).href);
 await page.locator('#tab-roster').click();assert.equal(await page.locator('.non-participation-report').count(),0);
 await page.locator('#logout').click();assert.equal(sent.length,2);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({ok:true,directDemo:true,clickableCounts:true,directedNetwork:true,nonParticipationRemoved:true,appOnlyMailAndRetry:true,profiles:profiles.length,offlineEmbeddedDemo:true,widths:[1360,390,320]}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}

