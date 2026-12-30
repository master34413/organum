import {openLibrary} from './library-navigation.js';
import {identity} from './smart-target.js';
import {reviewedReferences,mergeReferences} from '../references.js';
import {readPreview} from '../preview-cache.js';
import {captureLocations} from './capture.js';
import {snapshot as pageShot,storeShot} from './shots.js';
import {autoPreview,dockPoster,stageArt,persistArt,dropArt} from './preview-worker.js';
const shots=new Map(),artwork=new Map();
import {extension as api} from './platform.js';
import {tr} from '../i18n.js';
import {writeLibrary,readLibrary,captureRequest,commitCaptureRequest} from '../storage.js';
import {capturePage} from './capture.js';
import {webUrl} from '../library.js';
import {quickUrl} from '../collection-actions.js';
import {organizationRoute} from '../organizations.js';
import {recordCollection} from '../collection-access.js';
import {captureCatalog,authorizedOverlay} from './overlay-model.js';
import {showCaptureHost} from './overlay-host.js';
import {rememberIcons,dockIcon,inlineIcon,bundledIcon} from '../local-icons.js';

const prefix='organum:overlay:',pending=new Map(),opening=new Map();
const pageURL=()=>api.runtime.getURL('capture-overlay.html');
const get=async id=>(await api.storage.session.get(prefix+id))[prefix+id];
const put=session=>api.storage.session.set({[prefix+session.id]:session});
const sendHost=(session,action,extra={})=>api.tabs.sendMessage(session.source.id,{type:'organum:overlay-host',id:session.id,action,...extra},{frameId:0});
const frameReply=(session,payload)=>api.tabs.sendMessage(session.frame.tabId,{type:'organum:overlay-refresh',id:session.id,...payload},{frameId:session.frame.frameId}).catch(()=>{});

