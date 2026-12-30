import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {emptyWorkspace,makeOrganization} from '../src/organizations.js';
import {ensureCaptureInbox} from '../src/organize-later.js';

mkdirSync('.tmp/organizer',{recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/organizer/profile-')),{...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
const report={layouts:[]};
try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),root=`chrome-extension://${new URL(worker.url()).host}`;
  await context.route('https://**/*',route=>route.fulfill({contentType:'image/png',body:readFileSync('public/icons/icon-16.png')}));
  const page=await context.newPage();await page.setViewportSize({width:1440,height:900});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${root}/index.html`);await page.locator('h1').waitFor();
  const make=(count)=>{
    const workspace=emptyWorkspace(),org=workspace.organizations[0],inbox=ensureCaptureInbox(org).collection;
    org.tags=[{id:'reading',name:'Lectura',color:'azul'}];
    inbox.links=Array.from({length:count},(_,i)=>({id:`pending-${i}`,title:i===2?'Una referencia con un título deliberadamente largo para comprobar que todos los controles siguen accesibles':'Referencia '+i,url:`https://example.org/${i}`,createdAt:'2026-12-10T12:00:00Z',tagIds:['reading'],meta:{description:'Conservar'}}));
    org.pinnedLinkIds=count?['pending-0']:[];
    org.spaces[0].collections.push({id:'paper',name:'Papelería',links:[]});
    workspace.organizations.push(makeOrganization('Otra organización','work'));
    return workspace;
  };
  async function store(workspace){await page.evaluate(async workspace=>{
    localStorage.setItem('enlaces:sidebar-collapsed','true');localStorage.setItem('enlaces:organization',workspace.organizations[0].id);
    await new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library','readwrite');t.objectStore('library').put(workspace,'main');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>reject(t.error)};r.onerror=()=>reject(r.error)});
  },workspace);}

  const folder='.tmp/organizer/audit';
  mkdirSync(folder,{recursive:true});
  const states={'Demo':6,'Worst case':9,'Empty':0,'One':1,'1,000 rows':1000};
  const sizes={Desktop:1440,Narrow:320,Wide:1920,Large:800,Dark:1024};
  for(const [state,count] of Object.entries(states)){
    const ws=make(count),org=ws.organizations[0],links=ensureCaptureInbox(org).collection.links;
    if(count>=6)links.slice(0,3).forEach(l=>l.quickGroup={id:'demo-group-001',kind:'selection'});
    if(state==='Worst case'){
      org.tags[0].name='Investigación y documentación de accesibilidad internacional';
      links.forEach((l,i)=>{
        l.title=['🔖 Diseño y tipografía para plataformas internacionales','デザインシステムのアクセシビリティ検証','Devanāgarī हिन्दी ภาษาไทย','Q','تجربة المستخدم وتطوير المواقع','bartholomew.fitzgerald@northwind-industries-holdings.example.com','Comparativa de costes de infraestructura para el equipo de ingeniería de plataformas y operaciones','Accesibilidad en Android & iOS <beta>','Guía práctica de documentación'][i];
        l.url='https://documentation.northwind-industries-holdings.example.com/releases/'+i;
        delete l.meta;
      });
      links[0].url='https://github.com/team/notes';
      links[2].quickGroup={id:'demo-tabs-001',kind:'tabs'};
      delete links[2].createdAt;
    }
    await store(ws);
    for(const [label,width] of Object.entries(sizes)){
      if(!['Demo','Worst case'].includes(state)&&label!=='Desktop')continue;
      await page.setViewportSize({width,height:860});
      await page.emulateMedia({colorScheme:label==='Dark'?'dark':'light'});
      await page.goto(root+'/index.html#org/biblioteca-personal/later');await page.reload();
      await page.locator('.organizer').waitFor();
      if(label==='Large')await page.evaluate(()=>document.documentElement.style.fontSize='200%');
      for(const view of ['cards','list']){
        const btn=page.locator('[data-org-action='+view+']');
        if(await btn.isVisible())await btn.click();
        await page.waitForTimeout(120);
        const src=report.layouts.length+'.png';
        const metrics=await page.evaluate(()=>{
          const root=document.querySelector('.organizer');
          const out=[...root.querySelectorAll('button,small,time,strong,em,.organizer-row,.quick-batch,.organizer-link-copy,.batch-preview span')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>[el.className||el.tagName,el.scrollWidth-el.clientWidth,el.textContent.slice(0,20),!!el.title]);
          return {width:root.clientWidth,overflow:root.scrollWidth-root.clientWidth,rows:root.querySelectorAll('.organizer-row,.quick-batch').length,out:out.slice(0,8),orphan:root.innerText.includes(' · \\n')};
        });
        await page.screenshot({path:folder+'/'+src});
        report.layouts.push({state,label,view,src,...metrics});
      }
    }
  }
  writeFileSync(folder+'/report.json',JSON.stringify({...report,errors},null,2));
  writeFileSync(folder+'/index.html',`<!doctype html><meta charset=utf-8><title>Organum QA</title><style>body{margin:0;background:#ddd;text-align:center;padding-bottom:80px}img{max-width:100%}footer{position:fixed;bottom:8px;left:50%;transform:translateX(-50%);background:white;padding:8px;border-radius:12px;width:max-content;max-width:95vw}button,select{padding:6px;border:0;margin:2px;border-radius:6px}button[aria-pressed=true]{background:#342459;color:white}</style><img alt="Organizar después"><footer></footer><script>const data=${JSON.stringify(report.layouts.map(({state,label,view,src})=>({state,label,view,src})))},q=new URLSearchParams(location.search),bar=document.querySelector('footer');function show(){const row=data.find(r=>['state','label','view'].every(k=>r[k]===q.get(k)))||data[0];document.querySelector('img').src=row.src;history.replaceState(null,'','?'+q);bar.replaceChildren();for(const k of ['state','view','label'])for(const v of new Set(data.filter(r=>k!=='label'||r.state===row.state).map(r=>r[k]))){let b=document.createElement('button');b.textContent=v;b.setAttribute('aria-pressed',row[k]===v);b.onclick=()=>{q.set(k,v);if(k==='state'&&!data.some(r=>r.state===v&&r.label===q.get('label')))q.set('label','Desktop');show()};bar.append(b)} }for(const k of ['state','view','label'])if(!q.has(k))q.set(k,data[0][k]);show()</script>`);
}finally{await context.close()}
