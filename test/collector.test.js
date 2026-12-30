import {captureInbox} from '../src/organize-later.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace, migrateWorkspace, exportWorkspace } from '../src/organizations.js';
import { allLinks, makeSpace } from '../src/library.js';
import { referenceIndex, removeReference, sourceUrl } from '../src/references.js';
import { collect, validateCollection, undoCollection } from '../src/extension/collector-model.js';
import { readBackup, serializeBackup } from '../src/backup-stream.js';
import { selectionBackup } from '../src/backup-selection.js';
import { planWorkspaceImport } from '../src/imports.js';

const reddit = 'https://www.reddit.com/r/example/comments/abc/tools/def/';
const x = 'https://x.com/i/status/123456789';
const rows = ['Notebook Navigator','Lucide','Excalidraw'].map((title,i)=>({
  title,url:'https://tools.example/'+i,references:[{url:reddit,kind:'comment',author:'private'}]
}));
function sample() {
  const ws = emptyWorkspace(), org = ws.organizations[0];
  org.spaces.push(makeSpace('Investigación','research'));
  const base = {organizationId:org.id,spaceId:'research',requestId:'sample-001',keep:true,
    name:'Herramientas para notas',tags:['Notas','Plugins'],rows};
  const first = collect(ws,validateCollection(base));
  ws.revision++;
  const second = validateCollection({...base,requestId:'sample-002',collectionId:first.collectionId,
    tags:['Other'],rows:[{...rows[0],existingId:first.inserted[0],references:[{url:x,kind:'post'}]}]});
  const result = collect(ws,second);
  ws.revision++;
  return {ws,org,base,first,second,result};
}
function check(ws) {
  const org = ws.organizations[0], links = allLinks(org).map(i=>i.link);
  assert.equal(links.length,3);
  assert.equal(links.flatMap(l=>l.references).length,4);
  assert.equal(referenceIndex(org).sources.size,2);
  assert.deepEqual(links[0].references.map(r=>r.url),[reddit,x]);
  assert.equal(links[0].tagIds.length,2);
  return links;
}
test('3 links, 4 references survive reload, streaming export and repeated restore',async()=>{
  const {ws} = sample();
  const before = check(ws);
  const reloaded = migrateWorkspace(structuredClone(ws));
  check(reloaded);
  const file = serializeBackup(exportWorkspace(reloaded));
  assert.doesNotMatch(await file.text(),/private/);
  const data = await readBackup(file);
  const restored = planWorkspaceImport(emptyWorkspace(),data).next;
  assert.deepEqual(check(restored).map(l=>[l.id,l.createdAt,l.references]),before.map(l=>[l.id,l.createdAt,l.references]));
  check(planWorkspaceImport(restored,data).next);
  assert.doesNotMatch(JSON.stringify(selectionBackup(ws,new Set(['0/0']))),/reddit|x.com/);
  if (process.env.ORGANUM_FIXTURE) (await import('node:fs')).writeFileSync(process.env.ORGANUM_FIXTURE,JSON.stringify(JSON.parse(await file.text()),null,2));
});
test('legacy, privacy, sensitive URLs and optional references',()=>{
  assert.equal(referenceIndex(migrateWorkspace({spaces:[]}).organizations[0]).sources.size,0);
  const {base} = sample();
  assert.doesNotMatch(JSON.stringify(validateCollection({...base,keep:false})),/reddit|private|references/);
  for(const url of ['https://u:p@host/','https://host/?access_token=a','https://host/#code=b','https://host/?next=https%3A%2F%2Fsite.example%2F%3Ftoken%3Dsecret','https://host/?x-amz-security-token=secret','https://host/?assertion=value','javascript:void(0)']) assert.equal(sourceUrl(url),'');
});
test('duplicate sources, partial rejection, stale destination and undo',()=>{
  const {ws,org,base,second,result} = sample();
  assert.equal(collect(ws,second).skipped,1);
  check(ws);
  assert.throws(()=>undoCollection({...ws,revision:99},result));
  undoCollection(ws,result);
  assert.equal(referenceIndex(org).sources.size,1);
  removeReference(allLinks(org)[0].link,reddit);
  assert.equal(referenceIndex(org).sources.get(reddit).links.size,2);
  assert.throws(()=>collect(ws,validateCollection({...base,collectionId:'gone'})));
  const row = {url:'https://example.com/a?x=1#abc',references:[{url:x}]};
  const saved = collect(ws,validateCollection({...base, name:'Other',rows:[row,row,{url:'file:///bad'}]}));
  assert.deepEqual(saved.rejected,[2]);
  assert.equal(saved.inserted.length,1);
  assert.equal(saved.references,1);
});
import { connectionIndex } from '../src/connection-index.js';
import { searchWorkspace } from '../src/workspace-search.js';
import { organizeCapturedLink } from '../src/extension/capture.js';
import { makeOrganization } from '../src/organizations.js';

