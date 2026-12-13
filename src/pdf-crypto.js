/* PDF open-password encryption. No network or browser persistence. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(globalThis);
  else root.PbisPdfCrypto=factory(root);
})(typeof window==='undefined'?globalThis:window,function(root){
  'use strict';
  function newPassword(){
    const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return [...root.crypto.getRandomValues(new Uint8Array(25))].map(b=>chars[b&31]).join('').match(/.{5}/g).join('-');
  }
  function checkPassword(value){
    if(typeof value!=='string'||!/^[A-HJ-NP-Z2-9]{5}(-[A-HJ-NP-Z2-9]{5}){4}$/.test(value))throw Error('Genera una clave nueva para este informe.');
    return value;
  }
  function protect(bytes,password,{current=()=>true}={}){
    password=checkPassword(password);
    if(!current())return Promise.reject(Error('La consulta ha cambiado. Repite la descarga.'));
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>80*1024*1024)return Promise.reject(Error('El PDF supera el tamaño admitido. Prueba sin incluir la red.'));
    if(!(root.PBIS_PDF_CRYPTO_WORKER||root.PBIS_WORKER_ASSETS?.pdf)||!root.PbisResources||!root.Worker||!root.WebAssembly)return Promise.reject(Error('Este navegador no permite proteger el PDF. Usa una versión actual de Edge, Chrome, Firefox o Safari.'));
    return root.PbisResources.worker('pdf').then(source=>{
    if(!current())throw Error('La consulta ha cambiado. Repite la descarga.');
    return new Promise((resolve,reject)=>{
      let worker,url,timer,poll,done=false;
      const finish=(error,result)=>{
        if(done)return;done=true;clearTimeout(timer);clearInterval(poll);
        worker?.terminate();if(url)URL.revokeObjectURL(url);password='';
        if(error)reject(error);else resolve(result);
      };
      const failed=()=>finish(Error('No se ha podido cifrar el PDF. No se ha descargado ninguna copia sin proteger.'));
      try{
        url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        worker=new root.Worker(url);
        worker.onmessage=({data})=>{
          if(!current())return finish(Error('La consulta ha cambiado. Repite la descarga.'));
          if(data?.ok!==true||!(data.bytes instanceof ArrayBuffer))return failed();
          finish(null,new Blob([data.bytes],{type:'application/pdf'}));
        };
        worker.onerror=event=>{event.preventDefault();failed();};
        timer=setTimeout(failed,60000);
        poll=setInterval(()=>{if(!current())finish(Error('La consulta ha cambiado. Repite la descarga.'));},100);
        worker.postMessage({bytes,password},[bytes]);password='';
      }catch{failed();}
    });
    });
  }
  return Object.freeze({newPassword,checkPassword,protect});
});
