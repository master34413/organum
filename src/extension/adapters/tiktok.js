export const boundary='[data-e2e="user-post-item"],[data-e2e="recommend-list-item-container"]';

export function classify(u){
  const match=u.pathname.match(/^\/@([\w.]+)(?:\/(video|photo)\/(\d+))?\/?$/);
  if(!match)return {kind:'link',key:u.href};
  const kind=!match[2]?'profile':match[2]==='video'?'video':'post';
  return {kind,key:'tiktok:'+u.pathname.replace(/\/$/,'')+u.search+u.hash};
}

export function describe(a,row,info){
  if(info.kind==='profile')row.title=new URL(row.url).pathname.split('/')[1];
}