test('graph, origin search and cross-organization move share the same link ID',async()=>{
  const {org,ws,first}=sample();
  const id=first.inserted[0], graph=connectionIndex(org);
  assert.deepEqual(graph.nodes.get('link:'+id).edges.map(e=>e.reason),['member','tag','tag','source','source']);
  assert.equal(graph.references,4);
  assert.equal(graph.nodes.get('source:'+reddit).edges.length,3);
  const matches=await searchWorkspace(ws,'x.com tools.example #Notas');
  assert.equal(matches[0].id,id);
  const other=makeOrganization('Other','other');
  ws.organizations.push(other);
  organizeCapturedLink(ws,{id,organizationId:org.id},{organizationId:other.id,collectionId:other.spaces[0].collections[0].id});
  assert.equal(connectionIndex(other).references,2);
  assert.equal(connectionIndex(org).references,2);
  assert.equal(referenceIndex(other).links.get(id).link.references[1].url,x);
});

test('grouped graph, 30,000 links, 177 collections and 5 spaces',()=>{
  const org=makeOrganization('Scale');
  org.spaces=Array.from({length:5},(_,i)=>({id:'s'+i,name:'Space '+i,collections:[]}));
  org.tags=[{id:'a',name:'a'},{id:'b',name:'b'}];
  const collections=Array.from({length:177},(_,i)=>{
    const c={id:'c'+i,name:'Group '+i,links:[]};
    org.spaces[i%5].collections.push(c);
    return c;
  });
  for(let i=0;i<30000;i++)collections[i%177].links.push({
    id:'l'+i,title:'Tool '+i,url:'https://tools.example/'+i,tagIds:['a','b']
  });
  const graph=connectionIndex(org);
  assert.equal(graph.nodes.get(graph.root).edges.length,5);
  assert.equal(graph.collections,177);
  assert.equal(graph.links,30000);
  assert.equal(graph.nodes.get('space:s0').common.get('space:s1'),2);
});

test('undo removes only newly created records and tags',()=>{
  const {ws,org,base}=sample();
  const before=structuredClone(org);
  const receipt=collect(ws,validateCollection({...base,tags:['Fresh'],name:'Extra',rows:[{url:'https://new.example/'}]}));
  ws.revision++;
  undoCollection(ws,receipt);
  assert.deepEqual(org,before);
});

test('0, 1, 2 and 6 references remain distinct for one target',()=>{
  for(const n of [0,1,2,6]){
    const {ws,org,base}=sample();
    const references=Array.from({length:n},(_,i)=>({url:'https://source.example/'+i}));
    const receipt=collect(ws,validateCollection({...base,name:'More',rows:[{url:'https://new.example',references}]}));
    assert.equal(receipt.references,n);
    assert.equal(connectionIndex(org).references,4+n);
  }
});
import { archiveItem, restoreItem } from '../src/archive.js';
test('archived references survive backup but stay out of the live graph',async()=>{
  const {ws,org,first}=sample();
  const {key}=archiveItem(org,'link',first.inserted[0]);
  assert.equal(connectionIndex(org).references,2);
  const data=await readBackup(serializeBackup(exportWorkspace(ws)));
  const restored=planWorkspaceImport(emptyWorkspace(),data).next.organizations[0];
  assert.equal(connectionIndex(restored).references,2);
  restoreItem(restored,key);
  assert.equal(connectionIndex(restored).references,4);
  assert.deepEqual(allLinks(restored).find(i=>i.link.title==='Notebook Navigator').link.references.map(r=>r.url),[reddit,x]);
});

test('dock review distinguishes saved, skipped and pending rows and safely undoes an inbox creation',()=>{
  const ws=emptyWorkspace(),org=ws.organizations[0],space=org.spaces[0];
  space.collections=[]; // Exercise a library without a pre-existing inbox.
  const base={requestId:'dock-test-01',organizationId:org.id,spaceId:space.id};
  collect(ws,validateCollection({...base,name:'Other',rows:[rows[1]]}));
  ws.revision++;
  const receipt=collect(ws,validateCollection({...base,quickSave:true,rows}));
  ws.revision++;
  assert.deepEqual(receipt.savedIndexes,[0,2]);
  assert.deepEqual(receipt.rejected,[1]);
  assert.equal(space.collections.find(c=>c.id===receipt.collectionId).sourceKey,'organum:organize-later');
  const concurrent=structuredClone(ws);
  const retry=collect(concurrent,validateCollection({...base,quickSave:true,rows:rows.map(row=>({...row,copy:true}))}));
  assert.equal(retry.skipped,2);
  assert.deepEqual(retry.savedIndexes,[1]);
  concurrent.revision++;
  assert.throws(()=>undoCollection(concurrent,receipt));
  undoCollection(ws,receipt);
  assert.equal(space.collections.length,1);
  assert.equal(space.collections[0].links[0].url,rows[1].url);
});
test('quick undo across revisions preserves unrelated changes and rejects an edited group',()=>{
  const ws=emptyWorkspace(),org=ws.organizations[0],space=captureInbox(org).space;
  const command=validateCollection({organizationId:org.id,spaceId:space.id,quickSave:true,requestId:'quick-check',rows});
  const result=collect(ws,{...command,quickKind:'tabs'});
  ws.revision+=2;
  org.name='Biblioteca nueva';
  const edited=structuredClone(ws);
  allLinks(edited.organizations[0])[0].link.title='Manual edit';
  assert.throws(()=>undoCollection(edited,result));
  assert.equal(allLinks(edited.organizations[0]).length,rows.length);
  undoCollection(ws,result);
  assert.equal(allLinks(org).length,0);
  assert.equal(org.name,'Biblioteca nueva');
});
