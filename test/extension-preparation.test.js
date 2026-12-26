import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { folderSymbols, folderSymbol } from '../src/folder-symbols.js';
import { tagSuggestions } from '../src/extension/tag-suggestions.js';
import { bookmarkPreview } from '../src/bookmark-preview.js';

test('tag suggestions stay closed until typing and skip selected names', () => {
  const tags = ['Diseño', 'Diseño web', 'Ideas'].map(name => ({ name }));
  assert.deepEqual(tagSuggestions(tags, [], ' '), []);
  assert.deepEqual(tagSuggestions(tags, ['DISEÑO'], 'diseno'), [tags[1]]);
});
test('folder symbols are bundled locally and reject arbitrary markup', () => {
  for (const id of folderSymbols) assert.ok(existsSync('node_modules/lucide-static/icons/' + id + '.svg'), id);
  assert.equal(folderSymbol('<svg>'), 'folder');
  assert.equal(folderSymbol(undefined), 'folder');
  assert.equal(folderSymbol('plane'), 'plane');
});
test('bookmark preview preserves paths and fragments and counts excluded rows', () => {
  const rows = [
    {url:'https://example.org'},
    {url:'https://example.org/#one',path:['Diseño','Tipos']},
    {url:'https://example.org/#one'},
    {url:'https://example.org/?x=2'},
    {url:'javascript:void(0)'},
    {url:'https://a:b@example.org'}
  ];
  const preview = bookmarkPreview(rows, ['https://example.org/']);
  assert.deepEqual(preview.groups.map(g => g.name), ['Diseño / Tipos','Sin carpeta']);
  assert.deepEqual([preview.accepted,preview.duplicates,preview.invalid],[2,2,2]);
  assert.equal(bookmarkPreview(rows, [], true).accepted, 4);
});
