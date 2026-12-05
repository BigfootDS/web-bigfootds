import assert from 'node:assert/strict';
import test from 'node:test';
import { createPublicNewsFeedItems, getPublishedLegacyNewsRedirects } from '../src/lib/news-legacy-redirects.mjs';

const posts = [
  { id: '6b13a2ab6dbc48bdf20a9c2f', publishAt: '2024-12-29T12:00:00.000Z', content: { title: 'Website Overhaul', summary: 'A & B' } },
  { id: '6b13a3156dbc48bdf20a9c32', publishAt: '2024-12-31T12:00:00.000Z', content: { title: '2024 Year In Review', summary: 'Review' } },
  { id: '6b13a3886dbc48bdf20a9c36', publishAt: '2025-12-31T12:00:00.000Z', content: { title: '2025 Year In Review', summary: 'Review' } }
];

test('maps every migrated legacy URL to its current canonical public article', () => {
  assert.deepEqual(getPublishedLegacyNewsRedirects(posts), [
    { slug: '2024-12-29-website-overhaul', target: '/news/6b13a2ab6dbc48bdf20a9c2f/' },
    { slug: '6abc9266f576bac82f5f8fe3', target: '/news/6b13a2ab6dbc48bdf20a9c2f/' },
    { slug: '2024-12-31-2024-year-in-review', target: '/news/6b13a3156dbc48bdf20a9c32/' },
    { slug: '6abc934df576bac82f5f8fe5', target: '/news/6b13a3156dbc48bdf20a9c32/' },
    { slug: '2025-12-31-2025-year-in-review', target: '/news/6b13a3886dbc48bdf20a9c36/' },
    { slug: '6abc93e9f576bac82f5f8fe6', target: '/news/6b13a3886dbc48bdf20a9c36/' }
  ]);
});

test('unpublishing a target removes its legacy redirect without retaining old article data', () => {
  assert.deepEqual(getPublishedLegacyNewsRedirects([]), []);
  assert.deepEqual(getPublishedLegacyNewsRedirects([posts[2], { id: 'ffffffffffffffffffffffff' }]), [
    { slug: '2025-12-31-2025-year-in-review', target: '/news/6b13a3886dbc48bdf20a9c36/' },
    { slug: '6abc93e9f576bac82f5f8fe6', target: '/news/6b13a3886dbc48bdf20a9c36/' }
  ]);
});

test('a public article at a previous ID retains its canonical route', () => {
  const redirects = getPublishedLegacyNewsRedirects([posts[0], { id: '6abc9266f576bac82f5f8fe3' }]);
  assert.deepEqual(redirects, [{ slug: '2024-12-29-website-overhaul', target: '/news/6b13a2ab6dbc48bdf20a9c2f/' }]);
});

test('RSS uses canonical News URLs, summaries and preserved publication dates', () => {
  const items = createPublicNewsFeedItems(posts);
  assert.deepEqual(items[0], { title: 'Website Overhaul', description: 'A & B',
    pubDate: new Date('2024-12-29T12:00:00.000Z'), link: '/news/6b13a2ab6dbc48bdf20a9c2f/' });
  assert.equal(items.length, 3);
  assert.deepEqual(createPublicNewsFeedItems([]), []);
});
