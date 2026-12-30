// Serialized by scripting.executeScript; keep this function self-contained.
export function showCaptureHost({src, id, label, saved, batch}) {
  const api = globalThis.browser || globalThis.chrome;
  const key = '__organumCaptureHost';
  if (globalThis[key]) globalThis[key].dispose();
  const dock=globalThis.__organumDock;
  if(dock?.embed&&!saved){
    const frame=document.createElement('iframe');
    const url=new URL(src);
    url.searchParams.set('dock','1');
    frame.src=url.href;
    frame.title=label;
    const handle=dock.embed(frame,id);
    function dispose(){
      if(globalThis[key]?.id!==id)return;
      api.runtime.onMessage.removeListener(receive);
      delete globalThis[key];
      handle.close();
    }
    function receive(message,sender,respond){
      if(sender.id!==api.runtime.id||message?.type!=='organum:overlay-host'||message.id!==id)return;
      switch(message.action){
        case 'focus':frame.focus();break;
        case 'visible':break;
        case 'receipt':handle.receipt(batch?message.height:145);break;
        case 'dock-result':dock.record(message.urls,message.undo);break;
        case 'close':dispose();respond({ok:true});return;
        case 'resize':handle.resize(message.height);break;
        default:return;
      }
      respond({ok:frame.isConnected&&frame.offsetHeight>0});
    }
    globalThis[key]={id,dispose};
    api.runtime.onMessage.addListener(receive);
    frame.focus();
    return {ok:true,docked:true};
  }
  const before = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'organum-capture-host';
  dialog.setAttribute('aria-label',label);
  for (const [name,value] of Object.entries({
    all:'initial',display:'block',position:'fixed',inset:'0',margin:'auto',padding:'0',border:'0',
    width:batch?'min(916px, calc(100vw - 24px))':'min(794px, calc(100vw - 24px))',
    height:'min(620px, calc(100dvh - 24px))',
    'max-width':'none','max-height':'none','border-radius':'12px',
    background:'transparent',overflow:'hidden','box-shadow':'0 12px 48px #0003',
  })) dialog.style.setProperty(name,value,'important');
  const frame = document.createElement('iframe');
  frame.src=src; frame.title=label;
  frame.style.cssText='display:block!important;border:0!important;width:100%!important;height:100%!important;';
  if(batch){
    const shell=document.createElement('div');
    shell.style.cssText='display:block!important;width:100%!important;height:100%!important';
    shell.attachShadow({mode:'closed'}).append(frame);
    dialog.append(shell);
  }else dialog.append(frame);
  document.documentElement.append(dialog);
  let receipt=false,disposed=false;
  const previousOverflow = document.documentElement.style.getPropertyValue('overflow');
  const previousPriority = document.documentElement.style.getPropertyPriority('overflow');
  document.documentElement.style.setProperty('overflow','hidden','important');
  function restore() {
    if(document.documentElement.style.getPropertyValue('overflow')==='hidden') {
      if(previousOverflow)document.documentElement.style.setProperty('overflow',previousOverflow,previousPriority);
      else document.documentElement.style.removeProperty('overflow');
    }
    if(before?.isConnected)before.focus({preventScroll:true});
  }
  // A site may hide an already mounted frame after the initial readiness check.
  function visibleHost(){
    return dialog.open && frame.isConnected && frame.offsetWidth>0 && frame.offsetHeight>0 &&
      [dialog,frame].every(el=>getComputedStyle(el).visibility==='visible' && getComputedStyle(el).opacity!=='0');
  }
  const observer=new MutationObserver(()=>{
    if(disposed||receipt||visibleHost())return;
    if(batch)return dispose();
    observer.disconnect();
    void api.runtime.sendMessage({type:'organum:overlay-host-hidden',id}).catch(()=>dispose());
  });
  function dispose() {
    if(disposed)return; disposed=true;observer.disconnect();
    api.runtime.onMessage.removeListener(onMessage);
    dialog.remove();if(!receipt)restore();
    globalThis.__organumDock?.resume();
    if(globalThis[key]?.id===id)delete globalThis[key];
  }
  function cancel() {if(batch)return dispose();void api.runtime.sendMessage({type:'organum:overlay-host-cancel',id}).then(r=>{if(!r?.ok)dispose();}).catch(()=>dispose());}
  function onMessage(message,sender,respond) {
    if(sender.id!==api.runtime.id || message?.type!=='organum:overlay-host' || message.id!==id)return;
    if(message.action==='focus'||message.action==='visible'){
      const visible=!receipt&&visibleHost();
      if(visible && message.action==='focus')frame.focus();
      respond({ok:visible});
    }
    if(message.action==='dock-result'){
      globalThis.__organumDock?.record(message.urls,message.undo);
      respond({ok:true});return;
    }
    if(message.action==='close'){dispose();respond({ok:true});}
    if(message.action==='receipt') {
      if(batch){
        dialog.style.setProperty('width','min(520px, calc(100vw - 24px))','important');
        dialog.style.setProperty('height','min('+Math.min(580,Math.max(210,message.height||360))+'px, calc(100dvh - 24px))','important');
        respond({ok:true});return;
      }
      receipt=true;dialog.close();restore();
      for(const [name,value] of Object.entries({inset:'auto 16px 16px auto',margin:'0',width:'min(360px, calc(100vw - 24px))',height:'min(154px, calc(100dvh - 24px))'}))dialog.style.setProperty(name,value,'important');
      dialog.show();restore();respond({ok:true});
    }
    if(message.action==='resize'&&!receipt){dialog.style.setProperty('height',`min(${Math.min(620,Math.max(480,Number(message.height)||480))}px, calc(100dvh - 24px))`,'important');respond({ok:true});}
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();cancel();});
  dialog.addEventListener('close',()=>{if(!receipt&&!disposed)cancel();});
  api.runtime.onMessage.addListener(onMessage);
  globalThis[key]={id,dispose};
  try {
    if(saved)onMessage({type:'organum:overlay-host',id,action:'receipt'},{id:api.runtime.id},()=>{});
    else{
      dialog.showModal();frame.focus();
      for(const el of [dialog,frame])observer.observe(el,{attributes:true,attributeFilter:['style','class','hidden']});
    }
  }
  catch(error){dispose();throw error;}
  return {ok:true};
}
