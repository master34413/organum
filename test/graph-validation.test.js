import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {connectionIndex} from '../src/connection-index.js';
import {datedEvents,graphResults,graphState,sourceThread} from '../src/graph-model.js';
const org=JSON.parse(readFileSync('test/organum-synthetic.json')).organizations[0];
const first=org.spaces[1].collections[0].links[0],key='link:'+first.id;
const index=connectionIndex(org);
test('graph: three filters intersect and may be cleared independently',()=>{
  const state={...graphState(index.root),tag:first.tagIds[0],host:'tools.example',source:'x.com'};
  assert.deepEqual(graphResults(index,state).map(e=>e.key),[key]);
  state.query='lucide';
  assert.equal(graphResults(index,state).length,0);
  state.source='';
  assert.equal(graphResults(index,state).length,1);
  state.query='';
  assert.equal(graphResults(index,state).length,3);
});
test('graph: visibility and depth never mutate saved relationships',()=>{
  const state=graphState(key);
  assert.equal(graphResults(index,state).length,5);
  state.hidden=['tag','source'];
  assert.equal(graphResults(index,state).length,1);
  state.depth=2;
  assert.ok(graphResults(index,state).some(e=>index.nodes.get(e.key).name==='Lucide'));
  assert.equal(index.nodes.get(key).edges.length,5);
});
test('graph: collection scope also restricts global search',()=>{
  const state=graphState(index.root,'absent');
  state.query='Notebook';
  assert.equal(graphResults(index,state).length,0);
});
test('timeline excludes unknown capture dates, maintains reference order by time',()=>{
  const refs=[{at:'2026-10-10'},{at:'invalid'},{at:'2026-01-01'}];
  assert.deepEqual(datedEvents({createdAt:'2025-01-01',references:refs}).map(e=>e.at),['2026-01-01','2026-10-10']);
  assert.equal(datedEvents({createdAt:'2025-01-01',dateSource:'captured',references:refs})[0].kind,'saved');
});
test('thread groups permalink comments without grouping unrelated platforms',()=>{
  const base='https://reddit.com/r/demo/comments/abc/title/';
  assert.equal(sourceThread(base+'one/'),sourceThread(base+'two/'));
  assert.notEqual(sourceThread('https://x.com/i/status/11'),sourceThread('https://x.com/i/status/12'));
  assert.notEqual(sourceThread(base+'one/'),sourceThread(base.replace('abc','xyz')+'one/'));
});
