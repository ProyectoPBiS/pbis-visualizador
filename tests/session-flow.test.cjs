'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const profiles=JSON.parse(read('data/profiles.json')),demo=JSON.parse(read('site/demo-data.json'));
const P=require('../src/protected-project.js'),A=require('../src/project-accounts.js'),C=require('../src/core.js');
// Session regressions use genuine encrypted classroom projects. Legacy profile names
// below are fixture selectors only, never credentials accepted by the application.
const projectCache=new WeakMap();
function classroomProject(data,profile){
 let cache=projectCache.get(data);if(!cache){cache=new Map();projectCache.set(data,cache);}
 if(!cache.has(profile.username))cache.set(profile.username,(async()=>{
  const joined=C.validateAndJoin(data.students,null,data.groups),center='Centro 3705';
  const row=A.plan(joined,center).find(c=>c.course===profile.course&&(profile.group?c.group.replace(/\s/g,'')===profile.group.replace(/\s/g,''):c.group==='A'));
  if(!row)throw Error('Missing classroom fixture '+profile.username);
  const accounts=A.accounts([row],true,{orientationPassword:'FRJ508'});
  const built=await P.build({data:joined,center,accounts});
  return {bytes:new TextEncoder().encode(built.text),account:accounts[1],count:row.count};
 })());return cache.get(profile.username);
}
function fixture({failSend=false,data=demo,waitForSend=null,distribution=null,protocol="https:"}={}){
 const elements=new Map(),fetches=[],navigations=[],listeners={},networkMounts=[];let tutorProject=null,opinions=[],sessionRole='tutor',demoMode=false,resets=0,feedbackTarget=null,now=Date.now(),interval,idCounter=0;
 class Clock extends Date{static now(){return now;}}
 class Element{
  constructor(id=''){this.id=id;this.value='';this.disabled=false;this.isConnected=true;this.dataset={};this.classList={add(){},remove(){},toggle(){}};this.listeners={};this.children=[];this.html='';}
  set innerHTML(value){if(this.id==='root')for(const id of [...elements.keys()])if(!['root','help','close-help'].includes(id)){elements.get(id).isConnected=false;elements.delete(id);}this.html=value;for(const [,id]of value.matchAll(/\bid="([^"]+)"/g))elements.set(id,new Element(id));if(value.includes('brand-home'))elements.set('brand',new Element('brand'));if(this.id.startsWith('sheet-'))this.value=value.match(/<option value="([^"]*)"/)?.[1]||'';}
  get innerHTML(){return this.html;}
  insertAdjacentHTML(_,value){this.html+=value;for(const [,id]of value.matchAll(/\bid="([^"]+)"/g))elements.set(id,new Element(id));}
  addEventListener(event,fn){const previous=this.listeners[event];this.listeners[event]=e=>{previous?.(e);fn(e);};}setAttribute(){}removeAttribute(){}focus(){}showModal(){}close(){}scrollIntoView(){}
  querySelectorAll(){return [];}querySelector(selector){return elements.get(selector.slice(1))||new Element();}
  closest(selector){return selector==='.usage-ack'?this:null;}
  append(child){this.children.push(child);if(child.id)elements.set(child.id,child);}after(child){this.append(child);}
  replaceChildren(){this.children=[];}remove(){this.isConnected=false;elements.delete(this.id);}cloneNode(){return new Element();}
 }
 for(const id of ['root','help','close-help'])elements.set(id,new Element(id));
 const body=new Element('body'),document={body,getElementById:id=>elements.get(id),querySelector:selector=>selector==='meta[name="pbis-distribution"]'?(distribution?{getAttribute:()=>distribution}:null):selector==='.brand-home'?elements.get('brand'):body,querySelectorAll:selector=>{
 if(selector==='.brand-home')return [elements.get('brand')].filter(Boolean);
 if(selector==='.student-link[data-student-id]')return [...(elements.get('report-content')?.innerHTML||'').matchAll(/class="student-link" data-student-id="([^"]+)"/g)].map(([,id])=>{const b=new Element('student:'+id);b.dataset.studentId=id;elements.set(b.id,b);return b;});
 return [];
},createElement:()=>new Element(),addEventListener(){}};
 const table=(name,rows)=>{const headers=[...new Set(rows.flatMap(row=>Object.keys(row)))];return {name,rows:[headers,...rows.map(row=>headers.map(h=>row[h]??null))]};};
 class Worker{postMessage(){queueMicrotask(()=>this.onmessage({data:{sheets:[table('Datos',data.students),table('Grupos',data.groups)]}}));}terminate(){}}
 const context={TextDecoder,TextEncoder,MutationObserver:class{observe(){}disconnect(){}},clearInterval(){},PbisPrivateHome:{mount(){return {show(){},destroy(){}}}},PbisAccessAudit:{create(){return {sessionId:'test-session',enqueue:()=>Promise.resolve(),pending:()=>false,dispose(){},flush(){}}}},Date:Clock,document,Worker,Blob,AbortController,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},console,setTimeout(){return 1},clearTimeout(){},setInterval(fn,ms){if(ms!==5*60*1000)interval=fn;return 1;},addEventListener(type,fn){listeners[type]=fn;},location:{hash:'',protocol,assign:url=>navigations.push(url)},PBIS_HOME:'index.html',PBIS_PROFILES:profiles,PBIS_DEMO_DATA:demo,PBIS_BATCH:{endpoint:'https://test.invalid/form'},PbisProtected:require('../src/protected-project.js'),PbisCore:require('../src/core.js'),PbisStudentNetwork:require('../src/student-network.js'),PbisClassNetwork:require('../src/class-network.js'),PbisRosterReview:require('../src/roster-review.js'),PbisConsultationUI:require('../src/consultation-ui.js'),PbisFeedbackModel:{...require('../src/feedback-model.js'),classCode:async()=> 'AULA-test',newId:()=> require('node:crypto').randomUUID()},PBIS_FEEDBACK:{version:'0.10.17',recipient:'pbis_usuario@outlook.es'},PbisLinkedFeedback:require('../src/linked-feedback.js'),PbisReviewBatch:{studentCode:async(c,id)=>'coded-'+id,create:value=>({...value,message:'batch-test'})},PbisFeedback:{reset(){resets++;opinions=[];demoMode=false},open(value){feedbackTarget=value.scope==='app'?value:value.target},startSession(_role,{demo=false}={}){sessionRole=_role;demoMode=demo},closeContext(){},sessionSnapshot:()=>({sessionCode:'00000000-0000-4000-8000-000000000001',opinions}),hasPending:()=>false,acknowledge(){opinions=[];}},fetch:async(url,options)=>{fetches.push({url,options});if(waitForSend)await waitForSend;return {ok:!failSend,status:failSend?500:200,json:async()=>({ok:!failSend})}}};
 // Browser tests exercise the real renderer; this DOM harness captures the
 // actual application callbacks to test navigation and permission boundaries.
 context.PbisClassNetworkArco={view:require('../src/class-network-arco.js').view,mount(panel,rows,contextRows,options){networkMounts.push({panel,rows,contextRows,options});}};
 context.history={state:null,replaceState(value){this.state=value;},pushState(value){this.state=value;}};
 context.PBIS_PARSER='test worker';context.window=context;for(const file of ['lazy-resources.js','usage-terms.js','comparison.js','integration.js','private-charts.js','tutor-validation.js','app.js'])vm.runInNewContext(read('src/'+file),context);
 const pop= listeners.popstate;listeners.popstate=event=>{context.history.state=event.state;pop(event);};
 let openBullyingClass;const mountBullying=context.PBISComparison.mountBullying;context.PBISComparison.mountBullying=(host,school,onClass)=>{openBullyingClass=onClass;return mountBullying(host,school,onClass);};
 let openComparisonClass;const mountComparison=context.PBISComparison.mountRows;
 context.PBISComparison.mountRows=(host,rows,onClass)=>{openComparisonClass=onClass;return mountComparison(host,rows,onClass);};
 const el=id=>elements.get(id);
 const login=async(username,password)=>{
  tutorProject=null;const p=profiles.find(p=>p.username===username);
  if(!el('choose-coordinator'))el('entry-back')?.onclick();
  el(p?.role==='tutor'?'choose-tutor':'choose-coordinator').onclick();
  if(p?.role==='tutor')tutorProject=await classroomProject(data,p);
  el('username').value=tutorProject?.account.username||username;
  el('password').value=password??tutorProject?.account.password??p?.password??'CualquierClave';el('login-terms').checked=true;
  if(tutorProject)el('tutor-project').files=[{name:'aula.pbis',size:tutorProject.bytes.length,arrayBuffer:async()=>tutorProject.bytes.buffer}];
  await el('login-form').onsubmit({preventDefault(){}});
  if(tutorProject)assert.ok(el('report-content'),'Encrypted tutor fixture must open: '+el('login-error')?.textContent);
 };
 const upload=async()=>{
  if(tutorProject)return;
  el('file-data').files=[{name:'datos.xlsx',size:100,arrayBuffer:async()=>new ArrayBuffer(1)}];await el('file-data').onchange();el('sheet-data').value='Datos';el('show-reports').onclick();
 };
 // Delivery regressions use general app feedback; linked assessments cannot leave the session.
 const addOpinion=async()=>addAppOpinion('group','group',4,'Prueba sin envío real');

 const addAppOpinion=(sheet,section,rating,comment,kind='opinion')=>{opinions.push(context.PbisFeedbackModel.makeAppOpinion({scope:'app',sessionCode:'00000000-0000-4000-8000-000000000001',role:sessionRole,sheet,section,rating,comment,kind,version:'0.10.17'}));context.PBIS_UPDATE_CLOSE?.();};
 return {el,login,upload,addOpinion,addAppOpinion,openComparisonClass:id=>openComparisonClass?.(id),openBullyingClass:id=>openBullyingClass?.(id),network:()=>networkMounts.at(-1),historyState:()=>({...context.history.state}),feedbackTarget:()=>feedbackTarget,fetches,navigations,demoMode:()=>demoMode,resets:()=>resets,listeners,tick:ms=>{now+=ms;return interval();},setFailSend:value=>{failSend=value;},setDraftCount:value=>{context.PbisFeedback.draftCount=()=>value;}};
}

test('browser back restores an authorized list but never restores a previous session',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();
 f.el('tab-roster').onclick();const saved=f.historyState(),list=f.el('report-content').innerHTML;
 f.el('tab-student').onclick();assert.notEqual(f.el('report-content').innerHTML,list);
 f.listeners.popstate({state:saved});assert.equal(f.el('report-content').innerHTML,list);
 await f.el('logout').onclick();await f.login('tutoria2eso');await f.upload();
 const current=f.el('report-content').innerHTML,currentHistory=f.historyState();f.listeners.popstate({state:saved});
 assert.equal(f.el('report-content').innerHTML,current);
 assert.notEqual(currentHistory.pbisGeneration,saved.pbisGeneration);
});
test('class network mounts its authorized scope and opens only permitted students',async()=>{
 for(const username of ['orientacion','tutoria1eso']){
  const f=fixture();await f.login(username);await f.upload();
  f.el('tab-network').onclick();const html=f.el('report-content').innerHTML;
  assert.match(html,/arco-network/);
  const mounted=f.network(),restricted=username!=='orientacion',currentCourse=restricted?'1.º ESO':'4.º Primaria';
  const expected=demo.students.filter(row=>row.Campus==='Centro 3705'&&row.Curso===currentCourse&&row.Grupo==='A');
  assert.deepEqual(mounted.rows.map(row=>row.ID).sort(),expected.map(row=>row.ID).sort());
  assert.equal(mounted.options.restricted,restricted);
  const expectedContext=restricted?expected:demo.students.filter(row=>row.Campus==='Centro 3705');
  assert.deepEqual(mounted.contextRows.map(row=>row.ID).sort(),expectedContext.map(row=>row.ID).sort());
  const foreignClass=demo.students.find(row=>row.Campus==='Centro 3705'&&row.Curso!==currentCourse),foreignCenter=demo.students.find(row=>row.Campus!=='Centro 3705');
  for(const row of [{ID:'not-in-this-class'},foreignCenter]){
   mounted.options.onStudent(row);assert.equal(f.el('report-content').innerHTML,html);
  }
  mounted.options.onStudent(foreignClass);
  if(restricted)assert.equal(f.el('report-content').innerHTML,html);
  else{
   assert.match(f.el('report-content').innerHTML,/student-brief student-reference/);
   assert.ok(f.el('filters').innerHTML.includes('value="'+C.escapeHtml(foreignClass.ID)+'" selected'),'Coordinator opens the actual same-centre student, including another classroom');
  }
  mounted.options.onStudent(mounted.rows[0]);
  assert.doesNotMatch(f.el('report-content').innerHTML,/arco-network/);
  assert.match(f.el('report-content').innerHTML,/student-brief student-reference/);
  assert.ok(f.el('filters').innerHTML.includes('value="'+C.escapeHtml(mounted.rows[0].ID)+'" selected'));
  assert.equal(f.fetches.length,0);
 }
});

