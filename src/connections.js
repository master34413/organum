import {domain} from './library.js';
import {html,siteIcon} from './views.js';
import {uiFragment} from './ui-fragment.js';
import {tr,locale} from './i18n.js';
import {icon} from './icons.js';
import {organizationRoute} from './organizations.js';
import {findLink} from './collection-actions.js';
import {linkTags} from './tags.js';
import {connectionIndex} from './connection-index.js';
import {graphState,graphResults,datedEvents} from './graph-model.js';
import {drawOrbit,describe,sourceName,threadRows} from './graph-plot.js';
import {relatedBySource} from './related.js';
import './connections.css';

const types={page:tr('Página'),section:tr('Sección'),post:tr('Publicación'),comment:tr('Comentario'),saved:tr('Guardado')};
const labels={library:tr('Biblioteca'),space:tr('Espacio'),collection:tr('Colección'),tag:tr('Etiqueta'),source:tr('Origen'),link:tr('Enlace')};
const reasons={shared:tr('Etiquetas'),space:tr('Espacio'),collection:tr('Colección'),member:tr('Pertenencia'),tag:tr('Etiqueta'),source:tr('Descubierto en'),search:tr('Buscar…')};
const external=(url,label)=>`<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(label)} ↗</a>`;
const date=value=>new Date(value).toLocaleDateString(locale);
function modal(label,wide=false){
  const panel=document.createElement('dialog'), trigger=document.activeElement;
  panel.className='connections '+(wide?'wide':'drawer');
  panel.setAttribute('aria-label',label);
  document.body.append(panel);
  panel.addEventListener('close',()=>{
    panel.remove();
    if(trigger?.isConnected && document.activeElement===document.body)trigger.focus({preventScroll:true});
  });
  return panel;
}
async function copy(url,notice){
  try{await navigator.clipboard.writeText(url);notice.textContent=tr('URL copiada');}
  catch{notice.textContent=url;}
}
export function showOrigins(context,id,parent){
  const panel=modal(tr('Dónde se encontró el enlace')), $=s=>panel.querySelector(s);
  const stack=[];
  const openSource=kind=>({post:tr('Abrir publicación'),comment:tr('Abrir comentario'),section:tr('Abrir sección')})[kind]||tr('Abrir origen');
  function sourceLabel(ref){
    const url=new URL(ref.url),site=domain(ref.url);
    const host=site==='x.com'?'X':site==='reddit.com'?'Reddit':site;
    const parts=url.pathname.split('/');
    const context=site==='x.com'&&parts[2]==='status'&&parts[1]!=='i'?'@'+parts[1]:site==='reddit.com'&&parts[1]==='r'?'r/'+parts[2]:'';
    return [host,context,types[ref.kind]].filter(Boolean).join(' · ');
  }
  let source=null;
  function enter(nextId,nextSource,trigger){
    stack.push({id,source,count:panel.querySelectorAll('.related-links li').length,scroll:$('.detail-body').scrollTop,key:trigger.dataset.step});
    id=nextId;
    source=nextSource;
    draw();
    $('[data-back]')?.focus({preventScroll:true});
  }
  function back(){
    const prev=stack.pop();
    if(!prev)return;
    id=prev.id;
    source=prev.source;
    draw();
    const target=Array.from(panel.querySelectorAll('[data-step]')).find(b=>b.dataset.step===prev.key);
    if($('.detail-body'))$('.detail-body').scrollTop=prev.scroll;
    (target||$('[data-back]')||$('[data-close]'))?.focus({preventScroll:true});
  }
  panel.addEventListener('cancel',event=>{
    if(stack.length){event.preventDefault();back();}
  });
  function draw(){
    const org=context.org(),item=org && findLink(org,id);
    if(!item){panel.close();return;}
    const {link,collection,space}=item, refs=link.references||[];
    const related=relatedBySource(org,link);
    const previous=stack.at(-1);
    const backLabel=previous?.source ? (previous.count===1?tr('Volver al enlace relacionado'):tr('Volver a los {0} enlaces',previous.count)) : tr('Volver a {0}',previous && findLink(org,previous.id)?.link.title);
    const header=`<header>${previous?' <button data-back>← '+html(backLabel)+'</button>':'<strong>'+tr('Detalles del enlace')+'</strong>'}
      <button aria-label="${tr('Cerrar')}" data-close>×</button></header>`;
    const bindHeader=()=>{
      $('[data-close]').onclick=()=>panel.close();
      if(previous)$('[data-back]').onclick=back;
    };
    const list=related.get(source);
    if(list?.length){
      const kind=refs.find(ref=>ref.url===source).kind;
      const heading={post:tr('De la misma publicación'),comment:tr('Del mismo comentario'),section:tr('De la misma sección')}[kind]||tr('De la misma página');
      panel.replaceChildren(uiFragment(`${header}
        <div class="detail-body"><h2>${heading}</h2>
        <small>${html(sourceName(source))} · ${tr('{0} guardados en total',list.length+1)}</small>
        ${external(source,openSource(kind))}
        <ol class="related-links">${list.map(({link:l,collection:c,space:s})=>`<li>
          <button data-step="link-${html(l.id)}">${siteIcon(l)}<span><strong>${html(l.title||l.url)}</strong>
          <small>${html(s.name)} / ${html(c.name)}</small></span>›</button></li>`).join('')}</ol></div>`));
      bindHeader();
      panel.querySelectorAll('.related-links button').forEach((b,i)=>b.onclick=()=>enter(list[i].link.id,null,b));
      return;
    }
    source=null;
    panel.replaceChildren(uiFragment(`${header}
      <div class="detail-body"><div class="origin-title">${siteIcon(link)}<div><h2>${html(link.title||domain(link.url))}</h2><small title="${html(link.url)}">${html(domain(link.url))}</small></div></div>
        <button data-go title="${html(org.name)}">${icon('folder')}${html(space.name)} / ${html(collection.name)}</button>
        <div class="detail-tags">${linkTags(org,link).map(t=>`<span>${html(t.name)}</span>`).join('')}</div>
        ${link.dateSource==='captured'&&Number.isFinite(Date.parse(link.createdAt))?`<small>${tr('Guardado')} · ${date(link.createdAt)}</small>`:''}
        <h3>${refs.length?tr('Encontrado en'):tr('Sin origen guardado')}</h3>
        ${refs.length?refs.map((r,i)=>{
          const count=related.get(r.url).length;
          return `<article><strong>${html(sourceLabel(r))}</strong>
          <small>${date(r.at)} · ${html(new URL(r.url).pathname)}</small>
          ${external(r.url,openSource(r.kind))}
          ${count ? '<button class="related-open" data-step="ref-'+i+'">'+(count===1?tr('Ver el otro enlace'):tr('Ver los otros {0} enlaces',count))+' →</button>' : '<small>'+tr('Es el único enlace guardado de este origen.')+'</small>'}
          <details><summary>${tr('Quitar referencia')}</summary><p>${tr('Se quitará el origen. El enlace seguirá guardado.')}</p>
          <button data-remove="${i}">${tr('Quitar referencia')}</button></details></article>`;
        }).join(''):tr('Conserva el origen al guardar una selección para verlo aquí.')}
      </div>
      <span role="status"></span>
      <footer>${!parent && context.graph?`<button data-map>${tr('Vista gráfica')}</button>`:''}
      <button data-copy>${tr('Copiar URL')}</button>${external(link.url,tr('Abrir enlace'))}</footer>`));
    bindHeader();
    for(const b of panel.querySelectorAll('.related-open'))b.onclick=()=>enter(id,refs[Number(b.dataset.step.slice(4))].url,b);
    $('[data-copy]').onclick=()=>copy(link.url,$('[role=status]'));
    $('[data-go]').onclick=()=>{
      panel.close();parent?.close();
      document.querySelector('dialog.command-search[open]')?.close();
      context.navigate(organizationRoute(org.id,'collection',collection.id));
    };
    if($('[data-map]'))$('[data-map]').onclick=()=>{panel.close();showGraph(context,id);};
    for(const button of panel.querySelectorAll('[data-remove]'))button.onclick=async()=>{
      const pos=Number(button.dataset.remove);
      try{
        await context.remove(id,refs[pos]);
        draw();$('[role=status]').textContent=tr('Origen eliminado');parent?.dispatchEvent(new Event('refresh'));
        (panel.querySelectorAll('summary')[Math.max(0,pos-1)]||$('[data-close]'))?.focus();
      }catch{$('[role=status]').textContent=tr('El destino cambió. Vuelve a elegirlo.');}
    };
  }
  panel.addEventListener('refresh',draw);
  draw();
  if(panel.children.length)panel.showModal();else panel.remove();
}

