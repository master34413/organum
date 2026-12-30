import {openLibrary,forgetLibraryTab} from './library-navigation.js';
import { tr, locale, setBackgroundLanguage } from '../i18n.js';
import { extension as api, gecko } from './platform.js';
import {readLibrary} from '../storage.js';
import {isLater} from '../organize-later.js';
import {webUrl} from '../library.js';
import {unwrap,indirect} from './redirects.js';
import {site} from './adapters/index.js';
import {observed} from '../link-evidence.js';
import {openPageCapture} from './overlay-background.js';
api.tabs.onRemoved.addListener(id=>void forgetLibraryTab(id));
api.commands.onCommand.addListener((command,tab)=>{
  if(['open-collections','save-current-page','select-links'].includes(command))void languageReady.then(async()=>{
    const active=tab??(await api.tabs.query({active:true,currentWindow:true}))[0];
    if(active)await startDock(active,locale==='en',true,command);
  }).catch(()=>{});
});
api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type!=='organum:open-collections')return;
  const page=sender.url?.split(/[?#]/)[0];
  if(sender.id!==api.runtime.id||!['index.html','popup.html'].some(path=>page===api.runtime.getURL(path))){respond({ok:false});return;}
  languageReady.then(async()=>{
    const tab=message.sourceTabId?await api.tabs.get(message.sourceTabId):sender.tab;
    await prepare(tab);
    await openPageCapture(tab);
  }).then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
});
import { collectorEnabled, unifiedDock } from './features.js';
import { openCollector, startDock } from './collector-background.js';
async function prepare(tab){
  if(unifiedDock&&tab?.url&&webUrl(tab.url))await startDock(tab,locale==='en',true).catch(()=>{});
}
const menuId = 'enlaces-save';
const languageKey = 'organum-language';
const languageReady = api.storage.local.get(languageKey).then(data => setBackgroundLanguage(data[languageKey])).catch(()=>{});
// No popup on the toolbar. Protected pages cannot host the collector.
if(unifiedDock&&api.action){
  api.action.onClicked.addListener(tab=>{
    if(!webUrl(tab.url))return void openLibrary('',tab);
    const url=new URL(tab.url);
    if(['chromewebstore.google.com','addons.mozilla.org','addons.microsoftedge.microsoft.com'].includes(url.hostname)||
      (url.hostname==='chrome.google.com'&&url.pathname.startsWith('/webstore')))return void openLibrary('',tab);
    void languageReady.then(()=>startDock(tab,locale==='en',true)).catch(()=>null)
      .then(result=>{if(!result?.ok)return openLibrary('',tab);});
  });
  void api.action.setPopup({popup:''}).catch(()=>{});
}
const recentKey='organum:recent-saves', activeKey='organum:active-organization';
const contexts=['page','link','selection'], patterns=['http://*/*','https://*/*'];
const destinations=new Map();
let refresh=Promise.resolve(),lastMenu;
function rebuild(){
  refresh=refresh.then(async()=>{
    await languageReady;
    const values=await api.storage.local.get([recentKey,activeKey]);
    const records=values[recentKey]||[];
    const privateEnabled=await api.extension?.isAllowedIncognitoAccess?.().catch(()=>true) ?? true;
    const next=new Map();
    if(!privateEnabled && records.length){
      const workspace=await readLibrary();
      const org=workspace.organizations.find(o=>o.id===values[activeKey])||workspace.organizations[0];
      for(const record of records){
        if(record.orgId!==org?.id)continue;
        const space=org.spaces.find(s=>s.collections.some(c=>c.id===record.id));
        const collection=space?.collections.find(c=>c.id===record.id);
        if(!collection||isLater(collection))continue;
        const id=JSON.stringify([org.id,space.id,collection.id]);
        next.set(id,{title:collection.name+' · '+space.name,orgId:org.id,spaceId:space.id,id:collection.id});
        if(next.size===3)break;
      }
    }
    const signature=JSON.stringify([values[languageKey],...next]);
    if(lastMenu===signature)return;
    if(gecko)await api.contextMenus.removeAll();
    else await new Promise(resolve=>api.contextMenus.removeAll(resolve));
    destinations.clear();
    api.contextMenus.create({id:'open-library',title:tr('Abrir Organum'),contexts:['action']});
    const add=item=>api.contextMenus.create({contexts:['page','link'],documentUrlPatterns:patterns,parentId:menuId,...item});
    api.contextMenus.create({id:menuId,title:tr('Guardar en Organum'),contexts,documentUrlPatterns:patterns});
    if(collectorEnabled) add({id:'collect-selection',contexts:['selection'],title:tr('Guardar enlaces seleccionados…')});
    add({id:'choose-link',contexts:['link'],title:tr('Guardar enlace en una colección…')});
    add({id:'later',title:tr('Organizar después')});
    if(next.size)add({id:'recent-start',type:'separator'});
    for(const [id,item] of next){
      destinations.set(id,item);
      add({id,title:item.title.replaceAll('%s','％s')});
    }
    add({id:'more-start',contexts:['page'],type:'separator'});
    add({id:'choose',contexts:['page'],title:tr('Elegir otra colección…')});
    lastMenu=signature;
  }).catch(error=>console.warn('Organum menu',error.message));
}
api.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local')return;
  if(changes[languageKey])setBackgroundLanguage(changes[languageKey].newValue);
  if([languageKey,recentKey,activeKey].some(key=>changes[key]))rebuild();
});
api.runtime.onInstalled.addListener(rebuild);
api.runtime.onStartup.addListener(rebuild);
const libraryChanges=new BroadcastChannel('enlaces-library');
libraryChanges.onmessage=rebuild;
rebuild();
api.contextMenus.onClicked.addListener((info,tab)=>{
  if(info.menuItemId==='open-library')return void openLibrary('',tab);
  if (info.menuItemId==='collect-selection') {
    void prepare(tab).then(()=>openCollector(tab,info.frameId || 0)); return;
  }
  const url=info.linkUrl||info.pageUrl||tab?.url;
  if(!tab||!webUrl(url))return;
  void languageReady.then(async()=>{
    const key=info.menuItemId;
    let destination;
    if(key==='later'){
      const active=(await api.storage.local.get(activeKey))[activeKey];
      destination={orgId:active||(await readLibrary()).organizations[0].id,quickSave:true};
    }else if(key!=='choose'&&key!=='choose-link'&&!tab.incognito){
      await refresh;
      destination=destinations.get(key);
      const active=(await api.storage.local.get(activeKey))[activeKey];
      if(active && active!==destination?.orgId)destination=undefined;
    }
    await prepare(tab);
    const context={url,linkUrl:info.linkUrl,destination};
    if(info.linkUrl){
      const original=new URL(url),targetUrl=unwrap(original);
      if(targetUrl.href!==original.href||indirect(targetUrl)){
        context.url=targetUrl.href;
        context.evidence=observed({unresolved:indirect(targetUrl),short:url,titleScore:10});
      }
      const source=info.frameUrl||info.pageUrl||tab.url;
      if(original.hostname==='t.co'&&webUrl(source)&&site(new URL(source).hostname)==='x.com'){
        try{
          const target={tabId:tab.id,frameIds:[info.frameId||0]};
          await api.scripting.executeScript({target,files:['detector.js']});
          const [frame]=await api.scripting.executeScript({target,func:(href,page)=>globalThis.__organumTargets.context(href,page),args:[url,source]});
          const row=frame?.result;
          if(webUrl(row?.url)&&(row.short===url||row.url===url)){
            Object.assign(context,{url:row.url,title:row.title,evidence:observed(row),references:row.references});
          }
        }catch{ /* Keep the exact browser URL when the page is unavailable. */ }
      }
    }
    await openPageCapture(tab,context);
  }).catch(()=>void api.tabs.create({url:api.runtime.getURL('popup.html?capture=expired')}));
});
import {autoPreview} from './preview-worker.js';
import { captureRequest, commitCaptureRequest, cleanCaptureRequests } from '../storage.js';
import { captureBatch, validateBatchCommand } from './batch-capture.js';