test('class network room navigation rejects foreign centers and tutor classes outside the grant',async()=>{
 for(const username of ['orientacion','tutoria1eso']){
  const f=fixture();await f.login(username);await f.upload();await f.addOpinion();f.el('tab-network').onclick();
  const mounted=f.network(),html=f.el('report-content').innerHTML,filters=f.el('filters').innerHTML;
  const foreignCenter=demo.students.find(row=>row.Campus!=='Centro 3705');
  for(const row of [{ID:'not-in-this-center',Campus:'Centro 3705'},foreignCenter]){
   mounted.options.onRoom(row);assert.equal(f.el('report-content').innerHTML,html);assert.equal(f.el('filters').innerHTML,filters);
  }
  const otherClass=demo.students.find(row=>row.Campus==='Centro 3705'&&row.Curso!==mounted.rows[0].Curso);
  mounted.options.onRoom(otherClass);
  if(username==='orientacion'){
   assert.notEqual(f.network(),mounted);assert.ok(f.network().rows.some(row=>row.ID===otherClass.ID));
   assert.ok(f.network().rows.every(row=>row.Campus===otherClass.Campus&&row.Curso===otherClass.Curso&&row.Grupo===otherClass.Grupo));
  }else{
   assert.equal(f.network(),mounted);assert.equal(f.el('report-content').innerHTML,html);assert.equal(f.el('filters').innerHTML,filters);
  }
  assert.equal(f.fetches.length,0);await f.el('logout').onclick();assert.equal(f.fetches.length,0);
  await f.el('review-preview-send').onclick();assert.equal(f.fetches.length,1,'Network navigation preserves feedback until explicit confirmation');
 }
});
test('coordinator and generated classroom accounts load their exact scope and clear it before the next session',async()=>{
 const f=fixture();
 for(const p of profiles.filter(p=>!p.group)){
  await f.login(p.username);assert.equal(f.el('open-accounts'),undefined);assert.equal(f.el('accounts-dialog'),undefined);assert.equal(f.el('load-demo'),undefined);
  await f.upload();
  if(p.role==='orientador'){
   assert.match(f.el('import-status').textContent,/1512 estudiantes/);
   assert.match(f.el('filters').innerHTML,/Centro 3705/);assert.match(f.el('filters').innerHTML,/Centro 3884/);
  }else{
   assert.equal(f.el('admin-project'),undefined);assert.equal(f.el('tab-center'),undefined);
   assert.doesNotMatch(f.el('filters').innerHTML,/Centro 3884/);assert.equal(f.el('center'),undefined);
   f.el('tab-roster').onclick();
   const ids=[...f.el('report-content').innerHTML.matchAll(/<tr data-student-id="([^"]+)"/g)].map(m=>m[1]).sort();
   assert.deepEqual(ids,demo.students.filter(r=>r.Campus==='Centro 3705'&&r.Curso===p.course&&r.Grupo==='A').map(r=>r.ID).sort());
   for(const other of profiles.filter(x=>x.role==='tutor'&&x.course!==p.course))assert.ok(!f.el('filters').innerHTML.includes('>'+other.course+'</option>'));
  }
  await f.el('logout').onclick();assert.ok(f.el('choose-tutor'));assert.equal(f.el('report-content'),undefined);
 }
 assert.equal(f.fetches.length,0);
});

