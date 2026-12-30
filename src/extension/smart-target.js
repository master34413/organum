import {xCard} from './adapters/x.js';
import {xAvatar} from './artwork.js';
import {usableArtwork,usefulSize} from '../image-quality.js';
import {site,classify,adapterFor,fitArtwork} from './adapters/index.js';

export function installTargets(mode){
  function field(value,score=60){
    const clean=typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,1000):'';
    if(!clean||/^(?:log in|sign in|iniciar sesión|more|read more|ver más|seguir|follow)$/i.test(clean))return;
    return {value:clean,score:/(?:…|\.{3})$/.test(clean)?30:score};
  }
  function better(current,incoming){
    return incoming&&(!current||incoming.score>current.score)?incoming:current;
  }
  function titleField(url,title,score=60){
    const value=field(title,score);
    if(!value||value.value===url||value.value===new URL(url).hostname||
      (/^\d{1,3}(?::\d{2}){1,2}$/.test(value.value)&&['video','short','reel'].includes(classify(url).kind)))
      return {value:new URL(url).hostname,score:10};
    return value;
  }
  if(mode==='core')return {classify,titleField,better};
  const extra=adapterFor(globalThis.location?.hostname||'')?.boundary;
  const boundary=(extra?extra+',':'')+'article,li,shreddit-post,shreddit-comment,[role=row],[data-product-id],[itemtype$="/Product"],[role=listitem],ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model,ytd-playlist-video-renderer';
  // Explicit targets win. Infer a sibling only within a bounded card, never from blank space.
  function hit(path,x,y){
    if(path.some(el=>el.isContentEditable||el.matches?.('input,textarea,select,button,summary,[role=button],[role=menuitem],[role=slider],video[controls],audio[controls],[inert],a[download]')))return;
    const direct=path.find(el=>el.matches?.('a[href]'));
    if(direct)return direct;
    if(site(location.hostname)==='x.com'&&path[0]?.closest?.('[data-testid="card.wrapper"]')){
      const match=xCard(path[0]);
      if(match&&!match.anchor.matches('[download]'))return match.anchor;
    }
    const media=path.find(el=>el.matches?.('picture,img,video,#hover-overlays,ytd-video-preview,[itemprop=image],h1,h2,h3,h4,[role=heading]'));
    const duration=path[0]?.childElementCount===0&&/^\d{1,3}(?::\d{2}){1,2}$/.test(path[0]?.textContent?.trim());
    if(!media&&!duration)return;
    const avatar=media?.matches('img')&&/avatar|profile|perfil/i.test([media.alt,media.currentSrc,media.getAttribute('aria-label')].join(' '));
    const video=duration||media?.matches('video,#hover-overlays,ytd-video-preview');
    for(const el of path.slice(0,8)){
      if(!el.matches)continue;
      if(el.matches('body,main,nav,form,aside,section,[role=list]'))break;
      const bounded=el.matches(boundary);
      if(!bounded&&el.childElementCount>12)break;
      // A plain product tile must have a local image and heading, never infer across a grid.
      const tile=!bounded&&!el.closest(boundary);
      if(tile&&(!el.matches('div,figure')||!el.querySelector('img,picture')||!el.querySelector('h1,h2,h3,h4,[role=heading]')))continue;
      const links=el.querySelectorAll('a[href]');
      if(links.length>32||tile&&links.length>1)break;
      const candidates=new Map(),overlap=new Map();
      for(const a of links){
        if(a.closest(boundary)!==el.closest(boundary)||a.closest('button,[role=button],[hidden],[inert],[aria-hidden=true],nav,form')||a.hasAttribute('download')||!/^https?:$/i.test(a.protocol))continue;
        const {kind,key}=classify(a.href);
        if(avatar&&!['channel','profile'].includes(kind))continue;
        if(!avatar&&!video&&['profile','channel','community'].includes(kind))continue;
        if(video&&!['video','short','reel'].includes(kind))continue;
        const r=a.getBoundingClientRect();
        if(!r.width||!r.height||getComputedStyle(a).visibility!=='visible')continue;
        if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)overlap.set(key,a);
        if(avatar||video||a.matches('[itemprop=url],[rel=bookmark]')||a.closest('h1,h2,h3,h4,[role=heading]')||a.querySelector('h1,h2,h3,h4,[role=heading]')||media?.matches('h1,h2,h3,h4,[role=heading]')&&a.querySelector('img'))candidates.set(key,a);
      }
      if(tile&&!candidates.size)break;
      if(overlap.size)return overlap.size===1?overlap.values().next().value:undefined;
      if(candidates.size)return candidates.size===1&&(bounded||links.length===1)?candidates.values().next().value:undefined;
      if(bounded)break;
    }
  }
  function related(a){
    let card=a.closest(boundary);
    card=adapterFor(location.hostname)?.group?.(a,card,classify)??card;
    if(!card){
      for(let el=a.parentElement,i=0;el&&i<4;el=el.parentElement,i++){
        if(el.matches('body,main,nav,section,form,header,footer,[role=list]')||el.childElementCount>12)break;
        const anchors=el.querySelectorAll('a[href]');
        if(anchors.length>8)break;
        if(anchors.length>1&&el.querySelector('img,picture')&&el.querySelector('h1,h2,h3,h4,[role=heading]')){card=el;break;}
      }
    }
    if(!card)return [a];
    const {key}=classify(a.href);
    const links=card.querySelectorAll('a[href]:not([download])');
    if(links.length>64)return [a];
    const peers=[...links].filter(b=>{
      try{return (!card.matches(boundary)||b.closest(boundary)===card)&&classify(b.href).key===key;}catch{return false;}
    });
    return peers.includes(a)?peers:[a];
  }
  // One bounded index per document. Never dereference schema contexts or request images.
  let index,documentUrl,watch;
  function structured(key){
    if(index&&documentUrl===location.href)return index.get(key);
    documentUrl=location.href;index=new Map();
    if(!watch){
      watch=new MutationObserver(changes=>{
        for(const c of changes){
          if(c.target.parentElement?.matches('script[type="application/ld+json"]')||
             c.target.matches?.('script[type="application/ld+json"]')||
             [...c.addedNodes,...c.removedNodes].some(n=>n.matches?.('script[type="application/ld+json"]'))){index=null;break;}
        }
      });
      watch.observe(document.documentElement,{subtree:true,childList:true,characterData:true});

    }
    let budget=262144,left=200;
    function visit(obj,depth){
      if(!obj||typeof obj!=='object'||depth>8||left--<=0)return;
      if(Array.isArray(obj)){for(const item of obj){if(left<=0)break;visit(item,depth+1);}return;}
      const types=[obj['@type']].flat();
      const kind=['VideoObject','Product','Article','NewsArticle','Person'].find(t=>types.includes(t));
      if(kind){
        const raw=obj.url||obj.mainEntityOfPage?.['@id']||obj.mainEntityOfPage||obj['@id'];
        if(typeof raw==='string'&&raw.trim()&&!raw.startsWith('#')){
          try{
            const url=new URL(raw,document.baseURI);
            if(/^https?:$/.test(url.protocol)&&!url.username&&!url.password){
              const id=classify(url.href).key;
              const rawImage=[obj.thumbnailUrl||obj.image].flat()[0];
              let image;
              try{
                const path=rawImage?.url||rawImage;
                if(typeof path==='string'){
                  const src=new URL(path,document.baseURI);
                  if(/^https?:$/.test(src.protocol)&&!src.username&&!src.password)image=src.href;
                }
              }catch{}
              const author=[obj.author].flat()[0];
              const value={kind,author:field(typeof author==='string'?author:author?.name,90),title:field(obj.headline||obj.name,90),description:field(obj.description,90),image};
              if(!index.has(id))index.set(id,value);
              else index.set(id,null); // ambiguous entities
            }
          }catch{}
        }
      }
      for(const prop of ['@graph','mainEntity','itemListElement','item'])visit(obj[prop],depth+1);
    }
    for(const script of document.querySelectorAll('script[type="application/ld+json"]')){
      const text=script.textContent;
      if(text.length>budget||left<=0)break;
      budget-=new TextEncoder().encode(text).length;
      if(budget<0)break;
      try{visit(JSON.parse(text),0);}catch{}
    }
    return index.get(key);
  }
  function thumbnail(a,row){
    if(!a?.isConnected)return;
    if(site(location.hostname)==='x.com'&&(a.href===row.short||a.href===row.url)){
      const match=xCard(a);
      if(match?.anchor===a){
        const image=[...match.card.querySelectorAll('img')].find(img=>
          /^https:\/\/pbs\.twimg\.com\/(card_img|media|amplify_video_thumb)\//.test(img.currentSrc||img.src)&&
          img.complete&&usefulSize(img.naturalWidth,img.naturalHeight,48)&&img.getClientRects().length);
        if(image){row.imageScore=80;return image;}
      }
    }
    if(row.unresolved||classify(a.href).key!==row.key)return;
    const meta=structured(row.key);
    const avatar=['profile','channel','community'].includes(row.kind);
    const images=new Set();
    const xProfile=avatar&&site(new URL(row.url).hostname)==='x.com';
    const contain=fitArtwork(row.kind,row.url);
    for(const peer of related(a)){
      for(const img of peer.querySelectorAll('img')){
        if(images.size>=32)break;
        images.add(img);
      }
    }
    // An unlinked image is usable only if it belongs to this specific destination.
    const card=a.closest(boundary)||a.closest('figure')||a.closest('h1,h2,h3,h4,[role=heading]')?.parentElement;
    if(card&&!card.matches('main,body,section,nav')&&card.childElementCount<=24){
      const candidates=card.querySelectorAll('img');
      if(candidates.length<=16)for(const img of candidates){
        if(images.has(img)||img.closest('a,button,[role=button]')||img.closest(boundary)!==a.closest(boundary))continue;
        const match=hit([img,card],-1,-1);
        if((img.currentSrc||img.src)===meta?.image||match&&classify(match.href).key===row.key)images.add(img);
      }
    }
    let best;
    for(const image of images){
      const src=image.currentSrc||image.src,w=image.naturalWidth,h=image.naturalHeight;
      if(xProfile&&!xAvatar(src))continue;
      if(!image.complete||!usefulSize(w,h,avatar?24:48)||!usableArtwork(src,avatar))continue;
      if(image.closest('[hidden],[inert]')||!image.getClientRects().length||getComputedStyle(image).visibility!=='visible')continue;
      if(!avatar&&/\b(avatar|profile picture|foto de perfil|logo)\b/i.test(image.alt))continue;
      const score=src===meta?.image?90:80;
      const fit=Math.min(1,w*h/160000)/(contain?1:1+Math.abs(Math.log(w/h/(avatar?1:1.6))));
      if(!best||score>best.score||score===best.score&&fit>best.fit)best={image,score,fit};
    }
    if(best)row.imageScore=best.score;
    return best?.image;
  }
  // A blocked canvas can still supply an exact, temporary CDN hint.
  function captureArt(rows,anchorFor){
    const covers=[];
    let bytes=0;
    for(const row of rows.slice(0,24)){
      const anchor=anchorFor(row);
      if(!anchor)continue;
      const hint={url:row.url};
      const data=localCover(anchor,row,hint);
      if(data){hint.data=data;delete hint.src;}
      if(!data&&(!hint.src||hint.src.length>4096||!hint.src.startsWith('https://')))continue;
      bytes+=(data||hint.src).length;
      if(bytes>1200000)break;
      covers.push(hint);
    }
    return covers;
  }
  function localCover(a,row,hint){
    try{
      const image=thumbnail(a,row);
      if(!image){
        if(hint&&a?.isConnected&&!row.unresolved&&classify(a.href).key===row.key){
          const poster=a.querySelector('video[poster]')?.poster;
          if(poster)hint.src=poster;
        }
        return;
      }
      if(hint)hint.src=image.currentSrc||image.src;
      const scale=Math.min(1,480/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.round(image.naturalWidth*scale);
      canvas.height=Math.round(image.naturalHeight*scale);
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/webp',0.8);
      if(data.length<=160000&&data.startsWith('data:image/webp;base64,'))return data;
    }catch{return;}
  }
  function describe(a,row,light=false){
    const info=classify(row.url);
    row.key=info.key;
    row.kind=info.kind;
    row.external=info.site!==site(location.hostname);
    const adapter=adapterFor(info.site);
    if(adapter?.describe)adapter.describe(a,row,info,related);
    else if(info.kind==='product'||a.closest('shreddit-post')){
      const label=related(a).map(el=>el.innerText?.trim()||el.title||el.querySelector('img')?.alt).find(Boolean);
      if(label)row.title=label.slice(0,180);
    }
    else if(info.kind==='link'&&a.closest('h1,h2,h3,h4')&&a.closest('article'))row.kind='article';
    let title=titleField(row.url,row.title,['repo','file','issue','branch','pull','release','profile'].includes(info.kind)?80:60);
    if(!row.unresolved&&info.kind!=='profile'&&classify(a.href).key===info.key){
      for(const peer of related(a)){
        const heading=peer.closest('h1,h2,h3,h4,[role=heading]')||peer.querySelector('h1,h2,h3,h4,[role=heading]');
        for(const value of [peer.title,heading?.innerText,peer.innerText,peer.getAttribute('aria-label'),peer.querySelector('img')?.alt]){
          if(!value||/^https?:\/\//i.test(value))continue;
          title=better(title,titleField(row.url,value,heading?80:60));
        }
      }
    }
    const meta=!light&&!row.unresolved&&structured(info.key);
    if(meta){
      if(meta.title)title=better(title,titleField(row.url,meta.title.value,meta.title.score));
      if(meta.description){row.description=meta.description.value.slice(0,360);row.descriptionScore=meta.description.score;}
      if(meta.author){row.author=meta.author.value.slice(0,120);row.authorScore=meta.author.score;}
      if(info.kind==='link')row.kindScore=90;
      if(info.kind==='link')row.kind=({Product:'product',Article:'article',NewsArticle:'article',Person:'profile',VideoObject:'video'})[meta.kind];
    }
    if(!light&&!row.unresolved&&!row.author){
      const card=a.closest(boundary);
      const authors=card?.querySelectorAll('[rel=author],[itemprop=author]');
      if(authors?.length===1&&authors[0].closest(boundary)===card&&['post','article','video','short','reel'].includes(row.kind)&&info.site===site(location.hostname)&&classify(a.href).key===info.key){
        const author=field(authors[0].innerText,80);
        if(author){row.author=author.value.slice(0,120);row.authorScore=80;}
      }
    }
    row.title=title.value.slice(0,180);row.titleScore=title.score;
    return row;
  }
  globalThis.__organumTargets?.dispose?.();
  globalThis.__organumTargets={classify,fitArtwork,describe,hit,related,site,thumbnail,localCover,captureArt,dispose(){watch?.disconnect();watch=null;index=null;}};
  return true;
}

// Same classifier in the extension and the bundled isolated world.
export const detectionCore=installTargets('core');
export const identity=url=>detectionCore.classify(url).key;
