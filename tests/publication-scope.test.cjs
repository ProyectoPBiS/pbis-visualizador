const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('release includes coordinator navigation but excludes pending tools and instruction documents',()=>{
 for(const name of ['site/PBIS.html','site/DEMO.html','release/PBIS.html']){
  const html=fs.readFileSync(path.join(root,name),'utf8');
  assert.ok(html.includes('id="choose-coordinator"'));
  assert.ok(html.includes('coordinator-admin'));
  assert.ok(html.includes('coordinator-results'));
  for(const marker of ['PBIS_INSTRUCTIONS','PbisExtraTools','coordinator-tools','private-credentials','PLUMIER XXI'])assert.equal(html.includes(marker),false,name+': pending feature '+marker);
 }
 assert.equal(fs.existsSync(path.join(root,'data/instructions')),false);
 assert.equal(fs.existsSync(path.join(root,'src/extra-tools.js')),false);
});
