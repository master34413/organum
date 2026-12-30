import {observed} from '../link-evidence.js';
import {identity} from './smart-target.js';
import {captureInbox} from '../organize-later.js';
import {locale} from '../i18n.js';
import {icon} from '../icons.js';
import {locationButton} from './location-list.js';
import {extension as api} from './platform.js';
import {tr,setBackgroundLanguage} from '../i18n.js';
import {html} from '../views.js';
import {uiFragment} from '../ui-fragment.js';

const token=location.hash.slice(1);
const send=async(action,body={})=>{
  const value=await api.runtime.sendMessage({type:'collector:'+action,token,...body});
  if(value?.error==='restricted')throw Error(tr('Página restringida'));
  if(value?.message||value?.error||!value)throw Error(value?.message||tr('La página cambió. Vuelve a analizarla.'));
  return value;
};
export const resizeSelection=height=>send('resize',{height});
export function dismiss(){
  if(top===self)window.close();
  else return send('close');
}
export async function selectionData(previous){
  const data=previous||await send('read'),prefs=data.preferences||{};
  setBackgroundLanguage(prefs['organum-language']);
  if(!data.rows?.length)throw Error(tr('Selecciona texto con enlaces y vuelve a intentarlo.'));
  const urls=data.rows.map(row=>row.url);
  const workspace=await send('catalog',{urls});
  const existing=new Map();
  for(const org of workspace.organizations)for(const space of org.spaces)for(const col of space.collections){
    for(const link of col.links){
      const key=identity(link.url);
      if(!existing.has(key))existing.set(key,[]);
      existing.get(key).push({orgId:org.id,id:col.id,org:org.name,spaceId:space.id,space:space.name,name:col.name,title:link.title,shortPath:space.name+" / "+col.name,path:org.name+' / '+space.name+' / '+col.name});
    }
    col.links={length:col.count};
  }
  return {...data,existing,workspace,source:{title:'',url:urls[0]},language:prefs['organum-language'],theme:prefs['organum:theme'],activeOrganizationId:prefs['organum:active-organization'],recents:prefs['organum:recent-collections'],keep:prefs['organum:keep-origin']===true};
}
async function finishReceipt(root,action,requestId,status){
  const buttons=root.querySelectorAll('#view,#undo');
  buttons.forEach(button=>button.disabled=true);
  try{
    await send(action,{requestId});
    await dismiss();
  }catch(error){
    status.textContent=error.message;
    buttons.forEach(button=>button.disabled=false);
    root.querySelector('#'+action)?.focus();
  }
}
export async function quickCapture(data,root){
  const org=data.workspace.organizations.find(o=>o.id===data.libraryId);
  if(!org)throw Error(tr('El destino cambió. Vuelve a elegirlo.'));
  const {space,collection}=captureInbox(org);
  const requestId=crypto.randomUUID();
  const command={requestId,organizationId:org.id,spaceId:space.id,collectionId:collection?.id||'',quickSave:true,
    keep:data.keep&&!data.tabs,rows:data.rows.map((row,position)=>({url:row.url,title:row.title,evidence:observed(row),references:row.references,position,copy:true}))};
  root.replaceChildren(uiFragment('<p role="status">'+tr('Guardando…')+'</p>'));
  await resizeSelection(214);
  const {result}=await send('save',{command,tabId:data.tabId});
  const n=result.inserted.length;
  const kind=data.tabs?tr('Pestañas'):tr('Selección de enlaces');
  const title=n===1?tr('Enlace guardado'):n?tr('Se guardaron {0} enlaces.',n):tr('Estos enlaces ya están en Organizar después.');
  const time=new Intl.DateTimeFormat(locale,{timeStyle:'short'}).format(new Date());
  root.replaceChildren(uiFragment(`<section class="quick-result">
    <header>${icon('check')}<h2 role="status">${title}</h2><button data-overlay-close aria-label="${tr('Cerrar')}">${icon('close')}</button></header>
    <p>${html(org.name)} / ${tr('Organizar después')}</p>
    <div>${icon(data.tabs?'layers':'link')}${tr('Guardado rápido')} · ${kind}<time>${time}</time></div>
    <small role="status">${result.skipped?tr('Ya guardados: {0}',result.skipped):''}</small>
    <footer>${n?'<button class="button" id="undo">'+tr('Deshacer')+'</button>':''}<button class="button primary" id="view">${n?tr('Ver tarjeta'):tr('Organizar después')}</button></footer>
  </section>`));
  const view=root.querySelector('#view'),undo=root.querySelector('#undo'),status=root.querySelector('small');
  view.onclick=()=>finishReceipt(root,'view',requestId,status);
  if(undo)undo.onclick=()=>finishReceipt(root,'undo',requestId,status);
  await send('receipt',{height:Math.max(228,root.firstElementChild.scrollHeight+42)});
  view.focus();
}

