// No requests or navigation. Only decode allowlisted fields on exact hosts and routes.
const routes=new Map([
  ['l.instagram.com/', ['u']],
  ['l.facebook.com/l.php',['u']],['lm.facebook.com/l.php',['u']],
  ['www.facebook.com/l.php',['u']],
  ['youtube.com/redirect',['q']],['www.youtube.com/redirect',['q']],['m.youtube.com/redirect',['q']],
  ['google.com/url',['url','q']],['www.google.com/url',['url','q']],
  ['www.google.com.mx/url',['url','q']],['www.google.es/url',['url','q']],
  ['www.reddit.com/out',['url']],['out.reddit.com/',['url']]
]);
const shorteners=new Set(['spotify.link','spoti.fi','spotify.app.link','fb.watch','amzn.to','pin.it','vm.tiktok.com','vt.tiktok.com','t.co','bit.ly','tinyurl.com','ow.ly','buff.ly','is.gd','lnkd.in','goo.gl','trib.al','rb.gy','shorturl.at','rebrand.ly']);
const protectedParams=/^(?:sig|signature|token|access_token|auth|authorization|password|session|secret|code|key|api_key|expires|policy|jwt|hmac|hash|sso|state|x-amz-.+|x-goog-.+)$/i;
export const protectedQuery=url=>[...url.searchParams.keys()].some(key=>protectedParams.test(key));
export const isShort=url=>shorteners.has(url.hostname)&&url.pathname!=='/';
const route=url=>routes.get(url.hostname+url.pathname);
export const indirect=url=>isShort(url)||!!route(url);

export function absoluteDestination(value){
  if(typeof value!=='string'||value.length>4096||!/^https?:\/\/[^/\\]/i.test(value)||
    /[\s\\\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff…]|\.{3}|%e2%80%a6|(?:%2e){3}|%0[ad]|%(?![a-f\d]{2})/i.test(value))return;
  try{
    const url=new URL(value);
    if(url.username||url.password||url.port||!url.hostname.includes('.')||
      /(?:^|\.)\d+$|\.(?:internal|local|localhost|lan|home|arpa)\.?$/i.test(url.hostname))return;
    return url;
  }catch{return;}
}

export function unwrap(input){
  let url=input;
  for(let i=0;i<3;i++){
    const keys=route(url);
    if(!keys)return url;
    if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||protectedQuery(url))return input;
    const values=keys.flatMap(key=>url.searchParams.getAll(key));
    if(values.length!==1)return input;
    const next=absoluteDestination(values[0]);
    if(!next||next.href===url.href)return input;
    url=next;
  }
  return route(url)?input:url;
}

// Identity only. Keep the original spelling, order and escaping of all other fields.
const tracking=/^(?:utm_(?:source|medium|campaign|term|content|id|source_platform|creative_format|marketing_tactic)|fbclid|gclid|msclkid|dclid)$/i;
export function comparisonUrl(input){
  if(!input.search||input.port||input.username||input.password||!/^https?:$/.test(input.protocol)||
    indirect(input)||protectedQuery(input))return input;
  const parts=input.search.slice(1).split('&');
  const keep=parts.filter(p=>!tracking.test(p.split('=',1)[0]));
  if(keep.length===parts.length)return input;
  const url=new URL(input.href);
  url.search=keep.length?'?'+keep.join('&'):'';
  return url;
}
