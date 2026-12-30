import {chromium} from 'playwright-core';
import {cpSync,readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {cpus,totalmem,freemem,release} from 'node:os';
import {emptyWorkspace} from '../src/organizations.js';
import assert from 'node:assert/strict';
const phase=process.argv[2]||'after', repeats=Number(process.env.RUNS||5);
mkdirSync('.tmp',{recursive:true});
mkdirSync('test/validation',{recursive:true});
const dir=mkdtempSync(resolve('.tmp/perf-')), build=resolve(dir,'build');
cpSync(resolve('dist-extension'),build,{recursive:true});
const mf=JSON.parse(readFileSync(build+'/manifest.json'));
mf.host_permissions=['https://bench.example/*'];
writeFileSync(build+'/manifest.json',JSON.stringify(mf));
const ctx=await chromium.launchPersistentContext(resolve(dir,'profile'),{channel:'chromium',headless:true,locale:'es-ES',
  args:['--load-extension='+build,'--disable-extensions-except='+build,'--enable-precise-memory-info']});
const report={phase,repeats,cpu:cpus()[0].model,threads:cpus().length,os:release(),totalmem:totalmem(),freemem:freemem(),version:ctx.browser().version(),results:[]};
const path='test/validation/bench-'+phase+'.json';
function record(type,size,samples) {
  const stats={};
  for(const k of Object.keys(samples[0])){
    const values=samples.map(s=>s[k]).sort((a,b)=>a-b);
    stats[k]={median:values[Math.floor(values.length/2)],p95:values[Math.ceil(values.length*.95)-1]};
  }
  report.results.push({type,size,stats,samples});
  writeFileSync(path,JSON.stringify(report,null,2));
  console.log(type,size,stats);
}
async function measure(page,graph,elapsed){
  return page.evaluate(async({graph,elapsed})=>{
    const $=s=>document.querySelector(s),now=()=>performance.now(),frame=()=>new Promise(r=>requestAnimationFrame(r));
    let start=now();
    if(graph)$('[data-action=graph]').click();
    const target=graph?'.graph-stage button':'#review-rows article';
    while(!$(target)){if(now()-start>15000)throw Error('render timeout '+document.body.innerText.slice(-180));await frame();}
    await frame();await frame();
    const first=now()-start+elapsed;
    const input=$(graph?'.connections.wide input[type=search]':'#review-query');
    const filter=async text=>{
      const t=now();
      input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));
      await frame();await frame();
      return now()-t;
    };
    const filterMs=await filter('Tool 9');
    if(!$(target))throw Error('filter empty');
    await filter('Tool');
    const list=$(graph?'.graph-stage':'#review-rows');
    const action=now();
    if(graph)$(target).click();else $(target+' input').click();
    await frame();await frame();
    const actionMs=now()-action;
    if(graph)await filter('Tool');
    const distance=list.scrollHeight-list.clientHeight;
    if(distance<=0)throw Error('no scrolling');
    const t=now();let frames=0;
    do{list.scrollTop=distance*(now()-t)/500;await frame();frames++;}while(now()-t<500);
    const fps=1000*frames/(now()-t);
    if(graph){
      $('.connections.wide [data-close]').click();
      while($('.connections.wide'))await frame();
    }
    return Object.fromEntries(Object.entries({firstMs:first,filterMs,actionMs,fps,heapMiB:performance.memory.usedJSHeapSize/1048576}).map(([k,v])=>[k,+v.toFixed(1)]));
  },{graph,elapsed});
}
try{
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const root='chrome-extension://'+new URL(worker.url()).host;
  const popup=await ctx.newPage();
  await popup.goto(root+'/popup.html');
  await popup.locator('.collector-trigger').waitFor();
  for(const n of [1000,10000,30000]){
    const ws=emptyWorkspace(),org=ws.organizations[0];
    org.tags=[{id:'tag',name:'Notas'}];
    org.spaces=Array.from({length:5},(_,i)=>({id:'s'+i,name:'Space '+i,collections:[]}));
    const groups=Array.from({length:177},(_,i)=>{
      const c={id:'c'+i,name:'Collection '+i,links:[]};org.spaces[i%5].collections.push(c);return c;
    });
    for(let i=0;i<n;i++)groups[i%177].links.push({id:'l'+i,title:'Tool '+i,url:'https://tools.example/'+i,tagIds:['tag'],references:[{kind:'page',url:'https://source.example/'+(i%100),at:'2025-01-01T00:00:00Z'}]});
    await popup.evaluate(ws=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('enlaces-local');
      req.onsuccess=()=>{const db=req.result,tx=db.transaction('library','readwrite');tx.objectStore('library').put(ws,'main');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);};
    }),ws);
    const page=await ctx.newPage();await page.goto(root+'/index.html#org/biblioteca-personal/collection/c0');
    await page.locator('.nav-link[data-action=graph]').waitFor({state:'attached'});
    const samples=[];
    for(let i=0;i<repeats;i++)samples.push(await measure(page,true,0));
    record('graph',n,samples);await page.close();
  }
  const page=await ctx.newPage();
  await page.route('https://bench.example/**',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
  await page.goto('https://bench.example/');
  for(const n of [100,1000,10000]){
    await page.evaluate(n=>{
      const f=document.createDocumentFragment();
      for(let i=0;i<n;i++){const a=document.createElement('a');a.href='https://new.example/'+i;a.textContent='Tool '+i;f.append(a);}
      document.body.replaceChildren(f);
    },n);
    const samples=[];
    for(let i=0;i<repeats;i++){
      await page.bringToFront();
      const next=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/collector.html')),start=performance.now();
      await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:open'}));
      const view=await next;await view.waitForLoadState('domcontentloaded');
      samples.push(await measure(view,false,performance.now()-start));await view.evaluate(()=>chrome.runtime.sendMessage({type:'collector:close',token:location.hash.slice(1)})).catch(()=>{});
    }
    record('collector',n,samples);
  }
  assert.equal(report.results.length,6);
}finally{await ctx.close();}
