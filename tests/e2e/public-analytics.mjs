// Exercise the actual built pages under the public URLs without contacting Google.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const root=new URL('../../site/',import.meta.url);
const base='https://proyectopbis.github.io/pbis-visualizador/';
const loader='https://www.googletagmanager.com/gtag/js?id=G-Q0CJPXP9XK';
const button='#analytics-accept',decline='#analytics-reject',options='#analytics-settings';
const browser=await chromium.launch({
  headless:true,proxy:{server:'http://127.0.0.1:1'},
  executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)
});
const ctx=await browser.newContext({viewport:{width:1366,height:845}});
ctx.setDefaultTimeout(5000);
const thirdParty=[],errors=[],hits=[];
let blocked=false;
ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
await ctx.route('**/*',async r=>{
  const request=r.request(),url=request.url();
  if(url===loader){
    thirdParty.push(url);
    assert.equal(request.headers().referer,undefined);
    if(blocked)return r.abort();
    return r.fulfill({contentType:'text/javascript',body:`
      const config=dataLayer.find(a=>a[0]==='config')[2];
      for(const name of ['pbis_ga','pbis_ga_Q0CJPXP9XK']){
        document.cookie=name+'=synthetic; Secure; Path='+config.cookie_path;
      }
      let queuedClick;
      window.addEventListener('pagehide',()=>{
        if(queuedClick)console.log('TEST_EVENT:'+queuedClick);
        queuedClick=null;
      });
      const record=a=>{
        if(a[0]==='event'){
          if(a[1].startsWith('clic_'))queuedClick=a[1];
          else console.log('TEST_EVENT:'+a[1]);
        }
      };
      dataLayer.forEach(record);
      const push=dataLayer.push.bind(dataLayer);
      dataLayer.push=a=>{record(a);return push(a)};
      window.fakeTagReady=true;
    `});
  }
  const origin=[base,'https://pbis.es/'].find(home=>url.startsWith(home));
  if(!origin){thirdParty.push(url);return r.abort();}
  const path=new URL(url).pathname.slice(new URL(origin).pathname.length);
  const local=new URL(!path||path.endsWith('/')?path+'index.html':path,root);
  if(!local.href.startsWith(root.href))return r.abort();
  return r.fulfill({body:await fs.readFile(local),contentType:({
    html:'text/html; charset=utf-8',js:'application/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',json:'application/json'
  })[local.pathname.split('.').pop()]});
});
try{
  const p=await ctx.newPage();
  p.on('console',m=>{if(m.text().startsWith('TEST_EVENT:'))hits.push(m.text().slice(11));});
  const noTag=async()=>assert.equal(await p.locator('iframe[src*="medicion"]').count(),0);
  async function checkViewer(){
    await noTag();
    assert.equal(await p.locator('script[src*="analytics"],script[src*="googletagmanager"]').count(),0);
    assert.deepEqual(await p.evaluate(()=>[typeof window.gtag,typeof window.dataLayer,typeof window.startMeasurement]),['undefined','undefined','undefined']);
    assert.ok(!(await ctx.cookies(p.url())).some(c=>c.name.startsWith('pbis_ga')));
  }
  for(const size of [320,390,1366]){
    await p.setViewportSize({width:size,height:820});
    await p.goto(base);
    const buttons=await p.locator('.cookie-actions button').evaluateAll(nodes=>nodes.map(el=>[el.offsetWidth,el.offsetHeight,getComputedStyle(el).backgroundColor]));
    assert.equal(buttons.length,2);
    assert.deepEqual(buttons[0],buttons[1]);
    assert.ok(buttons[0][1]>=44);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.locator('.cookie [data-modal="cookies"]').click();
  await p.locator('#cookies[open] [data-close]').click();
  await p.locator(decline).click();
  await p.reload();
  await noTag();
  assert.ok(await p.locator('#analytics-choice').isHidden());
  assert.deepEqual(thirdParty,[]);
  assert.deepEqual(await ctx.cookies(),[]);
  await p.goto(base+'?secret_example=mail#secret_example',{referer:'https://example.org/secret_example'});
  await p.locator('#contForm [name=nombre]').fill('secret_example');
  await p.locator(options).click();
  await p.locator(button).click();
  const child=p.frameLocator('iframe[src*="medicion"]');
  await child.locator('script[src]').waitFor({state:'attached'});
  await p.waitForFunction(()=>document.querySelector('iframe').contentWindow.fakeTagReady);
  const commands=await p.evaluate(()=>document.querySelector('iframe').contentWindow.dataLayer.map(a=>[...a]));
  assert.equal(await p.evaluate(()=>typeof window.dataLayer),'undefined');
  assert.doesNotMatch(JSON.stringify(commands),/secret_example/);
  const config=commands.find(a=>a[0]==='config')[2];
  assert.equal(config.allow_google_signals,false);
  assert.equal(config.allow_ad_personalization_signals,false);
  assert.equal(config.page_location,'https://pbis.es/');
  assert.equal(config.page_referrer,'');
  assert.equal(config.send_page_view,false);
  assert.equal(config.cookie_path,'/pbis-visualizador/medicion/');
  assert.deepEqual(thirdParty,[loader]);
  assert.deepEqual(hits,['page_view']);
  await p.locator('.nav-left a[href="#contacto"]').click();
  await p.waitForURL(/#contacto$/);
  await p.evaluate(()=>document.dispatchEvent(new Event('pbis-contact-accepted')));
  assert.deepEqual(hits,['page_view']);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(document.querySelector('iframe').contentWindow.dataLayer)),/secret_example/);
  assert.equal((await ctx.cookies()).length,2);
  assert.equal((await ctx.cookies(base+'PBIS.html')).length,0);
  await p.locator(options).click();
  await p.locator(decline).click();
  await noTag();
  await p.evaluate(()=>document.dispatchEvent(new Event('pbis-contact-accepted')));
  assert.equal(hits.length,1);
  assert.deepEqual(await ctx.cookies(),[]);
  await p.locator(options).click();
  await p.locator(button).click();
  await p.waitForFunction(()=>document.querySelector('iframe')?.contentDocument.cookie.includes('pbis_ga='));
  const before=thirdParty.length;
  await p.locator('a.private-access').click();
  await p.waitForURL(base+'acceso/');
  assert.equal(hits.at(-1),'clic_area_privada');
  await checkViewer();
  await p.goto(base+'DEMO.html');
  await checkViewer();
  await p.goto(base+'medicion/index.html');
  assert.equal(await p.evaluate(()=>typeof window.startMeasurement),'undefined');
  assert.equal(thirdParty.length,before);
  await p.goto(base);
  await p.waitForFunction(()=>document.querySelector('iframe')?.contentWindow.fakeTagReady);
  await p.locator('.hero-cta a').click();
  await p.waitForURL(base+'demo/');
  assert.equal(hits.at(-1),'clic_demo');
  await checkViewer();
  // Consent on the main domain must never start analytics in the viewer.
  const home='https://pbis.es/';
  await p.goto(home);
  await p.locator(button).click();
  await p.waitForFunction(()=>document.querySelector('iframe')?.contentWindow.fakeTagReady);
  const initial=thirdParty.length;
  for(const target of ['PBIS.html','DEMO.html#demo']){
    await p.goto(home+target);
    await checkViewer();
    assert.equal(thirdParty.length,initial);
  }
  await p.goto('https://pbis.es/#pruebas');
  await p.locator('#analytics-test:visible').waitFor();
  await noTag();
  // Test the final landing URL independently. The tab's test flag is per origin.
  await p.goto(base+'#pruebas');
  await p.locator('#analytics-test:visible').waitFor();
  await p.goto(base+'#contacto');
  await p.reload();
  await noTag();
  assert.equal(thirdParty.length,initial);
  const next=await ctx.newPage();
  await next.goto(base);
  await next.locator('iframe[src*="medicion"]').waitFor({state:'attached'});
  await next.goto(base+'#pruebas');
  await next.locator('#analytics-test:visible').waitFor();
  assert.equal(await next.locator('iframe').count(),0);
  blocked=true;
  const fresh=await ctx.newPage();
  await fresh.goto(base);
  await fresh.locator('a.private-access').click();
  await fresh.waitForURL(base+'acceso/');
  assert.ok(thirdParty.every(url=>url===loader));
  assert.deepEqual(errors,[]);
  console.log('OK: consent, scope, withdrawal, mobile, test mode, clicks, blocked tag and viewer isolation.');
}finally{await browser.close();}
