import {xAvatar} from './extension/artwork.js';
import {classify} from './extension/adapters/index.js';
import {stores} from './extension/adapters/amazon.js';
import {indirect,protectedQuery} from './extension/redirects.js';
import {usableArtwork} from './image-quality.js';
import { webUrl } from './library.js';
export function publicPreviewUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (!webUrl(url.href) || indirect(url) || url.href.length > 4096) return '';
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (url.protocol !== 'https:' || !host.includes('.') || host.startsWith('[') ||
        /^(100\.(6[4-9]|[789]\d|1[01]\d|12[0-7])\.|198\.1[89]\.|(22[4-9]|2[3-5]\d)\.)/.test(host) ||
        /[?&](token|key|access_token|auth|signature|password|code|session|secret|x-amz-signature)=/i.test(url.search)) return '';
    url.hash = '';
    if (/^(localhost$|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || /\.(localhost|local|internal)$/.test(host)) return '';
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^\[(::|::1|f[cd]|fe[89ab])/i.test(host)) return '';
    return url.href;
  } catch { return ''; }
}
function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return { amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' ' }[entity.toLowerCase()] || match;
  });
}
export function videoCover(url) {
  const {hostname, pathname, searchParams} = new URL(url);
  const parts = pathname.split('/');
  const host = hostname.replace(/^(www|m)\./, '');
  const id = host === 'youtu.be' ? parts[1] : host === 'youtube.com'
    ? pathname === '/watch' ? searchParams.get('v') : ['embed','shorts','live'].includes(parts[1]) ? parts[2] : '' : '';
  return /^[\w-]{11}$/.test(id || '') ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : '';
}

// Only public entity paths. Never forward share tokens to the metadata endpoint.
export function coverEntity(value){
  const safe=publicPreviewUrl(value);
  if(!safe)return;
  const u=new URL(safe);
  if(u.port||protectedQuery(u))return;
  if(u.hostname==='open.spotify.com'){
    const match=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(album|artist|episode|playlist|show|track)\/([a-zA-Z0-9]{22})\/?$/);
    if(match)return {platform:'spotify',url:u.origin+'/'+match[1]+'/'+match[2]};
  }
  const host=u.hostname.replace(/^www\./,'');
  if(stores.includes(host)){
    const m=u.pathname.match(/^\/(?:[^/]+\/dp|dp|gp\/product)\/([A-Z0-9]{10})(?:\/ref=[^/]*)?\/?$/);
    if(m)return {platform:'amazon',url:'https://www.'+host+'/dp/'+m[1]};
  }
}

