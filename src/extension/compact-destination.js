import {folderSymbols,suggestSymbol,symbolLabels} from '../folder-symbols.js';
import {locale} from '../i18n.js';
import {uiFragment} from '../ui-fragment.js';
import { foldSearch } from '../search-index.js';
import { tr } from '../i18n.js';
import { html } from '../views.js';
import { icon } from '../icons.js';
import { collectionCatalog, recentCollections, mergeRecent } from '../collection-access.js';
import {captureInbox,isLater} from '../organize-later.js';
import {colorPicker,destinationIcon} from './destination-icon.js';
import './compact-destination.css';

export function mountCompactDestination({form,getWorkspace,getDestination,onSelect,recents,activeOrganizationId}) {
  const panel=document.createElement('section');panel.className='compact-destination';
  panel.setAttribute('aria-label',tr('Guardar en'));
  panel.replaceChildren(uiFragment(`<div class="picker-scopes"><select aria-label="${tr('Biblioteca')}"></select><select aria-label="${tr('Espacio')}" id="picker-space"></select></div>
  <div class="compact-destination-tools search-tools"><label><span class="sr-only">${tr('Buscar colecciones')}</span>${icon('search')}<input type="search" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="compact-collections" placeholder="${tr('Buscar colecciones…')}" autocomplete="off"></label><button type="button" class="button" id="picker-new"> + ${tr('Crear colección')}</button></div>
  <div id="picker-create" hidden><details><summary aria-label="${tr('Icono y color')}">${destinationIcon({color:'violeta'})}</summary><div class="quick-appearance"><div class="quick-symbols"></div>${colorPicker()}</div></details><input type="text" maxlength="120" aria-label="${tr('Nueva colección')}" placeholder="${tr('Nueva colección')}"><button type="button" aria-label="${tr('Volver a colecciones')}">${icon('close')}</button></div><div class="picker-columns"><span class="compact-group"></span><span>${tr('Espacio')}</span><span>${tr('Enlaces')}</span></div><div class="picker-rows"><div id="compact-collections" role="listbox" aria-label="${tr('Colecciones')}"></div></div><div class="compact-empty" hidden>${tr('No hay colecciones con ese nombre.')}<button type="button">${tr('Borrar búsqueda')}</button></div><p class="sr-only" role="status"></p><p class="compact-chosen"></p>`));
  form.querySelector('.capture-destination').before(panel);
  const input=panel.querySelector('input'),scope=panel.querySelector('select'),list=panel.querySelector('[role=listbox]');

  const space=panel.querySelector('#picker-space'),create=panel.querySelector('#picker-create'),name=create.querySelector('input[type=text]');
  const empty = panel.querySelector('.compact-empty'),details=form.querySelector('#overlay-destination');
  const submit=form.querySelector('#overlay-submit'),rows=list.parentElement;
  const scopes=panel.querySelector('.picker-scopes');
  form.parentElement.querySelector('#overlay-library').before(scopes);
  rows.append(submit);
  function positionSave(){
    if(!create.hidden)return;
    const option=list.querySelector('[aria-selected=true]');
    const top=option?Number(option.dataset.destination)*rowHeight-list.scrollTop:-2;
    submit.hidden=!!option?.hasAttribute("data-saved")||!option||list.hidden||top< -1||top+rowHeight>list.clientHeight+1;
    if(!submit.hidden)submit.style.insetBlockStart=(top+2)+'px';
  }
  input.setAttribute('aria-describedby','picker-help');
  submit.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.repeat)event.preventDefault();
    if(create.hidden&&['ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();input.focus({preventScroll:true});
      select((active+(event.key==='ArrowDown'?1:-1)+visible.length)%visible.length,true);
    }
  });
  const motion=matchMedia(document.documentElement.classList.contains('dock-mode')?'(pointer: coarse), (max-width:409px)':'(pointer: coarse)');
  let rowHeight=motion.matches?40:29;
  let saved,records=recents||[],visible=[],active=-1;
  let all=[],catalog=[],byId=new Map(),first=-1,last=-1,chosenId;
  // The pseudo-elements preserve the full scroll range without mounting offscreen options.
  function draw(force=false){
    const start=Math.max(0,Math.floor(list.scrollTop/rowHeight)-5);
    const end=Math.min(visible.length,start+Math.min(30,Math.max(14,Math.ceil(list.clientHeight/rowHeight)+11)));
    if(!force && start===first && end===last)return mark();
    first=start;last=end;
    list.style.setProperty('--before',start*rowHeight+'px');
    list.style.setProperty('--after',(visible.length-end)*rowHeight+'px');
    list.replaceChildren(uiFragment(visible.slice(start,end).map((row,offset)=>{
      const i=start+offset, chosen=chosenId===row.id;
      return `<div id="compact-option-${i}" role="option" aria-setsize="${visible.length}" aria-posinset="${i+1}" aria-selected="${chosen}" ${saved?.organizationId===row.orgId&&saved.collectionId===row.id?'data-saved="✓ '+(locale==='es'?'Guardado':'Saved')+'"':''} data-quick="${!!row.quick}" data-destination="${i}" title="${html(row.space+' / '+row.name)}">${destinationIcon(row,row,row.quick)}<span>${html(row.name)}</span><small>${html(row.space)}</small><small>${row.count}</small></div>`;
    }).join('')));
    mark();
  }
  function mark(){
    positionSave();
    list.querySelector('[data-active]')?.removeAttribute('data-active');
    const row=list.querySelector('[data-destination="'+active+'"]');
    if(row && active*rowHeight>=list.scrollTop-1 && (active+1)*rowHeight<=list.scrollTop+list.clientHeight+1){row.dataset.active='';input.setAttribute('aria-activedescendant',row.id);}
    else input.removeAttribute('aria-activedescendant');
  }
  function select(index,keyboard=false){
    active=index;
    const current=visible[index], group=panel.querySelector('.compact-group');
    group.textContent=group.dataset.count;
    input.title=keyboard && current?current.space+' / '+current.name:'';
    const top=index*rowHeight;
    if(top<list.scrollTop)list.scrollTop=top;
    else if(top+rowHeight>list.scrollTop+list.clientHeight)list.scrollTop=top+rowHeight-list.clientHeight;
    draw();mark();
  }
  function summary(){
    const selected=getDestination();
    if(!create.hidden){details.textContent=details.title=space.selectedOptions[0].text+' / '+(name.value.trim()||tr('Nueva colección'));return;}
    chosenId=selected.organizationId===scope.value?selected.collectionId || (selected.quickSave?all.find(r=>r.quick)?.id:undefined):undefined;
    const chosen=byId.get(chosenId);
    const value=chosen?chosen.space+' / '+chosen.name:selected.quickSave?tr('Organizar después'):tr('Elige una colección');
    details.textContent=details.title=value;
  }
  function filter(reset=false){
    const previous=reset?null:visible[active];
    const terms=foldSearch(input.value.trim()).split(/\s+/).filter(Boolean);
    const recent=terms.length?[]:recentCollections(catalog,records,3);
    visible=terms.length?catalog.filter(row=>terms.every(term=>row.key.includes(term))):
      recent.length?[...recent,...catalog.filter(row=>!recent.includes(row))]:catalog;
    if(!terms.length)visible=[...visible.filter(r=>r.quick),...visible.filter(r=>!r.quick)];
    const count=terms.length
      ? (visible.length===1?tr('1 resultado'):tr('{0} resultados',visible.length))
      : (visible.length===1?'1 '+tr('colección'):tr('{0} colecciones',visible.length));
    panel.querySelector('.compact-group').dataset.count=count+(recent.length?' · '+tr('Recientes primero'):'');
    panel.querySelector('[role=status]').textContent=count;
    rows.hidden=!visible.length;
    empty.hidden=!!visible.length;
    empty.querySelector('button').hidden=!input.value;
    list.hidden=!visible.length;
    input.setAttribute('aria-expanded',String(!!visible.length));
    active=visible.length?Math.max(0,visible.findIndex(row=>row.id===(previous?.id??(reset?null:chosenId)))):-1;
    list.scrollTop=0;
    draw(true);
    select(active);
  }
  function refresh(keepSpace=false){
    const spaceId=keepSpace?space.value:"";
    const workspace=getWorkspace(),selected=getDestination();
    const org=workspace.organizations.find(o=>o.id===selected.organizationId)||
      workspace.organizations.find(o=>o.id===activeOrganizationId)||workspace.organizations[0];
    scope.replaceChildren(...workspace.organizations.map(o=>new Option(o.name,o.id)));
    scope.value=org.id;
    catalog=collectionCatalog(workspace,scope.value);
    space.replaceChildren(new Option(tr('Todos los espacios'),''),...org.spaces.map(s=>new Option(s.name,s.id)));
    const inbox=captureInbox(org);
    const lookup=new Map(org.spaces.flatMap(s=>s.collections.map(c=>[c.id,{iconId:c.iconId,color:c.color,folderColor:s.folderColor,quick:isLater(c)}])));
    for(const row of catalog)Object.assign(row,lookup.get(row.id));
    if(!inbox.collection && inbox.space)catalog.unshift({orgId:org.id,id:'__later__',quick:true,name:tr('Organizar después'),spaceId:inbox.space.id,space:inbox.space.name,count:0});
    all=catalog;
    space.options[0].disabled=!create.hidden;
    if(spaceId && org.spaces.some(s=>s.id===spaceId)){
      space.value=spaceId;
      catalog=all.filter(row=>row.spaceId===spaceId);
    }
    for(const row of catalog)row.key=foldSearch(row.name+' '+row.space);
    byId=new Map(catalog.map(row=>[row.id,row]));
    active=-1;summary();filter();
  }
  function choose(index,keyboard=false) {
    const row=visible[index];if(!row||input.disabled)return;
    onSelect(row);summary();
    for(const node of list.children)node.setAttribute('aria-selected',String(visible[node.dataset.destination].id===chosenId));
    select(index);if(keyboard)submit.focus({preventScroll:true});else input.focus({preventScroll:true});
  }
  empty.querySelector('button').onclick=()=>{input.value='';filter();input.focus({preventScroll:true});};
  list.addEventListener('scroll',()=>draw(),{passive:true});
  new ResizeObserver(()=>{
    const size=(list.offsetWidth-list.clientWidth)+'px';
    if(panel.style.getPropertyValue('--scrollbar-size')!==size)panel.style.setProperty('--scrollbar-size',size);
    draw();
  }).observe(list);
  motion.onchange=()=>{rowHeight=motion.matches?40:29;draw(true);select(active);};
  input.addEventListener('input',()=>filter(true));
  input.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&visible.length){event.preventDefault();select(event.key==='Home'?0:event.key==='End'?visible.length-1:(active+(event.key==='ArrowDown'?1:-1)+visible.length)%visible.length,true);}
    if(event.key==='Enter'){event.preventDefault();mark();if(input.hasAttribute("aria-activedescendant"))choose(active,true);}
  });
  list.addEventListener('click',event=>{const row=event.target.closest('[data-destination]');if(row)choose(Number(row.dataset.destination));});

  function changeSpace(){
    catalog=all.filter(row=>!space.value||row.spaceId===space.value);
    input.value='';
    if(!catalog.some(r=>r.id===chosenId))onSelect(catalog[0]||{orgId:scope.value,empty:true});
    summary();filter();
  }
  const tones=create.querySelector('details');
  let chosenIcon;
  const symbols=tones.querySelector('.quick-symbols');
  function updateSymbol(){
    const id=chosenIcon||suggestSymbol(name.value);
    const color=tones.querySelector(':checked').value;
    tones.querySelector('summary').replaceChildren(uiFragment(destinationIcon({color,iconId:id})));
    for(const b of symbols.children)b.setAttribute('aria-pressed',String(b.dataset.symbol===id));
  }
  for(const [i,id] of folderSymbols.entries()){
    const b=document.createElement('button');
    b.type='button';b.dataset.symbol=id;
    b.title=locale==='es'?symbolLabels[i]:id.replaceAll('-',' ');
    b.setAttribute('aria-label',b.title);
    b.append(uiFragment(icon(id)));
    b.onclick=()=>{chosenIcon=id;updateSymbol();tones.open=false;name.focus();};
    symbols.append(b);
  }
  tones.onchange=()=>{
    updateSymbol();
    tones.open=false;
    name.focus();
  };
  panel.addEventListener('keydown',event=>{
    if(create.hidden||event.isComposing)return;
    if(event.key==='Escape'){
      event.preventDefault();event.stopPropagation();
      if(tones.open){tones.open=false;name.focus();}else creating(false);
    }
    if(event.target===name&&event.key==='Enter'){event.preventDefault();submit.click();}
  });
  const field=document.createElement('label');
  field.className='creation-field';
  const path=document.createElement('span');
  path.id='creation-path';
  name.before(field);field.append(path,name);
  name.setAttribute('aria-describedby',path.id);
  function updateRows(){
    path.textContent=path.title=[scope.selectedOptions[0]?.text,space.selectedOptions[0]?.text].filter(Boolean).join(' / ');
    catalog=all.filter(row=>!space.value||row.spaceId===space.value);
    filter();summary();
  }
  space.onchange=()=>create.hidden?changeSpace():updateRows();
  function creating(value){
    tones.open=false;create.hidden=!value;
    rows.inert=value;empty.inert=value;
    panel.toggleAttribute('data-creating',value);
    space.options[0].disabled=value;
    if(value){
      create.append(submit);submit.hidden=false;submit.querySelector('span').textContent=tr('Crear y guardar');
      if(!space.value)space.value=byId.get(chosenId)?.spaceId||space.options[1]?.value||'';
      chosenIcon=null;name.value=input.value;updateSymbol();input.value="";updateRows();name.focus();
    }else{rows.append(submit);submit.querySelector('span').textContent=tr('Guardar');changeSpace();input.focus();}
  }
  panel.querySelector('#picker-new').onclick=()=>creating(true);
  create.querySelector(':scope > button').onclick=()=>creating(false);
  name.oninput=()=>{summary();updateSymbol();};
  scope.addEventListener('change',()=>{rows.inert=empty.inert=tones.open=false;rows.append(submit);submit.querySelector('span').textContent=tr('Guardar');create.hidden=true;panel.removeAttribute('data-creating');input.value='';onSelect({orgId:scope.value});refresh();input.focus({preventScroll:true});});
  refresh();
  return {
    updateRecents(next){
      records=next;
      refresh(true);
    },
    created(result,fields,undo,open){
      saved=result;
      const org=getWorkspace().organizations.find(o=>o.id===result.organizationId);
      const dest=org.spaces.find(s=>s.id===result.spaceId);
      const item={...fields,id:result.collectionId,links:{length:1}};
      dest.collections.unshift(item);
      records=mergeRecent(records,org.id,item.id);
      function restore(){
        creating(false);
        onSelect({orgId:org.id,id:item.id,spaceId:dest.id});
        refresh();
        space.value=dest.id;
        active=-1;
        changeSpace();
        input.focus();
      }
      restore();
      panel.querySelector('[role=status]').textContent=tr('Enlace guardado en {0}.',result.path);
      panel.querySelector('#undo-save')?.remove();
      panel.querySelector('#open-saved')?.remove();
      const view=document.createElement('button');
      view.type='button';view.id='open-saved';view.textContent=tr('Ir a la colección');
      view.title=result.path;
      view.onclick=open;
      panel.querySelector('.picker-columns').append(view);
      const button=document.createElement('button');
      button.type='button';button.id='undo-save';button.textContent=tr('Deshacer');
      button.setAttribute('aria-label',tr('Deshacer')+' · '+result.path);
      panel.querySelector('.picker-columns').append(button);
      button.onclick=async()=>{
        if(!await undo())return;
        saved=null;item.links.length=0;button.remove();view.remove();
        restore();
        panel.querySelector('[role=status]').textContent=tr('Guardado deshecho');
      };
    },
    // A submit can arrive before the scroll event updates the virtual list.
    canSubmit(){
      if(!create.hidden)return true;
      positionSave();
      return !submit.hidden;
    },
    creation:()=>create.hidden?null:{name:name.value.trim(),iconId:chosenIcon||suggestSymbol(name.value),spaceId:space.value,color:create.querySelector(':checked').value},focus(){input.focus({preventScroll:true});}};
}
