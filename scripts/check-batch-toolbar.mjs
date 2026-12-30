import {chromium} from 'playwright-core';
import {mkdtempSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {fixture,address} from './x-fixture.mjs';

const stage=readFileSync('.tmp/upgrade-dir.txt','utf8');
for(const version of ['old','new']){
  const ctx=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/batch-toolbar-')),{
    channel:'chrome',headless:true,locale:'es-ES',ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging']});
  ctx.setDefaultTimeout(6000);
  try{
    const cdp=await ctx.browser().newBrowserCDPSession();
    const {id}=await cdp.send('Extensions.loadUnpacked',{path:resolve(stage,'chrome-'+version)});
    const root='chrome-extension://'+id;
    const page=await ctx.newPage();
    const visited=[];
    await ctx.route(/^https?:/,r=>{
      visited.push(r.request().url());
      return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><title>Fixture</title>'+fixture});
    });
    await page.goto(address);
    const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    assert.deepEqual(await worker.evaluate(async()=> (await chrome.permissions.getAll()).origins),[]);
    const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab',exclude:false},{exclude:true}]});
    await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(t=>t.url===address).targetId});
    assert.ok(await worker.evaluate(async url=>(await chrome.tabs.query({active:true})).some(t=>t.url===url),address));
    let popup=ctx.pages().find(p=>p.url().startsWith(root+'/popup.html'));
    if(!popup){
      console.log('Action granted activeTab. Using popup document for button click.');
      popup=await ctx.newPage();await popup.goto(root+'/popup.html');await page.bringToFront();
    }
    const next=version==='old'?ctx.waitForEvent('page'):page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/collector.html'));
    await popup.locator('.collector-trigger').click();
    const review=await next;
    await review.locator('#review-query').waitFor();
    console.log(version,await review.locator('article').count());
    const shot=version==='old'?review:page;
    await shot.screenshot({path:'test/patch/toolbar-'+version+'.png'});
    if(version==='new'){
      assert.equal(await review.locator('article').count(),9);
      assert.equal(await review.locator('article input:checked').count(),0);
      await review.locator('#review-all').click();
      await review.locator('#review-save').click();
      await review.locator('.complete').waitFor();
      assert.match(await review.locator('.complete').innerText(),/9 guardados · 0 referencias|9 saved · 0 references/);
      await page.screenshot({path:'test/patch/toolbar-receipt.png'});
      await page.keyboard.press('Escape');
      await page.locator('#organum-capture-host').waitFor({state:'detached'});
    }
    assert.ok(visited.every(u=>u===address));
  }finally{await ctx.close();}
}
