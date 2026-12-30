import {uiFragment} from './ui-fragment.js';
import { tr, locale } from './i18n.js';
import {recordCollection} from './collection-access.js';
import { captureInbox, isLater, movePending, organizeQuick, planQuickMove } from './organize-later.js';
import { domain, findCollection, matches } from './library.js';
import { findOrganization, organizationRoute } from './organizations.js';
import { html, iconButton, siteIcon, cardTags } from './views.js';
import { icon } from './icons.js';

export function setupOrganizer(app, {getWorkspace,getLibrary,commit,notify,deleteLink,undoChange}) {
  let view=localStorage.getItem('organum:later-view')==='list'?'list':'cards';
  let lastRoute='';
  const detail=document.createElement('dialog');
  detail.className='organizer-dialog quick-detail';
  detail.setAttribute('aria-labelledby','quick-title');
  document.body.append(detail);
  let orgId, query='', order='newest', page=0, selected=new Set(), rendered=[];
  let mode='',expected=0;
  let modalIds=[], modalOrg, trigger, busy=false, resultLimit=60, dialogSource;
  const dialog=document.createElement('dialog');dialog.className='organizer-dialog';dialog.setAttribute('aria-labelledby','organizer-title');document.body.append(dialog);
  const button=(label,action,extra='')=>`<button type="button" class="button" data-org-action="${action}" ${extra}>${label}</button>`;
  const links=()=>captureInbox(getLibrary()).collection?.links || [];
  let filters={}, selecting=false;
  const day=l=>{
    const d=new Date(l.createdAt);
    return Number.isFinite(d.getTime())?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):'';
  };
  function filtered() {
    const since=new Date();
    since.setHours(0,0,0,0);
    since.setDate(since.getDate()-Number(filters.period||1)+1);
    const {host,tag,period,from,to}=filters;
    const result=links().filter(link=>matches(query,link.title,domain(link.url))
      && (!host||domain(link.url)===host)
      && (!period||(period==='range'?day(link)&&(!from||day(link)>=from)&&(!to||day(link)<=to):new Date(link.createdAt)>=since))
      && (!tag||(tag===':none'?!link.tagIds?.length:link.tagIds?.includes(tag))));
    const cmp=new Intl.Collator(locale,{numeric:true,sensitivity:'base'});
    return result.sort((a,b)=>order==='title'?cmp.compare(a.title,b.title):order==='domain'?cmp.compare(domain(a.url),domain(b.url)):(order==='oldest'?1:-1)*((Date.parse(a.createdAt)||0)-(Date.parse(b.createdAt)||0)));
  }
  function render(main) {
    const org=getLibrary();
    if(org.id!==orgId){selecting=false;filters={};orgId=org.id;query='';order='newest';page=0;selected.clear();}
    const records=links(), valid=new Set(records.map(link=>link.id));
    selected=new Set([...selected].filter(id=>valid.has(id)));
    if(!records.length&&!detail.open){filters={};query='';selected.clear();}

    if(filters.tag&&filters.tag!==':none'&&!org.tags?.some(t=>t.id===filters.tag))filters.tag='';
    const all=filtered(), groups=new Map(), full=new Map();
    for(const link of records)if(link.quickGroup){
      const id=link.quickGroup.id;
      if(!full.has(id))full.set(id,[]);
      full.get(id).push(link);
    }
    const matchesNow=new Set(all.map(l=>l.id));
    for(const id of selected)if(!matchesNow.has(id))selected.delete(id);
    for(const l of all){
      const key=l.quickGroup?'group:'+l.quickGroup.id:'link:'+l.id;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(l);
    }
    const units=[...groups.values()],total=units.length;
    const route=location.hash;
    const requested=route!==lastRoute&&route.startsWith(organizationRoute(org.id,'later')+'/')?route.split('/').pop():'';
    lastRoute=route;
    const index=requested?units.findIndex(g=>g[0].quickGroup?.id===requested):-1;
    if(index>=0)page=Math.floor(index/10);
    page=Math.max(0,Math.min(page,Math.ceil(total/10)-1));
    const visible=units.slice(page*10,page*10+10);
    rendered=visible.flat();
    let root=main.querySelector('.organizer');
    if(!root){
      main.replaceChildren(uiFragment(`<section class="organizer" aria-labelledby="organizer-heading"><header class="organizer-heading"><div><h1 id="organizer-heading" tabindex="-1">${tr("Organizar después")}</h1><p data-org-count></p></div><button class="button" data-org-action="select-mode"></button></header>
        <div class="organizer-tools"><label>${icon('search')}<input data-org-query type="search" placeholder="${tr("Buscar por título o dominio…")}" aria-label="${tr("Buscar en Organizar después")}"></label><div class="filter-anchor"><button class="button" data-org-action="filters" aria-expanded="false">${icon('settings')}<span></span></button>
          <div class="filter-panel" hidden><strong>${tr('Filtros')}</strong><label data-slot="period"></label><label data-range hidden><input type="date" data-later="from" aria-label="${tr('Desde la fecha')}"></label><label data-range hidden><input type="date" data-later="to" aria-label="${tr('Hasta la fecha')}"></label><label data-slot="host"></label><label data-slot="tag"></label><footer>${button(tr('Restablecer'),'reset-draft')}${button(tr('Aplicar filtros'),'apply')}</footer></div></div><label class="organizer-sort"><span class="sr-only">${tr("Orden de pendientes")}</span>${icon('sort')}<select data-org-order><option value="newest">${tr("Más recientes primero")}</option><option value="oldest">${tr("Más antiguos primero")}</option><option value="title">${tr("Título A–Z")}</option><option value="domain">${tr("Dominio")}</option></select></label><div class="quick-modes">${['grid','list'].map((key,i)=>button(icon(key),i?'list':'cards','aria-label="'+(i?tr('Lista'):tr('Tarjetas'))+'"')).join('')}</div></div><div class="filter-chips"></div>
        <div class="organizer-selection" role="group" aria-label="${tr("Seleccionar pendientes")}"><label><input type="checkbox" data-org-page><span data-org-selection-label></span></label><div class="organizer-selection-actions"></div></div>
        <div class="organizer-rows" role="list" aria-label="${tr("Enlaces pendientes")}"></div><div class="organizer-empty" hidden></div>
        <footer class="organizer-pagination"><p></p><div></div></footer><p class="sr-only" data-org-status role="status"></p></section>`));
      root=main.querySelector('.organizer');main.dataset.laterOrg=orgId;
    }
    const setFilter=(key,label,options)=>{
      const slot=root.querySelector('[data-slot="'+key+'"]');
      const markup='<select data-later="'+key+'" aria-label="'+label+'"><option value="">'+label+'</option>'+options.map(([v,n])=>'<option value="'+html(v)+'">'+html(n)+'</option>').join('')+'</select>';
      if(slot.dataset.options!==markup){slot.replaceChildren(uiFragment(markup));slot.dataset.options=markup}
      slot.firstElementChild.value=filters[key]||'';
      slot.dataset.label=label;
    };
    setFilter('period',tr('Fecha'),[['1',tr('Hoy')],['7',tr('Últimos 7 días')],['30',tr('Últimos 30 días')],['range',tr('Elegir un intervalo')]]);
    setFilter('host',tr('Dominio'),[...new Set(records.map(l=>domain(l.url)).concat(filters.host||[]))].sort().map(h=>[h,h]));
    setFilter('tag',tr('Etiqueta'),[[':none',tr('Sin etiqueta')],...(org.tags||[]).map(t=>[t.id,t.name])]);
    for(const slot of root.querySelectorAll('[data-range]')){
      slot.hidden=filters.period!=='range';
      const input=slot.firstElementChild;input.value=filters[input.dataset.later]||'';
    }
    root.dataset.count=records.length;
    const active=['period','host','tag'].filter(key=>filters[key]);
    const filterButton=root.querySelector('[data-org-action=filters]');
    filterButton.querySelector('span').textContent=tr('Filtros')+(active.length?' · '+active.length:'');
    const chips=root.querySelector('.filter-chips');
    chips.hidden=!active.length;
    chips.replaceChildren(uiFragment(active.map(key=>{
      const label=root.querySelector('[data-later='+key+']').selectedOptions[0]?.textContent||'';
      return button(html(label)+icon('close'),'remove-filter','data-key="'+key+'" aria-label="'+html(tr('Quitar {0}',label))+'"');
    }).join('')+(active.length?button(tr('Quitar filtros'),'remove-filter') :'')));
    const mode=root.querySelector('[data-org-action=select-mode]');
    mode.hidden=records.length<=1;
    mode.textContent=selecting?tr('Cancelar selección'):tr('Seleccionar enlaces');
    root.classList.toggle('selecting',selecting);
    root.querySelector('[data-org-count]').textContent=active.length||query?tr('{0} de {1} enlaces',all.length,records.length):records.length+' '+(records.length===1?tr("enlace pendiente"):tr("enlaces pendientes"));
    if(document.activeElement!==root.querySelector('[data-org-query]'))root.querySelector('[data-org-query]').value=query;
    root.querySelector('[data-org-order]').value=order;
    root.querySelector('.organizer-tools').hidden=!records.length&&!active.length&&!query;
    root.querySelector('.organizer-selection').hidden=!selecting || !all.length || records.length===1;
    const pageBox=root.querySelector('[data-org-page]'), checked=rendered.filter(link=>selected.has(link.id)).length;
    pageBox.checked=Boolean(rendered.length&&checked===rendered.length);pageBox.indeterminate=checked>0&&checked<rendered.length;
    root.querySelector('[data-org-selection-label]').textContent=selected.size?tr("{0} seleccionados{1}", selected.size, selected.size>checked?` ${tr("· {0} en otras páginas", selected.size-checked)}`:''):total>10?tr("Seleccionar esta página"):tr("Seleccionar todos");
    const actions=root.querySelector('.organizer-selection-actions');
    actions.closest('.organizer-selection').classList.toggle('has-selection',selected.size>0);
    // Reserve the same footprint even when no action is available.
    const secondary=(title,op,image)=>button(icon(image)+'<span>'+title+'</span>',op,
      'aria-label="'+html(title)+'" title="'+html(title)+'"');
    const count=selected.size || 1;
    actions.replaceChildren(uiFragment(
      (total>10?secondary(tr("Seleccionar los {0} resultados",all.length),'select-all','check'):'')+
      secondary(tr("Ver selección"),'review','list')+
      secondary(tr("Limpiar selección"),'clear','close')+
      button(tr("Mover {0} {1}",count,count===1?tr("enlace"):tr("enlaces")),'move-selected')
    ));
    actions.inert=!selected.size;
    const selectAll=actions.querySelector('[data-org-action="select-all"]');
    if(selectAll)selectAll.disabled=checked!==rendered.length||selected.size>=all.length;
    actions.querySelector('[data-org-action="move-selected"]').classList.add('primary');
    const container=root.querySelector('.organizer-rows');
    root.querySelectorAll('.quick-modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.orgAction===view)));
    container.classList.toggle('cards',view==='cards');
    container.querySelectorAll('.day-header').forEach(el=>el.remove());
    const grouped=['newest','oldest'].includes(order);
    container.querySelectorAll(".quick-batch").forEach(el=>el.remove());
    const old=new Map([...container.children].map(row=>[row.dataset.pendingId,row]));let cursor=container.firstElementChild;
    const collectionId=captureInbox(org).collection?.id;
    for(const group of visible){
      const link=group[0];
      if(link.quickGroup){
        const batch=batchRow(group,full.get(link.quickGroup.id),selected,openMove);
        container.insertBefore(batch,cursor);
        if(link.quickGroup.id===requested)queueMicrotask(()=>batch.querySelector('.batch-open').click());
        continue;
      }
      const previous=old.get(link.id);
      let row=previous;
      const tags=cardTags(org,collectionId,link);
      const signature=JSON.stringify([grouped,link.backgroundColor,link.title,link.url,link.createdAt,records.length===1,tags]);
      if(!row||row.dataset.signature!==signature){
        row=document.createElement('div');row.className='organizer-row';if(link.backgroundColor)row.dataset.tint=link.backgroundColor;row.role='listitem';row.dataset.pendingId=link.id;row.dataset.signature=signature;
        const date=Number.isFinite(Date.parse(link.createdAt))?new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(link.createdAt)):tr("Sin fecha");
        row.replaceChildren(uiFragment(`<label class="organizer-row-check"><input type="checkbox" data-org-select="${html(link.id)}" aria-label="${tr("Seleccionar {0}", html(link.title))}"></label>${siteIcon(link)}<div class="organizer-link-copy"><a href="${html(link.url)}" target="_blank" rel="noopener noreferrer">${html(link.title)}</a><div class="organizer-meta"><small>${html(domain(link.url))}</small>${tags}</div></div><time title="${html(date)}">${grouped&&day(link)?new Intl.DateTimeFormat(locale,{timeStyle:'short'}).format(new Date(link.createdAt)):html(date)}</time>${records.length===1?button(tr("Mover a colección…"),'move-one',`data-link="${html(link.id)}"`):''}${iconButton(tr("Opciones de {0}", link.title),'link-menu',link.id,'more',`data-collection="${html(collectionId)}" aria-haspopup="menu"`)}`));
      }
      row.querySelector('.organizer-row-check').hidden=records.length===1;
      row.querySelector('[data-org-select]').checked=selected.has(link.id);row.classList.toggle('selected',selected.has(link.id));
      if(row!==cursor){
        if(container.moveBefore&&row.parentElement===container)container.moveBefore(row,cursor);
        else container.insertBefore(row,cursor);
      }
      cursor=row.nextElementSibling;
      // A replacement shares its ID with the old row. Only keep reused nodes.
      if(row===previous)old.delete(link.id);
    }
    for(const row of old.values())row.remove();
    if(grouped){
      const groups=new Map();
      for(const item of all){const d=day(item);if(!groups.has(d))groups.set(d,[]);groups.get(d).push(item)}
      let last;
      [...container.children].forEach((row,i)=>{
        const key=day(visible[i][0]);
        if(last===key)return;
        last=key;
        const items=groups.get(key);
        const label=document.createElement('label');
        label.className='day-header';
        const input=document.createElement('input');
        input.type='checkbox';input.dataset.day=key;
        const count=items.filter(item=>selected.has(item.id)).length;
        input.checked=count===items.length;input.indeterminate=count>0&&!input.checked;
        const date=key?new Intl.DateTimeFormat(locale,{dateStyle:'full'}).format(new Date(visible[i][0].createdAt)):tr('Sin fecha');
        if(selecting&&records.length>1)label.append(input);
        const today=new Date();
        const yesterday=new Date();yesterday.setDate(today.getDate()-1);
        const relative=key===day({createdAt:today})?tr('Hoy'):key===day({createdAt:yesterday})?tr('Ayer'):'';
        label.title=date;label.append(relative||date);const summary=document.createElement('small');summary.textContent=items.length+' '+(items.length===1?tr('enlace'):tr('enlaces'));label.append(summary);
        row.before(label);
      });
    }
    const empty=root.querySelector('.organizer-empty');empty.hidden=Boolean(all.length);
    empty.replaceChildren(uiFragment(records.length?`<h2>${tr("No hay enlaces que coincidan")}</h2><p>${tr("Prueba otro título o dominio.")}</p>${query?button(tr('Borrar búsqueda'),'clear-query'):button(tr('Limpiar filtros'),'reset-search')}`:`${icon('inbox')}<h2>${tr("Todo organizado")}</h2><p>${tr("Los enlaces que guardes sin elegir una colección aparecerán aquí.")}</p><a class="button" href="${organizationRoute(orgId)}">${tr("Ver todos los enlaces")}</a>`));
    const footer=root.querySelector('.organizer-pagination');footer.hidden=total<=10;
    footer.querySelector('p').textContent=all.length?tr("{0}–{1} de {2}{3} · Página {4} de {5}", all.indexOf(rendered[0])+1, all.indexOf(rendered[0])+rendered.length, all.length, query?` ${tr("resultados")}`:'', page+1, Math.ceil(total/10)):'';
    footer.querySelector('div').replaceChildren(uiFragment(total>10?`${button(tr("Anterior"),'prev',page===0?'disabled':'')}${button(tr("Siguiente"),'next',(page+1)*10>=total?'disabled':'')}`:''));
    // Selection updates replace only toolbar controls; preserve keyboard focus by role.
    return root;
  }
  function batchRow(matches,group,selection,move){
    const first=group[0],tabs=first.quickGroup.kind==='tabs';
    const title=tabs?tr('Pestañas'):tr('Selección de enlaces');
    const host=domain(first.url),same=group.every(l=>domain(l.url)===host);
    const partial=matches.length!==group.length;
    const subtitle=partial?tr('{0} de {1} enlaces',matches.length,group.length):tr('Guardado rápido')+' · '+(same?host:tr('Varios sitios'));
    const date=new Date(first.createdAt);
    const time=Number.isFinite(date.getTime())?new Intl.DateTimeFormat(locale,{timeStyle:'short'}).format(date):'';
    const row=document.createElement('article');
    row.className='quick-batch';row.role='listitem';
    const count=partial?tr('Ver grupo completo'):group.length===1?tr('Ver enlace'):tr('Ver {0} enlaces',group.length);
    row.append(uiFragment(`<button type="button" class="batch-open"><strong>${icon(tabs?'layers':'link')}${title}</strong>
      <small>${html(subtitle)} · ${time}</small><span class="batch-preview">${matches.slice(0,3).map(l=>'<span>'+siteIcon(l)+'<span>'+html(l.title)+'</span>'+(!same?'<em>'+html(domain(l.url))+'</em>':'')+'</span>').join('')}</span>
      <b>${count} ${icon('chevron')}</b></button>`));
    const trigger=row.querySelector('button');
    if(!selecting){
      row.append(uiFragment(`<div class="batch-actions"><button type="button" data-existing>${icon('move')}${tr('Mover a…')}</button><button type="button" data-new>${icon('folderPlus')}${tr('Crear colección')}</button></div>`));
      const ids=matches.map(l=>l.id);
      row.querySelector('[data-existing]').onclick=e=>move(ids,e.currentTarget,false,'existing');
      row.querySelector('[data-new]').onclick=e=>move(ids,e.currentTarget,false,'new');
    }
    if(selecting){
      const box=document.createElement('input');box.type='checkbox';box.ariaLabel=tr('Seleccionar {0}',title+' · '+time);
      box.checked=matches.every(l=>selection.has(l.id));box.indeterminate=!box.checked&&matches.some(l=>selection.has(l.id));
      box.onchange=()=>{for(const l of matches)box.checked?selection.add(l.id):selection.delete(l.id);
        const index=[...app.querySelectorAll('.quick-batch>input')].indexOf(box);redraw();app.querySelectorAll('.quick-batch>input')[index]?.focus({preventScroll:true});};
      row.prepend(box);
    }
    const chosen=matches.filter(link=>selection.has(link.id)).length;
    if(chosen){
      row.classList.add('has-picked');
      row.querySelector('small').textContent=subtitle+' · '+time+' · '+tr('{0} seleccionados{1}',chosen,'');
    }
    trigger.onclick=()=>{
      const owner=orgId,collection=captureInbox(getLibrary()).collection.id;
      const allowed=new Set(matches.map(l=>l.id));
      const items=[...group];
      const picked=new Set(group.filter(l=>selection.has(l.id)).map(l=>l.id));
      detail.replaceChildren(uiFragment(`<header><h2 id="quick-title">${title}</h2><button aria-label="${tr('Cerrar')}">${icon('close')}</button></header>
        <p>${html(subtitle)} · ${time}</p><label><input type="checkbox"> ${tr('Seleccionar todo')}</label>
        <div class="quick-items">${items.map(l=>`<div><label><input type="checkbox">${siteIcon(l)}<span>${html(l.title)}<small>${html(domain(l.url))}</small></span></label><a href="${html(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="${html(l.title)}">${icon('arrow')}</a><button class="remove-item" title="${html(tr('Eliminar {0}',l.title))}" aria-label="${html(tr('Eliminar {0}',l.title))}">${icon('trash')}</button></div>`).join('')}</div>
        <div class="removed-note" hidden role="status"></div><footer><span role="status"></span><button class="button">${tr('Mover a…')}</button><button class="button primary">${tr('Crear colección')}</button></footer>`));
      const all=detail.querySelector('input'),go=detail.querySelector('footer button');
      const note=detail.querySelector('.removed-note');
      const rows=[...detail.querySelectorAll('.quick-items>div')];
      function update(){
        const available=items.filter((l,i)=>!rows[i].hidden&&allowed.has(l.id));
        all.disabled=!available.length;
        all.checked=!!available.length&&picked.size===available.length;
        all.indeterminate=!!picked.size&&!all.checked;
        go.disabled=detail.querySelector('footer .primary').disabled=!picked.size;
        all.setAttribute('aria-label',tr('Seleccionar todo'));
        const remaining=rows.filter(r=>!r.hidden).length;
        detail.querySelector('p').textContent=tr('Guardado rápido')+' · '+time+' · '+(partial?tr('{0} de {1} enlaces',available.length,remaining):remaining+' '+(remaining===1?tr('enlace'):tr('enlaces')));
        const left=remaining-picked.size;
        all.parentElement.lastChild.textContent=' '+tr('{0} de {1} seleccionados',picked.size,available.length);
        detail.querySelector('footer span').textContent=!picked.size?tr('Selecciona al menos un enlace.'):left===0?tr('Se moverá todo el grupo.'):left===1?tr('Quedará 1 enlace en Organizar después.'):tr('Quedarán {0} enlaces en Organizar después.',left);
        all.parentElement.hidden=!remaining;
        detail.querySelector('footer').hidden=!remaining;
      }
      rows.forEach((row,i)=>{
        const {id,title}=items[i],box=row.querySelector('input');
        box.disabled=!allowed.has(id);
        box.checked=picked.has(id);
        box.onchange=()=>{if(box.checked)picked.add(id);else picked.delete(id);update();};
        const remove=row.querySelector('button');
        remove.disabled=box.disabled;
        remove.onclick=async()=>{
          if(busy||owner!==getLibrary().id)return;
          busy=true;
          try{
            if(!await deleteLink(id,collection,first.quickGroup.id))return;
            row.hidden=true;picked.delete(id);selection.delete(id);box.checked=false;
            note.hidden=false;note.replaceChildren(uiFragment(`<span>${html(tr('Se eliminó «{0}».',title))}</span><button class="button">${tr('Deshacer')}</button>`));
            const undo=note.querySelector('button');undo.focus();
            undo.onclick=async()=>{
              if(busy||owner!==getLibrary().id)return;
              busy=true;
              try{await undoChange(id);if(links().some(l=>l.id===id)){row.hidden=false;note.hidden=true;update();remove.focus();}}
              catch(error){note.textContent=error.message;}
              finally{busy=false;}
            };
            update();
          }catch(error){note.hidden=false;note.textContent=error.message;}
          finally{busy=false;}
        };
      });
      all.onchange=()=>{const checked=all.checked;
        rows.forEach((row,i)=>{
          const box=row.querySelector('input');
          if(row.hidden||box.disabled)return;
          box.checked=checked;
          if(checked)picked.add(items[i].id);else picked.delete(items[i].id);
        });
        update();};
      detail.querySelector('header button').onclick=()=>detail.close();
      const next=kind=>{
        if(!picked.size||busy)return;
        detail.close();
        move(items.filter(l=>picked.has(l.id)).map(l=>l.id),trigger,false,kind);
      };
      go.onclick=()=>next('existing');
      detail.querySelector('footer .primary').onclick=()=>next('new');
      update();detail.showModal();
    };
    return row;
  }
  function dismissFilters(event){
    const panel=app.querySelector('.filter-panel:not([hidden])');
    if(!panel)return;
    if(event.type==='keydown'&&event.key!=='Escape')return;
    if(event.type!=='keydown'&&panel.parentElement.contains(event.target))return;
    panel.hidden=true;
    const toggle=app.querySelector('[data-org-action=filters]');toggle.ariaExpanded='false';
    if(event.type==='keydown'){event.stopPropagation();toggle.focus();}
  }
  document.addEventListener('pointerdown',dismissFilters,true);
  document.addEventListener('keydown',dismissFilters,true);
  document.addEventListener('focusin',dismissFilters);
  function redraw(){const main=app.querySelector('#contenido');if(main?.querySelector('.organizer'))render(main);}
  app.addEventListener('input',event=>{
    if(event.target.matches('[data-org-query]')){query=event.target.value;page=0;const had=selected.size;selected.clear();redraw();if(had)app.querySelector('[data-org-status]').textContent=tr("Selección limpiada al cambiar la búsqueda.");}
  });
  app.addEventListener('change',event=>{
    if(event.target.matches('[data-later]')){
      if(event.target.dataset.later==='period')app.querySelectorAll('[data-range]').forEach(el=>el.hidden=event.target.value!=='range');
    }
    if(event.target.matches('[data-day]')){
      const key=event.target.dataset.day;
      for(const l of filtered())if(day(l)===key)event.target.checked?selected.add(l.id):selected.delete(l.id);
      redraw();app.querySelector('[data-day="'+key+'"]')?.focus({preventScroll:true});
    }
    if(event.target.matches('[data-org-order]')){order=event.target.value;page=0;redraw();}
    if(event.target.matches('[data-org-select]')){const id=event.target.dataset.orgSelect;event.target.checked?selected.add(id):selected.delete(id);redraw();}
    if(event.target.matches('[data-org-page]')){for(const link of rendered)event.target.checked?selected.add(link.id):selected.delete(link.id);redraw();}
  });
  app.addEventListener('click',event=>{
    const b=event.target.closest('[data-org-action]');if(!b)return;
    const op=b.dataset.orgAction;
    const panel=app.querySelector('.filter-panel');
    const filtersButton=app.querySelector('[data-org-action=filters]');
    if(op==='select-mode'){selecting=!selecting;selected.clear();redraw();}
    if(op==='clear-query'){query='';page=0;selected.clear();redraw();app.querySelector('[data-org-query]').focus();}
    if(op==='filters'){
      const show=panel.hidden;redraw();panel.hidden=!show;filtersButton.ariaExpanded=String(show);
      if(show)panel.querySelector('select').focus();
    }
    if(op==='reset-draft'){
      panel.querySelectorAll('[data-later]').forEach(el=>el.value='');
      panel.querySelectorAll('[data-range]').forEach(el=>el.hidden=true);
    }
    if(op==='apply'||op==='remove-filter'){
      if(op==='apply')filters=Object.fromEntries([...panel.querySelectorAll('[data-later]')].map(el=>[el.dataset.later,el.value]));
      else if(b.dataset.key)delete filters[b.dataset.key];else filters={};
      panel.hidden=true;filtersButton.ariaExpanded='false';page=0;selected.clear();redraw();filtersButton.focus();
    }
    if(op==='cards'||op==='list'){
      view=op;localStorage.setItem('organum:later-view',view);redraw();
    }
    if(op==='next'||op==='prev'){page+=op==='next'?1:-1;redraw();app.querySelector('.organizer-rows')?.scrollTo(0,0);app.querySelector(`[data-org-action="${op}"]:not(:disabled)`)?.focus();}
    if(op==='clear'){selected.clear();redraw();app.querySelector('[data-org-page]')?.focus();}
    if(op==='reset-search'){filters={};query='';page=0;selected.clear();redraw();app.querySelector('[data-org-query]')?.focus();}
    if(op==='select-all'){selected=new Set(filtered().map(link=>link.id));redraw();app.querySelector('[data-org-action=move-selected]')?.focus();}
    if(op==='move-one')openMove([b.dataset.link],b);
    if(op==='move-selected')openMove([...selected],b);
    if(op==='review')openMove([...selected],b,true);
  });
  function openMove(ids,source,review=false,kind='') {
    if(busy)return;
    mode=kind;expected=0;
    trigger=source;dialogSource=getLibrary().id;modalIds=[...ids];modalOrg=dialogSource;resultLimit=60;
    const catalog=new Map(links().map(link=>[link.id,link]));
    if(!ids.length||ids.some(id=>!catalog.has(id))){notify(tr("La selección cambió. Revisa los pendientes."));redraw();return;}
    const org=getLibrary();
    dialog.replaceChildren(uiFragment(`<header><div><h2 id="organizer-title">${tr("Mover {0}", ids.length===1?tr("enlace"):ids.length+` ${tr("enlaces")}`)}</h2><p>${tr("Desde {0} / Organizar después", html(org.name))}</p></div><button type="button" class="icon-button" data-move-close aria-label="${tr("Cerrar")}">${icon('close')}</button></header>
      <details ${review?'open':''}><summary>${ids.length===1?html(catalog.get(ids[0]).title):tr("Ver selección · {0} enlaces", ids.length)}</summary><ul class="organizer-review">${ids.map(id=>`<li>${html(catalog.get(id).title)}</li>`).join('')}</ul></details>
      <form class="organizer-move-form"><label class="field">${tr("Biblioteca")}<select name="organization">${getWorkspace().organizations.map(o=>`<option value="${html(o.id)}" ${o.id===modalOrg?'selected':''}>${html(o.name)}</option>`).join('')}</select></label>
      <label class="field">${tr("Espacio")}<select name="space"></select></label><label class="field">${tr("Colección")}<input name="search" type="search" placeholder="${tr("Buscar colección…")}" autocomplete="off"></label>
      <div class="organizer-destinations" role="group" aria-label="${tr("Colecciones de destino")}"></div><button type="button" class="button small" data-move-more hidden>${tr("Mostrar más colecciones")}</button>
      <p class="organizer-move-note">${tr("Saldrán de Organizar después. Se conservarán título, etiquetas y enlace.")}</p><p class="error" role="alert" data-move-error hidden></p><a class="button" data-move-existing hidden target="_blank" rel="noopener noreferrer">${tr("Abrir colección de destino ↗")}</a>
      <footer><button type="button" class="button" data-move-close>${tr("Cancelar")}</button><button class="button primary" type="submit" disabled>${tr("Mover {0}", ids.length===1?tr("enlace"):ids.length+` ${tr("enlaces")}`)}</button></footer></form>`));
    dialog.dataset.mode=mode;
    if(mode){
      dialog.querySelector('.organizer-move-note').setAttribute('role','status');
      dialog.querySelector('h2').textContent=mode==='new'?tr('Crear colección'):tr('Mover a una colección');
      dialog.querySelector('header p').textContent=tr('Organizar después')+' · '+ids.length+' '+(ids.length===1?tr('enlace'):tr('enlaces'));
      if(mode==='new'){
        const field=dialog.querySelector('[name=search]').closest('label');
        field.replaceChildren(uiFragment(`${tr('Nombre de la colección')}<input name="newName" type="text" maxlength="120" required autocomplete="off">`));
        dialog.querySelector('form').prepend(field);
        dialog.querySelector('.organizer-destinations').hidden=true;
      }
    }
    refreshSpaces();dialog.showModal();dialog.querySelector(mode==='new'?'[name=newName]':'select').focus();
  }
  function refreshSpaces(){
    const org=findOrganization(getWorkspace(),modalOrg),select=dialog.querySelector('[name=space]');
    select.replaceChildren(...(org?.spaces||[]).map(space=>new Option(space.name,space.id)));
    if(mode==='existing')select.prepend(new Option(tr('Todos los espacios'),'',true,true));
    const search=dialog.querySelector('[name=search]');
    if(search)search.value='';
    resultLimit=60;renderDestinations();
  }
  function renderDestinations(){
    const org=findOrganization(getWorkspace(),modalOrg),space=org?.spaces.find(s=>s.id===dialog.querySelector('[name=space]').value),needle=dialog.querySelector('[name=search]')?.value||'';
    const spaces=space?[space]:org?.spaces||[];
    const paths=new Map(spaces.flatMap(s=>s.collections.map(c=>[c.id,s.name])));
    const candidates=spaces.flatMap(s=>s.collections).filter(col=>!isLater(col)&&matches(needle,col.name));
    dialog.querySelector('[data-move-error]').hidden=true;dialog.querySelector('[data-move-existing]').hidden=true;
    const container=dialog.querySelector('.organizer-destinations');
    if(mode!=='new')container.replaceChildren(uiFragment(candidates.slice(0,resultLimit).map(col=>`<label class="organizer-destination"><input type="radio" name="destination" value="${html(col.id)}" required>${icon('collection')}<span><strong>${html(col.name)}</strong><small>${mode?html(paths.get(col.id)):html(org.name+' / '+paths.get(col.id)+' / '+col.name)}</small></span></label>`).join('') || `<p>${tr("No hay colecciones con ese nombre en este espacio. Elige otro espacio o cambia la búsqueda.")}</p>`));
    dialog.querySelector('[type=submit]').disabled=true;dialog.querySelector('[data-move-more]').hidden=mode==='new'||candidates.length<=resultLimit;
    const pinned=getLibrary().pinnedLinkIds||[];
    dialog.querySelector('.organizer-move-note').textContent=modalOrg!==dialogSource&&modalIds.some(id=>pinned.includes(id))?tr("Se conservarán los enlaces y sus etiquetas. Los accesos anclados se retirarán de la biblioteca de origen."):tr("Saldrán de Organizar después. Se conservarán título, etiquetas y enlace.");
    if(mode){const note=dialog.querySelector('.organizer-move-note');note.dataset.base=note.textContent;previewMove();}
  }
  function previewMove(){
    const org=findOrganization(getWorkspace(),modalOrg);
    const id=dialog.querySelector('[name=destination]:checked')?.value;
    const target=mode==='new'?{links:[]}:id&&org?findCollection(org,id)?.collection:null;
    const submit=dialog.querySelector('[type=submit]');
    const note=dialog.querySelector('.organizer-move-note');

    expected=0;
    try{if(target)expected=planQuickMove(getLibrary(),modalIds,target).length;}
    catch(error){note.textContent=error.message;submit.disabled=true;return;}
    const skipped=target?modalIds.length-expected:0;
    note.textContent=skipped?(skipped===1?tr('1 enlace repetido seguirá en Organizar después.'):tr('{0} enlaces repetidos seguirán en Organizar después.',skipped)):note.dataset.base;
    if(skipped&&modalOrg!==dialogSource)note.textContent+=' '+note.dataset.base;
    submit.disabled=!expected||(mode==='new'&&!dialog.querySelector('[name=newName]').value.trim());
    if(target&&!expected){submit.textContent=tr('Selecciona otra colección');return;}
    const n=expected||modalIds.length;
    submit.textContent=tr(mode==='new'?'Crear y mover {0}':'Mover {0}',n+' '+(n===1?tr('enlace'):tr('enlaces')));
  }
  dialog.addEventListener('input',event=>{if(event.target.name==='newName')dialog.querySelector('[type=submit]').disabled=!expected||!event.target.value.trim();if(event.target.name==='search'){resultLimit=60;renderDestinations();}});
  dialog.addEventListener('change',event=>{
    if(event.target.name==='organization'){modalOrg=event.target.value;refreshSpaces();}
    if(event.target.name==='space'){resultLimit=60;renderDestinations();}
    if(event.target.name==='destination'){if(mode)previewMove();else dialog.querySelector('[type=submit]').disabled=false;}
  });
  dialog.addEventListener('click',event=>{
    if(event.target.closest('[data-move-close]')&&!busy)dialog.close();
    if(event.target.closest('[data-move-more]')){resultLimit+=60;renderDestinations();}
  });
  dialog.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;
    const destination=dialog.querySelector('[name=destination]:checked')?.value;if(!destination&&mode!=='new')return;
    const org=findOrganization(getWorkspace(),modalOrg);
    const spaceId=mode==='new'?dialog.querySelector('[name=space]').value:org?.spaces.find(s=>s.collections.some(c=>c.id===destination))?.id;
    const name=dialog.querySelector('[name=newName]')?.value;
    busy=true;const controls=[...dialog.querySelectorAll('button,input,select')];controls.forEach(el=>el.disabled=true);
    const message=dialog.querySelector('[data-move-error]');message.hidden=true;
    try{
      let change;
      const activeGroup=mode&&links().find(l=>l.id===modalIds[0])?.quickGroup?.id;
      const saved=await commit(workspace=>{change=mode?organizeQuick(workspace,dialogSource,modalIds,{organizationId:modalOrg,spaceId,collectionId:destination,name,expected}):movePending(workspace,dialogSource,modalIds,{organizationId:modalOrg,collectionId:destination});});
      if(!saved)throw new Error(tr("Espera a que termine el guardado y vuelve a intentarlo."));
      (change.moved||modalIds).forEach(id=>selected.delete(id));dialog.close();redraw();
      if(change.destination){
        const dest=change.destination;
        void recordCollection(dest.organizationId,dest.collectionId);
        const summary=tr('Colección creada');
        const result=change.count+' '+(change.count===1?tr('enlace organizado'):tr('enlaces organizados'));
        const remaining=links().filter(l=>l.quickGroup?.id===activeGroup).length;
        notify([change.created?summary:'',result,dest.path,remaining?tr('Pendientes: {0}',remaining):''].filter(Boolean).join(' · '),change);
        return;
      }
      notify(`${change.count} ${change.count===1?tr("enlace organizado"):tr("enlaces organizados")}.`,change);
    }catch(problem){
      message.textContent=problem.display?problem.message:tr("No se pudo mover. Los enlaces siguen en la bandeja. Vuelve a intentarlo.");message.hidden=false;
      const existing=dialog.querySelector('[data-move-existing]');existing.hidden=!!mode||!problem.message.includes(tr("ya existe"));existing.href=organizationRoute(modalOrg,'collection',destination);
    }
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  });
  dialog.addEventListener('cancel',event=>{event.stopPropagation();if(busy)event.preventDefault();});
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!busy)dialog.close();}});
  dialog.addEventListener('click',event=>{if(event.target===dialog&&!busy){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{const fallback=app.querySelector('.organizer-row .icon-button')||app.querySelector('#organizer-heading');(trigger?.isConnected?trigger:fallback)?.focus({preventScroll:true});});
  return {render,openMove};
}
