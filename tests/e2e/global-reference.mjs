import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createRequire,Module} from 'node:module';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {generateProject,readAccessAccounts} from './classroom-helpers.mjs';

const require=createRequire(import.meta.url);
const X=require('../../vendor/xlsx.full.min.js'),W=require('../../src/raw-wave1.js'),C=require('../../src/core.js');
const P=require('../../src/protected-project.js'),A=require('../../src/project-accounts.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const out=path.join(root,'test-results/global-reference');
await fs.mkdir(out,{recursive:true});
await Promise.all(['failure.png','failure.txt','results.json','legacy-completo-normalizado.png','tutor-proyecto-filtrado.png'].map(name=>fs.rm(path.join(out,name),{force:true})));
// Freeze the historical writer so v1 compatibility cases retain the exact
// historical schema and credentials independently of newer protection rules.
const historicalModule=new Module(path.join(root,'src/protected-project.js'));
historicalModule.filename=path.join(root,'src/protected-project.js');
historicalModule.paths=Module._nodeModulePaths(path.join(root,'src'));
historicalModule._compile(execFileSync('git',['show','e7340d5:src/protected-project.js'],{cwd:root,encoding:'utf8'}),historicalModule.filename);
const historicalP=historicalModule.exports;

// Every person, credential, institution and reference in this test is fictitious.
const stamp='2026-12-11 10:00:00 -> ';
const raw=Array.from({length:12},(_,i)=>({
 'Usuario Id':'U'+i,'Alumno Id':'A'+i,Estudio:i<6?'7001':'7002',Curso:'1º ESO',Grupo:i%6<3?'A':'B',
 Nombre:'Estudiante '+i,Apellidos:'Ejemplo Prueba',start:stamp,end:stamp,
 redes1:stamp+'Nadie',redes2:null,beliefs1:stamp+'Nadie',beliefs2:null,
 carrera1:null,carrera2:null,emilia1:null,emilia2:null,library1:null,library2:null,
 general:stamp+'Siempre',fun:stamp+'Siempre',alone:stamp+'Nunca',bullying:stamp+'Nadie',mediador:stamp+'Nadie'
}));
raw[0].bullying=stamp+'U0';raw[1].bullying=stamp+'U0';
raw[6].bullying=stamp+'U6';raw[7].bullying=stamp+'U7';raw[8].bullying=stamp+'U8';
raw[9].bullying=stamp+'U6 | U7';raw[10].bullying=stamp+'U6';
const converted=W.convert(raw),data=C.validateAndJoin(converted.students,null,converted.groups);
const centres=[...new Set(data.students.map(r=>r.Centro||r.Campus))];
assert.equal(centres.length,2);
const inputRows=data.students.filter(r=>(r.Centro||r.Campus)===centres[0]);
assert.equal(inputRows.filter(r=>r.bullying_autorreporte==='Sí').length,1);
assert.equal(inputRows.filter(r=>r.bullying_companeros_n+(r.bullying_autorreporte==='Sí'?1:0)>=2).length,1);
function excel(rows){
 const book=X.utils.book_new();X.utils.book_append_sheet(book,X.utils.json_to_sheet(rows),'Users');
 return {name:'comparacion-ficticia.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(X.write(book,{type:'buffer',bookType:'xlsx'}))};
}
const input=excel(raw),original=Buffer.from(input.buffer);
assert.equal(P.SCHEMA,'pbis.protected.v2');
assert.equal(P.validPassword('Clave ficticia 2026!','orientador'),true);
const accounts=A.accounts(A.plan(data,centres[0]),true,{orientationPassword:'Clave ficticia 2026!',orientationUsername:'coordinacion_ficticia'});
const project=(await P.build({data,center:centres[0],accounts})).text;
const projectInput={name:'proyecto-ficticio.pbis',mimeType:'application/octet-stream',buffer:Buffer.from(project)};
const partial=structuredClone(data);partial.students.forEach(row=>{row.n_centro=7;});
const partialInput={name:'centro-incompleto-ficticio.pbis',mimeType:'application/octet-stream',buffer:Buffer.from((await P.build({data:partial,center:centres[0],accounts})).text)};
// Two extensive senders (16 and 60 OTHER pupils) and the exact boundary of 15.
// Only the centre's initial headline filters their peer ballots. Stored data,
// classroom cards, student profiles and the network retain every original vote.
const thresholdBallots=Array.from({length:61},()=>[]);
thresholdBallots[0]=Array.from({length:17},(_,i)=>'F'+i);
thresholdBallots[1]=Array.from({length:61},(_,i)=>'F'+i);
thresholdBallots[2]=['F2',...Array.from({length:15},(_,i)=>'F'+(i+3))];
thresholdBallots[3]=['F0'];thresholdBallots[4]=['F1'];thresholdBallots[5]=['F3'];
const thresholdRaw=Array.from({length:61},(_,i)=>({...raw[0],
 'Usuario Id':'F'+i,'Alumno Id':'FICTICIO'+i,Estudio:'7003',Grupo:i<21?'A':i<41?'B':'C',
 Nombre:'Ficticio '+i,bullying:stamp+(thresholdBallots[i].join(' | ')||'Nadie'),end:i===60?null:stamp
}));
const thresholdInput=excel(thresholdRaw),thresholdConverted=W.convert(thresholdRaw);
const thresholdData=C.validateAndJoin(thresholdConverted.students,null,thresholdConverted.groups),thresholdCentre='Centro 7003';
const thresholdAccounts=A.accounts(A.plan(thresholdData,thresholdCentre),true,{orientationPassword:'Clave ficticia 2026!',orientationUsername:'coordinacion_ficticia'});
// Reproduce real v1-issued credentials, rather than passing v2 passwords to the
// frozen writer (its password validator deliberately accepts the old format).
const thresholdLegacyAccounts=thresholdAccounts.map(account=>account.username==='orientacion'?{...account}:{...account,password:historicalP.password()});
const byThresholdId=id=>thresholdData.students.find(row=>row.ID===id);
for(const id of ['F0','F1','F2'])assert.equal(byThresholdId(id).bullying_autorreporte,'Sí');
assert.deepEqual(['F0','F1','F2'].map(id=>byThresholdId(id).bullying_declarado_n),[16,60,15]);
assert.deepEqual(['F0','F1','F2','F3','F16','F60'].map(id=>byThresholdId(id).bullying_companeros_n),[2,2,2,4,3,1]);
assert.ok(thresholdData.students.every(row=>row.bullying_filtro_max_otros===null&&row.bullying_filtro_excluidos_n===0));
assert.deepEqual(thresholdData.students.filter(row=>row.bullying_companeros_n+(row.bullying_autorreporte==='Sí'?1:0)>=2).map(row=>row.ID),Array.from({length:18},(_,i)=>'F'+i));
assert.deepEqual(['F0','F1','F2'].map(id=>byThresholdId(id).bullying_red.length),[17,61,16],'Raw outgoing answers remain available as evidence');
const legacyFiltered=structuredClone(thresholdData);
legacyFiltered.students.forEach(row=>{
 const index=Number(row.ID.slice(1));
 row.bullying_companeros_n=thresholdBallots.filter((ids,i)=>i!==index&&ids.filter(id=>id!=='F'+i).length<=15&&ids.includes(row.ID)).length;
 row.bullying_filtro_max_otros=15;row.bullying_filtro_excluidos_n=2;row.bullying_filtro_admitidos_n=59;
});
const legacyInput={name:'legacy-filtrado-15-ficticio.pbis',mimeType:'application/octet-stream',buffer:Buffer.from((await historicalP.build({data:legacyFiltered,center:thresholdCentre,accounts:thresholdLegacyAccounts})).text)};
// Historical unfiltered payload has 18 recipients with 2+. Complete source
// edges permit a separate headline projection; the encrypted dataset stays raw.
const unfiltered=structuredClone(thresholdData);
unfiltered.students.forEach(row=>{
 const index=Number(row.ID.slice(1));
 row.bullying_red=thresholdBallots[index].map(id=>({id}));
 row.bullying_companeros_n=thresholdBallots.filter((ids,i)=>i!==index&&ids.includes(row.ID)).length;
 row.bullying_filtro_max_otros=null;row.bullying_filtro_excluidos_n=0;row.bullying_filtro_admitidos_n=61;
});
assert.equal(unfiltered.students.filter(row=>row.bullying_companeros_n+(row.bullying_autorreporte==='Sí'?1:0)>=2).length,18);
const unfilteredInput={name:'legacy-completo-sin-filtro-ficticio.pbis',mimeType:'application/octet-stream',buffer:Buffer.from((await historicalP.build({data:unfiltered,center:thresholdCentre,accounts:thresholdLegacyAccounts})).text)};
const countsOnly=structuredClone(unfiltered);countsOnly.students.forEach(row=>{delete row.bullying_red;});
const countsOnlyInput={name:'legacy-solo-conteos-ficticio.pbis',mimeType:'application/octet-stream',buffer:Buffer.from((await historicalP.build({data:countsOnly,center:thresholdCentre,accounts:thresholdLegacyAccounts})).text)};
const unknown=structuredClone(countsOnly);unknown.students.forEach(row=>{delete row.bullying_filtro_max_otros;delete row.bullying_filtro_excluidos_n;delete row.bullying_filtro_admitidos_n;});
const unknownInput={name:'legacy-metodo-desconocido-ficticio.pbis',mimeType:'application/octet-stream',buffer:Buffer.from((await historicalP.build({data:unknown,center:thresholdCentre,accounts:thresholdLegacyAccounts})).text)};
for(const file of [legacyInput,unfilteredInput,countsOnlyInput,unknownInput])assert.equal(P.parseFile(file.buffer).schema,'pbis.protected.v1');
assert.equal(P.parseFile(projectInput.buffer).schema,'pbis.protected.v2');
function reference(count=300,denominator=600){
 return {schema:'pbis-global-reference',version:1,generatedAt:'2026-12-11T10:00:00Z',scope:'all-participating-schools',schools:denominator?10:0,registered:denominator,completed:denominator,
  metrics:{bullying_self_completed:{count,denominator,method:'self-among-completed-v1'},bullying_two_total:{count,denominator,method:'two-including-self-max15-peers-v1'}}};
}
let responsePlan={status:200,payload:reference()},releaseResponse=null;
const wireRequests=[],errors=[],external=[],checks=[],layouts=[];
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local');
  if(url.pathname==='/global-reference.json'){
   let body='';for await(const chunk of req)body+=chunk;
   wireRequests.push({method:req.method,url:req.url,headers:req.headers,body});
   const plan=responsePlan;
   if(plan.delay)await new Promise(resolve=>{releaseResponse=resolve;});
   if(res.destroyed)return;
   res.writeHead(plan.status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(plan.payload));return;
  }
  const file=path.resolve(root,'site','.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(path.join(root,'site')+path.sep))throw Error('Outside site');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
  res.end(await fs.readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined),args:process.env.PBIS_BROWSER_ARGS?.split(' ').filter(Boolean)});
let page,context;
async function fresh(plan={status:200,payload:reference()}){
 await context?.close();responsePlan=plan;
 context=await browser.newContext({viewport:{width:1366,height:900},acceptDownloads:true});
 await context.addCookies([{name:'private_canary',value:'must_not_be_sent',url:origin}]);
 page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  for(const key of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,key,{get(){throw Error('Persistent storage forbidden '+key);}});
  window.__referenceFetches=[];
  const nativeFetch=window.fetch;
  window.fetch=function(url,options){
   if(String(url).includes('global-reference.json'))window.__referenceFetches.push({url:String(url),...options,signal:undefined});
   return nativeFetch.call(this,url,options);
  };
 });
 await page.route('**/*',route=>{
  if(route.request().url().startsWith(origin))return route.continue();
  external.push(route.request().url());return route.abort();
 });
}
async function coordinator(file=input,{username='coordinacion_ficticia',password='Clave ficticia 2026!'}={}){
 await page.goto(origin+'/PBIS.html');await page.locator('#choose-coordinator').click();
 await page.locator('#username').fill(username);await page.locator('#password').fill(password);
 await page.locator('#login-terms').check();await page.locator('#login-form button[type=submit]').click();await page.locator('#coordinator-results').click();
 await page.locator('#file-data').setInputFiles(file);
 if(!file.name.endsWith('.pbis')){await page.locator('#show-reports:not([disabled])').waitFor();await page.locator('#show-reports').click();}
 await page.locator('#tab-center:not([disabled])').waitFor();
}
async function centre(){await page.locator('#tab-center').click();await page.locator('[data-global-reference]').first().waitFor();}
const metricKeys=['bullying_self_completed','bullying_two_total'];
const card=key=>page.locator('.bullying-highlight[data-result="'+key+'"]');
async function settled(){await page.waitForFunction(()=>[...document.querySelectorAll('.global-reference-verdict')].length===2&&[...document.querySelectorAll('.global-reference-verdict')].every(e=>!e.textContent.includes('Consultando')));}
async function assertMetric(key,{count=1,denominator=6,own='16,7 %',global='50 %',tone='lower',message}={}){
 const c=card(key);assert.equal((await c.locator('.bullying-headline-count>strong').textContent()).trim(),String(count));
 assert.equal((await c.locator('.bullying-headline-count .bullying-highlight-base').textContent()).trim(),'de '+denominator+' alumnos');
 assert.deepEqual(await c.locator('.global-reference-value>strong').allTextContents(),[own,global]);
 assert.ok(await c.locator('.global-reference-verdict.'+tone).count(),key+' tone '+tone);
 if(message)assert.match(await c.locator('.global-reference-verdict').textContent(),message);
}
async function assertDrilldown(key,ids){
 await card(key).click();await page.locator('#clear-result').waitFor();
 assert.deepEqual((await page.locator('tr[data-student-id]').evaluateAll(rows=>rows.map(r=>r.dataset.studentId))).sort(),[...ids].sort());
 assert.equal(await page.locator('[data-global-reference]').count(),0);
 await page.locator('#clear-result').click();await card(key).waitFor();
}
async function assertOriginalNetwork(){
 await page.locator('#tab-network').click();
 const panel=page.locator('.arco-network');await panel.locator('.arco-student').first().waitFor();
 if(await panel.locator('[data-arco-layer="flag"]').getAttribute('aria-pressed')!=='true')await panel.locator('[data-arco-layer="flag"]').click();
 for(const [id,count] of [['F0',16],['F1',20],['F2',15]])assert.equal(await panel.locator('[data-arco-kind="flag"][data-arco-from="s:'+id+'"]').count(),count,'Original local arrows preserved for '+id);
 await panel.locator('[data-arco-picker]').selectOption('s:F3');
 assert.match(await panel.locator('.arco-bullying .student-reference-stat').nth(1).locator('strong').textContent(),/4 compañeros/);
}
async function assertOriginalCentreViews(){
 assert.deepEqual(await page.locator('.overview-bullying-categories strong').allTextContents(),['0','43','0','15','3'],'Centre distribution remains unfiltered');
 await page.locator('.overview-bullying-categories [data-result="bullying_multiple_peers"]').click();await page.locator('#clear-result').waitFor();
 assert.deepEqual((await page.locator('tr[data-student-id]').evaluateAll(rows=>rows.map(r=>r.dataset.studentId))).sort(),Array.from({length:15},(_,i)=>'F'+(i+3)).sort(),'Other centre category drilldown still uses all original votes');
 await page.locator('#clear-result').click();await card(metricKeys[1]).click();await page.locator('#clear-result').waitFor();
 assert.deepEqual((await page.locator('tr[data-student-id]').evaluateAll(rows=>rows.map(r=>r.dataset.studentId))).sort(),['F0','F1','F3']);
 assert.equal(await page.locator('tr[data-student-id="F3"] td:nth-of-type(2) .class-value').textContent(),'4','Headline selects IDs, never replaces roster values');
 await page.locator('tr[data-student-id="F3"] .student-link').click();await page.locator('.student-reference-grid').waitFor();
 assert.match(await page.locator('.student-reference-bullying .student-reference-stat').nth(1).locator('strong').textContent(),/4 compañeros/,'Student profile keeps all original incoming nominations');
 await page.locator('#back-to-roster').click();await page.locator('#clear-result').click();
 await page.locator('#tab-group').click();
 assert.equal(await card(metricKeys[1]).locator('strong').textContent(),'18');assert.equal(await card(metricKeys[1]).locator('.bullying-highlight-base').textContent(),'18 de 21 alumnos');
 await assertDrilldown(metricKeys[1],Array.from({length:18},(_,i)=>'F'+i));
 await assertOriginalNetwork();await page.locator('.arco-network').screenshot({path:path.join(out,'red-original-16-60.png')});
 await centre();await settled();await assertMetric(metricKeys[1],{count:3,denominator:61,own:'4,9 %'});
}
async function screenshot(name){await page.locator('.overview-bullying').screenshot({path:path.join(out,name+'.png')});}
async function measureCardLayout(name,width){
 await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
 const geometry=await page.locator('.with-global-reference').evaluateAll(cards=>{
  const rect=r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height});
  const values=e=>{
   const strong=e.querySelector('strong'),style=getComputedStyle(e),font=getComputedStyle(strong),box=e.getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(strong);
   const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(rect);
   // A single line can contain several font/bidi/inline fragments. Count their
   // vertical bands, not the number of rectangles returned for the Range.
   const bands=[];
   for(const r of [...rects].sort((a,b)=>a.top-b.top)){
    const band=bands.find(b=>Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>=Math.min(b.bottom-b.top,r.height)/2);
    if(band){band.top=Math.max(band.top,r.top);band.bottom=Math.min(band.bottom,r.bottom);}
    else bands.push({top:r.top,bottom:r.bottom});
   }
   const content={left:box.left+parseFloat(style.borderLeftWidth)+parseFloat(style.paddingLeft),right:box.right-parseFloat(style.borderRightWidth)-parseFloat(style.paddingRight)};
   return {text:strong.textContent,width:box.width,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,box:rect(box),content,strong:rect(strong.getBoundingClientRect()),rects,lines:bands.length,
    clipped:e.scrollWidth>e.clientWidth+1||rects.some(r=>r.left<content.left-1||r.right>content.right+1||r.top<box.top-1||r.bottom>box.bottom+1),
    font:{family:font.fontFamily,size:font.fontSize,weight:font.fontWeight,lineHeight:font.lineHeight,whiteSpace:font.whiteSpace},fontsStatus:document.fonts.status};
  };
  return cards.map(c=>{
   const b=c.getBoundingClientRect();return {width:b.width,left:b.left,right:b.right,title:getComputedStyle(c.querySelector('.bullying-highlight-title')).fontSize,count:getComputedStyle(c.querySelector('.bullying-headline-count>strong')).fontSize,
    values:[...c.querySelectorAll('.global-reference-value')].map(values),
    clipped:[...c.querySelectorAll('.bullying-highlight-title,.bullying-headline-count,.global-reference-verdict')].some(e=>e.scrollWidth>e.clientWidth+1)};
  });
 });
 layouts.push({name,viewport:width,cards:geometry});await fs.writeFile(path.join(out,'layout-geometry.json'),JSON.stringify(layouts,null,2));
 return geometry;
}
async function assertWideFontLayout(name){
 const viewport=page.viewportSize();
 // Generic monospace is present on every browser platform and exercises wider
 // percentage glyphs than the Windows system font used by the local runner.
 const style=await page.addStyleTag({content:'.global-reference-value>strong{font-family:monospace!important}'});
 try{
  for(const width of [320,360,375,390]){
   await page.setViewportSize({width,height:900});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px wide-font page overflow');
   const geometry=await measureCardLayout('wide-font-'+name,width);
   assert.ok(geometry.every(box=>box.left>=0&&box.right<=width+1&&box.values.every(v=>!v.clipped&&v.lines===1)),width+'px wide-font percentages fit: '+JSON.stringify(geometry,null,2));
   await screenshot('wide-font-'+name+'-'+width);
  }
 }finally{await style.evaluate(e=>e.remove());await page.setViewportSize(viewport);}
}
async function releasePending(){
 for(let tries=0;!releaseResponse&&tries<200;tries++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.ok(releaseResponse,'The delayed aggregate request reached the local server');releaseResponse();releaseResponse=null;
}
try{
 await fresh();let before=wireRequests.length;
 await page.goto(origin+'/DEMO.html#demo');await page.locator('#tab-group:enabled').waitFor();await centre();await settled();
 assert.equal(wireRequests.length,before,'Demo never requests the real aggregate');
 assert.deepEqual(await page.locator('.global-reference-value:nth-child(2)>span').allTextContents(),['Global PBiS · demo','Global PBiS · demo']);
 assert.match(await page.locator('#global-reference-details').textContent(),/todos los centros de la demo/);
 await screenshot('demo');await page.locator('#tab-group').click();assert.equal(await page.locator('[data-global-reference]').count(),0);
 await page.locator('#tab-roster').click();assert.ok(await page.locator('tr[data-student-id]').count()>0);assert.equal(wireRequests.length,before);
 checks.push('Demo marked synthetic; no real reference request; group and roster intact');

 await fresh();before=wireRequests.length;await coordinator();
 await centre();await settled();for(const key of metricKeys)await assertMetric(key);
 for(const key of metricKeys)await assertDrilldown(key,inputRows.filter(r=>key==='bullying_self_completed'?r.respondio==='Sí'&&r.bullying_autorreporte==='Sí':r.bullying_companeros_n+(r.bullying_autorreporte==='Sí'?1:0)>=2).map(r=>r.ID));
 assert.equal(wireRequests.length,before+1,'Drilldowns and return reuse the same aggregate');
 for(const width of [1366,390,320]){
  await page.setViewportSize({width,height:900});await card(metricKeys[0]).scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px horizontal overflow');
  const geometry=await measureCardLayout('inferior',width);
  for(const box of geometry){assert.ok(box.left>=0&&box.right<=width+1);assert.equal(box.title,width<=600?'17px':'18px');assert.equal(box.count,width<=600?'38px':'48px');assert.equal(box.clipped,false);assert.ok(box.values.every(v=>!v.clipped&&v.lines===1),JSON.stringify({viewport:width,...box},null,2));assert.ok(Math.abs(box.values[0].width-box.values[1].width)<1);}
  await screenshot('inferior-'+width);
 }
 await assertWideFontLayout('inferior');
 const fetches=await page.evaluate(()=>window.__referenceFetches);assert.equal(fetches.length,1);
 assert.equal(fetches[0].url,origin+'/global-reference.json');
 assert.equal(fetches[0].method,'GET');assert.equal(fetches[0].credentials,'omit');assert.equal(fetches[0].referrerPolicy,'no-referrer');assert.equal(fetches[0].redirect,'error');assert.equal(fetches[0].cache,'no-store');assert.equal(fetches[0].body,undefined);
 checks.push('Raw coordinator: unchanged counts, bases and drilldown IDs; one anonymous GET; desktop/390/320 layout and existing type sizes');

 for(const scenario of [{name:'superior',count:60,global:'10 %',tone:'higher'},{name:'igual',count:100,global:'16,7 %',tone:'neutral'},{name:'global-cero',count:0,global:'0 %',tone:'higher'}]){
  await fresh({status:200,payload:reference(scenario.count)});await coordinator();await centre();await settled();
  for(const key of metricKeys)await assertMetric(key,{global:scenario.global,tone:scenario.tone});await screenshot(scenario.name);checks.push(scenario.name);
 }
 await fresh({status:200,payload:reference(0)});await coordinator(excel(raw.map(r=>({...r,bullying:stamp+'Nadie'}))));await centre();await settled();
 for(const key of metricKeys)await assertMetric(key,{count:0,own:'0 %',global:'0 %',tone:'neutral',message:/mismo porcentaje/});
 await screenshot('ambos-cero');checks.push('A real zero stays 0%, including equal zero');

 await fresh({status:200,payload:reference(600)});
 await coordinator(excel(raw.map((row,i)=>({...row,bullying:stamp+raw.filter((_,j)=>Math.floor(i/6)===Math.floor(j/6)).map(r=>r['Usuario Id']).join(' | ')}))));await centre();await settled();
 for(const key of metricKeys)await assertMetric(key,{count:6,own:'100 %',global:'100 %',tone:'neutral'});
 for(const width of [390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const geometry=await measureCardLayout('100%',width);
  assert.ok(geometry.every(box=>box.values.every(v=>!v.clipped&&v.lines===1)),width+'px whole 100 % fits: '+JSON.stringify(geometry,null,2));
  await screenshot('cien-por-cien-'+width);
 }
 checks.push('100% in both boxes remains on one line at 390 and 320 px');
 await assertWideFontLayout('100%');
 checks.push('Wider monospace percentages, including decimals and 100%, fit without clipping at 320, 360, 375 and 390 px');

 const participation=structuredClone(raw);
 participation[4].end=null;participation[4].bullying=stamp+'U4';
 participation[5].start=null;participation[5].end=null;participation[5].bullying=null;
 participation[2].bullying=stamp+'U5';participation[3].bullying=stamp+'U5';
 await fresh();await coordinator(excel(participation));await centre();await settled();
 await assertMetric(metricKeys[0],{count:1,denominator:4,own:'25 %'});
 await assertMetric(metricKeys[1],{count:2,denominator:6,own:'33,3 %'});
 await assertDrilldown(metricKeys[0],[inputRows[0].ID]);
 await assertDrilldown(metricKeys[1],[inputRows[0].ID,inputRows[5].ID]);
 await screenshot('denominadores-distintos');checks.push('Self uses completed pupils; nominations include nonrespondents; both drilldowns retain exact eligible IDs');

 const oldMethod=reference();oldMethod.metrics.bullying_two_total.method='two-including-self-all-nominations-v1';
 for(const scenario of [{name:'no-disponible',status:404,payload:{}},{name:'sin-base-global',status:200,payload:reference(0,0)},{name:'json-invalido',status:200,payload:{...reference(),privateField:'must-be-rejected'}},{name:'referencia-metodo-anterior',status:200,payload:oldMethod}]){
  await fresh(scenario);await coordinator();await centre();await settled();
  for(const key of metricKeys)await assertMetric(key,{global:'—',tone:'neutral',message:/no disponible/});
  await assertDrilldown(metricKeys[0],inputRows.filter(r=>r.bullying_autorreporte==='Sí').map(r=>r.ID));await screenshot(scenario.name);checks.push(scenario.name+' leaves local data and links usable');
 }
 await fresh({status:200,payload:reference(120),delay:true});await coordinator();await centre();
 await page.waitForFunction(()=>[...document.querySelectorAll('.global-reference-verdict')].every(e=>e.textContent.includes('Consultando')));
 await page.locator('#center').selectOption(centres[1]);
 await releasePending();await settled();
 await assertMetric(metricKeys[0],{count:3,own:'50 %',global:'20 %',tone:'higher'});
 await assertMetric(metricKeys[1],{count:2,own:'33,3 %',global:'20 %',tone:'higher'});
 await screenshot('cambio-centro-durante-carga');checks.push('Changing centre during GET compares the currently selected centre');

 await fresh({status:200,payload:reference(600),delay:true});before=wireRequests.length;await coordinator();await centre();
 await page.locator('#logout').click();await page.locator('#choose-tutor').waitFor();await page.locator('#entry-demo').click();await page.locator('#tab-group:enabled').waitFor();await centre();await settled();
 const beforeLate=await page.locator('.global-reference-slot').allTextContents();await releasePending();
 await page.waitForTimeout(100);
 assert.deepEqual(await page.locator('.global-reference-slot').allTextContents(),beforeLate);assert.equal(wireRequests.length,before+1);
 assert.deepEqual(await page.locator('.global-reference-value:nth-child(2)>span').allTextContents(),['Global PBiS · demo','Global PBiS · demo']);
 checks.push('Closing a pending real session and entering demo rejects the old reference response');

 await fresh();await coordinator(thresholdInput);await centre();await settled();
 await assertMetric(metricKeys[0],{count:3,denominator:60,own:'5 %'});
 await assertMetric(metricKeys[1],{count:3,denominator:61,own:'4,9 %'});
 await assertDrilldown(metricKeys[0],['F0','F1','F2']);await assertDrilldown(metricKeys[1],['F0','F1','F3']);
 await assertOriginalCentreViews();
 await screenshot('umbral-15-16-60');checks.push('Only the centre headline projects 16/60 OTHER exclusions with exact 15 retained: headline 3/61, raw categories 18/61, classroom 18/21, roster/profile F3=4 and network all original arrows');
 await page.locator('#admin-project').click();await page.locator('#admin-file').setInputFiles(thresholdInput);
 await page.locator('#admin-source-status').filter({hasText:'61 estudiantes preparados · 3 aulas.'}).waitFor();
 const generated=await generateProject(page,out,'umbral-ficticio','Clave ficticia 2026!');
 assert.equal(generated.accounts.length,3);
 const generatedBytes=await fs.readFile(generated.project);
 assert.equal(P.parseFile(generatedBytes).schema,'pbis.protected.v2');
 assert.equal(readAccessAccounts(generated.docx).length,1,'Each saved Word contains only its selected classroom');
 assert.ok(generated.accounts.every(account=>P.validPassword(account.password,'tutor')),'Current classroom passwords use v2 format');
 for(const secret of ['coordinacion_ficticia','Clave ficticia 2026!',generated.recovery,'FRJ508'])assert.equal(generated.docx.includes(Buffer.from(secret)),false,'The tutor Word must not contain coordination or recovery credentials');
 const opened=await P.open(generatedBytes,'coordinacion_ficticia','Clave ficticia 2026!',{coordinator:true});
 const countSnapshot=members=>members.map(row=>({id:row.ID,self:row.bullying_autorreporte,peers:row.bullying_companeros_n,declared:row.bullying_declarado_n,limit:row.bullying_filtro_max_otros,excluded:row.bullying_filtro_excluidos_n}));
 assert.deepEqual(countSnapshot(opened.data.students),countSnapshot(thresholdData.students));
 assert.equal(opened.data.students.filter(row=>row.bullying_companeros_n+(row.bullying_autorreporte==='Sí'?1:0)>=2).length,18);
 assert.deepEqual(opened.data.students.map(row=>row.bullying_red),thresholdData.students.map(row=>row.bullying_red));
 checks.push('v2 administration keeps original raw counts (18/61), nomination edges and metadata in .pbis; recovery confirmed; each Word holds one classroom without coordination/recovery credentials');

 const generatedInput={name:'proyecto-v2-generado-ficticio.pbis',mimeType:'application/octet-stream',buffer:generatedBytes};
 for(const [name,credentials] of [['clave-elegida-v2',{}],['recuperacion-v2',{username:'ORIENTACIÓN',password:generated.recovery}]]){
  await fresh();await coordinator(generatedInput,credentials);await centre();await settled();
  await assertMetric(metricKeys[0],{count:3,denominator:60,own:'5 %'});await assertMetric(metricKeys[1],{count:3,denominator:61,own:'4,9 %'});
  await assertDrilldown(metricKeys[1],['F0','F1','F3']);
  await page.locator('#tab-group').click();assert.equal(await card(metricKeys[1]).locator('strong').textContent(),'18');await centre();await settled();
  await screenshot(name);checks.push(name+' opens v2: centre headline 3/61 and original classroom 18/21, matching Excel without changing the saved data');
 }

 await fresh();before=wireRequests.length;await page.goto(origin+'/PBIS.html');await page.locator('#choose-tutor').click();
 await page.locator('#username').fill(generated.accounts[0].username);await page.locator('#password').fill(generated.accounts[0].password);await page.locator('#login-terms').check();await page.locator('#tutor-project').setInputFiles(generated.project);await page.locator('#login-form button[type=submit]').click();await page.locator('#tab-roster:enabled').waitFor();
 assert.equal(await page.locator('#tab-center').count(),0);assert.equal(await page.locator('[data-global-reference]').count(),0);
 await page.locator('#tab-roster').click();assert.deepEqual((await page.locator('tr[data-student-id]').evaluateAll(rows=>rows.map(r=>r.dataset.studentId))).sort(),Array.from({length:21},(_,i)=>'F'+i).sort());
 await page.locator('#tab-group').click();
 assert.equal(await card(metricKeys[0]).locator('strong').textContent(),'3');assert.equal(await card(metricKeys[0]).locator('.bullying-highlight-base').textContent(),'3 de 21 alumnos');
 assert.equal(await card(metricKeys[1]).locator('strong').textContent(),'18');assert.equal(await card(metricKeys[1]).locator('.bullying-highlight-base').textContent(),'18 de 21 alumnos');
 await assertDrilldown(metricKeys[0],['F0','F1','F2']);await assertDrilldown(metricKeys[1],Array.from({length:18},(_,i)=>'F'+i));
 await assertOriginalNetwork();await page.locator('#tab-group').click();
 assert.equal(wireRequests.length,before);await screenshot('tutor-proyecto-original');checks.push('New v2 tutor sees only its21 pupils, original 18/21 card/drilldown and original network arrows; no global request');

 await fresh();await coordinator(legacyInput);await centre();await settled();
 await assertMetric(metricKeys[0],{count:3,denominator:60,own:'5 %'});await assertMetric(metricKeys[1],{count:3,denominator:61,own:'4,9 %'});
 await screenshot('legacy-filtrado');checks.push('Legacy max15 .pbis with two excluded senders is now comparable without altering its figures');

 const originalHistoric=Buffer.from(unfilteredInput.buffer);
 await fresh();await coordinator(unfilteredInput);await centre();await settled();
 await assertMetric(metricKeys[0],{count:3,denominator:60,own:'5 %'});await assertMetric(metricKeys[1],{count:3,denominator:61,own:'4,9 %'});
 await assertDrilldown(metricKeys[1],['F0','F1','F3']);assert.deepEqual(unfilteredInput.buffer,originalHistoric);
 await page.locator('#tab-group').click();assert.equal(await card(metricKeys[1]).locator('strong').textContent(),'18');await centre();await settled();
 const originalOpened=await P.open(unfilteredInput.buffer,'coordinacion_ficticia','Clave ficticia 2026!',{coordinator:true});
 assert.equal(originalOpened.data.students.filter(row=>row.bullying_companeros_n+(row.bullying_autorreporte==='Sí'?1:0)>=2).length,18);
 await screenshot('legacy-titular-aislado');checks.push('v1 coordinator uses isolated 3/61 headline while classroom remains18/21, original dataset18/61 and encrypted bytes unchanged');
 for(const [name,file] of [['legacy-solo-conteos',countsOnlyInput],['legacy-metodo-desconocido',unknownInput]]){
  await fresh();await coordinator(file);await centre();await settled();
  await assertMetric(metricKeys[0],{count:3,denominator:60,own:'5 %'});
  await assertMetric(metricKeys[1],{count:18,denominator:61,own:'29,5 %',tone:'neutral',message:/no permite una comparación equivalente/});
  await assertDrilldown(metricKeys[1],Array.from({length:18},(_,i)=>'F'+i));await screenshot(name);checks.push(name+' retains original 18/61 and drilldown IDs; incompatible nomination comparison is neutral');
 }

 await fresh();before=wireRequests.length;await page.goto(origin+'/PBIS.html');await page.locator('#choose-tutor').click();
 await page.locator('#username').fill(thresholdLegacyAccounts[1].username);await page.locator('#password').fill(thresholdLegacyAccounts[1].password);await page.locator('#login-terms').check();await page.locator('#tutor-project').setInputFiles(unfilteredInput);await page.locator('#login-form button[type=submit]').click();await page.locator('#tab-roster:enabled').waitFor();
 await page.locator('#tab-group').click();assert.equal(await card(metricKeys[1]).locator('strong').textContent(),'18');assert.equal(await card(metricKeys[1]).locator('.bullying-highlight-base').textContent(),'18 de 21 alumnos');
 await assertDrilldown(metricKeys[1],Array.from({length:18},(_,i)=>'F'+i));assert.equal(wireRequests.length,before);
 checks.push('Historical tutor keeps original 18/21 and original classroom credentials; centre headline filter never applies to tutor');

 await fresh();await coordinator(partialInput);await centre();await settled();
 for(const key of metricKeys)await assertMetric(key,{tone:'neutral',message:/no permite una comparación equivalente/});
 await screenshot('centro-incompleto');checks.push('A file declaring a larger centre retains counts but both comparisons stay neutral');

 await fresh();before=wireRequests.length;await page.goto(origin+'/PBIS.html');await page.locator('#choose-tutor').click();
 await page.locator('#username').fill(accounts[1].username);await page.locator('#password').fill('incorrecta');await page.locator('#login-terms').check();await page.locator('#tutor-project').setInputFiles(projectInput);await page.locator('#login-form button[type=submit]').click();
 await page.locator('#login-error').filter({hasText:'incorrectos'}).waitFor();assert.equal(await page.locator('#report-content').count(),0);
 await page.locator('#password').fill(accounts[1].password);await page.locator('#login-form button[type=submit]').click();await page.locator('#tab-roster:enabled').waitFor();
 assert.equal(await page.locator('#tab-center').count(),0);assert.equal(await page.locator('[data-global-reference]').count(),0);assert.equal(await page.locator('#admin-project').count(),0);
 await page.locator('#tab-roster').click();assert.equal(await page.locator('tr[data-student-id]').count(),3);assert.equal(wireRequests.length,before);
 checks.push('Tutor wrong password rejected, generated password opens only its 3 pupils; no centre UI or aggregate GET');

 for(const request of wireRequests){assert.equal(request.method,'GET');assert.equal(request.url,'/global-reference.json');assert.equal(request.body,'');assert.equal(request.headers.cookie,undefined);assert.equal(request.headers.authorization,undefined);assert.equal(request.headers.referer,undefined);}
 assert.deepEqual(input.buffer,original);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const result={ok:true,checks,aggregateRequests:wireRequests.length,noExternalRequests:true,noRequestCredentialsOrSchoolIdentifiers:true,noPersistentStorage:true,noBrowserErrors:true,evidence:out};
 await fs.writeFile(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(error){
 if(page&&!page.isClosed()){await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});await fs.writeFile(path.join(out,'failure.txt'),String(error.stack)+'\n'+await page.locator('body').innerText()).catch(()=>{});}
 throw error;
}finally{releaseResponse?.();await browser.close();await new Promise(resolve=>server.close(resolve));}
