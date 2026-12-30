import { locale } from '../i18n.js';
import { checkedTagName, tagKey } from '../tags.js';
import { tagSuggestions } from './tag-suggestions.js';

export function inlineTags(container, tags = []) {
  const field = container.querySelector('input');
  const list = container.querySelector('[role=listbox]');
  const chips = container.querySelector('#tag-chips');
  const trigger = container.querySelector('#add-tags');
  const selected = [];
  const en=locale==='en';
  const more=container.querySelector('.tags-more')||document.createElement('button');
  more.className='tags-more';
  more.type='button';
  more.setAttribute('aria-haspopup','dialog');
  chips.after(more);
  more.onclick=()=>{
    const dialog=document.createElement('dialog');
    dialog.className='saved-places tag-review';
    const heading=document.createElement('h2'),group=document.createElement('div'),done=document.createElement('button');
    heading.id='review-tags-title';heading.textContent=en?'Tags':'Etiquetas';
    dialog.setAttribute('aria-labelledby',heading.id);
    done.type='button';done.className='button';done.textContent=en?'Done':'Listo';
    done.onclick=()=>dialog.close();
    function refreshGroup(){
      group.replaceChildren(...selected.map((tag,index)=>chipButton(tag,()=>{
        selected.splice(index,1);draw();refreshGroup();
        if(!selected.length)return dialog.close();
        (group.children[index]||group.lastElementChild).focus();
      })));
    }
    refreshGroup();
    dialog.append(heading,group,done);
    dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation();};
    dialog.onclose=()=>{dialog.remove();(more.hidden?(field.hidden?trigger:field):more).focus();};
    document.body.append(dialog);dialog.showModal();
  };
  function chipButton(tag,remove){
    const chip=document.createElement('button'),name=tag.name||tag;
    chip.type='button';chip.title=name;chip.textContent=name+' ×';
    chip.setAttribute('aria-label',(en?'Remove tag ':'Quitar etiqueta ')+name);
    chip.onclick=remove;
    return chip;
  }
  let matches = [], active = -1;

  function positionMatches(){
    if(list.hidden)return;
    const rect=container.getBoundingClientRect();
    const width=Math.min(innerWidth-24,Math.max(170,rect.width));
    const above=rect.top>innerHeight-rect.bottom && innerHeight-rect.bottom<165;
    Object.assign(list.style,{position:'fixed',width:width+'px',right:'auto',
      left:Math.max(12,Math.min(rect.left,innerWidth-width-12))+'px',
      top:above?'auto':rect.bottom+'px',bottom:above?innerHeight-rect.top+'px':'auto',
      maxHeight:Math.max(32,(above?rect.top:innerHeight-rect.bottom)-12)+'px',
      overflowY:'auto',overscrollBehavior:'contain'});
  }
  function close() {
    window.removeEventListener('scroll',positionMatches,true);
    window.removeEventListener('resize',positionMatches);
    list.hidden = true;
    field.setAttribute('aria-expanded','false');
    field.removeAttribute('aria-activedescendant');
    active = -1;
  }
  function refresh() {
    close();
    matches = tagSuggestions(tags, selected.map(t => t.name || t), field.value);
    list.replaceChildren(...matches.map((tag,i) => {
      const item = document.createElement('div');
      item.id = 'tag-choice-' + i;
      item.setAttribute('role','option');
      item.textContent = tag.name;
      item.onmousedown = e => e.preventDefault();
      item.onclick = () => add(tag);
      return item;
    }));
    if (matches.length) {
      list.hidden = false;
      positionMatches();
      window.addEventListener('scroll',positionMatches,true);
      window.addEventListener('resize',positionMatches);
      field.setAttribute('aria-expanded','true');
    }
  }
  function draw() {
    const visible=container.clientWidth>=245?2:container.clientWidth>=180?1:0;
    const count=Math.max(0,selected.length-visible);
    chips.replaceChildren(...selected.slice(0,visible).map((tag,i)=>chipButton(tag,()=>{
      selected.splice(i,1);draw();open();
    })));
    more.hidden=!count;more.textContent='+'+count;
    more.setAttribute('aria-label','+'+count+(en?' · View all tags':' · Ver todas las etiquetas'));
  }
  function add(tag) {
    const name = tag.name || tag;
    if (!selected.some(t => tagKey(t.name || t) === tagKey(name))) selected.push(tag);
    field.value = '';
    draw();
    close();
    field.focus();
  }
  function open() {
    trigger.hidden = true;
    field.hidden = false;
    field.focus();
    refresh();
  }
  trigger.onclick = open;
  container.onclick = event => {
    if (event.target === container || event.target === chips) open();
  };
  field.oninput = refresh;
  field.onfocus = refresh;
  field.onblur = () => {
    close();
    if (!field.value.trim()) { field.hidden = true; trigger.hidden = false; }
  };
  field.onkeydown = event => {
    if (event.isComposing) { event.stopPropagation(); return; }
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      if (!list.hidden) close();
      else { field.value = ''; field.blur(); trigger.focus(); }
    } else if (event.key === 'Backspace' && !field.value) {
      selected.pop(); draw();
    } else if (!list.hidden && ['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const n = matches.length;
      active = event.key === 'ArrowDown' ? (active+1)%n : (active<1?n:active)-1;
      Array.from(list.children).forEach((el,i) => el.setAttribute('aria-selected',String(i===active)));
      field.setAttribute('aria-activedescendant',list.children[active].id);
      list.children[active].scrollIntoView({block:'nearest'});
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active >= 0) add(matches[active]);
      else if (field.value.trim()) add(tags.find(t=>tagKey(t.name)===tagKey(field.value)) || checkedTagName(field.value));
    }
  };
  container.releaseTags?.();
  container.releaseTags=()=>{close();container.tagObserver.disconnect();};
  container.tagObserver=new ResizeObserver(()=>{if(!chips.contains(document.activeElement))draw();positionMatches();});
  container.tagObserver.observe(container);
  close();
  draw();
  field.value = '';
  field.hidden = true;
  trigger.hidden = false;
  return { add, names: () => field.value.trim() ? [...selected,checkedTagName(field.value)] : [...selected] };
}
