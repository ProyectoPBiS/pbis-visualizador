const {test,before}=require('node:test'),assert=require('node:assert/strict');
const P=require('../src/protected-project.js'),A=require('../src/project-accounts.js'),F=require('./protected-fixture.cjs');
const data=F.data(),center='Centro 4826',username='Coordinación de pruebas@example.test',password=' Clave propia de prueba! ',mode={coordinator:true};
let accounts,built;
before(async()=>{accounts=A.accounts(A.plan(data,center),false,{orientationUsername:username,orientationPassword:password});built=await P.build({data,center,accounts});});

test('chosen coordinator credentials and historical orientation aliases open the same authenticated grant',async()=>{
 const original=await P.open(built.text,username,password,mode);
 assert.equal(original.grant.role,'orientador');assert.equal(original.grant.coordinatorUsername,username);
 assert.equal(original.data.students.length,6);assert.equal(original.grant.canExportPdf,false);
 const variants=['ORIENTACION','ORIENTACIÓN','orientación','orientacion','Orientación','Orientacion','orientacio\u0301n'];
 for(const user of variants){const recovered=await P.open(built.text,user,built.recoveryKey,mode);assert.deepEqual(recovered.grant,original.grant);assert.deepEqual(recovered.data,original.data);}
 assert.equal((await P.open(built.text,username.toUpperCase(),password,mode)).grant.role,'orientador');
 for(const [user,pass] of [[username,password.trim()],[username,'FRJ508'],['otra persona',password],['orientacion','incorrecta']])await assert.rejects(P.open(built.text,user,pass,mode),/incorrectos/);
 for(const secret of [username,password,built.recoveryKey]){assert.equal(built.text.includes(secret),false);assert.equal(JSON.stringify(built.manifest).includes(secret),false);}
 const word=A.bundle(built,center,accounts).files[1].bytes;
 for(const secret of [username,password,built.recoveryKey,'coordinatorUsername'])assert.equal(Buffer.from(word).includes(Buffer.from(secret)),false);
});

test('the coordinator entry cannot open with a tutor password, and tutor usernames never receive recovery',async()=>{
 for(const account of accounts.slice(1)){
  const tutor=await P.open(built.text,account.username,account.password);
  assert.equal(tutor.grant.role,'tutor');assert.equal(tutor.data.students.length,3);assert.equal(tutor.admin,null);
  assert.equal(Object.hasOwn(tutor.grant,'coordinatorUsername'),false);
  await assert.rejects(P.open(built.text,account.username,'FRJ508'),/incorrectos/);
  await assert.rejects(P.open(built.text,account.username,account.password,mode),/incorrectos/);
 }
});

test('custom coordinator username can resemble a tutor account without changing that tutor account',async()=>{
 const alias=accounts[1].username;
 const nextAccounts=A.accounts(A.plan(data,center),true,{orientationUsername:alias,orientationPassword:password});
 const next=await P.build({data,center,accounts:nextAccounts});
 const tutor=nextAccounts.find(a=>a.username===alias);
 assert.equal((await P.open(next.text,alias,tutor.password)).grant.role,'tutor');
 assert.equal((await P.open(next.text,alias,password,mode)).grant.role,'orientador');
 await assert.rejects(P.open(next.text,alias,tutor.password,mode),/incorrectos/);
 await assert.rejects(P.open(next.text,alias,password),/incorrectos/);
});

test('free coordinator usernames are validated separately from tutor identifiers',async()=>{
 for(const alias of ['Dirección del centro','12345678A','coord+pbis@example.test']){
  const next=await P.build({data,center,accounts:[{username:'orientacion',coordinatorUsername:alias,password}]});
  assert.equal((await P.open(next.text,alias,password,mode)).grant.coordinatorUsername,alias);
 }
 for(const alias of ['','x'.repeat(101)]){
  await assert.rejects(P.build({data,center,accounts:[{username:'orientacion',coordinatorUsername:alias,password}]}),/usuario de coordinación/);
 }
});

