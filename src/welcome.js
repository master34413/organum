import {uiFragment} from './ui-fragment.js';
import {tr,languagePicker,locale} from './i18n.js';
import {icon} from './icons.js';
import {html} from './views.js';
import {extension as api} from './extension/platform.js';
import {captureBatch,queryBatchTabs} from './extension/batch-capture.js';
import {ensureCaptureInbox,isLater} from './organize-later.js';
import {makeCollection,newId} from './library.js';
import {checkedName} from './collection-actions.js';
import {folderSymbols,symbolLabels,suggestSymbol} from './folder-symbols.js';
import {openBookmarks} from './bookmark-dialog.js';
import './welcome.css';

const t=(es,en)=>locale==='es'?es:en;
const art=[
  '<g stroke="#7042d6" fill="white"><path d="M65 110l102-34 92 36-99 40zM65 97l102-34 92 36-99 40z"/><path fill="#aa8aff" d="M65 81l194 2v9l-99 39-95-41z"/><path d="M65 81l102-34 92 36-99 40z"/><path stroke-width="3" d="M150 98V73h20v25l-10-6z"/></g>',
  '<g fill="white" stroke="#a2d5cc"><rect x="80" y="29" width="200" height="96" rx="13"/><rect x="60" y="45" width="200" height="96" rx="13"/><rect x="40" y="61" width="200" height="96" rx="13"/></g><path d="M60 80h155" stroke="#def3ef" stroke-width="12" stroke-linecap="round"/><path d="M99 111h89M99 126h58" stroke="#64b8ad" stroke-width="6" stroke-linecap="round"/><circle cx="72" cy="117" r="12" fill="none" stroke="#08736b"/><circle cx="238" cy="135" r="25" fill="#08736b"/><path d="M228 136l7 7 14-16" stroke="white" stroke-width="3" fill="none"/>',
  '<path d="M68 140V51Q68 37 82 37h54l16 15h83q14 0 14 14v74Z" fill="#f79561"/><rect x="83" y="46" width="149" height="60" rx="8" fill="#ffd6ba"/><rect x="76" y="58" width="166" height="66" rx="8" fill="white"/><rect x="65" y="79" width="188" height="78" rx="13" fill="#ffaa75"/><circle cx="159" cy="117" r="22" fill="white"/><path d="M151 117h16m-8-8v16" stroke="#ad4719" stroke-width="2"/>'
];

