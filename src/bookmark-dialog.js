import {extension as api,gecko} from './extension/platform.js';
import {readProfile,applyBatch,prepareGroups} from './bookmark-batch.js';
import {bookmarkPreview} from './bookmark-preview.js';
import {organizationRoute} from './organizations.js';
import {locale,tr} from './i18n.js';
import {html} from './views.js';
import {icon} from './icons.js';
import {uiFragment} from './ui-fragment.js';
import './bookmark-dialog.css';

const t=(es,en)=>locale==='es'?es:en;
const button=(id,label,primary=false)=>`<button type="button" class="button ${primary?'primary':''}" data-step="${id}">${html(label)}</button>`;
const options=(rows,id)=>rows.map(r=>`<option value="${html(r.id)}" ${r.id===id?'selected':''}>${html(r.name)}</option>`).join('');
const loose=()=>t('Sin carpeta','No folder');

export function openBookmarks(getWorkspace,commit,initial,welcome){
  let complete=false, stage=1;
  const panel=document.createElement('dialog');
  panel.className='t-modal bm-dialog';
  panel.setAttribute('aria-labelledby','bm-title');
  document.body.append(panel);
  const q=s=>panel.querySelector(s);
  let orgId=initial,spaceId,rows=[],groups=[],keep=false,batch,preview,worker,busy=false,granted=false;
  const org=()=>getWorkspace().organizations.find(o=>o.id===orgId);
  const target=()=>org()?.spaces.find(s=>s.id===spaceId);
  const back=button('start',tr('Volver'));
  const fileButton=()=>button('file',t('Elegir archivo HTML','Choose HTML file'),true);
  function show(title,subtitle,body,actions=''){
    if(!panel.isConnected)return;
    panel.replaceChildren(uiFragment(`<header class="dialog-header"><div>${welcome&&stage?'<small>'+t('Paso '+stage+' de 3','Step '+stage+' of 3')+'</small>':''}<h2 id="bm-title" tabindex="-1">${html(title)}</h2><p>${html(subtitle)}</p></div><button class="icon-button" data-step="close" aria-label="${tr('Cerrar')}">${icon('close')}</button></header>
      <div class="dialog-body">${body}<p role="alert" hidden></p></div>${actions?'<footer class="dialog-actions">'+actions+'</footer>':''}`));
    if(!panel.open)panel.showModal();
    q('h2').focus();
  }
  function error(message){
    const p=q('[role=alert]');
    if(p){p.hidden=false;p.textContent=message;}
  }
  function start(){
    stage=1;
    const option=(id,image,label,desc)=>`<button class="bm-option" data-step="${id}">${icon(image)}<span><strong>${html(label)}</strong><small>${html(desc)}</small></span>${icon('chevron')}</button>`;
    show(t('¿Dónde están tus marcadores?','Where are your bookmarks?'),t('Los originales seguirán en su sitio.','Your original bookmarks will stay in place.'),
      (api?.permissions?option('permission','globe',t('En este perfil','In this profile'),t('Leer los marcadores de este navegador','Read bookmarks from this browser')):'')+
      option('html','folder',t('En otro navegador o perfil','In another browser or profile'),t('Usar un archivo HTML de marcadores','Use a bookmarks HTML file')),
      welcome?button('close',tr('Volver')):button('json',tr('Importar JSON')));
  }
  function filePage(){
    show(t('Importar desde un archivo HTML','Import from HTML'),t('Elige el navegador de origen para ver los pasos.','Choose the source browser for instructions.'),
      `<select aria-label="${t('Navegador','Browser')}"><option>Chrome</option><option>Firefox</option><option>Edge</option><option>Brave</option></select>
      <p class="bm-guide"></p><div class="bm-drop">${t('Arrastra aquí el archivo HTML','Drop your HTML file here')} · 64 MB</div><input type="file" accept=".html,.htm,text/html" hidden>`,back+fileButton());
    const select=q('select');
    select.value=gecko?'Firefox':'Chrome';
    select.onchange=()=>q('.bm-guide').textContent=select.value==='Firefox'?
      t('Marcadores → Administrar marcadores → Importar y respaldar → Exportar marcadores a HTML.','Bookmarks → Manage bookmarks → Import and Backup → Export Bookmarks to HTML.'):
      select.value==='Edge'?t('Favoritos → … → Exportar favoritos.','Favorites → … → Export favorites.'):
      t('Abre el administrador de marcadores. En el menú ⋮ elige Exportar marcadores.','Open the bookmark manager. In the ⋮ menu choose Export bookmarks.');
    select.onchange();
    q('input').onchange=e=>load(e.target.files[0]);
    q('.bm-drop').ondragover=e=>e.preventDefault();
    q('.bm-drop').ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0]);};
  }
  function load(file){
    if(!file)return;
    if(/\.json$/i.test(file.name)){
      show(t('Elegiste un archivo JSON','You chose a JSON file'),file.name,t('Si es un respaldo de Organum, usa Importar JSON.','For an Organum backup, use Import JSON.'),button('html',tr('Volver'))+button('json',tr('Importar JSON'),true));return;
    }
    if(!/\.html?$/i.test(file.name)||file.size>64*1024*1024)return error(t('Elige un archivo HTML de hasta 64 MB.','Choose an HTML file up to 64 MB.'));
    show(t('Leyendo marcadores…','Reading bookmarks…'),file.name,'',button('close',tr('Cancelar')));
    worker=new Worker(new URL('./bookmark-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>accept(e.data);
    worker.onerror=()=>accept([]);
    worker.postMessage(file);
  }
  function accept(data){
    worker?.terminate();worker=null;
    if(!panel.open)return;
    rows=data;
    if(!rows.length){filePage();error(t('No se encontraron marcadores. Prueba con otra exportación HTML.','No bookmarks found. Try another HTML export.'));return;}
    const byPath=new Map();
    for(const row of rows){
      const key=JSON.stringify(row.path);
      if(!byPath.has(key))byPath.set(key,{name:row.path.join(' / ')||loose(),count:0,selected:true});
      byPath.get(key).count++;
    }
    groups=[...byPath.values()];
    for(const row of rows)row.group=byPath.get(JSON.stringify(row.path));
    select();
  }
  function select(){
    stage=2;
    if(!org())orgId=getWorkspace().organizations[0].id;
    if(!target())spaceId=org().spaces[0].id;
    show(t('¿Qué quieres importar?','What do you want to import?'),t('Cada carpeta creará una colección.','Each folder will create a collection.'),
      `<div class="bm-dest"><label>${tr('Biblioteca')}<select id="bm-org">${options(getWorkspace().organizations,orgId)}</select></label><label>${tr('Espacio')}<select id="bm-space">${options(org().spaces,spaceId)}</select></label></div>
      <label><input type="checkbox" id="bm-all"> ${tr('Seleccionar todo')}</label><div class="bm-list">${groups.map((g,i)=>`<label><input type="checkbox" data-group="${i}" ${g.selected?'checked':''}>${icon('folder')}<span>${html(g.name)}</span><small>${g.count}</small></label>`).join('')}</div><output></output>`,
      back+button('review',t('Revisar importación','Review import'),true));
    q('#bm-org').onchange=e=>{orgId=e.target.value;spaceId=null;select();};
    q('#bm-space').onchange=e=>spaceId=e.target.value;
    function count(){
      const selected=groups.filter(g=>g.selected);
      q('#bm-all').checked=selected.length===groups.length;
      q('#bm-all').indeterminate=!!selected.length&&!q('#bm-all').checked;
      q('output').textContent=t('Marcadores seleccionados','Selected bookmarks')+' · '+selected.reduce((n,g)=>n+g.count,0);
      q('[data-step=review]').disabled=!selected.length;
    }
    q('#bm-all').onchange=e=>{for(const g of groups)g.selected=e.target.checked;select();q('#bm-all').focus();};
    q('.bm-list').onchange=e=>{groups[e.target.dataset.group].selected=e.target.checked;count();};
    count();
  }
  const report=()=>`<p>${t('Duplicados omitidos','Duplicates skipped')} · ${preview.duplicates}</p><p>${t('Direcciones no compatibles','Unsupported addresses')} · ${preview.invalid}</p>
    <details><summary>${tr('Colecciones')} · ${batch.groups.length}</summary>${batch.groups.map(g=>'<p>'+html(g.name)+' · '+g.links.length+'</p>').join('')}</details>`;
  function review(){
    stage=3;
    if(!target())return select();
    const urls=org().spaces.flatMap(s=>s.collections.flatMap(c=>c.links.map(l=>l.url)));
    preview=bookmarkPreview(rows.filter(r=>r.group.selected),urls,keep,loose());
    batch={orgId,spaceId,revision:getWorkspace().revision,groups:prepareGroups(preview.groups,target())};
    show(t('Revisar importación','Review import'),org().name+' / '+target().name,
      report()+`<label><input type="checkbox" id="bm-keep" ${keep?'checked':''}> ${t('Conservar todas las copias','Keep all copies')}</label><p>${t('Solo se guardan enlaces HTTP y HTTPS.','Only HTTP and HTTPS links are saved.')}</p>`,
      button('select',tr('Volver'))+button('save',t('Importar enlaces','Import links')+' · '+preview.accepted,true));
    q('#bm-keep').onchange=e=>{keep=e.target.checked;review();q('#bm-keep').focus();};
    q('[data-step=save]').disabled=!preview.accepted;
  }
  async function save(undo){
    busy=true;
    panel.setAttribute('aria-busy','true');
    try{
      if(!await commit(current=>applyBatch(current,batch,undo)))throw Error();
      stage=0;complete=!undo;
      if(undo){show(t('Importación deshecha','Import undone'),'','',button('close',tr('Cerrar')));return;}
      batch.revision++;
      show(t('Enlaces guardados','Links saved')+' · '+preview.accepted,org().name+' / '+target().name,report()+(welcome?'<p>'+t('Para guardar otra página, pulsa el icono de Organum en la barra del navegador.','To save another page, click Organum in your browser toolbar.')+'</p>':''),
        button('undo',t('Deshacer importación','Undo import'))+button('open',t('Abrir espacio','Open space'),true));
    }catch(e){error(e.message||t('No se pudo guardar. Reintenta.','Could not save. Try again.'));}
    finally{busy=false;panel.removeAttribute('aria-busy');}
  }
  panel.oncancel=e=>{if(busy)e.preventDefault();};
  panel.onclose=()=>{worker?.terminate();panel.remove();if(welcome){if(complete)welcome.done();else if(panel.returnValue==="create")welcome.create();else welcome.back();}};
  panel.onclick=async e=>{
    const step=e.target.closest('[data-step]')?.dataset.step;
    if(!step||busy)return;
    if(step==='close'||step==='create')panel.close(step);
    if(step==='start'){keep=false;rows=[];groups=[];start();}
    if(step==='json'||step==='open'){complete=true;panel.close();location.hash=step==='json'?organizationRoute(initial,'import'):organizationRoute(orgId,'space',spaceId);}
    if(step==='html')filePage();
    if(step==='file')q('input[type=file]').click();
    if(step==='select')select();
    if(step==='review')review();
    if(step==='save'||step==='undo')await save(step==='undo');
    if(step==='permission'){
      busy=true;
      try{granted=await api.permissions.contains({permissions:['bookmarks']});}
      catch{filePage();return;}
      finally{busy=false;}
      show(t('Leer marcadores','Read bookmarks'),t('El permiso permite leer y editar. Organum solo leerá tus marcadores.','The permission allows reading and editing. Organum will only read your bookmarks.'),
        t('Si das acceso ahora, se retirará al finalizar la lectura.','New access will be removed after reading.'),back+button('html',t('Usar HTML','Use HTML'))+button('read',tr('Continuar'),true));
    }
    if(step==='read'){
      busy=true;
      try{
        const data=await readProfile(api,granted);
        if(!data||!data.length){
          show(data?t('Este perfil no tiene marcadores','This profile has no bookmarks'):t('No diste acceso a tus marcadores','Bookmark access wasn’t granted'),
            t('También puedes importar un archivo HTML.','You can also import an HTML file.'),'',
            back+button('html',t('Usar HTML','Use HTML'))+(!data?button('permission',t('Reintentar','Try again'),true):welcome?button('create',tr('Crear colección'),true):''));
          return;
        }
        accept(data);
      }catch{filePage();error(t('No se pudo acceder al perfil. Puedes usar HTML.','Profile access unavailable. You can use HTML.'));}
      finally{busy=false;}
    }
  };
  start();
}
