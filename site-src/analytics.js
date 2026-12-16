/* Public landing only. Never bundle into the viewer or the local editions. */
(()=>{
  'use strict';
  const base=location.hostname==='proyectopbis.github.io'?'/pbis-visualizador/':'/';
  const production=['https://pbis.es','https://www.pbis.es','https://proyectopbis.github.io'].includes(location.origin);
  const preview=['localhost','127.0.0.1'].includes(location.hostname);
  if(window!==window.top||(!production&&!preview)||![base,base+'index.html'].includes(location.pathname))return;

  const prompt=document.getElementById('analytics-choice');
  const settings=document.getElementById('analytics-settings');
  const badge=document.getElementById('analytics-test');
  const consentKey='pbis.analytics.choice.v1';
  const testKey='pbis.analytics.test';
  const lifetime=180*86400000;
  let testing=false,frame=null,expiryTimer=null,choice=null;
  // Keep the footer links reachable even when the visitor hasn't made a choice.
  if('ResizeObserver' in window){
    new ResizeObserver(()=>{
      document.documentElement.style.setProperty('--cookie-space',prompt.hidden?'0px':(prompt.offsetHeight+36)+'px');
    }).observe(prompt);
  }
  function preference(){
    try{
      const item=JSON.parse(localStorage.getItem(consentKey));
      if(item&&typeof item.accept==='boolean'&&item.until>Date.now()&&item.until<=Date.now()+lifetime)return item;
      if(item)localStorage.removeItem(consentKey);
    }catch{}
    return null;
  }
  function stop(){
    clearTimeout(expiryTimer);
    frame?.contentWindow?.stopMeasurement?.();
    frame?.remove();
    frame=null;
  }
  function clearCookies(){
    // Only the two cookies from the PBiS stream, never another GA property.
    for(const name of ['pbis_ga','pbis_ga_Q0CJPXP9XK']){
      document.cookie=name+'=; Path='+base+'medicion/; Max-Age=0; Secure; SameSite=Lax';
    }
  }
  function checkTest(){
    if(location.hash.toLowerCase()==='#pruebas'){
      testing=true;
      try{sessionStorage.setItem(testKey,'1');}catch{}
    }
    try{testing=testing||sessionStorage.getItem(testKey)==='1';}catch{}
    if(!testing)return false;
    stop();
    badge.hidden=false;
    prompt.hidden=settings.hidden=true;
    return true;
  }
  function sync(){
    if(checkTest())return;
    choice=preference();
    settings.hidden=false;
    prompt.hidden=!!choice;
    if(!choice?.accept){
      stop();
      return;
    }
    clearTimeout(expiryTimer);
    expiryTimer=setTimeout(sync,Math.min(2147483647,choice.until-Date.now()));
    if(frame||!production)return;
    const child=document.createElement('iframe');
    child.hidden=true;
    child.title='Medición de visitas a la portada';
    child.referrerPolicy='no-referrer';
    child.src=base+'medicion/index.html';
    child.addEventListener('load',()=>{
      if(child===frame&&!checkTest()&&preference()?.accept)child.contentWindow.startMeasurement?.();
    });
    frame=child;
    document.body.append(child);
  }
  function choose(accept){
    const fromFooter=!!choice;
    if(!accept)stop();
    try{localStorage.setItem(consentKey,JSON.stringify({accept,until:Date.now()+lifetime}));}
    catch{
      // A blocked preference must never enable tracking or prevent browsing.
      prompt.hidden=true;
      if(!accept)clearCookies();
      return;
    }
    if(!accept)clearCookies();
    sync();
    if(fromFooter)settings.focus({preventScroll:true});
  }
  settings.addEventListener('click',()=>{
    prompt.hidden=false;
    prompt.focus({preventScroll:true});
  });
  document.getElementById('analytics-accept').addEventListener('click',()=>choose(true));
  document.getElementById('analytics-reject').addEventListener('click',()=>choose(false));
  window.addEventListener('hashchange',checkTest);
  window.addEventListener('storage',e=>{if(e.key===consentKey||e.key===null)sync();});
  window.addEventListener('pageshow',e=>{if(e.persisted)sync();});
  window.addEventListener('pagehide',stop);
  // Only fixed public actions. Never forward a DOM event, URL or form values.
  function record(name){
    if(!frame||checkTest()||!preference()?.accept)return false;
    return frame.contentWindow?.measureAction?.(name);
  }
  for(const [selector,eventName] of [['.hero-cta a','clic_demo'],['a.private-access','clic_area_privada']]){
    document.querySelector(selector)?.addEventListener('click',event=>{
      if(event.defaultPrevented)return;
      const ordinary=event.button===0&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&!event.metaKey&&!event.currentTarget.target;
      // Flush only the measurement frame before navigation. Removing it here
      // can cancel a batched click. The real pagehide tears it down in stop().
      // Never delay or intercept the link, even when Google is blocked.
      if(record(eventName)&&ordinary){
        frame.contentWindow.dispatchEvent(new PageTransitionEvent('pagehide'));
      }
    });
  }
  sync();
})();
