import {newId,makeCollection,nameKey} from './library.js';
import {tr} from './i18n.js';

export function treeBookmarks(roots){
  const rows=[];
  function visit(node,path){
    if(node.url)rows.push({url:node.url,title:node.title,path});
    else if(node.children){
      const next=node.title?[...path,node.title]:path;
      for(const child of node.children)visit(child,next);
    }
  }
  for(const root of roots)visit(root,[]);
  return rows;
}

export async function readProfile(api,had){
  const permission={permissions:['bookmarks']};
  if(!had&&!await api.permissions.request(permission))return null;
  try{return treeBookmarks(await api.bookmarks.getTree());}
  finally{if(!had)await api.permissions.remove(permission);}
}

export function prepareGroups(groups,space){
  const names=new Set(space.collections.map(c=>nameKey(c.name)));
  return groups.map(group=>{
    const base=group.name.slice(0,120);
    let name=base,n=2;
    while(names.has(nameKey(name))){
      const suffix=' ('+(n++)+')';
      name=base.slice(0,120-suffix.length)+suffix;
    }
    names.add(nameKey(name));
    return {...group,name};
  });
}

export function applyBatch(workspace,batch,undo=false){
  const org=workspace.organizations.find(o=>o.id===batch.orgId);
  const space=org?.spaces.find(s=>s.id===batch.spaceId);
  if(!space||workspace.revision!==batch.revision)throw Error(tr('La biblioteca cambió. Vuelve a revisar los marcadores.'));
  if(undo){
    const ids=new Set(batch.ids);
    space.collections=space.collections.filter(c=>!ids.has(c.id));
    return;
  }
  const createdAt=new Date().toISOString();
  batch.ids=[];
  for(const group of batch.groups){
    const collection=makeCollection(group.name);
    collection.links=group.links.map(link=>({...link,id:newId(),createdAt,dateSource:'captured'}));
    space.collections.push(collection);
    batch.ids.push(collection.id);
  }
}
