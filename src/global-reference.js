/* Public aggregate reference only. Never receives files, accounts or credentials. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PbisGlobalReference=factory();})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const ENDPOINT='https://report.pbis.es/global-reference.json';
const METHODS=Object.freeze({bullying_self_completed:'self-among-completed-v1',bullying_two_total:'two-including-self-max15-peers-v1'});
const LIMIT=32768;
const integer=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000000;
function exactKeys(value,keys){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));}
function validate(input){
 if(!exactKeys(input,['schema','version','generatedAt','scope','schools','registered','completed','metrics'])||input.schema!=='pbis-global-reference'||input.version!==1||input.scope!=='all-participating-schools')throw Error('Referencia global no válida.');
 if(typeof input.generatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(input.generatedAt)||!Number.isFinite(Date.parse(input.generatedAt)))throw Error('Fecha de referencia no válida.');
 if(![input.schools,input.registered,input.completed].every(integer)||input.completed>input.registered||input.schools>input.registered||!exactKeys(input.metrics,Object.keys(METHODS)))throw Error('Base de referencia no válida.');
 const metrics={};
 for(const [key,method] of Object.entries(METHODS)){
  const metric=input.metrics[key],base=key==='bullying_self_completed'?input.completed:input.registered;
  if(!exactKeys(metric,['count','denominator','method'])||metric.method!==method||![metric.count,metric.denominator].every(integer)||metric.denominator!==base||metric.count>base)throw Error('Indicador global no válido.');
  metrics[key]=Object.freeze({count:metric.count,denominator:base,method});
 }
 return Object.freeze({schema:input.schema,version:1,generatedAt:input.generatedAt,scope:input.scope,schools:input.schools,registered:input.registered,completed:input.completed,metrics:Object.freeze(metrics)});
}
function endpoint(location){
 if(!location||!['https:','http:'].includes(location.protocol))return null;
 // Only the loopback preview reads a locally generated aggregate.
 if(location.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(location.hostname))return location.origin+'/global-reference.json';
 return ENDPOINT;
}
async function boundedText(response){
 if(Number(response.headers?.get('content-length'))>LIMIT)throw Error('Referencia demasiado grande.');
 if(!response.body?.getReader){const text=await response.text();if(text.length>LIMIT)throw Error('Referencia demasiado grande.');return text;}
 const reader=response.body.getReader(),decoder=new TextDecoder();let text='',size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();throw Error('Referencia demasiado grande.');}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 finally{reader.releaseLock();}
}
function createClient({location=globalThis.location,fetchImpl=globalThis.fetch,onChange=()=>{},timeoutMs=5000}={}){
 let state=Object.freeze({status:'idle',reference:null}),pending=null,controller=null,disposed=false;
 const url=endpoint(location);
 function update(status,reference=null){if(disposed)return;state=Object.freeze({status,reference});onChange(state);}
 function start(){
  if(disposed||pending||state.status!=='idle')return pending||Promise.resolve(state);
  if(!url||typeof fetchImpl!=='function'){update('offline');return Promise.resolve(state);}
  controller=new AbortController();update('loading');
  pending=(async()=>{
   const timer=setTimeout(()=>controller.abort(),timeoutMs);
   try{
    const response=await fetchImpl(url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal});
    if(!response.ok||response.redirected||!/^application\/json(?:;|$)/i.test(response.headers?.get('content-type')||''))throw Error('Referencia no disponible.');
    update('ready',validate(JSON.parse(await boundedText(response))));
   }catch{update('unavailable');}finally{clearTimeout(timer);}
   return state;
  })();
  return pending;
 }
 return Object.freeze({start,snapshot:()=>state,dispose(){disposed=true;controller?.abort();}});
}
// A disposable projection for the centre headline only. Never write these
// counts back into the dataset, individual reports, networks or .pbis files.
function headlineRows(rows){
 if(!Array.isArray(rows))return [];
 const centres=new Map(),projected=new Map();
 for(const row of rows){const centre=row.Campus||row.Centro;if(!centres.has(centre))centres.set(centre,[]);centres.get(centre).push(row);}
 for(const members of centres.values()){
  if(members.every(row=>row.bullying_filtro_max_otros===15))continue;
  const byId=new Map(members.map(row=>[row.ID,row]));
  const complete=byId.size===members.length&&members.every(row=>{
   if(row.n_centro!==members.length||row.ambito_nominaciones!=='centro'||row.bullying_filtro_max_otros!=null||!Object.hasOwn(row,'bullying_red'))return false;
   if(row.bullying_red===null)return row.bullying_declarado_n==null&&row.bullying_autorreporte==null;
   if(!Array.isArray(row.bullying_red))return false;
   const ids=row.bullying_red.map(link=>link?.id),peers=ids.filter(id=>id!==row.ID);
   return ids.every(id=>byId.has(id))&&new Set(ids).size===ids.length&&row.bullying_declarado_n===peers.length&&row.bullying_autorreporte===(ids.includes(row.ID)?'Sí':'No');
  });
  if(!complete)continue;
  const answered=members.filter(row=>Array.isArray(row.bullying_red)),eligible=answered.filter(row=>row.bullying_declarado_n<=15),incoming=new Map(members.map(row=>[row.ID,0]));
  for(const row of eligible)for(const link of row.bullying_red)if(link.id!==row.ID)incoming.set(link.id,incoming.get(link.id)+1);
  for(const row of members)projected.set(row,{...row,bullying_companeros_n:answered.length?incoming.get(row.ID):null,bullying_filtro_max_otros:15,bullying_filtro_excluidos_n:answered.length-eligible.length,bullying_filtro_admitidos_n:eligible.length});
 }
 return rows.map(row=>projected.get(row)||row);
}
function compatibleRows(key,rows){
 if(!Array.isArray(rows)||!rows.length)return false;
 if(!rows.every(row=>row.n_centro===rows.length))return false;
 if(key==='bullying_self_completed')return rows.some(row=>row.respondio==='Sí');
 if(key!=='bullying_two_total')return false;
 // Only compare data calculated with the same rule as the published report.
 // Only the centre headline uses the projection of complete original ballots.
 return rows.every(row=>row.bullying_filtro_max_otros===15&&integer(row.bullying_filtro_excluidos_n)&&
  Number.isInteger(row.bullying_companeros_n)&&row.bullying_companeros_n>=0&&row.bullying_companeros_n<rows.length);
}
function comparison(key,local,rows,state,{demo=false}={}){
 const global=state?.status==='ready'?state.reference?.metrics[key]:null;
 const globalPercent=global?.denominator>0?100*global.count/global.denominator:null;
 const result={globalPercent,tone:'neutral',message:'Referencia global no disponible.'};
 if(state?.status==='idle'||state?.status==='loading')return {...result,message:'Consultando la referencia global…'};
 if(state?.status==='offline')return {...result,message:'Referencia global disponible en la versión web.'};
 if(!global||globalPercent===null)return result;
 if(!local||!integer(local.count)||!integer(local.denominator)||local.denominator===0||local.count>local.denominator)return {...result,message:'Sin datos suficientes para comparar.'};
 if(!demo&&!compatibleRows(key,rows))return {...result,message:'Este archivo no permite una comparación equivalente.'};
 const ownRounded=Math.round(1000*local.count/local.denominator),globalRounded=Math.round(1000*global.count/global.denominator);
 if(ownRounded===globalRounded)return {...result,message:'Tu colegio registra el mismo porcentaje mostrado que el global PBiS.'};
 const lower=ownRounded<globalRounded,indicator=key==='bullying_self_completed'?'autorreportes':'alumnos con dos o más nominaciones';
 return {...result,tone:lower?'lower':'higher',message:`Tu colegio registra un porcentaje de ${indicator} ${lower?'inferior':'superior'} al global PBiS.`};
}
function demoReference(rows,highlights){
 return validate({schema:'pbis-global-reference',version:1,generatedAt:'2026-12-11T00:00:00Z',scope:'all-participating-schools',schools:new Set(rows.map(row=>row.Campus||row.Centro)).size,registered:rows.length,completed:rows.filter(row=>row.respondio==='Sí').length,
  metrics:Object.fromEntries(Object.entries(METHODS).map(([key,method])=>[key,{count:highlights[key].count,denominator:highlights[key].denominator,method}]))});
}
return Object.freeze({ENDPOINT,METHODS,validate,endpoint,createClient,headlineRows,compatibleRows,comparison,demoReference});
});
