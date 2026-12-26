import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,cpSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
mkdirSync('.tmp',{recursive:true});
const ext=mkdtempSync(resolve('.tmp/welcome-'));
cpSync(resolve('dist-extension'),ext,{recursive:true});
const path=resolve(ext,'manifest.json'),m=JSON.parse(readFileSync(path));
for(const key of ['tabs','bookmarks'])if(m.optional_permissions.includes(key)){
 m.optional_permissions=m.optional_permissions.filter(x=>x!==key);m.permissions.push(key);
}
writeFileSync(path,JSON.stringify(m));
for(const route of ['create','tabs','bookmarks']){
const ctx=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/guide-')),{headless:true,channel:'chromium',locale:'es-MX',args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000});
 const p=await ctx.newPage();p.setDefaultTimeout(3600);p.on('pageerror',e=>console.log(e.message));
 await p.goto('chrome-extension://'+new URL(sw.url()).host+'/index.html');
 const g=p.locator('.welcome[open]');
 await g.waitFor();
 if(route==='create'){
 await g.screenshot({path:'.tmp/welcome.png'});
 await p.setViewportSize({width:320,height:640});
 assert(await g.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await g.locator('[value=bookmarks]').click();
 await p.locator('[data-step=html]').click();
 await p.keyboard.press('Escape');await g.waitFor();
 await g.locator('[value=create]').click();
 await g.locator('[name=itemName]').fill('Diseño');
 await g.locator('[value=star]').check({force:true});
 await g.locator('[type=submit]').click();
 await p.waitForURL(/\/space\//);
 await p.locator('.collection-card').filter({hasText:'Diseño'}).first().waitFor();
 }else if(route==='tabs'){
 const web=await ctx.newPage();await web.route('https://example.org/**',r=>r.fulfill({contentType:'text/html',body:'<title>Example</title>'}));await web.goto('https://example.org/');
 await p.bringToFront();await g.locator('[value=tabs]').click();
 await g.locator('[type=submit]').click();await p.waitForURL(/\/later/);assert(!web.isClosed());
 }else{
 await p.evaluate(()=>chrome.bookmarks.create({title:'Sample',url:'https://example.org/'}));
 await g.locator('[value=bookmarks]').click();
 for(const step of ['permission','read','review','save','open'])await p.locator('[data-step='+step+']').click();
 await p.waitForURL(/\/space\//);
 }
 await p.waitForFunction(()=>localStorage.getItem('enlaces:profile-intro')==='1');
 await p.reload();await p.locator('#contenido h1').waitFor();assert.equal(await g.count(),0);
 console.log(route,'OK');
}finally{await ctx.close();}
}
