import { webUrl } from './library.js';

// Both the HTML reader and the browser adapter supply flat rows with folder paths.
export function bookmarkPreview(rows, existingUrls = [], keepCopies = false, loose = "Sin carpeta") {
  const key = value => webUrl(value) ? new URL(value).href : '';
  const seen = new Set();
  for (const url of existingUrls) seen.add(key(url));
  const groups = new Map();
  let duplicates = 0, invalid = 0, accepted = 0;
  for (const { path = [], title, url } of rows) {
    const href = key(url);
    if (!href) { invalid++; continue; }
    if (!keepCopies && seen.has(href)) { duplicates++; continue; }
    seen.add(href);
    const id = JSON.stringify(path);
    if (!groups.has(id)) groups.set(id, { name: path.join(' / ') || loose, links: [] });
    groups.get(id).links.push({ title: title?.trim() || new URL(href).hostname, url: href });
    accepted++;
  }
  return { groups: [...groups.values()], accepted, duplicates, invalid };
}
