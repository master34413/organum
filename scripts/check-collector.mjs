import { chromium, firefox } from 'playwright-core';
import { createServer } from 'vite';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const detectLinks=selection=>globalThis.__organumTargets.detect(selection);

mkdirSync('.tmp',{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
  name:'synthetic-page',configureServer(server){
    server.middlewares.use('/fixture',(_,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><body>');});
  }
}]});
await server.listen();
const url=server.resolvedUrls.local[0]+'fixture';
try {
  for(const browser of [chromium,firefox]){
    const profile=mkdtempSync(resolve('.tmp',browser.name()+'-review-'));
    let file;
    for(const step of ['save','restart','restore']){
      const context=await browser.launchPersistentContext(step==='restore'?mkdtempSync(resolve('.tmp/restore-')):profile,{headless:true});
      try {
        const page=await context.newPage();
        await page.addInitScript({path:'dist-extension/detector.js'});
        await page.goto(url);
        if(step==='save'){
          await page.route(/^https:/,route=>route.fulfill({contentType:'text/html',body:'<body></body>'}));
          await page.goto('https://x.com/home');
          await page.setContent(
            '<article><a href="/i/status/789"><time>now</time></a><p>https://tools.example/one.</p></article><form>https://secret.example</form><div hidden>https://hidden.example</div><p>https://tools.example/two</p>');
          await page.evaluate(()=>getSelection().selectAllChildren(document.querySelector('article p')));
          const selected=await page.evaluate(detectLinks,true);
          assert.equal(selected.rows.length,1);
          assert.equal(selected.rows[0].references[0].url,'https://x.com/i/status/789');
          assert.equal((await page.evaluate(detectLinks,false)).rows.length,3);
          await page.goto('https://reddit.com/');
          await page.setContent('<shreddit-comment permalink="/r/test/comments/abc/title/one/"><a href="https://a.example">a</a></shreddit-comment><shreddit-comment permalink="/r/test/comments/abc/title/two/"><a href="https://a.example">a</a></shreddit-comment>');
          assert.equal((await page.evaluate(detectLinks,false)).rows[0].references.length,2);
          await page.goto('https://github.com/sample/repo');
          await page.setContent('<main><h2 id="tools">Tools</h2><a href="../tool?q=1#docs">Tool</a><p contenteditable>https://private.example</p><p>https://example.org/a(b).</p></main>');
          const article=await page.evaluate(detectLinks,false);
          assert.deepEqual(article.rows.map(r=>r.url),['https://github.com/tool?q=1#docs','https://example.org/a(b)']);
          assert.ok(article.rows.every(r=>r.references[0].url.endsWith('#tools')));
          for(const n of [100,1000,10000]){
            await page.evaluate(n=>{
              const fragment=document.createDocumentFragment();
              for(let i=0;i<n;i++){
                const a=document.createElement('a');
                a.href='https://tools.example/'+i;a.textContent='Tool '+i;
                fragment.append(a);
              }
              document.body.replaceChildren(fragment);
            },n);
            const start=performance.now();
            const batch=await page.evaluate(detectLinks,false);
            assert.equal(batch.rows.length,n);
            console.log(browser.name(),'detect and transfer',n,Math.round(performance.now()-start),'ms');
          }
          await page.addInitScript({path:'dist-extension/detector.js'});
        await page.goto(url);
        }
        const result=await page.evaluate(async({step,file})=>{
          const {readLibrary,writeLibrary,commitCaptureRequest,captureRequest}=await import('/src/storage.js');
          const {validateCollection,collect}=await import('/src/extension/collector-model.js');
          const {exportWorkspace}=await import('/src/organizations.js');
          const {serializeBackup,readBackup}=await import('/src/backup-stream.js');
          const {planWorkspaceImport}=await import('/src/imports.js');
          const {allLinks,makeSpace}=await import('/src/library.js');
          if(step==='save'){
            const workspace=await writeLibrary(ws=>{ws.organizations[0].spaces.push(makeSpace('Investigación','research'));});
            const base={requestId:'synthetic-1',organizationId:workspace.organizations[0].id,spaceId:'research',name:'Herramientas para notas',keep:true,tags:['Diseño','Notas'],
              rows:['Notebook Navigator','Lucide','Excalidraw'].map((title,i)=>({title,url:'https://tools.example/'+i,references:[{url:'https://reddit.com/r/test/comments/a/title/b/',kind:'comment'}]}))};
            const save=cmd=>commitCaptureRequest('review:'+cmd.requestId,collect,validateCollection(cmd));
            const aborted={...base,requestId:'synthetic-abort'};
            let failed=false;
            try{
              await commitCaptureRequest('review:synthetic-abort',(ws,cmd)=>{
                collect(ws,cmd);
                throw new Error('simulated write failure');
              },validateCollection(aborted));
            }catch{failed=true;}
            if(!failed || await captureRequest('review:synthetic-abort') || allLinks((await readLibrary()).organizations[0]).length)throw Error('rollback');
            const first=await save(base);
            let conflict=false;
            try{await save({...base,keep:false});}catch{conflict=true;}
            if(!conflict)throw Error('request id collision');
            const second={...base,requestId:'synthetic-2',collectionId:first.collectionId,rows:[{...base.rows[0],existingId:first.inserted[0],references:[{url:'https://x.com/i/status/789',kind:'post'}]}]};
            await save(second);
            if((await save(second)).references!==1)throw Error('retry');
            if(JSON.stringify(await captureRequest('review:synthetic-2')).includes('x.com'))throw Error('receipt');
          }
          if(step==='restore'){
            const data=await readBackup(new Blob([file]));
            await writeLibrary(ws=>planWorkspaceImport(ws,data).next);
          }
          const ws=await readLibrary(), links=allLinks(ws.organizations[0]).map(i=>i.link);
          return {count:links.length,refs:links.flatMap(l=>l.references).length,first:links[0].references.map(r=>r.url),file:await serializeBackup(exportWorkspace(ws)).text()};
        },{step,file});
        assert.equal(result.count,3);assert.equal(result.refs,4);
        assert.deepEqual(result.first,['https://reddit.com/r/test/comments/a/title/b/','https://x.com/i/status/789']);
        file=result.file;
        console.log(browser.name(),step,result.count,result.refs,result.first);
      } finally {await context.close();}
    }
  }
} finally {await server.close();}
