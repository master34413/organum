import {absoluteDestination,indirect,unwrap} from '../redirects.js';

export function classify(u,parts){
  const [first,second,third]=parts;
  let kind='link',key=u.href;
  if(first==='i'&&second==='web'&&third==='status'&&/^\d+$/.test(parts[3]))kind='post';
  else if(second==='status'&&/^\d+$/.test(third))kind='post';
  else if(first&&!second&&/^[a-z0-9_]{1,15}$/i.test(first)&&!['i','home','explore','messages','search','settings','notifications','compose'].includes(first))kind='profile';
  if(kind==='profile'&&!u.search&&!u.hash)key='x:profile:'+first.toLowerCase();
  return {kind,key};
}

// X often places the photo and the handle in separate links inside a user cell.
export function group(a,card,lookup){
  const info=lookup(a.href);
  if(info.kind!=='profile')return card;
  for(let el=a.parentElement,i=0;el&&i<10;el=el.parentElement,i++){
    if(el.matches('body,main,section,nav,[role=list],[role=feed]'))break;
    const links=el.querySelectorAll('a[href]');
    if(links.length>48)break;
    if([...links].some(peer=>peer.querySelector('img')&&lookup(peer.href).key===info.key))return el;
    if(el.matches('article,[data-testid=UserCell],[data-testid=quoteTweet],[role=listitem]'))break;
  }
  return card;
}

export function origin(el,resolve){
  const article=el.closest('article');
  if(!article || el.closest('[data-testid=quoteTweet]') || (el.closest('div[role=link]')&&!xCard(el)))return;
  const timestamp=Array.from(article.querySelectorAll('a[href*="/status/"] time'))
    .find(time=>time.closest('article')===article&&!time.closest('[data-testid=quoteTweet],div[role=link]'));
  const u=resolve(timestamp?.closest('a')?.href);
  const id = u && /(^|\.)(twitter|x)\.com$/.test(u.hostname) && u.pathname.match(/\/status\/(\d+)/)?.[1];
  if (id) return {url:'https://x.com/i/status/'+id,kind:'post'};
  return;
}

export function describe(a,row,info){
  if(info.kind==='profile')row.title='@'+new URL(row.url).pathname.split('/')[1];
}

