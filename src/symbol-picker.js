import {folderSymbols,folderSymbol,symbolLabels as labels} from './folder-symbols.js';
import {icon} from './icons.js';
import {tr,locale} from './i18n.js';
import {spaceColors,spaceColor} from './space-colors.js';
import {colors} from './collection-actions.js';
import './symbol-picker.css';

const keys=['gray','purple','blue','teal','green','amber','orange','pink'];
export function symbolPicker(item,isSpace){
  const id=folderSymbol(item.iconId);
  const palette=isSpace?keys:Object.keys(colors);
  const color=isSpace?spaceColor(item):item.color||'neutral';
  return `<section class="symbols">
    <input type="hidden" name="iconId" value="${id}">
    <label>${icon('search')}<input type="search" autocomplete="off" autofocus placeholder="${tr('Buscar iconos')}" aria-label="${tr('Buscar iconos')}"></label>
    <div class="symbol-tabs">${['Todos','Trabajo','Medios','Personal'].map((label,i)=>`<button type="button" aria-pressed="${!i}">${tr(label)}</button>`).join('')}</div>
    <div class="symbol-grid"></div>
    <fieldset><legend>${tr(isSpace?'Color de la carpeta':'Color de tarjeta')}</legend>
    ${palette.map((value,i)=>`<label title="${isSpace?tr(spaceColors[value]):colors[value]}"><input type="radio" name="tone" aria-label="${isSpace?tr(spaceColors[value]):colors[value]}" value="${value}" ${value===color?'checked':''}><span class="tone-${i}">${icon('check')}</span></label>`).join('')}</fieldset>
    <button type="button" class="symbol-reset">${icon('folder')} ${tr('Restablecer carpeta')}</button>
  </section>`;
}
export function mountSymbols(dialog, recent){
  const root=dialog.querySelector('.symbols');
  const grid=root.querySelector('.symbol-grid'), input=root.querySelector('input[type=search]');
  const value=root.querySelector('[name=iconId]');
  const groups=[folderSymbols,[2,3,6,7,11,17,19,20,21],[1,4,5,13,14,15,16,18],[0,8,9,10,12,22]];
  const tabs=[...root.querySelectorAll('.symbol-tabs button')];
  let group=0;
  const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  function draw(){
    const ids=group?groups[group].map(i=>folderSymbols[i]):[...new Set([...recent.filter(id=>folderSymbols.includes(id)),...folderSymbols])];
    grid.replaceChildren();
    const sections=!group&&!input.value.trim()&&recent.length;
    for(const id of ids){
      if(sections && (id===ids[0]||id===ids[recent.length])){
        const heading=document.createElement('small');
        heading.textContent=id===ids[0]?tr('Recientes'):tr('Todos');
        grid.append(heading);
      }
      const i=folderSymbols.indexOf(id);
      if(!fold(id.replaceAll('-',' ')+' '+labels[i]).includes(fold(input.value.trim())))continue;
      const b=document.createElement('button');
      b.type='button';
      b.title=locale==='es'?labels[i]:id.replaceAll('-',' ');
      b.setAttribute('aria-label',b.title);
      b.dataset.symbol=id;
      b.setAttribute('aria-pressed',String(id===value.value));
      b.append(new DOMParser().parseFromString(icon(id),'image/svg+xml').documentElement);
      b.onclick=()=>select(id);
      grid.append(b);
    }
    if(!grid.childElementCount)grid.textContent=tr('No hay coincidencias.');
  }
  function select(id){
    value.value=id;
    for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.symbol===id));
  }
  tabs.forEach((b,i)=>b.onclick=()=>{
    group=i;
    tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
    draw();
  });
  root.querySelector('.symbol-reset').onclick=()=>{input.value='';tabs[0].click();select('folder');};
  input.oninput=draw;
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();grid.querySelector('button')?.click();}};
  draw();
}
