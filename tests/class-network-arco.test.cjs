const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../src/class-network-arco.js');
const row=(ID,extra={})=>({ID,Nombre:'Pablo López Bueno',Campus:'Centro 1',Centro:'Centro 1',Curso:'2.º ESO',Grupo:'A',respondio:'Sí',relaciones_red:[],bullying_red:[],mediacion_red:[],bullying_autorreporte:'No',...extra});
const students=()=>[
 row('A',{relaciones_red:[{id:'B',tipo:'amistad',intensidad:2}],bullying_red:[{id:'A'},{id:'B'}],bullying_autorreporte:'Sí',mediacion_red:[{id:'A',tipo:'positiva',intensidad:2},{id:'B',tipo:'negativa',intensidad:1}]}),
 row('B',{Nombre:'Laura Martínez Díaz',relaciones_red:[{id:'A',tipo:'amistad',intensidad:1}]}),
 row('C',{Nombre:'Cristina Pérez Gómez',Grupo:'B',bullying_red:[{id:'B'}],relaciones_red:[{id:'B',tipo:'rechazo',intensidad:1}]}),
 row('D',{Nombre:'Otra Persona Oculta',Campus:'Otro centro',Centro:'Otro centro',bullying_red:[{id:'B'}]})
];
test('network adapter preserves nomination direction and excludes self arrows and other schools',()=>{
 const rows=students(),before=structuredClone(rows),n=A.model(rows.slice(0,2),rows);
 assert.deepEqual([...n.people.keys()],['A','B','C']);
 assert.deepEqual(n.edges.filter(e=>e.kind==='flag').map(e=>[e.from,e.to]),[['A','B'],['C','B']]);
 assert.ok(n.edges.filter(e=>e.kind==='pos').every(e=>e.mutual));
 assert.equal(n.students[0].label,'Pablo L. B.');assert.equal(n.external.length,1);
 assert.equal(A.scope(n).counts.get('B').flag,2);
 assert.equal(A.scope(n,{outside:false}).counts.get('B').flag,1);
 assert.equal(A.scope(n,{hidden:new Set([n.external[0].id])}).counts.get('B').flag,1);
 assert.deepEqual(rows,before);
});
test('legacy totals never generate invented arrows and old relationships use new rectangles',()=>{
 const rows=students().slice(0,2);for(const r of rows){delete r.bullying_red;delete r.mediacion_red;r.bullying_companeros_n=4;}
 const n=A.model(rows),layout=A.geometry(n),state={mode:'relations',layers:new Set(['flag','pos']),outside:true,hidden:new Set(),mutual:false,intensity:true,chosen:null};
 assert.equal(n.available.bullying,false);assert.equal(n.available.mediation,false);
 const scoped=A.scope(n),visible=A.visibleEdges(n,state,scoped),svg=A.drawing(n,layout,state,scoped,visible);
 assert.equal(visible.filter(e=>e.kind==='flag').length,0);
 assert.match(svg,/arco-ring/);assert.match(svg,/Pablo L\. B\./);assert.match(svg,/arco-card/);
 assert.doesNotMatch(svg,/López|Bueno|Martínez|Díaz|NaN|Infinity|<circle/);
});
test('filters preserve all coordinates, input and totals while limiting visible arrows',()=>{
 const rows=students(),n=A.model(rows.slice(0,2),rows),layout=A.geometry(n),before=JSON.stringify(layout.nodes),scope=A.scope(n);
 const state={mode:'relations',layers:new Set(['pos','flag','neg']),mutual:false,intensity:true,chosen:null};
 const all=A.visibleEdges(n,state,scope);state.mutual=true;const mutual=A.visibleEdges(n,state,scope);
 assert.ok(all.length>mutual.length);assert.equal(mutual.length,2);
 A.drawing(n,layout,state,scope,mutual);assert.equal(JSON.stringify(layout.nodes),before);assert.equal(scope.counts.get('B').flag,2);
});
test('historical scalar-only relationships remain available without inventing links',()=>{
 const rows=[row('A',{relaciones_red:null,amistad_recibida_n:7,rechazo_recibido_n:2})],n=A.model(rows);
 assert.equal(n.preserved.relations,false);assert.equal(n.available.relations,false);
 assert.equal(n.edges.length,0);assert.equal(n.students[0].row.amistad_recibida_n,7);
 assert.equal(n.students[0].row.rechazo_recibido_n,2);
 assert.equal(A.scope(n).counts.get('A').pos,null);
});
test('a tutor adapter never invents or emits unauthorized people, rooms or destinations',()=>{
 const rows=students().slice(0,2);rows[0].bullying_red.push({id:'C'});rows[0].relaciones_red.push({id:'C',tipo:'amistad',intensidad:1});
 const n=A.model(rows,rows);assert.equal(n.external.length,0);assert.equal(n.people.size,2);
 assert.ok(n.edges.every(e=>['A','B'].includes(e.from)&&['A','B'].includes(e.to)));
 const state={mode:'relations',layers:new Set(['pos','neg','flag']),mutual:false,intensity:true,chosen:null},s=A.scope(n);
 assert.doesNotMatch(A.drawing(n,A.geometry(n),state,s,A.visibleEdges(n,state,s)),/Cristina|Otra Persona|s:C|r:/);
});
test('labels are escaped and longer abbreviated names get wider cards',()=>{
 const n=A.model([row('A',{Nombre:'Alex López'}),row('B',{Nombre:'Maximiliano García Rodríguez Fernández'}),row('C',{Nombre:'<img src=x onerror=alert(1)> García López'})]),layout=A.geometry(n);
 const byId=new Map(layout.nodes.map(n=>[n.id,n]));assert.ok(byId.get('s:B').width>byId.get('s:A').width);
 const state={mode:'relations',layers:new Set(['pos']),mutual:false,intensity:true,chosen:null},s=A.scope(n),html=A.drawing(n,layout,state,s,[]);
 assert.doesNotMatch(html,/<img|onerror=/);assert.match(html,/&lt;img/);
});
test('excluding other classrooms does not turn a missing response into zero',()=>{
 const rows=[row('A',{bullying_red:null,mediacion_red:null,relaciones_red:null}),row('B',{bullying_red:null,mediacion_red:null,relaciones_red:null}),row('C',{Grupo:'B'})];
 const n=A.model(rows.slice(0,2),rows),s=A.scope(n,{outside:false});
 assert.deepEqual(s.known,{relations:false,bullying:false,mediation:false});
 assert.equal(s.counts.get('A').flag,null);assert.equal(s.counts.get('B').med,null);assert.equal(s.counts.get('B').pos,null);
 const state={mode:'relations',layers:new Set(['flag']),mutual:false,intensity:true,chosen:null};
 assert.match(A.drawing(n,A.geometry(n),state,s,[]),/Nominaciones como víctima: sin dato/);
 assert.equal(A.scope(n).counts.get('A').flag,0,'An observed empty answer is different from no answer');
});
test('a tutor sees one anonymous origin, never another classroom even with a wider grant',()=>{
 const rows=students().slice(0,3);
 for(const r of rows){r.ambito_nominaciones='centro';r.escala_indicadores='centro_observado_v1';r.n_clase=r.Grupo==='A'?2:1;r.bullying_companeros_n=r.ID==='B'?2:0;}
 const n=A.model(rows.slice(0,2),rows,{restricted:true}),s=A.scope(n),state={mode:'relations',layers:new Set(['flag']),mutual:false,intensity:true,chosen:null};
 assert.deepEqual([...n.people.keys()],['A','B']);assert.equal(n.external.length,0);
 assert.deepEqual(n.anonymous.map(e=>[e.from,e.to,e.kind,e.count]),[[null,'B','flag',1]]);
 assert.equal(s.counts.get('B').flag,2);
 const svg=A.drawing(n,A.geometry(n),state,s,A.visibleEdges(n,state,s));
 assert.match(svg,/Fuera del aula/);assert.doesNotMatch(svg,/Cristina|s:C|r:|Grupo/);
 assert.deepEqual(n.anonymous,A.model(rows.slice(0,2),rows.slice(0,2),{restricted:true}).anonymous,'External identities are unnecessary');
});
test('unknown, historical, incomplete or inconsistent responses do not invent an external origin',()=>{
 const initial=[row('A'),row('B',{bullying_companeros_n:1})];
 for(const r of initial)Object.assign(r,{ambito_nominaciones:'centro',escala_indicadores:'centro_observado_v1',n_clase:2});
 for(const alter of [r=>delete r[0].bullying_red,r=>r[0].bullying_red=null,r=>r[0].n_clase=3,r=>r[1].bullying_companeros_n=null,r=>r[1].bullying_companeros_n=-1]){
  const rows=structuredClone(initial);alter(rows);const n=A.model(rows,rows,{restricted:true});
  assert.equal(n.anonymous.filter(e=>e.kind==='flag').length,0);
 }
 const rows=structuredClone(initial);rows[0].bullying_red=null;rows[0].respondio='No';
 assert.equal(A.model(rows,rows,{restricted:true}).anonymous[0].count,1,'An explicit nonparticipant is not an unknown stored response');
});
test('a known classroom link never substitutes for an unknown original school total',()=>{
 const rows=[row('A',{bullying_red:[{id:'B'}]}),row('B',{bullying_companeros_n:null})];
 for(const r of rows)Object.assign(r,{ambito_nominaciones:'centro',escala_indicadores:'centro_observado_v1',n_clase:2});
 const n=A.model(rows,rows,{restricted:true}),s=A.scope(n),state={mode:'relations',layers:new Set(['flag']),mutual:false,intensity:true,chosen:null};
 assert.equal(s.counts.get('B').flag,1);
 const svg=A.drawing(n,A.geometry(n),state,s,A.visibleEdges(n,state,s));
 assert.match(svg,/Nominaciones como víctima: sin dato/);assert.doesNotMatch(svg,/Nominaciones como víctima: 1/);
});

