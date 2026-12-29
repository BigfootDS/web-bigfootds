import assert from 'node:assert/strict';
import test from 'node:test';
import { liveContentLink, newsCandidates } from '../src/lib/news-legacy-redirects.mjs';

test('old slugs, public IDs and Event runs use fixed Pages destinations', () => {
  const link = path => liveContentLink(new URL(path, 'https://example.test'));
  const legacy = '2024-12-29-website-overhaul';
  assert.equal(link('/news/' + legacy + '/?accessToken=private'), '/news/article/?id=' + legacy);
  assert.deepEqual(newsCandidates(legacy), ['6b13a2ab6dbc48bdf20a9c2f']);
  assert.deepEqual(newsCandidates('6abc9266f576bac82f5f8fe3'), ['6abc9266f576bac82f5f8fe3', '6b13a2ab6dbc48bdf20a9c2f']);
  assert.equal(link('/news/' + 'a'.repeat(24)), '/news/article/?id=' + 'a'.repeat(24));
  const id = 'evt_' + 'b'.repeat(32);
  assert.equal(link('/events/' + id + '/?run=2026&other=x'), '/events/current/?id=' + id + '&run=2026');
  for (const path of ['/rss.xml', '/news/article/', '/news/invalid', '/events/current/', '/events/' + id + '?run=x&run=y', '/news/%2Fexample.org/']) {
    assert.equal(link(path), null);
  }
});
