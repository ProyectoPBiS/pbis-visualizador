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
 await page.locator('#admin-secret').fill(orientationPassword);await page.locator('#admin-terms').check();await page.locator('#admin-build').click();
 await page.waitForFunction(()=>!document.querySelector('#admin-recovery').hidden);
 if(downloads.length!==0)throw Error('Preparing must not download automatically');
 if(await page.locator('#admin-build').isVisible())throw Error('Prepare button must be hidden after preparation');
 if(await page.locator('#admin-download').count())throw Error('ZIP button must not be offered');
 if(!await page.locator('#admin-project-download').isDisabled())throw Error('Recovery confirmation missing');
 const recovery=await page.locator('#recovery-key').inputValue();
 if(!recovery||recovery===orientationPassword)throw Error('Recovery must be independent');
 await page.locator('#recovery-confirm').check();
 const options=await page.locator('#admin-recipient option').allTextContents();
 const target=options.includes('1ESOA')?'1ESOA':options[0];
 await page.locator('#admin-recipient').selectOption({label:target});
 const direct={};
 for(const [id,ext] of [['admin-project-download','.pbis'],['admin-credentials-download','.docx']]){
  const before=downloads.length,waiting=page.waitForEvent('download');await page.locator('#'+id).click();
  const d=await waiting; if(path.extname(d.suggestedFilename())!==ext)throw Error('Wrong download type');
  const file=path.join(out,name+ext);await d.saveAs(file);direct[ext]=await fs.readFile(file);
  if(downloads.length!==before+1)throw Error('Each button must download only one file');
 }
 page.off('download',collect);
 const project=path.join(out,name+'.pbis'),docx=direct['.docx'];
 const accounts=readAccessAccounts(docx);
 // Orientation is known by the test session, never recovered from the document.
 if(accounts.length!==1||accounts[0].username!==target)throw Error('Expected only the chosen credential');if(options.length<=6)for(const label of options.filter(x=>x!==target)){
  await page.locator('#admin-recipient').selectOption({label});
  const waiting=page.waitForEvent('download');await page.locator('#admin-credentials-download').click();
  const word=await waiting,rows=readAccessAccounts(await fs.readFile(await word.path()));
  if(rows.length!==1||rows[0].username!==label)throw Error('Incorrect classroom selection');
  accounts.push(rows[0]);
 }
 return {recovery,project,accounts,orientation:{username:'orientacion',password:orientationPassword},docx};
}
