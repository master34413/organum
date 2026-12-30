import {comparisonUrl,protectedQuery,indirect,unwrap} from '../redirects.js';
import * as youtube from './youtube.js';
import * as instagram from './instagram.js';
import * as github from './github.js';
import * as x from './x.js';
import * as tiktok from './tiktok.js';
import * as facebook from './facebook.js';
import * as amazon from './amazon.js';
import * as pinterest from './pinterest.js';
import * as reddit from './reddit.js';

const adapters=new Map([
  ['tiktok.com',tiktok],['facebook.com',facebook],
  ...amazon.stores.map(h=>[h,amazon]),
  ...pinterest.stores.map(h=>[h,pinterest]),
  ['youtube.com',youtube],['instagram.com',instagram],['github.com',github],
  ['x.com',x],['reddit.com',reddit]
]);
export const adapterFor=hostname=>adapters.get(site(hostname));
const host=h=>h.toLowerCase().replace(/^www\./,'');
export function site(h){
  h=host(h);
  if(h==='m.facebook.com')return 'facebook.com';
  if(h==='m.tiktok.com')return 'tiktok.com';
  if(['youtu.be','m.youtube.com','music.youtube.com'].includes(h))return 'youtube.com';
  if(['twitter.com','mobile.twitter.com','mobile.x.com'].includes(h))return 'x.com';
  if(['old.reddit.com','new.reddit.com'].includes(h))return 'reddit.com';
  return h;
}
export function fitArtwork(kind,url){
  if(kind==='product'||kind==='link'&&url?.startsWith('https://open.spotify.com/'))return true;
  if(!['post','video','reel'].includes(kind))return false;
  try{
    const adapter=adapterFor(new URL(url).hostname);
    return adapter===pinterest||adapter===tiktok||adapter===facebook;
  }catch{return false;}
}
export function classify(address){
  const u=comparisonUrl(unwrap(new URL(address))), h=site(u.hostname), parts=u.pathname.split('/').filter(Boolean);
  const [first,second]=parts;
  let kind='link',key=u.href;
  if(u.port||u.username||u.password||u.protocol!=='https:')return {kind,key,site:h};
  const adapter=adapters.get(h);
  if(h==='open.spotify.com'){
    const path=u.pathname.replace(/^\/intl-[a-z-]+\//,'/');
    if(/^\/(track|album|artist|playlist|episode|show)\/[a-zA-Z0-9]{22}\/?$/.test(path)&&!protectedQuery(u)){
      u.pathname=path.replace(/\/$/,'');
      u.searchParams.delete('si');
      return {kind:'link',key:u.href,site:h};
    }
  }
  if(indirect(u))return {kind:'unknown',key,site:h};
  if(adapter){
    const info=adapter.classify(u,parts);
    return {...info,key:protectedQuery(u)?key:info.key,site:h};
  }
  else if(['product','products','item','dp'].includes(first)&&second)kind='product';
  else if(/\.(pdf|docx?|xlsx?|pptx?|epub)$/i.test(u.pathname))kind='document';
  else if(/\.(mp4|webm|mov)$/i.test(u.pathname))kind='video';
  return {kind,key,site:h};
}
