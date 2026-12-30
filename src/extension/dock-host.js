// Serialized for scripting.executeScript. Keep private library data in the review iframe.
export function mountDock(key,en,restored=[],href=location.href,privateTab=false,initial={},unified=false,idle=false,library={},command=null) {
  if(!globalThis.__organumTargets||location.href!==href)return false;
  if(!globalThis.__organumPick)return false;
  if(globalThis.__organumDock){globalThis.__organumDock.focus(idle,command);return true;}
  const api=globalThis.browser||globalThis.chrome;
  const t=(es,english)=>en?english:es;
  const host=document.createElement('div');
  host.id='organum-visual-dock';
  host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important';
  const shadow=host.attachShadow({mode:'closed'});
  const make=(tag,parent,value)=>{
    const node=document.createElement(tag);
    if(value)node.textContent=value;
    parent.append(node);return node;
  };
  make('style',shadow,`
    *{box-sizing:border-box} [hidden]{display:none!important}
    section{position:absolute;bottom:16px;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 16px);color:#faf9ff;font:13px/1.45 system-ui,sans-serif;color-scheme:dark}
    nav,aside{background:#1d1d24;border:1px solid #41414d;border-radius:16px;box-shadow:0 6px 24px #0004;pointer-events:auto}
    nav,header,footer,article,button{display:flex;align-items:center;gap:6px}
    nav{padding:5px;gap:3px;flex-wrap:wrap;justify-content:center}
    button{cursor:pointer;justify-content:center;background:transparent;border:0;color:inherit;border-radius:10px;padding:0 9px;font:inherit;font-weight:550;min-height:36px}
    @media(hover:hover){aside button:hover,nav:not([data-fluid]) button:hover{background:#393941}}
    nav{position:relative;isolation:isolate}
    .glide{position:absolute;left:0;top:0;pointer-events:none;z-index:-1;width:40px;height:40px;border-radius:10px;background:#393941;opacity:0;transform-origin:0 0;transition:opacity 80ms}
    nav{--fluid-fast:80ms}
    .glide.moving{transition:opacity var(--fluid-fast),transform var(--fluid-fast) cubic-bezier(.22,1,.36,1)}
    @media(prefers-reduced-motion:reduce){nav .glide{transition:none}}
    @media(prefers-reduced-motion:no-preference) and (pointer:fine){
      section[data-pointer] aside:not(.embedded){transition:opacity 160ms,scale 160ms cubic-bezier(.23,1,.32,1);transform-origin:bottom}
      section[data-pointer][data-edge=top] aside{transform-origin:top}
      section[data-pointer] aside[hidden]{transition:opacity 125ms,scale 125ms,display 125ms allow-discrete;opacity:0;scale:.97;pointer-events:none}
      @starting-style{section[data-pointer] aside:not(.embedded):not([hidden]){opacity:0;scale:.97}}
    }
    button:disabled{opacity:.45;cursor:default}
    button[aria-pressed=true]{background:#47366d;color:#e6dbff}
    button.primary{background:#c6afff;color:#211737}
    :focus-visible{outline:2px solid #e0ceff;outline-offset:1px}
    aside,output{position:absolute;bottom:calc(100% + 9px);left:50%;transform:translateX(-50%);width:min(375px,calc(100vw - 18px));padding:14px}
    aside{max-height:calc(100dvh - 118px);display:flex;flex-direction:column;gap:9px;overflow:auto;overscroll-behavior:contain}
    output{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#24242c;color:white;text-align:center;border-radius:10px;width:max-content;max-width:95vw;padding:6px 12px}
    input{font:inherit;background:#121217;color:white;border:1px solid #50505e;border-radius:8px;padding:8px;width:100%}
    main{overflow:auto;min-height:54px;overscroll-behavior:contain}
    article{border-bottom:1px solid #393940;padding:7px 0;gap:10px}
    article div{min-width:0;flex:1}b,small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    small{font-size:12px;color:#c3bfce} header,footer{justify-content:space-between}
    i{font:600 13px system-ui;background:#393544;color:#d8c7ff;border-radius:8px;padding:7px}
    svg{width:17px;height:17px}mark{position:fixed;border:2px solid #8156ef;background:#966aff26;border-radius:4px}
    nav{max-width:calc(100vw - 16px)}
    nav button{padding:0 8px;min-width:32px}
    aside>small{margin-top:-10px}footer{padding-top:6px;border-top:1px solid #393940}
    aside header button:not(:last-child){margin-left:auto;color:#d8c6ff;font-size:12px}
    aside label:has(select){border-top:1px solid #393943;padding-top:9px}
    @media(max-width:400px){aside header{gap:2px}aside header button{padding:0 5px}}
    aside select{margin-left:auto;max-width:62%}
    aside label{display:flex;gap:8px;align-items:center;padding:4px}
    aside select{padding:8px;border-radius:8px;background:#292931;color:inherit}
    aside input[type=checkbox]{width:16px;accent-color:#b494fa}
    article i{display:grid;place-items:center;flex-shrink:0;width:32px;height:32px;padding:0;overflow:hidden}
    article i>*{grid-area:1/1}
    nav button:first-child{cursor:grab}
    nav:has(button[aria-expanded=true]) .primary{display:none}
    nav{width:max-content;margin-inline:auto;gap:4px}
    nav [data-tool=tabs]{margin-inline-end:5px}
    nav .restore{margin-inline-start:5px}
    section{width:min(444px,calc(100vw - 16px))}
    section[data-mini],section:is([data-edge=right],[data-edge=left]){width:max-content}
    aside{width:min(444px,calc(100vw - 16px))}
    aside :is(header,footer,input){flex-shrink:0}
    article small{font-size:11px}
    .danger{color:#ffaaa4}
    .danger.confirm{background:#902d3c;color:white}
    @media(max-width:480px){
      nav{max-width:100%!important;justify-content:space-around}
      nav .extra,nav .primary{display:none}
      aside{padding:10px}
      article{gap:7px}
      footer button{padding:0 6px}
    }
    section[data-edge=top]{bottom:auto;top:16px}
    [data-edge=top] :is(aside,output){top:calc(100% + 8px);bottom:auto}
    section:is([data-edge=left],[data-edge=right]){top:50%;bottom:auto;transform:translateY(-50%);left:16px}
    section[data-edge=right]{right:16px;left:auto}
    :is([data-edge=left],[data-edge=right]) nav{flex-direction:column}
    :is([data-edge=left],[data-edge=right]) :is(aside,output){left:calc(100% + 8px);bottom:auto;top:50%;transform:translateY(-50%)}
    [data-edge=right] :is(aside,output){left:auto;right:calc(100% + 8px)}
    [data-mini] nav button:not(.restore){display:none}
    [data-mini] nav{border-radius:30px}
    @media(max-width:480px){nav{max-width:290px}nav button{padding:0 5px;min-width:30px}aside{max-height:calc(100dvh - 114px)}}
    @media(max-width:430px){nav button{padding:0 6px}nav{gap:0}section{bottom:8px}}
  `);
  const marks=make('div',shadow), shell=make('section',shadow);
  const chosenMarks=make('div',shadow),anchors=new WeakMap();
  shell.style.zIndex='2';
  for(const layer of [marks,chosenMarks]){
    layer.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:1';
  }
  if(unified)make('style',shadow,`
    section,aside{width:min(460px,calc(100vw - 16px))}
    nav{gap:2px}nav button{padding:0 7px}
    aside.embedded{padding:0;overflow:hidden;background:#1d1d26;height:min(554px,calc(100dvh - 118px))}
    aside.embedded iframe{border:none;width:100%;height:100%;display:block;flex:auto;min-height:0}
    aside.tabs article{padding:0;border:0;margin:2px 0}
    aside.tabs article label{padding:0 0 0 9px;height:40px;border-radius:8px;gap:9px;font-size:13px}
    aside.tabs label:is(:hover,:focus-within){background:#32313e}
    aside.tabs label:has(:checked){background:#44385e;color:#f2ebff}
    aside .library{font-size:12px;color:#bdbdcc;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;flex:none}
    aside footer{flex-wrap:wrap;gap:6px}
    aside footer>:first-child:not([hidden]),aside footer:not(.closing)>button:nth-last-child(3){margin-right:auto}
    aside footer.closing{justify-content:flex-end}
    aside footer.closing button{margin:0!important}
    aside.settings label{min-height:40px;font-size:14px}
    .settings a{display:flex;align-items:center;justify-content:space-between;padding:0 10px;min-height:40px;border-radius:8px;color:inherit;text-decoration:none;font-size:14px}
    .settings a:hover,.settings a:focus-visible{background:#34343e}
    .settings a:focus-visible{outline:2px solid #c6aeff}
    .settings a span{color:#c6aeff}
    @media(prefers-reduced-motion:no-preference){
      button:enabled:not(:focus-visible){transition:transform 160ms cubic-bezier(.23,1,.32,1)}
      button:enabled:active:not(:focus-visible){transform:scale(.96)}
    }
    @media(max-width:407px){aside footer{justify-content:flex-end}aside footer button{padding-inline:6px;font-size:12px}}
    nav{padding:6px;gap:3px;background:#19191f;box-shadow:0 2px 5px #0002,0 8px 22px #0003}
    nav button{position:relative;min-width:40px;min-height:40px;padding:0 9px}
    nav svg{width:20px;height:20px}
    .tip{position:fixed;z-index:4;pointer-events:none;max-width:calc(100vw - 16px);padding:6px 10px;font:500 12px/1.4 system-ui;color:#fff;background:#19191f;border:1px solid #41414d;border-radius:8px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    @media(max-width:480px){nav{gap:1px;padding:4px}nav button{min-width:34px;padding:0 5px}}
    @media(pointer:coarse){nav button{min-height:44px}}
    section[data-drag] nav{outline:1px solid #bca5ff;cursor:grabbing}
    section[data-drag] nav button{cursor:grabbing}
    .edge-preview{position:fixed;pointer-events:none;background:#bca5ff;border-radius:4px}
    .edge-preview:is([data-side=bottom],[data-side=top]){height:4px;width:96px;left:calc(50% - 48px);bottom:4px}
    .edge-preview[data-side=top]{top:4px}
    .edge-preview:is([data-side=left],[data-side=right]){height:96px;width:4px;top:calc(50% - 48px);left:4px}
    .edge-preview[data-side=right]{left:auto;right:4px}
    aside.embedded.saved{box-shadow:none}
    aside.tabs label span{flex:1}
    aside.tabs label i,aside.tabs label img,aside.tabs label svg{width:16px;height:16px;flex:none;background:none}
    aside.tabs label input{flex:none;margin:0}
    aside.tabs .box-cell{display:grid;place-items:center;width:44px;height:100%;touch-action:none;user-select:none;flex:none}
    aside.tabs .range label{box-shadow:inset 3px 0 #cbbaff;background:#43365f}
    aside.tabs .range label:not(:has(:checked)){background:#343440}
    @media(pointer:coarse){aside.tabs article label{height:44px}}
    nav button[aria-busy=true]{background:#44385e;cursor:progress}
    nav button span{font-variant-numeric:tabular-nums;min-width:2ch}
    @media(forced-colors:active){aside.tabs .range label{outline:1px solid Highlight}}
    @media(prefers-reduced-motion:no-preference){
      section[data-pointer] .tabs label{transition:background-color 100ms ease}
    }
    [data-tool=library]{margin-inline-end:6px}
    [data-tool=library]::after{content:'';position:absolute;right:-4px;top:10px;height:20px;width:1px;background:#41414d}
    :is([data-edge=left],[data-edge=right]) [data-tool=library]{margin:0 0 6px}
    :is([data-edge=left],[data-edge=right]) [data-tool=library]::after{right:10px;top:auto;bottom:-4px;width:20px;height:1px}
    nav button[data-open]{background:#4b396d;color:#d5c4ff}
    aside.tabs article label{display:flex;flex:1;min-width:0;cursor:pointer}
    aside.tabs article label>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    @media(max-width:480px){nav{max-width:100%}nav button{padding:0 4px;min-width:32px}}
  `);
  let repaint=0;
  const anchorUrls=new WeakMap();
  function paint(){
    if(repaint)return;
    repaint=requestAnimationFrame(()=>{
      repaint=0;chosenMarks.replaceChildren();
      if(busy||mini||paused)return;
      for(const row of rows){
        const anchor=anchors.get(row)?.deref();
        if(!anchor?.isConnected||anchor.href!==anchorUrls.get(row))continue;
        for(const el of targets.related(anchor))for(const rect of el.getClientRects()){
          if(rect.bottom<0||rect.top>innerHeight||!rect.width)continue;
          const tag=make('mark',chosenMarks);
          tag.style.cssText='border:0;background:#16b97926;box-shadow:inset 0 -2px #13875e;left:'+rect.left+'px;top:'+rect.top+'px;width:'+rect.width+'px;height:'+rect.height+'px';
        }
      }
    });
  }
  const hint=make('output',shell), tray=make('aside',shell), nav=make('nav',shell);
  nav.ariaLabel=t('Recolector de Organum','Organum collector');
  const paths={
    library:'M6.5 17.5 17.5 6.5M7 6.5h10.5V17',
    current:'M6 3h12v18l-6-4-6 4zM9 9h6m-3-3v6',
    tabs:'M3 4h18v16H3zM3 9h18M10 4v5',
    movie:'M4 4h16v16H4zM10 8l6 4-6 4z',
    person:'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0',
    document:'M6 3h8l4 4v14H6zM9 11h6M9 15h6',
    link:'M10 13a5 5 0 007 0l4-4a5 5 0 00-7-7l-2 2M14 11a5 5 0 00-7 0l-4 4a5 5 0 007 7l2-2',
    move:'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1',
    camera:'M8 4h8q4 0 4 4v8q0 4-4 4H8q-4 0-4-4V8q0-4 4-4 M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M17 7h.1',
    filters:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
    minus:'M5 12h14',
    pick:'M3 3l17 7-7 3-3 7z',close:'M6 6l12 12M18 6L6 18',
    tray:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'
  };
  function button(parent,label,action,icon,text){
    const b=make('button',parent);b.type='button';b.ariaLabel=label;if(parent!==nav)b.title=label;b.onclick=action;
    if(icon)glyph(b,icon);
    if(text||!icon)make('span',b,text||label);
    return b;
  }
  const iconCache=new Map(), previews=new WeakMap();
  function showIdentity(box,row,url){
    const avatar=['profile','channel','community'].includes(row.kind);
    const video=['video','short','reel'].includes(row.kind);
    const a=anchors.get(row)?.deref();
    if(!previews.has(row)&&a?.isConnected&&a.href===anchorUrls.get(row)&&(targets.classify(a.href).key===row.key||a.href===row.short)){
      const image=targets.thumbnail(a,row);
      if(image){
        try{
          const canvas=document.createElement('canvas');
          canvas.width=canvas.height=64;
          const w=image.naturalWidth,h=image.naturalHeight,s=Math.min(w,h);
          const ctx=canvas.getContext('2d');
          if(targets.fitArtwork(row.kind,row.url)){
            const scale=64/Math.max(w,h);
            ctx.drawImage(image,(64-w*scale)/2,(64-h*scale)/2,w*scale,h*scale);
          }else ctx.drawImage(image,(w-s)/2,(h-s)/2,s,s,0,0,64,64);
          canvas.style.cssText='width:32px;height:32px;border-radius:'+(avatar?'50%':'6px');
          previews.set(row,canvas);
        }catch{}
      }
    }
    if(previews.has(row)){box.append(previews.get(row));return;}
    const domain=targets.site(url.hostname);
    if(['x.com','instagram.com','reddit.com'].includes(domain)){
      const badge=make('span',box,domain==='x.com'?'𝕏':domain==='reddit.com'?'r/':'');
      badge.style.cssText='width:16px;height:16px;display:grid;place-items:center;font:bold 11px/1 system-ui;color:white;flex:none;border-radius:4px;background:'+
        (domain==='x.com'?'#080808':domain==='reddit.com'?'#fa4500':'linear-gradient(35deg,#fcba30,#ff2359,#773be7)');
      if(domain==='instagram.com')glyph(badge,'camera');
    }else glyph(box,video?'movie':avatar?'person':['file','document','article'].includes(row.kind)?'document':'link');
    if(!iconCache.has(url.origin)){
      if(iconCache.size>=128)iconCache.delete(iconCache.keys().next().value);
      iconCache.set(url.origin,api.runtime.sendMessage({type:'collector:icon',url:url.origin}).catch(()=>''));
    }
    iconCache.get(url.origin).then(data=>{
      if(!data||!box.isConnected)return;
      const img=new Image(18,18);
      img.alt='';
      img.onload=()=>{if(box.isConnected)box.replaceChildren(img);};
      img.src=data;
    });
  }
  function glyph(b,icon){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      for(const [k,v] of Object.entries({viewBox:'0 0 24 24',stroke:'currentColor',fill:'none','stroke-width':'1.8','stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
      const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[icon]);svg.append(path);b.append(svg);
    svg.setAttribute('aria-hidden','true');
  }
  let rows=restored,paused=idle,busy=false,confirm=false;
  const controller=new AbortController();
  const listen=(name,fn)=>window.addEventListener(name,fn,{capture:true,signal:controller.signal});
  const head=make('header',tray),heading=make('strong',head);
  const back=button(head,t('Volver','Back'),()=>panel(false),'close');
  const sharedOrigin=make('small',tray);
  const search=make('input',tray);search.type='search';search.ariaLabel=search.placeholder=t('Buscar en la bandeja','Search tray');
  const expandLabel=t('Consultar destinos en t.co','Check destinations on t.co');
  const expand=button(tray,expandLabel,async()=>{
    const batch=new Set(rows.filter(r=>r.unresolved));
    expand.disabled=true;
    expand.textContent=t('Consultando…','Checking…');
    const mapping=await api.runtime.sendMessage({type:'collector:expandX',key}).catch(()=>null);
    expand.disabled=false;
    expand.textContent=expandLabel;
    if(!host.isConnected||location.href!==href)return;
    if(!mapping){expand.textContent=t('Permitir acceso a t.co y reintentar','Allow t.co access and retry');return;}
    const next=[];
    for(const row of rows){
      const url=batch.has(row)&&mapping[row.url];
      let item=row;
      if(url){
        const info=targets.classify(url),dest=new URL(url);
        const title=[row.hint,row.url,'t.co'].includes(row.title)?dest.hostname+dest.pathname:row.title;
        item={...row,url,title,short:row.url,unresolved:false,key:info.key,kind:info.kind};
        if(anchors.has(row)){anchors.set(item,anchors.get(row));anchorUrls.set(item,row.url);}
      }
      const existing=next.find(other=>same(other,item));
      if(existing)existing.references=[...new Map([...existing.references,...item.references].map(ref=>[ref.url,ref])).values()];
      else next.push(item);
    }
    change(next);
    if(!Object.keys(mapping).length)expand.textContent=t('Sin confirmar · Reintentar en t.co','Unconfirmed · Retry on t.co');
  });
  const list=make('main',tray), foot=make('footer',tray);
  const explanation=make('div',tray,t('Se vaciará la bandeja. Tu biblioteca seguirá igual.','The tray will be cleared. Your library will stay the same.'));
  foot.before(explanation);
  const stay=button(foot,t('Cancelar','Cancel'),()=>panel(false));
  const clear=button(foot,t('Vaciar','Clear'),()=>confirm?dispose():change([]));
  const quick=button(foot,t('Organizar después','Organize later'),()=>review(true));
  const proceed=button(foot,t('Revisar','Review'),review);proceed.className='primary';
  const libraryName=make('div',tray,library.name);libraryName.className='library';libraryName.title=library.name;foot.before(libraryName);
  let direct=false;
  let edge='bottom',mini=false,epoch=0;
  const filters=make('aside',shell);filters.className='settings';filters.hidden=true;
  const opts=make('header',filters);
  make('strong',opts,t('Ajustes del dock','Dock settings'));
  button(opts,t('Cerrar','Close'),()=>panel(false),'close');
  const targets=globalThis.__organumTargets;
  function projectLink(label,url){
    const a=make('a',filters,label);
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    make('span',a,'↗').ariaHidden='true';
    return a;
  }
  const customize=button(filters,t('Personalizar atajo','Customize shortcut'),async()=>{
    if(!await api.runtime.sendMessage({type:'collector:shortcuts'}).catch(()=>false))
      notice(t('Complementos → ⚙ → Administrar atajos de extensiones','Add-ons → ⚙ → Manage Extension Shortcuts'));
  });
  customize.style.justifyContent='space-between';
  make('kbd',customize,library.shortcut||t('Sin asignar','Unassigned'));
  projectLink(t('Donar en el sitio web de Organum','Donate on the Organum website'),'https://getorganum.vercel.app/');
  projectLink(t('Regálanos una estrella en GitHub','Give us a star on GitHub'),'https://github.com/master34413/organum');
  const same=(a,b)=>(a.key||a.url)===(b.key||b.url);
  for(const row of rows){const c=targets.classify(row.url);row.key=c.key;row.kind??=c.kind;}
  button(opts,t('Restablecer','Reset'),()=>place('bottom'));
  opts.append(opts.querySelector('button'));
  const position=make('select',make('label',filters,t('Posición del dock','Dock position')));position.ariaLabel=t('Posición','Position');
  for(const [value,label] of [['bottom',t('Abajo','Bottom')],['left',t('Izquierda','Left')],['right',t('Derecha','Right')],['top',t('Arriba','Top')]])
    position.append(new Option(label,value));
  function place(next){
    edge=innerWidth<600||innerHeight<510?'bottom':next;
    shell.dataset.edge=position.value=edge;
    shell.style.removeProperty('translate');
  }
  position.onchange=()=>place(position.value);
  const grip=button(nav,t('Mover barra','Move toolbar'),()=>{},'move');
  grip.style.touchAction='none';
  // Drag thresholds and cancellation adapted from https://microinteractions.dev/resize-handle/
  const preview=make('div',shadow);preview.className='edge-preview';preview.hidden=true;
  let drag,snap,cancelRange;
  function closestEdge(x,y){
    if(innerWidth<600||innerHeight<510)return 'bottom';
    const distances=[innerHeight-y,x,innerWidth-x,y];
    return ['bottom','left','right','top'][distances.indexOf(Math.min(...distances))];
  }
  function stopDrag(commit=false){
    if(!drag)return;
    const {id,moved}=drag;drag=null;
    if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);
    delete shell.dataset.drag;preview.hidden=true;
    const before=nav.getBoundingClientRect();
    place(commit&&moved?preview.dataset.side:edge);
    if(!moved||!motion.matches)return;
    const after=nav.getBoundingClientRect();
    const dx=before.x+before.width/2-after.x-after.width/2;
    const dy=before.y+before.height/2-after.y-after.height/2;
    snap=shell.animate([{translate:dx+'px '+dy+'px'},{translate:'0 0'}],{duration:240,easing:'cubic-bezier(.23,1,.32,1)'});
  }
  grip.onpointerdown=e=>{
    if(e.button||!e.isPrimary||drag)return;
    const offset=getComputedStyle(shell).translate;
    snap?.cancel();
    if(offset!=='none')shell.style.translate=offset;
    const [x,y=0]=offset==='none'?[0]:offset.split(' ').map(parseFloat);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:x,dy:y,min:e.pointerType==='touch'?10:2};
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<drag.min)return;
    drag.moved=true;shell.dataset.drag='';
    shell.style.translate=(dx+drag.dx)+'px '+(dy+drag.dy)+'px';
    preview.dataset.side=closestEdge(e.clientX,e.clientY);preview.hidden=false;
  };
  grip.onpointerup=e=>{if(drag?.id===e.pointerId)stopDrag(true);};
  grip.onlostpointercapture=grip.onpointercancel=e=>{if(drag?.id===e.pointerId)stopDrag();};
  grip.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||drag)return;
    const next={ArrowUp:'top',ArrowDown:'bottom',ArrowLeft:'left',ArrowRight:'right'}[e.key];
    if(next){e.preventDefault();snap?.cancel();place(next);}
  };
  const filterBtn=button(nav,t('Ajustes del dock','Dock settings'),()=>{
    const show=filters.hidden;panel(false);
    filters.hidden=!show;filterBtn.ariaExpanded=String(show);
    (show?customize:filterBtn).focus();
  },'filters');
  function persist(discard=false){
    if(privateTab||location.href!==href)return;
    api.runtime.sendMessage({type:'collector:draft',key,filters:{internal:true,external:true,highlight:true},rows:rows.filter(r=>!committed.has(r.url)),discard})
      .then(r=>{if(!r?.ok)notice(t('No se pudo guardar el borrador','Draft could not be saved'));}).catch(()=>{});
  }
  const pick=button(nav,t('Marcar enlaces','Pick links'),()=>{
    paused=!paused;
    panel(false);
    pick.focus();
    if(!paused)notice(t('Haz clic en un enlace para marcarlo','Click a link to mark it'));
  },'pick');
  const small=matchMedia('(max-width:480px)');
  function narrow(){
    if(small.matches)filters.append(grip);
    else nav.prepend(grip);
    filterBtn.ariaLabel=small.matches?t('Más opciones','More options'):t('Ajustes del dock','Dock settings');
  }
  small.addEventListener('change',narrow,{signal:controller.signal});narrow();
  const toggle=button(nav,t('Bandeja','Tray'),()=>panel(tray.hidden),'tray','0');
  toggle.lastChild.setAttribute('aria-live','polite');
  const save=button(nav,t('Revisar','Review'),review);save.className='primary';
  filterBtn.before(pick,toggle);
  let tabRequest=0,alternate=null,tabPanel=null,reviewSource=null;
  if(unified){
    save.hidden=true;
    const current=button(nav,t('Guardar pestaña actual','Save current tab'),()=>openTabs(true),'current');
    const many=button(nav,t('Guardar pestañas','Save tabs'),()=>openTabs(false),'tabs');
    current.dataset.tool='current';many.dataset.tool='tabs';
    pick.before(current,many);
    const libraryButton=button(nav,t('Abrir Organum','Open Organum'),()=>api.runtime.sendMessage({type:'collector:library'}).catch(()=>false),'library');
    libraryButton.dataset.tool='library';
    filterBtn.after(libraryButton);
  }
  async function openTabs(single){
    if(busy||nav.querySelector(single?'[data-tool=current][aria-busy=true]':'[data-tool=tabs][aria-busy=true]'))return;
    panel(false);
    const turn=++tabRequest;
    const opener=nav.querySelector(single?'[data-tool=current]':'[data-tool=tabs]');
    opener.focus({preventScroll:true});opener.ariaBusy='true';
    const result=await api.runtime.sendMessage({type:single?'collector:current':'collector:tabs'}).catch(()=>null);
    opener.removeAttribute('aria-busy');
    if(single&&result?.ok)return;
    if(turn!==tabRequest||!host.isConnected||busy)return;
    if(result?.denied)return notice(t('Permite el acceso a las pestañas o guarda la actual','Allow tab access or save the current tab'));
    if(!result?.rows?.length)return notice(t('No se pudieron leer las pestañas','Could not read tabs'));
    const pane=tabPanel=make('aside',shell);pane.className='tabs';
    const top=make('header',pane);
    make('strong',top,t('Guardar pestañas','Save tabs'));
    const entries=[];
    const all=button(top,t('Seleccionar todo','Select all'),()=>{
      const visible=entries.filter(e=>!e.item.hidden);
      const checked=visible.some(e=>!e.input.checked);
      for(const {input,row} of visible){
        input.checked=checked;
        if(checked)selected.add(row);else selected.delete(row);
      }
      update();
    });
    button(top,t('Cerrar','Close'),()=>panel(false),'close');
    const query=make('input',pane);query.type='search';query.title=query.placeholder=query.ariaLabel=t('Buscar pestañas','Search tabs');
    const choices=make('main',pane),selected=new Set();
    const foot=make('footer',pane);
    const total=make('span',foot);let announce;
    const live=make('div',pane);live.ariaLive='polite';live.style.cssText='position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden';
    choices.ariaLabel=t('Arrastra sobre las casillas o usa Mayús y las flechas. Escape cancela.','Drag over checkboxes or use Shift and arrows. Escape cancels.');
    const destination=make('div',pane,library.name);destination.className='library';destination.title=library.name;pane.append(foot);
    const later=button(foot,t('Organizar después','Organize later'),()=>choose(true));
    const next=button(foot,t('Elegir colección','Choose collection'),()=>choose(false));next.className='primary';
    function choose(fast){
      const items=result.rows.filter(r=>selected.has(r));
      if(!items.length)return;
      alternate=[...new Map(items.map(({tabId,url,title})=>[url,{tabId,url,title,references:[]}])).values()];
      review(fast);
    }
    const empty=make('small',choices,t('Sin resultados','No matches'));
    empty.setAttribute('role','status');
    function update(){
      const visible=entries.filter(e=>!e.item.hidden);
      const full=visible.length>0&&visible.every(e=>e.input.checked);
      empty.hidden=!!visible.length;
      all.disabled=!visible.length;
      all.title=all.ariaLabel=all.firstElementChild.textContent=query.value.trim()
        ?(full?t('Desmarcar visibles','Deselect visible'):t('Seleccionar visibles','Select visible'))
        :(full?t('Desmarcar todo','Deselect all'):t('Seleccionar todo','Select all'));
      later.disabled=next.disabled=!selected.size;
      total.textContent=selected.size+' / '+result.rows.length;
      clearTimeout(announce);
      announce=setTimeout(()=>{live.textContent=total.textContent;},250);
    }
    for(const row of result.rows){
      const item=make('article',choices),label=make('label',item);
      const input=make('input',label);input.type='checkbox';input.title=row.url;
      input.onchange=()=>{if(input.checked)selected.add(row);else selected.delete(row);update();};
      entries.push({item,input,row});
      const icon=make('i',label);
      if(row.icon){
        const img=make('img',icon);img.alt='';
        img.onerror=()=>{if(icon.isConnected){img.remove();showIdentity(icon,row,new URL(row.url));}};
        img.src=row.icon;
      }else showIdentity(icon,row,new URL(row.url));
      make('span',label,row.title).title=row.title+' — '+row.url;
      if(row.active)make('small',label,t('Actual','Current'));
      const cell=make('div',label);cell.className='box-cell';cell.append(input);
      input.ariaLabel=row.title;
      item.dataset.search=(row.title+' '+row.url).toLowerCase();
    }
    // https://microinteractions.dev/drag-select/ — keep native checkbox activation outside drags.
    let range,anchor,scrollFrame,skipClick=false;
    const visibleRows=()=>entries.filter(entry=>!entry.item.hidden);
    function applyBand(items,start,end,value,before){
      for(const [i,entry] of items.entries()){
        const inside=i>=Math.min(start,end)&&i<=Math.max(start,end);
        entry.item.classList.toggle('range',!!range&&inside);
        const next=inside?value:before[i];
        if(entry.input.checked===next)continue;
        entry.input.checked=next;
        if(next)selected.add(entry.row);else selected.delete(entry.row);
        entry.input.dispatchEvent(new Event('input',{bubbles:true}));
      }
      update();
    }
    function track(){
      if(!range)return;
      const {items,start,value,before,y}=range;
      const rect=choices.getBoundingClientRect();
      const first=items[0].item.getBoundingClientRect();
      const index=Math.max(0,Math.min(items.length-1,Math.floor((y-first.top)/(first.height+2))));
      if(range.end!==index){range.end=index;applyBand(items,start,index,value,before);}
      const speed=y<rect.top+20?-6:y>rect.bottom-20?6:0;
      if(speed){
        const prior=choices.scrollTop;choices.scrollTop+=speed;
        if(choices.scrollTop!==prior)scrollFrame=requestAnimationFrame(track);
      }
    }
    function finish(cancel){
      if(!range)return;
      const {id,items,before,start}=range;
      range=null;cancelRange=null;cancelAnimationFrame(scrollFrame);
      if(choices.hasPointerCapture(id))choices.releasePointerCapture(id);
      if(cancel)applyBand(items,-1,-1,false,before);else anchor=items[start];
      items.forEach(({item,input},i)=>{
        item.classList.remove('range');
        if(!cancel&&before[i]!==input.checked)input.dispatchEvent(new Event('change',{bubbles:true}));
      });
      skipClick=true;setTimeout(()=>{skipClick=false;},0);
    }
    choices.onpointerdown=e=>{
      if(!e.isPrimary||e.button||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!e.target.closest('.box-cell'))return;
      const items=visibleRows(),start=items.findIndex(o=>o.item.contains(e.target));
      if(start<0)return;
      e.preventDefault();items[start].input.focus({preventScroll:true});
      choices.setPointerCapture(e.pointerId);
      range={id:e.pointerId,items,start,value:!items[start].input.checked,before:items.map(o=>o.input.checked),y:e.clientY,end:start};
      cancelRange=()=>finish(true);
      applyBand(items,start,start,range.value,range.before);
    };
    choices.onpointermove=e=>{if(range?.id===e.pointerId){range.y=e.clientY;cancelAnimationFrame(scrollFrame);track();}};
    choices.onpointerup=e=>{if(range?.id===e.pointerId)finish(false);};
    choices.onpointercancel=choices.onlostpointercapture=e=>{if(range?.id===e.pointerId)finish(true);};
    choices.addEventListener('click',e=>{
      if(skipClick&&e.detail){e.preventDefault();e.stopPropagation();return;}
      const items=visibleRows(),i=items.findIndex(o=>o.item.contains(e.target));
      if(i<0)return;
      if(e.shiftKey&&items.includes(anchor)){
        e.preventDefault();
        queueMicrotask(()=>applyBand(items,items.indexOf(anchor),i,!selected.has(items[i].row),items.map(o=>selected.has(o.row))));
      }else anchor=items[i];
    },true);
    choices.onkeydown=e=>{
      if(!e.shiftKey||!['ArrowDown','ArrowUp'].includes(e.key))return;
      const items=visibleRows(),i=items.findIndex(o=>o.input===e.target),j=i+(e.key==='ArrowDown'?1:-1);
      if(i<0||!items[j])return;
      e.preventDefault();if(!items.includes(anchor))anchor=items[i];
      applyBand(items,items.indexOf(anchor),j,anchor.input.checked,items.map(o=>o.input.checked));
      items[j].input.focus();
    };
    query.oninput=()=>{for(const {item:el} of entries)el.hidden=!el.dataset.search.includes(query.value.trim().toLowerCase());update();};
    update();query.focus();
  }
  const minimize=button(nav,t('Minimizar','Minimize'),()=>{
    const oldRect=nav.getBoundingClientRect();
    mini=!mini;
    panel(false);shell.toggleAttribute('data-mini',mini);
    minimize.ariaLabel=mini?t('Restaurar','Restore'):t('Minimizar','Minimize');
    minimize.replaceChildren();glyph(minimize,mini?'tray':'minus');
    if(mini)make('span',minimize,String(rows.length));
    minimize.focus();
    if(motion.matches&&shell.hasAttribute('data-pointer')){
      minimize.animate([{opacity:.6},{opacity:1}],{duration:160});
      const now=nav.getBoundingClientRect();
      const plate=make('div',shadow);
      plate.style.cssText='position:fixed;pointer-events:none;background:#1d1d24;border-radius:16px;left:'+now.left+'px;top:'+now.top+'px;width:'+now.width+'px;height:'+now.height+'px';
      shadow.insertBefore(plate,shell);
      const dx=oldRect.left-now.left+(oldRect.width-now.width)/2;
      const dy=oldRect.top-now.top+(oldRect.height-now.height)/2;
      const settle=plate.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+oldRect.width/now.width+','+oldRect.height/now.height+')'},{transform:'none'}],{duration:160,easing:'cubic-bezier(.23,1,.32,1)'});
      settle.onfinish=settle.oncancel=()=>plate.remove();
    }
  },'minus');
  minimize.className='restore';
  button(nav,t('Cerrar','Close'),close,'close').dataset.exit='';
  function notice(value){hint.hidden=false;hint.textContent=value;}
  function panel(open,closing=false){
    hideTip();
    tabRequest++;
    const previous=tabPanel?nav.querySelector('[data-tool=tabs]'):!filters.hidden?filterBtn:confirm?nav.querySelector('[data-exit]'):toggle;
    cancelRange?.();tabPanel?.remove();tabPanel=null;
    epoch++;prediction=null;filters.hidden=true;filterBtn.ariaExpanded='false';
    confirm=closing;marks.replaceChildren();hint.hidden=true;tray.hidden=!open;render();
    (open?(confirm?stay:search):(previous||toggle)).focus({preventScroll:true});
  }
  function render(){
    paint();
    pick.ariaPressed=String(!paused);
    toggle.ariaExpanded=String(!tray.hidden);
    toggle.lastChild.textContent=String(rows.length);
    toggle.ariaLabel=t('Bandeja','Tray')+' · '+rows.length;
    save.disabled=proceed.disabled=clear.disabled=!rows.length;
    if(tray.hidden)return;
    search.hidden=list.hidden=confirm;
    expand.hidden=confirm||privateTab||!/^(?:www\.)?(x|twitter)\.com$/.test(location.hostname)||!rows.some(r=>r.unresolved&&r.url.startsWith('https://t.co/'));
    stay.hidden=!confirm;
    explanation.hidden=!confirm;
    back.hidden=proceed.hidden=confirm;
    libraryName.hidden=quick.hidden=confirm||!unified;
    quick.disabled=!rows.length;
    foot.classList.toggle('closing',confirm);
    clear.className=confirm?'danger confirm':'';
    proceed.textContent=proceed.title=proceed.ariaLabel=unified?t('Elegir colección','Choose collection'):t('Revisar ','Review ')+rows.length+' →';
    const n=rows.length;
    heading.textContent=confirm?(n===1?t('¿Descartar el enlace y salir?','Discard the link and exit?'):t('¿Descartar '+n+' enlaces y salir?','Discard '+n+' links and exit?')):t('Bandeja','Tray')+' · '+n;
    clear.textContent=clear.ariaLabel=clear.title=confirm?t('Descartar y salir','Discard and exit'):t('Vaciar','Clear');
    const origin=rows[0]?.references[0]?.url;
    const shared=origin&&rows.every(r=>r.references[0]?.url===origin);
    sharedOrigin.hidden=confirm||!shared;
    sharedOrigin.textContent=shared?t('Desde ','From ')+new URL(origin).hostname:'';
    list.replaceChildren();if(confirm)return;
    for(const row of rows){
      if(!confirm && !(row.title+' '+row.url+' '+(row.hint||'')).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
      const item=make('article',list),url=new URL(row.url);
      item.dataset.url=row.url;showIdentity(make('i',item),row,url);
      const info=make('div',item);
      const uncertain=t('Destino sin confirmar','Unconfirmed destination');
      const label=row.unresolved&&[url.hostname,row.url,row.hint].includes(row.title)?t('Enlace acortado','Short link'):row.title;
      make('b',info,label);
      make('small',info,row.unresolved?[row.hint||url.hostname,uncertain].join(' · '):row.url);
      info.title=label+' — '+row.url;
      if(!shared&&row.references.length)make('small',info,t('Desde ','From ')+new URL(row.references[0].url).hostname);
      if(!confirm)button(item,t('Quitar ','Remove ')+row.title,()=>{change(rows.filter(r=>r!==row));search.focus();},'close');
    }
    if(!list.childElementCount)make('small',list,rows.length?t('Sin resultados','No matches'):t('Marca enlaces con un clic','Click links to select them'));
  }
  search.oninput=render;
  function change(next){
    const previous=rows,animate=motion.matches&&!shadow.activeElement?.matches(':focus-visible');
    const shift=animate&&!tray.hidden&&next.length===rows.length-1;
    const positions=shift?new Map([...list.querySelectorAll('article')].map(el=>[el.dataset.url,el.offsetTop])):null;
    epoch++;rows=next;render();persist();
    if(animate&&previous.length!==next.length)toggle.lastChild.animate([{scale:'1.16'},{scale:'1'}],{duration:160});
    if(positions)for(const item of list.querySelectorAll('article')){
      const dy=positions.get(item.dataset.url)-item.offsetTop;
      if(dy)item.animate([{translate:'0 '+dy+'px'},{translate:'0 0'}],{duration:160,easing:'cubic-bezier(.23,1,.32,1)'});
    }
  }
  function close(){if(rows.length)panel(true,true);else dispose();}
  function dispose(unloading=false){
    if(!unloading)persist(true);
    cancelRange?.();hideTip();snap?.cancel();cancelAnimationFrame(repaint);controller.abort();host.remove();delete globalThis.__organumDock;delete globalThis.__organumPick;targets.dispose();globalThis.__organumTargets?.dispose?.();delete globalThis.__organumTargets;
  }
  async function review(fast=false){
    if(busy||!(alternate||rows).length)return;
    direct=fast===true;
    reviewSource=alternate?'tabs':'tray';
    epoch++;busy=true;shell.ariaBusy='true';paint();marks.replaceChildren();shell.hidden=!unified;
    try{
      const response=await api.runtime.sendMessage({type:'collector:picked',key});
      if(!response?.ok)throw Error();
    }catch{resume();panel(false);notice(t('No se pudo abrir. Reintenta.','Could not open. Try again.'));}
  }
  const committed=new Set();
  function record(urls,undo){
    if(!busy)return;
    if(reviewSource==='tabs'){
      for(const input of tabPanel?.querySelectorAll('input[type=checkbox]')||[]){
        if(urls.includes(input.title)){
          input.checked=!!undo;
          input.dispatchEvent(new Event('change'));
        }
      }
      return;
    }
    if(reviewSource!=='tray')return;
    for(const url of urls)if(undo)committed.delete(url);else committed.add(url);
    persist();
  }
  function resume(){
    shell.ariaBusy='false';
    const from=reviewSource;
    reviewSource=null;alternate=null;
    busy=false;
    if(from==='tabs'&&tabPanel){tabPanel.hidden=false;tabPanel.querySelector('input')?.focus();return;}
    if(!from&&unified){panel(false);pick.focus();return;}
    if(committed.size){
      rows=rows.filter(row=>!committed.has(row.url));
      committed.clear();
      if(!rows.length&&!switching){dispose();return;}
    }
    const offset=list.scrollTop;
    shell.hidden=false;panel(true);list.scrollTop=offset;
  }
  let switching=false;
  function embed(frame,id){
    if(mini)minimize.click();
    busy=true;epoch++;marks.replaceChildren();chosenMarks.replaceChildren();
    if(tabPanel)tabPanel.hidden=true;
    tray.hidden=hint.hidden=filters.hidden=true;
    const pane=make('aside',shell);pane.className='embedded';
    const activeTool=reviewSource==='tabs'?nav.querySelector('[data-tool=tabs]'):reviewSource==='tray'?toggle:nav.querySelector('[data-tool=current]');
    activeTool?.setAttribute('data-open','');
    let next;
    const switchTool=event=>{
      const target=event.target.closest('button');
      if(!target||target===grip)return;
      event.stopImmediatePropagation();
      if(next)return;
      next=target;
      switching=true;
      api.runtime.sendMessage({type:'collector:switch',id}).catch(()=>false).then(ok=>{
        if(!ok&&pane.isConnected){next=null;switching=false;}
      });
    };
    nav.addEventListener('click',switchTool,true);
    // Mount once. Keep the iframe measurable and focusable until its first layout.
    const waitForSize=!reviewSource;
    if(waitForSize){pane.style.opacity='0';pane.style.pointerEvents='none';frame.style.pointerEvents='none';}
    pane.append(frame);
    // Keep iframe hit targets stable, including the first click on Undo.
    const canAnimate=()=>motion.matches&&shell.hasAttribute('data-pointer');
    const easing='cubic-bezier(.23,1,.32,1)';
    let shown=false,readyTimer,readyFrame;
    function revealPane(){
      if(shown||!pane.isConnected)return;
      shown=true;clearTimeout(readyTimer);
      pane.style.removeProperty('opacity');pane.style.removeProperty('pointer-events');
      frame.style.removeProperty('pointer-events');
      if(canAnimate())pane.animate([{opacity:0},{opacity:1}],{duration:110,easing});
    }
    if(waitForSize)readyTimer=setTimeout(revealPane,1800);
    else revealPane();
    let backdrop;
    function receipt(height){
      if(finished)return;
      revealPane();finished=true;
      const old=pane.getBoundingClientRect();
      pane.classList.add('saved');
      pane.style.height=Math.min(550,Math.max(145,height||310))+'px';
      if(!canAnimate())return;
      const rect=pane.getBoundingClientRect();
      backdrop=make('div',shadow);
      backdrop.style.cssText='position:fixed;pointer-events:none;background:#1d1d26;border-radius:16px;left:'+rect.x+'px;top:'+rect.y+'px;width:'+rect.width+'px;height:'+rect.height+'px';
      shadow.insertBefore(backdrop,shell);
      const dy=old.y-rect.y+(old.height-rect.height)/2;
      const tween=backdrop.animate([{transform:'translateY('+dy+'px) scaleY('+old.height/rect.height+')'},{transform:'none'}],{duration:240,easing});
      tween.onfinish=tween.oncancel=()=>backdrop.remove();
    }
    let finished=false;
    return {
      resize(height){
        if(!shown){
          cancelAnimationFrame(readyFrame);
          readyFrame=requestAnimationFrame(()=>{readyFrame=requestAnimationFrame(revealPane);});
        }
        if(!finished&&Number.isFinite(height))pane.style.height='min('+Math.max(240,Math.min(554,height))+'px, calc(100dvh - 118px))';
      },
      receipt,
      close(){
        clearTimeout(readyTimer);cancelAnimationFrame(readyFrame);
        backdrop?.remove();
        nav.removeEventListener('click',switchTool,true);
        activeTool?.removeAttribute('data-open');
        pane.remove();resume();switching=false;
        if(next){panel(false);if(next!==activeTool)next.click();}
      }
    };
  }
  function snapshot(){
    if(!busy)return null;
    const result={key,direct,libraryId:library.id,rows:alternate||rows,tabs:!!alternate,domain:location.hostname};
    if(!alternate&&!privateTab){
      result.covers=targets.captureArt(rows,row=>{
        const a=anchors.get(row)?.deref();
        return a?.isConnected&&a.href===anchorUrls.get(row)?a:null;
      });
      if(rows.length===1)result.artwork=result.covers[0]?.data;
    }
    return result;
  }
  globalThis.__organumDock={key,record,embed:unified?embed:null,snapshot,
    focus:(toolbar=true,action)=>{
      if(mini){minimize.click();if(!action)return;}
      if(busy){shadow.querySelector('iframe')?.focus();return;}
      if(action==='save-current-page'){void openTabs(true);return;}
      if(action==='select-links'){
        paused=false;
        panel(false);
        pick.focus({preventScroll:true});
        notice(t('Haz clic en un enlace para marcarlo','Click a link to mark it'));
        return;
      }
      if(!toolbar&&rows.length&&!tabPanel&&filters.hidden&&!confirm){panel(true);return;}
      if(shadow.activeElement)return;
      const target=tabPanel?.querySelector('input')||(!filters.hidden?customize:!tray.hidden?(confirm?stay:search):pick);
      target.focus({preventScroll:true});
    },
    resume:()=>{if(busy)resume();}};
  function resolve(a,light=false){
    const row=globalThis.__organumPick(a,light);
    const previous=row&&rows.find(r=>same(r,row));
    if(previous){anchors.set(previous,new WeakRef(a));anchorUrls.set(previous,a.href);paint();}

    return row;
  }
  function link(event){
    if(!host.isConnected){dispose();return;}
    if(busy||tabPanel||paused||mini||!filters.hidden||confirm||!event.isTrusted||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||globalThis.__organumCaptureHost)return;
    const path=event.composedPath();
    if(!path.includes(host))return targets.hit(path,event.clientX,event.clientY);
  }
  let prediction;
  async function predict(event){
    marks.replaceChildren();
    const a=link(event);if(!a)return;
    {
      const row=resolve(a,true);if(!row)return;
      prediction={a,url:row.url};

    }
    for(const el of targets.related(a))for(const r of el.getClientRects()){
      const rect=make('mark',marks);
      Object.assign(rect.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    }
  }
  listen('pointerover',predict);
  listen('focusin',predict);
  listen('focusout',()=>{marks.replaceChildren();hint.hidden=true;});
  listen('pointerout',()=>{epoch++;marks.replaceChildren();hint.hidden=true;});
  listen('scroll',()=>{marks.replaceChildren();paint();});
  listen('click',async event=>{
    if(event.button!==0)return;
    const a=link(event);if(!a)return;
    const row=resolve(a);
    if(!row)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(prediction?.a===a&&prediction.url!==row.url){prediction=null;notice(t('El enlace cambió. Vuelve a marcarlo.','Link changed. Select it again.'));return;}
    anchors.set(row,new WeakRef(a));anchorUrls.set(row,a.href);
    // Replace an earlier provisional selection when X finally exposes the target.
    const pending=row.short&&!row.unresolved&&rows.find(r=>r.unresolved&&r.url===row.short);
    if(pending){
      const known=rows.find(r=>same(r,row));
      const merged=known||row;
      const references=[...new Map([...pending.references,...row.references,...merged.references].map(ref=>[ref.url,ref])).values()];
      const updated={...merged,references};
      anchors.set(updated,new WeakRef(a));anchorUrls.set(updated,a.href);
      change(rows.filter(r=>!known||r!==pending).map(r=>r===merged||!known&&r===pending?updated:r));
      return;
    }
    const matches=r=>same(r,row)||(row.unresolved&&r.short===row.url);
    const exists=rows.some(matches);
    change(exists?rows.filter(r=>!matches(r)):[...rows,row]);
    if(tray.hidden)notice((exists?t('Quitado','Removed'):t('Marcado','Selected'))+' · '+new URL(row.url).hostname);
  });
  listen('keydown',e=>{
    if(!host.isConnected){dispose();return;}
    const hadTip=!tip.hidden;hideTip();
    if(hadTip&&e.key==='Escape'&&!drag&&!cancelRange&&tray.hidden&&filters.hidden&&!tabPanel&&!mini){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(e.key==='Escape'&&(drag||cancelRange)){
      e.preventDefault();e.stopImmediatePropagation();stopDrag();cancelRange?.();return;
    }
    if(busy||globalThis.__organumCaptureHost||e.target.isContentEditable||e.target.matches?.('input,textarea,select'))return;
    if(e.key==='Escape'&&!filters.hidden){e.preventDefault();e.stopImmediatePropagation();panel(false);filterBtn.focus();return;}
    if(e.key==='Escape'&&mini){
      e.preventDefault();e.stopImmediatePropagation();minimize.click();return;
    }
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(tabPanel||!tray.hidden)panel(false);else close();}
    if(e.key==='Enter'&&(shadow.activeElement===search||(!shadow.activeElement&&e.target===document.body&&tray.hidden&&filters.hidden&&!mini&&!paused&&rows.length))){
      e.preventDefault();review();
    }
  });
  listen('blur',()=>{stopDrag();cancelRange?.();hideTip();});
  listen('pagehide',()=>dispose(true));
  listen('resize',()=>{marks.replaceChildren();paint();place(edge);});
  const tip=make('div',shadow);tip.className='tip';tip.hidden=true;tip.ariaHidden='true';
  let tipTimer,warmUntil=0,tipMotion;
  function hideTip(warm=false){
    clearTimeout(tipTimer);tipMotion?.cancel();
    if(!warm)warmUntil=0;else if(!tip.hidden)warmUntil=performance.now()+300;
    tip.hidden=true;
  }
  function showTip(button,keyboard=false){
    clearTimeout(tipTimer);
    if(!button||drag||!button.offsetWidth)return;
    const reveal=()=>{
      if(!button.isConnected||!button.offsetWidth)return;
      const old=tip.hidden?null:tip.getBoundingClientRect();
      tipMotion?.cancel();tip.hidden=false;tip.textContent=button.ariaLabel;
      const r=button.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
      const side=edge==='left'||edge==='right';
      const x=side?(edge==='left'?r.right+12:r.left-w-12):r.left+(r.width-w)/2;
      const y=side?r.top+(r.height-h)/2:edge==='top'?r.bottom+12:r.top-h-12;
      const left=Math.max(6,Math.min(innerWidth-w-6,x)),top=Math.max(6,Math.min(innerHeight-h-6,y));
      tip.style.left=left+'px';tip.style.top=top+'px';
      if(old&&motion.matches&&!keyboard)tipMotion=tip.animate([{translate:(old.x-left)+'px '+(old.y-top)+'px'},{translate:'0 0'}],{duration:160,easing:'cubic-bezier(.23,1,.32,1)'});
    };
    if(keyboard||!tip.hidden||performance.now()<warmUntil)reveal();else tipTimer=setTimeout(reveal,240);
  }
  nav.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch'||e.buttons)return;
    const b=e.target.closest('button:enabled');if(b&&!b.contains(e.relatedTarget))showTip(b);
  });
  nav.addEventListener('pointerout',e=>{
    const from=e.target.closest('button');
    if(from?.contains(e.relatedTarget))return;
    if(!e.relatedTarget?.closest?.('button:enabled'))hideTip(true);
  });
  nav.addEventListener('focusin',e=>{if(e.target.matches('button:focus-visible'))showTip(e.target,true);});
  nav.addEventListener('focusout',()=>hideTip());
  listen('pointerdown',()=>hideTip());listen('scroll',()=>hideTip());listen('resize',()=>hideTip());
  const glide=make('div',nav);glide.className='glide';glide.ariaHidden='true';
  const motion=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const entrance=[];
  let hovered=null;
  function resetHover(){
    hovered=null;glide.classList.remove('moving');glide.style.opacity='0';
  }
  function finishEntrance(){for(const a of entrance.splice(0))a.cancel();}
  function syncMotion(){resetHover();finishEntrance();nav.toggleAttribute('data-fluid',motion.matches);}
  syncMotion();
  motion.addEventListener('change',syncMotion,{signal:controller.signal});
  function followTool(event){
    const target=event.target.closest('button:enabled');
    if(!motion.matches||event.pointerType==='touch'||!target||target===hovered||event.buttons)return;
    glide.classList.toggle('moving',!!hovered);
    hovered=target;
    glide.style.transform='translate3d('+target.offsetLeft+'px,'+target.offsetTop+'px,0) scale('+target.offsetWidth/40+','+target.offsetHeight/40+')';
    glide.style.opacity='1';
  }
  nav.addEventListener('pointerover',followTool);
  nav.addEventListener('pointermove',followTool);
  nav.addEventListener('focusin',e=>{if(e.target.matches('button:focus-visible'))followTool(e)});
  nav.addEventListener('focusout',e=>{if(!nav.contains(e.relatedTarget))resetHover()});
  nav.addEventListener('pointerleave',resetHover);
  shell.addEventListener('pointerdown',()=>{finishEntrance();shell.dataset.pointer='';},true);
  grip.addEventListener('pointerdown',resetHover);
  shell.addEventListener('focusin',finishEntrance);
  listen('keydown',()=>{hideTip();finishEntrance();if(!nav.matches(':focus-within'))resetHover();delete shell.dataset.pointer;});
  const sizing=new ResizeObserver(resetHover);sizing.observe(nav);
  controller.signal.addEventListener('abort',()=>{sizing.disconnect();finishEntrance();});
  document.documentElement.append(host);tray.hidden=true;render();
  if(idle&&!restored.length&&motion.matches){
    const easing='cubic-bezier(.23,1,.32,1)';
    entrance.push(nav.animate([{opacity:0,scale:'.97'},{opacity:1,scale:'1'}],{duration:150,easing}));
    for(const control of nav.querySelectorAll('button')){
      const delay=control===filterBtn?80:control===pick||control===toggle?40:control===minimize||control===minimize.nextElementSibling?120:0;
      const shift=({top:'0 -4px',bottom:'0 4px',left:'-4px 0',right:'4px 0'})[edge];
      for(const el of control.children)entrance.push(el.animate([{opacity:0,translate:shift},{opacity:1,translate:'0 0'}],{duration:150,delay,easing,fill:'backwards'}));
    }
  }
  place(edge);
  if(command==='save-current-page'||command==='select-links')globalThis.__organumDock.focus(true,command);
  else if(restored.length)panel(true);else if(!idle)notice(t('Haz clic en un enlace para marcarlo','Click a link to mark it'));
  return true;
}
