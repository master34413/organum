import test from 'node:test';
import assert from 'node:assert/strict';
import {unwrap,absoluteDestination,indirect} from '../src/extension/redirects.js';
import {identity} from '../src/extension/smart-target.js';
import {publicPreviewUrl} from '../src/preview-metadata.js';
import {validateCollection} from '../src/extension/collector-model.js';

const target='https://github.com/team/tool/blob/main/app.js?raw=1#L42';
const wrap=(base,value=target)=>base+encodeURIComponent(value);
const google='https://www.google.com/url?q=';
test('only exact redirects decode one field per hop and preserve destinations',()=>{
  for(const route of [google,'https://l.instagram.com/?u=','https://l.facebook.com/l.php?u=',
    'https://www.youtube.com/redirect?q=','https://out.reddit.com/?url=']){
    const url=wrap(route);
    assert.equal(unwrap(new URL(url)).href,target);
    assert.equal(identity(url),identity(target));
  }
  const two=wrap(google,wrap('https://l.instagram.com/?u='));
  assert.equal(unwrap(new URL(two)).href,target);
  const four=wrap(google,wrap(google,two));
  assert.equal(unwrap(new URL(four)).href,four);
});
test('invalid, ambiguous, signed and unrelated wrappers remain unchanged',()=>{
  for(const url of [wrap(google)+'&url='+encodeURIComponent(target),wrap(google)+'&q=second',wrap(google)+'#frag',
    wrap(google)+'&signature=opaque',wrap('https://www.google.com.example/url?q='),wrap('https://other.example/?url='),
    wrap(google,'javascript:alert(1)'),wrap(google,'https://foo:bar@github.com/'),wrap(google,'http://127.0.0.1/'),
    wrap(google,'https://github.com/demo/…'),wrap(google,'https://x.local/path'),wrap(google,'//example.org')]){
    assert.equal(unwrap(new URL(url)).href,new URL(url).href);
  }
  for(const url of ['https://github.com/a/...','https://example.org/a%E2%80%A6','https://example.org/a%0d',
    'https://example.org/a%2E%2e%2E','https://[::1]/','https://localhost/','https://example.org/a b'])assert.equal(absoluteDestination(url),undefined);
});
test('comparison ignores known tracking only and retains the first actual address',()=>{
  const base='https://store.example/item?size=L&variant=a%20b';
  const tracked=base+'&utm_source=social&fbclid=123';
  assert.equal(identity(base),identity(tracked));
  const rows=validateCollection({requestId:'test-redirects',rows:[tracked,base].map(url=>({url,title:'Item'}))}).rows;
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,tracked);
  for(const suffix of ['&page=2','&t=30','#fragment','&sort=name','&utm_custom=1'])assert.notEqual(identity(base+suffix),identity(base));
  for(const signed of [base+'&X-Amz-Signature=s','https://www.youtube.com/watch?v=abcdefghijk&sig=x','https://instagram.com/demo/?token=x']){
    assert.equal(identity(signed+'&utm_source=test'),signed+'&utm_source=test');
  }
});
test('short URLs do not trigger automatic preview requests or merge by prefix',()=>{
  for(const host of ['t.co','bit.ly','tinyurl.com','lnkd.in','is.gd','ow.ly']){
    const address='https://'+host+'/abc';
    assert.equal(indirect(new URL(address)),true);
    assert.equal(publicPreviewUrl(address),'');
    assert.notEqual(identity(address),identity(address+'D'));
  }
  assert.equal(indirect(new URL('https://t.co.example/abc')),false);
});
