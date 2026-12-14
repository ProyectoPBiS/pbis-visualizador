'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const W=require('../src/raw-wave1.js'),C=require('../src/core.js'),P=require('../src/protected-project.js');
const A=require('../src/class-network-arco.js'),UI=require('../src/consultation-ui.js');
const R=require('../src/global-reference.js'),PDF=require('../src/pdf-export.js');
const stamp='2026-12-14 08:00:00 -> ';
function rawFixture(){
 const raw=Array.from({length:61},(_,i)=>({'Usuario Id':'U'+i,'Alumno Id':'A'+i,Estudio:'9001',Curso:'1º ESO',Grupo:i<21?'A':i<41?'B':'C',Nombre:'Persona '+i,Apellidos:'Ejemplo Prueba',start:stamp,end:stamp,redes1:stamp+'Nadie',redes2:null,beliefs1:stamp+'Nadie',beliefs2:null,carrera1:null,carrera2:null,emilia1:null,emilia2:null,library1:null,library2:null,general:stamp+'Siempre',fun:stamp+'Siempre',alone:stamp+'Nunca',bullying:stamp+'Nadie',mediador:stamp+'Nadie'}));
 const ballot=(i,targets)=>{raw[i].bullying=stamp+targets.map(j=>'U'+j).join(' | ');};
 ballot(0,Array.from({length:16},(_,i)=>i)); // self + 15 other people: retain.
 ballot(1,[1,...Array.from({length:17},(_,i)=>i).filter(i=>i!==1)]); // self + 16 others: headline excludes peers.
 ballot(2,Array.from({length:61},(_,i)=>i)); // self + 60 others: headline excludes peers.
 ballot(3,[0,1,2,60]);ballot(4,[60]);
 raw[1].end=null;raw[4].end=null; // Partial answers contribute nominations, not completed self base.
 for(const field of ['start','end','redes1','beliefs1','general','fun','alone','bullying','mediador'])raw[60][field]=null;
 return raw;
}
function fixture(raw=rawFixture()){const converted=W.convert(raw);return C.validateAndJoin(converted.students,null,converted.groups);}
const ids=rows=>rows.map(r=>r.ID);
const originalRecipients=[...Array.from({length:17},(_,i)=>'U'+i),'U60'];
const headlineRecipients=['U0','U1','U2','U60'];
function freeze(value){if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;}
function publicState(){return {status:'ready',reference:R.validate({schema:'pbis-global-reference',version:1,generatedAt:'2026-12-14T08:00:00Z',scope:'all-participating-schools',schools:18,registered:4911,completed:4634,metrics:{bullying_self_completed:{count:291,denominator:4634,method:R.METHODS.bullying_self_completed},bullying_two_total:{count:851,denominator:4911,method:R.METHODS.bullying_two_total}}})};}

test('only the disposable centre headline excludes 16 and 60 peers; raw and validated data retain every nomination',()=>{
 const raw=rawFixture(),sourceCopy=structuredClone(raw),data=fixture(raw),original=structuredClone(data);
 assert.deepEqual(raw,sourceCopy);
 assert.deepEqual(data.students.slice(0,3).map(r=>r.bullying_declarado_n),[15,16,60]);
 assert.deepEqual(ids(UI.filter(data.students,'bullying_two_total')),originalRecipients);
 assert.ok(data.students.every(r=>r.bullying_filtro_max_otros===null&&r.bullying_filtro_excluidos_n===0));
 const rows=R.headlineRows(freeze(data.students));
 assert.deepEqual(ids(UI.filter(rows,'bullying_two_total')),headlineRecipients);
 assert.deepEqual(rows.slice(0,3).map(r=>r.bullying_companeros_n),[1,2,2]);
 assert.equal(rows[3].bullying_companeros_n,1,'Exact 15-other ballot is still counted');
 assert.equal(rows[16].bullying_companeros_n,0);assert.equal(rows[60].bullying_companeros_n,2);
 assert.ok(rows.every(r=>r.bullying_filtro_max_otros===15&&r.bullying_filtro_excluidos_n===2&&r.bullying_filtro_admitidos_n===58));
 const omit=r=>Object.fromEntries(Object.entries(r).filter(([k])=>!['bullying_companeros_n','bullying_filtro_max_otros','bullying_filtro_excluidos_n','bullying_filtro_admitidos_n'].includes(k)));
 for(const [i,row] of rows.entries()){assert.notStrictEqual(row,data.students[i]);assert.deepEqual(omit(row),omit(data.students[i]));}
 assert.deepEqual(data,original);assert.deepEqual(R.headlineRows(rows),rows);
 assert.deepEqual(C.validateAndJoin(original.students,null,original.groups),original);
});

