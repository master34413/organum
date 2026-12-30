import {stores as amazon} from './adapters/amazon.js';
import {stores as pinterest} from './adapters/pinterest.js';
import {protectedQuery} from './redirects.js';

export function xAvatar(src){
  try{
    const u=new URL(src);
    return u.origin==='https://pbs.twimg.com'&&!u.username&&!u.password&&u.pathname.startsWith('/profile_images/');
  }catch{return false;}
}
const domains=[
  [amazon,['media-amazon.com','ssl-images-amazon.com']],
  [pinterest,['pinimg.com']],
  [['open.spotify.com'],['i.scdn.co']],
  [['facebook.com','m.facebook.com'],['fbcdn.net']],
  [['instagram.com'],['cdninstagram.com','fbcdn.net']],
  [['tiktok.com','m.tiktok.com'],['tiktokcdn.com','tiktokcdn-us.com','muscdn.com']]
];
export function trustedArt(page,src){
  try{
    const target=new URL(page),image=new URL(src);
    if(target.protocol!=='https:'||image.protocol!=='https:'||image.username||image.password||image.port||target.port||src.length>4096)return false;
    const host=target.hostname.replace(/^www\./,'');
    if(['x.com','twitter.com','mobile.twitter.com','mobile.x.com'].includes(host))
      return /^\/[a-z0-9_]{1,15}\/?$/i.test(target.pathname)&&xAvatar(src);
    return domains.some(([hosts,cdns])=>hosts.includes(host)&&cdns.some(h=>image.hostname===h||image.hostname.endsWith('.'+h)));
  }catch{return false;}
}
export function tiktokEmbed(url){
  const u=new URL(url);
  if(!['www.tiktok.com','tiktok.com','m.tiktok.com'].includes(u.hostname)||u.port||u.protocol!=='https:'||protectedQuery(u))return;
  const path=u.pathname.match(/^\/@[\w.]+\/video\/\d+\/?$/)?.[0];
  if(path)return u.origin+'/oembed?url='+encodeURIComponent('https://www.tiktok.com'+path.replace(/\/$/,''));
}
export function blockedMetadata(url,title){
  return /(^|\.)(facebook|instagram|tiktok)\.com$/.test(new URL(url).hostname)&&
    /^(?:log ?in|sign in|inicia(?:r)? sesi[oó]n|checkpoint|security check|facebook$|instagram$|tiktok$)|(?:facebook|instagram)\s*[-·|]\s*(?:log ?in|inicia)/i.test(title?.trim()||'');
}
