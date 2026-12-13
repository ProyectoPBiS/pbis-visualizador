import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
import http from 'node:http';
const host='127.0.0.1';
const server=spawn(process.execPath,['tools/serve.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
let browser;
const fixture=http.createServer((req,res)=>{
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
 res.end('<!doctype html><title>Comprobación de marcos</title><iframe title="PBiS" src="'+origin+'/PBIS.html"></iframe>');
});
let origin;
try{
 origin=(await once(server.stdout,'data'))[0].toString().trim().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 fixture.listen(0,host);await once(fixture,'listening');
 for(const name of ['','index.html','DEMO.html','PBIS.html']){
  const r=await fetch(origin+'/'+name,{method:'HEAD'});
  assert.equal(r.status,200);assert.equal(r.headers.get('x-frame-options'),'DENY');
  assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 }
 browser=await chromium.launch({executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
 const page=await browser.newPage();
 const blocked=[];
 page.on('console',m=>{if(/frame-ancestors|X-Frame-Options/i.test(m.text()))blocked.push(true);});
 await page.goto(origin+'/PBIS.html');await page.locator('#choose-tutor').waitFor({timeout:5000});
 await page.goto('http://'+host+':'+fixture.address().port+'/',{waitUntil:'networkidle'});
 assert.ok(blocked.length>0);
 for(const frame of page.frames())assert.equal(await frame.locator('#choose-tutor').count(),0);
 console.log('Direct access verified. Embedding blocked on a separate local origin.');
}finally{await browser?.close();fixture.close();server.kill();}
