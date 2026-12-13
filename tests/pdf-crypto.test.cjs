const {test}=require('node:test'),assert=require('node:assert/strict');
const PDF=require('../src/pdf-crypto.js');
test('PDF secrets are generated per export and reject personal IDs',()=>{
 const unique=new Set(Array.from({length:100},()=>PDF.newPassword()));assert.equal(unique.size,100);
 for(const key of unique)assert.equal(PDF.checkPassword(key),key);
 for(const value of ['','12345678Z',null,'orientacion','FRJ508','12345678','12345678A','1*3**6*8Z','12345678-Z','1234567 Z'])assert.throws(()=>PDF.checkPassword(value),/clave nueva/);
});
test('PDF encryption fails closed if cancelled or unavailable; no plaintext fallback',async()=>{
 await assert.rejects(PDF.protect(new ArrayBuffer(10),PDF.newPassword(),{current:()=>false}),/consulta ha cambiado/);
 await assert.rejects(PDF.protect(new ArrayBuffer(10),PDF.newPassword()),/navegador no permite/);
 assert.throws(()=>PDF.protect(new ArrayBuffer(10),''),/clave nueva/);
});