const recovering=new Map();
function fallback(session){
  if(!recovering.has(session.id)){
    recovering.set(session.id,openFallback(session).finally(()=>recovering.delete(session.id)));
  }
  return recovering.get(session.id);
}
async function openFallback(session) {
  await sendHost(session,'close').catch(()=>{});
  const window=await api.windows.create({url:'about:blank',type:'popup',width:810,height:690,incognito:!!session.source.incognito});
  const tab=window.tabs?.[0] || (await api.tabs.query({windowId:window.id}))[0];
  session.mode='fallback';session.fallbackTabId=tab.id;session.fallbackWindowId=window.id;delete session.frame;
  await put(session);
  await api.tabs.update(tab.id,{url:pageURL()+'?session='+encodeURIComponent(session.id)});
}
export async function openPageCapture(tab,context) {
  tab ||= (await api.tabs.query({active:true,currentWindow:true}))[0];
  if(!tab?.id)throw new Error(tr('Vuelve a abrir Organum desde la página que quieres guardar.'));
  if(opening.has(tab.id))return opening.get(tab.id);
  const job=(async()=>{
    const all=await api.storage.session.get(null);
    for(const [key,session] of Object.entries(all)) {
      if(!key.startsWith(prefix))continue;
      if(Date.now()-session.createdAt>15*60*1000){
        if(session.mode==='overlay')await close(session);
        else {
          const tab=await api.tabs.get(session.fallbackTabId).catch(()=>null);
          if(tab?.url===pageURL()+'?session='+encodeURIComponent(session.id))await close(session);
          else await api.storage.session.remove(key);
        }
        continue;
      }
      if(session.source.id!==tab.id)continue;
      if(session.mode==='fallback'){
        const target=await api.tabs.get(session.fallbackTabId).catch(()=>null);
        if(!target || target.windowId!==session.fallbackWindowId || target.url!==pageURL()+'?session='+encodeURIComponent(session.id)){
          await api.storage.session.remove(key);
          continue;
        }
      }
      if(context || session.context || session.result || (tab.url && session.source.url!==webUrl(tab.url) && session.source.url)){
        await close(session);
        continue;
      }
      if(session.mode==='fallback') {try{await api.windows.update(session.fallbackWindowId,{focused:true});return;}catch{await api.storage.session.remove(key);}}
      else {
        if((await sendHost(session,'focus').catch(()=>null))?.ok)return;
        await close(session);
      }
    }
    const session={id:crypto.randomUUID(),createdAt:Date.now(),mode:'overlay',source:{id:tab.id,windowId:tab.windowId,incognito:!!tab.incognito,url:webUrl(tab.url)||'',title:typeof tab.title==='string'?tab.title.slice(0,1000):'',favIconUrl:typeof tab.favIconUrl==='string'?tab.favIconUrl:''}};
    if(context){
      session.context=true;
      if(!tab.incognito&&inlineIcon(context.artwork)&&context.artwork.startsWith('data:image/webp;base64,')){
        if(artwork.size>=16)artwork.delete(artwork.keys().next().value);
        artwork.set(session.id,context.artwork);
        setTimeout(()=>artwork.delete(session.id),120000);
      }
      if(!tab.incognito && context.linkUrl && context.linkUrl!==tab.url){
        session.references=reviewedReferences(context.references?.length?context.references:[{url:tab.url}]);
      }
      if(context.linkUrl||context.url!==tab.url)Object.assign(session.source,{evidence:context.evidence,title:String(context.title||'').slice(0,1000),favIconUrl:''});
      session.source.url=webUrl(context.url)||'';
      if(!tab.incognito)stageArt(session.id,context.covers||(context.artwork?[{url:session.source.url,data:context.artwork}]:[]));
    }
    if(!session.source.evidence&&session.source.url){
      const score=!session.source.title||session.source.title===session.source.url?10:60;
      session.source.evidence={url:{source:'observed',score:60},title:{source:score===10?'fallback':context?.linkUrl?'anchor':'tab',score}};
    }
    if(!context?.linkUrl && session.source.url===tab.url){
      const blob=await pageShot(tab).catch(()=>null);
      if(blob){
        shots.set(session.id,blob);
        setTimeout(()=>shots.delete(session.id),120000);
      }
    }
    await put(session);
    if(context?.destination && session.source.url){
      try{await save(session,context.destination);}
      catch(error){
        session.issue={display:!!error.display,message:error.display?error.message:tr('No se confirmó el guardado. Reintenta para comprobarlo.'),retryOnly:error.retryOnly,existingDestination:error.existingDestination};
        await put(session);
      }
    }
    if(!session.source.url){await fallback(session);return;}
    try {
      const result=await api.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:showCaptureHost,args:[{saved:!!session.result,src:pageURL()+'?session='+encodeURIComponent(session.id),id:session.id,label:tr('Guardar página en colección')}]});
      if(!result.some(row=>row.result?.ok))throw new Error('No capture container');
      await api.scripting.insertCSS({target:{tabId:tab.id,frameIds:[0]},css:'dialog#organum-capture-host::backdrop { background:rgba(0,0,0,.4) !important; }'}).catch(()=>{});
      // Some sites permit injection but prevent the embedded extension UI from loading.
      setTimeout(()=>void get(session.id).then(async current=>{
        if(current?.mode!=='overlay'||current.result&&current.frame||pending.has(current.id))return;
        const host=await sendHost(current,'visible').catch(()=>null);
        if(host && (!current.frame || !host.ok)){
          const latest=await get(current.id);
          if(latest?.mode==='overlay'&&(!latest.result||!latest.frame)&&!pending.has(current.id)&&(!latest.frame||!host.ok))await fallback(latest);
        }
      }).catch(()=>{}),3500);
    } catch {await fallback(session);}
  })().finally(()=>opening.delete(tab.id));
  opening.set(tab.id,job);return job;
}
async function previewFor(session,refresh){
  const {url,incognito}=session.source;
  if(!url||incognito)return {};
  const poster=refresh?await dockPoster(url).catch(()=>null):null;
  if(refresh&&!poster&&!artwork.has(session.id))await autoPreview(url).catch(()=>{});
  const cached=await readPreview(url).catch(()=>null);
  const local=artwork.get(session.id);
  const fallbackShot=cached?.imageEvidence?.source==='screenshot';
  const image=(!fallbackShot&&cached?.blob)||poster||(!local&&(cached?.blob||shots.get(session.id)));
  const result={description:session.source.evidence?.description?.value||cached?.description,title:cached?.title,cached:!!cached?.blob&&!fallbackShot,provisional:!poster&&!local&&(!cached?.blob||fallbackShot)};
  if(!image&&local)result.preview=local;
  if(image?.size<600000 && /^image\/(png|webp|jpeg)$/.test(image.type)){
    const bytes=new Uint8Array(await image.arrayBuffer());
    let binary='';
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    result.preview='data:'+image.type+';base64,'+btoa(binary);
  }
  return result;
}
async function snapshot(session) {
  const values=await api.storage.local.get(['organum:keep-origin','organum-language','organum:recent-collections','organum:theme','organum:active-organization']);
  if(session.result)return {mode:session.mode,result:session.result,language:values['organum-language'],theme:values['organum:theme']};
  const commands=await api.commands.getAll().catch(()=>[]);
  const workspace=await readLibrary();
  const locations=workspace.organizations.flatMap(org=>captureLocations(org,session.source.url).map(({space,collection})=>({orgId:org.id,org:org.name,space:space.name,spaceId:space.id,id:collection.id,name:collection.name})));
  const {url,incognito,favIconUrl,evidence}=session.source;
  const mark=(bundledIcon(url)||incognito)?'':inlineIcon(favIconUrl)||await dockIcon(url,false).catch(()=>'');
  return {locations,references:session.references,keep:values['organum:keep-origin']===true,source:{url,title:session.source.title,mark,kind:evidence?.kind?.value,unresolved:evidence?.url?.source==="fallback"},mode:session.mode,issue:session.issue,result:session.result,
    shortcut:commands.find(command=>command.name==='open-collections')?.shortcut||'',
    language:values['organum-language'],theme:values['organum:theme'],activeOrganizationId:values['organum:active-organization'],recents:session.source.incognito?[]:values['organum:recent-collections']||[],workspace:captureCatalog(workspace)};
}
async function finish(session) {
  if(!session.frame)return;
  if(session.mode==='overlay')await sendHost(session,'receipt').catch(()=>{});
  await frameReply(session,{result:session.result});
}
async function save(session,fields) {
  if(session.result && session.command?.create && fields.afterSave===session.result.id){
    delete session.result;delete session.command;delete session.requestId;
  }
  if(session.result){
    if(!session.command?.create)await finish(session);
    return {result:session.result};
  }
  const url=session.source.url || quickUrl(fields.url);
  if(!url)throw Object.assign(new Error(tr('Escribe una dirección web válida, como ejemplo.com.')),{display:true});
  if(!session.command) {
    session.requestId='overlay:'+crypto.randomUUID();
    session.command={evidence:session.source.evidence,previewTitle:fields.previewTitle===true,keep:fields.keep===true,organizationId:String(fields.orgId||''),collectionId:String(fields.id||''),quickSave:fields.quickSave===true,url,spaceId:fields.spaceId,create:fields.create,tagNames:fields.tagNames||[],titleEdited:fields.titleEdited===true,title:String(fields.title??session.source.title).slice(0,1000)};
    await put(session);
  }
  try {
    await captureRequest(session.requestId,session.command);
    session.result=await commitCaptureRequest(session.requestId,(workspace,command)=>{
      const receipt=capturePage(workspace,command);
      const org=workspace.organizations.find(o=>o.id===receipt.organizationId),space=org.spaces.find(s=>s.id===receipt.spaceId),collection=space.collections.find(c=>c.id===receipt.collectionId);
      if(command.keep && session.references?.length){
        const link=collection.links.find(l=>l.id===receipt.id);
        if(link)mergeReferences(link,session.references,new Date().toISOString());
      }
      return {...receipt,quickSave:!!command.quickSave,path:space.name+' / '+collection.name};
    });
  } catch(error) {
    let definitive=!!error.display;
    if(!definitive)try {const receipt=await captureRequest(session.requestId);if(receipt?.status==='committed')session.result=receipt.result;else definitive=true;}catch{}
    if(!session.result) {
      if(definitive){delete session.command;delete session.requestId;await put(session);}
      throw Object.assign(error,{retryOnly:!definitive});
    }
  }
  // Successful storage must remain successful even when a preference or UI update fails.
  await put(session).catch(()=>{});
  if(session.mode==='overlay')await sendHost(session,'dock-result',{urls:[session.source.url]}).catch(()=>{});
  await recordCollection(session.result.organizationId,session.result.collectionId,{privateContext:session.source.incognito}).catch(()=>{});
  if(!session.source.incognito)void rememberIcons([session.source],api).catch(()=>{});
  const channel=new BroadcastChannel('enlaces-library');channel.postMessage('updated');channel.close();

  const shot=shots.get(session.id);
  artwork.delete(session.id);
  shots.delete(session.id);
  if(!session.source.incognito)void persistArt(session.id,[url]).catch(()=>{}).then(()=>url===session.source.url&&storeShot(url,shot)).catch(()=>{});
  if(!session.command?.create)await finish(session);
  return {result:session.result};
}
async function close(session) {
  dropArt(session.id);
  artwork.delete(session.id);
  shots.delete(session.id);
  if(pending.has(session.id))await pending.get(session.id).catch(()=>{});
  await api.storage.session.remove(prefix+session.id);
  if(session.mode==='overlay')await sendHost(session,'close').catch(()=>{});
  else await api.tabs.remove(session.fallbackTabId).catch(()=>{});
  return {};
}

