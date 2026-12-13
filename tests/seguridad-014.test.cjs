const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const P=require('../src/protected-project.js'),A=require('../src/project-accounts.js');
const legacy=require('./fixtures/legacy-synthetic-v013.json').project;
test('0.13 file retains both issued classroom keys, primary and historical coordination recovery',async()=>{
 for(const [name,key,n] of [['1ESOA','Lince45Koala',3],['1ESOB','Tigre64Reno',3],['orientacion','ViejaDemo',6],['orientación','FRJ508',6]]){
  const session=await P.open(legacy,name,key);
  assert.equal(session.data.students.length,n);
  assert.equal(!!session.admin,n===6);
 }
 await assert.rejects(P.open(legacy,'1ESOB','Lince45Koala'),/incorrectos/);
});
test('migration preserves results and isolates both recovery and the new passwords',async()=>{
 const original=await P.open(legacy,'orientacion','ViejaDemo');
 const previous=original.admin,{data,center}=previous;
 const accounts=A.accounts(A.plan(data,center),true,{previous,orientationPassword:P.password()});
 const a=await P.build({data,center,accounts,previous}), b=await P.build({data,center,accounts});
 assert.notEqual(a.recoveryKey,b.recoveryKey);
 assert.ok(!a.text.includes(a.recoveryKey));
 assert.ok(!JSON.stringify(a.manifest).includes(a.recoveryKey));
 for(const k of [b.recoveryKey,'ViejaDemo','FRJ508'])await assert.rejects(P.open(a.text,'orientacion',k),/incorrectos/);
 const restored=await P.open(a.text,'orientacion',a.recoveryKey);
 assert.deepEqual(restored.data.students,original.data.students);
 assert.equal(restored.revision,2);
 for(const user of accounts.slice(1)){
  const s=await P.open(a.text,user.username,user.password);
  assert.equal(s.data.students.length,3);assert.equal(s.admin,null);
  assert.ok(s.data.students.every(x=>user.allowed.includes(P.classKey(x))));
 }
 assert.equal((await P.open(legacy,'1ESOA','Lince45Koala')).data.students.length,3);
});
test('before publishing block local credentials, even when re-labelled',async()=>{
 const {privateFile}=await import('../tools/check-private-files.mjs');
 for(const [name,content] of [['listado.docx',''],['FICHA.PDF',''],['copia.txt','PBIS-PROTECTED/2'],['archivo.json','{"token":"test"}'],['conexion.txt','%PDF-1.7'],['data/examples/datos_evaluacion.xlsx','changed']]){
   assert.ok(privateFile(name,Buffer.from(content)));
 }
 assert.ok(!privateFile('docs/GUIA.md',Buffer.from('# Guía')));
});
test('distribution omits legacy recovery, retains update button only in local editions',()=>{
 for(const name of ['site/index.html','site/DEMO.html','site/PBIS.html','release/PBIS.html','release/index.html']){
  const page=fs.readFileSync(name,'utf8');
  assert.equal(page.includes('pbis-updates'),name.startsWith('release/'));
  assert.ok(!page.includes('FRJ508'));
  assert.ok(!page.includes('pbis_usuario@outlook.es'));
 }
 assert.match(fs.readFileSync('site/_headers','utf8'),/frame-ancestors 'none'/);
});