test('demo is independent of accounts, cannot import a file, and closing brand never sends practice feedback',async()=>{
 const f=fixture();await f.login('demo','DEMO26');await f.el('load-demo').onclick();assert.equal(f.demoMode(),true);
 assert.equal(f.el('open-accounts'),undefined);assert.equal(f.el('start-tour'),undefined);assert.equal(f.el('open-demo'),undefined);assert.equal(f.el('change-files'),undefined);
 assert.ok(f.el('tab-center'));assert.match(f.el('report-content').innerHTML,/overview-report/);
 f.el('file-data').files=[{name:'not-allowed.pbis',size:100,arrayBuffer:()=>{throw Error('Demo must never read uploaded files')}}];await f.el('file-data').onchange();
 await f.addOpinion();assert.equal(f.el('logout').textContent,'Cerrar sesión');await f.el('brand').onclick();
 assert.deepEqual(f.navigations,['index.html']);assert.equal(f.fetches.length,0);assert.equal(f.demoMode(),false);assert.ok(f.el('choose-tutor'));
 await f.login('tutoria1eso');assert.match(f.el('report-content').innerHTML,/overview-report/);
});
test('demo credentials enter directly with simulated data and no guide overlay',async()=>{
 const f=fixture();await f.login('demo','DEMO26');
 assert.equal(f.demoMode(),true);assert.match(f.el('report-content').innerHTML,/overview-report/);
 assert.equal(f.el('tour-panel'),undefined);assert.equal(f.fetches.length,0);
});

test('coordinator accepts arbitrary credentials but never displays data until the Excel is loaded',async()=>{
 const f=fixture();
 for(let i=0;i<7;i++){
  await f.login(i%2?'orientacion':'12345678Z','CualquierClave'+i);
  assert.ok(f.el('file-data'));assert.ok(f.el('admin-project'));assert.equal(f.el('open-protected'),undefined);
  assert.doesNotMatch(f.el('report-content').innerHTML,/overview-report/);
  await f.upload();assert.equal(f.el('import-error').textContent,'');assert.match(f.el('report-content').innerHTML,/Información general del colegio/);
  assert.equal(f.fetches.length,0);
  await f.el('change-access').onclick();assert.ok(f.el('choose-tutor'));assert.equal(f.el('report-content'),undefined);
 }
});

test('one demo button opens the fixture without credentials and logout sends nothing',async()=>{
 const f=fixture();assert.doesNotMatch(f.el('root').innerHTML,/DEMO26/);
 await f.el('entry-demo').onclick();assert.match(f.el('report-content').innerHTML,/overview-report/);
 assert.equal(f.el('tour-panel'),undefined);assert.match(f.el('filters').innerHTML,/value="1.º ESO" selected/);
 await f.el('logout').onclick();assert.ok(f.el('choose-tutor'));assert.equal(f.fetches.length,0);
});