api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(!message?.type?.startsWith('organum:overlay-') || message.type==='organum:overlay-host' || message.type==='organum:overlay-refresh')return;
  (async()=>{
    if(sender.id!==api.runtime.id)throw new Error('Unauthorized sender');
    const session=await get(String(message.id||''));
    if(message.type==='organum:overlay-host-hidden'){
      if(!session || sender.tab?.id!==session.source.id || sender.frameId!==0 || session.mode!=='overlay' ||
         session.result || pending.has(session.id) || Date.now()-session.createdAt>900000)return {};
      await fallback(session);return {};
    }
    if(message.type==='organum:overlay-host-cancel') {
      if(!session || sender.tab?.id!==session.source.id || sender.frameId!==0)throw new Error('Invalid host');
      return close(session);
    }
    const sessionIdentity=message.type==='organum:overlay-close'&&session?{...session,createdAt:Date.now()}:session;
    if(!authorizedOverlay(sessionIdentity,sender,pageURL()))throw Object.assign(new Error(tr('Vuelve a abrir Organum desde la página que quieres guardar.')),{display:true});
    if(!session.frame){session.frame={tabId:sender.tab.id,frameId:sender.frameId,documentId:sender.documentId};await put(session);}
    if(message.type==='organum:overlay-preview')return previewFor(session,message.refresh===true);
    if(message.type==='organum:overlay-ready')return snapshot(session);
    if(message.type==='organum:overlay-library'){
      await openLibrary('',session.source);
      return close(session);
    }
    if(message.type==='organum:overlay-shortcuts') {
      if(api.commands.openShortcutSettings)await api.commands.openShortcutSettings();
      else await api.tabs.create({url:'chrome://extensions/shortcuts'});
      return {};
    }
    if(message.type==='organum:overlay-save') {
      if(pending.has(session.id))return pending.get(session.id);
      const job=save(session,message.destination||{}).finally(()=>pending.delete(session.id));pending.set(session.id,job);return job;
    }
    if(message.type==='organum:overlay-undo' && session.result){
      const saved=session.result;
      await writeLibrary(workspace=>{
        const org=workspace.organizations.find(o=>o.id===saved.organizationId);
        const collection=org?.spaces.find(s=>s.id===saved.spaceId)?.collections.find(c=>c.id===saved.collectionId);
        const index=collection?.links.findIndex(link=>link.id===saved.id && JSON.stringify(link)===saved.expected);
        if(!(index>=0))throw Object.assign(new Error(tr('El enlace cambió. No se puede deshacer.')),{display:true});
        collection.links.splice(index,1);
      });
      if(session.mode==='overlay')await sendHost(session,'dock-result',{urls:[session.source.url],undo:true}).catch(()=>{});
      if(session.command?.create){
        delete session.result;delete session.command;delete session.requestId;
        await put(session);
      }
      const channel=new BroadcastChannel('enlaces-library');channel.postMessage('updated');channel.close();
      return {};
    }
    if(message.type==='organum:overlay-close')return close(session);
    if(message.type==='organum:overlay-resize'){if(session.mode==='overlay')await sendHost(session,'resize',{height:message.height}).catch(()=>{});return {};}
    if(message.type==='organum:overlay-open-saved' && session.result){
      const {organizationId,collectionId}=session.result;
      const org=(await readLibrary()).organizations.find(o=>o.id===organizationId);
      if(!org?.spaces.some(space=>space.collections.some(c=>c.id===collectionId)))
        throw Object.assign(new Error(tr('Esta colección ya no existe. Cierra el aviso y revisa tu biblioteca.')),{display:true});
      const route=session.command?.quickSave?organizationRoute(organizationId,'later'):organizationRoute(organizationId,'collection',collectionId);
      await openLibrary(route,session.source);
      return close(session);
    }
    if(message.type==='organum:overlay-view-existing'&&session.source.url){
      const workspace=await readLibrary();const org=workspace.organizations.find(o=>o.id===message.orgId);
      const target=org?.spaces.flatMap(s=>s.collections).find(c=>c.id===message.collectionId&&c.links.some(l=>identity(l.url)===identity(session.source.url)));
      if(!target)throw new Error(tr('La colección ya no existe. Elige otra.'));
      await openLibrary(organizationRoute(org.id,'collection',target.id),session.source);return {};
    }
    throw new Error('Unknown capture action');
  })().then(value=>respond({ok:true,...value}),error=>respond({ok:false,display:!!error.display,message:error.display?error.message:tr('No se confirmó el guardado. Reintenta para comprobarlo.'),retryOnly:!!error.retryOnly,existingDestination:error.existingDestination}));
  return true;
});
api.tabs.onRemoved.addListener(tabId=>{void api.storage.session.get(null).then(async records=>{
  for(const [key,session] of Object.entries(records))if(key.startsWith(prefix)&&(session.source.id===tabId||session.fallbackTabId===tabId)&&!pending.has(session.id))await api.storage.session.remove(key);
}).catch(()=>{});});
