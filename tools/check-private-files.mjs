import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const permittedSamples=new Map([
 ['feedback-service/.env.example','5466b0603445e96860d139ab4cb191a0e3cf6f9f1be755d42299b10167513143'],
 ['data/examples/datos_evaluacion.xlsx','d3251522b9e297830ce5a246d56f188c9e27b7fd1fde8d1b8bec7bd904a7adb5'],
 ['data/examples/llave_evaluacion.xlsx','67fec99df5f6aefa179cdbec3b09604660eba662a4918afdafd284fe8964b35d'],
 ['tests/fixtures/legacy-synthetic-v013.json','fa3cf38410daa51461fcad758e2fcebdf34c672985b2bcb50cd1481b5a5c00f2'],
 ['tests/fixtures/protected-before-coordinator-alias.json','ae22427c5316c3701fbeb58c6084c8e9b15356df8f5333be7668ce9ee322c247']
]);
export function privateFile(name,bytes){
 const approved=permittedSamples.get(name);
 if(approved)return createHash('sha256').update(bytes).digest('hex')!==approved;
 if(/(^|\/)(?:private|direccion-local|test-results|outputs|\.env(?:\..*)?)($|\/)|\.(?:docx?|pdf|xls[mx]?|csv|tsv|pbis|zip|pem|key|sqlite3?|db|dta|ods|7z|bak)$|(?:pbis[-_]conexion|pbis_registro|credenciales|accesos).*\.(?:json|txt)$/i.test(name))return true;
 if(bytes.subarray(0,4).toString()==='PK\x03\x04'||bytes.subarray(0,5).toString()==='%PDF-')return true;
 if(/^(?:PBIS-PROTECTED\/|-----BEGIN [^\n]*PRIVATE KEY)/m.test(bytes.toString('utf8',0,1024)))return true;
 if(/\.json$/i.test(name)){
  const s=bytes.toString('utf8');
  if(/"(?:(?:access|refresh)[_-]?token|tokenHash|auditToken|private_key|client_secret|accessKey|token)"\s*:\s*"/i.test(s)||s.includes('PBIS-PROTECTED/'))return true;
 }
 return false;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024});
 const files=git('ls-files','--stage','-z').toString('utf8').split('\0').filter(Boolean);
 const objects=files.map(e=>e.split(' ')[1]);
 const all=execFileSync('git',['cat-file','--batch'],{input:objects.join('\n')+'\n',maxBuffer:128*1024*1024});
 let offset=0,count=0;
 for(const entry of files){
  const [id,name]=entry.split(/\t(.*)/s);
  const [mode,object]=id.split(' ');
  if(!['100644','100755'].includes(mode))throw Error('Revisa los enlaces o submódulos del índice.');
  const end=all.indexOf(10,offset),[ref,type,size]=all.subarray(offset,end).toString().split(' ');
  if(!name||ref!==object||type!=='blob'||!Number.isSafeInteger(+size))throw Error('No se pudo comprobar el índice.');
  if(privateFile(name,all.subarray(end+1,end+1+Number(size))))count++;
  offset=end+2+Number(size);
 }
 if(count)throw Error('Se han bloqueado '+count+' archivos del índice. Revisa los documentos privados y las muestras antes de publicar.');
 console.log('Control de archivos privados superado · '+files.length+' entradas del índice.');
}
