const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../src/protected-project.js'),fixture=require('./protected-fixture.cjs');

test('new keys require a robust passphrase or a generated credential',async()=>{
 for(const password of [' Mi clave Ágil! 2026 ','abcde'.repeat(20)])assert.equal(P.validPassword(password,'orientador'),true);
 for(const password of ['',null,undefined,123,'x',' ','x'.repeat(100),'FRJ508','abcdefghijklmn','x'.repeat(101)])assert.equal(P.validPassword(password,'orientador'),false);
 for(const password of ['x','FRJ508',' Mi clave Ágil! 2026 '])assert.equal(P.validPassword(password,'tutor'),false);
 for(let i=0;i<20;i++)assert.equal(P.validPassword(P.password(),'tutor'),true);
 const data=fixture.data(),center='Centro 4826';
 await assert.rejects(P.build({data,center,accounts:[{username:'orientacion',password:'x'.repeat(101)}]}),/15 a 100/);
 await assert.rejects(P.build({data,center,accounts:[{username:'orientacion',password:''}]}),/Falta una contraseña/);
 await assert.rejects(P.build({data,center,accounts:[{username:'orientacion',password:'Elegida para pruebas'},{username:'1ESOA',password:'Libre',allowed:[P.classes(data)[0].key]}]}),/contraseña de aula/);
});

test('chosen coordinator password is exact, encrypted, and retains tutor classroom isolation',async()=>{
 const data=fixture.data(),center='Centro 4826',password=' Mi clave Ágil! 2026 ',tutorPassword=P.password(),allowed=[P.classes(data)[0].key];
 const built=await P.build({data,center,accounts:[{username:'orientacion',password},{username:'1ESOA',password:tutorPassword,allowed}]});
 assert.equal(built.text.includes(password),false);assert.equal(built.text.includes(tutorPassword),false);
 const admin=await P.open(built.text,'orientacion',password),tutor=await P.open(built.text,'1ESOA',tutorPassword);
 assert.equal(admin.grant.role,'orientador');assert.equal(admin.data.students.length,6);
 assert.equal(tutor.grant.role,'tutor');assert.equal(tutor.data.students.length,3);assert.equal(tutor.admin,null);
 assert.deepEqual(tutor.grant.allowed,allowed);
 for(const wrong of [password.trim(),password.toLowerCase(),'incorrecta'])await assert.rejects(P.open(built.text,'orientacion',wrong),/incorrectos/);
 await assert.rejects(P.open(built.text,'orientacion','FRJ508'),/incorrectos/);
 await assert.rejects(P.open(built.text,'1ESOA',password),/incorrectos/);
 const rebuilt=await P.build({data,center,previous:admin.admin,accounts:[{username:'orientacion',password:''},{username:'1ESOA',password:'',allowed}]});
 assert.equal((await P.open(rebuilt.text,'orientacion',password)).grant.role,'orientador');
 assert.equal((await P.open(rebuilt.text,'1ESOA',tutorPassword)).data.students.length,3);
});

test('legacy FRJ508 projects still open with orientation username aliases',async()=>{
 const built={text:require('./fixtures/protected-before-coordinator-alias.json').files.historical};
 for(const username of ['orientacion','orientación','ORIENTACIÓN'])assert.equal((await P.open(built.text,username,'FRJ508')).grant.role,'orientador');
 await assert.rejects(P.open(built.text,'orientacion','wrong'),/incorrectos/);
});
