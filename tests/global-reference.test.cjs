'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../src/global-reference.js');
const fixture=()=>({schema:'pbis-global-reference',version:1,generatedAt:'2026-12-11T10:00:00Z',scope:'all-participating-schools',schools:12,registered:1000,completed:800,metrics:{bullying_self_completed:{count:80,denominator:800,method:R.METHODS.bullying_self_completed},bullying_two_total:{count:200,denominator:1000,method:R.METHODS.bullying_two_total}}});
const rows=()=>Array.from({length:10},(_,i)=>({ID:String(i),respondio:i<8?'Sí':'No',bullying_autorreporte:i===0?'Sí':'No',bullying_companeros_n:i===0?2:0,n_centro:10,bullying_filtro_max_otros:15,bullying_filtro_excluidos_n:0}));
const state=()=>({status:'ready',reference:R.validate(fixture())});
const location={protocol:'https:',hostname:'pbis.es',origin:'https://pbis.es'};
const response=(payload=fixture())=>new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json; charset=utf-8'}});

test('public schema rejects private fields, incompatible methods and invalid numerators/bases',()=>{
 const input=fixture(),copy=structuredClone(input),parsed=R.validate(input);
 assert.deepEqual(input,copy);assert.equal(parsed.metrics.bullying_two_total.count,200);assert.ok(Object.isFrozen(parsed.metrics.bullying_two_total));
 for(const change of [x=>x.username='private',x=>x.students=[],x=>x.metrics.bullying_two_total.names=[],x=>x.version=2,x=>x.scope='remaining-schools',x=>x.metrics.bullying_two_total.method='two-including-self-all-nominations-v1',x=>x.metrics.bullying_self_completed.denominator=1000,x=>x.metrics.bullying_two_total.count=1001,x=>x.metrics.bullying_two_total.count=-1,x=>x.completed=1001,x=>x.schools=1001,x=>x.registered='1000',x=>x.generatedAt='<script>',x=>x.metrics.bullying_self_completed.count=1.5]){const bad=fixture();change(bad);assert.throws(()=>R.validate(bad));}
});
test('comparison keeps existing counts and separates self and peers, completed and registered',()=>{
 const members=rows(),before=structuredClone(members),UI=require('../src/consultation-ui.js'),h=UI.bullyingHighlights(members);
 assert.deepEqual(h.bullying_self_completed,{count:1,denominator:8,percent:12.5});
 assert.deepEqual(h.bullying_two_total,{count:1,denominator:10,percent:10});
 assert.equal(R.comparison('bullying_self_completed',h.bullying_self_completed,members,state()).tone,'higher');
 assert.equal(R.comparison('bullying_two_total',h.bullying_two_total,members,state()).tone,'lower');
 assert.deepEqual(members,before);
});
test('max15 data with exclusions is comparable; unknown criteria and partial centres remain neutral',()=>{
 const current=rows(),local={count:1,denominator:10};
 assert.equal(R.comparison('bullying_two_total',local,current,state()).tone,'lower');
 assert.equal(R.comparison('bullying_two_total',local,current.map(r=>({...r,bullying_filtro_excluidos_n:2})),state()).tone,'lower');
 for(const bad of [current.map(r=>({...r,bullying_filtro_max_otros:null})),current.map(({bullying_filtro_max_otros,...r})=>r),current.map(r=>({...r,n_centro:11})),current.slice(0,9),current.map(r=>({...r,bullying_companeros_n:null})),current.map(r=>({...r,bullying_filtro_max_otros:undefined}))])assert.equal(R.comparison('bullying_two_total',local,bad,state()).tone,'neutral');
 // The unrelated filter does not invalidate self-report.
 assert.equal(R.comparison('bullying_self_completed',{count:0,denominator:8},current.map(r=>({...r,bullying_filtro_excluidos_n:2})),state()).tone,'lower');
 assert.equal(R.comparison('bullying_self_completed',{count:0,denominator:1},current.slice(0,1),state()).tone,'neutral');
});
test('zero is not missing; equal displayed percentages never show a directional colour',()=>{
 const members=rows(),key='bullying_two_total';
 assert.equal(R.comparison(key,{count:0,denominator:10},members,state()).tone,'lower');
 for(const local of [{count:0,denominator:0},{count:null,denominator:10},{count:11,denominator:10}])assert.equal(R.comparison(key,local,members,state()).tone,'neutral');
 assert.equal(R.comparison(key,{count:2,denominator:10},members,state()).tone,'neutral');
 assert.equal(R.comparison(key,{count:2001,denominator:10000},members,state()).tone,'neutral');
 const empty=fixture();empty.schools=empty.registered=empty.completed=0;for(const m of Object.values(empty.metrics))m.count=m.denominator=0;
 const result=R.comparison(key,{count:0,denominator:10},members,{status:'ready',reference:R.validate(empty)});assert.equal(result.tone,'neutral');assert.equal(result.globalPercent,null);
 for(const status of ['idle','loading','unavailable','offline']){const result=R.comparison(key,{count:0,denominator:10},members,{status});assert.equal(result.tone,'neutral');assert.equal(result.globalPercent,null);}
});
test('demo reference is derived only from synthetic rows and never changes them',()=>{
 const members=rows().map((r,i)=>({...r,Campus:i<5?'Ficticio A':'Ficticio B'})),before=structuredClone(members),UI=require('../src/consultation-ui.js');
 const reference=R.demoReference(members,UI.bullyingHighlights(members));
 assert.equal(reference.schools,2);assert.equal(reference.registered,10);assert.equal(reference.completed,8);assert.equal(reference.metrics.bullying_two_total.count,1);assert.deepEqual(members,before);
 assert.ok(!JSON.stringify(reference).includes('Ficticio'));
});
test('fetch is one fixed GET with no body, credentials, referer or identifiers; refresh is on a new client',async()=>{
 const requests=[],changes=[];
 const fetchImpl=async(url,options)=>{requests.push({url,options});return response();};
 const client=R.createClient({location,fetchImpl,onChange:s=>changes.push(s.status)});
 await Promise.all([client.start(),client.start()]);await client.start();assert.equal(requests.length,1);
 const {url,options}=requests[0];assert.equal(url,R.ENDPOINT);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.body,undefined);assert.equal(options.headers,undefined);
 assert.deepEqual(changes,['loading','ready']);assert.equal(client.snapshot().reference.registered,1000);
 await R.createClient({location,fetchImpl}).start();assert.equal(requests.length,2);
});
test('offline never requests a reference; only loopback uses a local public aggregate',async()=>{
 let called=false;const client=R.createClient({location:{protocol:'file:'},fetchImpl:()=>{called=true;}});await client.start();assert.equal(client.snapshot().status,'offline');assert.equal(called,false);
 assert.equal(R.endpoint({protocol:'http:',hostname:'127.0.0.1',origin:'http://127.0.0.1:8898'}),'http://127.0.0.1:8898/global-reference.json');
 assert.equal(R.endpoint({protocol:'https:',hostname:'untrusted.example',origin:'https://untrusted.example'}),R.ENDPOINT);
});
test('bad responses, oversized payloads, wrong content type and errors fail without affecting local results',async()=>{
 for(const fetchImpl of [async()=>new Response('no',{status:404}),async()=>new Response(JSON.stringify(fixture()),{headers:{'Content-Type':'text/html'}}),async()=>new Response(' '.repeat(40000),{headers:{'Content-Type':'application/json'}}),async()=>response({...fixture(),username:'private'}),async()=>{throw Error('offline');}]){
  const client=R.createClient({location,fetchImpl});await client.start();assert.equal(client.snapshot().status,'unavailable');assert.equal(client.snapshot().reference,null);
 }
});
test('closing a session drops late responses; a fresh session cannot inherit their callbacks',async()=>{
 let resolve;const changes=[];const client=R.createClient({location,fetchImpl:()=>new Promise(r=>resolve=r),onChange:s=>changes.push(s.status)});
 const pending=client.start();client.dispose();resolve(response());await pending;assert.deepEqual(changes,['loading']);assert.equal(client.snapshot().reference,null);
});
test('request timeout fails quietly without inventing zero',async()=>{
 const client=R.createClient({location,timeoutMs:10,fetchImpl:(_,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))});
 await client.start();assert.equal(client.snapshot().status,'unavailable');assert.equal(client.snapshot().reference,null);
});
