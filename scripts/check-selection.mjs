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

  await page.route('https://reddit.com/**',route=>route.fulfill({contentType:'text/html',body:'<div><a href="https://alpha.example">Alpha</a> and https://beta.example</div><a href="https://outside.example">Outside</a>'}));
  await page.goto('https://reddit.com/test');
  async function open(selector,path){
    await page.evaluate(s=>getSelection().selectAllChildren(document.querySelector(s)),selector);
    const frame=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/'+path+'.html'));
    await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:open'}));
    const f=await frame;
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
  await f.locator('[data-overlay-close]').click();
  await page.waitForSelector('#organum-capture-host',{state:'detached'});
  f=await open('div','collector');
  await f.locator('[data-destination]').filter({hasText:'Prueba'}).click();
  assert.equal(await f.locator('.links input:disabled').count(),2);
  assert.match(await f.locator('.existing').first().innerText(),/Ya está en esta colección/);
  assert.ok(await f.locator('#overlay-submit').isDisabled());
  await f.locator('#picker-new').click();
  assert.equal(await f.locator('.links input:enabled').count(),2);
  await f.locator('.links input').first().check();
  assert.ok(await f.locator('#overlay-submit').isEnabled());
  await f.locator('[data-overlay-close]').click();
  await page.waitForSelector('#organum-capture-host',{state:'detached'});
  f=await open('a','capture-overlay');
  await f.locator('#keep').check();
  await f.locator('.location-note').click();
    assert.match(await f.locator('.saved-places').innerText(),/Prueba/);
    await f.locator('.saved-places button').press('Escape');
    await f.locator('.location-note:focus').waitFor();
  await page.screenshot({path:'.tmp/selection.png'});
  console.log(await f.locator('#overlay-submit').innerText());
  await f.locator('[data-destination]').last().click();
  assert.match(await f.locator('#overlay-submit').innerText(),/Guardar copia/);
  await f.locator('#overlay-submit').click();
  await f.locator('#undo-save').waitFor();
  const refs=await popup.evaluate(()=>new Promise(resolve=>{
    const db=indexedDB.open('enlaces-local');
    db.onsuccess=()=>{
      const read=db.result.transaction('library').objectStore('library').get('main');
      read.onsuccess=()=>resolve(read.result.organizations[0].spaces.flatMap(s=>s.collections).flatMap(c=>c.links).flatMap(l=>l.references||[]));
    };
  }));
  assert.deepEqual(refs.map(r=>r.url),['https://reddit.com/test']);
  await f.locator('[data-overlay-close]').click();
  await page.waitForSelector('#organum-capture-host',{state:'detached'});
  await page.evaluate(()=>getSelection().removeAllRanges());
  const empty=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/collector.html'));
  await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:open'}));
  const emptyFrame=await empty;
  await emptyFrame.locator('[role=alert]').waitFor();
  assert.match(await emptyFrame.locator('[role=alert]').innerText(),/Selecciona texto/);
  assert.deepEqual(errors,[]);
} finally {await context.close()}
