export const boundary='[role="article"]';

export function classify(u){
  const path=u.pathname.replace(/\/$/,'');
  const id=k=>u.searchParams.getAll(k).length===1&&/^\d+$/.test(u.searchParams.get(k));
  let kind='link';
  if(/^\/reel\/\d+$/.test(path))kind='reel';
  else if(path==='/watch'&&id('v')||/^\/[^/]+\/videos\/\d+$/.test(path))kind='video';
  else if(/^\/(?:groups\/[^/]+|[^/]+)\/posts\/[\w-]+$/.test(path)||path==='/story.php'&&id('story_fbid'))kind='post';
  else if(/^\/groups\/[^/]+$/.test(path))kind='community';
  else if(path==='/profile.php'&&id('id')||/^\/people\/[^/]+\/\d+$/.test(path))kind='profile';
  return {kind,key:kind==='link'?u.href:'facebook:'+path+u.search+u.hash};
}
