import {icon} from './icons.js';
import {uiFragment} from './ui-fragment.js';
import {tr,locale} from './i18n.js';
import {domain} from './library.js';
import {sourceThread} from './graph-model.js';

const palette=['#76b9fc','#c3a7ff','#6cdbc7','#ffba76','#ff95ab'];
const glyph={space:'folderOpen',collection:'folder',link:'link',source:'copy',tag:'tags',library:'layers'};
export function sourceName(url){
  const host=domain(url);
  if(host==='reddit.com')return 'Reddit · '+(new URL(url).pathname.match(/r\/[^/]+/)?.[0]||tr('Comentario'));
  return host==='x.com'?'X · '+tr('Publicación'):host;
}
export function describe(node){
  return node.kind==='source'?sourceName(node.id):node.name;
}
export function badge(node,text){
  const mark=document.createElement('span');
  mark.className='node-mark';
  if(text!=null)mark.textContent=text.toLocaleString(locale);
  else mark.append(uiFragment(icon(glyph[node.kind])));
  return mark;
}
function wire(plot,a,b,caption){
  const dx=b.x-a.x,dy=b.y-a.y;
  const line=document.createElement('i');
  line.style.cssText=`left:${a.x}px;top:${a.y}px;width:${Math.hypot(dx,dy)}px;transform:rotate(${Math.atan2(dy,dx)}rad)`;
  line.title=caption;
  plot.prepend(line);
}
function group(plot,x,y,node,shade,index) {
  const collections=node.edges.filter(e=>index.nodes.get(e.key).kind==='collection');
  const n=collections.length;
  for(let i=0;i<n;i++){
    const angle=i*2.4, radius=31+Math.sqrt(i)*6;
    const point=document.createElement('b');
    const pos={x:x+Math.cos(angle)*radius,y:y+Math.sin(angle)*radius};
    point.style.cssText=`left:${pos.x}px;top:${pos.y}px;background:${shade}`;
    point.title=index.nodes.get(collections[i].key).name;
    plot.append(point);
    if(n<=10)wire(plot,{x,y},pos,point.title);
  }
}
export function drawOrbit(plot,index,center,entries,zoom,onMenu,onHint) {
  const grouped=center.kind==='library';
  plot.className='plot'+(grouped?' grouped':'');
  plot.style.width=plot.style.height=zoom*100+'%';
  const w=plot.clientWidth,h=plot.clientHeight;
  const pivot={x:w/2,y:h/2-15};
  if(!grouped){
    const core=document.createElement('strong');
    core.className='core';
    core.tabIndex=0;
    core.dataset.kind=center.kind;
    core.title=center.url||center.name;
    const title=document.createElement('span');
    title.className='node-label';title.textContent=describe(center);
    core.append(badge(center),title);
    core.onfocus=core.onmouseenter=()=>onHint(center);
    core.onblur=core.onmouseleave=()=>onHint(null);
    core.oncontextmenu=e=>onMenu(e,center,core);
    core.onkeydown=e=>{if(e.key==='F10'&&e.shiftKey)onMenu(e,center,core);};
    plot.append(core);
  }
  const coords=new Map();
  entries.forEach(({node,button,caption},i)=>{
    const count=entries.length;
    const angle=(i/count)*Math.PI*2-(count===2?0:Math.PI/2);
    const radius=Math.min(.37,.43/zoom);
    const positions=grouped&&count===5?[[.19,.25],[.79,.24],[.5,.48],[.23,.74],[.78,.74]]:null;
    const [fx,fy]=positions?.[i]||[.5+radius*Math.cos(angle),.5+Math.min(.33,.37/zoom)*Math.sin(angle)];
    const x=w*fx,y=h*fy;
    coords.set(node.key,{x,y:y-20});
    const shade=palette[i%palette.length];
    const mark=badge(node,grouped?node.count:null);
    if(grouped){
      mark.style.background=shade;
      group(plot,x,y-20,node,shade,index);
    } else wire(plot,pivot,{x,y:y-15},caption);
    const label=document.createElement('span');
    label.textContent=describe(node);
    label.className='node-label';
    button.replaceChildren(mark,label);
    button.style.left=x+'px';button.style.top=y+'px';
    plot.append(button);
  });
  if(grouped)for(const [key,a] of coords){
    for(const [other,n] of index.nodes.get(key).common||[]){
      if(other>key && coords.has(other))wire(plot,a,coords.get(other),tr('{0} etiquetas comunes',n));
    }
  }
}

export function threadRows(index,url){
  const thread=sourceThread(url),rows=[];
  for(const node of index.nodes.values()){
    if(node.kind!=='source'||sourceThread(node.id)!==thread)continue;
    for(const edge of node.edges)rows.push({source:node.id,key:edge.key,reason:'source'});
  }
  return rows;
}
