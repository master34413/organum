export function classify(u,parts){
  const [first,second]=parts;
  let kind='link',key=u.href;
  if(u.searchParams.getAll('v').length>1||first==='watch'&&second)return {kind,key};
  const video=u.hostname.replace(/^www\./,'')==='youtu.be'?first:first==='watch'?u.searchParams.get('v'):['shorts','live','embed'].includes(first)?second:'';
  if(video&&/^[\w-]{11}$/.test(video)){
    kind=first==='shorts'?'short':'video';
    const params=new URLSearchParams(u.search);
    for(const param of ['v','pp','si'])params.delete(param);
    if(['shorts','embed','live'].includes(first)||u.hostname==='music.youtube.com')return {kind,key};
    key='youtube:'+video+'?'+params.toString()+u.hash;
  }else if(first==='playlist'&&u.searchParams.has('list'))kind='playlist';
  else if(first?.startsWith('@')||['channel','user','c'].includes(first))kind='channel';
  return {kind,key};
}

export function describe(a,row,info,related){
  if(!['video','short','channel'].includes(info.kind))return;
  const peers=related(a);
  const preferred=peers.filter(b=>b.matches('#video-title,[id=video-title-link]')||b.closest('h1,h2,h3,h4,[role=heading]'));
  const clean=s=>s?.replace(/\s+/g,' ').trim();
  const valid=s=>s&&!/^\d{1,3}(?::\d{2}){1,2}$/.test(s);
  const title=[...preferred,...peers].flatMap(b=>[b.title,b.innerText]).map(clean).find(valid)
    ||peers.flatMap(b=>[b.getAttribute('aria-label'),b.querySelector('img')?.alt]).map(clean).find(valid);
  row.title=(title||new URL(row.url).hostname).slice(0,180);
}
