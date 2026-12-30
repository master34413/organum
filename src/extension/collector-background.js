import {openLibrary} from './library-navigation.js';
import {resolveX,shortX} from './x-redirect.js';
import {observed} from '../link-evidence.js';
import {identity} from './smart-target.js';
import {recordCollection} from '../collection-access.js';
import {dockIcon,inlineIcon} from '../local-icons.js';
import {stageArt,persistArt,dropArt} from './preview-worker.js';
import {openPageCapture} from './overlay-background.js';
import { extension as api } from './platform.js';
import { collectorEnabled, unifiedDock } from './features.js';
import { sameDocument } from './detect.js';
import { collect, undoCollection, validateCollection } from './collector-model.js';
import { organizationRoute } from '../organizations.js';
import { readLibrary, captureRequest, commitCaptureRequest, writeLibrary, cleanCaptureRequests } from '../storage.js';
import { sourceUrl } from '../references.js';
import { webUrl } from '../library.js';
import { tr } from '../i18n.js';
import { showCaptureHost } from './overlay-host.js';
import { authorizedOverlay } from './overlay-model.js';

function detectLinks(...args){return globalThis.__organumTargets.detect(...args);}
import {mountDock} from './dock-host.js';
const path = api.runtime.getURL('collector.html');
const opening = new Map();
export async function openCollector(tab,frameId=0,picked) {
  const selection=true;
  const token = crypto.randomUUID();
  const target = {tabId:tab.id,frameIds:[0]};
  // Start reading while activeTab still refers to the initiating document.
  const reading=picked?Promise.resolve({...picked,tabId:tab.id,selection:true}):readPage();
  if(picked){
    const [mark]=await api.scripting.executeScript({target,func:(key,token)=>{
      if(globalThis.__organumDock?.key!==key)return false;
      globalThis.__organumReview={token,href:location.href};
      return true;
    },args:[picked.key,token]});
    if(!mark?.result)throw Error();
  }
  if(selection){
    const {rows,artwork,covers}=await reading;
    for(const row of rows||[]){
      row.references=tab.incognito||picked?.tabs?[]:(row.references||[]).filter(r=>sourceUrl(r.url)&&r.url!==row.url);
    }
    if(!picked?.direct && !picked?.tabs && rows?.length===1 && webUrl(rows[0].url))return openPageCapture(tab,{url:rows[0].url,linkUrl:rows[0].url,title:rows[0].title,artwork,covers,evidence:observed(rows[0]),references:rows[0].references});
  }
  const session={id:token,sourceFrameId:selection?frameId:0,createdAt:Date.now(),mode:'overlay',source:{id:tab.id,incognito:!!tab.incognito}};
  session.quickKind=picked?.tabs?"tabs":"selection";
  if(picked?.tabs)session.tabs=picked.rows.map(({tabId,url})=>({tabId,url}));
  opening.set(token,{session,reading});
  const timer=setTimeout(()=>opening.delete(token),30000);
  try {
    const src=path+'#'+token;
    if(webUrl(tab.url)){
      const mounted=await api.scripting.executeScript({target,func:showCaptureHost,
        args:[{src,id:token,label:tr('Guardar selección'),batch:true}]}).catch(()=>[]);
      if(mounted?.[0]?.result?.ok){
        void api.scripting.insertCSS({target,css:'dialog#organum-capture-host::backdrop{background:rgba(12,14,24,.46)!important}'}).catch(()=>{});
        return;
      }
    }
    if(picked)throw Error();
    session.mode='fallback';
    const win=await api.windows.create({url:'about:blank',type:'popup',width:920,height:680,incognito:!!tab.incognito});
    session.fallbackTabId=win.tabs?.[0]?.id??(await api.tabs.query({windowId:win.id}))[0].id;
    await api.tabs.update(session.fallbackTabId,{url:src});
  } catch(error) {
    clearTimeout(timer);opening.delete(token);throw error;
  }
  async function readPage(){
    let data = {error:'restricted'};
    if (webUrl(tab.url)) {
      try {
        await api.scripting.executeScript({target:{tabId:tab.id,frameIds:[frameId]},files:['detector.js']});
        const [frame] = await api.scripting.executeScript({target:selection?{tabId:tab.id,frameIds:[frameId]}:target,func:detectLinks,args:[selection,token,false,!tab.incognito]});
        data = frame.result || {error:'failed'};

      } catch (e) { if (!/access|permission|restricted|inject/i.test(e.message)) data={error:'failed'}; }
    }
    return {...data,tabId:tab.id,windowId:tab.windowId,selection};
  }
}

