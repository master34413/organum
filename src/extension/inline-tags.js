import { checkedTagName, tagKey } from '../tags.js';
import { tagSuggestions } from './tag-suggestions.js';

export function inlineTags(container, tags = []) {
  const field = container.querySelector('input');
  const list = container.querySelector('[role=listbox]');
  const chips = container.querySelector('#tag-chips');
  const trigger = container.querySelector('#add-tags');
  const selected = [];
  let matches = [], active = -1;

  function close() {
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
      field.setAttribute('aria-expanded','true');
    }
  }
  function draw() {
    chips.replaceChildren(...selected.map((tag,i) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = (tag.name || tag) + ' ×';
      chip.onclick = () => { selected.splice(i,1); draw(); open(); };
      return chip;
    }));
    chips.scrollLeft = chips.scrollWidth;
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
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active >= 0) add(matches[active]);
      else if (field.value.trim()) add(tags.find(t=>tagKey(t.name)===tagKey(field.value)) || checkedTagName(field.value));
    }
  };
  close();
  draw();
  field.value = '';
  field.hidden = true;
  trigger.hidden = false;
  return { names: () => field.value.trim() ? [...selected,checkedTagName(field.value)] : [...selected] };
}
