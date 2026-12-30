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
manifest.permissions.push('tabs');
manifest.optional_permissions=manifest.optional_permissions.filter(p=>p!=='tabs');
manifest.host_permissions=['https://www.instagram.com/*','https://github.com/*','https://www.youtube.com/*','https://reddit.com/*','https://x.com/*'];
writeFileSync(extension+'/manifest.json',JSON.stringify(manifest));
if(process.env.CHECK_COMMANDS){
  const file=extension+'/background.js';
  writeFileSync(file,`const register=chrome.commands.onCommand.addListener.bind(chrome.commands.onCommand);
    chrome.commands.onCommand.addListener=fn=>{globalThis.testCommand=fn;register(fn)};
`+readFileSync(file,'utf8'));
}
const context=await chromium.launchPersistentContext(dir+'/profile',{channel:'chrome',ignoreDefaultArgs:['--disable-extensions','--hide-scrollbars'],headless:true,locale:'en-US',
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

  const app=await context.newPage();
  await app.goto(root+'/index.html');
  const guide=app.locator('.welcome[open]');
  await guide.waitFor();
  console.log(await guide.innerText());
  assert.equal(await guide.locator('[data-language]').inputValue(),'auto');
  assert.equal(await app.locator('html').getAttribute('lang'),'en');
  for(const [value,expected] of [['es','es'],['en','en'],['auto','en']]){
    await Promise.all([app.waitForEvent('load'),guide.locator('[data-language]').selectOption(value)]);
    await guide.waitFor();
    assert.equal(await app.locator('html').getAttribute('lang'),expected);
    console.log(value,expected);
  }
  await guide.locator('[value=skip]').click();
  await app.getByText('Organize later',{exact:true}).first().waitFor();
  const popup=await context.newPage();
  await popup.goto(root+'/popup.html');
  await popup.getByText('Current tab',{exact:true}).first().waitFor();
  const page=await context.newPage();


  await page.route('https://reddit.com/**',r=>r.fulfill({contentType:'text/html',body:'<ul><li><a href="https://one.example">Uno</a> <a href="https://two.example">Dos</a></li></ul> <a href="https://outside.example">Fuera</a>'}));
  await page.goto('https://reddit.com/comments/demo/post');
  await popup.getByText('Activate collector',{exact:true}).waitFor();
  async function activate(){
    const res=await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:dock'}));
    assert.ok(res?.ok,JSON.stringify(res));
  }
  assert.equal(await worker.evaluate(()=>chrome.action.getPopup({})),'');
  assert.equal(await worker.evaluate(()=>chrome.action.onClicked.hasListeners()),true);

  await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:dock',toolbar:true,en:document.documentElement.lang==='en'}));
  await page.waitForSelector('#organum-visual-dock',{state:'attached'});
  const inspector=await context.newCDPSession(page);
  const initialNodes=(await inspector.send('Accessibility.getFullAXTree')).nodes;
  assert.ok(!initialNodes.some(n=>n.name?.value==='Buscar en la bandeja'),'Reactivation must not open the tray');
  async function control(title){
    const {root}=await inspector.send('DOM.getDocument',{depth:-1,pierce:true});
    function find(node){
      const attrs=node.attributes||[];
      if(node.nodeName==='ASIDE'&&attrs.includes('hidden'))return;
      if(['BUTTON','INPUT','SELECT'].includes(node.nodeName)&&['aria-label','title'].some(key=>attrs.includes(key)&&attrs[attrs.indexOf(key)+1]===title))return node;
      for(const child of [...node.children||[],...node.shadowRoots||[]]){
        const match=find(child);if(match)return match;
      }
    }
    const match=find(root);assert.ok(match,title);
    const {model:{border:b}}=await inspector.send('DOM.getBoxModel',{nodeId:match.nodeId});
    return [(b[0]+b[4])/2,(b[1]+b[5])/2];
  }
  const click=async title=>page.mouse.click(...await control(title));

  await control('Save tabs');
  await control('Pick links');
  await click('Dock settings');
  await control('Customize shortcut');
  await page.keyboard.press('Escape');
  const ready=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/capture-overlay.html'));
  await click('Save current tab');
  const frame=await ready;
  await frame.locator('#picker-new').waitFor();
  console.log(await frame.locator('body').innerText());
  assert.match(await frame.locator('body').innerText(),/Organize later/);
  await frame.locator('#overlay-submit').click();
  await frame.locator('#undo-save').waitFor();
  console.log(await frame.locator('body').innerText());
  assert.deepEqual(errors,[]);
}finally{await context.close()}
