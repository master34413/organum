import {allLinks} from './library.js';

// Group by the exact reviewed source, never by site or batch alone.
export function relatedBySource(org, current) {
  const groups = new Map((current.references || []).map(ref => [ref.url, new Map()]));
  if (!groups.size) return groups;
  const self = new URL(current.url).href;
  for (const item of allLinks(org)) {
    for (const ref of item.link.references || []) {
      const group = groups.get(ref.url);
      if (!group) continue;
      const url = new URL(item.link.url).href;
      if (url === self || group.has(url)) continue;
      group.set(url, {...item, ref});
    }
  }
  for (const [source, group] of groups) {
    const items = [...group.values()];
    const ordered = items.every(item => Number.isSafeInteger(item.ref.position));
    groups.set(source, items.sort((a,b) =>
      (ordered ? a.ref.position - b.ref.position : 0) || Date.parse(a.ref.at) - Date.parse(b.ref.at)));
  }
  return groups;
}