export function selectionPanel(data,root,getTarget,retryReview){
  const source=root.querySelector('.overlay-source'),tags=root.querySelector('#overlay-tags');
  source.replaceChildren(uiFragment(`<strong role="status"></strong><small>${html(data.domain)}</small><div class="links"></div><label><input type="checkbox" id="keep"> ${tr('Conservar origen')}</label>`));
  const footer=document.createElement('div');footer.className='selection-tools';
  footer.append(source.querySelector('label'),tags);source.append(footer);
  const keep=source.querySelector('#keep');keep.checked=data.keep;
  const compact=root.classList.contains('destination-only');
  const links=source.querySelector('.links');
  let exceptions;
  keep.closest('label').hidden=!!data.tabs||!data.rows.some(row=>row.references?.length);
  if(keep.closest('label').hidden)keep.checked=false;
  if(compact){
    exceptions=document.createElement('button');
    exceptions.type='button';exceptions.id='exceptions';
    exceptions.setAttribute('aria-expanded','false');
    exceptions.onclick=()=>{
      const open=source.classList.toggle('reviewing');
      exceptions.setAttribute('aria-expanded',String(open));
      update();
      void resizeSelection(open?Math.min(540,90+links.childElementCount*58):395).catch(()=>{});
      if(open)links.querySelector('input:not(:disabled),button')?.focus();
      else exceptions.focus();
    };
    root.querySelector('.overlay-header h1').after(exceptions);
    source.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&source.classList.contains('reviewing')){
        event.preventDefault();event.stopPropagation();exceptions.click();
      }
    });
  }
  const items=data.rows.map((row,position)=>{
    const locations=data.existing.get(identity(row.url))||[];
    const url=new URL(row.url);
    const title=[row.title,locations[0]?.title].find(value=>value&&value!==row.url&&value!==url.hostname)||url.hostname;
    const address=row.unresolved?[row.hint||url.hostname,document.documentElement.lang.startsWith('en')?'Unconfirmed destination':'Destino sin confirmar'].join(' · '):title===url.hostname&&url.pathname==='/'&&!url.search&&!url.hash?'':url.host+url.pathname+url.search+url.hash;
    const entry=uiFragment(`<label><input type="checkbox"><span><b>${html(title)}</b>${address?'<small>'+html(address)+'</small>':''}${locations.length?'<small class="existing"></small>':''}</span>${locations.length?'':'<em>'+tr('Nuevo')+'</em>'}</label>`);
    entry.querySelector('label').title=title+'\n'+row.url;
    const status=entry.querySelector('.existing');
    const box=entry.querySelector('input');box.checked=!locations.length;
    box.onchange=update;
    const group=document.createElement('div');
    group.className='review-row';group.append(entry);
    if(compact&&locations.length){
      const trigger=locationButton(locations);
      trigger.textContent=locations.length>1?tr('Ver {0} ubicaciones',locations.length):locations[0].path;
      trigger.title=locations[0].path;
      group.replaceChildren(uiFragment('<b>'+html(title)+'</b>'),trigger);
    }else if(locations.length)group.append(locationButton(locations));
    if(!compact||locations.length)links.append(group);
    return {row,position,box,locations,status};
  });
  function update(){
    const target=getTarget(),creating=!root.querySelector('#picker-create').hidden;
    for(const item of items){
      const here=!creating&&item.locations.some(l=>l.orgId===target.organizationId&&l.id===target.collectionId);
      item.box.disabled=here;
      if(compact)item.box.checked=!here;
      else if(here)item.box.checked=false;
      if(item.status){
        const loc=item.locations[0];
        item.status.textContent=here?tr('Ya está en esta colección'):tr('Guardar copia')+(item.locations.length===1?' · '+loc.shortPath:'');
        item.status.title=item.locations.map(l=>l.path).join('\n');
      }
    }
    const n=items.filter(i=>i.box.checked).length;
    source.querySelector('strong').textContent=tr('{0} de {1} seleccionados',n,items.length);
    const submit=root.querySelector('#overlay-submit');
    if(compact){
      const count=links.childElementCount;
      exceptions.hidden=!count;
      const en=document.documentElement.lang.startsWith('en');
      exceptions.textContent=source.classList.contains('reviewing')?(en?'Done':'Listo'):
        count+(en?' already saved':count===1?' ya guardado':' ya guardados')+' ›';
      const copies=items.filter(i=>i.locations.length&&i.box.checked).length;
      source.classList.toggle('all-saved',!n||copies>0);
      source.querySelector('strong').textContent=source.classList.contains('reviewing')?tr('Ver ubicaciones'):
        copies?tr('Incluye copias: {0}',copies):n?'':
        (en?'Already in this collection. Choose another to save copies.':'Ya están en esta colección. Elige otra para guardar copias.');
    }
    submit.disabled=!n;
    if(!creating)submit.querySelector('span').textContent=n?tr('Guardar')+' '+n:tr('Guardar');
  }
  let pending;
  async function save(create,tags){
    const target=getTarget();
    const chosen=items.filter(i=>i.box.checked);
    if(!chosen.length)throw Error(tr('Elige al menos un enlace.'));
    if(!create&&!target.collectionId&&!target.quickSave)throw Error(tr('Elige otra colección o crea una nueva.'));
    const command={quickSave:!create&&!!target.quickSave,organizationId:target.organizationId,spaceId:create?.spaceId||target.spaceId,collectionId:create?'':target.collectionId,name:create?.name||'',color:create?.color,iconId:create?.iconId,tags:tags.map(t=>t.name||t),keep:keep.checked,
      rows:chosen.map(({row,position,locations})=>({url:row.url,title:row.title,evidence:observed(row),copy:!!locations.length,...keep.checked?{references:row.references,position}:{}}))};
    const key=JSON.stringify(command);
    if(pending?.key!==key)pending={key,id:crypto.randomUUID()};
    command.requestId=pending.id;
    const {result}=await send('save',{command,tabId:data.tabId});
    const n=result.inserted.length;
    if(!n){
      pending=null;
      return retryReview(chosen.map(i=>i.row),result);
    }
    root.replaceChildren(uiFragment(`<section class="selection-result"><h2 role="status">${n===1?tr('Enlace guardado'):tr('Se guardaron {0} enlaces.',n)}</h2><p></p><button class="button" id="view">${tr('Ver colección')}</button> <button class="button" id="undo">${tr('Deshacer')}</button> <button class="button" data-overlay-close>${tr('Cerrar')}</button></section>`));
    if(command.quickSave)root.querySelector('#view').textContent=tr('Ver tarjeta');
    const note=root.querySelector('p');
    note.setAttribute('role','status');
    const saved=result.savedIndexes||chosen.map((_,i)=>i).slice(0,n);
    const copies=saved.filter(i=>chosen[i].locations.length).length;
    const rejected=result.rejected||[];
    const destination=document.createElement('strong');
    const org=data.workspace.organizations.find(o=>o.id===target.organizationId);
    const space=org?.spaces.find(s=>s.id===command.spaceId);
    destination.textContent=[org?.name,space?.name,create?.name||space?.collections.find(c=>c.id===result.collectionId)?.name||tr('Organizar después')].join(' / ');
    note.before(destination);
    note.textContent=[tr('Nuevos')+' · '+(n-copies),tr('Copias')+' · '+copies,tr('Omitidos')+' · '+(items.length-n-rejected.length)].join('     ');
    if(rejected.length){
      const retry=document.createElement('button');
      retry.type='button';retry.className='button retry-pending';retry.textContent=tr('Revisar pendientes')+' ('+rejected.length+')';
      retry.onclick=()=>retryReview(rejected.map(i=>chosen[i].row),result);
      note.after(retry);
    }
    if(!rejected.length)void send('receipt',{height:Math.ceil(note.parentElement.getBoundingClientRect().height)+32}).catch(()=>{});
    root.querySelector('#view').onclick=()=>finishReceipt(root,'view',command.requestId,note);
    root.querySelector('#view').focus();
    root.querySelector('#undo').onclick=()=>finishReceipt(root,'undo',command.requestId,note);
  }
  return {update,save};
}
