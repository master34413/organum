import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace,exportWorkspace} from '../src/organizations.js';
import {parseImport,planWorkspaceImport} from '../src/imports.js';
import {captureCatalog} from '../src/extension/overlay-model.js';
import {readProfile,applyBatch,prepareGroups} from '../src/bookmark-batch.js';
import {bookmarkPreview} from '../src/bookmark-preview.js';
import {htmlBookmarks} from '../src/bookmark-reader.js';

test('folder icons survive backup and clipper projections without exposing URLs',()=>{
  const w=emptyWorkspace(),s=w.organizations[0].spaces[0];
  s.iconId='plane';s.collections[0].iconId='camera';
  const plan=planWorkspaceImport(emptyWorkspace(),parseImport(JSON.stringify(exportWorkspace(w))));
  const copy=captureCatalog(plan.next).organizations[0].spaces[0];
  assert.equal(copy.iconId,'plane');assert.equal(copy.collections[0].iconId,'camera');
  assert.deepEqual(copy.collections[0].links,{length:0});
});
test('permission is released on failure, retained when already granted and denial skips reading',async()=>{
  let reads=0,releases=0;
  const api={permissions:{request:async()=>false,remove:async()=>{releases++;return true;}},
    bookmarks:{getTree:async()=>{reads++;throw Error('offline');}}};
  assert.equal(await readProfile(api,false),null);
  assert.equal(reads,0);
  api.permissions.request=async()=>true;
  await assert.rejects(readProfile(api,false));
  assert.equal(releases,1);
  api.bookmarks.getTree=async()=>[{children:[{title:'A',children:[{title:'B',url:'https://example.com'}]}]}];
  assert.deepEqual((await readProfile(api,true))[0].path,['A']);
  assert.equal(releases,1);
});
test('30k links from HTML, duplicate names, stale undo and untrusted markup',()=>{
  const w=emptyWorkspace(),org=w.organizations[0],space=org.spaces[0];
  const html='<DL><DT><H3>A &amp; B</H3><DL>'+Array.from({length:30000},(_,i)=>'<DT><A HREF="https://example.org/'+i+'">Item</A>').join('')+'</DL><script>bad()</script></DL>';
  const preview=bookmarkPreview(htmlBookmarks(html));
  assert.equal(preview.accepted,30000);
  space.collections[0].name='A & B';
  const batch={orgId:org.id,spaceId:space.id,revision:0,groups:prepareGroups(preview.groups,space)};
  applyBatch(w,batch);
  assert.equal(space.collections[1].name,'A & B (2)');
  w.revision++;
  assert.throws(()=>applyBatch(w,batch,true));
  assert.equal(space.collections[1].links.length,30000);
  batch.revision++;
  applyBatch(w,batch,true);
  assert.equal(space.collections.length,1);
});
