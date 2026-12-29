import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_NEWS_LOCALE,
  fetchPublicNews,
  readNewsApiBaseUrl,
  readNewsArticle,
  readNewsListing
} from '../src/lib/public-news.mjs';

const firstId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const secondId = 'bbbbbbbbbbbbbbbbbbbbbbbb';

function publicPost(id, overrides = {}) {
  const { content: contentOverrides = {}, ...postOverrides } = overrides;

  return {
    category: 'release',
    content: {
      body: 'A public release body.',
      locale: DEFAULT_NEWS_LOCALE,
      summary: 'A public release summary.',
      title: 'A public release',
      ...contentOverrides
    },
    id,
    projectId: 'bigfootds',
    publishAt: '2026-09-12T00:00:00.000Z',
    tags: ['announcement'],
    ...postOverrides
  };
}

function page(results, nextCursor) {
  return {
    pagination: nextCursor === undefined ? {} : { nextCursor },
    results
  };
}

test('requires a bare public MS-News HTTP(S) origin', () => {
  assert.equal(readNewsApiBaseUrl('https://news.example.test/'), 'https://news.example.test');
  assert.throws(
    () => readNewsApiBaseUrl(undefined),
    /MS_NEWS_BASE_URL is required/
  );
  assert.throws(
    () => readNewsApiBaseUrl('https://news.example.test/api/v1/news'),
    /bare public HTTP\(S\) origin/
  );
  assert.throws(
    () => readNewsApiBaseUrl('https://user:password@news.example.test'),
    /bare public HTTP\(S\) origin/
  );
});

test('pages, validates, and sorts public locale-selected news deterministically', async () => {
  const requests = [];
  const listing = await fetchPublicNews({
    apiBaseUrl: 'https://news.example.test',
    fetchImpl: async (url) => {
      requests.push(url.toString());
      const cursor = url.searchParams.get('cursor');
      const response = cursor === null
        ? page([publicPost(firstId, { publishAt: '2026-09-11T00:00:00.000Z' })], 'next-page')
        : page([publicPost(secondId, { publishAt: '2026-09-12T00:00:00.000Z' })]);

      return new Response(JSON.stringify(response), { status: 200 });
    }
  });

  assert.deepEqual(requests, [
    'https://news.example.test/api/v1/news?locale=en-AU&limit=50',
    'https://news.example.test/api/v1/news?locale=en-AU&limit=50&cursor=next-page'
  ]);
  assert.deepEqual(listing.posts.map((post) => post.id), [secondId, firstId]);
  assert.equal(listing.locale, DEFAULT_NEWS_LOCALE);
  assert.equal(listing.mediaDeliveryBaseUrl, 'https://news.example.test/api/v1/news/media/');
});

test('derives a rich post listing body only from the validated document', async () => {
  const listing = await fetchPublicNews({
    apiBaseUrl: 'https://news.example.test',
    fetchImpl: async () => new Response(JSON.stringify(page([
      publicPost(firstId, {
        content: {
          body: 'Untrusted duplicate body',
          document: {
            content: [{
              content: [{ text: 'Safe static announcement', type: 'text' }],
              type: 'paragraph'
            }, {
              attrs: {
                alt: 'A verified release screenshot',
                assetId: 'nma_0123456789abcdef0123456789abcdef'
              },
              type: 'image'
            }],
            format: 'tiptap-json-v1',
            type: 'doc'
          }
        }
      })
    ])), { status: 200 })
  });

  assert.equal(listing.posts[0].content.body, 'Safe static announcement A verified release screenshot');
  assert.equal(listing.posts[0].content.document?.format, 'tiptap-json-v1');
});

