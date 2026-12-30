import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,firefox} from 'playwright-core';
import {emptyWorkspace} from '../src/organizations.js';
import {capturePage} from '../src/extension/capture.js';
import {identity} from '../src/extension/smart-target.js';

import {validateCollection} from '../src/extension/collector-model.js';

const fixture=name=>readFileSync('test/fixtures/detection/'+name+'.html','utf8');
for(const engine of [chromium,firefox]){
  const browser=await engine.launch();
  try{
    const page=await browser.newPage(),requests=[];
    await page.addInitScript({path:'dist-extension/detector.js'});
    let html='';
    await page.route('**/*',r=>{
      if(r.request().url()==='https://pbs.twimg.com/profile_images/123/avatar_normal.jpg')
        return r.fulfill({contentType:'image/png',body:readFileSync('public/icons/icon-192.png')});
      if(r.request().resourceType()==='image'&&/^https:\/\/(shop|cdn)\.example\/(art|avatar|logo|other)\.png$/.test(r.request().url()))
        return r.fulfill({contentType:'image/png',body:readFileSync('public/icons/icon-192.png')});
      if(r.request().isNavigationRequest())return r.fulfill({contentType:'text/html',body:html});
      requests.push(r.request().url());
      if(r.request().url()==='https://example.org/short')return r.fulfill({status:302,headers:{location:'/private'}});
      return r.abort();
    });
    async function check(host,markup){
      html=markup;
      await page.goto('https://'+host+'/');
      await page.evaluate(()=>globalThis.__organumTargets.detect(true,null,true));
      return page.evaluate(()=>Array.from(document.links,a=>globalThis.__organumPick(a)));
    }
    for(const [host,boundary,path,alias,other,kind] of [
      ['www.amazon.com.mx','data-asin="B012345678"','/dp/B012345678','/Camera/dp/B012345678/ref=abc','/dp/B012345679','product'],
      ['www.pinterest.com','data-grid-item','/pin/123/','/pin/123','https://shop.example/item/123','post'],
      ['www.tiktok.com','data-e2e="user-post-item"','/@ana/video/123','/@ana/video/123/','/@ana','video'],
      ['www.facebook.com','role="article"','/groups/8/posts/123','/groups/8/posts/123/','https://shop.example/item/123','post']
    ]){
      const rows=await check(host,'<div '+boundary+'><a href="'+path+'"><img src="https://cdn.example/art.png" alt="Preview"></a>'+
        '<h3><a href="'+alias+'">Camera review</a></h3><a href="'+other+'">Other</a></div>'+
        '<div '+boundary+'><a href="'+other+'"><img src="https://cdn.example/other.png"></a></div>');
      assert.equal(rows[0].kind,kind,host);
      assert.equal(rows[0].key,rows[1].key,host);
      assert.notEqual(rows[0].key,rows[2].key,host);
      assert.deepEqual(rows.slice(0,2).map(r=>r.title),['Camera review','Camera review'],host);
      const images=await page.evaluate(()=>{
        const [a,b,c]=document.links,t=globalThis.__organumTargets;
        const row=globalThis.__organumPick(b);
        const image=el=>t.thumbnail(el,globalThis.__organumPick(el))?.src||null;
        const result=[image(a),image(b),image(c)];
        a.querySelector('img').hidden=true;
        result.push(image(b));
        a.querySelector('img').hidden=false;
        b.href='/different';
        return [...result,!!t.thumbnail(b,row)];
      });
      assert.deepEqual(images,['https://cdn.example/art.png','https://cdn.example/art.png',null,null,false],host);
    }
    await check('x.com','<div data-testid="UserCell"><a href="/Digitalli509"><img src="https://pbs.twimg.com/profile_images/123/avatar_normal.jpg"></a><div><a href="/digitalli509/">Peiheng Li</a></div><a href="/another">Other</a></div>');
    const profile=await page.evaluate(()=>{
      const t=globalThis.__organumTargets;
      return [...document.links].map(a=>t.captureArt([globalThis.__organumPick(a)],()=>a)[0]?.src||'');
    });
    assert.deepEqual(profile,['https://pbs.twimg.com/profile_images/123/avatar_normal.jpg','https://pbs.twimg.com/profile_images/123/avatar_normal.jpg','']);
    const video=await check('www.youtube.com','<article><a href="/watch?v=abcdefghijk">33:09</a><h3><a href="https://youtu.be/abcdefghijk?si=opaque">Tutorial</a></h3><a href="/@other">Channel</a></article>');
    assert.deepEqual(video.map(r=>r.title),['Tutorial','Tutorial','Channel']);
    assert.equal(video[0].key,video[1].key);
    await check('www.youtube.com','<article><a href="/watch?v=abcdefghijk">Thumbnail</a><span>33:09</span><h3><a href="/watch?v=abcdefghijk">Tutorial</a></h3><a href="/@creator"><img alt="Avatar"></a><button>More</button></article><article><img><h3><a href="/watch?v=abcdefghijk">One</a></h3><h3><a href="/watch?v=zzzzzzzzzzz">Two</a></h3></article>');
    const hits=await page.evaluate(()=>['span','h3 a','a img','button','article:nth-of-type(2) img','article'].map(selector=>{
      let el=document.querySelector(selector),path=[];
      while(el){path.push(el);el=el.parentElement;}
      return globalThis.__organumTargets.hit(path,-1,-1)?.getAttribute('href')||null;
    }));
    assert.deepEqual(hits,['/watch?v=abcdefghijk','/watch?v=abcdefghijk','/@creator',null,null,null]);
    await check('shop.example','<div><img><h3><a href="/product/1">Coffee</a></h3></div><div><img><h3><a href="/product/2">Tea</a></h3></div>');
    assert.deepEqual(await page.evaluate(()=>Array.from(document.images,el=>globalThis.__organumTargets.hit([el,el.parentNode,document.body],-1,-1)?.pathname)),['/product/1','/product/2']);
    await check('shop.example','<article><img src="/logo.png"><img src="/art.png"><h3><a href="/product/1">Coffee</a></h3><a href="/account"><img src="/avatar.png"></a></article><article><a href="/product/2"><img src="https://cdn.example/other.png">Tea</a></article>');
    const artwork=await page.evaluate(()=>{
      const targets=globalThis.__organumTargets;
      const [a,,b]=document.links,first=globalThis.__organumPick(a),second=globalThis.__organumPick(b);
      const local=targets.localCover(a,first),foreign=targets.localCover(b,second);
      getSelection().selectAllChildren(a);
      const withCover=targets.detect(true,'test',false,true);
      const withoutCover=targets.detect(true,'test',false,false);
      if(!withCover.artwork||withoutCover.artwork)throw Error('Unexpected artwork for text selection');
      getSelection().selectAllChildren(document.body);
      if(targets.detect(true,'test',false,true).artwork)throw Error('Multiple targets share a cover');
      const result=[targets.thumbnail(a,first)?.src,!!local,!!foreign];
      a.href='/recycled';
      return [...result,!!targets.thumbnail(a,first)];
    });
    assert.deepEqual(artwork,['https://shop.example/art.png',true,false,false]);
    const books=await check('books.toscrape.com',fixture('books'));
    assert.deepEqual(books.map(r=>r.title),['A Light in the Attic','A Light in the Attic']);
    const github=await check('github.com',fixture('topics'));
    assert.deepEqual(github.map(r=>r.kind),['profile','repo']);
    const pr=await check('github.com','<a href="/owner/demo/pull/12">Open</a><a href="/owner/demo/tree/feature/ui">Open</a><a href="/owner/demo/blob/main/a.js#L8">Open</a>');
    assert.deepEqual(pr.map(r=>r.kind),['pull','branch','file']);
    assert.deepEqual(pr.map(r=>r.title),['owner/demo #12','feature/ui · owner/demo','a.js · owner/demo']);
    assert.ok(pr[2].url.endsWith('#L8'));
    const profiles=await check('instagram.com','<div><a href="/demo/?igsh=1">Avatar</a><a href="/demo/">Demo</a></div><a href="/reel/abc/">Demo</a>');
    assert.equal(profiles[0].key,profiles[1].key);
    assert.equal(profiles[2].kind,'reel');
    const selection=await page.evaluate(()=>{
      getSelection().selectAllChildren(document.body);
      return globalThis.__organumTargets.detect(true,'test').rows;
    });
    assert.deepEqual(selection.map(r=>r.kind),['profile','reel']);
    assert.equal(selection[0].title,'@demo');
    const reddit=await check('reddit.com','<shreddit-post post-title="Post"><a href="/r/example/comments/aa/test/">Read</a><a href="https://example.org/site">Source</a></shreddit-post>');
    assert.deepEqual(reddit.map(r=>r.title),['Post','Source']);
    const social=await check('x.com','<article><a href="https://t.co/a">github.com/demo/to…</a><a href="https://t.co/b" data-expanded-url="https://github.com/demo/tool">github.com/demo/to…</a></article>');
    assert.equal(social[0].unresolved,true);assert.equal(social[1].url,'https://github.com/demo/tool');
    const nine=await check('x.com','<article><div data-testid="tweetText">'+Array.from({length:9},(_,i)=>'<a href="https://t.co/'+i+'" data-expanded-url="https://github.com/demo/tool'+i+'">github.com/demo/to…</a>').join('<br>')+'</div></article>');
    assert.deepEqual(nine.map(r=>r.url),Array.from({length:9},(_,i)=>'https://github.com/demo/tool'+i));
    const data=await check('example.org','<script type="application/ld+json">{"@graph":[{"@type":"Product","url":"/p?a=1","name":"First"},{"@type":"Product","url":"/p?a=2","name":"Second","description":"Details","author":{"name":"Writer"}}]}</script><script type="application/ld+json">{</script><a href="/p?a=2">More</a><a href="/p?a=1">More</a>');
    assert.deepEqual(data.map(r=>r.title),['Second','First']);
    assert.equal(data[0].titleScore,90);
    assert.equal(data[0].author,'Writer');
    assert.equal(data[0].description,'Details');
    assert.equal(data[1].author,undefined);
    await page.evaluate(()=>document.querySelector('script').textContent='{}');
    assert.notEqual(await page.evaluate(()=>globalThis.__organumPick(document.links[0]).title),'Second');
    assert.equal(requests.length,0);
    await page.evaluate(()=>{
      document.body.innerHTML=Array.from({length:1000},(_,i)=>'<article><a href="/item/'+i+'">More</a><h3><a href="/item/'+i+'">Product '+i+'</a></h3></article>').join('');
    });
    const metrics=await page.evaluate(()=>{
      const links=document.links, result={};
      for(const light of [true,false]){
        const sample=[];
        for(let i=0;i<250;i++){
          const a=links[i*8],start=performance.now(),row=globalThis.__organumPick(a,light);
          sample.push(performance.now()-start);
          if(row.title!=='Product '+i*4)throw Error('Incorrect card title');
        }
        sample.sort((a,b)=>a-b);
        result[light?'hover':'capture']={p50:sample[124],p95:sample[237]};
      }
      return result;
    });
    assert.equal(requests.length,0);
    console.log(engine.name(),'1000 cards (ms)',metrics);
    const redirect=await page.evaluate(async()=>{
      const response=await fetch('/short',{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer'});
      return [response.type,response.headers.get('location')];
    });
    assert.deepEqual(redirect,['opaqueredirect',null]);
    assert.deepEqual(requests,['https://example.org/short']);
  }finally{await browser.close();}
}
const rows=validateCollection({requestId:'test-detection',rows:[
  {url:'https://youtu.be/abcdefghijk',title:'33:09'},
  {url:'https://www.youtube.com/watch?v=abcdefghijk',title:'Tutorial'},
  {url:'https://www.youtube.com/watch?v=abcdefghijk&t=20',title:'Chapter'}
]}).rows;
assert.deepEqual(rows.map(r=>r.title),['Tutorial','Chapter']);

const ws=emptyWorkspace(),org=ws.organizations[0];
const saved=capturePage(ws,{organizationId:org.id,quickSave:true,url:'https://example.org/test',title:'example.org',titleEdited:true});
assert.equal(JSON.parse(saved.expected).autoTitle,false);
for(const suffix of ['?size=1','?size=2','#different'])assert.notEqual(identity('https://example.org/product'+suffix),identity('https://example.org/product'));
