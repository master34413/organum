import test from 'node:test';
import assert from 'node:assert/strict';
import {bundledIcon} from '../src/local-icons.js';
import {classify,fitArtwork} from '../src/extension/adapters/index.js';

const target=path=>classify('https://'+path);
test('Amazon isolates stores, ASINs, sellers and protected URLs',()=>{
  assert.equal(bundledIcon('https://www.amazon.co.uk/'),'/site-icons/amazon.ico');
  assert.equal(bundledIcon('https://amazon.co.uk.example.org/'),'');
  assert.equal(fitArtwork('post','https://www.pinterest.com/pin/123'),true);
  assert.equal(fitArtwork('post','https://example.org/pin/123'),false);
  const a=target('amazon.es/dp/B012345678');
  assert.equal(a.kind,'product');
  assert.equal(a.key,target('www.amazon.es/Camera/dp/B012345678/ref=x?qid=1').key);
  assert.equal(a.key,target('amazon.es/gp/product/B012345678').key);
  for(const path of ['amazon.com/dp/B012345678','amazon.es/dp/B012345679','amazon.es/dp/B012345678?smid=123','amazon.es/dp/B012345678?sig=x','amazon.es.evil.example/dp/B012345678'])
    assert.notEqual(a.key,target(path).key);
  assert.equal(target('amazon.es/dp/short').kind,'link');
});
test('Pinterest distinguishes pins, profiles, boards and stores',()=>{
  assert.equal(target('pinterest.es/pin/123').key,target('www.pinterest.com/pin/123/').key);
  assert.equal(target('pinterest.com/ana/').kind,'profile');
  assert.equal(target('pinterest.com/ana/art/').kind,'link');
  assert.notEqual(target('pinterest.com/pin/123').key,target('shop.example/pin/123').key);
});
test('TikTok media identities do not collapse into their creator',()=>{
  const rows=['@ana','@ana/video/123','@ana/photo/123'].map(p=>target('tiktok.com/'+p));
  assert.deepEqual(rows.map(r=>r.kind),['profile','video','post']);
  assert.equal(new Set(rows.map(r=>r.key)).size,3);
});
test('Facebook groups, reels, posts, profiles and external links',()=>{
  for(const [path,kind] of [['groups/123','community'],['groups/123/posts/456','post'],['reel/123','reel'],['watch/?v=234','video'],['profile.php?id=123','profile'],['watch/?v=1&v=2','link']])
    assert.equal(target('m.facebook.com/'+path).kind,kind);
  assert.equal(target('l.facebook.com/l.php?u=https%3A%2F%2Fexample.org').key,'https://example.org/');
});
test('opaque short links stay unresolved',()=>{
  for(const h of ['amzn.to','pin.it','vm.tiktok.com','vt.tiktok.com'])assert.equal(target(h+'/abc').kind,'unknown');
});

import {trustedArt,tiktokEmbed,blockedMetadata} from '../src/extension/artwork.js';
test('CDN hints must belong to the destination platform',()=>{
  for(const [page,cdn] of [['www.amazon.com.mx','m.media-amazon.com'],['mx.pinterest.com','i.pinimg.com'],['open.spotify.com','i.scdn.co'],['www.facebook.com','scontent.fbcdn.net'],['www.instagram.com','scontent.cdninstagram.com'],['www.tiktok.com','p16.tiktokcdn.com']]){
    const url='https://'+page+'/item';
    assert.equal(trustedArt(url,'https://'+cdn+'/image.jpg'),true);
    assert.equal(trustedArt(url,'https://'+cdn+'.example.org/image.jpg'),false);
    assert.equal(trustedArt(url,'https://user@'+cdn+'/image.jpg'),false);
  }
});
test('login walls and opaque links do not become page artwork',()=>{
  assert.ok(blockedMetadata('https://www.facebook.com/groups/2','Log into Facebook'));
  assert.ok(blockedMetadata('https://instagram.com/p/abc/','Iniciar sesión'));
  assert.ok(!blockedMetadata('https://example.org/','Facebook'));
  assert.equal(tiktokEmbed('https://vm.tiktok.com/demo'),undefined);
  assert.equal(tiktokEmbed('https://www.tiktok.com/@demo/video/123?token=private'),undefined);
  assert.ok(!tiktokEmbed('https://www.tiktok.com/@demo/video/123?share=private').includes('private'));
});
test('localized Spotify identities and regional pin IDs converge',()=>{
  assert.equal(target('open.spotify.com/intl-es/track/0123456789012345678901?si=a').key,target('open.spotify.com/track/0123456789012345678901').key);
  assert.equal(target('mx.pinterest.com/pin/123/').key,target('pinterest.com/pin/123').key);
});

test('X handles match case-insensitively and only accept profile images',()=>{
  const page='https://x.com/Digitalli509';
  assert.equal(classify(page).key,classify('https://x.com/digitalli509/').key);
  assert.ok(trustedArt(page,'https://pbs.twimg.com/profile_images/123/avatar_normal.jpg'));
  assert.ok(!trustedArt(page,'https://pbs.twimg.com/media/post.jpg'));
  assert.ok(!trustedArt(page,'https://pbs.twimg.com.example.org/profile_images/1/avatar.jpg'));
});
