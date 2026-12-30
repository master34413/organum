import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveX,readRedirect} from '../src/extension/x-redirect.js';

test('short links accept matching HTML redirects and reject conflicts or unsafe destinations',()=>{
  const meta='<meta http-equiv="refresh" content="0;URL=https://example.com/demo?a=1&amp;b=2">';
  assert.equal(readRedirect(meta),'https://example.com/demo?a=1&b=2');
  assert.equal(readRedirect('location.replace("https://example.net/")'),'https://example.net/');
  assert.equal(readRedirect(meta+'location.replace("https://example.net/")'),undefined);
  for(const bad of ['http://localhost/','https://t.co/test','https://github.com/x/…','https://example.com/?token=a','javascript:evil()'])
    assert.equal(readRedirect('location.replace("'+bad+'")'),undefined);
});
test('only contact t.co without cookies or following redirects, bound response size',async t=>{
  const mock=t.mock.method(globalThis,'fetch',(url,opts)=>{
    assert.equal(url,'https://t.co/test');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'manual');
    assert.equal(opts.referrerPolicy,'no-referrer');
    return new Response(' '.repeat(32769)+'location.replace("https://example.net/")',{headers:{'Content-Type':'text/html'}});
  });
  for(const url of ['https://t.co.evil.org/test','https://t.co/test?x','https://t.co/test'])assert.equal(await resolveX(url),undefined);
  assert.equal(mock.mock.callCount(),1);
});
