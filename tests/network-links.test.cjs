'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../src/raw-wave1.js'),C=require('../src/core.js'),P=require('../src/protected-project.js');

function raw(){
 const rows=Array.from({length:4},(_,i)=>({'Usuario Id':'U'+(i+1),'Alumno Id':'TEST'+(i+1),Estudio:'9000',Curso:'2 ESO',Grupo:i<2?'A':'B',Nombre:['Pablo','Laura','Teresa','Ignacio'][i],Apellidos:'Prueba Ficticia',start:'2026-12-09',end:'2026-12-09',redes1:'Nadie',redes2:null,beliefs1:'Nadie',beliefs2:null,carrera1:null,carrera2:null,emilia1:null,emilia2:null,library1:null,library2:null,general:'Siempre',fun:'Siempre',alone:'Nunca',bullying:'Nadie',mediador:'Nadie'}));
 rows[0].bullying='U1 | U2 | U3';
 rows[0].mediador='U1 (Muy buena mediación) | U2 (Mala mediación) | U3 (Buena mediación)';
 rows[1].bullying='U3';
 rows[1].mediador='U3 (Muy mala mediación)';
 for(const field of ['start','end','redes1','beliefs1','general','fun','alone','bullying','mediador'])rows[3][field]=null;
 return rows;
}
function data(){const converted=W.convert(raw());return C.validateAndJoin(converted.students,null,converted.groups);}

test('nomination links retain source direction, self choice and mediation intensity without changing observed counts',()=>{
 const source=raw(),before=structuredClone(source),result=W.convert(source),rows=result.students;
 assert.deepEqual(rows[0].bullying_red,[{id:'U1'},{id:'U2'},{id:'U3'}]);
 assert.deepEqual(rows[0].mediacion_red,[{id:'U1',tipo:'positiva',intensidad:2},{id:'U2',tipo:'negativa',intensidad:1},{id:'U3',tipo:'positiva',intensidad:1}]);
 assert.equal(rows[0].bullying_autorreporte,'Sí');
 assert.equal(rows[0].bullying_companeros_n,0);
 assert.equal(rows[0].bullying_declarado_n,2);
 assert.equal(rows[0].mediacion_n,0,'Self rating never increases the received-peer count');
 assert.equal(rows[2].bullying_companeros_n,2);
 assert.equal(rows[2].mediacion_n,1);
 assert.equal(rows[2].mediacion_negativa_n,1);
 assert.deepEqual(rows[2].bullying_red,[]);
 assert.deepEqual(rows[2].mediacion_red,[]);
 assert.equal(rows[3].bullying_red,null);
 assert.equal(rows[3].mediacion_red,null);
 assert.deepEqual(source,before);
 assert.deepEqual(C.validateAndJoin(rows,null,result.groups).students.map(r=>r.bullying_red),rows.map(r=>r.bullying_red));
});

test('optional link validation keeps absent and unanswered separate from known empty answers',()=>{
 const current=data(),legacy=structuredClone(current);
 for(const row of legacy.students){delete row.bullying_red;delete row.mediacion_red;}
 const checked=C.validateAndJoin(legacy.students,null,legacy.groups);
 assert.ok(checked.students.every(r=>!Object.hasOwn(r,'bullying_red')&&!Object.hasOwn(r,'mediacion_red')));
 const allowed=P.classes(legacy).map(c=>c.key),snapshot=P.snapshot(legacy,allowed),opened=P.validateSnapshot(snapshot,allowed);
 assert.ok(opened.students.every(r=>!Object.hasOwn(r,'bullying_red')&&!Object.hasOwn(r,'mediacion_red')));
 assert.deepEqual(opened.students.map(r=>r.bullying_companeros_n),current.students.map(r=>r.bullying_companeros_n));
 const complete=P.validateSnapshot(P.snapshot(current,allowed),allowed);
 assert.deepEqual(complete.students[2].bullying_red,[]);
 assert.equal(complete.students[3].bullying_red,null);
 assert.deepEqual(complete.students[2].mediacion_red,[]);
 assert.equal(complete.students[3].mediacion_red,null);
});

test('the data engine rejects unknown, duplicate, contradictory and malformed nomination targets',()=>{
 for(const [field,links] of [
  ['bullying_red','U2'],['bullying_red',[null]],['bullying_red',[{id:'UNKNOWN'}]],
  ['bullying_red',[{id:'U2'},{id:'U2'}]],['bullying_red',[{id:'U2',Nombre:'Do not retain'}]],
  ['mediacion_red',{}],['mediacion_red',[{id:'U2',tipo:'positiva',intensidad:3}]],
  ['mediacion_red',[{id:'U2',tipo:'otra',intensidad:1}]],
  ['mediacion_red',[{id:'U2',tipo:'positiva',intensidad:1},{id:'U2',tipo:'negativa',intensidad:1}]],
  ['mediacion_red',[{id:'U2',tipo:'positiva',intensidad:1,secret:'Do not retain'}]]
 ]){
  const copy=data();copy.students[0][field]=links;
  assert.throws(()=>C.validateAndJoin(copy.students,null,copy.groups),undefined,field+' rejects '+JSON.stringify(links));
 }
 const foreign=data();for(const row of foreign.students.slice(2)){row.Centro=row.Campus='Otro centro';}
 for(const row of foreign.groups.filter(r=>r.Grupo==='B'))row.Centro=row.Campus='Otro centro';
 assert.throws(()=>C.validateAndJoin(foreign.students,null,foreign.groups),/ajena al centro/);
});

