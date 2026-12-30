import { allLinks, webUrl } from './library.js';

// A reviewed URL is the source key within one organization. Keeping the
// relationship on its owner makes partial exports and transfers self-contained.
export function sourceUrl(value) {
  if (!webUrl(value)) return '';
  const url = new URL(value);
  const sensitive = /token|secret|password|passwd|signature|session|auth|credential|api.?key|^key$|^code$|^sig$|^jwt$|^state$|email|^sid$/i;
  for (const [key, value] of url.searchParams) {
    if (sensitive.test(key) || /^(?:access_key|x-amz-.+|x-goog-.+|oauth|sso|assertion)$/i.test(key)) return '';
    // Reject nested sign-in redirects without changing the identity of a source.
    if (/[?&#](?:access_token|token|password|secret|code|session|signature|api_key|auth|email)=/i.test(decodeSafe(value))) return '';
  }
  if (url.hash && /[=?&]|:~:text/i.test(decodeSafe(url.hash))) return '';
  return url.href;
}

function decodeSafe(value) {
  try { return decodeURIComponent(value); } catch { return '='; }
}

function review(item) {
  const url = sourceUrl(item?.url);
  if (!url) return;
  const kind = ['comment','post','section'].includes(item.kind) ? item.kind : 'page';
  return {url,kind};
}

export function reviewedReferences(items) {
  const unique = new Map();
  if (Array.isArray(items)) for (const item of items) {
    const ref = review(item);
    if (ref && !unique.has(ref.url)) unique.set(ref.url,ref);
  }
  return [...unique.values()];
}

export function mergeReferences(link, items, capturedAt) {
  const added = [];
  if (!Array.isArray(items)) return added;
  const seen = new Set(link.references?.map(r => r.url));
  for (const item of items) {
    const reviewed = review(item);
    if (!reviewed) continue;
    const {url,kind} = reviewed;
    const at = capturedAt ?? item?.at;
    if (!url || seen.has(url) || typeof at !== 'string' || !Number.isFinite(Date.parse(at))) continue;
    const reference = {url, kind, at:new Date(at).toISOString()};
    if (Number.isSafeInteger(item.position) && item.position >= 0) reference.position = item.position;
    (link.references ??= []).push(reference);
    seen.add(url);
    added.push(reference);
  }
  return added;
}

export function referenceIndex(org) {
  const sources = new Map(), links = new Map();
  for (const item of allLinks(org)) {
    links.set(item.link.id, item);
    for (const ref of item.link.references || []) {
      if (!sources.has(ref.url)) sources.set(ref.url, {id:ref.url, kind:ref.kind, links:new Set()});
      sources.get(ref.url).links.add(item.link.id);
    }
  }
  return {links, sources};
}

export function removeReference(link, url) {
  link.references = (link.references || []).filter(ref => ref.url !== url);
  if (!link.references.length) delete link.references;
}
