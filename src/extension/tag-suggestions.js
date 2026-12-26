import { tagKey } from '../tags.js';

const fold = s => tagKey(s).normalize('NFD').replace(/\p{M}/gu, '');
export function tagSuggestions(tags, selectedNames, input) {
  const prefix = fold(input);
  if (!prefix) return [];
  const used = new Set(selectedNames.map(tagKey));
  const results = [];
  for (const tag of tags) {
    if (used.has(tagKey(tag.name)) || !fold(tag.name).startsWith(prefix)) continue;
    results.push(tag);
    if (results.length === 5) break;
  }
  return results;
}
