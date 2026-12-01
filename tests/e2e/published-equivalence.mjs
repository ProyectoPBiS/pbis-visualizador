// Compare the deployed version (served locally) and the candidate using synthetic data only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const require=createRequire(import.meta.url),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const baseline=path.resolve(process.env.PBIS_BASELINE||path.join(root,'../publicacion-5-11-2026-11-28'));
const old=require(path.join(baseline,'src/protected-project.js')),current=require('../../src/protected-project.js');
const data=require('../protected-fixture.cjs').data(),classes=old.classes(data);
const accounts=[{username:'orientacion',password:'FRJ508'},...classes.map((c,i)=>({username:`1ESO${i?'B':'A'}`,password:i?'Lince72Delfin':'Toro05Leon',allowed:[c.key],canExportPdf:true}))];
const out=path.join(root,'test-results/published-equivalence');await fs.mkdir(out,{recursive:true});
const oldFile=path.join(out,'published-project.pbis'),newFile=path.join(out,'candidate-project.pbis');
await fs.writeFile(oldFile,(await old.build({data,center:'Centro 4826',accounts})).text);
await fs.writeFile(newFile,(await current.build({data,center:'Centro 4826',accounts})).text);
for(const a of accounts){
 assert.deepEqual((await old.open(await fs.readFile(newFile),a.username,a.password)).data,(await current.open(await fs.readFile(newFile),a.username,a.password)).data);
 assert.deepEqual((await old.open(await fs.readFile(oldFile),a.username,a.password)).data,(await current.open(await fs.readFile(oldFile),a.username,a.password)).data);
}
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://local'),isOld=url.pathname.startsWith('/old/'),base=path.join(isOld?baseline:root,'site'),file=path.resolve(base,'.'+url.pathname.replace(/^\/(old|new)/,''));if(!file.startsWith(base+path.sep))throw Error();res.setHeader('Content-Type',file.endsWith('.json')?'application/json':file.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(await fs.readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
const errors=[],requests=[];
async function journey(version,account){
 const p=await browser.newPage({viewport:{width:1366,height:768}});p.setDefaultTimeout(20000);
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(origin))return r.continue();requests.push(r.request().url());return r.abort();});
 await p.goto(origin+'/'+version+'/PBIS.html');const tutor=account.username!=='orientacion';
 if(version==='new')await p.locator(tutor?'#choose-tutor':'#choose-coordinator').click();
 await p.locator('#username').fill(account.username);await p.locator('#password').fill(account.password);await p.locator('#login-terms').check();
 if(version==='new'&&tutor)await p.locator('#tutor-project').setInputFiles(oldFile);
 await p.locator('#login-form button[type=submit]').click();
 if(version==='new'&&!tutor)await p.locator('#coordinator-results').click();
 if(version==='old'||!tutor)await p.locator('#file-data').setInputFiles(oldFile);
 await p.locator('#tab-group:enabled').waitFor();
 const result={};
 for(const tab of [...(!tutor?['center']:[]),'group','roster','student','network']){
  if(tab==='student'){await p.locator('#tab-roster').click();await p.locator('.student-link').first().click();}else await p.locator('#tab-'+tab).click();
  result[tab]=await p.locator('#report-content').evaluate(el=>{const clone=el.cloneNode(true);clone.querySelectorAll('.roster-reference-note').forEach(n=>n.remove());return clone.textContent.replace(/\s+/g,' ').trim();});
  if(tab==='roster')result.rows=await p.locator('tr[data-student-id]').evaluateAll(es=>es.map(e=>e.dataset.studentId));
  if(tab==='network')result.edges=await p.locator('[data-class-from]').evaluateAll(es=>es.map(e=>[e.dataset.classFrom,e.dataset.classTo,e.getAttribute('stroke-width')]));
 }
 result.resultsFont=await p.locator('.main.results-mode').evaluate(el=>getComputedStyle(el).fontFamily);
 result.admin=await p.locator('#admin-project').count();result.center=await p.locator('#tab-center').count();
 await p.locator('#logout').click();await p.locator(version==='new'?'#choose-tutor':'#login-form').waitFor();assert.equal(await p.locator('#report-content').count(),0);assert.equal(await p.locator('.protected-watermark').count(),0);await p.close();return result;
}
try{
 for(const a of accounts){const before=await journey('old',a),after=await journey('new',a);assert.deepEqual(after,before,'Rendered values/scopes must match the published version for '+a.username);}
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log(JSON.stringify({ok:true,publishedAndCandidateViewsIdentical:true,roles:3,centerClassRosterStudentNetwork:true,oldAndNewEncryptedFilesInteroperable:true,noExternalRequests:true,logoutClearsResults:true}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