const draftKey=id=>'organum:dock:'+id;
const draftWrites=new Map();
function serializeDraft(id,work){
  const next=(draftWrites.get(id)||Promise.resolve()).catch(()=>{}).then(work);
  draftWrites.set(id,next);
  const done=()=>{if(draftWrites.get(id)===next)draftWrites.delete(id);};
  next.then(done,done);
  return next;
}
api.tabs.onRemoved.addListener(id=>void serializeDraft(id,()=>api.storage.session.remove(['organum:review:'+id,draftKey(id)])).catch(()=>{}));

api.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (!collectorEnabled || sender.id!==api.runtime.id || !msg?.type?.startsWith('collector:')) return;
  const page=sender.url?.split(/[?#]/)[0];
  if(msg.type==='collector:expandX'){
    if(sender.frameId!==0||!sender.tab?.active||sender.tab.incognito||!/^https:\/\/(?:www\.)?(?:x|twitter)\.com\//.test(sender.url))return;
    (async()=>{
      if(!await api.permissions.request({origins:['https://t.co/*']}))return null;
      const key=draftKey(sender.tab.id),draft=(await api.storage.session.get(key))[key];
      if(!draft||draft.key!==msg.key||draft.href!==sender.url)return null;
      const queue=draft.rows.filter(r=>r.unresolved&&shortX(r.url)).slice(0,12);
      const result={};
      async function worker(){
        while(queue.length){
          const {url}=queue.shift();
          const target=await resolveX(url).catch(()=>null);
          if(target)result[url]=target;
        }
      }
      await Promise.all([worker(),worker()]);
      return result;
    })().then(reply,()=>reply(null));
    return true;
  }
  if(msg.type==='collector:library'){
    if(sender.frameId!==0||!sender.tab?.active||!webUrl(sender.url))return;
    openLibrary('',sender.tab).then(()=>reply(true),()=>reply(false));
    return true;
  }
  if(msg.type==='collector:shortcuts'){
    if(sender.frameId!==0||!sender.tab?.active||!webUrl(sender.url))return;
    (async()=>{
      if(api.commands.openShortcutSettings)await api.commands.openShortcutSettings();
      else if(api.runtime.getURL('').startsWith('chrome-extension:'))await api.tabs.create({url:'chrome://extensions/shortcuts'});
      else return false;
      return true;
    })().then(reply,()=>reply(false));
    return true;
  }
  if(msg.type==='collector:switch'){
    if(!unifiedDock||sender.frameId!==0||!sender.tab?.active||!webUrl(sender.url))return;
    api.tabs.sendMessage(sender.tab.id,{type:'organum:leave-picker',id:msg.id}).then(reply,()=>reply(false));
    return true;
  }
  if(msg.type==='collector:icon'){
    if(sender.frameId!==0||!sender.tab||!webUrl(sender.url)||!webUrl(msg.url))return;
    const local=new URL(sender.url).origin===new URL(msg.url).origin?inlineIcon(sender.tab.favIconUrl):'';
    dockIcon(msg.url,sender.tab.incognito).then(icon=>reply(icon||local),()=>reply(local));
    return true;
  }
  if(msg.type==='collector:draft'||msg.type==='collector:matches'){
    if(sender.frameId!==0||!sender.tab||!webUrl(sender.url))return;
    const id=sender.tab.id;
    if(msg.type==='collector:draft'){
      if(sender.tab.incognito)return;
      serializeDraft(id,async()=>{
        const name=draftKey(id),draft=(await api.storage.session.get(name))[name];
        if(!draft||draft.key!==msg.key||draft.href!==sender.url)return;
        if(msg.discard)return api.storage.session.remove(name);
        if(!Array.isArray(msg.rows)||!msg.rows.every(r=>webUrl(r.url)))throw Error();
        await api.storage.session.set({[name]:{...draft,rows:msg.rows,filters:msg.filters,at:Date.now()}});
      }).then(()=>reply({ok:true}),()=>reply({ok:false}));
    }else{
      const wanted=new Set(msg.urls.filter(webUrl).map(identity));
      readLibrary().then(ws=>{
        const matched=new Set();
        for(const org of ws.organizations)for(const space of org.spaces)
          for(const c of space.collections)for(const link of c.links){
            if(!webUrl(link.url))continue;
            const url=identity(link.url);
            if(wanted.has(url))matched.add(url);
          }
        reply(msg.urls.filter(url=>webUrl(url)&&matched.has(identity(url))));
      },()=>reply(null));
    }
    return true;
  }
  if(msg.type==='collector:picked'){
    if(!sender.tab?.active||sender.frameId!==0||!webUrl(sender.url))return;
    (async()=>{
      const [frame]=await api.scripting.executeScript({target:{tabId:sender.tab.id,frameIds:[0]},func:key=>{
        const dock=globalThis.__organumDock;
        return dock?.key===key?dock.snapshot():null;
      },args:[msg.key]});
      const picked=frame?.result;
      if(!picked?.rows?.length||picked.rows.some(row=>!webUrl(row.url)))throw Error();
      for(const row of picked.rows)row.references=sender.tab.incognito?[]:row.references.filter(r=>sourceUrl(r.url));
      await openCollector(sender.tab,0,picked);
      return {ok:true};
    })().then(reply,()=>reply({ok:false}));
    return true;
  }
  if(msg.type==='collector:tabs'||msg.type==='collector:current'){
    if(!unifiedDock||!sender.tab?.active||sender.frameId!==0||!webUrl(sender.url))return;
    const tab=sender.tab;
    (async()=>{
      if(msg.type==='collector:current'){
        await openPageCapture(tab);
        return {ok:true};
      }
      const granted=await api.permissions.request({permissions:['tabs']}).catch(()=>api.permissions.contains({permissions:['tabs']}));
      if(!granted)return {ok:false,denied:true};
      const tabs=await api.tabs.query({windowId:tab.windowId});
      return {ok:true,rows:tabs.filter(t=>t.incognito===tab.incognito&&webUrl(t.url))
        .map(t=>({url:t.url,title:t.title||t.url,tabId:t.id,active:t.active,icon:inlineIcon(t.favIconUrl),references:[]}))};
    })().then(reply,()=>reply({ok:false}));
    return true;
  }
  if(page!==(['collector:open','collector:dock'].includes(msg.type)?api.runtime.getURL('popup.html'):path))return;
  (async()=>{
    if (msg.type==='collector:open'||msg.type==='collector:dock') {
      const windowScope=sender.tab?.windowId!=null?{windowId:sender.tab.windowId}:{currentWindow:true};
      const [tab] = await api.tabs.query({active:true,...windowScope});
      if(msg.type==='collector:dock')return startDock(tab,!!msg.en,!!msg.toolbar);
      await openCollector(tab);
      return {};
    }
    const key='organum:review:'+sender.tab?.id;
    const ticket=opening.get(msg.token);
    const session=ticket?.session||(await api.storage.session.get(key))[key];
    const closing=msg.type==='collector:close';
    const sessionIdentity=closing&&session?{...session,createdAt:Date.now()}:session;
    if(!authorizedOverlay(sessionIdentity,sender,path)||session.id!==msg.token)return {error:'expired'};
    if (msg.type==='collector:read') {
      if(!ticket)return {error:'expired'};
      opening.delete(msg.token);
      session.frame={tabId:sender.tab.id,frameId:sender.frameId,documentId:sender.documentId};
      await api.storage.session.set({[key]:session});
      const {covers,artwork,...data}=await ticket.reading;
      if(!session.source.incognito)stageArt(session.id,covers);
      const preferences=await api.storage.local.get(['organum-language','organum:theme','organum:active-organization','organum:keep-origin','organum:recent-collections']);
      if(session.source.incognito)preferences['organum:recent-collections']=[];return {...data,preferences};
    }
    if(!session.frame)return {error:'expired'};
    if(msg.type==='collector:catalog'){
      // Firefox subframes cannot use tabs and may see partitioned storage.
      // Only return matches for this review, never the rest of the saved URLs.
      const wanted=new Set(msg.urls.filter(webUrl).map(identity));
      const ws=await readLibrary();
      return {organizations:ws.organizations.map(({id,name,tags,spaces})=>({id,name,tags,
        spaces:spaces.map(({id,name,collections})=>({id,name,
          collections:collections.map(({id,name,links,color,iconId,sourceKey})=>({id,name,color,iconId,sourceKey,count:links.length,links:links
            .filter(link=>webUrl(link.url)&&wanted.has(identity(link.url)))
            .map(({id,url,title})=>({id,url,title}))}))
        }))
      }))};
    }
    if(msg.type==='collector:view'&&session.destination){
      await openLibrary(session.destination,session.source);
      return {};
    }
    if(msg.type==='collector:resize'||msg.type==='collector:close'||msg.type==='collector:receipt'){
      if(closing){dropArt(session.id);await api.storage.session.remove(key);}
      if(session.mode==='overlay')await api.tabs.sendMessage(session.source.id,{
        type:'organum:overlay-host',id:session.id,action:msg.type.slice(10),height:msg.height
      },{frameId:0});
      return {};
    }
    const report=(urls,undo=false)=>api.tabs.sendMessage(session.source.id,{
      type:'organum:overlay-host',id:session.id,action:'dock-result',urls,undo
    },{frameId:0}).catch(()=>{});
    if (msg.type==='collector:undo') {
      const record = await captureRequest('review:'+msg.requestId);
      if (!record?.fingerprint||session.lastRequest!==msg.requestId) throw new Error();
      await writeLibrary(ws=>undoCollection(ws,record.result));
      await report(session.lastUrls||[],true);
    } else if (msg.type==='collector:save') {
      if(msg.tabId!==session.source.id)return {error:'expired'};
      const source=await api.tabs.get(msg.tabId).catch(()=>null);
      if (!source?.active) return {error:'expired'};
      const [frame]=await api.scripting.executeScript({target:{tabId:msg.tabId,frameIds:[session.sourceFrameId??0]},func:sameDocument,args:[msg.token]});
      if (!frame?.result) return {error:'expired'};
      const command=validateCollection(session.source.incognito||session.tabs?{...msg.command,keep:false}:msg.command);
      if(session.quickKind&&command.quickSave)command.quickKind=session.quickKind;
      if(session.tabs){
        const current=await api.tabs.query({windowId:source.windowId});
        for(const row of command.rows){
          const original=session.tabs.find(t=>t.url===row.url);
          if(!original||!current.some(t=>t.id===original.tabId&&t.url===row.url)){
            return {message:tr('La página cambió. Vuelve a analizarla.')+' '+new URL(row.url).hostname};
          }
        }
      }
      const result=await commitCaptureRequest('review:'+command.requestId,collect,command);
      if(result.collectionId){
        session.lastRequest=command.requestId;
        session.lastUrls=(result.savedIndexes||[]).map(i=>msg.command.rows[i].url);
        if(!session.source.incognito)void persistArt(session.id,session.lastUrls).catch(()=>{});
        await report(session.lastUrls);
        await recordCollection(result.organizationId,result.collectionId,{privateContext:session.source.incognito}).catch(()=>{});
        session.destination=command.quickKind?organizationRoute(result.organizationId,'later',command.requestId):organizationRoute(result.organizationId,'collection',result.collectionId);
        await api.storage.session.set({[key]:session});
      }
      void cleanCaptureRequests([], 'review:').catch(()=>{});
      return {result};
    } else return {error:'expired'};
    return {};
  })().then(value=>{
    if (value.result || msg.type==='collector:undo') {
      const channel=new BroadcastChannel('enlaces-library');
      channel.postMessage('updated'); channel.close();
    }
    reply(value);
  },e=>reply({message:e.display?e.message:tr('No se confirmó el guardado. Reintenta para comprobarlo.')}));
  return true;
});

export async function startDock(tab,en=false,idle=false,command){
  if(!webUrl(tab?.url))return {ok:false};
  const target={tabId:tab.id,frameIds:[0]};
  const [existing]=await api.scripting.executeScript({target,args:[idle,command||null],func:(toolbar,action)=>{
    if(!globalThis.__organumDock)return false;
    globalThis.__organumDock.focus(toolbar,action);return true;
  }});
  if(existing?.result)return {ok:true};
  const key=crypto.randomUUID();
  const restored=tab.incognito?{}:await serializeDraft(tab.id,async()=>{
    const name=draftKey(tab.id),previous=(await api.storage.session.get(name))[name];
    const {rows=[],filters}=previous?.href===tab.url&&Date.now()-previous.at<1800000?previous:{};
    await api.storage.session.set({[name]:{key,href:tab.url,at:Date.now(),rows,filters}});
    return {rows,filters};
  });
  await api.scripting.executeScript({target,files:['detector.js']});
  await api.scripting.executeScript({target,func:detectLinks,args:[true,null,true]});
  const active=(await api.storage.local.get('organum:active-organization'))['organum:active-organization'];
  const {organizations}=await readLibrary();
  const {name,id}=organizations.find(o=>o.id===active)||organizations[0];
  const shortcut=(await api.commands.getAll().catch(()=>[])).find(c=>c.name==='open-collections')?.shortcut||'';
  const [frame]=await api.scripting.executeScript({target,func:mountDock,args:[key,en,restored.rows||[],tab.url,!!tab.incognito,restored.filters||{},unifiedDock,idle,{name,id,shortcut},command||null]});
  return {ok:!!frame?.result};
}
