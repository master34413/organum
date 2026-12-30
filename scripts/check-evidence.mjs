import assert from 'node:assert/strict';
import {emptyWorkspace,exportWorkspace} from '../src/organizations.js';
import {parseDocument,planWorkspaceImport} from '../src/imports.js';
import {allLinks} from '../src/library.js';
import {observed,editTitle,improveTitle} from '../src/link-evidence.js';
import {validateCollection,collect,undoCollection} from '../src/extension/collector-model.js';
import {capturePage} from '../src/extension/capture.js';

const ws=emptyWorkspace(),org=ws.organizations[0],space=org.spaces[0];
const url='https://example.org/item/1';
const request={requestId:'test-metadata',organizationId:org.id,spaceId:space.id,quickSave:true};
const command=validateCollection({...request,rows:[
  {url,title:'Early',titleScore:60,author:'Editor',authorScore:80,kind:'product'},
  {url,title:'Better',titleScore:80,description:'Product description',descriptionScore:90},
  {url,title:'Later',titleScore:80},
  {url,title:'Fake manual',titleScore:100}
]});
assert.equal(command.rows.length,1);
collect(ws,command);
const link=allLinks(org)[0].link;
assert.equal(link.title,'Better');
assert.equal(link.evidence.author.value,'Editor');
assert.equal(link.evidence.description.value,'Product description');
assert.equal(link.evidence.kind.value,'product');
assert.equal(improveTitle(link,'Log in'),false);
assert.equal(improveTitle(link,'Better metadata'),true);
assert.equal(improveTitle(link,'Same rank'),false);
assert.equal(improveTitle({url,title:'Legacy'},'Late'),false);
link.title='example.org';
editTitle(link,true);
assert.equal(improveTitle(link,'Late preview'),false);
assert.equal(link.title,'example.org');
const second='https://example.org/2';
const single=capturePage(ws,{organizationId:org.id,quickSave:true,url:second,title:'Article',evidence:observed({titleScore:80,kind:'article',author:'Ada',authorScore:90})});
assert.equal(JSON.parse(single.expected).evidence.author.value,'Ada');
const restored=planWorkspaceImport(emptyWorkspace(),parseDocument(JSON.parse(JSON.stringify(exportWorkspace(ws))))).next;
const links=restored.organizations.flatMap(o=>allLinks(o).map(r=>r.link));
assert.equal(links.length,2);
assert.deepEqual(links.find(l=>l.url===url).evidence,link.evidence);
assert.equal(improveTitle(links.find(l=>l.url===url),'Late preview'),false);
assert.equal(links.find(l=>l.url===second).evidence.author.value,'Ada');
const ws2=emptyWorkspace(),other=ws2.organizations[0];
const reversible=collect(ws2,{...command,organizationId:other.id,spaceId:other.spaces[0].id});
ws2.revision=reversible.revision;
undoCollection(ws2,reversible);
assert.equal(allLinks(other).length,0);
let release;
const late=new Promise(resolve=>{release=resolve;}).then(value=>improveTitle(race,value));
const race={url,title:'Early',evidence:observed({titleScore:60})};
editTitle(race,true);
race.title='My title';
release('Late result');
assert.equal(await late,false);
assert.equal(race.title,'My title');
console.log('Evidence, title protection, backup and undo OK');