test('classroom snapshots remove every foreign nomination while preserving self reports and all original counts',()=>{
 const source=data(),before=structuredClone(source),allowed=[P.classes(source)[0].key];
 const snapshot=P.snapshot(source,allowed),checked=P.validateSnapshot(snapshot,allowed);
 assert.equal(checked.students.length,2);
 assert.deepEqual(checked.students[0].bullying_red,[{id:'U1'},{id:'U2'}]);
 assert.deepEqual(checked.students[0].mediacion_red,[{id:'U1',tipo:'positiva',intensidad:2},{id:'U2',tipo:'negativa',intensidad:1}]);
 assert.deepEqual(checked.students[1].bullying_red,[],'Known nominations outside the grant are not disclosed');
 assert.deepEqual(checked.students[1].mediacion_red,[]);
 const ids=new Set(checked.students.map(r=>r.ID));
 for(const row of checked.students){
  const original=source.students.find(r=>r.ID===row.ID);
  for(const field of ['bullying_red','mediacion_red'])assert.ok(row[field].every(l=>ids.has(l.id)));
  for(const field of [...C.COUNT_COLUMNS,...C.SCORE_COLUMNS,'bullying_declarado_n','mediacion_negativa_n','bullying_autorreporte'])assert.equal(row[field],original[field],field);
 }
 assert.ok(!JSON.stringify(checked).includes('U3')&&!JSON.stringify(checked).includes('Teresa'));
 assert.deepEqual(source,before);
});

test('snapshot validation rejects unauthorized destinations, extra fields, duplicate targets and cross-centre links',()=>{
 const source=data(),allowed=[P.classes(source)[0].key],valid=P.snapshot(source,allowed);
 for(const [field,links] of [
  ['bullying_red',[{id:'U3'}]],['bullying_red',[{id:'U1'},{id:'U1'}]],['bullying_red',undefined],
  ['bullying_red',[{id:'U2',name:'A hidden name'}]],
  ['mediacion_red',[{id:'U3',tipo:'positiva',intensidad:1}]],
  ['mediacion_red',[{id:'U2',tipo:'negativa',intensidad:0}]],
  ['mediacion_red',[{id:'U2',tipo:'positiva',intensidad:1},{id:'U2',tipo:'negativa',intensidad:1}]],
  ['mediacion_red',[{id:'U2',tipo:'positiva',intensidad:1,otherClass:'B'}]]
 ]){
  const broken=structuredClone(valid);broken.students[0][field]=links;
  assert.throws(()=>P.validateSnapshot(broken,allowed));
 }
 const foreign=structuredClone(valid);foreign.students[1].Centro=foreign.students[1].Campus='Otro centro';
 const both=foreign.students.map(P.classKey);
 assert.throws(()=>P.validateSnapshot(foreign,both),/no autorizado/);
});

test('new nomination payloads round-trip through unchanged coordinator and tutor credentials; historical payloads still open',async()=>{
 const source=data(),allowed=[P.classes(source)[0].key];
 const accounts=[{username:'orientacion',coordinatorUsername:'Mi coordinador',password:'contraseña local'},{username:'2ESOA',accountType:'classroom',password:'ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed}];
 const built=await P.build({data:source,center:'Centro 9000',accounts});
 assert.equal(P.parseFile(built.text).schema,'pbis.protected.v2');
 assert.equal(P.parseFile(built.text).kdf,'PBKDF2-SHA256');
 for(const secret of ['"Pablo"','"U1"','"bullying_red"','"mediacion_red"','"contraseña local"','"ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2"'])assert.ok(!built.text.includes(secret));
 const coordinator=await P.open(built.text,'Mi coordinador','contraseña local',{coordinator:true});
 const recovery=await P.open(built.text,'ORIENTACIÓN',built.recoveryKey,{coordinator:true});
 const tutor=await P.open(built.text,'2esoa','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2');
 assert.deepEqual(coordinator.data.students.map(r=>r.bullying_red),source.students.map(r=>r.bullying_red));
 assert.deepEqual(recovery.data.students.map(r=>r.mediacion_red),source.students.map(r=>r.mediacion_red));
 assert.equal(tutor.grant.role,'tutor');assert.equal(tutor.admin,null);
 assert.deepEqual(tutor.data.students.map(r=>r.ID),['U1','U2']);
 assert.deepEqual(tutor.data.students[0].bullying_red,[{id:'U1'},{id:'U2'}]);
 await assert.rejects(P.open(built.text,'2ESOA','Rana05Leon'),/incorrectos/);
 const legacy=structuredClone(source);for(const row of legacy.students){delete row.bullying_red;delete row.mediacion_red;}
 const previous=await P.build({data:legacy,center:'Centro 9000',accounts});
 const oldTutor=await P.open(previous.text,'2ESOA','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2');
 assert.equal(oldTutor.data.students.length,2);
 assert.ok(oldTutor.data.students.every(r=>!Object.hasOwn(r,'bullying_red')&&!Object.hasOwn(r,'mediacion_red')));
});
