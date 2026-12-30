import test from 'node:test';
import assert from 'node:assert/strict';
import {installTargets} from '../src/extension/smart-target.js';
installTargets();
const {classify}=globalThis.__organumTargets;
delete globalThis.__organumTargets;

test('YouTube identity drops presentation parameters but preserves time and playlist',()=>{
  const video='https://www.youtube.com/watch?v=abcdefghijk';
  const key=classify(video).key;
  assert.equal(classify(video+'&pp=demo').key,key);
  assert.equal(classify('https://youtu.be/abcdefghijk?si=abc').key,key);
  for(const suffix of ['&t=90','&list=demo','#t=12'])assert.notEqual(classify(video+suffix).key,key);
});

test('classify by destination and reject lookalike hosts and reserved routes',()=>{
  for(const [url,kind] of Object.entries({
    'youtube.com.evil.example/watch?v=abcdefghijk':'link',
    'youtube.com/shorts/abcdefghijk':'short','youtube.com/@creator':'channel',
    'youtube.com/playlist?list=demo':'playlist','github.com/settings/profile':'link',
    'github.com/owner/project':'repo','github.com/owner/project/issues/42':'issue',
    'github.com/owner/project/blob/main/a.md':'file','github.com/owner':'profile',
    'reddit.com/r/foss':'community','reddit.com/r/foss/comments/a/topic/123':'comment',
    'x.com/i/status/123':'post','t.co/a':'unknown','docs.example/file.pdf':'document'
  }))assert.equal(classify('https://'+url).kind,kind,url);
});

test('adapter routing keeps aliases, ambiguous URLs and reserved pages separate',()=>{
  for(const [url,kind] of Object.entries({
    'mobile.twitter.com/author/status/123':'post','x.com/i/web/status/123':'post',
    'x.com/home':'link','www.instagram.com/direct/':'link',
    'instagram.com/demo/reel/abc/':'reel','instagram.com/p/abc/':'post',
    'old.reddit.com/r/web/comments/aa/topic/':'post',
    'github.com/demo/repo/tree/fix':'branch','github.com/demo/repo/pull/12':'pull',
    'github.com/demo/repo/releases/tag/1':'release',
    'youtube.com/watch?v=abcdefghijk&v=zzzzzzzzzzz':'link',
    'github.com.evil.test/demo/repo':'link'
  }))assert.equal(classify('https://'+url).kind,kind,url);
});
