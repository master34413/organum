// Render old and new packaged library assets offline in both engines.
import {chromium,firefox} from 'playwright-core';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {emptyWorkspace} from '../src/organizations.js';
import {parseImport,planWorkspaceImport} from '../src/imports.js';

const release=!!process.env.CHECK_RELEASE;
const stage=release?'':readFileSync('.tmp/upgrade-dir.txt','utf8');
const out=release?'.tmp/origin-release':'test/patch';
mkdirSync(out,{recursive:true});
const ws=planWorkspaceImport(emptyWorkspace(),parseImport(readFileSync('test/organum-synthetic.json','utf8'))).next;
const org=ws.organizations[0],space=org.spaces[1],c=space.collections.find(c=>c.links.length);
const base=c.links[0];
c.links=Array.from({length:6},(_,i)=>{
  const link={...base,id:'sample-'+i,title:'Resource '+i,url:'https://t.co/sample'+i,tagIds:i<3?[]:base.tagIds};
  if(i%3===0)delete link.references;
  else link.references=base.references.slice().reverse().slice(0,i%3);
  return link;
});
for(const [name,engine] of [['chrome',chromium],['firefox',firefox]]){
  const b=await engine.launch(name==='chrome'?{channel:'chrome'}:{});
  try{
    for(const version of (release?['new']:['old','new']))for(const theme of ['light','dark']){
      const root=release?resolve(name==='chrome'?'dist-extension':'dist-extension-firefox'):resolve(stage,name+'-'+version);
      const p=await b.newPage({viewport:{width:1300,height:850}});
      p.setDefaultTimeout(5000);
      await p.route('**/*',r=>{
        const url=new URL(r.request().url()),file=resolve(root,'.'+url.pathname);
        if(url.hostname!=='localhost'||!file.startsWith(root+sep))return r.abort();
        try{return r.fulfill({body:readFileSync(file),contentType:({'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.svg':'image/svg+xml'})[extname(file)]||'image/png'});}
        catch{return r.abort();}
      });
      if(release)await p.addInitScript(()=>{delete Navigator.prototype.serviceWorker;});
      p.on('pageerror',e=>{throw e;});
      p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160));});
      await p.route('http://localhost/seed',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Synthetic</title>'}));
      await p.goto('http://localhost/seed');
      await p.evaluate(({theme,ws})=>new Promise((ok,fail)=>{
        localStorage.setItem('enlaces:theme',theme);
        localStorage.setItem('organum-language',theme==='light'?'es':'en');
        const req=indexedDB.open('enlaces-local',2);
        req.onupgradeneeded=()=>{req.result.createObjectStore('library');req.result.createObjectStore('captureRequests');};
        req.onsuccess=()=>{
          const tx=req.result.transaction('library','readwrite');
          tx.objectStore('library').put(ws,'main');tx.oncomplete=()=>ok();tx.onabort=()=>fail(tx.error);
        };
      }),{theme,ws});

      const orgURL='http://localhost/index.html#org/'+org.id;
      await p.goto(orgURL+'/space/'+space.id);
      await p.locator('.card-link-row').first().waitFor();
      await p.locator('.card-link-row').nth(1).hover();
      await p.screenshot({path:out+'/'+name+'-'+version+'-'+theme+'-space.png'});
      if(version==='new'){
        for(const mode of [0,1,2]){
          await p.locator('[data-action=space-view][data-id="'+mode+'"]').click();
          const hints=p.locator('.collections .origin-hint');
          const geometry=await hints.evaluateAll(els=>els.map(h=>{
            const row=h.closest('.card-link-row,.row-entry');
            const d=row.querySelector('.domain,.row-domain').getBoundingClientRect(),r=h.getBoundingClientRect();
            return [row.offsetHeight,Math.abs(d.y+d.height/2-r.y-r.height/2),getComputedStyle(h).borderTopWidth];
          }));
          console.log(name,theme,mode,geometry.length,geometry[0]);
          assert.ok(geometry.length>=6);
          assert.ok(geometry.every(([h,dy,line])=>h<66&&dy<=2&&line==='0px'),JSON.stringify(geometry));
          await hints.nth(2).click();
          assert.equal(await p.locator('.drawer article').count(),2);
          if(release){
            assert.equal(await p.locator('[data-map],[data-action=graph]').count(),0);
            assert.doesNotMatch(await p.locator('.drawer').innerText(),/@i ·/);
          }
          await p.keyboard.press('Escape');
        }
        await p.goto(orgURL+'/collection/'+c.id);
        for(const mode of ['cards','list']){
          if(release)assert.equal(await p.locator('[data-action=graph]').count(),0);
          await p.locator('[data-action=set-collection-view][data-id='+mode+']').click();
          await p.locator('.origin-hint').first().waitFor();
          assert.equal(await p.locator('.origin-hint').count(),6);
        }
        await p.goto(orgURL+'/all');
        await p.locator('.origin-hint').first().waitFor();
        assert.equal(await p.locator('[data-action=graph]').count(),0);
      }
      await p.close();
    }
  }finally{await b.close();}
}
