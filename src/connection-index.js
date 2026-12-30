import { referenceIndex } from './references.js';
import { domain } from './library.js';

export function connectionIndex(org) {
  const {links,sources}=referenceIndex(org);
  const nodes=new Map(), byTag=new Map(), spaces=new Map();
  const add=(kind,id,name)=> {
    const key=kind+':'+id, node={key,kind,id,name,edges:[]};
    nodes.set(key,node);
    return node;
  };
  const connect=(a,b,reason)=>{
    a.edges.push({key:b.key,reason});
    b.edges.push({key:a.key,reason});
  };
  const root=add('library',org.id,org.name);
  for(const space of org.spaces){
    const s=add('space',space.id,space.name);
    spaces.set(s.key,s);
    connect(root,s,'space');
    s.count=0;
    for(const collection of space.collections){
      const c=add('collection',collection.id,collection.name);
      c.count=collection.links.length;
      s.count+=c.count;
      connect(s,c,'collection');
    }
  }
  for(const t of org.tags||[]) add('tag',t.id,t.name);
  for(const ref of sources.values()) add('source',ref.id,domain(ref.id));
  let references=0;
  for(const {link,collection,space} of links.values()){
    const node=add('link',link.id,link.title);
    node.url=link.url;
    node.path=space.name+' / '+collection.name;
    node.host=domain(link.url);
    node.search=(node.name+' '+node.url+' '+node.path).toLocaleLowerCase();
    node.space=space.id;
    node.collection=collection.id;
    node.saved=link.createdAt;
    node.sources=(link.references||[]).map(ref=>domain(ref.url));
    node.tags=link.tagIds||[];
    connect(nodes.get('collection:'+collection.id),node,'member');
    for(const id of new Set(link.tagIds||[])){
      const tag=nodes.get('tag:'+id);
      if(!tag) continue;
      connect(node,tag,'tag');
      if(!byTag.has(id))byTag.set(id,new Set());
      byTag.get(id).add('space:'+space.id);
    }
    for(const ref of link.references||[]){
      connect(node,nodes.get('source:'+ref.url),'source');
      references++;
    }
  }
  for(const s of spaces.values())s.common=new Map();
  for(const group of byTag.values()) for(const a of group) for(const b of group) if(a!==b){
    const counts=spaces.get(a).common;
    counts.set(b,(counts.get(b)||0)+1);
  }
  for(const space of spaces.values()) {
    for(const key of space.common.keys()) space.edges.push({key,reason:'shared'});
  }
  return {root:root.key,nodes,links:links.size,references,collections:org.spaces.reduce((n,s)=>n+s.collections.length,0)};
}

// One shortest path per node, traversing only explicit relationships.
// Keep intermediate steps visible for indirect results in list mode.
export function neighborhood(index, key, distance) {
  const seen = new Set([key]);
  const results = [];
  let level = [{key,via:[]}];
  for (let d=0; d<distance && level.length; d++) {
    const next = [];
    for (const item of level) {
      const node=index.nodes.get(item.key);
      for (const edge of node.edges) {
        if (seen.has(edge.key)) continue;
        seen.add(edge.key);
        const entry={...edge,via:item.via};
        results.push(entry);
        if (d+1<distance) next.push({key:edge.key,via:[...item.via,edge]});
      }
    }
    level=next;
  }
  return results;
}
