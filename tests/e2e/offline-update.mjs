import {chromium} from 'playwright';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const expected='https://pbis.es/downloads/';
const fallback='https://proyectopbis.github.io/pbis-visualizador/downloads/';
const manifest=JSON.parse(await fs.readFile('site/downloads/manifest.json','utf8'));
const browser=await chromium.launch({executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
try{
 for(const name of ['PBIS.html','index.html']){
  const page=await browser.newPage({viewport:{width:360,height:800}});
  const requests=[],errors=[];
  let response=manifest,legacy=false;
  page.on('pageerror',e=>errors.push(e.name));
  page.setDefaultTimeout(7500);
  await page.route('**/*',async r=>{
    const req=r.request();
    if(req.url().startsWith('file:'))return r.continue();
    requests.push(req);
    if(req.url()!==(legacy?fallback:expected)+'manifest.json'||!response)return r.abort();
    await r.fulfill({status:200,json:response,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  const url=pathToFileURL(path.resolve('release',name)).href;
  await page.goto(url,{waitUntil:'networkidle'});
  const check=page.locator('#update-check'),skip=page.locator('#update-skip'),panel=page.locator('#pbis-updates');
  assert.match(await panel.innerText(),/¿Quieres comprobar/);
  assert.equal(requests.length,0);
  assert.ok(await panel.evaluate(el=>el.clientWidth>=el.scrollWidth-1&&el.contains(document.elementFromPoint(el.getBoundingClientRect().width/2,el.getBoundingClientRect().top+10))));
  await skip.click();
  assert.equal(requests.length,0);assert.match(await check.innerText(),/Buscar actualizaciones/);
  for(const [m,result] of [[manifest,/No hay una versión/],[{...manifest,version:'0.3.99'},/No hay una versión/],[{...manifest,version:'1.0.0'},/Disponible PBiS/],[{version:'1'},/No se pudo/],[null,/No se pudo/]]){
    response=m;const count=requests.length;
    await check.click();await panel.filter({hasText:result}).waitFor();
    assert.equal(requests.length,count+(m?.files?1:2));
    const req=requests[count];assert.equal(req.method(),'GET');assert.equal(req.url(),expected+'manifest.json');
    assert.equal(req.postData(),null);assert.ok(!req.headers().cookie&&!req.headers().referer);
    if(m?.version==='1.0.0')assert.equal(await panel.locator('a').getAttribute('href'),expected+'PBIS-Universal.zip');
    else assert.equal(await panel.locator('a').isVisible(),false);
  }
  legacy=true;response={...manifest,version:'1.0.0'};
  await check.click();await panel.filter({hasText:'Disponible PBiS'}).waitFor();
  assert.equal(requests.at(-1).url(),fallback+'manifest.json');
  assert.equal(await panel.locator('a').getAttribute('href'),fallback+'PBIS-Universal.zip');
  await skip.click();await page.reload({waitUntil:'networkidle'});
  assert.equal(requests.length,9);assert.match(await panel.innerText(),/¿Quieres comprobar/);assert.deepEqual(errors,[]);
  await page.close();
 }
 for(const file of ['index.html','PBIS.html','DEMO.html'])assert.ok(!(await fs.readFile('site/'+file,'utf8')).includes('pbis-updates'));
 console.log(JSON.stringify({ok:true,consentAtEachLoad:true,offlineFallback:true,noAutomaticNetwork:true,localCopies:2}));
}finally{await browser.close()}
