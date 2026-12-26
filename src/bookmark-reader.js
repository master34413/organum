import {parse} from 'parse5';

// Netscape exports encode a folder as H3 followed by a nested DL.
// Traverse in document order without mounting source HTML or fetching its assets.
export function htmlBookmarks(source){
  const rows=[];
  const stack=[{node:parse(source),path:[]}];
  let pending='', found=false;
  while(stack.length){
    let {node,path}=stack.pop();
    if(['script','style','template','svg','iframe'].includes(node.tagName))continue;
    if(node.tagName==='dl'){
      found=true;
      if(pending)path=[...path,pending];
      pending='';
      if(path.length>128)throw Error('depth');
    }
    if(node.tagName==='h3'||node.tagName==='a'){
      const pieces=[], todo=[node];
      while(todo.length){
        const part=todo.pop();
        if(part.nodeName==='#text')pieces.push(part.value);
        if(part.childNodes)for(let i=part.childNodes.length-1;i>=0;i--)todo.push(part.childNodes[i]);
      }
      const title=pieces.join('').trim().slice(0,1000);
      if(node.tagName==='h3')pending=title;
      else if(found){
        rows.push({title,path,url:node.attrs.find(a=>a.name==='href')?.value||''});
        pending='';
      }
      continue;
    }
    if(node.childNodes)for(let i=node.childNodes.length-1;i>=0;i--)stack.push({node:node.childNodes[i],path});
  }
  return rows;
}
