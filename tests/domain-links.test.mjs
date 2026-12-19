import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {forwardPages} from '../tools/prepare-legacy-site.mjs';
test('Legacy download URLs keep working when the HTML moves to pbis.es',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pbis-redirect-'));
 t.after(async()=>{for(const name of ['index.html','DEMO.html','PBIS.html','downloads/manifest.json','downloads/PBIS-Universal.zip'])await fs.unlink(path.join(root,name));await fs.rmdir(path.join(root,'downloads'));await fs.rmdir(root);});
 await fs.mkdir(path.join(root,'downloads'));
 const pages={'index.html':'','DEMO.html':'demo/','PBIS.html':'acceso/'};
 for(const file of [...Object.keys(pages),'downloads/manifest.json','downloads/PBIS-Universal.zip'])await fs.writeFile(path.join(root,file),'synthetic');
 await forwardPages(root);
 for(const [file,target] of Object.entries(pages))assert.ok((await fs.readFile(path.join(root,file),'utf8')).includes('0;url=https://pbis.es/'+target+'"'));
 for(const file of ['manifest.json','PBIS-Universal.zip'])assert.equal(await fs.readFile(path.join(root,'downloads',file),'utf8'),'synthetic');
});