test('brand waits for a confirmed batch before clearing the session and navigating home',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();await f.addOpinion();await f.el('brand').onclick();
 assert.equal(f.fetches.length,0);assert.ok(f.el('report-content'));await f.el('review-preview-send').onclick();
 assert.equal(f.fetches.length,1);assert.equal(f.fetches[0].options.method,'POST');
 assert.deepEqual(f.navigations,['index.html']);assert.ok(f.el('choose-tutor'));assert.equal(f.el('report-content'),undefined);
});
test('network cards open the related class and preserve course restrictions and feedback state',async()=>{
 const C=require('../src/core.js'),make=(id,course,group,links)=>{
  const row={...demo.students[0],ID:id,Campus:'Centro 3705',Centro:'Centro 3705',Curso:course,Grupo:group,Nombre:null,n_clase:1,n_centro:3,ambito_nominaciones:'centro',escala_indicadores:'comparativa',relaciones_red:links,bullying_red:[],mediacion_red:[],centralidad_eigenvector:null,centralidad_reportada_n:null,popularidad_reportada_n:null,mediacion_negativa_n:null};
  for(const key of [...C.SCORE_COLUMNS,...C.COUNT_COLUMNS,...Object.keys(row).filter(k=>k.startsWith('pred_')||k.includes('_clase_')&&k.endsWith('_n'))])row[key]=null;
  row.amistad_declarada_n=links.filter(x=>x.tipo==='amistad').length;row.rechazo_declarado_n=links.filter(x=>x.tipo==='rechazo').length;
  return row;
 };
 const data={students:[make('X1','1.º ESO','A',[{id:'X2',tipo:'amistad',intensidad:2}]),make('X2','2.º ESO','B',[{id:'X1',tipo:'rechazo',intensidad:1}]),make('X3','3.º ESO','C',[])],groups:[]};
 const click=(f,id)=>f.el('report-content').listeners.click({preventDefault(){},target:{closest:selector=>selector==='a[data-network-student]'?{dataset:{networkStudent:id}}:null}});
 const f=fixture({data});await f.login('orientacion');await f.upload();assert.equal(f.el('import-error').textContent,'');f.el('tab-student').onclick();await f.addOpinion();
 click(f,'X3');assert.match(f.el('filters').innerHTML,/value="X1" selected/);
 click(f,'X2');assert.match(f.el('filters').innerHTML,/value="2.º ESO" selected/);assert.match(f.el('filters').innerHTML,/value="B" selected/);assert.match(f.el('filters').innerHTML,/value="X2" selected/);assert.equal(f.fetches.length,0);
 await f.el('logout').onclick();assert.equal(f.fetches.length,0);await f.el('review-preview-send').onclick();assert.equal(f.fetches.length,1,'Opening a peer must preserve the opinion until explicit confirmation');
 const tutor=fixture({data});await tutor.login('tutoria1eso');await tutor.upload();tutor.el('tab-student').onclick();
 assert.doesNotMatch(tutor.el('report-content').innerHTML,/data-network-student="X2"/);
 click(tutor,'X2');assert.match(tutor.el('filters').innerHTML,/value="X1" selected/);assert.equal(tutor.fetches.length,0);
});
test('a failed close retains data, retries to the original home destination and offers explicit discard',async()=>{
 const f=fixture({failSend:true});await f.login('tutoria1eso');await f.upload();await f.addOpinion();await f.el('brand').onclick();
 await f.el('review-preview-send').onclick();
 assert.deepEqual(f.navigations,[]);assert.ok(f.el('report-content'));assert.match(f.el('close-status').children[0].textContent,/No se ha podido confirmar/);
 await f.el('brand').onclick();await f.el('review-preview-send').onclick();assert.equal(f.fetches.length,2);assert.equal(f.fetches[0].options.body,f.fetches[1].options.body,'Retry must preserve the exact payload, including its timestamp');assert.deepEqual(f.navigations,[]);
 const discard=f.el('close-status').children.find(child=>child.textContent==='Cerrar sin enviar');assert.ok(discard);await discard.onclick();
 assert.deepEqual(f.navigations,['index.html']);assert.equal(f.el('report-content'),undefined);
});

test('generated PDC access loads only its exact group and center and can open individual cards',async()=>{
 const data=structuredClone(demo);
 for(const r of [...data.students,...data.groups]){
  if(r.Curso==='3.º ESO'&&r.Grupo==='A')r.Grupo='PDCI';
  if(r.Curso==='4.º ESO'&&r.Grupo==='A')r.Grupo='PDC II';
 }
 for(const p of profiles.filter(p=>p.group)){
  const f=fixture({data});await f.login(p.username);await f.upload();
  assert.equal(f.el('import-details').hidden,true);
  assert.equal(f.el('open-accounts'),undefined);assert.equal(f.el('tab-center'),undefined);
  assert.match(f.el('filters').innerHTML,p.group==='PDC I'?/value="PDCI" selected/:/value="PDC II" selected/);
  assert.doesNotMatch(f.el('filters').innerHTML,/>A<\/option>|>B<\/option>|>C<\/option>/);
  assert.doesNotMatch(f.el('filters').innerHTML,/Centro 3884/);assert.equal(f.el('center'),undefined);
  f.el('tab-roster').onclick();assert.match(f.el('report-content').innerHTML,/roster-table/);
  const ids=[...f.el('report-content').innerHTML.matchAll(/<tr data-student-id="([^"]+)"/g)].map(m=>m[1]).sort();
  assert.deepEqual(ids,data.students.filter(r=>r.Campus==='Centro 3705'&&r.Curso===p.course&&r.Grupo.startsWith('PDC')).map(r=>r.ID).sort());
  f.el('tab-student').onclick();assert.match(f.el('report-content').innerHTML,/student-reference-grid/);
  await f.el('logout').onclick();assert.ok(f.el('choose-tutor'));assert.equal(f.fetches.length,0);
 }
});
test('tutor rejects mistyped credentials and legacy Excel access without falling back to coordinator',async()=>{
 const f=fixture(),project=await classroomProject(demo,profiles.find(p=>p.username==='tutoria1eso'));
 for(const [username,password,filename] of [['WRONG',project.account.password,'aula.pbis'],[project.account.username,'Wrongpass1','aula.pbis'],['tutoria1eso',profiles.find(p=>p.username==='tutoria1eso').password,'datos.xlsx']]){
  f.el('choose-tutor').onclick();f.el('username').value=username;f.el('password').value=password;f.el('login-terms').checked=true;
  f.el('tutor-project').files=[{name:filename,size:project.bytes.length,arrayBuffer:async()=>project.bytes.buffer}];
  await f.el('login-form').onsubmit({preventDefault(){}});
  assert.match(f.el('login-error').textContent,filename.endsWith('.xlsx')?/Excel no sirve/:/Usuario o contraseña incorrectos/);
  assert.equal(f.el('report-content'),undefined);assert.equal(f.el('admin-project'),undefined);
  f.el('entry-back').onclick();
 }
 assert.equal(f.fetches.length,0);
});

test('sending locks editing until the result; a failed request restores the consultation',async()=>{
 let release;const waitForSend=new Promise(resolve=>{release=resolve;});
 const f=fixture({failSend:true,waitForSend});await f.login('tutoria1eso');await f.upload();await f.addOpinion();
 await f.el('logout').onclick();const pending=f.el('review-preview-send').onclick();assert.equal(f.el('main').inert,true);
 release();await pending;assert.equal(f.el('main').inert,false);assert.ok(f.el('report-content'));
 assert.equal(f.el('logout').textContent,'Cerrar sesión');assert.match(f.el('close-status').children[0].textContent,/No se ha podido confirmar/);
});

