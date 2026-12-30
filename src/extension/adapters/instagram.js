export function classify(u,parts){
  const [first,second,third]=parts;
  let kind='link',key=u.href;
  const media=['p','reel','reels','tv'];
  const slug=media.includes(first)?first:media.includes(second)?second:'';
  if(slug&&(slug===first?second:third))kind=slug.startsWith('reel')?'reel':'post';
  else if(first&&!second&&/^[a-z0-9_.]{1,30}$/i.test(first)&&!['accounts','explore','direct','stories','reels','reel','p','tv','about','developer','legal','privacy','web'].includes(first))kind='profile';
  if(kind!=='link'){
    const params=new URLSearchParams(u.search);
    params.delete('igsh');params.delete('igshid');
    key='instagram:'+u.pathname.replace(/\/$/,'')+'?'+params+u.hash;
  }
  return {kind,key};
}

export function describe(a,row,info){
  const parts=new URL(row.url).pathname.split('/').filter(Boolean);
  if(info.kind==='profile')row.title='@'+parts[0];
  else if(['reel','post'].includes(info.kind)){
    const img=a.querySelector('img');
    row.title=(a.title||img?.alt||a.getAttribute('aria-label')||a.innerText||'Instagram · '+parts.at(-1)).trim().slice(0,180);
  }
}

export function group(a,card,lookup){
  const info=lookup(a.href);
  if(info.kind!=='profile')return card;
  let parent=a.parentElement;
  for(let i=0;parent&&i<5;i++,parent=parent.parentElement){
    if(parent.matches('body,main,section,nav,[role=list]'))break;
    const links=parent.querySelectorAll('a[href]');
    if(links.length>5)break;
    if(links.length>1&&Array.from(links).every(el=>lookup(el.href).key===info.key)){card=parent;break;}
    if(parent===card)break;
  }
  return card;
}
