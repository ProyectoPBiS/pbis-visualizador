import {chromium} from 'playwright';
import P from '../../src/protected-project.js';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const bytes=Buffer.from(JSON.parse(await fs.readFile('tests/fixtures/legacy-synthetic-v013.json','utf8')).project);
const file={name:'proyecto-sintetico.pbis',mimeType:'application/octet-stream',buffer:bytes};
const browser=await chromium.launch({executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
try{
 const page=await browser.newPage({viewport:{width:390,height:850}});
 page.setDefaultTimeout(7500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.name));
 await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await page.goto(pathToFileURL(path.resolve('release/PBIS.html')).href);
 await page.locator('#update-skip').click();
 for(const [role,id,pass,n] of [['tutor','1ESOA','Lince45Koala',3],['tutor','1ESOB','Tigre64Reno',3],['coordinator','orientacion','ViejaDemo',6],['coordinator','orientación','FRJ508',6]]){
   const admin=role==='coordinator';
   await page.locator('#choose-'+role).click();
   await page.locator('#username').fill(id);
   await page.locator('#password').fill(pass);
   await page.locator('#login-terms').check();
   if(!admin)await page.locator('#tutor-project').setInputFiles(file);
   await page.locator('#login-form button[type=submit]').click();
   if(admin){await page.locator('#coordinator-results').click();await page.locator('#file-data').setInputFiles(file);}
   await page.locator('#tab-roster:enabled').waitFor();
   assert.equal(await page.locator('#tab-center').isVisible(),admin);
   if(admin){
    await page.locator('#admin-project').click();
    assert.equal(await page.locator('[name=allowed]').count(),2);
    assert.equal(await page.locator('#admin-secret,#admin-random,#recovery-key').count(),0);
    await page.locator('#admin-terms').check();
    await page.locator('#admin-build').click();
    await page.locator('#admin-credentials-download:visible').waitFor();
    const waiting=page.waitForEvent('download');await page.locator('#admin-project-download').click();
    const renewed=await fs.readFile(await (await waiting).path());
    assert.equal((await P.open(renewed,'orientacion','ViejaDemo')).data.students.length,6);
    await page.locator('.protected-dialog [data-close]').click();
   }else{
    await page.locator('#tab-roster').click();
    assert.equal(await page.locator('.roster-table tbody tr').count(),n);
    assert.match(await page.locator('.protected-watermark').innerText(),new RegExp(id));
   }
   await page.locator('#logout').click();
   await page.locator('#choose-tutor').waitFor();
 }
 assert.deepEqual(errors,[]);
 console.log('Legacy projects verified with two teacher accounts and both modes of coordination.');
}finally{await browser.close()}
