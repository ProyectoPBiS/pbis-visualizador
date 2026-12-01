/* Coordinator navigation only. Pending tools and documents are not distributed. */
(function(root){
'use strict';
root.PbisPrivateHome={mount({main,actions,icon,onAdmin}){
 const panel=document.createElement('section');panel.className='private-home access-choice';panel.hidden=true;main.before(panel);
 const nav=document.createElement('button');nav.type='button';nav.className='quiet';nav.textContent='← Volver a mi colegio';actions.prepend(nav);
 const tile=(id,title,description,symbol)=>`<button type="button" class="private-tile" id="${id}">${icon(symbol)}<span><strong class="access-title">${title}</strong><small class="access-description">${description}</small></span><b aria-hidden="true">↗</b></button>`;
 function show(screen){
  const results=screen==='results';
  nav.hidden=!results;main.hidden=!results;panel.hidden=results;
  if(results){const target=main.querySelector('h1, input, button');if(target){if(target.tagName==='H1')target.tabIndex=-1;target.focus();}return;}
  panel.innerHTML=`<div class="private-heading"><h1 tabindex="-1">Mi colegio</h1></div><div class="private-tiles two">${tile('coordinator-admin','Administrar el proyecto','Dar acceso a los tutores','file')}${tile('coordinator-results','Visualización','Consultar el estado de mi centro','school')}</div>`;
  panel.querySelector('#coordinator-admin').onclick=()=>onAdmin();
  panel.querySelector('#coordinator-results').onclick=()=>show('results');
  panel.querySelector('h1').focus();
 }
 nav.onclick=()=>show('coordinator');
 return {show,destroy(){panel.remove();nav.remove();}};
}};
})(window);
