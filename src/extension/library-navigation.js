import {extension as api} from './platform.js';

const prefix='organum:library-tab:';
const type='organum:focus-library';

// A content page can replace a registered tab. Only the live library may
// acknowledge a request and navigate itself. Never redirect a stale tab ID.
export async function registerLibrary(navigate) {
  const tab=await api.tabs.getCurrent();
  if(!tab)return;
  const remember=()=>api.storage.session.set({[prefix+tab.id]:Date.now()}).catch(()=>{});
  api.runtime.onMessage.addListener((message,sender,reply)=>{
    if(sender.id!==api.runtime.id||sender.tab||message?.type!==type||message.tabId!==tab.id)return;
    if(message.route && message.route!==location.hash){
      if(document.querySelector('dialog[open]')){reply(false);return;}
      navigate(message.route);
    }
    reply(true);
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void remember();});
  await remember();
}

let queue=Promise.resolve();
const opening=new Map();
export function openLibrary(route='',source={}){
  const key=JSON.stringify([!!source.incognito,route]);
  if(opening.has(key))return opening.get(key);
  const task=queue.then(()=>focusLibrary(route,source)).finally(()=>opening.delete(key));
  queue=task.catch(()=>{});
  opening.set(key,task);
  return task;
}

async function focusLibrary(route,source){
  const tabs=(await api.tabs.query({})).filter(t=>!!t.incognito===!!source.incognito);
  const times=await api.storage.session.get(tabs.map(t=>prefix+t.id));
  const candidates=tabs.filter(t=>times[prefix+t.id]).sort((a,b)=>
    Number(b.id===source.id)-Number(a.id===source.id)||times[prefix+b.id]-times[prefix+a.id]);
  for(const tab of candidates){
    const live=await api.runtime.sendMessage({type,tabId:tab.id,route}).catch(()=>false);
    if(!live)continue;
    try{
      await api.tabs.update(tab.id,{active:true});
      await api.windows.update(tab.windowId,{focused:true});
      return;
    }catch{continue;}
  }
  const windowId=source.windowId??tabs.find(t=>t.id===source.id)?.windowId;
  await api.tabs.create({url:api.runtime.getURL('index.html')+(route||'#resume'),...(windowId!=null?{windowId}:{})});
}
export function forgetLibraryTab(id){
  return api.storage.session.remove(prefix+id).catch(()=>{});
}