test('confirmed submission keeps consultation open, clears only pending reviews and does not resend on logout',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();await f.addOpinion();
 await f.el('review-send-preview').onclick();assert.equal(f.fetches.length,0);
 await f.el('review-preview-send').onclick();assert.equal(f.fetches.length,1);assert.ok(f.el('report-content'));
 assert.equal(f.el('review-send-preview'),undefined);assert.equal(f.el('review-pending-state'),undefined);
 assert.match(f.el('close-status').children[0].textContent,/confirmado el registro/);
 await f.el('logout').onclick();assert.equal(f.fetches.length,1);assert.ok(f.el('choose-tutor'));
});
test('offline failure can be recovered with the same batch, followed by a distinct batch for new feedback',async()=>{
 const f=fixture({failSend:true});await f.login('tutoria1eso');await f.upload();await f.addOpinion();
 await f.el('review-send-preview').onclick();await f.el('review-preview-send').onclick();
 assert.ok(f.el('report-content'));f.setFailSend(false);
 await f.el('review-send-preview').onclick();await f.el('review-preview-send').onclick();
 assert.equal(f.fetches[0].options.body,f.fetches[1].options.body);
 await f.addOpinion();await f.el('review-send-preview').onclick();await f.el('review-preview-send').onclick();
 assert.notEqual(JSON.parse(f.fetches[1].options.body).eventId,JSON.parse(f.fetches[2].options.body).eventId);
});
test('inactivity sends pending feedback before closing; tab exit warns and demo never sends',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();await f.addOpinion();
 let prevented=false;const event={preventDefault(){prevented=true;}};f.listeners.beforeunload(event);assert.equal(prevented,true);
 await f.tick(13*60*1000+1);assert.ok(f.el('continue-session'));assert.ok(f.el('report-content'));assert.equal(f.fetches.length,0);
 f.el('continue-session').onclick();await f.tick(15*60*1000+1);assert.match(f.el('root').innerHTML,/confirmado el registro/);assert.equal(f.fetches.length,1);
 await f.login('demo','DEMO26');await f.el('load-demo').onclick();await f.addOpinion();prevented=false;f.listeners.beforeunload(event);assert.equal(prevented,false);
});

test('an inactivity send failure retains all feedback and retries the identical batch',async()=>{
 const f=fixture({failSend:true});await f.login('tutoria1eso');await f.upload();await f.addOpinion();
 await f.tick(15*60*1000+1);assert.ok(f.el('report-content'));assert.equal(f.fetches.length,1);assert.ok(f.el('review-pending-state'));
 f.setFailSend(false);await f.tick(15*60*1000+1);
 assert.equal(f.fetches.length,2);assert.equal(f.fetches[0].options.body,f.fetches[1].options.body);assert.ok(f.el('choose-tutor'));
});

test('inactivity never drops an incomplete opinion or sends it as a completed response',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();await f.addOpinion();f.setDraftCount(1);
 await f.tick(15*60*1000+1);assert.ok(f.el('report-content'));assert.ok(f.el('review-incomplete-open'));assert.equal(f.fetches.length,0);
 await f.tick(60*1000);assert.ok(f.el('report-content'));assert.equal(f.fetches.length,0);
 f.setDraftCount(0);await f.tick(60*1000);assert.equal(f.fetches.length,1);assert.ok(f.el('choose-tutor'));
});

test('one app feedback button per block without bringing back student assessments',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();
 assert.equal(f.el('tab-review'),undefined);
 for(const [tab,block] of [['group','group'],['roster','roster'],['student','roster'],['network','network']]){
  f.el('tab-'+tab).onclick();
  const html=f.el('report-content').innerHTML;
  assert.equal((html.match(/data-app-feedback=/g)||[]).length,1);
  assert.match(html,new RegExp('data-app-feedback="'+block+'"'));
 }
 f.el('tab-group').onclick();
 assert.doesNotMatch(f.el('report-content').innerHTML,/Valoración docente|data-surprise|Guardar valoraciones/);
 f.el('tab-roster').onclick();assert.doesNotMatch(f.el('report-content').innerHTML,/data-roster-confidence|data-roster-reaction|data-surprise|valoración está en el menú/);
 await f.el('logout').onclick();assert.equal(f.fetches.length,0);
});

test('three app contributions produce one confirmed close request, with no student data or PDF changes',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();
 f.el('report-content').listeners.click({target:{closest:s=>s==='button[data-app-feedback]'?{dataset:{appFeedback:'group'}}:null}});
 assert.deepEqual(JSON.parse(JSON.stringify(f.feedbackTarget())),{scope:'app',sheet:'group',section:'group'});
 f.addAppOpinion('group','wellbeing',4,'Claro');
 f.el('tab-roster').onclick();assert.match(f.el('report-content').innerHTML,/data-app-feedback="roster"/);
 f.addAppOpinion('roster','roster',null,'Quiero buscar por código','improvement');
 f.el('tab-network').onclick();f.addAppOpinion('network','network',3,'Mejorar el tamaño');
 assert.equal(f.fetches.length,0);await f.el('logout').onclick();assert.equal(f.fetches.length,0);
 assert.match(f.el('review-send-dialog').innerHTML,/único correo/);assert.doesNotMatch(f.el('review-send-dialog').innerHTML,/código de estudiante/);
 await f.el('review-preview-send').onclick();assert.equal(f.fetches.length,1);assert.ok(f.el('choose-tutor'));
 const packet=JSON.parse(f.fetches[0].options.body);assert.equal(packet.recordCount,'3');assert.equal(JSON.parse(packet.feedback_json).records.length,3);
 assert.doesNotMatch(JSON.stringify(packet),/sourceSha256|studentId|amistad_recibida|Nombre|password/);
});

