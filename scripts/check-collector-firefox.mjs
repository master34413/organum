import {firefox} from 'playwright-core';
import {connect,findFreeTcpPort} from '../node_modules/web-ext/lib/firefox/remote.js';
import {mkdtempSync,cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

// Playwright does not expose moz-extension tabs. Run the UI assertions inside
// the temporary test copy and read their pass/fail title through web-ext.
mkdirSync('.tmp',{recursive:true});
const dir=mkdtempSync(resolve('.tmp/firefox-review-'));
const extension=resolve(dir,'build');
cpSync(resolve('dist-extension-firefox'),extension,{recursive:true});
const manifest=JSON.parse(readFileSync(extension+'/manifest.json'));
manifest.host_permissions=['https://reddit.com/*','https://x.com/*'];
manifest.background.scripts.push('test-start.js');
writeFileSync(extension+'/manifest.json',JSON.stringify(manifest));
writeFileSync(extension+'/test-start.js',"browser.tabs.create({url:browser.runtime.getURL('popup.html'),active:false});");
for(const name of ['popup','collector','index']){
  const file=extension+'/'+name+'.html';
  writeFileSync(file,readFileSync(file,'utf8').replace('</body>','<script src="test-view.js"></script></body>'));
}
async function fixture(){
  const $=s=>document.querySelector(s);
  async function wait(s){
    for(let i=0;i<120;i++){
      if($(s))return $(s);
      await new Promise(r=>setTimeout(r,50));
    }
    throw Error('Missing '+s+' '+document.body.innerText.slice(0,140));
  }
  try{
    if(location.pathname==='/popup.html'){
      browser.runtime.onMessage.addListener(m=>{if(m.qa==='QA library')browser.tabs.create({url:browser.runtime.getURL('index.html')+'#org/biblioteca-personal/all'});else if(m.qa)document.title=m.qa;});
      await wait('.collector-trigger');
      localStorage.setItem('organum-language','es');
      document.title='QA ready';
      await browser.storage.local.set({'organum:theme':'light','organum-language':'es'});
      browser.tabs.onUpdated.addListener(async(id,change,tab)=>{
        if(change.status==='complete' && tab.url?.startsWith('https://x.com/')){
          await browser.storage.local.set({'organum:theme':'dark','organum-language':'en'});
          await browser.windows.update(tab.windowId,{focused:true});
          await browser.runtime.sendMessage({type:'collector:open'});
        }
      });
      const response=await browser.runtime.sendMessage({type:'collector:open'});
      if(response.message)throw Error(response.message);
    }else if(location.pathname==='/collector.html'){
      await wait('.links label');
      if(document.querySelectorAll('.links input:checked').length!==3)throw Error('Unexpected selection');
      $('#keep').click();
      $('#picker-new').click();
      $('#picker-create input[type=text]').value='Herramientas para notas';
      $('#overlay-submit').click();
      await wait('#view');
      await browser.runtime.sendMessage({qa:'QA complete'});
    }
  }catch(e){document.title='QA error '+e.message;await browser.runtime.sendMessage({qa:document.title});}
}
writeFileSync(extension+'/test-view.js','('+fixture.toString()+')()');
const port=await findFreeTcpPort();
const context=await firefox.launchPersistentContext(resolve(dir,'profile'),{
  headless:true,locale:'es-ES',args:['-start-debugger-server',String(port)],
  firefoxUserPrefs:{'devtools.debugger.remote-enabled':true,'devtools.debugger.force-local':true,
    'devtools.debugger.prompt-connection':false,'intl.locale.requested':'es-ES'}
});
let client;
try{
  mkdirSync('test/patch',{recursive:true});
  const source=context.pages()[0];
  await source.route(/^https:/,route=>{
    const links=['Notebook Navigator','Lucide','Excalidraw'].map((name,i)=>'<a href="https://tools.example/'+i+'">'+name+'</a>');
    return route.fulfill({contentType:'text/html',body:route.request().url().startsWith('https://reddit.com')?
      '<shreddit-comment permalink="/r/example/comments/abc/tools/def/">'+links.join(' ')+'</shreddit-comment>':
      '<article><a href="/i/status/789"><time>now</time></a>'+links[0]+'</article>'});
  });
  await source.goto('https://reddit.com/');
  await source.evaluate(()=>getSelection().selectAllChildren(document.querySelector('shreddit-comment')));
  client=await connect(port);
  await client.installTemporaryAddon(extension,false);
  async function check(title){
    let titles;
    for(let i=0;i<120;i++){
      const {tabs}=await client.client.request('listTabs');
      titles=tabs.map(t=>t.title);
      assert.ok(!titles.some(t=>t.startsWith('QA error')),JSON.stringify(titles));
      if(titles.includes(title)){console.log(title);return;}
      await new Promise(r=>setTimeout(r,100));
    }
    throw Error(JSON.stringify(titles));
  }
  await check('QA complete');
  // Reload with the distributed permission list. Only instrument the temporary UI.
  delete manifest.host_permissions;
  manifest.browser_specific_settings.gecko.id='no-host-test@organum.example';
  writeFileSync(extension+'/manifest.json',JSON.stringify(manifest));
  async function withoutGrant(){
    if(location.pathname==='/popup.html'){
      const {origins}=await browser.permissions.getAll();
      if(origins.length){document.title='QA error grant retained '+JSON.stringify(origins);return;}
      await browser.runtime.sendMessage({type:'collector:open'});
    }else if(location.pathname==='/collector.html'){
      for(let i=0;i<80;i++){
        if(document.body.innerText.includes('Página restringida')){document.title='QA restricted';return;}
        await new Promise(r=>setTimeout(r,50));
      }
      document.title='QA error '+document.body.innerText.slice(0,100);
    }
  }
  writeFileSync(extension+'/test-view.js','('+withoutGrant.toString()+')()');
  await source.goto('https://permission.example/');
  await source.bringToFront();
  await client.installTemporaryAddon(extension,false);
  await check('QA restricted');
}finally{client?.disconnect();await context.close();}
