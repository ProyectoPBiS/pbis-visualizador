/* Local PBiS adaptation of the supplied ARCO classroom network.
 * Uses PBiS-validated, already-authorized rows, never ARCO's Excel importer.
 * Layout and visual filters do not change any stored survey indicator. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'),require('./class-network-layout.js'));
  else root.PbisClassNetworkArco=factory(root.PbisCore,root.PbisClassNetworkLayout);
})(typeof window==='undefined'?globalThis:window,function(C,L){
  'use strict';
  const E=C.escapeHtml, kinds=['pos','neg','flag','med','medNeg'];
  const color={pos:'#397d69',neg:'#bb6552',flag:'#a33750',med:'#397d69',medNeg:'#ac801d'};
  const names={pos:'Buena relación',neg:'Mala relación',flag:'Nominación como posible víctima',med:'Buena mediación',medNeg:'Mala mediación'};
  const fields={pos:'amistad_recibida_n',neg:'rechazo_recibido_n',flag:'bullying_companeros_n',med:'mediacion_n',medNeg:'mediacion_negativa_n'};
  const compare=(a,b)=>String(a).localeCompare(String(b),'es',{numeric:true});
  const centerKey=r=>r.Campus||r.Centro;
  const roomKey=r=>JSON.stringify([centerKey(r),r.Curso,r.Grupo]);
  const roomLabel=r=>[r.Curso,r.Grupo&&r.Grupo!=='.'?r.Grupo:null].filter(Boolean).join(' · ');
  const label=r=>C.displayName(r.Nombre)||C.displayName(String(r.ID));
  const finite=x=>typeof x==='number'&&Number.isFinite(x);
  const width=count=>finite(count)&&count>0?2.5+2*Math.log2(1+count):0;
  const kindField=kind=>kind==='flag'?'bullying':kind==='med'||kind==='medNeg'?'mediation':'relations';
  const token=(kind,id)=>kind+':'+id;

  function model(rows,contextRows=rows,{restricted=false}={}){
    if(!rows.length)return {students:[],people:new Map(),rooms:new Map(),edges:[],external:[],available:{relations:false,bullying:false,mediation:false}};
    const first=rows[0],localRoom=roomKey(first),center=centerKey(first);
    if(restricted)contextRows=rows.filter(r=>roomKey(r)===localRoom);
    // Both endpoints must exist in the authorized dataset and the current centre.
    const people=new Map(contextRows.filter(r=>centerKey(r)===center).map(r=>[r.ID,{id:r.ID,row:r,label:label(r),room:roomKey(r)}]));
    const students=rows.filter(r=>roomKey(r)===localRoom&&people.has(r.ID)).map(r=>people.get(r.ID)).sort((a,b)=>compare(a.id,b.id));
    const localIds=new Set(students.map(p=>p.id)),rooms=new Map(),edges=new Map();
    for(const p of people.values())if(!rooms.has(p.room))rooms.set(p.room,{id:p.room,label:roomLabel(p.row),row:p.row});
    const available={relations:false,bullying:false,mediation:false},preserved={relations:false,bullying:false,mediation:false};
    const add=(from,link,kind,weight)=>{
      if(from===link.id||!people.has(link.id)||!kinds.includes(kind)||![1,2].includes(weight))return;
      const key=JSON.stringify([from,link.id,kind]);
      if(!edges.has(key))edges.set(key,{from,to:link.id,kind,weight});
    };
    for(const p of people.values()){
      const r=p.row;
      for(const [kind,field] of [['relations','relaciones_red'],['bullying','bullying_red'],['mediation','mediacion_red']])if(Object.hasOwn(r,field))preserved[kind]=true;
      if(Array.isArray(r.relaciones_red)){
        available.relations=true;
        if(r.respondio!=='No')for(const e of r.relaciones_red)if(['amistad','rechazo'].includes(e.tipo))add(p.id,e,e.tipo==='amistad'?'pos':'neg',e.intensidad);
      }
      if(Array.isArray(r.bullying_red)){available.bullying=true;for(const e of r.bullying_red)add(p.id,e,'flag',1);}
      if(Array.isArray(r.mediacion_red)){available.mediation=true;for(const e of r.mediacion_red)if(['positiva','negativa'].includes(e.tipo))add(p.id,e,e.tipo==='positiva'?'med':'medNeg',e.intensidad);}
    }
    // Older readers normalize an absent relationship list to null. When no
    // lists survive, retain historical scalar totals without inventing edges.
    preserved.relations=available.relations;
    for(const e of edges.values())e.mutual=edges.has(JSON.stringify([e.to,e.from,e.kind]));
    const all=[...edges.values()].sort((a,b)=>compare(a.from,b.from)||compare(a.to,b.to)||kinds.indexOf(a.kind)-kinds.indexOf(b.kind));
    const incoming=all.filter(e=>localIds.has(e.to));
    const external=[...new Set(incoming.filter(e=>!localIds.has(e.from)).map(e=>people.get(e.from).room))].sort(compare).map(id=>rooms.get(id));
    const network={students,people,rooms,edges:incoming,external,available,preserved,localIds,localRoom,restricted,anonymous:[],externalCounts:new Map()};
    if(restricted){
      // Only a complete class from the current observed-centre converter can
      // support this subtraction. Legacy totals alone never identify a source.
      const current=students.every(p=>p.row.ambito_nominaciones==='centro'&&p.row.escala_indicadores==='centro_observado_v1'&&p.row.n_clase===students.length&&Object.hasOwn(p.row,'bullying_red')&&Object.hasOwn(p.row,'mediacion_red'));
      if(current)for(const p of students){
        const values={};
        for(const kind of kinds){
          const field=kindField(kind)==='relations'?'relaciones_red':kind==='flag'?'bullying_red':'mediacion_red';
          const contract=students.every(s=>Array.isArray(s.row[field])||s.row[field]===null&&s.row.respondio==='No'),total=p.row[fields[kind]];
          const internal=incoming.filter(e=>e.to===p.id&&e.kind===kind).length;
          if(!contract||!Number.isInteger(total)||total<internal)continue;
          values[kind]=total-internal;
          if(values[kind])network.anonymous.push({from:null,to:p.id,kind,weight:1,count:values[kind],anonymous:true,mutual:false});
        }
        network.externalCounts.set(p.id,values);
      }
    }
    return network;
  }
  function scope(network,{outside=true,hidden=new Set()}={}){
    const edges=network.edges.filter(e=>network.localIds.has(e.from)||(outside&&!hidden.has(network.people.get(e.from).room)));
    const sources=[...network.people.values()].filter(p=>network.localIds.has(p.id)||(outside&&!hidden.has(p.room)));
    const known={relations:sources.some(p=>p.row.respondio!=='No'&&Array.isArray(p.row.relaciones_red)),bullying:sources.some(p=>Array.isArray(p.row.bullying_red)),mediation:sources.some(p=>Array.isArray(p.row.mediacion_red))};
    const counts=new Map(network.students.map(p=>[p.id,Object.fromEntries(kinds.map(kind=>[kind,known[kindField(kind)]?0:null]))]));
    for(const e of edges)counts.get(e.to)[e.kind]++;
    for(const [id,values] of network.externalCounts||[])for(const [kind,value] of Object.entries(values))counts.get(id)[kind]=(counts.get(id)[kind]??0)+value;
    return {edges:[...edges,...network.anonymous||[]],counts,known};
  }
  function measureLabel(text){
    if(typeof document!=='undefined'){
      const ctx=document.createElement('canvas').getContext('2d');
      if(ctx){ctx.font='600 14px system-ui';return Math.ceil(ctx.measureText(text).width)+32;}
    }
    return Array.from(text).reduce((sum,ch)=>sum+(/[MWÁÉÓÚ]/.test(ch)?12:/[ilI. ]/.test(ch)?4:8),32);
  }
  function geometry(network){
    const allCounts=scope(network).counts;
    const students=network.students.map(p=>{
      const received=allCounts.get(p.id),r=p.row;
      const maximum=kind=>Math.max(received[kind],finite(r[fields[kind]])?r[fields[kind]]:0);
      return {id:token('s',p.id),width:Math.max(92,measureLabel(p.label)),height:38,
        margin:Math.max(8+width(maximum('flag')),12+width(maximum('med'))+width(maximum('medNeg'))),
        pos:finite(r.amistad_recibida_n)?r.amistad_recibida_n:network.available.relations?received.pos:null,
        neg:finite(r.rechazo_recibido_n)?r.rechazo_recibido_n:network.available.relations?received.neg:null};
    });
    const rooms=network.external.map(r=>({id:token('r',r.id),width:Math.max(136,measureLabel(r.label)),height:46}));
    if(network.anonymous?.length)rooms.push({id:'a:outside',width:154,height:46});
    const layout=L.layout(students,rooms);
    layout.byToken=new Map([...layout.nodes,...layout.ports].map(n=>[n.id,n]));
    layout.obstacles=[...layout.nodes,...layout.ports];layout.routes=new Map();
    return layout;
  }
  function view(){
    return `<section class="arco-network" aria-label="Red del aula">
      <header class="arco-heading"><div><h3>Red del aula</h3><p data-arco-summary></p></div><div class="arco-modes" role="group" aria-label="Vista de la red"><button type="button" data-arco-mode="relations" aria-pressed="true">Relaciones y bullying</button><button type="button" data-arco-mode="mediation" aria-pressed="false">Mediación</button></div></header>
      <div class="arco-layers" role="group" aria-label="Tipos de nominación"><button type="button" data-arco-layer="flag">Nominaciones como víctima</button><button type="button" data-arco-layer="neg">Relaciones negativas</button><button type="button" data-arco-layer="pos">Relaciones positivas</button><button type="button" data-arco-layer="med" hidden>Buena mediación</button><button type="button" data-arco-layer="medNeg" hidden>Mala mediación</button></div>
      <div class="arco-tools"><label data-arco-outside-label><input type="checkbox" data-arco-outside> Otras aulas autorizadas</label><label data-arco-mutual-label><input type="checkbox" data-arco-mutual> Solo mutuas</label><div class="arco-zoom" aria-label="Tamaño de la red"><button type="button" data-arco-zoom="out" aria-label="Reducir la red">−</button><button type="button" data-arco-zoom="in" aria-label="Ampliar la red">+</button><button type="button" data-arco-zoom="fit">Ajustar</button></div></div>
      <p class="arco-notice" data-arco-notice hidden></p><details class="arco-hidden" data-arco-hidden hidden><summary>Aulas ocultas</summary><div data-arco-restore></div></details>
      <p class="arco-mobile-hint">Amplía para leer los nombres y desliza para explorar.</p><div class="arco-scroll" tabindex="0" role="region" aria-label="Red del aula; amplía o desplázate para explorar"><div data-arco-drawing></div></div>
      <div class="arco-legend" data-arco-legend></div>
      <section class="arco-inspector" aria-label="Detalle de las conexiones"><div class="arco-inspector-heading"><h4 data-arco-title>Explorar conexiones</h4><label>Ver conexiones de<select data-arco-picker><option value="">Toda el aula</option></select></label><button type="button" class="quiet" data-arco-clear hidden>Quitar selección</button></div><div data-arco-detail></div></section>
      <details class="arco-help"><summary>Cómo leer la red</summary><p>La flecha sale de quien nombra y llega a la persona nombrada. Las nominaciones como víctima no identifican a quien agrede.</p><p>Las posiciones son orientativas: más menciones positivas hacia arriba y más negativas hacia la izquierda. Se usan los recuentos disponibles del colegio. La distancia entre dos tarjetas no mide su relación. Los filtros mantienen las posiciones.</p><p>El relleno indica la respuesta sobre sí mismo; el borde, las nominaciones recibidas de otras personas. Un borde discontinuo indica que no consta respuesta al cuestionario. «Solo mutuas» filtra las flechas, no los recuentos de los bordes.</p></details>
    </section>`;
  }
  function endpoint(network,id){const p=network.people.get(id);return network.localIds.has(id)?token('s',id):token('r',p.room);}
  function sourceEndpoint(network,edge){return edge.anonymous?'a:outside':endpoint(network,edge.from);}
  function visibleEdges(network,state,scoped){return scoped.edges.filter(e=>state.layers.has(e.kind)&&(state.mode==='mediation'||!state.mutual||e.mutual));}
  function countFor(network,counts,p,kind){
    if(network.restricted&&!Object.hasOwn(network.externalCounts.get(p.id)||{},kind))return finite(p.row[fields[kind]])?p.row[fields[kind]]:null;
    return network.preserved[kindField(kind)]?counts.get(p.id)[kind]:finite(p.row[fields[kind]])?p.row[fields[kind]]:null;
  }
  function bundles(network,edges){
    const grouped=new Map();
    for(const e of edges){
      const from=sourceEndpoint(network,e),to=endpoint(network,e.to),weight=e.anonymous?0:['pos','neg','med','medNeg'].includes(e.kind)?e.weight:1;
      const key=JSON.stringify([from,to,e.kind,weight]);
      if(!grouped.has(key))grouped.set(key,{from,to,kind:e.kind,weight,count:0});grouped.get(key).count+=e.count||1;
    }
    return [...grouped.values()];
  }
  function rect(n,pad,attrs){return `<rect x="${-n.width/2-pad}" y="${-n.height/2-pad}" width="${n.width+2*pad}" height="${n.height+2*pad}" rx="${n.height/2+pad}" ${attrs}/>`;}
  function cardAnchor(card,toward,pad){
    const dx=toward.x-card.x,dy=toward.y-card.y,hh=card.height/2+pad,straight=(card.width-card.height)/2;
    let lo=0,hi=2;
    const inside=t=>Math.max(0,Math.abs(dx*t)-straight)**2+(dy*t)**2<=hh**2;
    while(inside(hi))hi*=2;
    for(let i=0;i<36;i++){const mid=(lo+hi)/2;if(inside(mid))lo=mid;else hi=mid;}
    return {x:card.x+dx*hi,y:card.y+dy*hi};
  }
  function visiblePath(path,from,to,fromPad,toPad){
    if(!path)return '';
    const values=path.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number),points=[];
    for(let i=0;i<values.length;i+=2)points.push({x:values[i],y:values[i+1]});
    points.unshift(cardAnchor(from,points[0],fromPad+2));points.push(cardAnchor(to,points.at(-1),toPad+2));
    const xy=p=>`${Number(p.x.toFixed(2))} ${Number(p.y.toFixed(2))}`;
    let d='M '+xy(points[0]);
    // At most 3 units of corner rounding within the route's 4-unit clearance.
    for(let i=1;i<points.length-1;i++){
      const a=points[i-1],b=points[i],c=points[i+1],ab=Math.hypot(a.x-b.x,a.y-b.y),bc=Math.hypot(c.x-b.x,c.y-b.y),r=Math.min(3,ab/3,bc/3);
      if(r<.01){d+=' L '+xy(b);continue;}
      const entry={x:b.x+(a.x-b.x)/ab*r,y:b.y+(a.y-b.y)/ab*r},exit={x:b.x+(c.x-b.x)/bc*r,y:b.y+(c.y-b.y)/bc*r};
      d+=' L '+xy(entry)+' Q '+xy(b)+' '+xy(exit);
    }
    return d+' L '+xy(points.at(-1));
  }
  function drawing(network,layout,state,scoped,visible){
    const definitions=kinds.map(k=>`<marker id="arco-arrow-${k}" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M 0 0 L 8 4 L 0 8 Z" fill="${color[k]}"/></marker>`).join('');
    const related=new Set(state.chosen?[state.chosen]:[]);
    const activeBundles=bundles(network,visible);
    for(const e of activeBundles)if(e.from===state.chosen||e.to===state.chosen){related.add(e.from);related.add(e.to);}
    const visiblePad=id=>{
      if(!id.startsWith('s:'))return 0;
      const p=network.people.get(id.slice(2)),size=kind=>width(countFor(network,scoped.counts,p,kind));
      if(state.mode!=='mediation')return state.layers.has('flag')&&size('flag')?3+size('flag'):0;
      const good=state.layers.has('med')?size('med'):0,poor=state.layers.has('medNeg')?size('medNeg'):0;
      return (good?3+good:0)+(poor?3+poor:0);
    };
    const lines=activeBundles.map(e=>{
      const from=layout.byToken.get(e.from),to=layout.byToken.get(e.to),key=JSON.stringify([e.from,e.to,e.kind,e.weight]);
      if(!from||!to)return '';
      if(!layout.routes.has(key))layout.routes.set(key,L.route(from,to,layout.obstacles,{offset:(kinds.indexOf(e.kind)-2)*3+(e.weight-1)*3}));
      const selected=!!state.chosen&&(state.chosen===e.from||state.chosen===e.to),muted=!!state.chosen&&!selected;
      const path=visiblePath(layout.routes.get(key),from,to,visiblePad(e.from),visiblePad(e.to));
      return `<path class="arco-edge${muted?' is-muted':''}${selected?' is-highlighted':''}" data-arco-from="${E(e.from)}" data-arco-to="${E(e.to)}" data-arco-kind="${e.kind}" data-arco-count="${e.count}" d="${E(path)}" stroke="${color[e.kind]}" stroke-width="${e.kind==='flag'?2.4:e.weight===2?3.5:1.6}" ${e.kind==='flag'?'stroke-dasharray="2 4"':['neg','medNeg'].includes(e.kind)?'stroke-dasharray="7 5"':''} marker-end="url(#arco-arrow-${e.kind})"/>`;
    }).join('');
    const nodes=network.students.map(p=>{
      const id=token('s',p.id),n=layout.byToken.get(id),counts=Object.fromEntries(kinds.map(k=>[k,countFor(network,scoped.counts,p,k)])),med=state.mode==='mediation';
      const own=Array.isArray(p.row.mediacion_red)?p.row.mediacion_red.find(e=>e.id===p.id):null;
      const self=med?(own?(own.tipo==='positiva'?'med':'medNeg'):null):state.layers.has('flag')&&p.row.bullying_autorreporte==='Sí'?'flag':null;
      const selected=state.chosen===id,muted=!!state.chosen&&!related.has(id),absent=p.row.respondio==='No';
      const ring=(kind,pad)=>{const w=width(counts[kind]);return w?rect(n,pad+w/2,`class="arco-ring" data-arco-ring="${kind}" fill="none" stroke="${color[kind]}" stroke-width="${w}" ${absent?'stroke-dasharray="5 4"':''}`):'';};
      const rings=med?(state.layers.has('med')?ring('med',3):'')+(state.layers.has('medNeg')?ring('medNeg',3+(state.layers.has('med')&&width(counts.med)?width(counts.med)+3:0)):''):state.layers.has('flag')?ring('flag',3):'';
      const desc=med?`${p.label} · Buena mediación: ${counts.med??'sin dato'} · Mala mediación: ${counts.medNeg??'sin dato'}`:state.layers.has('flag')?`${p.label} · Nominaciones como víctima: ${counts.flag??'sin dato'} · Autorreporte: ${p.row.bullying_autorreporte??'sin dato'}`:`${p.label} · Buenas relaciones: ${counts.pos??'sin dato'} · Malas relaciones: ${counts.neg??'sin dato'}`;
      return `<g class="arco-student${selected?' is-selected':''}${muted?' is-muted':''}" data-arco-token="${E(id)}" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${E(desc)}" transform="translate(${n.x} ${n.y})"><title>${E(desc)}</title>${rect(n,n.margin,'class="arco-focus"')}${rings}${rect(n,0,`class="arco-card" fill="${self?color[self]:'#fffdfb'}" stroke="${self?color[self]:'#8b807a'}" stroke-width="1.5" ${absent?'stroke-dasharray="5 4"':''}`)}<text class="arco-name" text-anchor="middle" dominant-baseline="central" fill="${self&&self!=='medNeg'?'#fff':'#302722'}">${E(p.label)}</text></g>`;
    }).join('');
    const roomTokens=new Set(activeBundles.filter(e=>e.from.startsWith('r:')).map(e=>e.from));
    const rooms=network.external.filter(r=>roomTokens.has(token('r',r.id))).map(r=>{
      const id=token('r',r.id),n=layout.byToken.get(id),count=activeBundles.filter(e=>e.from===id).reduce((sum,e)=>sum+e.count,0);
      const description=count+' '+(count===1?'mención':'menciones');
      return `<g class="arco-room${state.chosen===id?' is-selected':''}" data-arco-token="${E(id)}" role="button" tabindex="0" aria-pressed="${state.chosen===id}" aria-label="${E('Desde '+r.label+' · '+description)}" transform="translate(${n.x} ${n.y})">${rect(n,5,'class="arco-focus"')}${rect(n,0,'fill="#f6f0e9" stroke="#bca99d"')}<text text-anchor="middle" y="-3" class="arco-room-name">${E(r.label)}</text><text text-anchor="middle" y="13" class="arco-room-count">${description}</text></g>`;
    }).join('');
    const anonymousCount=activeBundles.filter(e=>e.from==='a:outside').reduce((n,e)=>n+e.count,0),outside=layout.byToken.get('a:outside');
    const anonymous=anonymousCount&&outside?`<g class="arco-external${state.chosen==='a:outside'?' is-selected':''}" data-arco-token="a:outside" role="button" tabindex="0" aria-pressed="${state.chosen==='a:outside'}" aria-label="Fuera del aula · ${anonymousCount} menciones" transform="translate(${outside.x} ${outside.y})">${rect(outside,5,'class="arco-focus"')}${rect(outside,0,'fill="#f6f0e9" stroke="#bca99d"')}<text text-anchor="middle" y="-3" class="arco-room-name">Fuera del aula</text><text text-anchor="middle" y="13" class="arco-room-count">${anonymousCount} ${anonymousCount===1?'mención':'menciones'}</text></g>`:'';
    return `<svg class="arco-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" role="group" aria-label="Red del aula con nombres abreviados"><defs>${definitions}</defs><rect class="arco-field" x="${layout.field.x}" y="${layout.field.y}" width="${layout.field.width}" height="${layout.field.height}" rx="20"/><g class="arco-edges" aria-hidden="true">${lines}</g>${rooms}${anonymous}${nodes}</svg>`;
  }
  function restoreView(network,saved,initialRelations){
    saved=saved&&typeof saved==='object'?saved:{};
    const list=value=>Array.isArray(value)?value:[];
    const relations=list(saved.relations).filter(k=>['flag','pos','neg'].includes(k));
    const mediation=Array.isArray(saved.mediation)?saved.mediation.filter(k=>['med','medNeg'].includes(k)):['med','medNeg'];
    const external=new Set(network.external.map(r=>r.id));
    const mode=saved.mode==='mediation'?'mediation':'relations';
    const layers=new Set(relations.includes('flag')?['flag']:relations.length?relations:initialRelations?['pos','neg']:['flag']);
    const outside=!network.restricted&&saved.outside===true;
    const hidden=new Set(network.restricted?[]:list(saved.hidden).filter(id=>external.has(id)));
    const chosen=typeof saved.chosen==='string'&&(
      saved.chosen.startsWith('s:')&&network.localIds.has(saved.chosen.slice(2))||
      saved.chosen.startsWith('r:')&&outside&&external.has(saved.chosen.slice(2))&&!hidden.has(saved.chosen.slice(2))||
      saved.chosen==='a:outside'&&network.anonymous.length
    )?saved.chosen:null;
    return {mode,relations:layers,mediation:new Set(mediation),chosen,outside,hidden,
      mutual:saved.mutual===true&&!layers.has('flag'),
      zoom:finite(saved.zoom)?Math.max(.5,Math.min(6,saved.zoom)):1,
      scrollLeft:finite(saved.scrollLeft)?Math.max(0,saved.scrollLeft):0,
      scrollTop:finite(saved.scrollTop)?Math.max(0,saved.scrollTop):0};
  }
  function mount(panel,rows,contextRows,{restricted=false,initialRelations=false,initialState=null,onStateChange=()=>{},onStudent=()=>{},onRoom=()=>{}}={}){
    if(!panel)return;
    const network=model(rows,contextRows,{restricted}),layout=geometry(network);
    if(!network.students.length){panel.innerHTML='<p>No hay estudiantes en esta aula.</p>';return;}
    const $=selector=>panel.querySelector(selector);
    const restored=restoreView(network,initialState,initialRelations);
    const modes={relations:restored.relations,mediation:restored.mediation};
    const state={mode:restored.mode,layers:modes[restored.mode],chosen:restored.chosen,outside:restored.outside,hidden:restored.hidden,mutual:restored.mutual};
    const picker=$('[data-arco-picker]');
    picker.innerHTML='<option value="">Toda el aula</option>'+network.students.map(p=>`<option value="${E(token('s',p.id))}">${E(p.label)}</option>`).join('');
    if(restricted)$('[data-arco-outside-label]').remove();
    else $('[data-arco-outside-label]').hidden=network.external.length===0;
    let zoom=restored.zoom;
    const scroll=$('.arco-scroll');
    const getState=()=>({mode:state.mode,relations:[...modes.relations],mediation:[...modes.mediation],chosen:state.chosen,
      outside:state.outside,hidden:[...state.hidden],mutual:state.mutual,zoom,scrollLeft:scroll.scrollLeft,scrollTop:scroll.scrollTop});
    const publish=()=>onStateChange(getState());
    const setSize=()=>{$('[data-arco-drawing]').style.width=`min(${zoom*100}%, calc((70dvh - 2px) * ${layout.width/layout.height*zoom}))`;};
    setSize();
    function renderDetail(scoped,visible){
      const med=state.mode==='mediation',flag=state.layers.has('flag'),detail=$('[data-arco-detail]'),local=state.chosen?.startsWith('s:'),anonymous=state.chosen==='a:outside',id=state.chosen?.slice(2);
      $('[data-arco-clear]').hidden=!state.chosen;picker.value=local?state.chosen:'';
      if(!state.chosen){$('[data-arco-title]').textContent='Explorar conexiones';detail.innerHTML='<p>Selecciona un estudiante para ver quién nombra a quién.</p>';return;}
      const person=local?network.people.get(id):null,room=!local&&!anonymous?network.rooms.get(id):null;
      const personLink=(p,heading=false)=>`<button type="button" class="arco-person${heading?' arco-person-heading':''}" data-arco-person-open="${E(p.id)}" aria-label="Ver ficha de ${E(p.label)}"><span>${E(p.label)}</span>${heading?'<small>Ver ficha del estudiante ↗</small>':''}</button>`;
      $('[data-arco-title]').innerHTML=local?personLink(person,true):E(anonymous?'Fuera del aula':'Desde '+room.label);
      const selectedKinds=med?['med','medNeg'].filter(k=>state.layers.has(k)):flag?['flag']:['pos','neg'].filter(k=>state.layers.has(k));
      const originFor=kind=>{
        const value=countFor(network,scoped.counts,person,kind),external=network.externalCounts.get(id)||{},split=restricted&&Object.hasOwn(external,kind);
        return split?`${value-external[kind]} de su aula${external[kind]?' · '+external[kind]+' de fuera del aula':''}`:restricted||!network.preserved[kindField(kind)]?'Recuento del colegio · origen no disponible':state.outside?'En las aulas incluidas':'En su aula';
      };
      const totals=local?selectedKinds.map(kind=>{
        const value=countFor(network,scoped.counts,person,kind);
        const descriptions={flag:'nominaciones como víctima',pos:'buenas relaciones',neg:'malas relaciones',med:'nominaciones de buena mediación',medNeg:'nominaciones de mala mediación'};
        const description=value===1?{flag:'nominación como víctima',pos:'buena relación',neg:'mala relación',med:'nominación de buena mediación',medNeg:'nominación de mala mediación'}[kind]:descriptions[kind];
        const origin=originFor(kind);
        return `<div class="arco-total"><strong>${value??'Sin dato'}</strong><span>${E(description)}</span><small>${E(origin)}</small></div>`;
      }).join(''):'';
      const self=local?(med?(Array.isArray(person.row.mediacion_red)?person.row.mediacion_red.find(e=>e.id===id)?.tipo||'No se incluye':'Sin dato'):person.row.bullying_autorreporte??'Sin dato'):null;
      const matches=visible.filter(e=>sourceEndpoint(network,e)===state.chosen||endpoint(network,e.to)===state.chosen);
      const mentions=matches.map(e=>{
        const from=network.people.get(e.from),to=network.people.get(e.to);
        const description=!e.anonymous&&['pos','neg'].includes(e.kind)
          ?`${from.label.split(/\s+/)[0]} indica que tiene una ${e.weight===2?'muy ':''}${e.kind==='pos'?'buena':'mala'} relación con ${to.label.split(/\s+/)[0]}.`
          :!e.anonymous&&e.kind==='flag'?`${from.label.split(/\s+/)[0]} identifica a ${to.label.split(/\s+/)[0]} como posible víctima.`
          :(e.weight===2&&e.kind!=='flag'?'Muy '+names[e.kind].toLocaleLowerCase('es'):names[e.kind]);
        return `<li><div class="arco-mention-people">${e.anonymous?'<span class="arco-anonymous-name">Fuera del aula</span>':personLink(from)}<span aria-label="nombra a" class="arco-mention-arrow">→</span>${personLink(to)}</div><small>${e.anonymous?e.count+' '+(e.count===1?'mención':'menciones')+' · ':''}${E(description)}${!e.anonymous&&from.room!==network.localRoom?' · Desde '+E(network.rooms.get(from.room).label):''}${e.anonymous&&e.kind!=='flag'?' · Intensidad no disponible':''}</small></li>`;
      }).join('');
      let studentSummary='';
      if(local&&flag){
        const peers=countFor(network,scoped.counts,person,'flag'),selfValue=person.row.respondio==='No'?'Sin dato':['Sí','No'].includes(self)?self.toLocaleUpperCase('es'):self;
        const received=peers==null?'Sin dato':peers>0?`SÍ, ${peers} ${peers===1?'compañero':'compañeros'}`:'NO';
        const stat=(question,value,note='')=>`<div class="student-reference-stat"><span>${E(question)}</span><strong>${E(value)}</strong>${note?`<small>${E(note)}</small>`:''}</div>`;
        studentSummary=`<div class="arco-bullying student-bullying-sources">${stat('¿Se nombra como víctima?',selfValue)}${stat('¿Recibe nominaciones como víctima de bullying?',received,originFor('flag'))}</div>`;
      }else if(local)studentSummary=`${med?`<div class="arco-self"><span>Valoración propia de mediación</span><strong>${E(self)}</strong></div>`:''}<section class="arco-received"><h5>Menciones recibidas</h5><div class="arco-totals">${totals}</div></section>`;
      const summary=local?studentSummary:anonymous?'<p>Menciones agrupadas sin identificar a quienes las hacen.</p>':`<div class="arco-room-actions"><button type="button" class="quiet" data-arco-room-hide>Ocultar esta aula</button><button type="button" class="quiet" data-arco-room-open>Abrir esta aula →</button></div>`;
      detail.innerHTML=summary+(matches.length?`<h5 class="arco-connections-title">Quién nombra a quién</h5><ul class="arco-mentions" tabindex="0" aria-label="Quién nombra a quién">${mentions}</ul>`:'<p>No hay flechas disponibles para esta selección y estos filtros.</p>');
    }
    function render(notify=true){
      const scoped=scope(network,state),visible=visibleEdges(network,state,scoped),med=state.mode==='mediation';
      if((state.chosen?.startsWith('r:')||state.chosen==='a:outside')&&!visible.some(e=>sourceEndpoint(network,e)===state.chosen))state.chosen=null;
      const focusToken=document.activeElement?.dataset.arcoToken;
      $('[data-arco-drawing]').innerHTML=drawing(network,layout,state,scoped,visible);
      if(focusToken)Array.from(panel.querySelectorAll('[data-arco-token]')).find(el=>el.dataset.arcoToken===focusToken)?.focus({preventScroll:true});
      for(const button of panel.querySelectorAll('[data-arco-mode]'))button.setAttribute('aria-pressed',String(button.dataset.arcoMode===state.mode));
      for(const button of panel.querySelectorAll('[data-arco-layer]')){
        const k=button.dataset.arcoLayer;button.hidden=med!==['med','medNeg'].includes(k);
        button.disabled=k!=='flag'&&!network.available[kindField(k)]&&!network.anonymous.some(e=>e.kind===k);button.setAttribute('aria-pressed',String(state.layers.has(k)));
      }
      $('[data-arco-mutual-label]').hidden=med||state.layers.has('flag');
      $('[data-arco-mutual]').checked=state.mutual;
      if(!restricted)$('[data-arco-outside]').checked=state.outside;
      const mentionCount=visible.reduce((n,e)=>n+(e.count||1),0);
      $('[data-arco-summary]').textContent=`${network.students.length} estudiantes · ${mentionCount} ${mentionCount===1?'mención visible':'menciones visibles'}`;
      const missing=med?!network.preserved.mediation:!network.preserved.bullying;
      const notice=$('[data-arco-notice]');notice.hidden=!missing&&!restricted;
      notice.textContent=(missing?`Este archivo no contiene quién hizo las nominaciones de ${med?'mediación':'bullying'}. Se conservan los recuentos disponibles del colegio.`:'')+(restricted?(missing?' ':'')+'Solo puedes abrir las fichas de tu aula.':'');
      $('[data-arco-legend]').innerHTML=(med?'<span class="arco-key good">Buena mediación</span><span class="arco-key poor">Mala mediación</span><span>Relleno: valoración propia · Borde: nominaciones recibidas</span>':state.layers.has('flag')?'<span class="arco-key self">Autorreporte como víctima</span><span class="arco-key ring">Borde: nominaciones como víctima</span>':'')+'<span class="arco-key absent">Sin respuesta al cuestionario</span>';
      $('[data-arco-hidden]').hidden=!state.hidden.size;
      $('[data-arco-restore]').innerHTML=network.external.filter(r=>state.hidden.has(r.id)).map(r=>`<button type="button" class="quiet" data-arco-restore-room="${E(r.id)}">Mostrar ${E(r.label)}</button>`).join('');
      renderDetail(scoped,visible);
      if(notify)publish();
    }
    const choose=id=>{state.chosen=state.chosen===id?null:id;render();};
    panel.addEventListener('click',event=>{
      const el=event.target.closest('button,[data-arco-token]');if(!el||!panel.contains(el))return;
      if(el.hasAttribute('data-arco-token')){choose(el.dataset.arcoToken);return;}
      if(el.hasAttribute('data-arco-mode')){state.mode=el.dataset.arcoMode;state.layers=modes[state.mode];}
      else if(el.hasAttribute('data-arco-layer')){
        const k=el.dataset.arcoLayer;
        if(k==='flag'){state.layers.clear();state.layers.add('flag');state.mutual=false;$('[data-arco-mutual]').checked=false;}
        else if(['pos','neg'].includes(k)){
          if(state.layers.has(k)){if(state.layers.size>1)state.layers.delete(k);}
          else{state.layers.delete('flag');state.layers.add(k);}
        }else {if(state.layers.has(k))state.layers.delete(k);else state.layers.add(k);}
      }
      else if(el.hasAttribute('data-arco-clear'))state.chosen=null;
      else if(el.hasAttribute('data-arco-room-hide')&&state.chosen?.startsWith('r:')){state.hidden.add(state.chosen.slice(2));state.chosen=null;}
      else if(el.hasAttribute('data-arco-restore-room'))state.hidden.delete(el.dataset.arcoRestoreRoom);
      else if(el.hasAttribute('data-arco-person-open')){const p=network.people.get(el.dataset.arcoPersonOpen);if(p&&(!restricted||network.localIds.has(p.id))){publish();onStudent(p.row);}return;}
      else if(el.hasAttribute('data-arco-room-open')){const r=network.rooms.get(state.chosen?.slice(2));if(!restricted&&r&&network.external.some(x=>x.id===r.id)){publish();onRoom(r.row);}return;}
      else if(el.hasAttribute('data-arco-zoom')){const action=el.dataset.arcoZoom;zoom=action==='fit'?1:action==='in'?Math.min(6,zoom+.25):Math.max(.5,zoom-.25);setSize();publish();return;}
      else return;
      render();
    });
    panel.addEventListener('keydown',event=>{const el=event.target.closest('[data-arco-token]');if(el&&['Enter',' '].includes(event.key)){event.preventDefault();choose(el.dataset.arcoToken);}});
    panel.addEventListener('change',event=>{
      const el=event.target;
      if(el.hasAttribute('data-arco-picker'))state.chosen=el.value||null;
      else if(el.hasAttribute('data-arco-outside')&&!restricted)state.outside=el.checked;
      else if(el.hasAttribute('data-arco-mutual'))state.mutual=el.checked;
      else return;
      render();
    });
    scroll.addEventListener('scroll',publish,{passive:true});
    render(false);
    scroll.scrollLeft=restored.scrollLeft;scroll.scrollTop=restored.scrollTop;
    publish();
    return Object.freeze({getState});
  }
  return Object.freeze({model,scope,geometry,view,mount,drawing,visibleEdges,label});
});
