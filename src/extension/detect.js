import {site,adapterFor} from './adapters/index.js';
import {unwrap,indirect} from './redirects.js';

export function detectLinks(selectionOnly, token, dock = false, allowArtwork = false) {
  const range = selectionOnly && getSelection()?.rangeCount ? getSelection().getRangeAt(0) : null;
  const rows = new Map();
  const selectedAnchors=new Map();
  const source=adapterFor(location.hostname);
  const social=site(location.hostname)==='x.com';
  const ignored = 'form,input,textarea,select,button,script,style,noscript,template,[hidden],[inert],[aria-hidden=true],#organum-capture-host';
  function resolve(raw) {
    if (!raw?.trim() || raw.trim().startsWith('#')) return;
    try {
      const url = new URL(raw,document.baseURI);
      if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url;
    } catch {}
  }
  function origin(el) {
    if(source?.origin)return source.origin(el,resolve);
    const page = new URL(location.href);
    page.hash = '';
    if (heading && heading.closest('article,main')===el.closest('article,main')) page.hash = heading.id;
    return {url:page.href,kind:page.hash?'section':'page'};
  }
  const capture=source?.capture?.(resolve,selectionOnly,dock);
  const post=capture?.post;
  function add(el,raw,title,light=false) {
    const observed=resolve(raw);
    if(!observed||observed.href===location.href)return;
    let url=unwrap(observed);
    const ref=origin(el);
    const details=capture?.inspect(el,url,ref,title);
    if(details){url=unwrap(details.url);title=details.title;}
    if(url.href===location.href)return;
    const external=site(url.hostname)!==site(location.hostname);
    const targets=globalThis.__organumTargets;
    const key=targets?.classify(url.href).key||url.href;
    const row = rows.get(key) || {url:url.href,title:title?.trim().slice(0,180)||url.hostname,
      external,recommended:false,references:[]};
    if(indirect(url))row.unresolved=true;
    else if(url.href!==observed.href)row.short=observed.href;
    row.recommended ||= !el.closest('nav,header,footer,aside,[role=navigation]') &&
      (external || (!source?.origin && !!el.closest('main,article')));
    if(capture&&!capture.mark(row,details))return;
    if (ref && ref.url!==row.url && !row.references.some(r=>r.url===ref.url)) row.references.push(ref);
    if(targets&&el.matches('a[href]')&&(!rows.has(key)||!social)){
      const previous=rows.has(key)?{...row}:null;
      const original=row.title;
      if(allowArtwork&&selectionOnly&&!dock&&selectedAnchors.size<24&&!selectedAnchors.has(key))selectedAnchors.set(key,el);
      targets.describe(el,row,light);
      if(previous){
        for(const field of ['title','description','author','kind']){
          const rank=field+'Score';
          if(previous[field]&&(previous[rank]||0)>=(row[rank]||0)){
            row[field]=previous[field];
            row[rank]=previous[rank];
          }
        }
      }
      capture?.label(row,original,details.short);
    }
    rows.set(key,row);
  }
  let heading;
  if(dock){
    globalThis.__organumPick=(el,light=false)=>{
      rows.clear();
      add(el,el.getAttribute('href'),el.innerText || el.getAttribute('aria-label') || el.querySelector('img')?.alt,light);
      return rows.values().next().value;
    };
    return true;
  }
  const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
    acceptNode(node) {
      if (node.nodeType===1) {
        if(range&&!range.intersectsNode(node))return NodeFilter.FILTER_REJECT;
        if (node.matches(ignored) || node.isContentEditable) return NodeFilter.FILTER_REJECT;
        const style = getComputedStyle(node);
        if (style.display==='none' || style.visibility!=='visible' || style.opacity==='0' || style.contentVisibility==='hidden')
          return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  if (!selectionOnly || (range && !range.collapsed)) {
    for (let node; (node=walker.nextNode());) {
      if (node.nodeType===1 && node.matches('h1,h2,h3,h4,h5,h6')) heading=node.id?node:null;
      if (range && !range.intersectsNode(node)) continue;
      capture?.visit(node);
      if (node.nodeType===1) {
        if (node.matches('a[href]') && node.getClientRects().length) {
          const label = selectionOnly ? '' : node.innerText.trim();
          const title = !node.closest('[rel=author],[data-testid=User-Name],.author') &&
            /^[\p{L}\p{N}][\p{L}\p{N} .+&_-]{0,63}$/u.test(label) && label.split(/\s+/).length<=6 ? label : '';
          add(node,node.getAttribute('href'),title);
        }
      } else if (!node.parentElement.closest('a[href]')) {
        const value=node.data.slice(range?.startContainer===node?range.startOffset:0,range?.endContainer===node?range.endOffset:undefined);
        for (const [raw] of value.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
          if(social&&/(?:…|\.{3})$/.test(raw))continue;
          let url=raw.replace(/[.,;:!?\]}]+$/g,'');
          while (url.endsWith(')') && url.split(')').length>url.split('(').length) url=url.slice(0,-1);
          add(node.parentElement,url);
        }
      }
    }
  }
  globalThis.__organumReview = {token,href:location.href};
  const result=[...rows.values()];
  if(post)result.sort((a,b)=>(a.order??Infinity)-(b.order??Infinity));
  const data={domain:location.hostname,post:!!post&&!selectionOnly,rows:result};
  if(selectedAnchors.size){
    data.covers=globalThis.__organumTargets.captureArt(result,row=>selectedAnchors.get(row.key));
    if(result.length===1)data.artwork=data.covers[0]?.data;
  }
  return data;
}

export function sameDocument(token) {
  const review=globalThis.__organumReview;
  return review?.token===token && review.href===location.href;
}