function amazonImages(source){
  for(const [tag] of source.matchAll(/<img\b[^>]{1,16384}>/gi)){
    if(!/\sid\s*=\s*["'](?:landingImage|imgBlkFront|ebooksImgBlkFront|main-image)["']/i.test(tag))continue;
    const attrs=new Map();
    for(const [,name,value,single] of tag.matchAll(/\s([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)){
      attrs.set(name,decode(value??single));
    }
    let sizes=[];
    try{
      sizes=Object.entries(JSON.parse(attrs.get('data-a-dynamic-image')||'{}'))
        .filter(([,s])=>Array.isArray(s)&&s.length===2&&s.every(n=>Number.isInteger(n)&&n>0&&n<=8192))
        .sort(([,a],[,b])=>b[0]*b[1]-a[0]*a[1]).map(([src])=>src);
    }catch{}
    return [attrs.get('data-old-hires'),...sizes.slice(0,2),attrs.get('src')].filter(Boolean).map(src=>publicPreviewUrl(src));
  }
  return [];
}

export function previewMetadata(html, pageUrl, images = [], evidence = new Map()) {
  const source = html.slice(0, 1024 * 1024).replace(/<!--[\s\S]*?-->|<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const meta = new Map();
  let iconRank=-1;
  for (const tag of source.match(/<(?:meta|link)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) || []) {
    const attrs = new Map();
    for (const attr of tag.slice(5, -1).matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs.set(attr[1].toLowerCase(), decode(attr[2] ?? attr[3] ?? attr[4] ?? ''));
    const key = (attrs.get('property') || attrs.get('name') || attrs.get('itemprop') || attrs.get('rel') || '').toLowerCase();
    if (['icon','shortcut icon','apple-touch-icon'].includes(key) && attrs.get('href')) {
      const icon = publicPreviewUrl(attrs.get('href'),pageUrl);
      const size=Number(attrs.get('sizes')?.match(/(\d+)x\d+/i)?.[1]||0);
      const rank=size>=32&&size<=128?3:size>=16?2:1;
      if(icon&&new URL(icon).origin===new URL(pageUrl).origin&&rank>iconRank&&!/\.svg(?:[?#]|$)/i.test(icon)){
        meta.set('favicon',icon);iconRank=rank;
      }
    }
    if (['image','thumbnailurl','image_src'].includes(key) && attrs.get('href')) attrs.set('content',attrs.get('href'));
    if (key !== 'favicon' && !meta.has(key) && attrs.get('content')) meta.set(key, attrs.get('content'));
  }
  const entity=coverEntity(pageUrl);
  const info=classify(pageUrl);
  const profile=info.site==='x.com'&&info.kind==='profile';
  const main=entity?.platform==='amazon'?amazonImages(source):[];
  const alternatives=[],matching=[];
  let remaining=262144,entries=200;
  for(const match of html.slice(0,1048576).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{
      if((remaining-=match[1].length)<0||entries<=0)break;
      const data=JSON.parse(match[1]);
      for(const entry of [data].flat().concat(Array.isArray(data?.['@graph'])?data['@graph']:[])){
        if(--entries<0)break;
        if(['Organization','WebSite','BreadcrumbList'].includes(entry?.['@type']))continue;
        const subject=entry?.url||entry?.mainEntityOfPage?.['@id']||entry?.['@id'];
        if(subject){
          if(typeof subject!=='string'||subject.startsWith('#'))continue;
          const resolved=publicPreviewUrl(subject,pageUrl);
          if(entity?coverEntity(resolved)?.url!==entity.url:resolved!==publicPreviewUrl(pageUrl))continue;
        }
        for(const item of [entry?.image,entry?.thumbnailUrl,entry?.primaryImageOfPage].flat()){
          const raw=typeof item==='string'?item:item?.url||item?.contentUrl;
          if(typeof raw==='string'&&raw.trim())(subject?matching:alternatives).push(publicPreviewUrl(raw,pageUrl));
        }
      }
    }catch{}
  }
  const candidates = ['og:image:secure_url','og:image','og:image:url','twitter:image','twitter:image:src','image_src','image','thumbnailurl'];
  const social=candidates.map(key=>meta.get(key)?.trim()).filter(Boolean).map(raw=>publicPreviewUrl(raw,pageUrl));
  const video=videoCover(pageUrl);
  const socialPage=/(^|\.)(?:facebook|tiktok|instagram|pinterest)\.com$/.test(new URL(pageUrl).hostname);
  const fallback=!entity&&!socialPage&&alternatives.length===1?alternatives:[];
  const ordered=[...new Set([...main,...matching,...social,video,...fallback,entity||socialPage?'':mainImage(source,pageUrl)]
    .filter(url=>url&&(!profile||xAvatar(url))&&usableArtwork(url,profile)))];
  for(const url of ordered.slice(0,4))evidence.set(url,main.includes(url)||matching.includes(url)?{source:'structured',score:90}:
    social.includes(url)?{source:'preview',score:90}:url===video?{source:'pattern',score:80}:{source:'card',score:80});
  images.push(...ordered.slice(0,4));
  const image=ordered[0]||'';
  const title = (meta.get('og:title') || meta.get('twitter:title') || decode(source.match(/<title\b[^>]*>([^<]*)<\/title>/i)?.[1] || '')).replace(/\s+/g,' ').trim().slice(0, 500);
  return { ...(meta.get('favicon') ? {favicon:meta.get('favicon')} : {}), ...(title ? {title} : {}), image, description: (meta.get('og:description') || meta.get('description') || meta.get('twitter:description') || '').trim().slice(0, 280) };
}

function mainImage(source,url){
  const area=source.match(/<(?:article|main)\b[^>]*>([\s\S]*?)<\/(?:article|main)>/i)?.[1]||source;
  for(const [tag] of area.matchAll(/<img\b[^>]{1,3000}>/gi)){
    if(/logo|avatar|advert|banner|pixel|tracking|icon|sprite/i.test(tag))continue;
    const attr=name=>tag.match(new RegExp('\\s'+name+'\\s*=\\s*["\x27]([^"\x27]+)','i'))?.[1];
    const src=attr('data-src')||attr('src');
    if(src && (Number(attr('width'))>=320 && Number(attr('height'))>=160 || /hero|featured|cover/i.test(tag))){
      const image=publicPreviewUrl(src.replaceAll('&amp;','&'),url);
      if(image)return image;
    }
  }
  return '';
}
