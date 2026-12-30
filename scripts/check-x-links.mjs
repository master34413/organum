import { chromium,firefox } from 'playwright-core';
import assert from 'node:assert/strict';
const detectLinks=selection=>globalThis.__organumTargets.detect(selection);
import {names,address,fixture} from './x-fixture.mjs';

for(const engine of [chromium,firefox]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try{
    const page=await browser.newPage();
    const requests=[];
    await page.route('**/*',r=>{
      requests.push(r.request().url());
      return r.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
    });
    await page.addInitScript({path:'dist-extension/detector.js'});
    await page.goto(address);
    const result=await page.evaluate(detectLinks,false);
    const selected=result.rows.filter(r=>r.recommended);
    assert.deepEqual(selected.map(r=>r.title),names);
    assert.deepEqual(selected,result.rows.slice(0,9));
    for(const [i,row] of selected.entries()){
      const known=[0,1,8].includes(i);
      assert.equal(row.url,known?'https://github.com/synthetic/repo-'+i:'https://t.co/test'+i);
      assert.equal(!!row.unresolved,!known);
      assert.deepEqual(row.references,[{url:'https://x.com/i/status/123456',kind:'post'}]);
    }
    await page.evaluate(()=>getSelection().selectAllChildren(document.querySelector('[href="https://t.co/test7"]')));
    const one=await page.evaluate(detectLinks,true);
    assert.equal(one.rows.length,1);
    assert.equal(one.rows[0].title,names[7]);
    assert.equal(one.rows[0].url,'https://t.co/test7');
    assert.equal(one.rows[0].unresolved,true);
    const picked=await page.evaluate(()=>{
      globalThis.__organumTargets.detect(true,null,true);
      return Array.from(document.querySelectorAll('[data-testid=tweetText] a[href^="https://t.co/test"]'),a=>globalThis.__organumPick(a).title);
    });
    assert.deepEqual(picked,names);
    // Mixed translated markup. X exposes only t.co and a fragmented, truncated label.
    await page.setContent('<article><a href="/example/status/123456"><time>now</time></a><div data-testid="tweetText">'+
      names.map((name,i)=>'<span>\u200e'+(i+1)+'. </span><strong>'+name+'</strong> (notes<br>and examples)<br>'+
        '<a href="https://t.co/masked'+i+'">'+(i%2?'t.co':'<span>\u200bgithub.</span><span>com/org/project…</span>')+'</a>').join('<br>')+
      '<a href="https://t.co/extra">t.co</a></div></article>');
    const masked=(await page.evaluate(detectLinks,false)).rows.filter(row=>row.current);
    assert.deepEqual(masked.slice(0,9).map(row=>row.title),names);
    assert.equal(masked[9].title,'t.co');
    assert.ok(masked.every(row=>row.unresolved&&row.url.startsWith('https://t.co/')));
    assert.equal(masked[0].hint,'github.com/org/project…');
    await page.setContent('<article><a href="https://t.co/Local"><span aria-hidden="true">https://</span>github.com/acme/tool</a></article>');
    const local=await page.evaluate(()=>{
      const api=globalThis.__organumTargets,a=document.links[0],href=a.href;
      api.detect(true,null,true);
      const hint=globalThis.__organumPick(a);
      a.firstElementChild.setAttribute('data-expanded-url','https://github.com/acme/tool');
      const menu=api.context(href,location.href);
      a.firstElementChild.removeAttribute('data-expanded-url');
      const cached=globalThis.__organumPick(a);
      a.title='https://github.com/other/project';
      const conflict=globalThis.__organumPick(a);
      a.removeAttribute('title');
      const after=globalThis.__organumPick(a);
      a.after(a.cloneNode(true));
      return {hint,menu,cached,conflict,after,ambiguous:!!api.context(href,location.href)};
    });
    assert.equal(local.hint.hint,'github.com/acme/tool');
    assert.equal(local.hint.url,'https://t.co/Local');
    assert.equal(local.menu.url,'https://github.com/acme/tool');
    assert.equal(local.cached.url,local.menu.url);
    assert.equal(local.conflict.unresolved,true);
    assert.equal(local.after.unresolved,true);
    assert.equal(local.ambiguous,false);
    const dynamic=await page.evaluate(()=>{
      const el=document.links[0];
      el.href='https://t.co/dynamic';
      el.title='https://github.com/demo/to…';
      const before=globalThis.__organumPick(el);
      el.title='https://github.com/demo/tool';
      const after=globalThis.__organumPick(el);
      el.title='';
      history.pushState({},'', '/new-page');
      const changed=globalThis.__organumPick(el);
      return [before.unresolved,after.url,changed.unresolved];
    });
    assert.deepEqual(dynamic,[true,'https://github.com/demo/tool',true]);
    const rich=await page.evaluate(()=>{
      document.body.innerHTML='<article><div data-testid="tweetText">Post</div><div data-testid="card.wrapper" data-expanded-url="https://transitions.dev/guide"><a href="https://t.co/ABC"><span data-testid="card.title">Motion guide</span><div>From transitions.dev</div></a></div></article>';
      const anchor=document.links[0],card=anchor.parentElement;
      const resolved=globalThis.__organumPick(anchor);
      card.removeAttribute('data-expanded-url');
      anchor.href='https://t.co/XYZ';
      const pending=globalThis.__organumPick(anchor);
      return [resolved.url,resolved.title,pending.hint,pending.unresolved];
    });
    assert.deepEqual(rich,['https://transitions.dev/guide','Motion guide','transitions.dev',true]);
    assert.deepEqual(requests,[address]);
    console.log(browser.version(),names.length,'ordered items, 3 explicit destinations, 6 unresolved, no outgoing requests');
  }finally{await browser.close();}
}
