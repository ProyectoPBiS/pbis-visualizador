import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {chromium} from 'playwright';

const root=process.cwd(),out=path.join(root,'test-results/private-layout');
await fs.mkdir(out,{recursive:true});
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local'),file=path.resolve(root,'site','.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(path.join(root,'site')+path.sep))throw Error('Outside site');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
  res.end(await fs.readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[],checks=[];
page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',route=>route.request().url().startsWith(origin)&&route.request().method()==='GET'?route.continue():route.abort());
try{
 await page.goto(origin+'/DEMO.html#demo');await page.locator('#tab-group:enabled').waitFor();await page.locator('#tab-group').click();
 for(const width of [1366,1024,768,390,320]){
  await page.setViewportSize({width,height:900});await page.locator('.overview-mediation').scrollIntoViewIfNeeded();
  const ranks=await page.locator('.overview-ranking').evaluateAll(elements=>elements.map(card=>{
   const box=card.getBoundingClientRect();
   return {text:card.textContent.trim().slice(0,40),children:[...card.querySelectorAll('li > *,small')].map(element=>{
    const r=element.getBoundingClientRect();return {text:element.textContent.trim().slice(0,60),contained:r.left>=box.left-1&&r.right<=box.right+1,font:parseFloat(getComputedStyle(element).fontSize),small:element.tagName==='SMALL'};
   })};
  }));
  assert.ok(ranks.length>0);
  for(const card of ranks)for(const item of card.children){assert.ok(item.contained,`${width}px: ${item.text} outside ${card.text}`);if(item.small)assert.ok(item.font>=12,`${width}px: secondary ranking text too small`);}
  const counts=await page.locator('.overview-count>strong').evaluateAll(elements=>elements.map(element=>({label:element.textContent,overflow:element.scrollWidth>element.clientWidth+1})));
  assert.ok(counts.every(count=>!count.overflow),`${width}px clipped count: ${JSON.stringify(counts.filter(count=>count.overflow))}`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${width}px horizontal overflow`);
  checks.push({width,rankings:ranks.length});await page.screenshot({path:path.join(out,'rankings-'+width+'.png')});
 }
 await page.goto(origin+'/PBIS.html');await page.locator('#choose-coordinator').click();
 await page.locator('#username').fill('prueba-local');await page.locator('#password').fill('solo-datos-ficticios');await page.locator('#login-terms').check();await page.locator('#login-form button[type=submit]').click();await page.locator('#coordinator-admin').click();
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});
  const close=await page.locator('.protected-heading [data-close]').evaluate(button=>{const range=document.createRange();range.selectNodeContents(button);const bounds=button.closest('.protected-heading').getBoundingClientRect(),r=button.getBoundingClientRect();return {lines:range.getClientRects().length,contained:r.right<=bounds.right&&r.left>=bounds.left};});
  assert.equal(close.lines,1);assert.equal(close.contained,true);checks.push({width,close});await page.screenshot({path:path.join(out,'admin-'+width+'.png')});
 }
 await page.goto(origin+'/');
 await page.locator('#contact-status').evaluate(element=>{element.dataset.state='success';element.textContent='Mensaje de prueba enviado correctamente.';});
 await page.locator('#contact-status').scrollIntoViewIfNeeded();
 const success=await page.locator('#contact-status').evaluate(element=>{const style=getComputedStyle(element);return {background:style.backgroundColor,color:style.color};});
 assert.equal(success.background,'rgb(224, 242, 232)');assert.equal(success.color,'rgb(23, 60, 48)');
 await page.screenshot({path:path.join(out,'contact-success-320.png')});
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(out,'verification.json'),JSON.stringify({checks,success,errors},null,2));
 console.log(JSON.stringify({ok:true,widths:[1366,1024,768,390,320],close:[390,320],contact:'Simulated display only; no form submitted',errors}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
