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
const context=await chromium.launchPersistentContext(dir+'/profile',{channel:process.env.ORGANUM_BROWSER || 'chromium',ignoreDefaultArgs:['--disable-extensions','--hide-scrollbars'],headless:true,locale:'es-ES',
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


  await page.route('https://reddit.com/**',r=>r.fulfill({contentType:'text/html',body:'<ul><li><a href="https://one.example">Uno</a> <a href="https://two.example">Dos</a></li></ul> <a href="https://outside.example">Fuera</a>'}));
  await page.goto('https://reddit.com/comments/demo/post');
  await popup.getByText('Activar recolector',{exact:true}).waitFor();
  async function activate(){
    const res=await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:dock'}));
    assert.ok(res?.ok,JSON.stringify(res));
  }
  assert.equal(await worker.evaluate(()=>chrome.action.getPopup({})),'');
  assert.equal(await worker.evaluate(()=>chrome.action.onClicked.hasListeners()),true);
  if(process.env.CHECK_COMMANDS){
    const commands=await worker.evaluate(()=>chrome.commands.getAll());
    console.log(commands);
    for(const id of ['open-collections','save-current-page','select-links'])assert.ok(commands.some(c=>c.name===id));
    const settings=await context.newPage();
    await settings.goto('chrome://extensions/shortcuts');
    await settings.waitForTimeout(600);
    await settings.screenshot({path:'.tmp/rc5-shortcuts.png'});
    await settings.close();
    await page.bringToFront();
    const run=name=>worker.evaluate(async id=>globalThis.testCommand(id,(await chrome.tabs.query({active:true,currentWindow:true}))[0]),name);
    await run('open-collections');
    await page.waitForSelector('#organum-visual-dock',{state:'attached'});
    await run('select-links');
    await page.waitForTimeout(250);
    await page.getByText('Uno').click();
    await page.waitForTimeout(200);
    assert.match(page.url(),/reddit/);
    const ready=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/capture-overlay.html'));
    await run('save-current-page');
    const frame=await ready;
    await frame.locator('#picker-new').waitFor();
    assert.equal(await page.locator('#organum-visual-dock').count(),1);
    await context.close();process.exit(0);
  }
  await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:dock',toolbar:true}));
  await page.waitForSelector('#organum-visual-dock',{state:'attached'});
  await popup.evaluate(()=>chrome.runtime.sendMessage({type:'collector:dock',toolbar:true}));
  await activate();
  assert.equal(await page.locator('#organum-visual-dock').count(),1);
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
  // Observe the actual label in the closed shadow root, including pointer moves over SVGs.
  await page.mouse.move(...await control('Guardar pestaña actual'),{steps:10});
  await page.waitForTimeout(350);
  const tree=await inspector.send('DOM.getDocument',{depth:-1,pierce:true});
  function findTip(n){
    if(n.attributes?.includes('tip'))return n;
    for(const child of [...n.children||[],...n.shadowRoots||[]]){
      const tip=findTip(child);if(tip)return tip;
    }
  }
  const tip=findTip(tree.root);
  assert.ok(tip&&!tip.attributes.includes('hidden'));
  assert.equal(tip.children[0].nodeValue,'Guardar pestaña actual');
  await page.mouse.move(10,10);
  const examples=[
    ['www.youtube.com','Pepe Toño Macías · Detrás del doblaje'],
    ['www.youtube.com','Amelie Lens – The Sphere (Extended Mix)'],
    ['github.com','Notebook Navigator · Documentación y configuración de Obsidian'],
    ['x.com','Peiheng Li en X · Herramientas para SEO'],
    ['www.instagram.com','Instagram'],
    ['reddit.com','Organum · Gestores de marcadores'],
    ['github.com','Jakeschincariol/replica-skill'],
    ['www.youtube.com','Eternity'],
    ['reddit.com','Productividad y software libre'],
    ['github.com','emilkowalski/skills'],
    ['www.instagram.com','Fotografía de viajes']
  ];
  const demoTabs=[];
  for(let i=0;i<11;i++){
    const extra=await context.newPage();
    const [domain,name]=examples[i];
    await extra.route('https://'+domain+'/**',r=>r.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><title>'+name+'</title>'}));
    await extra.goto('https://'+domain+'/ejemplo/'+i);
    demoTabs.push(extra);
  }
  await page.bringToFront();
  const gripStart=await control('Mover barra');
  await page.mouse.move(...gripStart);await page.mouse.down();
  await page.mouse.move(650,50);await page.keyboard.press('Escape');await page.mouse.up();
  await page.waitForTimeout(280);
  assert.deepEqual(await control('Mover barra'),gripStart);
  await click('Guardar pestañas');
  await page.waitForFunction(()=>document.activeElement.id==='organum-visual-dock');
  await page.waitForTimeout(120);
  await page.waitForTimeout(220);
  await page.screenshot({path:'.tmp/pestanas-b.png'});
  await click('Seleccionar todo');
  const checkedTabs=async()=> (await inspector.send('Accessibility.getFullAXTree')).nodes.filter(n=>n.role?.value==='checkbox'&&n.properties.some(p=>p.name==='checked'&&p.value.value==='true')).length;
  assert.equal(await checkedTabs(),12);
  await click('Desmarcar todo');
  assert.equal(await checkedTabs(),0);
  const [cx,cy]=await control('https://www.youtube.com/ejemplo/0');
  await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx,cy+84);
  assert.equal(await checkedTabs(),3);
  await page.keyboard.press('Escape');await page.mouse.up();
  assert.equal(await checkedTabs(),0);
  await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx,cy+84);await page.mouse.up();
  assert.equal(await checkedTabs(),3);
  await click('Seleccionar todo');await click('Desmarcar todo');
  await page.keyboard.press('Escape');
  const focused=(await inspector.send('Accessibility.getFullAXTree')).nodes.find(n=>n.role?.value==='button'&&n.properties.some(p=>p.name==='focused'&&p.value.value));
  assert.equal(focused?.name?.value,'Guardar pestañas');
  await click('Guardar pestañas');await page.waitForTimeout(300);
  await click('Buscar pestañas');
  await page.keyboard.type('ejemplo');
  await click('Seleccionar visibles');
  assert.equal(await checkedTabs(),11);
  await click('Desmarcar visibles');
  assert.equal(await checkedTabs(),0);
  await click('Buscar pestañas');
  for(const extra of demoTabs){
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
  }
  async function detached(frame){
    if(!frame.isDetached())await page.waitForEvent('framedetached',{predicate:item=>item===frame,timeout:5000});
    assert.ok(frame.isDetached());
  }
  async function quickTest(n,kind){
    const ready=page.waitForEvent('framenavigated',frame=>frame.url().startsWith(root+'/collector.html'));
    const viaPicker=n===2&&process.env.CHECK_PICKER;
    await click(viaPicker?'Elegir colección':'Organizar después');
    const frame=await ready;
    if(viaPicker){
      await frame.locator('[data-destination]').filter({hasText:'Organizar después'}).click({position:{x:15,y:12}});
      await frame.locator('#overlay-submit').click();
      await frame.getByText('Ver tarjeta',{exact:true}).waitFor({timeout:4000});
    }
    await frame.locator('#view,[role=alert]').first().waitFor();
    assert.match(await frame.locator('body').innerText(),new RegExp('Se guardaron '+n+' enlaces'));
    await page.screenshot({path:'.tmp/quick-'+n+'.png'});
    if(process.env.CHECK_CARD!==String(n)){
      await frame.locator('#undo').click();
      await detached(frame);
      return;
    }
    const opened=context.waitForEvent('page');
    await frame.locator('#view').click();
    const lib=await opened;
    await lib.waitForLoadState();
    await lib.locator('.quick-detail[open]').waitFor({timeout:4000});
    await lib.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
    await lib.screenshot({path:'.tmp/later-'+n+'.png'});
    assert.equal(await lib.locator('.quick-items label').count(),n);
    assert.equal(await lib.locator('#quick-title').innerText(),kind);
    await lib.locator('.quick-items input').first().check();
    await lib.locator('.quick-detail footer button').click();
    await lib.locator('.organizer-dialog:not(.quick-detail)[open]').waitFor();
    await lib.keyboard.press('Escape');
    await lib.locator('[data-org-action=list]').click();
    await lib.locator('.quick-batch button').first().click();
    await lib.locator('.quick-detail[open]').waitFor();
    await lib.close();await page.bringToFront();
    assert.ok(frame.isDetached());
    return true;
  }
  await page.screenshot({path:'.tmp/eleven.png'});
  if(await quickTest(11,'Pestañas')){await context.close();process.exit(0);}
  for(const width of [1280,320]){
    await page.setViewportSize({width,height:720});
    await control('Elegir colección');
    const ready=page.waitForEvent('framenavigated',frame=>frame.url().startsWith(root+'/collector.html'));
    await click('Elegir colección');
    const dest=await ready;
    await dest.getByText('Guardar 11 pestañas').waitFor();
    await dest.waitForFunction(()=>innerHeight<410);
    await page.screenshot({path:'.tmp/a2-'+width+'.png'});
    assert.equal(await dest.locator('[data-destination]').count(),2);
    assert.equal(await dest.locator('.links label:visible').count(),0);
    assert.deepEqual(await dest.evaluate(()=>[document.documentElement,...document.querySelectorAll('#overlay-root,#overlay-form,#compact-collections')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id)),[]);
    await dest.locator('#dock-back').click();
    for(let i=0;i<60&&!dest.isDetached();i++)await page.waitForTimeout(16);
    assert.ok(dest.isDetached());
    assert.equal(await page.evaluate(()=>document.activeElement.id),'organum-visual-dock');
  }
  await page.setViewportSize({width:1280,height:720});
  await page.keyboard.press('Escape');
  for(const extra of demoTabs)await extra.close();
  await page.bringToFront();
  await click('Marcar enlaces');
  await page.getByText('Uno').click();
  await page.getByText('Dos').click();
  await click('Bandeja · 2');
  await page.screenshot({path:'.tmp/dock-tray.png'});
  if(await quickTest(2,'Selección de enlaces')){await context.close();process.exit(0);}
  await page.keyboard.press('Escape');
  await page.getByText('Uno').click();
  await control('Bandeja · 1');
  await page.getByText('Dos').click();
  await control('Bandeja · 0');
  await click('Ajustes del dock');
  await control('Personalizar atajo');
  await click('Restablecer');
  await page.keyboard.press('Escape');
  await click('Minimizar');
  await click('Restaurar');
  await page.mouse.move(...await control('Mover barra'));await page.mouse.down();
  await page.mouse.move(1260,350,{steps:6});await page.mouse.up();
  await page.waitForTimeout(280);
  assert.ok((await control('Mover barra'))[0]>1100);
  await page.getByText('Uno').click();
  await page.getByText('Dos').click();
  await page.getByText('Dos').click();
  assert.match(page.url(),/reddit/);
  await page.screenshot({path:'.tmp/dock.png'});
  await page.reload();
  await activate();
  await control('Bandeja · 1');
  await page.setViewportSize({width:320,height:600});
  await page.screenshot({path:'.tmp/dock-320.png'});
  await page.keyboard.press('Escape');
  await click('Más opciones');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:720});
  await page.waitForTimeout(150);
  await click('Cerrar');
  await page.screenshot({path:'.tmp/exit.png'});
  await click('Cancelar');
  await control('Bandeja · 1');
  async function review(path){
    await activate();
    const frame=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/'+path+'.html'));
    await page.keyboard.press('Enter');
    const f=await frame;
    await f.locator('#picker-new').waitFor();
    assert.equal(new URL(f.url()).searchParams.get('dock'),'1');
    assert.equal(await page.locator('#organum-capture-host').count(),0);
    await page.screenshot({path:'.tmp/phase-a-'+path+'.png'});
    return f;
  }
  let f=await review('capture-overlay');
  await f.locator('#overlay-root:not([data-resizing]) [data-overlay-close]').click();
  await page.waitForFunction(()=>!window.frames.length);
  for(let i=0;i<60&&!f.isDetached();i++)await page.waitForTimeout(16);
  assert.ok(f.isDetached());
  await page.keyboard.press('Escape');
  await page.getByText('Dos').click();
  await control('Bandeja · 2');
  f=await review('collector');
  assert.match(await f.locator('h1').innerText(),/Guardar 2/);
  assert.equal(await f.locator('.links label:visible').count(),0);
  assert.match(await f.locator('[data-destination]').first().innerText(),/Organizar después/);
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.locator('#view').waitFor();
  await page.screenshot({path:'.tmp/receipt-clean.png'});
  await f.locator('#undo').click();
  await detached(f);
  async function dismiss(){
    if(f.isDetached())return;
    await f.locator('#overlay-root:not([data-resizing]) [data-overlay-close]').click();
    await page.waitForFunction(()=>!window.frames.length);
  for(let i=0;i<60&&!f.isDetached();i++)await page.waitForTimeout(16);
  assert.ok(f.isDetached());
  }
  await dismiss();
  f=await review('collector');
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.locator('#view').waitFor();
  await dismiss();
  await page.waitForSelector('#organum-visual-dock',{state:'detached'});
  await activate();
  for(const name of ['Uno','Dos','Fuera'])await page.getByText(name).click();
  f=await review('collector');
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #exceptions').click();
  assert.equal(await f.locator('.links input').count(),0);
  await f.locator('#overlay-root:not([data-resizing]) .location-link').first().click();
  await f.locator('.saved-places').waitFor();
  await page.keyboard.press('Escape');
  await f.locator('.saved-places').waitFor({state:'detached'});
  await f.locator('#overlay-root:not([data-resizing]) #exceptions').click();
  await f.locator('#overlay-root:not([data-resizing]) #picker-new').click();
  await f.locator('#picker-create input[type=text]').fill('Lecturas');
  assert.match(await f.locator('#creation-path').innerText(),/Investigación/);
  await f.locator('#picker-create').screenshot({path:'.tmp/dock-create.png'});
  await f.locator('#overlay-root:not([data-resizing]) #exceptions').click();
  assert.equal(await f.locator('.links input').count(),0);
  await f.locator('#overlay-root:not([data-resizing]) #exceptions').click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.locator('#view').waitFor();
  assert.match(await f.locator('.selection-result').innerText(),/Copias · 2/);
  await dismiss();
  await activate();
  await page.getByText('Uno').click();
  f=await review('capture-overlay');
  await f.locator('.location-note').waitFor();
  await page.screenshot({path:'.tmp/compact-saved.png'});
  await f.locator('.location-note').press('Enter');
  await f.getByRole('dialog').waitFor();
  await f.getByRole('dialog').getByRole('button').press('Escape');
  await f.locator('.location-note:focus').waitFor();
  await dismiss();
  await click('Cerrar');
  await click('Descartar y salir');
  await page.waitForSelector('#organum-visual-dock',{state:'detached'});
  await page.reload();
  await activate();
  await control('Bandeja · 0');
  await page.evaluate(()=>{
    const ul=document.createElement('ul');
    for(let i=0;i<50;i++){
      const a=document.createElement('a');
      a.textContent='Resource '+i;a.href='https://docs.example/'+i;
      const li=document.createElement('li');li.append(a);ul.append(li);
    }
    document.body.prepend(ul);
  });
  for(let i=0;i<50;i++)await page.getByText('Resource '+i,{exact:true}).click();
  await click('Bandeja · 50');
  await control('Bandeja · 50');
  await page.screenshot({path:'.tmp/dock-50.png'});
  await click('Vaciar');
  await control('Bandeja · 0');

  await page.route('https://www.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><article><a id="thumb" href="/watch?v=abcdefghijk&pp=demo"><span>33:09</span></a> <h3><a id="title" href="/watch?v=abcdefghijk">Título real del video</a></h3><a id="author" href="/@demo">Canal de prueba</a><button>Menú</button></article>'}));
  await page.goto('https://www.youtube.com/');
  await activate();
  await page.locator('#thumb span').click();
  await activate();
  const trayText=async()=> (await inspector.send('Accessibility.getFullAXTree')).nodes.map(n=>n.name?.value).join(' ');
  await page.screenshot({path:'.tmp/dock-youtube.png'});
  assert.match(await trayText(),/Quitar Título real del video.*https:\/\/www.youtube.com\/watch/);
  await page.keyboard.press('Escape');
  await page.locator('#title').click();
  await control('Bandeja · 0');
  await click('Ajustes del dock');
  const settingsText=await trayText();
  assert.doesNotMatch(settingsText,/Más tipos|Shorts|Alcance|Enlaces externos|Enlaces internos|Resaltar enlaces disponibles/);
  const settingsNodes=(await inspector.send('Accessibility.getFullAXTree')).nodes;
  for(const name of ['Donar en el sitio web de Organum','Regálanos una estrella en GitHub'])
    assert.ok(settingsNodes.some(n=>n.role?.value==='link'&&n.name?.value===name),name);
  await page.keyboard.press('Escape');
  await page.locator('#author').click();
  await control('Bandeja · 1');
  await page.locator('#thumb').click();
  await control('Bandeja · 2');
  await page.reload();await activate();await page.keyboard.press('Escape');
  await page.locator('#author').click();
  await control('Bandeja · 1');
  await page.locator('#author').click();
  await control('Bandeja · 2');
  await page.locator('#title').click();
  await control('Bandeja · 1');
  await click('Ajustes del dock');await click('Restablecer');
  await page.keyboard.press('Escape');
  await page.locator('#thumb').focus();await page.keyboard.press('Enter');
  await control('Bandeja · 2');
  f=await review('collector');
  assert.match(await f.locator('h1').innerText(),/Guardar 2 enlaces/);
  await dismiss();
  await page.route('https://x.com/**',r=>r.fulfill({contentType:'text/html',body:'<article><h2>Recursos</h2>'+Array.from({length:9},(_,i)=>'<a href="https://t.co/r'+i+'" data-expanded-url="https://github.com/team/repo'+i+'">Proyecto '+i+'</a> ').join('')+'</article><a href="/demo">Perfil</a>'}));
  for(const count of [9,7,0]){
    await page.goto('https://x.com/demo/status/'+count);
    await page.locator('a[data-expanded-url]').evaluateAll((nodes,count)=>nodes.slice(count).forEach(n=>n.removeAttribute('data-expanded-url')),count);
    await activate();
    for(const a of await page.locator('article a').all())await a.click();
    await click('Bandeja · 9');
    await control('Bandeja · 9');
    const names=(await inspector.send('Accessibility.getFullAXTree')).nodes
      .filter(n=>n.role?.value==='StaticText').map(n=>n.name?.value);
    assert.equal(names.filter(s=>s?.startsWith('https://github.com/team/repo')).length,count);
    assert.equal(names.filter(s=>s?.endsWith('Destino sin confirmar')).length,9-count);
    assert.equal(names.filter(s=>s?.startsWith('https://t.co/r')).length,0);
    assert.doesNotMatch(await trayText(),/Quitar Perfil/);
  }
  await page.route('https://www.instagram.com/**',r=>r.fulfill({contentType:'text/html',body:
    '<article><a href="/luna/"><img alt="Avatar"></a> <a href="/luna/?igsh=token">Luna</a> <a href="/p/demo/"><img alt="Postal"></a> <a href="/reel/demo/">Reel</a> <a href="https://l.instagram.com/?u=https%3A%2F%2Fgithub.com%2Fteam%2Ftools">Sitio</a></article>'}));
  await page.goto('https://www.instagram.com/explore/');
  await activate();
  await page.getByAltText('Avatar').click();await control('Bandeja · 1');
  await page.getByText('Luna').click();await control('Bandeja · 0');
  for(const item of await page.locator('article a').all().then(a=>a.slice(1)))await item.click();
  await click('Bandeja · 4');
  assert.match(await trayText(),/@luna.*Postal.*Reel.*team\/tools/);
  await page.goto('https://reddit.com/demo/resources');
  await page.setContent('<shreddit-post permalink="/r/demo/comments/12/post/" post-title="Noticias"><a href="/r/demo/comments/12/post/">Leer</a> <a href="https://github.com/team/project">GitHub</a></shreddit-post>');
  await activate();
  await page.getByText('Leer').click();await page.getByText('GitHub').click();
  await click('Bandeja · 2');
  assert.match(await trayText(),/Noticias.*team\/project/);
  await page.route('https://github.com/**',r=>r.fulfill({contentType:'text/html',body:'<a href="/team/tools/issues/42">Issue</a> <a href="/team/tools/blob/main/index.js">File</a>'}));
  await page.goto('https://github.com/team/tools');
  await activate();
  await page.getByText('Issue').click();await page.getByText('File').click();
  await click('Bandeja · 2');
  assert.match(await trayText(),/team\/tools #42.*index.js/);
  await page.route('https://github.com/art.png',r=>r.fulfill({contentType:'image/png',body:readFileSync('public/icons/icon-192.png')}));
  await page.goto('https://github.com/fixture/covers');
  await page.setContent('<a href="/aa/one"><img width="64" src="/art.png">First</a> <a href="/bb/two"><img width="64" src="/art.png">Second</a>');
  await activate();
  await page.getByText('First').click();await page.getByText('Second').click();
  await click('Bandeja · 2');
  await quickTest(2,'Selección de enlaces');
  await popup.waitForFunction(async()=>{
    const get=req=>new Promise(resolve=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);});
    const db=await get(indexedDB.open('enlaces-previews'));
    if(!db?.objectStoreNames.contains('images'))return false;
    const items=await get(db.transaction('images').objectStore('images').getAll());
    return ['aa/one','bb/two'].every(path=>items.some(r=>r.url==='https://github.com/'+path&&r.blob?.type==='image/webp'&&r.imageEvidence?.source==='card'));
  });
  async function expectButton(name){
    await assert.doesNotReject(async()=>{
      for(let i=0;i<30;i++){if((await trayText()).includes(name))return;await page.waitForTimeout(50);}
      throw Error(name);
    });
  }
  await page.goto('https://reddit.com/comments/demo/other');
  await activate();
  await worker.evaluate(async url=>{
    const canvas=new OffscreenCanvas(480,270),ctx=canvas.getContext('2d');
    ctx.fillStyle='#6035c8';ctx.fillRect(0,0,480,270);
    ctx.fillStyle='white';ctx.font='bold 48px sans-serif';ctx.fillText('Organum',45,145);
    const blob=await canvas.convertToBlob();
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('enlaces-previews',1);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('images','readwrite');
        tx.objectStore('images').put({url,blob,updatedAt:Date.now(),size:blob.size});
        tx.oncomplete=()=>{db.close();resolve();};tx.onerror=reject;
      };
    });
  },page.url());
  const openFrame=async (title,path)=>{
    const ready=page.waitForEvent('framenavigated',f=>f.url().startsWith(root+'/'+path+'.html'));
    await click(title);
    f=await ready;
    await f.locator('#picker-new').waitFor();
    assert.equal(new URL(f.url()).searchParams.get('dock'),'1');
  };
  await openFrame('Guardar pestaña actual','capture-overlay');
  await click('Guardar pestañas');
  await expectButton('Elegir colección');
  assert.ok(f.isDetached());
  await openFrame('Guardar pestaña actual','capture-overlay');
  await f.locator('.cover-slot img.selection-preview').waitFor();
  // Force a scrolling list and exercise the longest Spanish action at both dock widths.
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:720});
    await f.locator('[data-destination]').first().click();
    const metrics=await f.evaluate(async()=>{
      const list=document.querySelector('#compact-collections'),button=document.querySelector('#overlay-submit');
      const label=button.querySelector('span'),original=label.textContent;
      const style=document.createElement('style');
      style.textContent='#compact-collections{max-height:52px!important;overflow-y:scroll!important}';
      document.head.append(style);label.textContent='Guardar copia';
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const rect=list.getBoundingClientRect(),b=button.getBoundingClientRect();
      const result={clearance:rect.right-b.right,scrollbar:list.offsetWidth-list.clientWidth,
        fits:button.scrollWidth<=button.clientWidth+1&&label.getBoundingClientRect().right<=b.right+1,visible:!!b.width};
      label.textContent=original;style.remove();return result;
    });
    if(process.env.DOCK_WORST)console.log({width,metrics});
    assert.ok(metrics.visible&&metrics.fits&&metrics.clearance>=Math.max(12,metrics.scrollbar)+3,JSON.stringify({width,metrics}));
  }
  if(process.env.DOCK_WORST){
    await page.setViewportSize({width:320,height:720});
    await f.locator('#rename').click();
    const edit=f.getByRole('textbox',{name:'Editar título'});
    await edit.fill('Diseño de componentes accesibles · Diseño internacional 日本語 · bartholomew.fitzgerald@northwind-industries-holdings.example.com');
    await edit.press('Enter');
    await f.locator('#overlay-root:not([data-resizing])').waitFor();
    assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.screenshot({path:'.tmp/cover-narrow.png'});
    await page.setViewportSize({width:1280,height:720});
  }
  await page.screenshot({path:'.tmp/dock-cover.png'});
  await f.locator('#add-tags').click();
  const field=f.locator('#overlay-tags input');
  for(const tag of ['UX','Diseño de interacción para aplicaciones internacionales','日本語','📚 Libros','Cursos','Documentación']){
    await field.fill(tag);await field.press('Enter');
  }
  for(const width of [1280,320]){
    await page.setViewportSize({width,height:720});
    await field.fill('proyecto de investigación');
    await f.waitForFunction(()=>document.querySelector('.tags-more')?.offsetWidth>0);
    await page.screenshot({path:'.tmp/tags-'+width+'.png'});
    assert.equal(await f.locator('.overlay-source').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  }
  await field.fill('');
  await f.locator('.tags-more').click();
  assert.equal(await f.locator('.tag-review div button').count(),6);
  await f.locator('.tag-review div button').last().click();
  await f.locator('.tag-review button.button').press('Escape');
  await f.locator('.tags-more:focus').waitFor();
  await page.setViewportSize({width:1280,height:720});
  await f.locator('#rename').click();
  await f.getByRole('textbox',{name:'Editar título'}).fill('Página de ejemplo');
  await f.getByRole('textbox',{name:'Editar título'}).press('Enter');
  if(process.env.CHECK_INLINE_UNDO){
    await f.locator('#picker-new').click();
    await f.locator('#picker-create input[type=text]').fill('CAAA');
    await f.locator('#overlay-submit').click();
    const undo=f.locator('.picker-columns #undo-save');
    await undo.waitFor({timeout:4000});
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:720});
      await page.waitForTimeout(250);
      assert.ok(await undo.evaluate(el=>{
        const r=el.getBoundingClientRect(),header=el.parentElement.getBoundingClientRect();
        return getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'&&r.right<=header.right&&r.bottom<=header.bottom+1&&r.top>=header.top-1;
      }),String(width));
      await f.locator('#overlay-root').screenshot({path:'.tmp/undo-'+width+'.png'});
    }
    await undo.click();
    await undo.waitFor({state:'detached'});
    await context.close();process.exit(0);
  }
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.locator('#undo-save').click();
  await detached(f);
  await dismiss();
  const extras=[];
  for(let i=0;i<3;i++){
    const p=await context.newPage();
    await p.route('https://reddit.com/**',r=>r.fulfill({contentType:'text/html',body:'<title>Demo '+i+'</title>'}));
    await p.goto('https://reddit.com/demo/'+i);
    extras.push(p);
  }
  await page.bringToFront();
  await click('Guardar pestañas');
  await expectButton('Elegir colección');
  for(const p of extras)await click(p.url());
  await page.screenshot({path:'.tmp/phase-a-tabs.png'});
  await openFrame('Elegir colección','collector');
  assert.match(await f.locator('h1').innerText(),/Guardar 3/);
  assert.equal(await f.locator('.links label:visible').count(),0);
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.locator('#view').waitFor();
  assert.ok(extras.every(p=>!p.isClosed()));
  await f.locator('#undo').click();
  await detached(f);
  await dismiss();
  await openFrame('Elegir colección','collector');
  await extras[0].close();
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.getByText(/La página cambió/).waitFor();
  await dismiss();
  await page.goto('https://reddit.com/demo/four');
  await page.evaluate(()=>{
    document.body.replaceChildren();
    for(let i=1;i<=4;i++){
      const a=document.createElement('a');
      a.href='https://demo.example/'+i;
      a.textContent='Recurso '+i;
      a.style='display:block;margin:16px';
      document.body.append(a);
    }
  });
  await activate();
  for(let i=1;i<=3;i++)await page.getByText('Recurso '+i).click();
  await click('Bandeja · 3');
  await page.evaluate(()=>{
    document.querySelector('a').style='position:fixed;left:48%;bottom:270px';
    window.dispatchEvent(new Event('scroll'));
  });
  await page.waitForTimeout(100);
  await page.screenshot({path:'.tmp/phase-a-layer.png'});
  await page.keyboard.press('Escape');
  f=await review('collector');
  await dismiss();
  await openFrame('Elegir colección','collector');
  assert.match(await f.locator('h1').innerText(),/Guardar 3/);
  assert.equal(await f.locator('.links label:visible').count(),0);
  await f.locator('[data-destination]').first().click();
  await f.locator('#overlay-root:not([data-resizing]) #overlay-submit').click();
  await f.locator('#undo').click();
  await detached(f);
  await dismiss();
  await control('Bandeja · 3');
  assert.deepEqual(errors,[]);
}finally{await context.close();}
