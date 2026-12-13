const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../src/protected-project.js'),C=require('../src/core.js'),fixture=require('./protected-fixture.cjs');
test('one encrypted file grants disjoint classroom data, retains full-centre indicators and no foreign links',async()=>{
 const data=fixture.data();data.students[0].bullying_frecuencia='Dos o tres veces al mes';data.students[3].bullying_frecuencia='Respuesta fuera del aula';data.students[0].bullying_declarado_n=4;data.students[0].centralidad_reportada_n=4;data.students[0].popularidad_reportada_n=4;const classes=P.classes(data),accounts=[{username:'orientacion',password:'Clave de prueba con datos de ejemplo'},{username:'12345678Z',password:'ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed:[classes[0].key]},{username:'87654321X',password:'ABCDY-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed:[classes[1].key]}];
 const built=await P.build({data,center:'Centro 4826',accounts});
 for(const secret of ['Ana','Bruno','Oculto','12345678Z','87654321X','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2','Clave de prueba con datos de ejemplo','S1','S6'])assert.equal(built.text.includes('"'+secret+'"'),false);
 const a=await P.open(built.text,'12345678z','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2'),b=await P.open(built.text,'87654321X','ABCDY-FGHJK-LMNPQ-RSTUV-WXYZ2'),admin=await P.open(built.text,'orientacion','Clave de prueba con datos de ejemplo');
 assert.equal(a.data.students[0].bullying_frecuencia,'Dos o tres veces al mes');assert.ok(!JSON.stringify(a.data).includes('Respuesta fuera del aula'));assert.equal(admin.data.students[3].bullying_frecuencia,'Respuesta fuera del aula');assert.equal(a.data.students[0].popularidad_reportada_n,4);assert.equal(a.data.students[0].centralidad_reportada_n,4);assert.equal(a.data.students[0].crt_carrera_acierto,1);assert.equal(require('../src/consultation-ui.js').relationshipRates(a.data.students).positivePercent,100);assert.equal(admin.data.students[0].centralidad_reportada_n,4);assert.equal(a.data.students[0].bullying_declarado_n,4);assert.equal(a.data.students.length,3);assert.equal(b.data.students.length,3);assert.equal(admin.data.students.length,6);assert.equal(a.admin,null);assert.equal(a.grant.maskedDni,'1*3**6*8Z');
 assert.ok(!JSON.stringify(a).includes('Oculto'));assert.ok(!JSON.stringify(a.data).includes('S4'));assert.ok(!JSON.stringify(b.data).includes('S1'));
 assert.ok(a.data.students.every(s=>s.amistad_recibida_n===5&&s.relaciones_red.length===2));
 for(const row of a.data.students){const original=data.students.find(r=>r.ID===row.ID);for(const field of [...C.SCORE_COLUMNS,...C.COUNT_COLUMNS,'centralidad_eigenvector'])assert.equal(row[field],original[field],field);}
 a.grant.role='orientador';assert.equal(C.aggregateCenter(a.data.students).n,3);assert.equal(a.admin,null);
 await assert.rejects(P.open(built.text,'12345678Z','ABCDY-FGHJK-LMNPQ-RSTUV-WXYZ2'),/incorrectos/);
 const damaged=P.parseFile(built.text);damaged.compartments.forEach(c=>c.box.cipher='AAAA'+c.box.cipher.slice(4));await assert.rejects(P.open(P.MAGIC+JSON.stringify(damaged),'12345678Z','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2'),/alterado/);
 const changed=await P.build({data:admin.admin.data,center:'Centro 4826',previous:admin.admin,accounts:[{username:'orientacion',password:'Clave distinta para la prueba'},{username:'12345678Z',password:'',allowed:[classes[1].key]}]});
 await assert.rejects(P.open(changed.text,'orientacion','Clave de prueba con datos de ejemplo'),/incorrectos/);assert.equal((await P.open(changed.text,'orientacion','Clave distinta para la prueba')).data.students.length,6);
 assert.ok((await P.open(changed.text,'12345678Z','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2')).data.students.every(s=>s.Grupo==='B'));
 await assert.rejects(P.open(changed.text,'87654321X','ABCDY-FGHJK-LMNPQ-RSTUV-WXYZ2'),/incorrectos/);
 assert.equal(changed.revision,2);assert.ok(!JSON.stringify(changed.manifest).includes('12345678Z'));assert.ok(!JSON.stringify(changed.manifest).includes('ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2'));
 const resetAdmin=await P.open(changed.text,'orientacion','Clave distinta para la prueba');
 const reset=await P.build({data:resetAdmin.admin.data,center:'Centro 4826',previous:resetAdmin.admin,accounts:[{username:'orientacion',password:''},{username:'12345678Z',password:'ABCDZ-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed:[classes[0].key]}]});
 await assert.rejects(P.open(reset.text,'12345678Z','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2'));assert.equal((await P.open(reset.text,'12345678Z','ABCDZ-FGHJK-LMNPQ-RSTUV-WXYZ2')).data.students.length,3);
});
test('validates identifiers, password uniqueness, classroom assignment, costs, legacy detection and scoped contract',async()=>{
 const data=fixture.data(),allowed=P.classes(data).map(c=>c.key);
 assert.throws(()=>P.normalizeUser('12345678A'),/DNI/);assert.equal(P.normalizeUser('orientacion'),'orientacion');
 for(let i=0;i<30;i++)assert.ok(P.validPassword(P.password(),'tutor'));
 const admin={username:'orientacion',password:'Clave de prueba con datos de ejemplo'};
 await assert.rejects(P.build({data,center:'Centro 4826',accounts:[admin,{username:'12345678Z',password:'ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed:[]}]}),/aula/);
 await assert.rejects(P.build({data,center:'Centro 4826',accounts:[admin,{username:'12345678Z',password:'ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed},{username:'87654321X',password:'ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed}]}),/diferente/);
 assert.throws(()=>P.parseFile('PK test'),/tradicional/);
 assert.throws(()=>P.parseFile(P.MAGIC+JSON.stringify({schema:P.SCHEMA,iterations:999999999})),/compatible/);
 const scoped=P.snapshot(data,[allowed[0]]);scoped.students[0].relaciones_red.push({id:'S4',tipo:'amistad',intensidad:1});assert.throws(()=>P.validateSnapshot(scoped,[allowed[0]]),/no autorizado/);
 assert.throws(()=>P.endpoint('https://attacker.example/collect'),/Google/);
});

test('identical classroom scopes share only data, not credential grants; grant tampering is rejected',async()=>{
 const data=fixture.data(),allowed=[P.classes(data)[0].key];
 const built=await P.build({data,center:'Centro 4826',accounts:[{username:'orientacion',password:'Clave de prueba con datos de ejemplo'},{username:'12345678Z',password:'ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed},{username:'87654321X',password:'ABCDY-FGHJK-LMNPQ-RSTUV-WXYZ2',allowed}]});
 const envelope=P.parseFile(built.text);assert.equal(envelope.compartments.length,2);assert.equal(envelope.slots.length,3);
 const a=await P.open(built.text,'12345678Z','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2'),b=await P.open(built.text,'87654321X','ABCDY-FGHJK-LMNPQ-RSTUV-WXYZ2');
 assert.equal(a.grant.compartment,b.grant.compartment);assert.notEqual(a.grant.userCode,b.grant.userCode);assert.notEqual(a.grant.auditToken,b.grant.auditToken);
 envelope.slots[1].grant=envelope.slots[2].grant;await assert.rejects(P.open(P.MAGIC+JSON.stringify(envelope),'12345678Z','ABCDX-FGHJK-LMNPQ-RSTUV-WXYZ2'),/alterado/);
});


test('protected contract rejects invalid reported counts and inconsistent CRT details',()=>{
 const data=fixture.data(),allowed=[P.classes(data)[0].key],valid=P.snapshot(data,allowed);
 for(const [field,value] of [['bullying_frecuencia',{}],['bullying_frecuencia','x'.repeat(4001)],['popularidad_reportada_n',6],['centralidad_reportada_n',-1],['crt_carrera_acierto',2],['crt_aciertos',2]]){
  const copy=structuredClone(valid);copy.students[0][field]=value;assert.throws(()=>P.validateSnapshot(copy,allowed));
 }
});

test('orientation accent aliases open existing accounts but never bypass the password',async()=>{const built=await P.build({data:fixture.data(),center:'Centro 4826',accounts:[{username:'orientacion',password:'Clave de prueba con datos de ejemplo'}]});for(const username of ['orientación','ORIENTACIÓN','orientacio\u0301n']){assert.equal((await P.open(built.text,username,'Clave de prueba con datos de ejemplo')).grant.role,'orientador');await assert.rejects(P.open(built.text,username,'incorrecta'));}});
