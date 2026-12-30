import {installTargets} from './smart-target.js';
import {detectLinks} from './detect.js';

// Runs only in the browser's isolated extension world, on explicit activation.
installTargets();
globalThis.__organumTargets.detect=detectLinks;
// Called for a context-menu click only. Never pick an arbitrary instance of a repeated link.
globalThis.__organumTargets.context=(href,documentUrl)=>{
  if(documentUrl!==location.href||!/^https:\/\/t\.co\/[A-Za-z0-9_-]+$/.test(href))return;
  const nodes=document.querySelectorAll('a[href="'+CSS.escape(href)+'"]');
  if(nodes.length!==1||nodes[0].href!==href)return;
  const pick=globalThis.__organumPick;
  try{
    detectLinks(true,null,true);
    return globalThis.__organumPick(nodes[0]);
  }finally{
    if(pick)globalThis.__organumPick=pick;
    else delete globalThis.__organumPick;
  }
};
