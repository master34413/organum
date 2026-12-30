import {restoreEvidence,combine,observed} from '../link-evidence.js';
import {identity,detectionCore} from './smart-target.js';
import {captureInbox,ensureCaptureInbox} from '../organize-later.js';
import {folderSymbol} from '../folder-symbols.js';
import { tr } from '../i18n.js';
import { allLinks, findSpace, makeCollection, newId, text, webUrl } from '../library.js';
import { checkedName, colors, fail } from '../collection-actions.js';
import { findOrganization } from '../organizations.js';
import { mergeReferences, reviewedReferences } from '../references.js';
import { assignTagNames, checkedTagName } from '../tags.js';
import { invalidateSearch } from '../search-index.js';

const conflict = () => fail(tr('El destino cambió. Vuelve a elegirlo.'));
export function validateCollection(input) {
  if (!/^[\w-]{8,100}$/.test(text(input?.requestId)) || !Array.isArray(input.rows) || !input.rows.length) conflict();
  const rows = new Map(), titles = new Map(), rejected = [];
  input.rows.forEach((item,i) => {
    if (!webUrl(item?.url)) { rejected.push(i); return; }
    const url = new URL(item.url).href;
    const key = identity(url);
    const incoming=restoreEvidence(item.evidence)||observed(item);
    const rawScore=incoming.title?.score;
    const score = [10,30,60,80,90].includes(rawScore) ? rawScore : 60;
    const title=detectionCore.titleField(url,text(item.title),score);
    const best=detectionCore.better(titles.get(key),title);
    incoming.title=observed({titleScore:title.score}).title;
    titles.set(key,best);
    const row = rows.get(key) || {url,
      existingId:text(item.existingId), copy:item.copy === true, index:i};
    if (input.keep === true && Array.isArray(item.references)) {
      if (Number.isSafeInteger(item.position) && item.position>=0) row.position ??= item.position;
      row.references = reviewedReferences([...(row.references || []), ...item.references]);
    }
    row.evidence=combine(row.evidence,incoming);
    row.title = best.value;
    rows.set(key,row);
  });
  return {requestId:text(input.requestId), organizationId:text(input.organizationId),
    quickSave:input.quickSave===true,spaceId:text(input.spaceId), collectionId:text(input.collectionId), name:text(input.name),color:input.color,iconId:input.iconId,
    tags:(input.tags || []).map(t=>checkedTagName(text(t))), rows:[...rows.values()], rejected};
}

export function collect(workspace, command) {
  const org = findOrganization(workspace,command.organizationId);
  const space = org && findSpace(org,command.spaceId);
  if (!space) conflict();
  if(command.quickSave && captureInbox(org).space!==space) conflict();
  const target = command.quickSave?captureInbox(org).collection:space.collections.find(c=>c.id===command.collectionId);
  if (!target && command.collectionId) conflict();
  const locations = new Map(), byId = new Map(), anywhere = new Set(), here = new Set();
  for (const {link,collection} of allLinks(org)) {
    if (!webUrl(link.url)) continue;
    const url = identity(link.url);
    byId.set(link.id,link);
    locations.set(link.id,collection.id);
    anywhere.add(url);
    if (collection===target) here.add(url);
  }
  const at = new Date().toISOString(), oldTags = new Set(org.tags.map(t=>t.id));
  const result = {organizationId:org.id, spaceId:space.id, collectionId:target?.id,
    inserted:[], appended:[], rejected:[...command.rejected], skipped:0, references:0,
    revision:workspace.revision+1};
  let collection = target;
  for (const row of command.rows) {
    let link;
    if (row.existingId) {
      link = byId.get(row.existingId);
      if (!link || identity(link.url) !== identity(row.url)) { result.rejected.push(row.index); continue; }
    } else {
      if (here.has(identity(row.url))) { result.skipped++; continue; }
      if (anywhere.has(identity(row.url)) && !row.copy) { result.rejected.push(row.index); continue; }
      if (!collection) {
        if(command.quickSave)collection=ensureCaptureInbox(org).collection;
        else {
        collection = makeCollection(checkedName(command.name,space.collections));
        if(Object.hasOwn(colors,command.color))collection.color=command.color;
        if(folderSymbol(command.iconId)!=='folder')collection.iconId=command.iconId;
        space.collections.unshift(collection);
        }
        result.collectionId = collection.id;
        result.created = true;
      }
      link = {id:newId(),url:row.url,title:row.title,evidence:row.evidence,createdAt:at,dateSource:'captured'};
      if(command.quickSave&&command.quickKind)link.quickGroup={id:command.requestId,kind:command.quickKind};
      assignTagNames(org,link,command.tags);
      collection.links.push(link);
      result.inserted.push(link.id);
      (result.savedIndexes??=[]).push(row.index);
      here.add(identity(link.url));
    }
    const added = mergeReferences(link,row.references?.map(ref=>({...ref,position:row.position ?? row.index})),at).length;
    result.references += added;
    if (row.existingId) {
      if (added) {
        result.appended.push({id:link.id,count:added});
        result.referenceCollectionId ??= locations.get(link.id);
      }
      else result.skipped++;
    }
  }
  if (!result.inserted.length && result.appended.length) result.collectionId=result.referenceCollectionId;
  if(command.quickKind&&result.inserted.length){
    const ids=new Set(result.inserted);
    result.quickSnapshot=collection.links.filter(link=>ids.has(link.id)).map(link=>JSON.stringify(link));
  }
  result.newTags = org.tags.filter(t=>!oldTags.has(t.id)).map(t=>t.id);
  invalidateSearch(org);
  return result;
}

// Receipts are read from IndexedDB by the background, never supplied by a view.
// Across revisions only undo intact quick groups at their original destination.
export function undoCollection(workspace, receipt) {
  if (!receipt) conflict();
  const stale=workspace.revision!==receipt.revision;
  if(stale&&(!receipt.quickSnapshot?.length||receipt.appended.length||receipt.newTags.length)) conflict();
  const org = findOrganization(workspace,receipt.organizationId);
  const space = org && findSpace(org,receipt.spaceId);
  if (!space) conflict();
  const links = new Map(allLinks(org).map(({link})=>[link.id,link]));
  for (const {id,count} of receipt.appended) {
    const link = links.get(id);
    link.references.splice(-count);
    if (!link.references.length) delete link.references;
  }
  const target = space.collections.find(c=>c.id===receipt.collectionId);
  if(stale){
    const current=new Map(target?.links.map(link=>[link.id,link]));
    if(receipt.inserted.some((id,i)=>JSON.stringify(current.get(id))!==receipt.quickSnapshot[i])) conflict();
  }
  const inserted = new Set(receipt.inserted);
  if (target) target.links = target.links.filter(l=>!inserted.has(l.id));
  if (!stale && receipt.created && target && !target.links.length) space.collections.splice(space.collections.indexOf(target),1);
  org.tags = org.tags.filter(t=>!receipt.newTags.includes(t.id));
  invalidateSearch(org);
}
