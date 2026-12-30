import {chromium,firefox} from 'playwright-core';
import {mkdtempSync,cpSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {connect,findFreeTcpPort} from '../node_modules/web-ext/lib/firefox/remote.js';
import assert from 'node:assert/strict';
import {emptyWorkspace} from '../src/organizations.js';
const stage=readFileSync('.tmp/upgrade-dir.txt','utf8');
const tmp=mkdtempSync(resolve('.tmp/upgrade-'));
const workspace=emptyWorkspace();
workspace.organizations[0].spaces[0].collections[0].links.push({id:'old-capture',title:'Synthetic legacy item',url:'https://old.example/',createdAt:'2024-01-02T00:00:00Z',dateSource:'captured'});
const version=JSON.parse(readFileSync('package.json')).version;
const report={};
async function testData(seed){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('enlaces-local',2);
    req.onupgradeneeded=()=>{req.result.createObjectStore('library');req.result.createObjectStore('captureRequests');};
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result, tx=db.transaction('library',seed?'readwrite':'readonly'), store=tx.objectStore('library');
      if(seed)store.put(seed,'main');
      const get=store.get('main');
      tx.oncomplete=()=>{db.close();resolve(get.result?.organizations[0].spaces[0].collections[0].links[0]);};
      tx.onabort=()=>reject(tx.error);
    };
  });
}
const path=resolve(tmp,'chrome');
cpSync(resolve(stage,'chrome-old'),path,{recursive:true});
const ctx=await chromium.launchPersistentContext(resolve(tmp,'chrome-profile'),{channel:'chrome',headless:true,
  ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path});
  const page=await ctx.newPage(),url='chrome-extension://'+id+'/popup.html';
  await page.goto(url);
  assert.equal(await page.evaluate(()=>chrome.runtime.getManifest().version),'1.22.0');
  const old=await page.evaluate(testData,workspace);
  await page.close();
  cpSync(resolve(stage,'chrome-new'),path,{recursive:true});
  const reload=await cdp.send('Extensions.loadUnpacked',{path});
  assert.equal(reload.id,id);
  const updated=await ctx.newPage();await updated.goto(url);
  assert.equal(await updated.evaluate(()=>chrome.runtime.getManifest().version),version);
  assert.deepEqual(await updated.evaluate(testData,null),old);
  await updated.goto('chrome-extension://'+id+'/index.html');
  await updated.getByText('Synthetic legacy item').first().waitFor({timeout:6000});
  assert.match(await updated.locator('body').innerText(),/Synthetic legacy item/);
  report.chrome={browser:ctx.browser().version(),from:'1.22.0',to:version,recordPreserved:true};
  console.log(report.chrome);
}finally{await ctx.close();}
const port=await findFreeTcpPort();
const ff=await firefox.launchPersistentContext(resolve(tmp,'firefox-profile'),{
  headless:true,args:['-start-debugger-server',String(port)],
  firefoxUserPrefs:{'devtools.debugger.remote-enabled':true,'devtools.debugger.force-local':true,'devtools.debugger.prompt-connection':false}
});
let client;
try{
  client=await connect(port);
  const extensionId=JSON.parse(readFileSync('dist-extension-firefox/manifest.json')).browser_specific_settings.gecko.id;
  async function testCopy(phase,seed){
    const build=resolve(tmp,phase);
    cpSync(resolve(stage,seed?'firefox-old':'firefox-new'),build,{recursive:true});
    const mf=JSON.parse(readFileSync(build+'/manifest.json'));
    mf.background.scripts.push('check.js');
    writeFileSync(build+'/manifest.json',JSON.stringify(mf));
    writeFileSync(build+'/check.js',"browser.tabs.create({url:browser.runtime.getURL('check.html')})");
    writeFileSync(build+'/check.html','<!doctype html><title>waiting</title><script src="data.js"></script>');
    writeFileSync(build+'/data.js','('+testData.toString()+')('+JSON.stringify(seed)+').then(link=>document.title=link?.id==="old-capture"&&!link.references?"'+phase+'":"failed")');
    await client.installTemporaryAddon(build,false);
    for(let i=0;i<60;i++){
      const {tabs}=await client.client.request('listTabs');
      if(tabs.some(t=>t.title===phase))return;
      await new Promise(r=>setTimeout(r,100));
    }
    throw Error('No verification for '+phase);
  }
  await testCopy('seed',workspace);
  await client.installTemporaryAddon(resolve('release/organum-firefox-'+version+'-unsigned.xpi'),false);
  const installed=await client.getInstalledAddon(extensionId);
  console.log('XPI',installed.name,installed.id,installed.version,installed.temporarilyInstalled);
  assert.equal(installed.id,extensionId);
  assert.equal(installed.temporarilyInstalled,true);
  await testCopy('verified',null);
  report.firefox={browser:ff.browser().version(),from:'1.22.0',to:version,temporaryXpi:true,recordPreserved:true};
  console.log(report.firefox);
  writeFileSync('test/patch/update.json',JSON.stringify(report,null,2));
}finally{client?.disconnect();await ff.close();}
