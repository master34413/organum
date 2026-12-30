import {neighborhood} from './connection-index.js';

export function graphResults(index, state) {
  const {nodes}=index, node=nodes.get(state.key);
  const q=state.query.toLocaleLowerCase().trim();
  const global=q || state.source || state.host || state.tag;
  let edges;
  if(global){
    edges=[];
    for(const n of nodes.values()){
      if(n.kind!=='link' || (state.scope && n.collection!==state.scope)) continue;
      if(state.source && !n.sources.includes(state.source)) continue;
      if(state.host && n.host!==state.host) continue;
      if(state.tag && !n.tags.includes(state.tag)) continue;
      if(q && !n.search.includes(q)) continue;
      edges.push({key:n.key,reason:'search'});
    }
  } else if(state.mode==='origin'){
    if(node.kind==='link') edges=node.edges.filter(e=>e.reason==='source');
    else if(node.kind==='source') edges=node.edges;
    else edges=Array.from(nodes.values()).filter(n=>n.kind==='source').map(n=>({key:n.key,reason:'source'}));
  } else {
    edges=state.depth>1?neighborhood(index,node.key,state.depth):node.edges;
    if(node.kind==='collection')edges=edges.filter(e=>nodes.get(e.key).kind!=='space');
    if(node.kind==='space')edges=edges.filter(e=>e.reason!=='space');
  }
  return edges.filter(e=>{
    const n=nodes.get(e.key);
    if(state.scope && ((n.kind==='link' && n.collection!==state.scope) || (n.kind==='collection' && n.id!==state.scope)))return false;
    return (!state.kind || state.kind===n.kind) && !state.hidden.includes(n.kind);
  });
}

export function datedEvents(link) {
  const rows=(link.references||[]).map(ref=>({url:ref.url,at:ref.at,kind:ref.kind}));
  if(link.dateSource==='captured') rows.push({url:link.url,at:link.createdAt,kind:'saved'});
  return rows.filter(row=>Number.isFinite(Date.parse(row.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
}

export function sourceThread(value) {
  const url=new URL(value);
  if(/(^|\.)reddit\.com$/.test(url.hostname)){
    const thread=url.pathname.match(/^(.*?\/comments\/[^/]+\/[^/]+\/)/);
    if(thread)return url.origin+thread[1];
  }
  return url.href;
}

export function graphState(key,scope=''){
  return {key,scope,mode:key.startsWith('library:')?'general':'local',query:'',kind:'',source:'',host:'',tag:'',
    hidden:[],depth:1,list:false,offset:0,zoom:1,isolated:false,cap:8};
}