test('fails rather than publishing malformed, duplicated, or looping public data', async () => {
  await assert.rejects(
    fetchPublicNews({
      apiBaseUrl: 'https://news.example.test',
      fetchImpl: async () => new Response(JSON.stringify(page([
        publicPost(firstId, { content: { locale: 'ja-JP' } })
      ])), { status: 200 })
    }),
    /while en-AU was requested/
  );

  await assert.rejects(
    fetchPublicNews({
      apiBaseUrl: 'https://news.example.test',
      fetchImpl: async () => new Response(JSON.stringify(page([], 'same-cursor')), { status: 200 })
    }),
    /repeated public news cursor/
  );
  await assert.rejects(
    fetchPublicNews({
      apiBaseUrl: 'https://news.example.test',
      fetchImpl: async () => new Response(JSON.stringify(page([
        publicPost(firstId, {
          content: {
            document: {
              content: [{ attrs: { src: 'https://untrusted.example/image.png' }, type: 'image' }],
              format: 'tiptap-json-v1',
              type: 'doc'
            }
          }
        })
      ])), { status: 200 })
    }),
    /unexpected rich content field/
  );
});

const apiBaseUrl = 'https://news.example.test';

test('a visit reads the chosen language, falls back per item and sends only public Fetcher metadata', async () => {
  const preferences = { locale: 'fr', region: 'CA' };
  const requests = [];
  const fetchImpl = async (url, init) => {
    const locale = url.searchParams.get('locale');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.deepEqual(init.headers, { accept: 'application/json', contentLanguage: locale, discoveryRegion: 'CA' });
    requests.push(locale);
    const translated = publicPost(firstId, {content: {locale}});
    return Response.json(page(locale === 'fr' ? [translated] : [translated, publicPost(secondId)]));
  };
  const list = await readNewsListing({apiBaseUrl, preferences, fetchImpl});
  assert.deepEqual(requests, ['fr', 'en-AU']);
  assert.deepEqual(list.posts.map(post => post.content.locale), ['en-AU', 'fr']);
  assert.throws(() => readNewsApiBaseUrl('http://news.example.test'));
});

test('detail rejects mismatched data, retries only missing translations and observes withdrawal', async () => {
  const options = {apiBaseUrl, id:firstId, locale:'fr'};
  let calls = 0;
  const missing = () => new Response(null, {status:404});
  const result = await readNewsArticle({...options, fetchImpl:async (url, init) => {
    calls++;
    assert.equal(url.pathname, '/api/v1/news/' + firstId);
    assert.equal(init.headers.discoveryRegion, undefined);
    return calls === 1 ? missing() : Response.json({result:publicPost(firstId)});
  }});
  assert.equal(result.post.content.locale, 'en-AU');
  assert.equal(await readNewsArticle({...options,fetchImpl:async () => missing()}), null);
  await assert.rejects(readNewsArticle({...options,locale:'en-AU',fetchImpl:async () => Response.json({result:publicPost(secondId)})}));
  await assert.rejects(readNewsArticle({...options, fetchImpl:async () => {calls++;return new Response(null, {status:503});}}));
  assert.equal(calls, 3);
  assert.equal(await readNewsArticle({...options,id:'../staff',fetchImpl:assert.fail}),null);
});

test('listing and detail use each parent language before Australian English', async () => {
  for (const [locale, parent] of [['zh-Hant-TW','zh-Hant'], ['en-NZ','en']]) {
    const requests = [];
    const fetchImpl = async url => {
      const requested = url.searchParams.get('locale');
      const result = publicPost(firstId, { content: { locale:requested } });
      if (url.pathname === '/api/v1/news') return Response.json(page(requested === locale ? [] : [result]));
      requests.push(requested);
      return requested === parent ? Response.json({result}) : new Response(null, {status:404});
    };
    const list = await readNewsListing({apiBaseUrl, preferences:{locale}, fetchImpl});
    assert.equal(list.posts[0].content.locale, parent);
    const article = await readNewsArticle({apiBaseUrl,id:firstId,locale,fetchImpl});
    assert.equal(article.post.content.locale, parent);
    assert.deepEqual(requests,[locale,parent]);
  }
});
