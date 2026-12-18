import fs from 'node:fs/promises';
import path from 'node:path';
function unzip(bytes){const files=[];let offset=0;while(bytes.readUInt32LE(offset)===0x04034b50){const size=bytes.readUInt32LE(offset+18),n=bytes.readUInt16LE(offset+26),start=offset+30+n;files.push({name:bytes.subarray(offset+30,start).toString(),bytes:bytes.subarray(start,start+size)});offset=start+size;}return files;}
const decode=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
export function readAccessAccounts(docx){
 const xml=unzip(Buffer.from(docx)).find(f=>f.name==='word/document.xml').bytes.toString('utf8');
 const rows=[...xml.matchAll(/<w:tr>([\s\S]*?)<\/w:tr>/g)].slice(1);
 return rows.map(row=>{const cells=[...row[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(m=>decode(m[1]));return {username:cells[1],password:cells[2]};});
}
export async function generateProject(page,out,name,orientationPassword='Clave de prueba con datos de ejemplo'){
 const downloads=[];const collect=d=>downloads.push(d);page.on('download',collect);
 const selected=await page.locator('[name=allowed]:checked').evaluateAll(nodes=>nodes.map(el=>el.closest('label').querySelector('strong').textContent));
 if(!selected.length||await page.locator('#admin-random,#admin-reveal,#admin-recipient,#recovery-confirm').count())throw Error('Unexpected access controls');
 if(await page.locator('#admin-secret').count())throw Error('No additional coordinator password should be requested');
 await page.locator('#admin-terms').check();await page.locator('#admin-build').click();
 await page.waitForFunction(()=>!document.querySelector('#admin-recovery').hidden);
 if(downloads.length!==0)throw Error('Preparing must not download automatically');
 if(await page.locator('#admin-build').isVisible())throw Error('Prepare button must be hidden after preparation');
 if(await page.locator('#admin-download').count())throw Error('ZIP button must not be offered');
 if(await page.locator('#admin-project-download').isDisabled()||await page.locator('#admin-credentials-download').isDisabled())throw Error('Downloads unavailable');
 if(await page.locator('#recovery-key,#recovery-show,#recovery-details').count())throw Error('There should be no individual recovery password to save');
 const direct={},names=[];
 for(const [id,ext] of [['admin-project-download','.pbis'],['admin-credentials-download','.docx']]){
  const before=downloads.length,waiting=page.waitForEvent('download');await page.locator('#'+id).click();
  const d=await waiting;names.push(d.suggestedFilename()); if(path.extname(d.suggestedFilename())!==ext)throw Error('Wrong download type');
  const file=path.join(out,name+ext);await d.saveAs(file);direct[ext]=await fs.readFile(file);
  if(downloads.length!==before+1)throw Error('Each button must download only one file');
 }
 page.off('download',collect);
 const project=path.join(out,name+'.pbis'),docx=direct['.docx'];
 const accounts=readAccessAccounts(docx);
 if(names[1]!==names[0].replace(/\.pbis$/,'_ACCESOS.docx'))throw Error('Mismatched file pair');
 if(accounts.length!==selected.length||accounts.some((a,i)=>a.username!==selected[i]||!/^[A-Z][a-z]+\d{2}[A-Z][a-z]+$/.test(a.password)))throw Error('Unexpected list or password format');
 if(new Set(accounts.map(a=>a.password)).size!==selected.length)throw Error('Repeated password');
 if(docx.includes(Buffer.from(orientationPassword)))throw Error('A coordinator credential appeared in the Word file');
 return {project,accounts,orientation:{username:'orientacion',password:orientationPassword},docx};
}