export function showWelcome(getWorkspace,commit,id,onClose){
  const guide=document.createElement('dialog');
  guide.className='welcome';
  guide.setAttribute('aria-labelledby','profile-title');
  document.body.append(guide);
  const q=s=>guide.querySelector(s);
  const org=w=>w.organizations.find(o=>o.id===id);
  let busy=false;
  function finish(...args){guide.close();guide.remove();onClose(...args);}
  function screen(title,desc,body){
    guide.replaceChildren(uiFragment(`<header><strong><img src="/icons/icon-192.png" alt="" width="30" height="30">Organum</strong>
      ${languagePicker(true)}<button value="skip">${tr('Omitir guía')}${icon('close')}</button></header>
      <h2 id="profile-title" tabindex="-1">${title}</h2><p>${desc}</p>${body}<div role="alert"></div>`));
    if(!guide.open)guide.showModal();
    q('h2').focus();guide.scrollTop=0;
    q('button[value=skip]').onclick=()=>{if(!busy)finish();};
  }
  function home(focus){
    guide.classList.remove('compact');
    const choices=[
      ['bookmarks',t('Importa tus marcadores','Import your bookmarks'),t('Elige las carpetas de este navegador o usa un archivo HTML.','Choose folders from this browser or use an HTML file.'),t('Importar marcadores','Import bookmarks')],
      ['tabs',t('Guarda tus pestañas','Save your tabs'),t('Elige qué pestañas guardar juntas. Seguirán abiertas.','Choose which tabs to save together. They’ll stay open.'),t('Elegir pestañas','Choose tabs')],
      ['create',t('Crea una colección','Create a collection'),t('Ponle nombre, elige un icono y añade tu primer enlace.','Name it, pick an icon and add your first link.'),tr('Crear colección')]
    ];
    screen(t('¿Cómo quieres empezar?','How would you like to start?'),t('Organum guarda tus enlaces en este perfil del navegador. Puedes empezar sin crear una cuenta.','Organum saves your links in this browser profile. You can start without an account.'),
      `<ul>${choices.map(([key,title,desc,label],i)=>`<li><svg aria-hidden="true" viewBox="0 0 320 190">${art[i]}<path d="M47 55h14m-7-7v14m217 78h12m-6-6v12" stroke="currentColor" stroke-width="2"/></svg><h3>${title}</h3><p>${desc}</p><button value="${key}">${label}</button></li>`).join('')}</ul>
      <footer>${t('¿Ya usabas Organum?','Used Organum before?')} <button value="json">${t('Importar respaldo JSON','Import JSON backup')}</button></footer>`);
    q('[value=json]').onclick=()=>finish('import');
    q('[value=create]').onclick=create;
    q('[value=tabs]').onclick=tabs;
    q('[value=bookmarks]').onclick=()=>{
      guide.close();
      openBookmarks(getWorkspace,commit,id,{back:()=>home('bookmarks'),done:()=>finish(),create});
    };
    if(focus)q('[value='+focus+']').focus();
  }
  function form(kind,title,desc,body,label,save){
    guide.classList.add('compact');
    screen(title,desc,`<form>${body}<footer><button type="button">${tr('Volver')}</button><button type="submit">${label}</button></footer></form>`);
    q('form button[type=button]').onclick=()=>{if(!busy)home(kind);};
    q('form').onsubmit=async e=>{
      e.preventDefault();
      if(busy)return;
      busy=true;
      try{await save();}
      catch(err){q('[role=alert]').textContent=err.message||t('Vuelve a intentarlo.','Try again.');}
      finally{busy=false;}
    };
  }
  function create(){
    form('create',tr('Crear colección'),t('Después podrás añadir tu primer enlace.','You can add your first link next.'),
      `<label>${tr('Nombre')}<input required name="itemName" maxlength="120"></label>
      <label>${tr('Espacio')}<select name="space">${org(getWorkspace()).spaces.map(s=>`<option value="${html(s.id)}">${html(s.name)}</option>`).join('')}</select></label>
      <fieldset><legend>${t('Icono','Icon')}</legend>${folderSymbols.map((key,i)=>`<label title="${tr(symbolLabels[i])}"><input type="radio" name="symbol" value="${key}" aria-label="${tr(symbolLabels[i])}" ${i?'':'checked'}>${icon(key)}</label>`).join('')}</fieldset>`,tr('Crear colección'),async()=>{
        const spaceId=q('[name=space]').value,name=q('[name=itemName]').value,key=q(':checked[name=symbol]').value;
        if(!await commit(w=>{
          const space=org(w)?.spaces.find(s=>s.id===spaceId);
          if(!space)throw Error(tr('Selecciona un espacio.'));
          const item=makeCollection(checkedName(name,space.collections));
          if(key!=='folder')item.iconId=key;
          space.collections.unshift(item);
        }))throw Error();
        finish('space',spaceId);
      });
    let manual=false;
    q('fieldset').onchange=()=>manual=true;
    q('[name=itemName]').oninput=e=>{if(!manual)q('[name=symbol][value="'+suggestSymbol(e.target.value)+'"]').checked=true;};
    q('[name=itemName]').focus();
  }
  async function tabs(){
    if(busy)return;
    guide.classList.add('compact');
    screen(t('Elige tus pestañas','Choose your tabs'),t('Organum necesita acceso para mostrar los títulos y enlaces de esta ventana.','Organum needs access to show titles and links from this window.'),`<footer><button value="back">${tr('Volver')}</button><button value="read">${t('Ver pestañas','Show tabs')}</button></footer>`);
    q('[value=back]').onclick=()=>{if(!busy)home('tabs');};
    const permission={permissions:['tabs']};
    const read=q('[value=read]');
    read.disabled=true;
    const had=await api.permissions.contains(permission).catch(()=>false);
    if(!read.isConnected)return;
    read.disabled=false;
    read.onclick=async()=>{
      if(busy)return;
      busy=true;
      try{
        if(!had&&!await api.permissions.request(permission))throw Error(t('Sin acceso, no podemos mostrar las pestañas.','Allow access to see your tabs.'));
        let pages;
        try{pages=await queryBatchTabs(api,(await api.windows.getCurrent()).id,false);}
        finally{if(!had)await api.permissions.remove(permission);}
        if(!pages.length)throw Error(t('Abre una página web en esta ventana y vuelve a intentarlo.','Open a website in this window and try again.'));
        choose(pages);
      }catch(err){q('[role=alert]').textContent=err.message;}
      finally{busy=false;}
    };
    if(had)read.click();
  }
  function choose(pages){
    const destinations=org(getWorkspace()).spaces.flatMap(s=>s.collections.filter(c=>!isLater(c)).map(c=>({s,c})));
    form('tabs',t('Elige tus pestañas','Choose your tabs'),t('Las pestañas seguirán abiertas.','Your tabs will stay open.'),
      `<div class="bm-list">${pages.map((page,i)=>`<label><input type="checkbox" value="${i}" checked><span>${html(page.title||page.url)}</span></label>`).join('')}</div>
      <label>${t('Guardar en','Save to')}<select name="destination"><option value="">${tr('Organizar después')}</option>${destinations.map(({s,c},i)=>`<option value="${i}">${html(s.name+' / '+c.name)}</option>`).join('')}</select></label>`,t('Guardar pestañas','Save tabs'),async()=>{
        const selected=[...guide.querySelectorAll('input:checked')].map(el=>pages[el.value]);
        const dest=destinations[q('[name=destination]').value];
        if(!await commit(w=>{
          const {space,collection}=dest?{space:dest.s,collection:dest.c}:ensureCaptureInbox(org(w));
          captureBatch(w,{requestId:newId(),organizationId:id,spaceId:space.id,destination:{kind:'existing',collectionId:collection.id},pages:selected});
        }))throw Error();
        finish(dest?'collection':'later',dest?.c.id);
      });
    const update=()=>{
      const n=guide.querySelectorAll('input:checked').length;
      q('[type=submit]').disabled=!n;
      q('[type=submit]').textContent=t('Guardar pestañas','Save tabs')+' · '+n;
    };
    q('form').onchange=update;
    update();
  }
  guide.oncancel=e=>{e.preventDefault();if(!busy){if(guide.classList.contains('compact'))home();else finish();}};
  home();
}
