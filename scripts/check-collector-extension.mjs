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
  await popup.getByText('Guardar en lote',{exact:true}).waitFor();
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
  const requests=[];
  await context.route(/^https?:/,route=>{
    const url=route.request().url();
    requests.push(url);
    if(url===address)return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
    const links=['Notebook Navigator','Lucide','Excalidraw'].map((name,i)=>'<a href="https://tools.example/'+i+'">'+name+'</a>');
    return route.fulfill({contentType:'text/html',body:url.startsWith('https://reddit.com')?
      '<shreddit-comment permalink="/r/example/comments/abc/tools/def/">'+links.join(' ')+'</shreddit-comment>':
      '<article><a href="/i/status/789"><time>now</time></a>'+links[0]+'</article>'});
  });
  async function review(){
    return page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/collector.html'));
  }
  async function closeReview(view){
    const confirm=await view.locator('article label:first-child input:checked').count();
    await view.locator('#review-close').click();
    if(confirm)await view.locator('dialog button').last().click();
    await page.locator('#organum-capture-host').waitFor({state:'detached'});
  }
  async function open(url){
    await page.goto(url);await page.bringToFront();
    const next=review();
    await popup.evaluate(()=>(globalThis.browser||chrome).runtime.sendMessage({type:'collector:open'}));
    const view=await next;
    await view.waitForLoadState('domcontentloaded');
    try {await view.locator('#review-query').waitFor();}catch(e){console.log(await view.locator('body').innerText());throw e;}
    assert.equal(await view.locator('article label:first-child input:checked').count(),0);
    assert.equal(await view.locator('#review-keep').isChecked(),(await popup.evaluate(async()=> (await chrome.storage.local.get('organum:keep-origin'))['organum:keep-origin']))===true);
    await view.locator('#review-keep').check();
    await view.locator('#review-all').click();
    return view;
  }
  mkdirSync('test/patch',{recursive:true});
  await popup.evaluate(()=>localStorage.setItem('enlaces:theme','dark'));
  for(const [theme,lang] of [['light','es'],['dark','en']]){
    await popup.evaluate(([theme,lang])=>chrome.storage.local.set({'organum:theme':theme,'organum-language':lang}),[theme,lang]);
    const post=await open(address);
    assert.equal(await post.locator('article').count(),9);
    assert.equal(await post.locator('article label:first-child input:checked').count(),9);
    assert.equal(await post.locator('#as-cards').getAttribute('aria-pressed'),'true');
    assert.equal(await post.locator('#review-name').isVisible(),true);
    await post.locator('#review-keep').uncheck();
    await post.locator('#as-list').click();
    await page.screenshot({path:'test/patch/chrome-'+theme+'-list.png'});
    await post.locator('#as-cards').click();
    await page.screenshot({path:'test/patch/chrome-'+theme+'-cards.png'});
    await post.locator('#review-query').fill('Claude');
    await post.locator('#as-list').click();
    assert.equal(await post.locator('article').count(),2);
    assert.equal(await post.locator('article label:first-child input:checked').count(),2);
    await post.locator('#review-query').fill('');
    assert.equal(await post.locator('article label:first-child input:checked').count(),9);
    await closeReview(post);
  }
  await popup.evaluate(()=>chrome.storage.local.remove(['organum:theme','organum-language']));
  const first=await open('https://reddit.com/');
  assert.equal(await first.locator('article').count(),3);
  assert.match(await first.locator('article').first().innerText(),/Notebook Navigator/);
  await first.locator('#target-new').click();
  await first.locator('#review-save').click();
  assert.equal(await first.locator('#review-name').getAttribute('aria-invalid'),'true');
  assert.ok(await first.locator('#review-name').evaluate(n=>document.activeElement===n));
  await first.locator('#review-name').fill('Herramientas para notas');
  await first.locator('#add-tags').click();
  for(const tag of ['Notas','Diseño']){await first.locator('#review-tags input').fill(tag);await first.locator('#review-tags input').press('Enter');}
  await page.screenshot({path:dir+'/review.png'});
  await page.screenshot({path:'test/patch/collector.png'});
  await page.setViewportSize({width:360,height:640});
  await page.screenshot({path:'test/patch/collector-narrow.png'});
  await first.locator('.narrow-next').click();
  assert.equal(await first.evaluate(()=>document.activeElement.id),'review-org');
  await page.screenshot({path:'test/patch/destination.png'});
  await page.setViewportSize({width:320,height:640});
  await first.locator('#review-keep').focus();
  assert.ok(await first.evaluate(()=>document.querySelector('#review-keep').getBoundingClientRect().bottom <= document.querySelector('#review-save').getBoundingClientRect().top));
  await page.setViewportSize({width:360,height:640});
  assert.equal(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.keyboard.press('Escape');
  assert.equal(await first.evaluate(()=>document.activeElement.id),'review-query');
  await page.setViewportSize({width:1280,height:720});
  await first.locator('#review-save').click();
  await first.locator('#review-receipt:not(:empty)').waitFor();
  console.log(await first.locator('#review-receipt').innerText());
  assert.match(await first.locator('#review-receipt').innerText(),/3 guardados · 3 referencias/);
  await page.screenshot({path:'test/patch/receipt.png'});
  const opened=context.waitForEvent('page');
  await first.getByText('Ver colección',{exact:true}).click();
  const destination=await opened;
  await destination.waitForURL('**/index.html#org/*/collection/*');
  await destination.close();
  await closeReview(first);
  const second=await open('https://x.com/home');
  await second.locator('#target-existing').click();
  await second.locator('article select').selectOption({index:1});
  await second.locator('#review-save').click();
  await second.locator('#review-receipt:not(:empty)').waitFor();
  console.log(await second.locator('#review-receipt').innerText());
  assert.match(await second.locator('#review-receipt').innerText(),/0 guardados · 1 referencia/);
  assert.ok(requests.every(u=>!u.includes('tools.example')));
  await closeReview(second);
  const library=await context.newPage();
  await library.goto(root+'/index.html#org/biblioteca-personal/all');
  const route=library.url();
  const space=await popup.evaluate(()=>new Promise(resolve=>{
    const req=indexedDB.open('enlaces-local');
    req.onsuccess=()=>{
      const get=req.result.transaction('library').objectStore('library').get('main');
      get.onsuccess=()=>resolve(get.result.organizations[0].spaces[0].id);
    };
  }));
  await library.goto(route.replace('/all','/space/'+space));
  const row=library.locator('.card-link-row').first();
  await row.waitFor();
  await row.hover();
  await row.locator('.origin-hint').focus();
  await library.screenshot({path:'test/patch/chrome-space.png'});
  const size=await row.boundingBox();
  assert.ok(size.height<65,JSON.stringify(size));
  await row.locator('[data-action=link-menu]').click();
  await library.keyboard.press('Escape');
  await library.goto(route);
  await library.locator('.origin-hint').first().click();
  const panel=library.locator('dialog.connections[open]');
  await panel.waitFor();
  assert.equal(await panel.locator('article').count(),2);
  await panel.screenshot({path:'test/patch/two-sources.png'});
  assert.equal(await library.locator('[data-map],[data-action=graph]').count(),0);
  assert.equal(await panel.getByText('Abrir comentario').getAttribute('href'),'https://reddit.com/r/example/comments/abc/tools/def/');
  await library.locator('[data-close]').click();
  await library.locator('#search').click();
  await library.locator('#command-origin').selectOption('x.com');
  await library.locator('[data-origins]').first().click();
  assert.equal(await panel.locator('article').count(),2);
  await panel.locator('[data-remove]').last().click();
  await panel.locator('article').last().waitFor();
  await library.waitForFunction(()=>document.querySelectorAll('dialog.connections article').length===1);
  await panel.locator('[data-close]').click();
  await library.keyboard.press('Escape');
  await library.evaluate(()=>localStorage.setItem('organum-language','en'));
  await library.reload();
  await library.locator('.origin-hint').first().waitFor();
  await library.locator('.origin-hint').first().click();
  assert.match(await panel.innerText(),/Where the link was found/);
  assert.equal(await panel.locator('article').count(),1);
  await popup.evaluate(()=>localStorage.setItem('organum-language','es'));
  await library.keyboard.press('Escape');
  await library.locator('[data-action=sidebar-tools]').first().click();
  await library.locator('[data-preview-settings]').click();
  const originSwitch=library.locator('[data-batch-setting]');
  await originSwitch.check();
  await library.waitForFunction(async()=> (await chrome.storage.local.get('organum:keep-origin'))['organum:keep-origin']===true);
  await library.locator('.preview-settings').first().screenshot({path:'test/patch/batch-settings.png'});
  await library.close();
  const before=await snapshot();
  await popup.evaluate(()=>localStorage.setItem('enlaces:theme','light'));
  const canceled=await open('https://reddit.com/');
  await page.screenshot({path:'test/patch/duplicates.png'});
  await closeReview(canceled);
  assert.deepEqual(await snapshot(),before);
  const networkStart=requests.length;
  const privateView=await open('https://reddit.com/');
  await privateView.locator('#review-keep').uncheck();
  await privateView.locator('#target-new').click();
  await privateView.locator('#review-name').fill('Private copy');
  for(const select of await privateView.locator('article select').all())await select.selectOption('copy');
  await privateView.locator('#review-save').click();
  await privateView.locator('.complete').waitFor();
  const saved=await snapshot();
  assert.deepEqual(requests.slice(networkStart),['https://reddit.com/']);
  assert.equal(saved.collections[0].links.length,3);
  assert.doesNotMatch(JSON.stringify(saved.collections[0]),/references|reddit.com/);
  assert.doesNotMatch(JSON.stringify(saved.requests),/reddit.com|x.com|tools.example/);
  await privateView.getByText('Deshacer',{exact:true}).click();
  await privateView.getByText('Cambios deshechos',{exact:true}).waitFor();
  assert.deepEqual((await snapshot()).collections,before.collections);
  await closeReview(privateView);
  const changed=await open('https://reddit.com/');
  await page.goto('https://x.com/home');
  assert.ok(changed.isDetached());
  assert.deepEqual((await snapshot()).collections,before.collections);
  console.log('cancel, no source, undo and navigation passed');
  async function snapshot(){
    return popup.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('enlaces-local');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      });
      const read=request=>new Promise((resolve,reject)=>{
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      });
      const tx=db.transaction(['library','captureRequests']);
      const [ws,requests]=await Promise.all([read(tx.objectStore('library').get('main')),read(tx.objectStore('captureRequests').getAll())]);
      db.close();
      return {collections:ws.organizations[0].spaces[0].collections,requests};
    });
  }

  // A second writer saves one of the chosen URLs before this review commits.
  const partial=await open(address);
  await partial.locator('#target-new').click();
  await partial.locator('#review-name').fill('Partial');
  await popup.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('enlaces-local');
    request.onsuccess=()=>{
      const tx=request.result.transaction('library','readwrite');
      const store=tx.objectStore('library'),read=store.get('main');
      read.onsuccess=()=>{
        const ws=read.result;
        ws.organizations[0].spaces[0].collections[0].links.push({
          id:'concurrent',title:'Other writer',url:'https://github.com/synthetic/repo-0'
        });
        ws.revision++;store.put(ws,'main');
      };
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
    };
  }));
  await partial.locator('#review-save').click();
  await partial.locator('.partial').waitFor();
  assert.equal(await partial.locator('article').count(),1);
  assert.match(await partial.locator('#review-receipt').innerText(),/8 guardados/);
  await partial.locator('article select').selectOption('copy');
  await page.screenshot({path:'test/patch/partial.png'});
  await partial.getByText('Reintentar',{exact:true}).click();
  await partial.locator('.complete').waitFor();
  const links=(await snapshot()).collections.find(c=>c.name==='Partial').links;
  assert.equal(links.length,9);
  assert.equal(new Set(links.map(l=>l.url)).size,9);
  assert.ok(links.every(l=>l.references.length===1));
  assert.doesNotMatch(JSON.stringify(links),/description|somebody/);
  await closeReview(partial);
  const relatedPage=await context.newPage();
  await relatedPage.goto(route);
  await relatedPage.locator('.origin-hint[data-id="'+links.find(link=>link.title==='GEO-SEO Claude').id+'"]').first().click();
  const drawer=relatedPage.locator('dialog.connections[open]');
  await drawer.locator('.related-open').click();
  const siblings=drawer.locator('.related-links button');
  await siblings.first().waitFor();
  assert.equal(await siblings.count(),8);
  assert.equal(await siblings.first().locator('strong').innerText(),'Claude SEO');
  await drawer.screenshot({path:'test/patch/related.png'});
  await siblings.nth(2).click();
  await relatedPage.keyboard.press('Escape');
  assert.equal(await siblings.nth(2).evaluate(el=>el===document.activeElement),true);
  await drawer.locator('[data-back]').click();
  await drawer.locator('.related-open').waitFor();
  await relatedPage.close();
  const beforeCancel=await snapshot();
  // Keep the transient reading state observable in this disposable fixture only.
  await worker.evaluate(()=>{
    const execute=chrome.scripting.executeScript.bind(chrome.scripting);
    chrome.scripting.executeScript=async options=>{
      if(options.args?.length===2)await new Promise(resolve=>setTimeout(resolve,1500));
      return execute(options);
    };
  });
  await page.bringToFront();
  const loading=review();
  await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:open'}));
  const reading=await loading;
  await reading.locator('progress').waitFor();
  await page.screenshot({path:'test/patch/reading.png'});
  await reading.locator('.reading button').click();
  assert.deepEqual((await snapshot()).collections,beforeCancel.collections);
  assert.deepEqual(errors,[]);
} finally {await context.close();}
