import {fitArtwork} from './adapters/index.js';
import {locationButton} from './location-list.js';
import {bundledIcon,inlineIcon} from '../local-icons.js';
import {selectionData,selectionPanel,quickCapture,dismiss,resizeSelection} from './collector.js';
const batch=location.pathname.endsWith('/collector.html');
let panel;
function samePlace(){return data.locations?.find(l=>l.orgId===selected.organizationId&&l.id===selected.collectionId)}
function updateAction(){
  if(!document.querySelector('#overlay-submit'))return;
  if(panel)return panel.update();
  const creating=!document.querySelector('#picker-create').hidden;
  document.querySelector('.with-cover')?.classList.toggle('stored',!creating&&!!samePlace());
  if(creating)return;
  document.querySelector('#overlay-submit svg')?.toggleAttribute('hidden',!!samePlace());
  document.querySelector('#overlay-submit span').textContent=samePlace()?tr('Ver en Organum'):data.locations?.length?tr('Guardar copia'):tr('Guardar');
}
import {uiFragment} from '../ui-fragment.js';
import {inlineTags} from './inline-tags.js';
import '../tag-colors.css';
import {tr,setBackgroundLanguage,locale} from '../i18n.js';
import {extension as api} from './platform.js';
import {mountCompactDestination} from './compact-destination.js';
import {html} from '../views.js';
import {icon} from '../icons.js';
import {captureInbox} from './capture.js';
import {recentCollections,collectionCatalog} from '../collection-access.js';
import {resolvedTheme} from '../themes.js';
import '../style.css';
import '../themes.css';
import './capture-overlay.css';