const cached=new WeakMap();
export function showGraph(context,id,collectionId){
  const panel=modal(tr('Vista gráfica'),true), $=s=>panel.querySelector(s);
  const start=id?'link:'+id:collectionId?'collection:'+collectionId:'library:'+context.org().id;
  let state=graphState(start,collectionId),index,worker,selected,perPage=8;
  const history=[];
  panel.replaceChildren(uiFragment(`
    <header><button data-back>← ${tr('Volver')}</button><strong>${tr('Vista gráfica')}</strong>
      <span data-totals></span><button data-full aria-pressed="false">${tr('Pantalla completa')}</button>
      <button data-close aria-label="${tr('Cerrar')}">×</button></header>
    <div class="graph-tools">
      <div class="graph-modes"><button data-root>${tr('General')}</button><button data-local>${tr('Local')}</button><button data-source>${tr('Origen')}</button></div>
      <input type="search" placeholder="${tr('Buscar en tu biblioteca…')}" aria-label="${tr('Buscar en tu biblioteca')}">
      <button data-filters aria-expanded="false">${tr('Filtros')}</button>
      <button data-list>${tr('Lista')}</button>
    </div>
    <div class="graph-options" hidden>
      <label>${tr('Origen')}<select data-field="source"></select></label>
      <label>${tr('Dominio de destino')}<select data-field="host"></select></label>
      <label>${tr('Etiqueta')}<select data-field="tag"></select></label>
      <label>${tr('Mostrar')}<select data-field="kind"><option value="">${tr('Todos')}</option>${Object.entries(labels).slice(1).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      ${['collection','tag','source'].map(k=>`<label><input type="checkbox" checked data-kind-filter="${k}"> ${labels[k]}</label>`).join('')}
      <label>${tr('Nodos visibles')} <input type="range" min="3" max="8" value="8"></label>
      <button data-reset>${tr('Quitar filtros')}</button><button data-done>${tr('Listo')}</button>
    </div>
    <div class="graph-chips"></div>
    <div class="graph-title"><h3 tabindex="-1" aria-live="polite">${tr('Cargando…')}</h3>
      <button data-isolate>${tr('Aislar conexiones')}</button>
      <button data-history>${tr('Historial experimental')}</button>
      <button data-detail>${tr('Descubierto en')}</button></div>
    <div class="graph-stage"></div>
    <div class="node-preview" role="status"></div>
    <footer><label>${tr('Distancia')} <select data-depth><option>1</option><option>2</option><option>3</option></select></label>
      <button data-prev aria-label="${tr('Anterior')}">‹</button><span></span><button data-next aria-label="${tr('Siguiente')}">›</button>
      <button data-minus aria-label="${tr('Alejar')}">−</button><output>100 %</output><button data-plus aria-label="${tr('Acercar')}">+</button>
      <button data-center>${tr('Centrar selección')}</button></footer>
    <div class="node-menu" role="group" aria-label="${tr('Acciones')}" hidden></div>`));
  const stage=$('.graph-stage'),search=$('[type=search]'),menu=$('.node-menu'),options=$('.graph-options');
  const current=()=>index.nodes.get(state.key);
  const hint=node=>$('.node-preview').textContent=node?[describe(node),node.url||node.path||(node.kind==='source'?node.id:''),node.path].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · '):'';
  function push(){
    history.push({state:structuredClone(state),top:stage.scrollTop,left:stage.scrollLeft,focus:document.activeElement.dataset.node,selected,options:!options.hidden});
  }
  function go(key,mode='local',scope=state.scope){
    if(!index?.nodes.has(key))return;
    push();
    state=graphState(key,scope);
    state.mode=mode;
    selected=null;stage.scrollTo(0,0);toggleOptions(false);draw();$('h3').focus();
  }
  function back(){
    const prev=history.pop();if(!prev)return;
    state=prev.state;selected=prev.selected;toggleOptions(prev.options);draw();
    stage.scrollTo(prev.left,prev.top);
    (Array.from(stage.querySelectorAll('[data-node]')).find(b=>b.dataset.node===prev.focus)||$('h3')).focus({preventScroll:true});
  }
  function choose(n){
    if(n.kind==='library')go(n.key,'general','');
    else if(n.kind==='source')go(n.key,'origin');
    else go(n.key,'local',n.kind==='collection'?n.id:state.scope);
  }
  function isolate(n){
    go(n.key);state.isolated=true;draw();
  }
  function toggleOptions(open){
    options.hidden=!open;
    $('[data-filters]').setAttribute('aria-expanded',String(open));
  }
  function reset(){
    Object.assign(state,{source:'',host:'',tag:'',kind:'',hidden:[],offset:0,cap:8});draw();
  }
  function center(){
    stage.scrollTo((stage.scrollWidth-stage.clientWidth)/2,(stage.scrollHeight-stage.clientHeight)/2);
    (stage.querySelector('.core')||stage.querySelector('button'))?.focus({preventScroll:true});
  }
  function menuFor(event,n,trigger){
    if(n.kind!=='link')return;
    event.preventDefault();event.stopPropagation();
    menu.replaceChildren();
    function add(label,action){
      const btn=document.createElement('button');
      btn.textContent=label;
      btn.onclick=()=>{menu.hidden=true;trigger.focus();action();};
      menu.append(btn);
    }
    add(tr('Detalles del enlace'),()=>showOrigins(context,n.id,panel));
    add(tr('Abrir enlace'),()=>window.open(n.url,'_blank','noopener,noreferrer'));
    add(tr('Copiar URL'),()=>copy(n.url,$('.node-preview')));
    add(tr('Aislar conexiones'),()=>isolate(n));
    add(tr('Centrar selección'),()=>choose(n));
    menu.hidden=false;
    const box=trigger.getBoundingClientRect(),bounds=panel.getBoundingClientRect();
    menu.style.left=Math.max(8,Math.min(bounds.width-menu.offsetWidth-12,box.left-bounds.left+20))+'px';
    menu.style.top=Math.max(8,Math.min(bounds.height-menu.offsetHeight-12,box.top-bounds.top+20))+'px';
    menu.firstChild.focus();
    menu.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();menu.hidden=true;trigger.focus();}
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();
        (e.key==='ArrowDown'?e.target.nextSibling||menu.firstChild:e.target.previousSibling||menu.lastChild).focus();
      }
    };
  }
  function draw(){
    if(!index)return;
    menu.hidden=true;hint(null);
    if(!current())state=graphState(index.root);
    const n=current(),timeline=state.mode==='history';
    search.value=state.query;
    for(const field of options.querySelectorAll('[data-field]'))field.value=state[field.dataset.field];
    for(const field of options.querySelectorAll('[data-kind-filter]'))field.checked=!state.hidden.includes(field.dataset.kindFilter);
    $('[type=range]').value=state.cap;
    $('[data-depth]').value=state.depth;
    $('[data-depth]').disabled=state.isolated || timeline;
    $('[data-back]').disabled=!history.length;
    $('[data-root]').setAttribute('aria-pressed',state.mode==='general');
    $('[data-source]').setAttribute('aria-pressed',state.mode==='origin');
    $('[data-local]').setAttribute('aria-pressed',state.mode==='local');
    $('[data-local]').disabled=n.kind==='library'&&!history.some(h=>h.state.key!==index.root);
    $('[data-detail]').hidden=n.kind!=='link';
    $('[data-isolate]').hidden=n.kind!=='link'||timeline;
    $('[data-isolate]').textContent=state.isolated?tr('Mostrar entorno'):tr('Aislar conexiones');
    $('[data-history]').hidden=n.kind!=='link';
    $('[data-history]').textContent=timeline?tr('Volver al mapa'):tr('Historial experimental');
    $('output').textContent=Math.round(state.zoom*100)+' %';
    const chips=$('.graph-chips');chips.replaceChildren();
    for(const field of options.querySelectorAll('[data-field]')){
      if(!field.value)continue;
      const b=document.createElement('button');b.textContent=field.selectedOptions[0].text+' ×';
      b.onclick=()=>{state[field.dataset.field]='';state.offset=0;draw();};chips.append(b);
    }
    const filtered=state.query||state.source||state.host||state.tag;
    const thread=n.kind==='source'&&state.mode==='origin'&&!filtered;
    const edges=thread?threadRows(index,n.id).filter(e=>!state.scope||index.nodes.get(e.key).collection===state.scope):graphResults(index,state);
    const routes=state.mode==='origin'&&n.kind==='link'&&!filtered&&!state.list;
    const small=stage.clientWidth<600||stage.clientHeight<360;
    const compact=routes||state.list||state.depth>1||filtered||thread||small;
    $('[data-list]').disabled=small&&!thread&&!filtered&&!timeline;
    $('[data-list]').title=small?tr('Lista'):'';
    perPage=compact?60:state.cap;
    if(state.offset>=edges.length)state.offset=0;
    const page=edges.slice(state.offset,state.offset+perPage);
    const label=filtered?tr('Resultados de búsqueda'):state.isolated?tr('Solo conexiones directas'):state.depth>1?tr('Distancia')+' ≤ '+state.depth:tr('Conexiones directas');
    $('h3').textContent=describe(n)+' · '+label+' · '+edges.length;
    if(n.kind==='library'&&!filtered&&state.mode==='general')$('h3').textContent=tr('Espacios conectados por etiquetas comunes')+' · '+edges.length;
    $('[data-prev]').disabled=timeline||!state.offset;
    $('[data-next]').disabled=timeline||state.offset+perPage>=edges.length;
    $('footer span').textContent=edges.length?`${state.offset+1}–${state.offset+page.length} / ${edges.length}`:'';
    $('[data-list]').textContent=small||routes?tr('Lista'):compact?tr('Mapa'):tr('Lista');
    stage.replaceChildren();
    if(timeline){
      const events=datedEvents(findLink(context.org(),n.id).link);
      $('h3').textContent=tr('Historial experimental')+' · '+n.name;
      $('footer span').textContent='';
      stage.replaceChildren(uiFragment(`<div class="timeline">${events.length?events.map(e=>`<article><time>${date(e.at)}</time><strong>${types[e.kind]}</strong>${external(e.url,sourceName(e.url))}</article>`).join(''):tr('Sin fechas registradas')}</div>`));
      return;
    }
    if(!edges.length||!index.links){
      const message=!index.links?tr('Biblioteca vacía'):filtered||state.kind||state.hidden.length?tr('Sin coincidencias'):tr('Sin conexiones visibles');
      stage.append(uiFragment(`<div class="empty-map"><h2>${message}</h2>${state.query?`<button data-clear>${tr('Borrar búsqueda')}</button>`:''}${index.links?`<button data-clear-filters>${tr('Quitar filtros')}</button>`:''}</div>`));
      if($('[data-clear]'))$('[data-clear]').onclick=()=>{state.query='';draw();search.focus();};
      if($('[data-clear-filters]'))$('[data-clear-filters]').onclick=reset;
      return;
    }
    const plot=document.createElement('div');
    plot.className='neighbors';stage.append(plot);
    if(routes)plot.classList.add('origin-routes');
    const entries=page.map(({key,reason,via,source},i)=>{
      const node=index.nodes.get(key),button=document.createElement('button');
      const common=n.common?.get(key);
      const caption=[via?.map(e=>describe(index.nodes.get(e.key))).join(' → '),reason===node.kind?'':reasons[reason],labels[node.kind],node.path,
        node.count!=null?tr('{0} enlaces',node.count):'',common?tr('{0} etiquetas comunes',common):''].filter(Boolean).join(' · ');
      const line=document.createElement('small');line.textContent=caption;
      button.append(describe(node),line);
      button.setAttribute('aria-label',describe(node)+' · '+caption);
      button.title=[caption,node.url||source].filter(Boolean).join(' · ');
      button.dataset.node=String(i);button.dataset.kind=node.kind;button.dataset.key=key;
      button.onclick=()=>choose(node);
      button.oncontextmenu=e=>menuFor(e,node,button);
      button.onkeydown=e=>{if(e.shiftKey&&e.key==='F10')menuFor(e,node,button);};
      button.onfocus=button.onmouseenter=()=>{selected=key;hint(node);};
      button.onblur=button.onmouseleave=()=>hint(null);
      if(compact){
        if(routes){
          const row=document.createElement('div');
          row.className='thread-row';
          const platform=document.createElement('strong');
          platform.textContent=new URL(node.id).hostname;
          button.title=node.id;
          const targets=document.createElement('div');
          targets.className='related-links';
          const linked=threadRows(index,node.id);
          for(const edge of linked.slice(0,5)){
            const link=index.nodes.get(edge.key);
            if(state.scope&&link.collection!==state.scope)continue;
            const b=document.createElement('button');
            b.textContent=link.name;b.onclick=()=>choose(link);
            b.setAttribute('aria-pressed',String(link.key===n.key));
            targets.append(b);
          }
          row.append(platform,button,targets);plot.append(row);
        }else if(source){
          const row=document.createElement('div');
          row.className='thread-row';
          row.append(uiFragment(external(source,sourceName(source))),button,uiFragment(external(node.url,tr('Abrir enlace'))));
          plot.append(row);
        }else plot.append(button);
      }
      return {node,button,caption};
    });
    if(!compact){
      drawOrbit(plot,index,n,entries,state.zoom,menuFor,hint);
      if(state.zoom>1)stage.scrollTo((stage.scrollWidth-stage.clientWidth)/2,(stage.scrollHeight-stage.clientHeight)/2);
    }
  }
  function load(){
    worker?.terminate();
    const org=context.org();if(!org)return panel.close();
    const ready=value=>{
      if(!panel.open||context.org()!==org)return;
      index=value;cached.set(org,index);
      const hosts=new Set(),sources=new Set();
      for(const node of index.nodes.values())if(node.kind==='link'){
        hosts.add(node.host);for(const h of node.sources)sources.add(h);
      }
      const populate=(name,items)=>$('[data-field='+name+']').replaceChildren(new Option(tr('Todos'),''),...items.map(([v,l])=>new Option(l,v)));
      populate('source',[...sources].sort().map(h=>[h,h]));
      populate('host',[...hosts].sort().map(h=>[h,h]));
      populate('tag',org.tags.map(t=>[t.id,t.name]));
      $('[data-totals]').textContent=tr('{0} enlaces · {1} colecciones · {2} referencias',index.links,index.collections,index.references);
      draw();
    };
    if(cached.has(org))return ready(cached.get(org));
    worker=new Worker(new URL('./connection-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>{worker.terminate();ready(e.data);};
    worker.onerror=()=>ready(connectionIndex(org));
    worker.postMessage(org);
  }
  $('[data-back]').onclick=back;
  $('[data-close]').onclick=()=>panel.close();
  $('[data-root]').onclick=()=>index&&go(index.root,'general','');
  $('[data-local]').onclick=()=>{
    if(!index)return;
    const key=state.key===index.root?history.findLast(h=>h.state.key!==index.root)?.state.key:state.key;
    if(key)go(key);
  };
  $('[data-source]').onclick=()=>index&&go(state.key,'origin');
  $('[data-history]').onclick=()=>state.mode==='history'?back():go(state.key,'history');
  $('[data-isolate]').onclick=()=>state.isolated?back():isolate(current());
  $('[data-detail]').onclick=()=>{if(index&&current()?.kind==='link')showOrigins(context,current().id,panel);};
  $('[data-center]').onclick=center;
  $('[data-filters]').onclick=()=>{toggleOptions(options.hidden);if(!options.hidden)options.querySelector('select').focus();};
  $('[data-done]').onclick=()=>{toggleOptions(false);$('[data-filters]').focus();};
  $('[data-reset]').onclick=reset;
  $('[data-full]').onclick=e=>{
    const full=panel.classList.toggle('expanded');
    e.currentTarget.setAttribute('aria-pressed',full);
    e.currentTarget.textContent=full?tr('Salir de pantalla completa'):tr('Pantalla completa');
  };
  $('[data-list]').onclick=()=>{
    if(!index)return;
    if(state.mode==='history'||current()?.kind==='source')return back();
    if(stage.querySelector('.origin-routes'))state.list=true;
    else if(stage.querySelector('.neighbors')){state.list=false;state.depth=1;state.query='';reset();}
    else state.list=true;
    state.offset=0;draw();
  };
  function scale(direction){
    const childKind={library:'space',space:'collection',collection:'link'}[current().kind];
    const visible=Array.from(stage.querySelectorAll('[data-node]')).filter(b=>b.dataset.kind===childKind);
    const target=visible.find(b=>b.dataset.key===selected)||visible[0];
    const node=index.nodes.get(target?.dataset.key);
    if(direction>0&&node){
      choose(node);state.zoom=node.kind==='link'?1.5:1.25;
    }else if(direction<0&&history.length&&state.zoom<=1.25)return back();
    else state.zoom=Math.max(1,Math.min(3,state.zoom+direction*.25));
    draw();center();
  }
  $('[data-plus]').onclick=()=>index&&scale(1);
  $('[data-minus]').onclick=()=>index&&scale(-1);
  $('[data-prev]').onclick=()=>{state.offset=Math.max(0,state.offset-perPage);draw();};
  $('[data-next]').onclick=()=>{state.offset+=perPage;draw();};
  search.oninput=()=>{state.query=search.value;state.offset=0;draw();};
  $('[data-depth]').onchange=e=>{state.depth=Number(e.target.value);state.offset=0;draw();};
  options.oninput=e=>{
    const field=e.target;
    if(field.dataset.field)state[field.dataset.field]=field.value;
    else if(field.type==='range')state.cap=Number(field.value);
    else state.hidden=Array.from(options.querySelectorAll('[data-kind-filter]:not(:checked)'),el=>el.dataset.kindFilter);
    state.offset=0;draw();
  };
  panel.onpointerdown=e=>{if(!menu.contains(e.target))menu.hidden=true;};
  panel.onkeydown=e=>{
    if(e.key==='Escape'&&!menu.hidden){e.preventDefault();menu.hidden=true;return;}
    if(e.key==='Escape'&&!options.hidden){e.preventDefault();$('[data-done]').click();return;}
    if(!stage.contains(e.target))return;
    if(e.key==='+'||e.key==='-'){e.preventDefault();scale(e.key==='+'?1:-1);}
    if(e.key.startsWith('Arrow')){
      const buttons=Array.from(stage.querySelectorAll('button'));
      if(!buttons.length)return;
      e.preventDefault();
      const step=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
      buttons[(buttons.indexOf(e.target)+step+buttons.length)%buttons.length].focus();
    }
  };
  panel.addEventListener('refresh',load);
  const observer=new ResizeObserver(()=>{if(!stage.contains(document.activeElement))draw();});
  observer.observe(stage);
  panel.onclose=()=>{worker?.terminate();observer.disconnect();};
  panel.showModal();search.focus();load();
}
