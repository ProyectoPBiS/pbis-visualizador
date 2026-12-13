// Local integration checks. All pupils, classrooms, accounts and files are fabricated.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {generateProject} from './classroom-helpers.mjs';
const require=createRequire(import.meta.url),X=require('../../vendor/xlsx.full.min.js'),W=require('../../src/raw-wave1.js'),C=require('../../src/core.js'),P=require('../../src/protected-project.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),out=path.join(root,'test-results/arco-network');
await fs.mkdir(out,{recursive:true});
const url=pathToFileURL(path.join(root,'release/PBIS.html')).href;
const stamp='2026-12-09 10:00:00 -> ';
const specs=[['U1','A','Pablo','López Bueno'],['U2','A','Laura','García López'],['U3','A','Valeria','Prueba Fuentes'],['U4','A','Maximiliano','Largoprueba Segundo'],['HIDDENB1','B','Teresa','Ajena Secreta'],['HIDDENB2','B','Ignacio','Fuera Reservado']];
const raw=specs.map(([id,group,name,surname])=>({'Usuario Id':id,'Alumno Id':'TEST-'+id,Estudio:'9900',Curso:'2 ESO',Grupo:group,Nombre:name,Apellidos:surname,start:stamp,end:stamp,redes1:stamp+'Nadie',redes2:null,beliefs1:stamp+'Nadie',beliefs2:null,carrera1:null,carrera2:null,emilia1:null,emilia2:null,library1:null,library2:null,general:stamp+'Siempre',fun:stamp+'Siempre',alone:stamp+'Nunca',bullying:stamp+'Nadie',mediador:stamp+'Nadie'}));
raw[0].redes1=stamp+'U2 (Buena relación) | U3 (Mala relación)';raw[0].bullying=stamp+'U1 | U2';raw[0].mediador=stamp+'U1 (Muy buena mediación) | U2 (Buena mediación)';
raw[1].redes1=stamp+'U1 (Muy buena relación)';raw[1].mediador=stamp+'U1 (Mala mediación)';
raw[2].redes1=stamp+'U1 (Mala relación) | U2 (Buena relación)';raw[2].bullying=stamp+'U2';raw[2].mediador=stamp+'U1 (Buena mediación)';
for(const field of ['start','end','redes1','beliefs1','general','fun','alone','bullying','mediador'])raw[3][field]=null;
raw[4].redes1=stamp+'U2 (Buena relación)';raw[4].bullying=stamp+'U2';raw[4].mediador=stamp+'U2 (Mala mediación)';
raw[5].redes1=stamp+'U3 (Mala relación)';
const book=X.utils.book_new();X.utils.book_append_sheet(book,X.utils.json_to_sheet(raw),'Users');
const excel={name:'red-ficticia.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(X.write(book,{type:'buffer',bookType:'xlsx'}))};
const converted=W.convert(raw),data=C.validateAndJoin(converted.students,null,converted.groups),localIds=new Set(['U1','U2','U3','U4']);
const checks={errors:[],externalRequests:[]};
const browser=await chromium.launch({headless:true,executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true,hasTouch:true});page.setDefaultTimeout(20000);
page.on('pageerror',error=>checks.errors.push(error.message));
await page.addInitScript(()=>{for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,name,{get(){throw Error('Persistent storage forbidden');}});});
await page.route('**/*',route=>{if(route.request().url().startsWith('file:'))return route.continue();checks.externalRequests.push(route.request().url());return route.abort();});
const panel=()=>page.locator('.arco-network');
const positions=()=>panel().locator('.arco-student').evaluateAll(nodes=>nodes.map(n=>[n.dataset.arcoToken,n.getAttribute('transform')]));
const edges=kind=>panel().locator(`[data-arco-kind="${kind}"]`).evaluateAll(nodes=>nodes.map(n=>[n.dataset.arcoFrom,n.dataset.arcoTo,Number(n.dataset.arcoCount)]).sort());
async function coordinator(){await page.goto(url);await page.locator('#choose-coordinator').click();await page.locator('#username').fill('coordinacion-local');await page.locator('#password').fill('clave-ficticia de pruebas');await page.locator('#login-terms').check();await page.locator('#login-form button[type=submit]').click();}
async function tutor(account,file,password=account.password){await page.goto(url);await page.locator('#choose-tutor').click();await page.locator('#username').fill(account.username);await page.locator('#password').fill(password);await page.locator('#login-terms').check();await page.locator('#tutor-project').setInputFiles(file);await page.locator('#login-form button[type=submit]').click();}
async function network(){await page.locator('#tab-network:enabled').waitFor();await page.locator('#tab-network').click();await panel().locator('.arco-student').first().waitFor();}
try{
 // Build and download both files through the actual administration UI.
 await coordinator();await page.locator('#coordinator-admin').click();await page.locator('#admin-file').setInputFiles(excel);
 await page.locator('#admin-source-status').filter({hasText:'6 estudiantes preparados · 2 aulas.'}).waitFor();
 const generated=await generateProject(page,out,'red-actual','clave-ficticia de pruebas');assert.equal(generated.accounts.length,2);
 const bytes=await fs.readFile(generated.project),opened=await P.open(bytes,'coordinacion-local','clave-ficticia de pruebas',{coordinator:true});
 assert.deepEqual(opened.data.students.map(r=>r.bullying_red),data.students.map(r=>r.bullying_red));
 let account;
 for(const candidate of generated.accounts){const session=await P.open(bytes,candidate.username,candidate.password);if(session.data.students.some(s=>s.ID==='U1')){account=candidate;assert.deepEqual(session.data.students.map(s=>s.ID).sort(),[...localIds].sort());}}
 assert.ok(account);checks.administrationAndWord=true;
 await page.locator('.protected-dialog [data-close]').click();await page.locator('#coordinator-results').click();await page.locator('#file-data').setInputFiles(generated.project);await network();
 assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'true','First network entry starts with victim nominations');
 // Class comparisons open their own network, with both relationship layers.
 const classTile=group=>page.locator('[data-comparison-class]').filter({hasText:'2.º ESO '+group});
 const checkRelationshipEntry=async group=>{
  assert.equal(await page.locator('#course').inputValue(),'2.º ESO');assert.equal(await page.locator('#group').inputValue(),group);
  for(const kind of ['pos','neg'])assert.equal(await panel().locator(`[data-arco-layer="${kind}"]`).getAttribute('aria-pressed'),'true');
  assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'false');
  assert.equal(await panel().locator('[data-arco-outside]').isChecked(),false);
 };
 await page.locator('#tab-center').click();await classTile('B').click();await checkRelationshipEntry('B');
 assert.deepEqual((await positions()).map(([id])=>id).sort(),['s:HIDDENB1','s:HIDDENB2']);
 await page.locator('#tab-center').click();await classTile('A').focus();await page.keyboard.press('Enter');await checkRelationshipEntry('A');
 assert.ok((await edges('pos')).length>0);assert.ok((await edges('neg')).length>0);
 await panel().locator('[data-arco-picker]').selectOption('s:U2');await panel().locator('[data-arco-title] [data-arco-person-open]').click();
 await page.locator('#back-to-roster').click();await checkRelationshipEntry('A');
 await page.goBack();await page.locator('.student-reference-grid').waitFor();await page.goBack();await checkRelationshipEntry('A');
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});await page.locator('#tab-center').click();await classTile('A').tap();await checkRelationshipEntry('A');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Class comparison entry fits mobile');
 }
 await page.setViewportSize({width:1440,height:1000});await page.locator('#tab-group').click();await page.locator('#open-current-network').click();
 await checkRelationshipEntry('A');
 await page.locator('#tab-center').click();await classTile('A').click();await network();
 await checkRelationshipEntry('A');await panel().locator('[data-arco-layer="flag"]').click();
 checks.classComparisonNavigation=true;checks.classComparisonKeyboardHistoryAndMobile=true;
 assert.equal(await page.locator('#group').inputValue(),'A');assert.equal(await panel().locator('.arco-student').count(),4);
 const externalToken='r:'+JSON.stringify(['Centro 9900','2.º ESO','B']);
 assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'true');
 assert.equal(await panel().locator('[data-arco-outside]').isChecked(),false);
 assert.equal(await panel().locator('.arco-room').count(),0);
 assert.deepEqual(await edges('flag'),[['s:U1','s:U2',1],['s:U3','s:U2',1]].sort());
 assert.equal(await panel().locator('[data-arco-intensity]').count(),0);
 assert.ok(await panel().locator('.arco-scroll').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'The network fits initially without pressing Adjust');
 assert.ok(await panel().locator('.arco-scroll').evaluate(e=>e.scrollHeight<=e.clientHeight+1&&e.getBoundingClientRect().height<=innerHeight*.7+1),'The whole network fits its viewport vertically');
 await panel().locator('[data-arco-outside]').check();
 assert.deepEqual(await edges('flag'),[[externalToken,'s:U2',1],['s:U1','s:U2',1],['s:U3','s:U2',1]].sort());
 checks.otherRoomsOptIn=true;
 assert.equal(await panel().locator('[data-arco-from="s:U1"][data-arco-to="s:U1"]').count(),0,'Self nomination is a fill, never an edge');
 const names=await panel().locator('.arco-name').allTextContents();assert.deepEqual(names,['Pablo L. B.','Laura G. L.','Valeria P. F.','Maximiliano L. S.']);
 assert.doesNotMatch(await panel().innerHTML(),/López|Bueno|García|Largoprueba|Segundo/);
 assert.ok(await panel().locator('.arco-student').evaluateAll(nodes=>nodes.every(node=>node.querySelector('.arco-name').getComputedTextLength()+20<=Number(node.querySelector('.arco-card').getAttribute('width')))));
 checks.namesFitAndStayAbbreviated=true;checks.nominationDirectionAndSelfReport=true;
 const initial=await positions();
 const selfFill=await panel().locator('[data-arco-token="s:U1"] .arco-card').getAttribute('fill');
 assert.ok(await panel().locator('[data-arco-ring="flag"]').count()>0);
 await panel().locator('[data-arco-layer="flag"]').click();
 assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'true');
 await panel().locator('[data-arco-layer="pos"]').click();
 assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'false');
 assert.equal(await panel().locator('[data-arco-kind="flag"],[data-arco-ring="flag"]').count(),0);
 assert.notEqual(await panel().locator('[data-arco-token="s:U1"] .arco-card').getAttribute('fill'),selfFill);
 await panel().locator('[data-arco-layer="pos"]').click();
 assert.equal(await panel().locator('[data-arco-layer="pos"]').getAttribute('aria-pressed'),'true','The only selected layer cannot be cleared');
 assert.equal(await panel().locator('[data-arco-from="s:U1"][data-arco-to="s:U2"][data-arco-kind="pos"]').getAttribute('stroke-width'),'1.6');
 assert.equal(await panel().locator('[data-arco-from="s:U2"][data-arco-to="s:U1"][data-arco-kind="pos"]').getAttribute('stroke-width'),'3.5');
 checks.intensityAlwaysActive=true;
 await panel().locator('[data-arco-layer="neg"]').click();
 assert.equal(await panel().locator('[data-arco-layer="pos"]').getAttribute('aria-pressed'),'true');assert.equal(await panel().locator('[data-arco-layer="neg"]').getAttribute('aria-pressed'),'true');
 await panel().locator('[data-arco-layer="pos"]').click();
 assert.equal(await panel().locator('[data-arco-layer="pos"]').getAttribute('aria-pressed'),'false');
 await panel().locator('[data-arco-layer="neg"]').click();
 assert.equal(await panel().locator('[data-arco-layer="neg"]').getAttribute('aria-pressed'),'true');
 checks.atLeastOneRelationLayer=true;
 await panel().locator('[data-arco-layer="flag"]').click();
 assert.equal(await panel().locator('[data-arco-layer="pos"]').getAttribute('aria-pressed'),'false');assert.equal(await panel().locator('[data-arco-layer="neg"]').getAttribute('aria-pressed'),'false');
 assert.equal(await panel().locator('[data-arco-kind="pos"],[data-arco-kind="neg"]').count(),0);
 assert.equal(await panel().locator('[data-arco-token="s:U1"] .arco-card').getAttribute('fill'),selfFill);
 await panel().locator('[data-arco-layer="neg"]').click();assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'false');
 await panel().locator('[data-arco-layer="pos"]').click();
 checks.exclusiveBullyingLayersAndHalos=true;
 await panel().locator('[data-arco-mutual]').check();assert.deepEqual(await positions(),initial);await panel().locator('[data-arco-mutual]').uncheck();
 await panel().locator('[data-arco-outside]').uncheck();assert.deepEqual(await positions(),initial);assert.equal(await panel().locator('.arco-room').count(),0);await panel().locator('[data-arco-outside]').check();
 await panel().locator('[data-arco-token="s:U1"]').click();assert.equal(await panel().locator('[data-arco-picker]').inputValue(),'s:U1');
 await panel().locator('[data-arco-token="s:U1"]').click();assert.equal(await panel().locator('[data-arco-picker]').inputValue(),'');
 await panel().locator('[data-arco-token="s:U1"]').focus();await page.keyboard.press('Enter');assert.equal(await panel().locator('[data-arco-picker]').inputValue(),'s:U1');await page.keyboard.press(' ');assert.equal(await panel().locator('[data-arco-picker]').inputValue(),'');
 await panel().locator('[data-arco-picker]').selectOption('s:U2');assert.equal(await panel().locator('[data-arco-token="s:U2"].is-selected').count(),1);
 assert.ok(await panel().locator('.arco-mentions li').count()>0);await page.screenshot({path:path.join(out,'coordinador-red.png'),fullPage:true});
 await panel().locator('[data-arco-title] [data-arco-person-open="U2"]').click();await page.locator('.student-reference-grid').waitFor();assert.equal(await page.locator('#student').inputValue(),'U2');await network();
 await panel().locator('[data-arco-picker]').selectOption('s:U2');await panel().locator('.arco-mentions [data-arco-person-open="U1"]').first().click();await page.locator('.student-reference-grid').waitFor();assert.equal(await page.locator('#student').inputValue(),'U1');await network();
 assert.equal(await panel().locator('[data-arco-outside]').isChecked(),true,'Returning from a profile preserves the other-class toggle');
 await panel().locator('[data-arco-picker]').selectOption('s:U2');await panel().locator('.arco-mentions [data-arco-person-open="HIDDENB1"]').first().click();await page.locator('.student-reference-grid').waitFor();assert.equal(await page.locator('#student').inputValue(),'HIDDENB1');assert.equal(await page.locator('#group').inputValue(),'B');await network();await page.locator('#group').selectOption('A');
 checks.personButtonsAndAuthorizedExternalStudent=true;
 await panel().locator('[data-arco-mode="mediation"]').click();assert.deepEqual(await positions(),initial);assert.ok(await panel().locator('[data-arco-kind="med"]').count()>0);assert.ok(await panel().locator('[data-arco-kind="medNeg"]').count()>0);
 await panel().locator('[data-arco-mode="relations"]').click();await panel().locator('[data-arco-outside]').check();await panel().locator('.arco-room').first().click();await panel().locator('[data-arco-room-hide]').click();assert.equal(await panel().locator('.arco-room').count(),0);assert.deepEqual(await positions(),initial);
 await panel().locator('[data-arco-hidden] summary').click();await panel().locator('[data-arco-restore-room]').click();assert.equal(await panel().locator('.arco-room').count(),1);
 await panel().locator('.arco-room').first().click();await panel().locator('[data-arco-room-open]').click();assert.equal(await page.locator('#group').inputValue(),'B');assert.equal(await panel().locator('.arco-student').count(),2);
 checks.selectionKeyboardAndStudentPage=true;checks.authorizedOtherRoomActions=true;checks.mediationAndStableFilters=true;
 // New protected file: opening with a changed password must fail before any results.
 await tutor(account,generated.project,'ContraseñaIncorrecta');await page.locator('#login-error').filter({hasText:/incorrectos/}).waitFor();assert.equal(await page.locator('#tab-network').count(),0);checks.wrongPasswordRejected=true;
 await tutor(account,generated.project);await network();
 assert.equal(await page.locator('#tab-center').count(),0);assert.equal(await page.locator('#admin-project').count(),0);
 assert.equal(await panel().locator('[data-arco-room-open],[data-arco-room-hide],[data-arco-restore-room]').count(),0);assert.equal(await panel().locator('[data-arco-outside]').isVisible(),false);
 assert.doesNotMatch(await panel().innerHTML(),/HIDDENB1|HIDDENB2|Teresa|Ignacio/);
 const tutorFlag=await edges('flag');assert.deepEqual(tutorFlag.filter(([from])=>from.startsWith('s:')),[['s:U1','s:U2',1],['s:U3','s:U2',1]].sort());
 assert.deepEqual(tutorFlag.filter(([from])=>!from.startsWith('s:')).map(([,to,count])=>[to,count]),[['s:U2',1]]);
 assert.equal(await panel().getByText('Fuera del aula',{exact:true}).count(),1);
 await panel().locator('[data-arco-picker]').selectOption('s:U2');
 await panel().locator('[data-arco-title] [data-arco-person-open="U2"]').click();await page.locator('.student-reference-grid').waitFor();assert.equal(await page.locator('#student').inputValue(),'U2');await network();
 const protectedSession=await P.open(bytes,account.username,account.password);
 for(const row of protectedSession.data.students)for(const field of ['relaciones_red','bullying_red','mediacion_red'])assert.ok((row[field]||[]).every(link=>localIds.has(link.id)));
 checks.tutorScopeAndNewLinks=true;checks.anonymousOutsideWithoutIdentities=true;
 const tutorPositions=await positions();
 await panel().locator('[data-arco-picker]').selectOption('s:U2');
 for(const width of [390,320]){
  await page.setViewportSize({width,height:900});assert.deepEqual(await positions(),tutorPositions);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(await panel().locator('.arco-scroll').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'The network adapts to mobile before pressing Adjust');
  assert.ok(await panel().locator('.arco-scroll').evaluate(e=>e.scrollHeight<=e.clientHeight+1),'The network also fits vertically on mobile');
  await panel().locator('[data-arco-zoom="fit"]').click();assert.deepEqual(await positions(),tutorPositions);assert.ok(await panel().locator('.arco-scroll').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  assert.equal(await panel().locator('[data-arco-title] [data-arco-person-open="U2"]').isVisible(),true);
  assert.match(await panel().locator('[data-arco-detail]').innerText(),/2 de su aula · 1 de fuera del aula/);
  assert.ok(await panel().locator('[data-arco-detail]').evaluate(el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;}),'The selected-person detail must fit on mobile');
  await page.screenshot({path:path.join(out,'tutor-'+width+'.png'),fullPage:true});
  await panel().locator('[data-arco-zoom="in"]').click();assert.deepEqual(await positions(),tutorPositions);
  assert.ok(await panel().locator('.arco-scroll').evaluate(e=>e.scrollWidth>e.clientWidth),'Zoom still enlarges the network');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Zoom stays inside the network');
  await panel().locator('[data-arco-zoom="out"]').click();
 }
 checks.mobileWidths=[390,320];checks.selectedMobileDetailFits=true;checks.zoomAndResizeKeepPositions=true;
 // A broader encrypted grant does not reveal other classrooms in this tutor drawing.
 const broader=await P.build({data,center:'Centro 9900',accounts:[{username:'orientacion',coordinatorUsername:'coordinacion-local',password:'clave-ficticia de pruebas'},{...account,accountType:'classroom',allowed:P.classes(data).map(c=>c.key)}]});
 const broaderFile=path.join(out,'tutor-dos-aulas.pbis');await fs.writeFile(broaderFile,broader.text);
 await tutor(account,broaderFile);await network();assert.equal(await page.locator('#group').inputValue(),'A');
 assert.equal(await panel().locator('.arco-student').count(),4);assert.doesNotMatch(await panel().innerHTML(),/HIDDENB1|HIDDENB2|Teresa|Ignacio|2\.º ESO · B/);
 assert.equal(await panel().locator('[data-arco-outside]').isVisible(),false);assert.equal(await panel().locator('[data-arco-room-open],[data-arco-room-hide]').count(),0);
 await panel().evaluate(el=>{const b=document.createElement('button');b.dataset.arcoPersonOpen='HIDDENB1';el.append(b);b.click();b.remove();});
 assert.equal(await page.locator('#group').inputValue(),'A');assert.equal(await panel().count(),1,'Tutor navigation must refuse even an injected foreign-class person button');
 checks.broaderTutorGrantStillUsesCurrentClass=true;
 // Legacy payload uses the same documented format without the new optional links.
 const legacy=structuredClone(data);for(const row of legacy.students){delete row.bullying_red;delete row.mediacion_red;}
 const legacyAccounts=[{username:'orientacion',coordinatorUsername:'coordinacion-local',password:'clave-ficticia de pruebas'},...generated.accounts.map(a=>({...a,accountType:'classroom',allowed:[...P.classes(data)].filter(c=>a.username.endsWith(c.group)).map(c=>c.key)}))];
 const historical=await P.build({data:legacy,center:'Centro 9900',accounts:legacyAccounts}),legacyFile=path.join(out,'red-anterior.pbis');await fs.writeFile(legacyFile,historical.text);
 const oldOpened=await P.open(historical.text,account.username,account.password);assert.ok(oldOpened.data.students.every(s=>!Object.hasOwn(s,'bullying_red')&&!Object.hasOwn(s,'mediacion_red')));assert.deepEqual(oldOpened.data.students.map(s=>s.ID).sort(),[...localIds].sort());
 await page.setViewportSize({width:1440,height:1000});await tutor(account,legacyFile);await network();
 assert.equal(await panel().locator('[data-arco-layer="flag"]').isDisabled(),false);assert.equal(await panel().locator('[data-arco-layer="flag"]').getAttribute('aria-pressed'),'true');
 assert.equal(await panel().locator('[data-arco-kind="flag"],[data-arco-kind="pos"],[data-arco-kind="neg"]').count(),0);assert.ok(await panel().locator('[data-arco-ring="flag"]').count()>0);
 await panel().locator('[data-arco-picker]').selectOption('s:U2');assert.match(await panel().locator('[data-arco-notice]').innerText(),/no contiene quién/);assert.match(await panel().locator('[data-arco-detail]').innerText(),/SÍ,\s+3 compañeros/);
 assert.doesNotMatch(await panel().innerHTML(),/HIDDENB1|HIDDENB2|Teresa|Ignacio/);await page.screenshot({path:path.join(out,'tutor-archivo-anterior.png'),fullPage:true});
 await panel().locator('[data-arco-layer="pos"]').click();assert.ok(await panel().locator('[data-arco-kind="pos"]').count()>0);assert.equal(await panel().locator('[data-arco-ring="flag"]').count(),0);
 checks.legacyFileAndOriginalCounts=true;
 // A fully unanswered class still receives independently known, anonymous nominations.
 // This isolated renderer fixture avoids altering either the source Excel or its encrypted project.
 const unanswered=structuredClone(data.students.find(s=>s.ID==='U4'));
 Object.assign(unanswered,{n_clase:1,amistad_recibida_n:3,rechazo_recibido_n:0,bullying_companeros_n:0,mediacion_n:0,mediacion_negativa_n:0,relaciones_red:null,bullying_red:null,mediacion_red:null});
 await page.evaluate(row=>{const A=window.PbisClassNetworkArco,fixture=document.createElement('main');fixture.innerHTML=A.view();document.body.replaceChildren(fixture);A.mount(fixture.querySelector('.arco-network'),[row],[row],{restricted:true});},unanswered);
 assert.equal(await panel().locator('[data-arco-layer="pos"]').isDisabled(),false);await panel().locator('[data-arco-layer="pos"]').click();
 assert.deepEqual(await edges('pos'),[['a:outside','s:U4',3]]);assert.equal(await panel().locator('.arco-student').count(),1);
 assert.equal(await panel().locator('[data-arco-room-open],[data-arco-room-hide],[data-arco-restore-room]').count(),0);
 await panel().locator('[data-arco-picker]').selectOption('s:U4');assert.match(await panel().locator('[data-arco-detail]').innerText(),/3\s+buenas relaciones/);
 checks.unansweredClassKeepsKnownAnonymousRelations=true;
 assert.deepEqual(checks.errors,[]);assert.deepEqual(checks.externalRequests,[]);checks.ok=true;
 console.log(JSON.stringify(checks));
}finally{await fs.writeFile(path.join(out,'verification.json'),JSON.stringify(checks,null,2));await browser.close();}