const id=new URLSearchParams(location.search).get('session'),root=document.querySelector('#overlay-root');
const request=async(type,extra={})=>{
  if(batch){if(type==='close')return dismiss();return {}}
  const response=await api.runtime.sendMessage({type:'organum:overlay-'+type,id,...extra});
  if(!response?.ok)throw Object.assign(new Error(response?.message||tr('No se confirmó el guardado. Reintenta para comprobarlo.')),response);
  return response;
};
let afterSave,editor,data,picker,selected,busy=false,retryOnly=false,receipt=false;
const $=selector=>root.querySelector(selector);
let revision=0;
api.storage.onChanged.addListener(async(changes,area)=>{
  const records=changes['organum:recent-collections']?.newValue;
  if(area!=='local'||!records?.length||!picker||busy||receipt||api.extension?.inIncognitoContext)return;
  const ticket=++revision, current=picker;
  const newest=records[0];
  const org=data.workspace.organizations.find(o=>o.id===newest.orgId);
  if(org?.spaces.some(space=>space.collections.some(c=>c.id===newest.id))){
    data.recents=records;
    picker.updateRecents(records);
    return;
  }
  try{
    const fresh=batch?await selectionData(data):await request('ready');
    if(ticket!==revision||current!==picker||busy||receipt||!fresh.workspace)return;
    data.workspace=fresh.workspace;
    data.recents=records;
    picker.updateRecents(records);
  }catch{ /* Keep the current selection if the capture session has closed. */ }
});
function choose(row) {
  if(busy||retryOnly)return;
  if(selected.organizationId!==row.orgId)setupTags(row.orgId);
  selected={organizationId:row.orgId,spaceId:row.spaceId,collectionId:row.id==='__later__'?'':row.id||'',quickSave:!row.empty&&(!row.id||row.quick)};
  $('#overlay-error').hidden=$('#overlay-existing').hidden=true;
  updateAction();
}
function setupTags(orgId){
  const org=data.workspace.organizations.find(o=>o.id===orgId);
  editor=inlineTags($('#overlay-tags'),org.tags);
}
let layoutObserver;
function size(){
  layoutObserver?.disconnect();
  if(!document.documentElement.classList.contains('dock-mode')){
    if(!receipt)void request('resize',{height:620}).catch(()=>{});
    return;
  }
  let previous,revision=0;
  function measure(){
    if(receipt||!$('#overlay-form')||$('.reviewing'))return;
    const row=$('[data-destination]');
    const count=Number(row?.getAttribute('aria-setsize'))||0;
    const rows=Math.min(9,Math.max(2,count))*(row?.offsetHeight||34);
    const source=$('.overlay-source');
    const extra=Math.max(0,Math.min(280,source.scrollHeight)-source.clientHeight);
    const height=Math.ceil($('.picker-columns').getBoundingClientRect().bottom+extra+rows+26+
      $('#overlay-error').offsetHeight+($('#picker-create').hidden?0:64));
    if(previous===height)return;
    previous=height;
    const turn=++revision;
    root.dataset.resizing='';
    void (batch?resizeSelection(height):request('resize',{height})).catch(()=>{}).finally(()=>{
      requestAnimationFrame(()=>{if(turn===revision)delete root.dataset.resizing;});
    });
  }
  layoutObserver=new ResizeObserver(measure);
  for(const selector of ['.overlay-header','.overlay-source','.picker-scopes','#picker-create','#overlay-error','#compact-collections'])layoutObserver.observe($(selector));
  measure();
}
matchMedia('(max-width:440px)').addEventListener('change',size);
function showError(error) {
  const node=$('#overlay-error');if(!node)return;
  node.textContent=error.message;node.hidden=false;retryOnly=!!error.retryOnly;
  $('#overlay-existing').hidden=!error.existingDestination;
  $('#overlay-existing').onclick=()=>void request('view-existing',{orgId:error.existingDestination.organizationId,collectionId:error.existingDestination.collectionId}).catch(showError);
  $('#overlay-submit span').textContent=tr('Reintentar');size();
}
function lock(value) {
  busy=value;
  for(const node of root.querySelectorAll('input,select,button'))node.disabled=value;
  if(!value&&retryOnly)for(const node of root.querySelectorAll('input,select'))node.disabled=true;
  root.toggleAttribute('data-busy',value);$('#overlay-submit')?.setAttribute('aria-busy',String(value));
}
function showReceipt(result) {
  if(receipt)return;receipt=true;busy=false;document.body.className='overlay-receipt';
  root.replaceChildren(uiFragment(`<div class="receipt-icon">${icon('check')}</div><div><h1>${tr('Enlace guardado')}</h1><p>${html(result.path)}</p><div class="receipt-actions"><button type="button" id="undo-save">${tr('Deshacer')}</button><button type="button" class="button primary" id="open-saved">${(result.quickSave??selected?.quickSave)?tr('Ir a Organizar después'):tr('Ir a la colección')}</button></div><small role="alert"></small></div><button class="icon-button" type="button" data-overlay-close aria-label="${tr('Cerrar aviso')}">${icon('close')}</button><span class="sr-only" role="status"></span>`));
  const openSaved=$('#open-saved'),undo=$('#undo-save');
  openSaved.onclick=async()=>{
    if(busy)return;
    busy=openSaved.disabled=undo.disabled=true;
    try{await request('open-saved');}
    catch(error){
      busy=openSaved.disabled=undo.disabled=false;
      $('[role=alert]').textContent=error.display?error.message:tr('No se pudo abrir el destino. Vuelve a intentarlo.');
    }
  };
  $('#undo-save').onclick=async event=>{
    if(busy)return;
    openSaved.disabled=true;
    const button=event.currentTarget;button.disabled=true;busy=true;
    try{await request('undo');openSaved.remove();$('[role=alert]').textContent='';if(document.documentElement.classList.contains('dock-mode'))return await request('close');$('h1').textContent=tr('Guardado deshecho');$('.overlay-receipt p').textContent='';}
    catch(error){openSaved.disabled=false;$('[role=alert]').textContent=error.message;}
    finally{busy=false;button.remove();}
  };
  queueMicrotask(()=>{root.querySelector('[role=status]').textContent=tr('Enlace guardado en {0}.',result.path);});
  if(data.mode==='fallback')root.append(uiFragment(`<button type="button" class="button" data-overlay-close>${tr('Cerrar')}</button>`));
  else setTimeout(()=>{if(!busy&&!document.hasFocus())void request('close').catch(()=>{});},5000);
}
async function loadPreview(source,info){
  for(const refresh of [false,true]){
    const result=await request('preview',{refresh});
    if(!source.isConnected)return;
    const title=info.querySelector('strong');
    if(title && !data.source.titleEdited && result.title && (!data.source.title||data.source.title===data.source.url||data.source.title===new URL(data.source.url).hostname)){
      data.source.previewTitle=true;
      title.textContent=data.source.title=result.title;
    }
    if(result.description&&!source.querySelector('.cover-slot')){
      const desc=info.querySelector('p')||document.createElement('p');
      desc.textContent=result.description;
      desc.title=result.description;
      info.querySelector('.meta-row').before(desc);
    }
    if(result.preview){
      const image=new Image();
      image.alt='';image.src=result.preview;image.className='selection-preview';
      try{await image.decode();}catch{continue;}
      if(['profile','channel','community'].includes(data.source.kind))image.classList.add('portrait');
      else if(fitArtwork(data.source.kind,data.source.url))image.style.objectFit='contain';
      if(!source.isConnected)return;
      source.querySelector('.selection-preview')?.remove();
      const slot=source.querySelector('.cover-slot');
      if(slot)slot.replaceChildren(image);
      else source.prepend(image);
    }
    if(result.cached||result.preview&&!result.provisional)return;
  }
}
function render() {
  document.documentElement.lang=locale;
  const docked=new URLSearchParams(location.search).has('dock');
  document.documentElement.classList.toggle('dock-mode',docked);
  const theme=resolvedTheme(docked?'dark':data.theme||'system',matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme=theme.id;
  if(data.result){showReceipt(data.result);return;}
  const catalog=collectionCatalog(data.workspace,'all'),recent=recentCollections(catalog,data.recents||[],1)[0];
  const first=data.locations?.[0];const org=data.workspace.organizations.find(org=>org.id===first?.orgId)||data.workspace.organizations.find(org=>org.id===data.activeOrganizationId)||data.workspace.organizations.find(org=>org.id===recent?.orgId)||data.workspace.organizations[0];
  const last=recent?.orgId===org.id?recent:undefined;
  const inbox=captureInbox(org);
  selected={organizationId:org.id,spaceId:first?.spaceId||last?.spaceId||inbox.space?.id,collectionId:first?.id||last?.id||inbox.collection?.id||'',quickSave:(!first&&!last)||!!inbox.collection&&inbox.collection.id===(first?.id||last?.id)};
  if(batch&&!selected.collectionId){
    const row=catalog.find(r=>r.orgId===org.id);
    if(row) selected={organizationId:org.id,spaceId:row.spaceId,collectionId:row.id};
  }
  root.replaceChildren(uiFragment(`${data.mode==='fallback'?`<aside class="overlay-fallback">${icon('info')}<span>${tr('Este sitio no permite mostrar el selector sobre la página.')}<small>${tr('Puedes guardar su enlace desde esta ventana.')}</small></span></aside>`:''}
    <header class="overlay-header"><img src="./brand/organum-mark.svg" width="24" height="24" alt=""><h1>${tr('Guardar en')}</h1><button type="button" class="icon-button" id="overlay-library" title="${tr('Abrir Organum')}" aria-label="${tr('Abrir Organum')}">${icon('arrow')}</button><button type="button" class="icon-button" id="overlay-settings" aria-label="${tr('Atajos de teclado')}">${icon('settings')}</button><button type="button" class="icon-button" data-overlay-close aria-label="${tr('Cerrar guardado sin guardar')}">${icon('close')}</button></header>
    <section class="overlay-source" aria-label="${tr('Página actual')}"><div class="source-info"><strong>${html(data.source.title||data.source.url||tr('Nueva dirección web'))}</strong><div class="meta-row"><small>${html(data.source.url?new URL(data.source.url).hostname:tr('Pega un enlace para guardarlo'))}</small><div id="overlay-tags"><div id="tag-chips"></div><button id="add-tags" type="button">+ ${tr('Añadir etiquetas')}</button><input hidden role="combobox" aria-controls="tag-matches" aria-expanded="false" aria-autocomplete="list" aria-label="${tr('Añadir etiquetas')}" placeholder="${tr('Añadir etiquetas')}" autocomplete="off" maxlength="64"><div id="tag-matches" role="listbox" aria-label="${tr('Etiquetas')}" hidden></div></div></div></div><button id="rename" type="button" aria-label="${tr('Editar título')}">${icon('pencil')}</button></section>

    <form id="overlay-form" novalidate>${data.source.url?'':`<label class="field overlay-url"><span>${tr('Dirección web')}</span><input id="overlay-url" type="text" inputmode="url" autocomplete="url" placeholder="https://example.com" aria-describedby="overlay-error"></label>`}<div class="capture-destination" hidden></div><p id="overlay-error" class="error" role="alert" hidden></p><button type="button" class="button small" id="overlay-existing" hidden>${tr('Ver enlace guardado')}</button><span class="sr-only" id="overlay-destination" role="status"></span><button type="submit" id="overlay-submit" aria-describedby="overlay-destination">${icon('check')}<span>${tr('Guardar')}</span></button><p class="overlay-help sr-only" id="picker-help">${tr('Usa las flechas para recorrer las colecciones. Pulsa Enter para elegir y otra vez para guardar. Esc para cerrar.')}</p></form><span id="overlay-status" class="sr-only" role="status"></span>`));
  root.classList.toggle('multiple',batch);
  root.classList.toggle('destination-only',!!(docked&&batch&&data.key));
  if(!batch){
    const source=$('.overlay-source'),info=source.firstElementChild;
    const domain=source.querySelector('small');
    if(data.source.unresolved)domain.textContent+=' · '+(document.documentElement.lang.startsWith('en')?'Unconfirmed destination':'Destino sin confirmar');
    info.prepend(domain);
    const mark=bundledIcon(data.source.url)||inlineIcon(data.source.mark);
    const kind=data.source.kind;
    const symbol=['short','video','reel','playlist'].includes(kind)?'play':
      ['file','document','article'].includes(kind)?'file':['profile','channel','community'].includes(kind)?'globe':'link';
    if(mark){
      const img=new Image();img.alt='';img.onerror=()=>img.remove();img.src=mark;domain.prepend(img);
    }
    if(docked&&data.source.url){
      const slot=document.createElement('div');
      slot.className='cover-slot';
      slot.setAttribute('aria-hidden','true');
      if(mark){
        const logo=new Image();logo.alt='';
        logo.onerror=()=>logo.replaceWith(uiFragment(icon(symbol)));
        logo.src=mark;slot.append(logo);
      }else slot.append(uiFragment(icon(symbol)));
      slot.title=data.source.title||data.source.url;
      source.prepend(slot);
      source.classList.add('with-cover');
    }
    info.append($('#rename'));
    if(data.references?.length){
      const label=document.createElement('label'),keep=document.createElement('input');
      keep.type='checkbox';keep.id='keep';keep.checked=data.keep;
      label.append(keep,tr('Conservar origen'), ' · ',new URL(data.references[0].url).hostname);
      source.append(label);
    }
    if(data.source.url)void loadPreview(source,info).catch(()=>{});
  }
  setupTags(org.id);

  $('#rename').onclick=()=>{
    const title=$('.overlay-source strong');
    if(!title)return;
    const input=document.createElement('input');input.value=data.source.title;input.maxLength=1000;
    input.setAttribute('aria-label',tr('Editar título'));title.replaceWith(input);input.select();
    let edited=false;
    input.oninput=()=>{edited=true;};
    input.onblur=()=>{if(edited)data.source.titleEdited=!!input.value.trim();data.source.title=input.value.trim();title.textContent=data.source.title||data.source.url;input.replaceWith(title);};
    input.onkeydown=e=>{if(['Enter','Escape'].includes(e.key)){e.stopPropagation();e.preventDefault();if(e.key==='Escape'){edited=false;input.value=data.source.title;}input.blur();picker.focus();}};
  };
  picker=mountCompactDestination({form:$('#overlay-form'),getWorkspace:()=>data.workspace,getDestination:()=>selected,onSelect:choose,recents:data.recents||[],activeOrganizationId:org.id});
  if(docked){
    const header=$('.overlay-header');
    $('#overlay-form').before($('.picker-scopes'));
    const en=locale==='en';
    if(root.classList.contains('destination-only')){
      const n=data.rows.length;
      const what=data.tabs?(en?'tab':'pestaña'):(en?'link':'enlace');
      $('h1').textContent=tr('Guardar')+' '+n+' '+what+(n===1?'':'s');
      const back=document.createElement('button');
      back.type='button';back.id='dock-back';back.textContent='←';
      back.setAttribute('aria-label',en?'Back to selection':'Volver a la selección');
      back.onclick=()=>{if(!busy)void dismiss().catch(showError);};
      header.prepend(back);
    }
  }
  if(batch){
    panel=selectionPanel(data,root,()=>selected,async(rows,result)=>{
      try{
        const updated=await selectionData({...data,rows});
        updated.activeOrganizationId=result.organizationId;
        updated.recents=[{orgId:result.organizationId,id:result.collectionId,at:Date.now()}];
        data=updated;panel=null;render();
        if(!result.inserted.length)showError(Error(tr('Elige otra colección o crea una nueva.')));
      }catch(error){root.querySelector('p').textContent=error.message;}
    });
    $('#overlay-library').hidden=$('#overlay-settings').hidden=true;
  }else if(first){
    const notice=locationButton(data.locations);
    notice.classList.add('location-note');
    if(data.locations.length===1)notice.textContent=tr('Guardado en 1 colección');
    notice.setAttribute('aria-label',notice.textContent+' · '+(data.source.title||data.source.url));
    notice.append(' ›');
    $('.overlay-source strong').after(notice);
  }
  new MutationObserver(updateAction).observe($('#picker-create'),{attributes:true,attributeFilter:['hidden']});
  updateAction();
  $('#overlay-url')?.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();picker.focus();}
  });
  $('#overlay-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||event.submitter!==$('#overlay-submit')||$('#overlay-submit').hidden||!picker.canSubmit())return;
    lock(true);$('#overlay-error').hidden=true;
    try {
      const create=picker.creation();
      if(panel)return await panel.save(create,editor.names());
      if(!create&&samePlace())return await request('view-existing',{orgId:selected.organizationId,collectionId:selected.collectionId});
      const saved=await request('save',{destination:{afterSave,keep:$("#keep")?.checked,orgId:selected.organizationId,id:create?"":selected.collectionId,spaceId:create?create.spaceId:selected.spaceId,create,title:data.source.title,titleEdited:data.source.titleEdited,previewTitle:data.source.previewTitle,tagNames:editor.names(),quickSave:!create&&selected.quickSave,url:$('#overlay-url')?.value}});
      if(saved.result&&create){
        afterSave=saved.result.id;
        lock(false);
        picker.created(saved.result,create,async()=>{
          if(busy)return false;
          lock(true);
          try{await request('undo');afterSave=undefined;return true;}
          catch(error){showError(error);return false;}
          finally{lock(false);}
        },async()=>{
          if(busy)return;
          lock(true);
          try{await request('open-saved');}
          catch(error){lock(false);showError(error.display?error:new Error(tr('No se pudo abrir el destino. Vuelve a intentarlo.')));}
        });
      }else if(saved.result)showReceipt(saved.result);
    } catch(error){showError(error);if($('#overlay-url')&&!data.source.url){$('#overlay-url').setAttribute('aria-invalid','true');$('#overlay-url').focus();}}
    finally {if(!receipt&&$("#overlay-submit")){lock(false);updateAction()}else busy=false;}
  });
  $('#overlay-library').onclick=()=>void request('library',{orgId:$('.picker-scopes select')?.value}).catch(showError);
  $('#overlay-settings').onclick=()=>void request('shortcuts').catch(showError);
  $('#overlay-settings').title=tr('Atajos de teclado')+' · '+(data.shortcut||tr('Sin asignar'));
  if(data.issue)showError(data.issue);
  if(docked){
    const list=$('#compact-collections');
    list.closest('.compact-destination').style.setProperty('--scrollbar-size',(list.offsetWidth-list.clientWidth)+'px');
  }
  size();
  // Embedded pages can forbid focus until the user interacts inside this frame.
  if (window.top === window || navigator.userActivation?.isActive) {
    if ($('#overlay-url')) $('#overlay-url').focus();
    else picker.focus();
  }
}
root.addEventListener('click',event=>{if(event.target.closest('[data-overlay-close]')&&!busy)void request('close').catch(showError);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();if($('.reviewing'))return $('#exceptions').click();if(!busy)void request('close').catch(showError);}});
api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id===api.runtime.id&&message.type==='organum:leave-picker'&&message.id===(batch?location.hash.slice(1):id)){
    if(!busy)void request('close').catch(showError);
    respond(!busy);return;
  }
  if(sender.id!==api.runtime.id||message.type!=='organum:overlay-refresh'||message.id!==id)return;
  if(message.result)showReceipt(message.result);respond({ok:true});
});
if(new URLSearchParams(location.search).has('dock')){
  document.documentElement.classList.add('dock-mode');
  document.getElementById('overlay-loading')?.setAttribute('hidden','');
}
async function initialize(){
  try {data=batch?await selectionData():await request('ready');setBackgroundLanguage(data.language);
    if(batch&&data.direct){
      document.documentElement.classList.add('dock-mode');
      document.documentElement.lang=locale;
      document.documentElement.dataset.theme=resolvedTheme('dark',true).id;
      document.documentElement.style.colorScheme='dark';
      await quickCapture(data,root);
    }else render();}
  catch(error){root.replaceChildren(uiFragment(`<p role="alert">${html(error.message)}</p><button type="button" class="button" id="overlay-retry">${tr('Reintentar')}</button><button type="button" class="button" data-overlay-close>${tr('Cerrar')}</button>`));if(batch)$('#overlay-retry').remove();else $('#overlay-retry').onclick=()=>void initialize();}
}
document.body.hidden=false;
await initialize();