// Small DOM surface for the real mount callbacks; browser journey tests cover
// rendered controls and navigation. All people and accounts here are fictional.
function mounted(options,run){
 const original=global.document,elements=new Map(),listeners={};
 const element=(dataset={})=>({dataset,style:{},checked:false,scrollLeft:0,scrollTop:0,listeners:{},attrs:{},
  addEventListener(type,fn){this.listeners[type]=fn;},setAttribute(key,value){this.attrs[key]=value;},remove(){this.removed=true;},
  hasAttribute(key){return Object.hasOwn(this.dataset,key.replace(/^data-/,'').replace(/-([a-z])/g,(_,s)=>s.toUpperCase()));},closest(){return this;}});
 const get=selector=>{if(!elements.has(selector))elements.set(selector,element());return elements.get(selector);};
 const modes=['relations','mediation'].map(arcoMode=>element({arcoMode})),layers=['flag','pos','neg','med','medNeg'].map(arcoLayer=>element({arcoLayer}));
 const panel={querySelector:get,querySelectorAll:s=>s==='[data-arco-mode]'?modes:s==='[data-arco-layer]'?layers:[],contains:()=>true,addEventListener(type,fn){listeners[type]=fn;}};
 global.document={activeElement:null,createElement:()=>({getContext:()=>null})};
 try{
  const rows=students(),snapshots=[],mount=A.mount(panel,rows.slice(0,2),rows,{...options,onStateChange:s=>snapshots.push(s)});
  const click=dataset=>listeners.click({target:element(dataset)});
  const change=(dataset,props)=>listeners.change({target:Object.assign(element(dataset),props)});
  return run({mount,get,click,change,snapshots,layers,modes});
 }finally{if(original===undefined)delete global.document;else global.document=original;}
}
test('network exploration survives remount with independent mode layers, selection, zoom and pan',()=>{
 const snapshot=mounted({},({mount,get,click,change,snapshots})=>{
  click({arcoLayer:'neg'});change({arcoOutside:''},{checked:true});change({arcoMutual:''},{checked:true});
  click({arcoMode:'mediation'});click({arcoLayer:'medNeg'});click({arcoMode:'relations'});
  change({arcoPicker:''},{value:'s:B'});click({arcoZoom:'in'});click({arcoZoom:'in'});
  const scroll=get('.arco-scroll');scroll.scrollLeft=150;scroll.scrollTop=42;scroll.listeners.scroll();
  const saved=mount.getState();assert.deepEqual(saved,snapshots.at(-1));
  assert.deepEqual(saved,{mode:'relations',relations:['neg'],mediation:['med'],chosen:'s:B',outside:true,hidden:[],mutual:true,zoom:1.5,scrollLeft:150,scrollTop:42});
  return saved;
 });
 mounted({initialState:JSON.parse(JSON.stringify(snapshot))},({mount,get,layers})=>{
  assert.deepEqual(mount.getState(),snapshot);
  assert.equal(get('[data-arco-outside]').checked,true);assert.equal(get('[data-arco-mutual]').checked,true);
  assert.equal(layers.find(x=>x.dataset.arcoLayer==='neg').attrs['aria-pressed'],'true');
  assert.equal(get('[data-arco-picker]').value,'s:B');
 });
});
test('hidden authorized rooms round trip, while the reset button reports its new zoom',()=>{
 const room=JSON.stringify(['Centro 1','2.º ESO','B']);
 const snapshot=mounted({},({click,change,mount,snapshots})=>{
  change({arcoOutside:''},{checked:true});click({arcoToken:'r:'+room});click({arcoRoomHide:''});click({arcoZoom:'in'});
  assert.deepEqual(mount.getState().hidden,[room]);assert.equal(mount.getState().chosen,null);
  click({arcoZoom:'fit'});assert.equal(snapshots.at(-1).zoom,1);return mount.getState();
 });
 mounted({initialState:snapshot},({mount,get})=>{assert.deepEqual(mount.getState(),snapshot);assert.match(get('[data-arco-restore]').innerHTML,/Mostrar 2.º ESO · B/);});
});
test('restoring network state cannot select outsiders or reveal other rooms to a tutor',()=>{
 const room=JSON.stringify(['Centro 1','2.º ESO','B']);
 for(const chosen of ['s:C','s:D','r:'+room,'r:unknown','a:outside'])mounted({restricted:true,initialState:{chosen,outside:true,hidden:[room],relations:['neg'],zoom:2}},({mount,get})=>{
  assert.equal(mount.getState().chosen,null);assert.equal(mount.getState().outside,false);assert.deepEqual(mount.getState().hidden,[]);
  assert.equal(get('[data-arco-outside-label]').removed,true);
  assert.doesNotMatch(get('[data-arco-drawing]').innerHTML,/Cristina|Otra Persona|s:C|r:/);
 });
 mounted({initialState:{chosen:'s:C',hidden:['unknown'],relations:['other','flag','neg'],mode:'invalid',zoom:Infinity,scrollLeft:-20,scrollTop:NaN,mutual:true}},({mount})=>{
  assert.deepEqual(mount.getState(),{mode:'relations',relations:['flag'],mediation:['med','medNeg'],chosen:null,outside:false,hidden:[],mutual:false,zoom:1,scrollLeft:0,scrollTop:0});
 });
});
test('fresh network defaults remain bullying, with the explicit relationship shortcut preserved',()=>{
 mounted({},({mount})=>assert.deepEqual(mount.getState().relations,['flag']));
 mounted({initialRelations:true},({mount})=>assert.deepEqual(mount.getState().relations,['pos','neg']));
 mounted({initialRelations:true,initialState:{relations:['neg']}},({mount})=>assert.deepEqual(mount.getState().relations,['neg']));
});
test('opening a pupil captures the latest pan and exported snapshots do not mutate the live selection',()=>{
 let opened;
 mounted({onStudent:row=>{opened=row.ID;}},({mount,get,click,snapshots})=>{
  click({arcoToken:'s:B'});get('.arco-scroll').scrollLeft=80;
  click({arcoPersonOpen:'B'});assert.equal(opened,'B');assert.equal(snapshots.at(-1).scrollLeft,80);
  const saved=mount.getState();saved.relations.push('neg');saved.hidden.push('unknown');saved.chosen='s:C';
  assert.deepEqual(mount.getState().relations,['flag']);assert.deepEqual(mount.getState().hidden,[]);assert.equal(mount.getState().chosen,'s:B');
 });
});
