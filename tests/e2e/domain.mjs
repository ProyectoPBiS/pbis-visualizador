import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['tools/serve.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
let browser;
try{
 const origin=(await once(server.stdout,'data'))[0].toString().trim().split(' ').at(-1);
 const map=await (await fetch(origin+'/sitemap.xml')).text();
 const paths=[...map.matchAll(/<loc>https:\/\/pbis\.es(\/[^<]*)<\/loc>/g)].map(m=>m[1]);
 assert.equal(new Set(paths).size,8);
 assert.ok(!paths.some(p=>/acceso|PBIS\.html/i.test(p)));
 assert.match(await (await fetch(origin+'/robots.txt')).text(),/Sitemap: https:\/\/pbis.es\/sitemap.xml/);
 for(const path of [...paths,'/acceso/','/PBIS.html','/DEMO.html']){
  const r=await fetch(origin+path);assert.equal(r.status,200);
  const html=await r.text();
  const canonical=path==='/PBIS.html'?'/acceso/':path==='/DEMO.html'?'/demo/':path;
  assert.ok(html.includes('rel="canonical" href="https://pbis.es'+canonical+'"'),path);
  assert.equal(html.includes('name="robots" content="noindex'),canonical==='/acceso/',path);
 }
 const missing=await fetch(origin+'/ruta-inexistente');
 assert.equal(missing.status,404);assert.ok((await missing.text()).includes('Volver a la portada'));
 browser=await chromium.launch({executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
 const page=await browser.newPage({viewport:{width:360,height:810}});
 const errors=[],bad=[];
 page.setDefaultTimeout(13000);
 page.on('pageerror',e=>errors.push(e.name));
 page.on('response',r=>{if(r.status()>=400)bad.push(r.url())});
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await page.goto(origin+'/');
 const graph=JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())['@graph'];
 assert.equal(graph[0].funder.alternateName,'AEI');
 assert.equal(graph[1].mainEntity.length,16);
 const qs=await page.locator('.faq-q').allTextContents();
 assert.deepEqual(graph[1].mainEntity.map(q=>q.name),qs.slice(1));
 await page.locator('.hero-cta a').click();
 await page.locator('#tab-group:enabled').waitFor();
 assert.equal(new URL(page.url()).pathname,'/demo/');
 await page.locator('#tab-roster').click();
 assert.ok(await page.locator('.roster-table tbody tr').count()>0);
 await page.goto(origin+'/acceso/');
 await page.locator('#choose-tutor').click();
 assert.equal(await page.locator('.offline-access a').first().evaluate(a=>a.href),origin+'/downloads/PBIS-Windows.zip');
 for(const role of ['parser','pdf'])assert.ok(await page.evaluate(async k=>(await window.PbisResources.worker(k)).length>0,role));
 for(const path of paths.filter(p=>p.endsWith('/')&&p!=='/'&&p!=='/demo/')){
  await page.goto(origin+path);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('.start').evaluate(a=>a.href),origin+'/demo/');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 console.log('PBiS domain: canonical, 8 URLs, 16 FAQ, 404, demo, login, downloads and both workers verified.');
}finally{await browser?.close();server.kill()}
