import assert from 'node:assert/strict';
import test from 'node:test';
import { checkContent } from '../scripts/content-readiness.mjs';

const local = { live: 'http://127.0.0.1:5010', news: 'http://127.0.0.1:5011' };
const headers = {
  'access-control-allow-origin': 'https://bigfootds.com', 'access-control-allow-methods': 'GET',
  'access-control-allow-headers': 'ContentLanguage, DiscoveryRegion', 'cache-control': 'no-store'
};
const missing = () => Response.json({}, { status: 404, headers });

/** No public content is available. Negative controls must still reach each service. */
function empty(url, options) {
  if (options.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (url.pathname.endsWith('/news')) return Response.json({ results: [], pagination: {} }, { headers });
  if (url.pathname.endsWith('0')) return missing();
  return Response.json({ items: [] }, { headers });
}

test('validates both origins and the explicit mode before contacting any host', async () => {
  let count = 0;
  const fetchImpl = () => { count++; };
  for (const pair of [
    { news: local.live }, { news: 'https://user:pass@news.invalid' }, { live: 'http://localhost:5010' },
    { news: local.news + '/api' }, { production: true }, { news: 'https://ms-news-nzxauj3njq-uc.a.run.app' }
  ]) await assert.rejects(() => checkContent({ ...local, ...pair, fetchImpl }));
  assert.equal(count, 0);
});

test('exercises reader filters and preflight without assuming empty results prove detail or media', async () => {
  const calls = [];
  const results = await checkContent({ ...local, fetchImpl(url, options) {
    calls.push({ url, ...options });
    return empty(url, options);
  } });
  assert.equal(results.filter(row => row.status === 'fail').length, 0);
  assert.equal(results.filter(row => row.status === 'unverified').length, 6);
  assert.equal(calls.filter(c => c.method === 'OPTIONS').length, 3);
  for (const call of calls) {
    assert.ok(['GET', 'OPTIONS'].includes(call.method));
    assert.equal(call.credentials, 'omit');
    assert.equal(call.redirect, 'manual');
    assert.equal(call.headers.origin, 'https://bigfootds.com');
    assert.equal(call.body, undefined);
    assert.equal(new Headers(call.headers).has('authorization'), false);
  }
  const regional = calls.filter(c => c.url.searchParams.has('region'));
  assert.equal(regional.length, 3);
  for (const { url, headers: meta } of regional) {
    assert.equal(url.searchParams.get('region'), 'AU');
    assert.equal(url.searchParams.has('project'), false);
    assert.equal(meta.contentLanguage, 'fr');
    assert.equal(meta.discoveryRegion, 'AU');
    assert.equal(meta.accept, 'application/json; bds-view=2');
  }
});

test('reports independent CORS, transport, cache and projection failures without exposing content', async () => {
  const results = await checkContent({ ...local, fetchImpl(url, options) {
    if (options.method === 'OPTIONS') return new Response(null, { headers: { ...headers, 'access-control-allow-headers': 'contentLanguage' } });
    if (url.pathname.endsWith('/projects')) return Response.json({ items: [], staff: 'private-fixture' }, { headers });
    if (url.pathname.endsWith('/news')) return Response.json({}, { headers: { ...headers, 'cache-control': 'public' } });
    if (url.searchParams.has('region')) throw new Error('private-fixture');
    return empty(url, options);
  } });
  const failure = name => results.find(row => row.name === name && row.status === 'fail')?.reason;
  assert.equal(failure('news preflight'), 'preflight CORS');
  assert.equal(failure('en-AU News'), 'missing no-store');
  assert.ok(failure('project directory'));
  assert.ok(failure('current regional Events'));
  assert.ok(results.some(row => row.name === 'unknown article' && row.status === 'pass'));
  assert.doesNotMatch(JSON.stringify(results), /private-fixture/);
});

test('an individual stage uses only its own public endpoints', async () => {
  for (const [stage, origin] of [['liveops', local.live], ['news', local.news]]) {
    const contacted = new Set();
    const results = await checkContent({ ...local, stage, fetchImpl(url, options) {
      contacted.add(new URL(url).origin);
      return empty(url, options);
    } });
    assert.deepEqual([...contacted], [origin]);
    assert.equal(results.some(row => row.status === 'fail'), false);
  }
  await assert.rejects(() => checkContent({ ...local, stage: 'unsupported', fetchImpl: empty }));
});