test('an offline app-feedback close retains all contributions and retries the identical mail',async()=>{
 const f=fixture({failSend:true});await f.login('tutoria1eso');await f.upload();
 f.addAppOpinion('individual','cognitive',null,'La escala se ve pequeña','problem');
 await f.el('logout').onclick();await f.el('review-preview-send').onclick();assert.ok(f.el('report-content'));
 assert.match(f.el('close-status').children[0].textContent,/No se ha podido confirmar/);
 f.setFailSend(false);await f.el('close-status').children.find(child=>child.textContent==='Revisar y reintentar').onclick();await f.el('review-preview-send').onclick();
 assert.equal(f.fetches.length,2);assert.equal(f.fetches[0].options.body,f.fetches[1].options.body);assert.ok(f.el('choose-tutor'));
});
test('count navigation does not expand the selected classroom or expose the centre to tutoring',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();
 const button={dataset:{result:'bullying_two_total'}};
 f.el('report-content').listeners.click({target:{closest:selector=>selector==='button[data-result]'?button:null}});
 const html=f.el('report-content').innerHTML;
 assert.equal((html.match(/<tr data-student-id=/g)||[]).length,demo.students.filter(r=>r.Campus==='Centro 3705'&&r.Curso==='1.º ESO'&&r.Grupo==='A'&&(r.bullying_companeros_n+(r.bullying_autorreporte==='Sí'?1:0))>=2).length);
 assert.match(html,/Dos o más nominaciones registradas, incluida la propia/);
 assert.equal(f.el('tab-center'),undefined);
});

test('each bullying category opens the matching authorized list for tutoring and orientation',async()=>{
 const C=require('../src/core.js'),UI=require('../src/consultation-ui.js'),joined=C.validateAndJoin(demo.students,null,demo.groups);
 for(const username of ['tutoria1eso','orientacion']){
  const f=fixture();await f.login(username);await f.upload();
  const isCenter=username==='orientacion';
  const members=joined.students.filter(r=>r.Campus==='Centro 3705'&&(isCenter||r.Curso==='1.º ESO'&&r.Grupo==='A'));
  for(const key of UI.bullyingDistribution(members).categories.map(c=>c.key)){
   f.el(isCenter?'tab-center':'tab-group').onclick();
   const button={dataset:{result:key}};
   f.el('report-content').listeners.click({target:{closest:s=>s==='button[data-result]'?button:null}});
   const html=f.el('report-content').innerHTML;
   const shown=[...html.matchAll(/<tr data-student-id="([^"]+)"/g)].map(m=>m[1]).sort();
   assert.deepEqual(shown,UI.filter(members,key).map(r=>r.ID).sort(),username+' '+key);
   assert.match(html,isCenter?/roster-table/:/roster-table/);
  }
  assert.equal(f.fetches.length,0);
 }
});


test('student list keeps the requested indicators, distinct one/two colours and mobile labels',async()=>{
 const f=fixture();await f.login('demo','DEMO26');await f.el('load-demo').onclick();f.el('tab-roster').onclick();
 const html=f.el('report-content').innerHTML;
 assert.match(html,/Nominaciones recibidas de bullying/);assert.doesNotMatch(html,/data-roster-sort="bullying_out"/);assert.match(html,/roster-cell-label/);assert.match(html,/roster-sort-select/);
 assert.match(html,/class-value tone-single[^>]*>1</);assert.match(html,/class-value tone-danger[^>]*>[2-9]</);
 assert.match(html,/No respondió/);assert.doesNotMatch(html,/data-surprise/);
});

test('centre result lists identify every classroom and offer scoped search, without duplicating it in classroom lists',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();f.el('tab-center').onclick();
 const button={dataset:{result:'bullying_two_total'}};
 f.el('report-content').listeners.click({target:{closest:selector=>selector==='button[data-result]'?button:null}});
 const centerHtml=f.el('report-content').innerHTML;
 assert.match(centerHtml,/roster-table/);assert.match(centerHtml,/id="roster-search"/);
 assert.doesNotMatch(f.el('filters').innerHTML,/id="course"|id="group"/);
 assert.match(centerHtml,/class="roster-class">4.º Primaria · Aula A/);
 assert.match(centerHtml,/class="roster-class">2.º Bachillerato · Aula C/);
 assert.equal((centerHtml.match(/class="roster-class"/g)||[]).length,(centerHtml.match(/<tr data-student-id=/g)||[]).length);
 f.el('center').onchange({target:{value:'Centro 3884'}});
 assert.match(f.el('report-content').innerHTML,/roster-table/);assert.match(f.el('report-content').innerHTML,/Centro 3884/);
 assert.doesNotMatch(f.el('filters').innerHTML,/id="course"|id="group"/);
 f.el('tab-roster').onclick();assert.doesNotMatch(f.el('report-content').innerHTML,/class="roster-class"/);
 assert.equal(f.fetches.length,0);
});


test('all five displayed categories open exact, disjoint lists in every demo classroom and centre',async()=>{
 const C=require('../src/core.js'),joined=C.validateAndJoin(demo.students,null,demo.groups),before=JSON.stringify(demo);
 const keys=['bullying_none','bullying_one_peer','bullying_self_only','bullying_multiple_peers','bullying_self_and_peers'];
 // Independent expected membership, checked against the rendered counts and actual click handlers.
 const expected=rows=>{
  const groups=Object.fromEntries(keys.map(key=>[key,[]]));
  for(const r of rows){
   const self=r.respondio!=='No'&&r.bullying_autorreporte==='Sí',peers=r.bullying_companeros_n??0;
   let i;if(self)i=peers>0?4:2;else i=peers>=2?3:peers===1?1:0;
   groups[keys[i]].push(r.ID);
  }
  return groups;
 };
 const f=fixture();await f.login('orientacion');await f.upload();const evidence=[];
 const verify=(rows,scope)=>{
  const report=f.el('report-content').innerHTML,buckets=expected(rows),counts={},allIds=[];
  assert.doesNotMatch(report,/asignar categoría|bullying_unclassified/);
  for(const key of keys){
   const number=report.match(new RegExp('data-result="'+key+'"[^>]*><strong>([0-9]+)</strong>'));
   assert.ok(number,'Missing category button '+key);counts[key]=Number(number[1]);
   assert.equal(counts[key],buckets[key].length,scope+' '+key+' display');
   const button={dataset:{result:key}};
   f.el('report-content').listeners.click({target:{closest:s=>s==='button[data-result]'?button:null}});
   const html=f.el('report-content').innerHTML,ids=[...html.matchAll(/<tr data-student-id="([^"]+)"/g)].map(m=>m[1]);
   assert.deepEqual(ids.slice().sort(),buckets[key].slice().sort(),scope+' '+key+' membership');
   assert.equal(ids.length,counts[key]);assert.match(html,scope==='center'?/roster-table/:/roster-table/);
   assert.match(html,/<input id="roster-search"[^>]*value=""/,'The category opens unfiltered');
   allIds.push(...ids);f.el('clear-result').onclick();
   assert.match(f.el('report-content').innerHTML,scope==='center'?/Información general del colegio/:/overview-report/);
  }
  assert.equal(new Set(allIds).size,rows.length);assert.deepEqual(allIds.sort(),rows.map(r=>r.ID).sort());
  assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),rows.length);
  evidence.push({scope,center:rows[0].Campus,course:scope==='group'?rows[0].Curso:null,classroom:scope==='group'?rows[0].Grupo:null,total:rows.length,counts,listsChecked:5,idsMatch:true});
 };
 for(const center of [...new Set(joined.students.map(r=>r.Campus))]){
  f.el('tab-center').onclick();f.el('center').onchange({target:{value:center}});
  const members=joined.students.filter(r=>r.Campus===center);verify(members,'center');
  for(const group of joined.groups.filter(g=>g.Campus===center)){
   f.el('tab-group').onclick();f.el('course').onchange({target:{value:group.Curso}});f.el('group').onchange({target:{value:group.Grupo}});
   verify(members.filter(r=>r.Curso===group.Curso&&r.Grupo===group.Grupo),'group');
  }
 }
 assert.equal(evidence.length,56);assert.equal(evidence.reduce((n,r)=>n+r.listsChecked,0),280);assert.equal(f.fetches.length,0);assert.equal(JSON.stringify(demo),before);
 const output={centers:2,classrooms:54,listsChecked:280,allPassed:true,syntheticDataOnly:true,results:evidence};
 if(process.env.PBIS_CATEGORY_AUDIT==='1')fs.writeFileSync(path.join(root,'test-results/relaunch/category-navigation-audit.json'),JSON.stringify(output,null,2));
});