test('headline keeps self once, partial senders, absent recipients and the two distinct denominators',()=>{
 const data=fixture(),rows=R.headlineRows(data.students),headlines=UI.bullyingHighlights(rows);
 assert.deepEqual(rows.slice(0,3).map(r=>r.bullying_autorreporte),['Sí','Sí','Sí']);
 assert.equal(rows[1].respondio,null);assert.equal(rows[60].respondio,'No');
 assert.equal(headlines.bullying_self_completed.count,2);assert.equal(headlines.bullying_self_completed.denominator,58);
 assert.equal(headlines.bullying_two_total.count,4);assert.equal(headlines.bullying_two_total.denominator,61);
 assert.deepEqual(headlines.bullying_self_completed,UI.bullyingHighlights(data.students).bullying_self_completed);
 const raw=rawFixture();for(let i=0;i<60;i++)raw[i].bullying=stamp+'U60';
 const many=R.headlineRows(fixture(raw).students);
 assert.equal(many[60].bullying_companeros_n,60,'The rule limits outgoing ballots, never incoming counts');
 assert.equal(UI.bullyingHighlights(many).bullying_two_total.count,1);
});

test('class summaries, category lists, individual PDF values and ARCO retain their original counts',()=>{
 const data=fixture(),before=structuredClone(data),classRows=data.students.filter(r=>r.Grupo==='A');
 const summaries=()=>({center:C.aggregateCenter(data.students),class:C.aggregate(classRows,data.groups),categories:UI.bullyingDistribution(data.students)});
 const oldSummaries=summaries(),network=A.model(classRows,data.students),oldNetwork=structuredClone(network);
 const args={view:'student',selection:{center:'Centro 9001',course:'1.º ESO',group:'A',student:'U0'},...data,identity:PDF.identity({role:'orientador'})};
 const oldPdf=PDF.model(args);assert.equal(oldPdf.sections.find(s=>s.title==='Bullying').cards[1].answer,'SÍ, 3 compañeros');
 R.headlineRows(data.students);
 assert.deepEqual(summaries(),oldSummaries);assert.deepEqual(PDF.model(args),oldPdf);assert.deepEqual(A.model(classRows,data.students),oldNetwork);
 assert.equal(network.edges.filter(e=>e.kind==='flag'&&e.from==='U2').length,20,'Original wide-ballot arrows remain visible in the class network');
 assert.deepEqual(ids(UI.filter(classRows,'bullying_two_total')),originalRecipients.filter(id=>id!=='U60'));
 assert.deepEqual(data,before);
});

test('the headline drilldown selects projected IDs but returns original student records',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','src','app.js'),'utf8');
 const start=source.indexOf('function globalHeadlineStudents(rows){'),end=source.indexOf('\nfunction ',start+1);
 assert.ok(start>=0&&end>start,'Centre headline drilldown helper is present');
 const select=new Function('window',source.slice(start,end)+';return globalHeadlineStudents;')({PbisGlobalReference:R,PbisConsultationUI:UI});
 const data=fixture(),original=structuredClone(data),selected=select(data.students);
 assert.deepEqual(ids(selected),headlineRecipients);assert.equal(selected[0].bullying_companeros_n,3);
 for(const row of selected)assert.strictEqual(row,data.students.find(r=>r.ID===row.ID));
 assert.deepEqual(data,original);
});

test('incomplete or incoherent originals never manufacture a filtered headline or a favourable comparison',()=>{
 const cases=[d=>d.students.forEach(r=>delete r.bullying_red),d=>d.students.pop(),d=>d.students[1].bullying_declarado_n=15,d=>d.students[0].bullying_red.push({id:'outside'}),d=>d.students[0].bullying_autorreporte='No',d=>d.students.forEach(r=>r.bullying_filtro_max_otros=7),d=>d.students[0].bullying_red=null,d=>d.students[0].bullying_red.push({id:'U1'}),d=>d.students[0].n_centro=62];
 for(const alter of cases){
  const data=fixture();alter(data);const original=structuredClone(data),rows=R.headlineRows(data.students);
  assert.deepEqual(rows,original.students);assert.deepEqual(data,original);
  const result=R.comparison('bullying_two_total',UI.bullyingHighlights(rows).bullying_two_total,rows,publicState());
  assert.equal(result.tone,'neutral');assert.match(result.message,/comparación equivalente/);assert.ok(result.globalPercent>0);
 }
});

