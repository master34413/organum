export function classify(u,parts){
  const [first,second,third]=parts;
  let kind='link',key=u.href;
  const index=parts.indexOf('comments');
  if(index>=0&&parts[index+1])kind=parts[index+3]?'comment':'post';
  else if(first==='r'&&second&&!third)kind='community';
  else if(['user','u'].includes(first)&&second)kind='profile';
  return {kind,key};
}

export function describe(a,row,info,related){
  const text=related(a).map(el=>el.innerText?.trim()||el.title||el.querySelector('img')?.alt).find(Boolean);
  const post=a.closest('shreddit-post');
  row.title=((info.kind==='post'&&post?.getAttribute('post-title'))||text||row.title).slice(0,180);
}

export function origin(el,resolve){
  const block = el.closest('shreddit-comment,shreddit-post,[data-testid=comment],.thing,article');
  const anchor = block && [...block.querySelectorAll('a[data-click-id=timestamp],a.bylink,a[rel=bookmark],a:has(time)')]
    .find(a=>a.closest('shreddit-comment,shreddit-post,[data-testid=comment],.thing,article')===block);
  const u = resolve(block?.getAttribute('permalink') || anchor?.href);
  if (u && /(^|\.)reddit\.com$/.test(u.hostname) && u.pathname.includes('/comments/')) {
    return {url:u.href,kind:/\/comments\/[^/]+\/[^/]+\/[^/]+/.test(u.pathname)?'comment':'post'};
  }
  if (!location.pathname.includes('/comments/') || /\/comments\/[^/]+\/[^/]+\/[^/]+/.test(location.pathname)) return;
  return {url:location.href,kind:'post'};
}
