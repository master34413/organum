import {inlineTags} from '../src/extension/inline-tags.js';
import {mountDock} from '../src/extension/dock-host.js';
import '../src/style.css';
import '../src/themes.css';
import '../src/extension/capture-overlay.css';
const {name,data}=JSON.parse(window.name);
const count=({demo:2,empty:0,one:1,many:1000})[data]??12;
if(name==='Etiquetas'){
  document.documentElement.className='dock-mode';
  document.documentElement.dataset.theme='dark';
  document.body.innerHTML='<main id="overlay-root"><section class="overlay-source with-cover"><div class="cover-slot">X</div><div class="source-info"><small>x.com</small><strong>Organum · Recursos de diseño</strong><div class="meta-row"><div id="overlay-tags"><div id="tag-chips"></div><button id="add-tags">+ Añadir etiquetas</button><input aria-label="Etiqueta" maxlength="64"><div role="listbox"></div></div></div></div></section><form id="overlay-form"></form></main>';
  const editor=inlineTags(document.querySelector('#overlay-tags'),['Diseño','Diseño web','Diseño editorial','Diseño digital','Diseño gráfico'].map(name=>({name})));
  for(let i=0;i<Math.min(count,20);i++)editor.add(['UX','Web','Diseño de interfaces','アクセシビリティ','📚 Investigación'][i]||'Proyecto '+i);
  if(count===12)document.querySelector('#add-tags').click();
}else{
  const rows=Array.from({length:count},(_,i)=>({title:i?'Guía de diseño para equipos internacionales · 第 '+i+' 章':'Organum',url:'https://example.org/docs/'+i,references:[]}));
  window.browser={runtime:{sendMessage:async msg=>msg.type==='collector:tabs'?{rows}:null}};
  window.__organumTargets={site:h=>h,classify:url=>({key:url})};
  window.__organumPick=()=>null;
  mountDock('demo',false,rows,location.href,true,{},true,true,{name:count>2?'Biblioteca personal de investigación y desarrollo de productos digitales':'Personal'});
  if(!count)window.__organumDock.focus();
}
