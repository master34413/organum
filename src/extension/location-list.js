import {tr} from '../i18n.js';

export function locationButton(locations){
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='location-link';
  trigger.textContent=locations.length===1?tr('Ver ubicaciones'):tr('Guardado en {0} colecciones',locations.length);
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.onclick=()=>{
    const dialog=document.createElement('dialog');
    dialog.className='saved-places';
    dialog.setAttribute('aria-label',tr('Ver ubicaciones'));
    const groups=new Map();
    for(const loc of locations){
      const key=loc.orgId;
      if(!groups.has(key)){
        const title=document.createElement('h2');
        title.textContent=loc.org;dialog.append(title);
        groups.set(key,new Map());
      }
      const spaces=groups.get(key);
      if(!spaces.has(loc.spaceId)){
        const group=document.createElement('section');
        const name=document.createElement('strong');
        name.textContent=loc.space;
        group.append(name);
        dialog.append(group);
        spaces.set(loc.spaceId,group);
      }
      const name=document.createElement('p');
      name.textContent=loc.name;spaces.get(loc.spaceId).append(name);
    }
    const close=document.createElement('button');
    close.className='button';close.textContent=tr('Cerrar');close.type='button';
    close.onclick=()=>dialog.close();
    dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation();};
    dialog.onclose=()=>{dialog.remove();trigger.focus();};
    dialog.append(close);document.body.append(dialog);dialog.showModal();
  };
  return trigger;
}
