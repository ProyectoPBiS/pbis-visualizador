const test=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/class-network-layout.js');
function students(n){return Array.from({length:n},(_,i)=>({id:'P'+i,width:82+(i%7)*27,height:38+(i%3)*3,margin:(i%4)*4,pos:i%11===0?null:i%19,neg:i%9===0?null:(i*7)%13}));}
function assertLayout(g){
 for(const p of [...g.nodes,...g.ports]){
  for(const key of ['x','y','width','height'])assert.ok(Number.isFinite(p[key]));
  assert.ok(p.x-p.width/2-p.margin>=0);assert.ok(p.x+p.width/2+p.margin<=g.width);
  assert.ok(p.y-p.height/2-p.margin>=0);assert.ok(p.y+p.height/2+p.margin<=g.height);
 }
 for(let i=0;i<g.nodes.length;i++)for(let j=i+1;j<g.nodes.length;j++){
  const a=g.nodes[i],b=g.nodes[j];
  assert.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2+a.margin+b.margin||Math.abs(a.y-b.y)>=(a.height+b.height)/2+a.margin+b.margin,'Whole card and halo remain separated');
 }
}
test('ARCO rectangle layout is deterministic, immutable and accommodates 1–150 pupils',()=>{
 for(const n of [0,1,2,30,40,80,150]){
  const people=students(n),before=JSON.stringify(people),rooms=[{id:'roomB',width:132,height:46},{id:'roomA',width:180,height:52}];
  const first=G.layout(people,rooms);assertLayout(first);
  assert.deepEqual(G.layout([...people].reverse(),[...rooms].reverse()),first);
  assert.deepEqual(G.layout(people,rooms),first);assert.equal(JSON.stringify(people),before);
 }
});
test('card dimensions accommodate a long abbreviated name and mirrored view preserves coordinates',()=>{
 const people=students(40);people[3].width=450;people[3].margin=22;
 const g=G.layout(people),flipped=G.layout(people,[],{flipped:true});assertLayout(g);assertLayout(flipped);
 assert.equal(g.nodes.find(n=>n.id==='P3').width,450);
 for(const p of g.nodes){const q=flipped.nodes.find(n=>n.id===p.id);assert.equal(q.y,p.y);assert.ok(Math.abs(q.x-(g.width-p.x))<.002);}
});
test('higher positive counts tend up and higher negative counts left; unknown is not a zero',()=>{
 const people=[{id:'Low',width:100,height:38,pos:0,neg:0},{id:'High',width:100,height:38,pos:5,neg:5},{id:'Unknown',width:100,height:38,pos:null,neg:null}];
 const g=G.layout(people),get=id=>g.nodes.find(n=>n.id===id);
 assert.ok(get('High').y<get('Low').y);assert.ok(get('High').x<get('Low').x);
 assert.ok(get('Unknown').x>get('High').x&&get('Unknown').x<get('Low').x);
});
function points(path){return [...path.matchAll(/[ML] (-?[\d.]+) (-?[\d.]+)/g)].map(m=>({x:Number(m[1]),y:Number(m[2])}));}
test('routes begin/end beyond card halos and go around a central card',()=>{
 const a={id:'a',x:60,y:100,width:80,height:40,margin:8},b={id:'b',x:550,y:100,width:120,height:40,margin:8};
 const blocker={id:'blocker',x:300,y:100,width:160,height:80,margin:12},obstacles=[a,blocker,b];
 const p=G.route(a,b,obstacles),nodes=points(p);
 assert.ok(nodes.length>=4);assert.equal(nodes[0].x,114);assert.equal(nodes.at(-1).x,476);
 assert.ok(nodes.some(n=>n.y<=44||n.y>=156));assert.equal(G.route(a,b,obstacles),p);
 assert.ok(!/NaN|Infinity|undefined/.test(p));
 // All segments are outside the central rectangle, including its halo.
 for(let i=1;i<nodes.length;i++){
  const start=nodes[i-1],end=nodes[i];
  for(let j=0;j<=100;j++){const t=j/100,x=start.x+(end.x-start.x)*t,y=start.y+(end.y-start.y)*t;assert.ok(!(x>208&&x<392&&y>48&&y<152));}
 }
});
test('direct and offset routes remain deterministic and do not enter endpoints',()=>{
 const a={id:'a',x:100,y:80,width:100,height:40,margin:10},b={id:'b',x:700,y:240,width:160,height:50,margin:14};
 for(const offset of [0,20,-20,40]){
  const d=G.route(a,b,[a,b],{offset}),p=points(d);assert.ok(p.length>=2);assert.ok(!/NaN|Infinity/.test(d));
  for(const [node,point] of [[a,p[0]],[b,p.at(-1)]])assert.ok(Math.abs(node.x-point.x)>=node.width/2+node.margin||Math.abs(node.y-point.y)>=node.height/2+node.margin);
 }
 assert.equal(G.route(a,a,[a]),'');
});
test('very different card widths still use the clear gap between their borders',()=>{
 const a={id:'a',x:300,y:100,width:450,height:38,margin:12},b={id:'b',x:620,y:100,width:100,height:38,margin:12};
 const d=G.route(a,b,[a,b]),p=points(d);
 assert.deepEqual(p,[{x:543,y:100},{x:552,y:100}]);
});
test('dense class routing always finds a visible path around the separated cards',()=>{
 const g=G.layout(students(40)),nodes=g.nodes;
 let count=0;
 for(let i=0;i<40;i++)for(let j=0;j<40;j++){
  if(i===j||count===500)continue;
  const d=G.route(nodes[i],nodes[j],nodes,{offset:10});
  assert.ok(d.length>0,'A separated valid layout must have a route');
  assert.ok(!/NaN|Infinity|undefined/.test(d));count++;
 }
 assert.equal(count,500);
});
