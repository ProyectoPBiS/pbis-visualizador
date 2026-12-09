/* Rectangular adaptation of ARCO's reproducible rank-based drawing.
 * Coordinates are presentation only: they are not social distances or centrality.
 * Filters and viewport size deliberately never enter the layout calculation. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.PbisClassNetworkLayout=factory();
})(typeof window==='undefined'?globalThis:window,function(){
  'use strict';
  const compare=(a,b)=>String(a).localeCompare(String(b),'es',{numeric:true})||(String(a)<String(b)?-1:String(a)>String(b)?1:0);
  const finite=value=>typeof value==='number'&&Number.isFinite(value);
  const dimension=(value,fallback)=>finite(value)&&value>0?value:fallback;
  const round=value=>Number(value.toFixed(3));
  function fraction(seed){
    let h=2166136261;
    for(const ch of String(seed))h=Math.imul(h^ch.charCodeAt(0),16777619);
    h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function ranks(people,field){
    const values=people.map(p=>p[field]).filter(finite).sort((a,b)=>a-b),result=new Map();
    for(let i=0;i<values.length;){
      let end=i+1;while(end<values.length&&values[end]===values[i])end++;
      result.set(values[i],values.length===1?.5:(i+end-1)/(2*(values.length-1)));i=end;
    }
    return result;
  }
  const outerWidth=p=>p.width+2*p.margin,outerHeight=p=>p.height+2*p.margin;
  function separated(a,b,gap=0){
    return Math.abs(a.x-b.x)>=(outerWidth(a)+outerWidth(b))/2+gap||
      Math.abs(a.y-b.y)>=(outerHeight(a)+outerHeight(b))/2+gap;
  }
  function layout(students,rooms=[],{flipped=false}={}){
    const people=students.map(p=>({...p,id:String(p.id),width:dimension(p.width,112),height:dimension(p.height,38),margin:finite(p.margin)&&p.margin>=0?p.margin:0})).sort((a,b)=>compare(a.id,b.id));
    const outside=rooms.map(r=>({...r,id:String(r.id),width:dimension(r.width,132),height:dimension(r.height,46)})).sort((a,b)=>compare(a.id,b.id));
    const maxW=Math.max(112,...people.map(outerWidth)),maxH=Math.max(38,...people.map(outerHeight));
    const gap=32,padding=28,side=outside.length?Math.max(164,...outside.map(r=>r.width+36)):28;
    const fieldWidth=Math.max(900,Math.min(4,Math.max(1,people.length))*maxW+3*gap+2*padding);
    const columns=Math.max(1,Math.min(Math.max(1,people.length),Math.floor((fieldWidth-2*padding+gap)/(maxW+gap))));
    const rowCount=Math.max(1,Math.ceil(people.length/columns));
    const roomHeight=Math.ceil(outside.length/2)*(Math.max(46,...outside.map(r=>r.height))+24)+28;
    const fieldHeight=Math.max(350,rowCount*maxH+(rowCount-1)*gap+2*padding,roomHeight);
    const field={x:side,y:24,width:fieldWidth,height:fieldHeight};
    const width=fieldWidth+2*side,height=fieldHeight+48;
    const spanX=fieldWidth-2*padding-maxW,spanY=fieldHeight-2*padding-maxH;
    const left=side+padding+maxW/2,top=24+padding+maxH/2;
    const slots=[];
    for(let y=0;y<rowCount;y++)for(let x=0;x<columns;x++)slots.push({x:left+(columns===1?spanX/2:x*spanX/(columns-1)),y:top+(rowCount===1?spanY/2:y*spanY/(rowCount-1))});
    const xRank=ranks(people,'neg'),yRank=ranks(people,'pos');
    const points=people.map(p=>{
      const rx=finite(p.neg)?1-xRank.get(p.neg):.5,ry=finite(p.pos)?1-yRank.get(p.pos):.5;
      // Unknown is centred, never interpreted as an observed zero.
      const ax=left+rx*spanX+(fraction('x:'+p.id)-.5)*12,ay=top+ry*spanY+(fraction('y:'+p.id)-.5)*12;
      return {...p,ax:Math.max(left,Math.min(left+spanX,ax)),ay:Math.max(top,Math.min(top+spanY,ay)),priority:Math.hypot(rx-.5,ry-.5)};
    }).sort((a,b)=>b.priority-a.priority||compare(a.id,b.id));
    for(const p of points){
      let best=0,score=Infinity;
      slots.forEach((s,i)=>{const d=((s.x-p.ax)/Math.max(spanX,1))**2+((s.y-p.ay)/Math.max(spanY,1))**2;if(d<score){score=d;best=i;}});
      Object.assign(p,slots.splice(best,1)[0]);
    }
    // Approach the preferred rank location only while every whole card/halo
    // keeps its clearance. The initial separated seats guarantee termination.
    for(let pass=0;pass<14;pass++){
      let moved=false;
      for(const p of points){
        if(Math.hypot(p.ax-p.x,p.ay-p.y)<.2)continue;
        for(const step of [.65,.32,.15,.07]){
          const next={...p,x:p.x+(p.ax-p.x)*step,y:p.y+(p.ay-p.y)*step};
          if(points.some(q=>q!==p&&!separated(next,q,18)))continue;
          p.x=next.x;p.y=next.y;moved=true;break;
        }
      }
      if(!moved)break;
    }
    const nodes=points.sort((a,b)=>compare(a.id,b.id)).map(p=>({id:p.id,x:round(flipped?width-p.x:p.x),y:round(p.y),width:p.width,height:p.height,margin:p.margin}));
    const ports=[];
    for(const which of [0,1]){
      const group=outside.filter((_,i)=>i%2===which);
      group.forEach((p,i)=>ports.push({id:p.id,x:which?width-side/2:side/2,y:round(24+fieldHeight*(i+1)/(group.length+1)),width:p.width,height:p.height,margin:0,side:which}));
    }
    return {width,height,field,nodes,ports:ports.sort((a,b)=>compare(a.id,b.id))};
  }
  function bounds(p,extra=0){
    const margin=(finite(p.margin)&&p.margin>0?p.margin:0)+extra;
    return {left:p.x-p.width/2-margin,right:p.x+p.width/2+margin,top:p.y-p.height/2-margin,bottom:p.y+p.height/2+margin};
  }
  // Open rectangle intersection: travel along its outside boundary is allowed.
  function cuts(a,b,r){
    let lo=0,hi=1;
    for(const [start,delta,min,max] of [[a.x,b.x-a.x,r.left,r.right],[a.y,b.y-a.y,r.top,r.bottom]]){
      if(Math.abs(delta)<1e-10){if(start<=min+1e-7||start>=max-1e-7)return false;continue;}
      const t1=(min-start)/delta,t2=(max-start)/delta;
      lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
      if(hi-lo<1e-8)return false;
    }
    return hi>1e-8&&lo<1-1e-8&&hi-lo>1e-8;
  }
  const clear=(a,b,rects)=>!rects.some(r=>cuts(a,b,r));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const path=points=>points.map((p,i)=>(i?'L ':'M ')+round(p.x)+' '+round(p.y)).join(' ');
  function boundary(p,toward,extra=6){
    const dx=toward.x-p.x,dy=toward.y-p.y,m=(p.margin||0)+extra;
    const hw=p.width/2+m,hh=p.height/2+m;
    const scale=1/Math.max(Math.abs(dx)/hw,Math.abs(dy)/hh,1e-10);
    return {x:p.x+dx*scale,y:p.y+dy*scale};
  }
  const graphs=new WeakMap();
  function visibility(obstacles){
    let cache=graphs.get(obstacles);
    // The caller can reuse an immutable obstacle list for all edges in a view.
    const stamp=obstacles.map(p=>[p.id,p.x,p.y,p.width,p.height,p.margin||0].join(',')).join(';');
    if(cache?.stamp===stamp)return cache;
    const rects=obstacles.map(p=>bounds(p,4)),vertices=[];
    for(const r of rects)for(const [x,y] of [[r.left,r.top],[r.right,r.top],[r.right,r.bottom],[r.left,r.bottom]]){
      const p={x,y};if(!rects.some(q=>x>q.left+1e-7&&x<q.right-1e-7&&y>q.top+1e-7&&y<q.bottom-1e-7))vertices.push(p);
    }
    const adjacent=vertices.map(()=>[]);
    for(let i=0;i<vertices.length;i++)for(let j=i+1;j<vertices.length;j++)if(clear(vertices[i],vertices[j],rects)){
      const d=distance(vertices[i],vertices[j]);adjacent[i].push([j,d]);adjacent[j].push([i,d]);
    }
    cache={stamp,rects,vertices,adjacent};graphs.set(obstacles,cache);return cache;
  }
  function route(from,to,obstacles=[],{offset=0}={}){
    if(!from||!to||!finite(from.x)||!finite(from.y)||!finite(to.x)||!finite(to.y)||distance(from,to)<1e-8)return '';
    const len=distance(from,to),shift=finite(offset)?offset:0;
    const mid={x:(from.x+to.x)/2-(to.y-from.y)*shift/len,y:(from.y+to.y)/2+(to.x-from.x)*shift/len};
    const start=boundary(from,mid),end=boundary(to,mid),rects=obstacles.map(p=>bounds(p,4));
    // With different card widths the midpoint can lie inside the wider card,
    // although the gap between the two clipped endpoints is entirely clear.
    if(!shift&&clear(start,end,rects))return path([start,end]);
    if(clear(start,mid,rects)&&clear(mid,end,rects))return path(shift?[start,mid,end]:[start,end]);
    const {vertices,adjacent}=visibility(obstacles);
    const n=vertices.length,points=[...vertices,start,end],source=n,target=n+1;
    const costs=Array(n+2).fill(Infinity),prev=Array(n+2).fill(-1),visited=Array(n+2).fill(false);
    const starts=[],ends=new Map();
    for(let i=0;i<n;i++){
      if(clear(start,vertices[i],rects))starts.push([i,distance(start,vertices[i])]);
      if(clear(vertices[i],end,rects))ends.set(i,distance(vertices[i],end));
    }
    costs[source]=0;
    for(let pass=0;pass<n+2;pass++){
      let at=-1,best=Infinity;
      for(let i=0;i<n+2;i++)if(!visited[i]&&costs[i]<best){at=i;best=costs[i];}
      if(at<0||at===target)break;visited[at]=true;
      const links=at===source?starts:adjacent[at];
      for(const [next,d] of links)if(costs[at]+d<costs[next]-1e-8){costs[next]=costs[at]+d;prev[next]=at;}
      if(ends.has(at)&&costs[at]+ends.get(at)<costs[target]){costs[target]=costs[at]+ends.get(at);prev[target]=at;}
    }
    if(!Number.isFinite(costs[target]))return ''; // Never draw through a card if an invalid custom layout encloses it.
    const result=[];for(let i=target;i!==-1;i=prev[i])result.push(points[i]);result.reverse();
    // Drop redundant collinear bends, without changing clearance.
    for(let i=result.length-2;i>0;i--)if(clear(result[i-1],result[i+1],rects))result.splice(i,1);
    return path(result);
  }
  return Object.freeze({layout,route});
});
