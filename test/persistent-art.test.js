import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coverEntity,previewMetadata} from '../src/preview-metadata.js';
const product='https://www.amazon.com.mx/Camera/dp/B012345678/ref=search?qid=1';
const track='https://open.spotify.com/intl-es/track/0123456789012345678901?si=abc';
test('Spotify public artwork lookup strips share data for supported items',()=>{
  for(const kind of ['track','album','artist','playlist','episode','show']){
    assert.equal(coverEntity(track.replace('track',kind)).url,'https://open.spotify.com/'+kind+'/0123456789012345678901');
  }
  for(const url of [track+'&token=a',track.replace('.com/','.com.evil/'),track.replace('/track/','/user/'),product.replace('amazon','notamazon')])assert.equal(coverEntity(url),undefined);
});
test('Amazon main product beats social preview and related products',()=>{
  const html='<meta property="og:image" content="https://example.org/site.jpg"><img width="600" height="300" src="/other.jpg"><img id="landingImage" data-a-dynamic-image=\'{&quot;https://example.org/s.jpg&quot;:[100,100],&quot;https://example.org/l.jpg&quot;:[900,800]}\' src="https://example.org/thumb.jpg">';
  assert.equal(previewMetadata(html,product).image,'https://example.org/l.jpg');
  assert.equal(previewMetadata(html.replace('id=', 'data-old-hires="https://example.org/full.jpg" id='),product).image,'https://example.org/full.jpg');
});
test('ambiguous recommendations never become a product or album cover',()=>{
  for(const url of [product,track]){
    assert.equal(previewMetadata('<img width="600" height="600" src="/wrong.jpg">',url).image,'');
    const tag='<script type="application/ld+json">'+JSON.stringify({url:coverEntity(url).url,image:'https://example.org/main.jpg'})+'</script>';
    assert.equal(previewMetadata(tag,url).image,'https://example.org/main.jpg');
  }
});
