import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace,makeOrganization} from '../src/organizations.js';
import {ensureCaptureInbox,organizeQuick,undoPending} from '../src/organize-later.js';

function setup(){
  const w=emptyWorkspace(),source=w.organizations[0],target=makeOrganization('Studio','studio');
  w.organizations.push(target);
  const inbox=ensureCaptureInbox(source).collection;
  inbox.links=['a','b','c'].map(id=>({id,title:id,url:'https://example.org/'+id,quickGroup:{kind:'selection',id:'group-one'}}));
  const space=target.spaces[0];
  const dest={organizationId:target.id,spaceId:space.id,name:'New',expected:2};
  const run=()=>organizeQuick(w,source.id,['a','b'],dest);
  return {w,inbox,space,dest,run};
}
test('quick creation moves only the selection across libraries and undo restores group order',()=>{
  const {w,inbox,space,run}=setup(),before=structuredClone(inbox.links);
  const change=run();
  assert.deepEqual(inbox.links.map(l=>l.id),['c']);
  assert.deepEqual(space.collections.at(-1).links.map(l=>l.id),['a','b']);
  undoPending(w,change);
  assert.deepEqual(inbox.links,before);
  assert.ok(!space.collections.some(c=>c.name==='New'));
});
test('undo protects a renamed destination',()=>{
  const {w,space,run}=setup(),change=run();
  space.collections.at(-1).name='Edited';
  assert.throws(()=>undoPending(w,change));
  assert.equal(space.collections.at(-1).links.length,2);
});
test('quick creation rejects repeated names before modifying the inbox',()=>{
  const {dest,space,inbox,run}=setup();
  dest.name=space.collections[0].name;
  assert.throws(run);
  assert.equal(inbox.links.length,3);
});
test('a changed duplicate count prevents a stale confirmation',()=>{
  const {dest,space,inbox,run}=setup();
  delete dest.name;dest.collectionId=space.collections[0].id;
  space.collections[0].links.push({...inbox.links[0],id:'existing'});
  assert.throws(run);
  assert.equal(inbox.links.length,3);
  dest.expected=1;
  assert.deepEqual(run().moved,['b']);
  assert.deepEqual(inbox.links.map(l=>l.id),['a','c']);
});
