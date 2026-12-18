import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {generateProject} from './classroom-helpers.mjs';
const require=createRequire(import.meta.url),X=require('../../vendor/xlsx.full.min.js'),W=require('../../src/raw-wave1.js'),C=require('../../src/core.js'),P=require('../../src/protected-project.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),out=path.join(root,'test-results/mediator-duplicates');
await fs.mkdir(out,{recursive:true});
const stamp='2026-12-09 10:00:00 -> ',courses=['1º ESO','2º ESO','3º ESO','4º ESO','5º PRIMARIA','6º PRIMARIA'];
// Synthetic data only: twenty distinct choices, each duplicated in one response.
const rows=Array.from({length:21},(_,i)=>({'Usuario Id':'U'+i,'Alumno Id':'A'+i,Estudio:'9900',Curso:courses[i%6],Grupo:'A',start:stamp,end:stamp,redes1:stamp+'Nadie',redes2:null,beliefs1:stamp+'Nadie',beliefs2:null,carrera1:null,carrera2:null,emilia1:null,emilia2:null,library1:null,library2:null,general:stamp+'Siempre',fun:stamp+'Siempre',alone:stamp+'Nunca',bullying:stamp+'Nadie',mediador:stamp+'Nadie'}));
const choices=rows.slice(1).map((row,i)=>row['Usuario Id']+' ('+(i<10?'Buena':'Mala')+' mediación)');
rows[0].mediador=stamp+choices.join(' | ');
// Both questionnaire variants can repeat the same peers in a different order.
const relationships=['redes1','redes2'].map((field,index)=>{
 const peers=rows.filter((_,i)=>i!==index).map((row,i)=>row['Usuario Id']+' ('+['Buena','Muy buena','Mala','Muy mala'][i%4]+' relación)');
 rows[index].redes1=null;
 rows[index][field]=stamp+peers.join(' | ');
 return {index,field,peers};
});
const clean=W.convert(rows),expected=C.validateAndJoin(clean.students,null,clean.groups);
rows[0].mediador=stamp+[...choices,...choices].join(' | ');
for(const {index,field,peers} of relationships)rows[index][field]=stamp+[...peers,...peers.toReversed()].join(' | ');
function payload(data){const book=X.utils.book_new();X.utils.book_append_sheet(book,X.utils.json_to_sheet(data),'Users');return {name:'mediacion-sintetica.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(X.write(book,{type:'buffer',bookType:'xlsx'}))};}
const input=payload(rows),before=Buffer.from(input.buffer);
const browser=await chromium.launch({headless:true,executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
const page=await browser.newPage({acceptDownloads:true}),errors=[],external=[];page.setDefaultTimeout(20000);
page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',route=>{if(route.request().url().startsWith('file:'))return route.continue();external.push(route.request().url());return route.abort();});
try{
 await page.goto(pathToFileURL(path.join(root,'release/PBIS.html')).href);
 await page.locator('#choose-coordinator').click();await page.locator('#username').fill('coordinacion-prueba');await page.locator('#password').fill('clave-sintetica');await page.locator('#login-terms').check();await page.locator('#login-form button[type=submit]').click();
 await page.locator('#coordinator-admin').click();await page.locator('#admin-file').setInputFiles(input);
 await page.locator('#admin-source-status').filter({hasText:'21 estudiantes preparados · 6 aulas.'}).waitFor();
 assert.equal(await page.locator('[name=allowed]:checked').count(),6);
 assert.equal(await page.locator('#admin-status').textContent(),'');
 const generated=await generateProject(page,out,'sintetico','clave-sintetica');
 const bytes=await fs.readFile(generated.project),opened=await P.open(bytes,'coordinacion-prueba','clave-sintetica',{coordinator:true});
 assert.deepEqual(opened.data.students,expected.students);assert.deepEqual(opened.data.groups,expected.groups);
 assert.equal(generated.accounts.length,6);
 for(const teacher of generated.accounts){
  const session=await P.open(bytes,teacher.username,teacher.password);
  assert.equal(session.grant.role,'tutor');assert.equal(new Set(session.data.students.map(r=>P.classKey(r))).size,1);
  for(const row of session.data.students){const original=expected.students.find(r=>r.ID===row.ID);assert.equal(row.mediacion_n,original.mediacion_n);assert.equal(row.mediacion_negativa_n,original.mediacion_negativa_n);}
 }
 assert.deepEqual(input.buffer,before);
 await page.locator('.protected-dialog [data-close]').click();await page.locator('#coordinator-results').click();
 await page.evaluate(()=>{const original=window.PbisWave1;window.PbisWave1={...original,convert(...args){const result=original.convert(...args);window.__mediatorDirectResult=structuredClone(result);return result;}};});
 await page.locator('#file-data').setInputFiles(input);await page.locator('#show-reports:not([disabled])').waitFor();await page.locator('#show-reports').click();
 await page.locator('#tab-network:not([disabled])').waitFor();
 assert.equal(await page.locator('#import-error').textContent(),'');assert.match(await page.locator('#import-status').textContent(),/21 estudiantes disponibles/);
 assert.deepEqual(await page.evaluate(()=>window.__mediatorDirectResult),clean,'Direct consultation matches the clean input in every field');
 for(const field of ['mediador','redes1','redes2']){
 const conflicting=structuredClone(rows);
 if(field==='mediador')conflicting[0].mediador=stamp+'U1 (Buena mediación) | U1 (Mala mediación)';
 else conflicting[field==='redes1'?0:1][field]=stamp+'U3 (Buena relación) | U3 (Muy buena relación)';
 await page.goto(pathToFileURL(path.join(root,'release/PBIS.html')).href);
 await page.locator('#choose-coordinator').click();await page.locator('#username').fill('coordinacion-prueba');await page.locator('#password').fill('clave-sintetica');await page.locator('#login-terms').check();await page.locator('#login-form button[type=submit]').click();await page.locator('#coordinator-results').click();
 await page.locator('#file-data').setInputFiles(payload(conflicting));await page.locator('#show-reports:not([disabled])').waitFor();await page.locator('#show-reports').click();
 await page.locator('#import-error').filter({hasText:'valoraciones diferentes'}).waitFor();assert.equal(await page.locator('#tab-network').isDisabled(),true);
 await page.locator('#admin-project').click();
 await page.locator('#admin-file').setInputFiles(payload(conflicting));await page.locator('#admin-status').filter({hasText:'valoraciones diferentes'}).waitFor();
 assert.equal(await page.locator('[name=allowed]').count(),0);assert.equal(await page.locator('#admin-build').isDisabled(),true);
 }
 // Optional local regression with a user-supplied workbook: never copied, downloaded or logged.
 if(process.env.PBIS_MEDIATOR_FILE){
  const file=process.env.PBIS_MEDIATOR_FILE,original=await fs.readFile(file);
  await page.locator('#admin-file').setInputFiles(file);await page.locator('#admin-source-status').filter({hasText:'144 estudiantes preparados · 6 aulas.'}).waitFor();
  assert.equal(await page.locator('[name=allowed]:checked').count(),6);assert.ok(original.equals(await fs.readFile(file)));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({ok:true,administrationAndDirectCoordinatorImport:true,duplicateChoicesCountOnce:true,allResultsMatchCleanInput:true,sixTutorAccesses:true,directImportMatchesCleanInput:true,conflictingRatingsRejectedInBothFlows:true,originalUnchanged:true,noExternalRequests:true,userWorkbookChecked:!!process.env.PBIS_MEDIATOR_FILE}));
}finally{await browser.close();}
