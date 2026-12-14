import test from 'node:test';
import assert from 'node:assert/strict';
import { newsCover } from '../src/lib/public-news.mjs';

const prefix = 'https://news.example.test/api/v1/news/media/';
const image = { type: 'image', attrs: { assetId: 'nma_0123456789abcdef0123456789abcdef' } };

test('cards and articles pick the first published image, including a gallery, or use site artwork', () => {
  assert.equal(newsCover({ content: {} }, prefix), '/OpenGraphFallback.png');
  const cover = (...content) => newsCover({ content: { document: { content } } }, prefix);
  assert.equal(cover({ type: 'paragraph' }), '/OpenGraphFallback.png');
  assert.equal(cover({ type: 'paragraph' }, image), prefix + image.attrs.assetId);
  assert.equal(cover({ type: 'imageGallery', content: [image] }), prefix + image.attrs.assetId);
  assert.throws(() => cover({ ...image, attrs: { assetId: 'https://outside.test/image' } }), /safe News media/);
});
