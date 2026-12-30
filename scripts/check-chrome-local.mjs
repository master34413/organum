import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdtempSync,mkdirSync } from 'node:fs';
mkdirSync('.tmp',{recursive:true});
const profile=mkdtempSync(resolve('.tmp/google-chrome-'));
const path=resolve(process.argv[2]||'dist-extension');
const ctx=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,ignoreDefaultArgs:['--disable-extensions'],
  args:['--enable-unsafe-extension-debugging']});
try {
  console.log('Google Chrome',ctx.browser().version());
  const cdp=await ctx.browser().newBrowserCDPSession();
  const worker=ctx.serviceWorkers().find(w=>w.url().endsWith("/background.js"));
  const id=worker?new URL(worker.url()).host:(await cdp.send('Extensions.loadUnpacked',{path})).id;
  console.log(id);
  await new Promise(resolve=>setTimeout(resolve,1500));
  console.log(ctx.serviceWorkers().map(w=>w.url()));
  const page=await ctx.newPage();
  await page.goto('chrome-extension://'+id+'/popup.html');
  await page.locator('.collector-trigger').waitFor({timeout:5000});
  console.log(await page.evaluate(async()=>({version:chrome.runtime.getManifest().version,permissions:await chrome.permissions.getAll()})));
  await page.goto('chrome-extension://'+id+'/index.html');
  await page.locator('.welcome [value=skip]').click({timeout:6000});
  await page.locator('.nav-link').first().waitFor({timeout:6000});
  if(await page.locator('[data-action=graph]').count())throw Error('Unexpected graph entry');
  console.log('Popup and library opened without graph');
  const popup=await ctx.newPage();
  await popup.goto('chrome-extension://'+id+'/popup.html');
  await popup.evaluate(()=>localStorage.setItem('organum-language','es'));
  for(const address of ['chrome://version/','https://permission.example/']){
    const target=await ctx.newPage();
    await target.route('https://permission.example/**',r=>r.fulfill({contentType:'text/html',body:'<a href="https://test.example">test</a>'}));
    await target.goto(address);
    await target.bringToFront();
    const next=ctx.waitForEvent('page');
    await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:open'}));
    const review=await next;
    await review.getByText('Página restringida').waitFor({timeout:5000});
    console.log(address,'restricted without toolbar gesture');
    await review.screenshot({path:'test/patch/restricted.png'});
    await review.close();await target.close();
  }
} finally {await ctx.close();}
