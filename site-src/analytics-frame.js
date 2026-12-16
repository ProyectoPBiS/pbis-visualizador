/* Runs in the empty measurement document only. No form fields or viewer scripts. */
(()=>{
  'use strict';
  // Even a direct visit or an embed from another screen must stay inert.
  const base=location.hostname==='proyectopbis.github.io'?'/pbis-visualizador/':'/';
  if(window.parent===window||window.parent!==window.top||location.pathname!==base+'medicion/index.html')return;
  try{
    if(parent.location.origin!==location.origin||![base,base+'index.html'].includes(parent.location.pathname))return;
  }catch{return;}
  const id='G-Q0CJPXP9XK';
  const path=location.pathname.slice(0,-'index.html'.length);
  const page={page_location:'https://pbis.es/',page_title:'PBiS',page_referrer:''};
  const config={
    ...page,cookie_domain:'none',cookie_prefix:'pbis',cookie_path:path,
    cookie_expires:180*86400,cookie_update:false,cookie_flags:'SameSite=Lax;Secure',
    allow_google_signals:false,allow_ad_personalization_signals:false,send_page_view:false
  };
  let running=false,ready=false;
  function gtag(){window.dataLayer.push(arguments);}
  window.startMeasurement=()=>{
    if(running||window===window.parent||location.search||location.hash)return;
    running=true;
    window.dataLayer=[];
    gtag('consent','default',{
      analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'
    });
    gtag('set',config);
    gtag('js',new Date());
    gtag('config',id,{...config});
    gtag('event','page_view',{...page,send_to:id});
    const loader=document.createElement('script');
    loader.async=true;
    loader.addEventListener('load',()=>{ready=true;});
    loader.referrerPolicy='no-referrer';
    loader.src='https://www.googletagmanager.com/gtag/js?id='+id;
    document.head.append(loader);
  };
  window.measureAction=name=>{
    if(!running||!ready||!['clic_demo','clic_area_privada'].includes(name))return false;
    gtag('event',name,{...page,send_to:id,transport_type:'beacon'});
    return true;
  };
  window.stopMeasurement=()=>{
    running=false;
    window['ga-disable-'+id]=true;
  };
})();