async function resumeCaptures() {
  const records = await api.storage.local.get(null);
  for (const [key, value] of Object.entries(records)) {
    if (!key.startsWith('organum:batch:')) continue;
    try {
      if (value?.needsDestination) continue;
      const command = validateBatchCommand(value);
      await captureRequest(command.requestId, command);
      await commitCaptureRequest(command.requestId, captureBatch);
      // Only remove the command that was committed, never a newer draft.
      if ((await api.storage.local.get(key))[key]?.requestId === command.requestId) {
        await api.storage.local.remove(key);
      }
    } catch (error) {
      // Surface invalid destinations without attaching their pages to a
      // different window after restart. Never discard transient IDB failures.
      if (error.display) {
        await api.storage.local.set({ [key]: { ...value, needsDestination: true } });
      }
    }
  }
}
api.runtime.onStartup.addListener(() => { void resumeCaptures().catch(()=>{}); });

api.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'organum:capture-batch') return;
  if (sender.id !== api.runtime.id || sender.url?.split(/[?#]/)[0] !== api.runtime.getURL('popup.html')) {
    respond({ ok: false, message: tr("Origen de captura no permitido.") }); return;
  }
  (async () => {
    await languageReady;
    const command = validateBatchCommand(message.command);
    await captureRequest(command.requestId, command);
    const result = await commitCaptureRequest(command.requestId, captureBatch);
    if(!sender.tab?.incognito&&!api.extension?.inIncognitoContext){
      void api.storage.local.get('autoCovers').then(async prefs=>{
        if(!prefs.autoCovers)return;
        const urls=[...new Set(command.pages.map(page=>page.url))];
        for(let i=0;i<urls.length;i+=3)await Promise.allSettled(urls.slice(i,i+3).map(autoPreview));
      }).catch(()=>{});
    }
    const channel = new BroadcastChannel('enlaces-library'); channel.postMessage('updated'); channel.close();
    void api.storage.local.get(null).then(records => cleanCaptureRequests(Object.entries(records)
      .filter(([key])=>key.startsWith('organum:batch:')).map(([,value])=>value.requestId))).catch(() => {});
    return result;
  })().then(result => respond({ ok: true, result }), error => respond({ ok: false,
    invalid: !!error.display, message: error.display ? error.message : tr("No se confirmó el guardado. Reintenta para comprobarlo.") }));
  return true;
});