function cleanLabel(value) {
  return (value||'').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,'').trim();
}
function itemName(el,lines) {
  const text=el.closest('[data-testid=tweetText]');
  if(!text)return '';
  const block=cleanLabel(lines.get(text));
  lines.delete(text);
  // A translated item can span lines, mentions, nested spans and BRs.
  const numbered=[...block.matchAll(/(?:^|\s)(?:[•🔹]\s*)?(\d{1,3})(?:[.、)）:：．]|️⃣)\s*/gu)].at(-1);
  if(!numbered)return '';
  const name=block.slice(numbered.index+numbered[0].length)
    .split(/[(（\n]|\s+by\s+@|\s+@|\s+[–—-]\s+|[:：]\s*|\s+https?:\/\//iu)[0].trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} .+&_/'’-]{0,69}$/u.test(name)?name:'';
}
function displayHint(el){
  for(const label of [el.textContent,el.innerText,el.getAttribute('aria-label'),el.title]){
    const match=cleanLabel(label).match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,63}(?:\/[^\s?#]*)?)$/i);
    if(match&&!/^t\.co(?:\/|$)/i.test(match[1]))return match[1].slice(0,120);
  }
  return '';
}

export function xCard(el){
  const card=el.closest('[data-testid="card.wrapper"]')||el.querySelector('[data-testid="card.wrapper"]');
  if(!card)return;
  const links=new Set([card.closest('a[href]'),...card.querySelectorAll('a[href]')].filter(Boolean));
  if(links.size===1)return {card,anchor:[...links][0]};
}
function cardData(el){
  const match=xCard(el);
  if(match?.anchor!==el)return {};
  const card=match.card;
  const domain=cleanLabel(card.querySelector('[data-testid="card.domain"]')?.textContent||card.innerText)
    .match(/(?:^|\n)(?:(?:From|De)\s+)?((?:[\w-]+\.)+[a-z]{2,63})$/im)?.[1];
  const title=cleanLabel(card.querySelector('[data-testid="card.title"],[role=heading]')?.textContent||
    card.innerText?.split('\n').find(s=>s.trim()&&!s.includes(domain||'://'))||card.querySelector('img')?.alt);
  return {card,domain,title};
}
// Only explicit metadata bound to this link can establish a mapping.
// A shortened label or a convincing-looking URL in the text is just a hint.
const confirmed=new Map();
let documentUrl;
function expanded(el,short,card){
  if(!/^https:\/\/t\.co\/[A-Za-z0-9_-]+$/.test(short)||el.href!==short)return;
  if(location.href!==documentUrl){confirmed.clear();documentUrl=location.href;}
  const candidates=new Set();
  let invalid=false;
  const nodes=[el,...Array.from(el.querySelectorAll('[data-expanded-url],[data-expanded-url-https],[data-full-url],[title]')).slice(0,8)];
  if(card&&card!==el)nodes.push(card);
  for(const node of nodes){
    if(node!==card&&node.closest('a[href]')!==el)continue;
    for(const key of ['data-expanded-url','data-expanded-url-https','data-full-url','title','aria-label']){
      const text=node.getAttribute(key)?.trim();
      if(!text||!key.startsWith('data-')&&!/^https?:\/\//i.test(text))continue;
      if(text===short)continue;
      const url=absoluteDestination(text);
      const dest=url&&unwrap(url);
      if(!dest||indirect(dest)){invalid=true;continue;}
      candidates.add(dest.href);
    }
  }
  // A truncated title may be replaced by the site after hover. Only cache a real
  // conflict, never a missing or temporarily incomplete value.
  if(invalid){if(confirmed.get(short))confirmed.delete(short);return;}
  const previous=confirmed.get(short);
  if(previous===null)return;
  if(previous)candidates.add(previous);
  if(!candidates.size)return;
  if(!confirmed.has(short)&&confirmed.size>=256)confirmed.delete(confirmed.keys().next().value);
  const winner=candidates.size===1?[...candidates][0]:null;
  confirmed.set(short,winner);
  return winner?new URL(winner):undefined;
}

// Read only nearby text in this post. Range.toString() loses BR separators.
function precedingText(el,root){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
  walker.currentNode=el;
  let result='';
  for(let i=0;i<100&&result.length<1200;i++){
    const n=walker.previousNode();
    if(!n||n===root)break;
    if(n.nodeName==='BR'){result='\n'+result;continue;}
    if(n.nodeType!==3)continue;
    if(n.parentElement.closest('a[href^="https://t.co/"]'))break;
    if(!n.parentElement.closest('[hidden],[aria-hidden=true],script,style'))result=n.data.slice(-1200)+result;
  }
  return result.slice(-1200);
}

export function capture(resolve,selectionOnly,dock){
  const statusId=location.pathname.match(/\/status\/(\d+)(?:\/|$)/)?.[1];
  const post=statusId ? 'https://x.com/i/status/'+statusId : '';
  const lines=new WeakMap();
  let order=0;
  function inspect(el,url,ref,title){
    let hint='',short='';
    const preview=cardData(el);
    if(url?.hostname==='t.co' && el.matches('a[href]')){
      short=url.href;
      url=expanded(el,short,preview.card)||url;
      hint=preview.domain||displayHint(el);
      title=preview.title||title;
    }
    const external=!/(^|\.)(twitter|x)\.com$/.test(url.hostname);
    const content=external && !!el.closest('article') &&
      !el.closest('nav,header,footer,aside,[role=navigation],[data-testid=User-Name],[data-testid=UserAvatar-Container]') &&
      (!!preview.card || !el.closest('article').querySelector('[data-testid=tweetText]') || !!el.closest('[data-testid=tweetText]'));
    const current=!!post && content && ref?.url===post;
    if(content){
      const text=el.closest('[data-testid=tweetText]');
      if(text&&(dock||selectionOnly)){
        lines.set(text,precedingText(el,text));
      }
      const name=(short||url.hostname==='github.com')?itemName(el,lines):'';
      const repo=url.hostname==='github.com' && url.pathname.match(/^\/[\w.-]+\/([\w.-]+)/)?.[1];
      title=name||preview.title||repo||hint||title||undefined;
      if(name)title=name.slice(0,70);
    }
    return {url,short,hint,current,content,title};
  }
  function mark(row,{url,short,hint,current,content,title}){
      if(post)row.recommended=!!row.current||current||!!(selectionOnly&&content);
      if(current && !row.current){
        row.current=true;row.order=order++;
        row.title=title||url.hostname;
        row.references=[];
      }
      if(row.current&&!current)return false;
      if(url.hostname==='t.co'){row.unresolved=true;if(hint)row.hint=hint;}
      else if(short)row.short=short;
    return true;
  }
  function label(row,original,short){
      if(short&&original&&!/^(?:https?:\/\/)?(?:github\.com|t\.co)\//i.test(original)&&original!==new URL(row.url).hostname&&row.titleScore<90){
        row.title=original;
        row.titleScore=/(?:…|\.{3})$/.test(original)?30:60;
      }
  }
  function visit(node){
      if(post && !selectionOnly){
        const block=(node.parentElement)?.closest('[data-testid=tweetText]');
        if(block){
          if(node.nodeName==='BR')lines.set(block,((lines.get(block)||'')+'\n').slice(-1200));
          if(node.nodeType===3&&!node.parentElement.closest('a[href^="https://t.co/"]'))lines.set(block,((lines.get(block)||'')+node.data).slice(-1200));
        }
      }
  }
  return {post,inspect,mark,label,visit};
}
