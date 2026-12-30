import {absoluteDestination,indirect,protectedQuery,unwrap} from './redirects.js';

export const shortX=value=>typeof value==='string'&&/^https:\/\/t\.co\/[a-zA-Z0-9_-]{1,64}$/.test(value);

export function readRedirect(html){
  const found=new Set();
  function add(text){
    const raw=absoluteDestination(text.replace(/&amp;/gi,'&'));
    const dest=raw&&unwrap(raw);
    if(!dest||indirect(dest)||protectedQuery(dest))return false;
    found.add(dest.href);
    return true;
  }
  for(const [tag] of html.matchAll(/<meta\b[^>]*>/gi)){
    if(!/\bhttp-equiv\s*=\s*["']?refresh\b/i.test(tag))continue;
    const value=tag.match(/\bcontent\s*=\s*["']\s*0\s*;\s*url\s*=\s*([^"']+)["']/i)?.[1];
    if(!value||!add(value.trim()))return;
  }
  for(const [,value] of html.matchAll(/\blocation\.replace\(\s*["']([^"']+)["']\s*\)/g))if(!add(value))return;
  if(found.size===1)return [...found][0];
}

// Only contact the shortener. Never follow an opaque redirect or execute the response.
export async function resolveX(short){
  if(!shortX(short))return;
  const r=await fetch(short,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(3000)});
  if(r.status!==200||!/^text\/html\b/i.test(r.headers.get('content-type')))return;
  const reader=r.body.getReader(),decode=new TextDecoder();
  let html='',size=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)return readRedirect(html+decode.decode());
      size+=value.length;
      if(size>32768)return;
      html+=decode.decode(value,{stream:true});
    }
  }finally{await reader.cancel().catch(()=>{});}
}
