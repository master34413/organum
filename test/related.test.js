import test from 'node:test';
import assert from 'node:assert/strict';
import {relatedBySource} from '../src/related.js';
import {mergeReferences} from '../src/references.js';
const post='https://x.com/test/status/123', other='https://x.com/test/status/456';
function make(position,url=post){
 const link={url:'https://example.org/'+position,id:String(position)};
 mergeReferences(link,[{url,kind:'post',position,at:'2026-01-02T12:00:00Z'}]);
 return link;
}
test('nine ordered destinations survive a collection move and duplicate copies',()=>{
 const links=Array.from({length:9},(_,i)=>make(i));
 const org={spaces:[{collections:[{links:[links[8],make(1,other)]},{links:[...links.slice(0,8),make(2),make(0)]}]}]};
 const rows=relatedBySource(org,links[0]).get(post);
 assert.deepEqual(rows.map(x=>x.link.id),['1','2','3','4','5','6','7','8']);
 assert.equal(rows.at(-1).collection,org.spaces[0].collections[0]);
});
test('independent sources, legacy references and missing origin',()=>{
 const current=make(0), peer=make(1,other);
 current.references.push(make(0,other).references[0]);
 delete peer.references[0].position;
 const org={spaces:[{collections:[{links:[current,peer]}]}]};
 const groups=relatedBySource(org,current);
 assert.equal(groups.get(post).length,0);
 assert.equal(groups.get(other).length,1);
 assert.equal(relatedBySource(org,{references:[]}).size,0);
});