test('nonempty one-peer and self-only lists work alongside missing self-reports in class and centre',async()=>{
 const data=structuredClone(demo);data.groups=[];
 const rows=data.students.filter(r=>r.Campus==='Centro 3705'&&r.Curso==='1.º ESO'&&r.Grupo==='A');
 const targets=rows.filter(r=>r.respondio!=='No').slice(0,5);
 const cases=[['No',0,'bullying_none'],['No',1,'bullying_one_peer'],['Sí',0,'bullying_self_only'],['No',2,'bullying_multiple_peers'],['Sí',1,'bullying_self_and_peers']];
 targets.forEach((r,i)=>Object.assign(r,{bullying_autorreporte:cases[i][0],bullying_companeros_n:cases[i][1]}));
 const absent=rows.find(r=>r.respondio==='No');absent.bullying_companeros_n=1;
 const f=fixture({data});await f.login('orientacion');await f.upload();assert.equal(f.el('import-error').textContent,'');
 f.el('tab-group').onclick();
 f.el('course').onchange({target:{value:'1.º ESO'}});f.el('group').onchange({target:{value:'A'}});
 for(const scope of ['group','center'])for(let i=0;i<cases.length;i++){
  f.el('tab-'+scope).onclick();const key=cases[i][2],report=f.el('report-content').innerHTML;
  const count=Number(report.match(new RegExp('data-result="'+key+'"[^>]*><strong>([0-9]+)</strong>'))[1]);assert.ok(count>0);
  const button={dataset:{result:key}};f.el('report-content').listeners.click({target:{closest:s=>s==='button[data-result]'?button:null}});
  const html=f.el('report-content').innerHTML,ids=[...html.matchAll(/<tr data-student-id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,count);assert.ok(ids.includes(targets[i].ID));
  for(let j=0;j<targets.length;j++)assert.equal(ids.includes(targets[j].ID),i===j);
  assert.equal(ids.includes(absent.ID),key==='bullying_one_peer','Nonresponse plus one peer is 1 (C)');
 }
 assert.equal(absent.bullying_autorreporte,null);assert.equal(absent.respondio,'No');assert.equal(f.fetches.length,0);
});


test('individual previous and next fully update the selected student within the authorized classroom',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();f.el('tab-student').onclick();
 const selected=()=>f.el('filters').innerHTML.match(/<select id="student">[\s\S]*?value="([^"]+)" selected/)?.[1];
 const first=selected();assert.ok(first);
 const initial=f.el('report-content').innerHTML;
 f.el('next-student').onclick();const next=selected();assert.ok(next);assert.notEqual(next,first);
 assert.notEqual(f.el('report-content').innerHTML,initial);assert.ok(f.el('report-content').innerHTML.includes(require('../src/core.js').displayName(demo.students.find(r=>r.ID===next).Nombre)));
 assert.ok(!f.el('report-content').innerHTML.includes('student-network-details'));assert.doesNotMatch(f.el('report-content').innerHTML,/<details[^>]*\bopen\b/);
 const current=demo.students.find(r=>r.ID===next),original=demo.students.find(r=>r.ID===first);
 assert.equal(current.Campus,original.Campus);assert.equal(current.Curso,original.Curso);assert.equal(current.Grupo,original.Grupo);
 f.el('previous-student').onclick();assert.equal(selected(),first);assert.equal(f.el('report-content').innerHTML,initial);
 assert.equal(f.fetches.length,0);
});


test('downloads use the packaged universal ZIP only for the unified website',()=>{
 const normal=fixture(),unified=fixture({distribution:'universal'}),local=fixture({distribution:'universal',protocol:'file:'});
 for(const f of [normal,unified,local])f.el('choose-coordinator').onclick();
 assert.match(normal.el('root').innerHTML,/downloads\/PBIS-Windows.zip/);
 assert.match(unified.el('root').innerHTML,/downloads\/PBIS.zip/);
 assert.doesNotMatch(unified.el('root').innerHTML,/downloads\/PBIS-Windows.zip/);
 assert.match(local.el('root').innerHTML,/https:\/\/proyectopbis.github.io\/pbis-visualizador\/downloads\/PBIS-Windows.zip/);
});

test('absence justifications are absent and app feedback contains no pupil data',async()=>{
 const f=fixture();await f.login('tutoria1eso');await f.upload();f.el('tab-roster').onclick();
 assert.match(f.el('report-content').innerHTML,/NO HA REALIZADO EL TEST/);
 assert.doesNotMatch(f.el('report-content').innerHTML,/data-roster-reason|non-participation-report/);
 f.addAppOpinion('roster','roster',null,'La lista se entiende bien');
 await f.el('logout').onclick();assert.equal(f.fetches.length,0);
 await f.el('review-preview-send').onclick();assert.equal(f.fetches.length,1);assert.ok(f.el('choose-tutor'));
 const payload=JSON.parse(f.fetches[0].options.body),bundle=JSON.parse(payload.feedback_json);
 assert.equal(bundle.schemaVersion,'pbis.app-feedback.v1');assert.equal(payload.recordCount,'1');
 assert.equal(bundle.records[0].comment,'La lista se entiende bien');
 assert.doesNotMatch(payload.feedback_json,/studentId|nonParticipation|sourceSha256|"Nombre"|password|bullying_companeros_n/);
});