test('previously generated files keep their original accounts without needing regeneration',async()=>{
 const legacy=require('./fixtures/protected-before-coordinator-alias.json').files;
 for(const [name,pass] of [['custom','Clave anterior de prueba'],['historical','FRJ508']]){
  const text=legacy[name],original=await P.open(text,'orientacion',pass);
  assert.equal(original.grant.role,'orientador');assert.equal(original.data.students.length,6);
  assert.equal((await P.open(text,'orientación',pass,mode)).grant.role,'orientador');
  // The old UI ignored a freely entered coordinator username. Keep that legacy behaviour.
  assert.equal((await P.open(text,'usuario anterior no registrado',pass,mode)).grant.role,'orientador');
  assert.equal((await P.open(text,'1ESOA','Toro05Leon')).data.students.length,3);
  await assert.rejects(P.open(text,'1ESOA','incorrecta'),/incorrectos/);
  await assert.rejects(P.open(text,'orientacion','incorrecta'),/incorrectos/);
 }
 // Updating the viewer cannot retroactively add a recovery envelope to an old file.
 await assert.rejects(P.open(legacy.custom,'orientacion','FRJ508'),/incorrectos/);
 const previous=(await P.open(legacy.custom,'orientacion','Clave anterior de prueba')).admin;
 await assert.rejects(P.build({data,center,previous,accounts:[{username:'orientacion',password:''},{username:'1ESOA',password:'',allowed:[P.classes(data)[0].key]}]}),/migrar/);
 const changed=A.accounts(A.plan(data,center),true,{previous,orientationPassword:'Clave nueva al migrar'});const updated=await P.build({data,center,previous,accounts:changed}); for(const pass of ['Clave anterior de prueba','FRJ508'])await assert.rejects(P.open(updated.text,'orientacion',pass),/incorrectos/);
 assert.equal((await P.open(updated.text,'1ESOA',changed[1].password)).data.students.length,3);
});

test('renewing after recovery retains the chosen username and password, PDF permissions, and ordinary tutor rotation',async()=>{
 const recovered=await P.open(built.text,'ORIENTACIÓN',built.recoveryKey,mode);
 const nextAccounts=A.accounts(A.plan(data,center),true,{previous:recovered.admin,orientationUsername:'NO SUSTITUIR'});
 const renewed=await P.build({data,center,accounts:nextAccounts,previous:recovered.admin});
 const original=await P.open(renewed.text,username,password,mode),fallback=await P.open(renewed.text,'orientacion',renewed.recoveryKey,mode);await assert.rejects(P.open(renewed.text,'orientacion',built.recoveryKey),/incorrectos/);
 assert.equal(original.grant.coordinatorUsername,username);assert.equal(original.grant.canExportPdf,true);assert.deepEqual(fallback.grant,original.grant);
 await assert.rejects(P.open(renewed.text,'NO SUSTITUIR',password,mode),/incorrectos/);
 for(let i=1;i<accounts.length;i++){
  await assert.rejects(P.open(renewed.text,accounts[i].username,accounts[i].password),/incorrectos/);
  assert.equal((await P.open(renewed.text,nextAccounts[i].username,nextAccounts[i].password)).data.students.length,3);
  assert.equal((await P.open(built.text,accounts[i].username,accounts[i].password)).data.students.length,3);
 }
});

test('recovery cannot be transplanted between projects or into a tutor slot',async()=>{
 const envelope=P.parseFile(built.text),admin=await P.open(built.text,username,password,mode);
 const ownIndex=envelope.slots.findIndex(s=>Object.hasOwn(s,'recovery'));assert.equal(ownIndex,0);
 const foreign=await P.build({data,center,accounts});
 const swapped=P.parseFile(foreign.text);swapped.slots[0].recovery=envelope.slots[0].recovery;
 await assert.rejects(P.open(P.MAGIC+JSON.stringify(swapped),'orientacion',built.recoveryKey),/incorrectos/);
 const tutor=accounts[1];envelope.slots[1].recovery=envelope.slots[0].recovery;
 await assert.rejects(P.open(P.MAGIC+JSON.stringify(envelope),tutor.username,built.recoveryKey),/incorrectos/);
 envelope.slots[0].recovery.wrap.cipher='AAAA'+envelope.slots[0].recovery.wrap.cipher.slice(4);
 await assert.rejects(P.open(P.MAGIC+JSON.stringify(envelope),'orientacion',built.recoveryKey),/incorrectos/);
 assert.deepEqual((await P.open(P.MAGIC+JSON.stringify(envelope),username,password,mode)).grant,admin.grant);
});
