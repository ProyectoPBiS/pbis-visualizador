/* This file is embedded only in the downloadable HTML documents. */
(function(){
 'use strict';
 const current='__PBIS_VERSION__';
 const base='https://proyectopbis.github.io/pbis-visualizador/downloads/';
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
  const timer=setTimeout(()=>c.abort(),8000);
  label.textContent='Consultando la versión publicada…';
  try{
   const r=await fetch(base+'manifest.json',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:c.signal});
   if(!r.ok||Number(r.headers.get('content-length'))>65536)throw Error();
   const body=await r.text();if(body.length>65536)throw Error();
   const m=JSON.parse(body),remote=parse(m.version),local=parse(current);
   if(!remote||!local||!Array.isArray(m.files))throw Error();
   const zip=m.files.find(f=>f?.name==='PBIS-Universal.zip'&&/^[a-f0-9]{64}$/.test(f.sha256)&&Number.isSafeInteger(f.size)&&f.size>0);
   if(!zip)throw Error();
   if(c!==checking)return;
   const diff=remote.findIndex((n,i)=>n!==local[i]);
   if(diff>=0&&remote[diff]>local[diff]){
    label.textContent='Disponible PBiS '+m.version+'. Descarga el ZIP universal y extráelo en otra carpeta. Conserva tus proyectos.';
    link.href=base+'PBIS-Universal.zip';link.hidden=false;
   }else label.textContent='PBiS '+current+' · No hay una versión más reciente.';
  }catch{if(c===checking)label.textContent='No se pudo comprobar la versión. Puedes seguir trabajando sin conexión.';}
  finally{clearTimeout(timer);if(c===checking){checking=null;find.disabled=false;find.textContent='Volver a comprobar';}}
 };
 window.addEventListener('pagehide',cancel);
})();