test('PDF buttons expose only the current class, centre or individual report',async()=>{
 const tutor=fixture();await tutor.login('tutoria1eso');await tutor.upload();
 assert.match(tutor.el('report-content').innerHTML,/Descargar Informe PDF General de la Clase/);
 assert.doesNotMatch(tutor.el('report-content').innerHTML,/export-pdf-students|Descargar Informe PDF Por Alumno/);
 tutor.el('tab-student').onclick();assert.match(tutor.el('report-content').innerHTML,/id="export-pdf"/);
 const orientador=fixture();await orientador.login('orientacion');await orientador.upload();
 assert.match(orientador.el('report-content').innerHTML,/Descargar Informe PDF del Colegio/);
 assert.doesNotMatch(orientador.el('report-content').innerHTML,/export-pdf-students|Descargar Informe PDF Por Alumno/);
});


test('class comparison opens the exact selected school and restores it on Back, without changing ordinary defaults',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();
 const schoolHistory=f.historyState();
 f.el('center').onchange({target:{value:'Centro 3884'}});
 f.openComparisonClass(JSON.stringify(['Centro 3705','2.º Bachillerato','C']));assert.equal(f.network(),undefined,'A tile cannot open another school');
 f.openComparisonClass(JSON.stringify(['Centro 3884','2.º Bachillerato','C']));
 assert.ok(f.network().rows.length);assert.ok(f.network().rows.every(r=>r.Campus==='Centro 3884'&&r.Curso==='2.º Bachillerato'&&r.Grupo==='C'));
 assert.equal(f.network().options.initialRelations,true);assert.equal(f.network().options.restricted,false);
 const networkHistory=f.historyState();f.network().options.onStudent(f.network().rows[0]);f.el('back-to-roster').onclick();assert.equal(f.network().options.initialRelations,true);
 f.listeners.popstate({state:schoolHistory});assert.match(f.el('filters').innerHTML,/value="Centro 3884" selected/);assert.match(f.el('report-content').innerHTML,/Información general del colegio/);
 f.listeners.popstate({state:networkHistory});assert.equal(f.network().options.initialRelations,true);assert.ok(f.network().rows.every(r=>r.Campus==='Centro 3884'&&r.Grupo==='C'));
 f.el('tab-network').onclick();assert.equal(f.network().options.initialRelations,false);
 f.el('tab-center').onclick();f.openComparisonClass(JSON.stringify(['Centro 3884','1.º ESO','A']));assert.equal(f.network().options.initialRelations,true);
 f.el('tab-group').onclick();f.el('open-current-network').onclick();assert.equal(f.network().options.initialRelations,false);
 assert.equal(f.fetches.length,0);
});


test('current history snapshot follows class filters and restores both Back and Forward',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();f.el('tab-roster').onclick();
 const listState=f.historyState();f.el('course').onchange({target:{value:'2.º ESO'}});f.el('group').onchange({target:{value:'C'}});
 const list=f.el('report-content').innerHTML;
 f.el('tab-student').onclick();const studentState=f.historyState();f.el('next-student').onclick();const pupil=f.el('report-content').innerHTML;
 f.listeners.popstate({state:listState});assert.equal(f.el('report-content').innerHTML,list);assert.match(f.el('filters').innerHTML,/value="2.º ESO" selected/);assert.match(f.el('filters').innerHTML,/value="C" selected/);
 f.listeners.popstate({state:studentState});assert.equal(f.el('report-content').innerHTML,pupil);
});

test('network exploration returns to its source class even after a coordinator opens another class pupil',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();f.el('tab-network').onclick();
 const mounted=f.network(),source=mounted.rows[0],saved={mode:'relations',relations:['neg'],mediation:['med'],chosen:source.ID,outside:true,hidden:[],mutual:false,zoom:1.5,scrollLeft:10,scrollTop:20};
 mounted.options.onStateChange(saved);const history=f.historyState();
 const external=demo.students.find(r=>r.Campus===source.Campus&&r.Curso!==source.Curso);
 mounted.options.onStudent(external);f.el('back-to-roster').onclick();assert.deepEqual(f.network().options.initialState,saved);assert.equal(f.network().rows[0].Curso,source.Curso);
 f.listeners.popstate({state:history});assert.deepEqual(f.network().options.initialState,saved);
 f.network().options.onStudent(external);f.el('tab-network').onclick();assert.deepEqual(f.network().options.initialState,saved);assert.equal(f.network().rows[0].Curso,source.Curso);
 f.el('course').onchange({target:{value:external.Curso}});assert.equal(f.network().options.initialState,null);
 await f.upload();f.el('tab-network').onclick();assert.equal(f.network().options.initialState,null);
});

test('next and previous follow only the filtered roster in its displayed order',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();f.el('tab-group').onclick();f.el('course').onchange({target:{value:'1.º ESO'}});f.el('group').onchange({target:{value:'A'}});
 const button={dataset:{result:'bullying_multiple_peers'}};f.el('report-content').listeners.click({target:{closest:s=>s==='button[data-result]'?button:null}});
 const list=f.el('report-content').innerHTML,ids=[...list.matchAll(/<tr data-student-id="([^"]+)"/g)].map(m=>m[1]);assert.ok(ids.length>1);
 f.el('student:'+ids[0]).onclick();
 const selected=()=>f.el('filters').innerHTML.match(/<select id="student">[\s\S]*?value="([^"]+)" selected/)?.[1];
 assert.equal(selected(),ids[0]);f.el('next-student').onclick();assert.equal(selected(),ids[1]);f.el('previous-student').onclick();assert.equal(selected(),ids[0]);f.el('previous-student').onclick();assert.equal(selected(),ids.at(-1));
 f.el('back-to-roster').onclick();assert.equal(f.el('report-content').innerHTML,list);
});

test('bullying class shortcut opens only its school with victim nominations as initial layer',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();f.el('center').onchange({target:{value:'Centro 3884'}});
 f.openBullyingClass(JSON.stringify(['Centro 3705','1.º ESO','A']));assert.equal(f.network(),undefined);
 f.openBullyingClass(JSON.stringify(['Centro 3884','1.º ESO','A']));assert.equal(f.network().options.initialRelations,false);assert.equal(f.network().options.initialState,null);assert.ok(f.network().rows.every(r=>r.Campus==='Centro 3884'&&r.Curso==='1.º ESO'&&r.Grupo==='A'));
 assert.equal(f.fetches.length,0);
});


test('history from an earlier file cannot navigate the replacement dataset',async()=>{
 const f=fixture();await f.login('orientacion');await f.upload();const oldFile=f.historyState();
 await f.upload();f.el('tab-roster').onclick();const current=f.el('report-content').innerHTML;
 assert.notEqual(f.historyState().pbisDataVersion,oldFile.pbisDataVersion);
 f.listeners.popstate({state:oldFile});assert.equal(f.el('report-content').innerHTML,current);
});
