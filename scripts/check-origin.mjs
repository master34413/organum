import {address,fixture} from './x-fixture.mjs';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
mkdirSync('.tmp',{recursive:true});
const dir=mkdtempSync(resolve('.tmp/extension-review-'));
const extension=resolve(dir,'build');
cpSync(resolve('dist-extension'),extension,{recursive:true});
// Test-only host access substitutes for clicking a toolbar action in a headless browser.
const manifest=JSON.parse(readFileSync(extension+'/manifest.json'));
manifest.host_permissions=['https://reddit.com/*','https://x.com/*'];
writeFileSync(extension+'/manifest.json',JSON.stringify(manifest));
const context=await chromium.launchPersistentContext(dir+'/profile',{channel:'chrome',ignoreDefaultArgs:['--disable-extensions'],headless:true,locale:'es-ES',
  args:['--enable-unsafe-extension-debugging']});
context.setDefaultTimeout(6500);
const errors=[];
context.on('console',m=>{if(m.type()==='error')console.log(m.text());});
context.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);}));
try {
  const cdp=await context.browser().newBrowserCDPSession();
  await cdp.send('Extensions.loadUnpacked',{path:extension});
  console.log(context.browser().version());
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const root='chrome-extension://'+new URL(worker.url()).host;
  const popup=await context.newPage();
  await popup.goto(root+'/popup.html');
  await popup.evaluate(()=>localStorage.setItem('organum-language','es'));
  await popup.reload();
  await popup.getByText('Guardar selección',{exact:true}).waitFor();
  await popup.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('enlaces-local');
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('library','readwrite'),store=tx.objectStore('library');
      const read=store.get('main');
      read.onsuccess=()=>{
        const ws=read.result;
        ws.organizations[0].spaces[0].name='Investigación';
        store.put(ws,'main');
      };
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onabort=()=>reject(tx.error);
    };
  }));
  const page=await context.newPage();

  await page.route('https://reddit.com/**',route=>route.fulfill({contentType:'text/html',body:'<shreddit-comment permalink="/r/example/comments/abc/tools/def/"><div><a href="https://alpha.example">Alpha</a> and https://beta.example</div></shreddit-comment><a href="https://outside.example">Outside</a>'}));
  await page.goto('https://reddit.com/test');
  async function open(selector,path){
    await page.evaluate(s=>getSelection().selectAllChildren(document.querySelector(s)),selector);
    const frame=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/'+path+'.html'));
    await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:open'}));
    const f=await frame;
    await f.locator('#picker-new').waitFor();
  await f.locator('#keep').check();
  assert.ok(await f.locator('#keep').isChecked());
  await f.locator('#picker-new').waitFor();
    return f;
  }
  let f=await open('div','collector');
  assert.equal(await f.locator('.links label').count(),2);
  await page.screenshot({path:'.tmp/multi.png'});
  await f.locator('#picker-new').click();
  await f.locator('#picker-create input[type=text]').fill('Prueba');
  await f.locator('#overlay-submit').click();
  await f.locator('#view').waitFor();

  const opened=context.waitForEvent('page');
  await f.locator('#view').click();
  const app=await opened;
  await app.locator('.origin-hint').first().click();
  const drawer=app.locator('dialog.drawer');
  assert.equal(await app.locator('[data-action=graph],[data-map]').count(),0);
  await drawer.screenshot({path:'.tmp/detail.png'});
  await drawer.locator('.related-open').click();
  await app.setViewportSize({width:360,height:600});
  await drawer.locator('.related-links button').first().click();
  await app.keyboard.press('Escape');
  await drawer.locator('.related-links button:focus').waitFor();
  await app.keyboard.press('Escape');
  await drawer.locator('.related-open:focus').waitFor();
  assert.deepEqual(errors,[]);
}finally{await context.close()}
