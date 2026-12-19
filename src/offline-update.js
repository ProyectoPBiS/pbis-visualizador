/* This file is embedded only in the downloadable HTML documents. */
(function(){
 'use strict';
 const current='__PBIS_VERSION__';
 const sources=['https://pbis.es/downloads/','https://proyectopbis.github.io/pbis-visualizador/downloads/'];
 const panel=document.createElement('aside');
 panel.id='pbis-updates';
 panel.setAttribute('aria-label','Actualizaciones de PBiS');
 panel.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 14px;padding:8px 12px;color:#213948;background:#f7f2ec;font:normal 15px/1.45 system-ui;border-bottom:1px solid #d5dad9;text-align:center;';
 document.body.prepend(panel);
 const label=document.createElement('span');
 label.setAttribute('role','status');
 label.textContent='PBiS '+current+' · ¿Quieres comprobar si hay una versión nueva? Requiere conexión.';
 const button=(id,text)=>{
  const b=document.createElement('button');b.type='button';b.textContent=text;b.id=id;
  b.style.cssText='background:#fff;font:inherit;font-weight:600;color:#1c4352;border:1px solid #aeb9b9;border-radius:8px;padding:8px 12px;cursor:pointer;min-height:42px';
  return b;
 };
 const find=button('update-check','Comprobar ahora'),skip=button('update-skip','Seguir sin conexión');
 const link=document.createElement('a');link.textContent='Descargar actualización';link.target='_blank';link.rel='noopener noreferrer';link.hidden=true;
 link.style.cssText='font-weight:700;color:#19495e;text-decoration:underline';
 panel.append(label,find,link,skip);
 let checking;
 function cancel(){checking?.abort();checking=null;find.disabled=false;}
 skip.onclick=()=>{
  cancel();label.hidden=link.hidden=skip.hidden=true;
  find.textContent='Buscar actualizaciones';find.focus();
 };
 const parse=v=>typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v)?v.split('.').map(Number):null;
 find.onclick=async()=>{
  if(checking)return;
  label.hidden=skip.hidden=false;link.hidden=true;skip.textContent='Cerrar';
  find.disabled=true;const c=new AbortController();checking=c;
  label.textContent='Consultando la versión publicada…';
  try{
   let base,m,remote;
   const local=parse(current);
   for(const source of sources){
    if(c.signal.aborted)return;
    const attempt=new AbortController(),abort=()=>attempt.abort();
    const timer=setTimeout(abort,6000);
    c.signal.addEventListener('abort',abort,{once:true});
    try{
     const r=await fetch(source+'manifest.json',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:attempt.signal});
     if(!r.ok||Number(r.headers.get('content-length'))>65536)continue;
     const body=await r.text();if(body.length>65536)continue;
     const info=JSON.parse(body),version=parse(info?.version);
     if(!version||!Array.isArray(info.files)||!info.files.some(f=>f?.name==='PBIS-Universal.zip'&&/^[a-f0-9]{64}$/.test(f.sha256)&&Number.isSafeInteger(f.size)&&f.size>0))continue;
     base=source;m=info;remote=version;break;
    }catch{if(c.signal.aborted)return;}
    finally{clearTimeout(timer);c.signal.removeEventListener('abort',abort);}
   }
   if(!base||!local)throw Error();
   if(c!==checking)return;
   const diff=remote.findIndex((n,i)=>n!==local[i]);
   if(diff>=0&&remote[diff]>local[diff]){
    label.textContent='Disponible PBiS '+m.version+'. Descarga el ZIP universal y extráelo en otra carpeta. Conserva tus proyectos.';
    link.href=base+'PBIS-Universal.zip';link.hidden=false;
   }else label.textContent='PBiS '+current+' · No hay una versión más reciente.';
  }catch{if(c===checking)label.textContent='No se pudo comprobar la versión. Puedes seguir trabajando sin conexión.';}
  finally{if(c===checking){checking=null;find.disabled=false;find.textContent='Volver a comprobar';}}
 };
 window.addEventListener('pagehide',cancel);
})();