test('already-filtered historical figures stay intact, and unknown ballots remain different from known empty answers',()=>{
 const known=R.headlineRows(fixture().students).map(r=>{const out={...r};delete out.bullying_red;return out;});
 assert.deepEqual(R.headlineRows(known),known);assert.equal(R.compatibleRows('bullying_two_total',known),true);
 const data=fixture();for(const r of data.students){r.bullying_red=null;r.bullying_declarado_n=null;r.bullying_autorreporte=null;r.bullying_companeros_n=null;}
 let rows=R.headlineRows(data.students);assert.ok(rows.every(r=>r.bullying_companeros_n===null&&r.bullying_filtro_admitidos_n===0));
 assert.equal(UI.bullyingHighlights(rows).bullying_two_total.count,null);
 data.students[1].bullying_red=[];data.students[1].bullying_declarado_n=0;data.students[1].bullying_autorreporte='No';
 rows=R.headlineRows(data.students);assert.ok(rows.every(r=>r.bullying_companeros_n===0&&r.bullying_filtro_admitidos_n===1));
 assert.equal(UI.bullyingHighlights(rows).bullying_two_total.count,0);
});

test('projection respects centre boundaries and an incomplete centre cannot contaminate another',()=>{
 const first=fixture().students,second=structuredClone(first);
 for(const row of second){row.Campus='Centro 9002';row.Centro='Centro 9002';}
 // IDs deliberately overlap across inputs to ensure the helper scopes each centre independently.
 second[0].bullying_declarado_n=99;
 const combined=[...first,...second],before=structuredClone(combined),rows=R.headlineRows(combined);
 assert.deepEqual(ids(UI.filter(rows.slice(0,61),'bullying_two_total')),headlineRecipients);
 assert.deepEqual(rows.slice(61),second);assert.deepEqual(combined,before);
});

test('a centre headline never changes tutor snapshots, their anonymous totals or original raw arrows',()=>{
 const data=fixture(),key=P.classKey(data.students[0]),snapshot=P.snapshot(data,[key]),copy=structuredClone(snapshot);
 R.headlineRows(data.students);
 assert.deepEqual(P.snapshot(data,[key]),copy);
 const opened=P.validateSnapshot(snapshot,[key]),before=structuredClone(opened),rows=R.headlineRows(opened.students);
 assert.deepEqual(rows,opened.students,'A tutor subset cannot reconstruct missing centre ballots');
 assert.equal(opened.students[0].bullying_companeros_n,3);assert.equal(opened.students[0].bullying_filtro_max_otros,null);
 const network=A.model(opened.students,opened.students,{restricted:true}),scoped=A.scope(network);
 assert.equal(network.edges.filter(e=>e.kind==='flag'&&e.from==='U2').length,20);
 assert.equal(scoped.counts.get('U0').flag,3);assert.equal(network.anonymous.filter(e=>e.kind==='flag').length,0);
 assert.deepEqual(opened,before);assert.deepEqual(snapshot,copy);
});

test('new encrypted v2 coordinator and tutor grants store the unchanged dataset after a headline was viewed',async()=>{
 const data=fixture(),copy=structuredClone(data),key=P.classKey(data.students[0]);
 R.headlineRows(data.students);
 const coordinator=P.password(),tutor=P.password(),built=await P.build({data,center:'Centro 9001',accounts:[{username:'orientacion',password:coordinator},{username:'1ESOA',password:tutor,allowed:[key]}]});
 const full=await P.open(built.text,'orientacion',coordinator),scoped=await P.open(built.text,'1ESOA',tutor);
 assert.equal(full.header.schema,'pbis.protected.v2');assert.equal(scoped.admin,null);
 for(const members of [full.data.students,scoped.data.students])for(const row of members){
  const original=copy.students.find(r=>r.ID===row.ID);
  assert.equal(row.bullying_companeros_n,original.bullying_companeros_n);
  assert.equal(row.bullying_declarado_n,original.bullying_declarado_n);
  assert.equal(row.bullying_filtro_max_otros,null);
 }
 assert.deepEqual(ids(UI.filter(full.data.students,'bullying_two_total')),originalRecipients);
 assert.deepEqual(ids(UI.filter(R.headlineRows(full.data.students),'bullying_two_total')),headlineRecipients);
 assert.deepEqual(data,copy);
});
