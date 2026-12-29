import { metadataHeaders } from '@bigfootds/bigfoot-fetcher/metadata';
import { createEventDetailUrl, createLiveOpsCatalogueUrl, createPublicLiveOpsRequestInit,
  readPublicLiveOpsCatalogue, readPublicLiveOpsEvent } from '../src/lib/liveops-discovery.mjs';
import { readPublicProjects } from '../src/lib/public-project-directory.mjs';
import { fetchPublicNews, newsCover, readNewsArticle } from '../src/lib/public-news.mjs';

const site = 'https://bigfootds.com';
const publicOrigins = {
  live: 'https://ms-liveopsconfig-nzxauj3njq-uc.a.run.app',
  news: 'https://ms-news-nzxauj3njq-uc.a.run.app'
};

/** Only status codes and fixed diagnostic labels may reach the release log. */
class CheckFailure extends Error {}
function requireResult(ok, reason) {
  if (!ok) throw new CheckFailure(reason);
}

/** Check both targets before making any request. Never accept credentials, a path or a mixed rehearsal. */
function validateOrigins({ live, news }, production) {
  for (const [name, value] of Object.entries({ live, news })) {
    const local = /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(value);
    requireResult(production ? typeof value === 'string' && value === publicOrigins[name] : local && new URL(value).origin === value,
      'Expected the two approved Cloud Run origins or two explicit loopback ports.');
  }
  requireResult(live !== news, 'Expected separate service origins.');
}

const tokens = (headers, name) => (headers.get(name) ?? '').toLowerCase().split(',').map(x => x.trim());

/**
 * Make anonymous GET and OPTIONS requests only. Use the website's metadata and parsers.
 * No editorial requests, redirect following, signed URL logging or service credentials.
 * Production is opt-in. Missing public records leave the corresponding check unverified.
 */
export async function checkContent({ live, news, production = false, stage = 'both', fetchImpl = fetch }) {
  requireResult(['news', 'liveops', 'both'].includes(stage), 'Choose news, liveops or both.');
  validateOrigins({ live, news }, production);
  const results = [];
  async function check(name, probe) {
    try {
      const result = await probe();
      results.push({ name, status: result === null ? 'unverified' : 'pass' });
      return result;
    } catch (error) {
      results.push({ name, status: 'fail', reason: error instanceof CheckFailure ? error.message : 'transport or response format' });
    }
  }

  async function request(url, method, headers) {
    return fetchImpl(url, {
      method, credentials: 'omit', cache: 'no-store', redirect: 'manual', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000), headers: { ...headers, origin: site }
    });
  }

  async function preflight(url) {
    const fields = Object.keys(metadataHeaders({ contentLanguage: 'fr', discoveryRegion: 'AU' })).map(key => key.toLowerCase());
    const response = await request(url, 'OPTIONS', {
      'access-control-request-method': 'GET', 'access-control-request-headers': fields.join(', ')
    });
    requireResult(response.ok, 'OPTIONS ' + response.status);
    requireResult(response.headers.get('access-control-allow-origin') === site &&
      tokens(response.headers, 'access-control-allow-methods').includes('get') &&
      fields.every(field => tokens(response.headers, 'access-control-allow-headers').includes(field)), 'preflight CORS');
  }

  async function get(url, init, expected = 200) {
    const response = await request(url, 'GET', init.headers);
    requireResult(response.status === expected, 'GET ' + response.status);
    requireResult(response.headers.get('access-control-allow-origin') === site, 'GET CORS');
    requireResult(tokens(response.headers, 'cache-control').includes('no-store'), 'missing no-store');
    if (expected !== 302) requireResult(/^application\/json\b/i.test(response.headers.get('content-type')), 'expected JSON');
    return response;
  }

  async function eventsJson(url, locale, region) {
    url.searchParams.set('locale', locale);
    if (region) url.searchParams.set('region', region);
    const response = await get(url, createPublicLiveOpsRequestInit(undefined, url));
    return response.json();
  }

  if (stage !== 'news') {
    for (const path of ['projects', 'events']) {
      await check(path + ' preflight', () => preflight(new URL('/api/v1/' + path, live)));
    }
    await check('project directory', async () => readPublicProjects(
      await eventsJson(new URL('/api/v1/projects', live), 'fr')));
    await check('default Events', async () => readPublicLiveOpsCatalogue(
      await eventsJson(createLiveOpsCatalogueUrl(live, {}), 'en-AU')));

    for (const period of ['current', 'upcoming', 'past']) {
      const listing = await check(period + ' regional Events', async () => readPublicLiveOpsCatalogue(
        await eventsJson(createLiveOpsCatalogueUrl(live, { period }), 'fr', 'AU')));
      await check(period + ' exact run', async () => {
        const first = listing?.items[0];
        if (!first) return null;
        const url = createEventDetailUrl(live, first.id, first.startsAt);
        const { period: actual, ...body } = await eventsJson(url, 'fr');
        const item = readPublicLiveOpsEvent(body);
        requireResult(actual === period && first.id === item.id && first.startsAt === item.startsAt &&
          first.title === item.title && first.projectId === item.projectId, 'run differs from listing');
      });
    }
    await check('unknown Event', async () => {
      const url = createEventDetailUrl(live, 'evt_' + '0'.repeat(32));
      await get(url, createPublicLiveOpsRequestInit(undefined, url), 404);
    });
  }

  if (stage !== 'liveops') {
    await check('news preflight', () => preflight(new URL('/api/v1/news', news)));
    let cover;
    for (const locale of ['en-AU', 'fr']) {
      const listing = await check(locale + ' News', () => fetchPublicNews({
        apiBaseUrl: news, locale, region: 'AU', home: true, fetchImpl: get
      }));
      await check(locale + ' article', async () => {
        const first = listing?.posts[0];
        if (!first) return null;
        const result = await readNewsArticle({ apiBaseUrl: news, id: first.id, locale, fetchImpl: get });
        requireResult(result?.post.content.locale === locale && result.post.publishAt === first.publishAt &&
          result.post.content.title === first.content.title, 'article differs from listing');
      });
      for (const post of listing?.posts ?? []) {
        const image = newsCover(post, listing.mediaDeliveryBaseUrl);
        if (image.startsWith(news + '/api/v1/news/media/')) cover ??= image;
      }
    }
    await check('unknown article', async () => {
      const result = await readNewsArticle({ apiBaseUrl: news, id: '0'.repeat(24), locale: 'en-AU',
        fetchImpl: (url, init) => get(url, init, 404) });
      requireResult(result === null, 'unknown article visible');
    });
    await check('public media redirect', async () => {
      if (!cover) return null;
      const response = await get(cover, { headers: {} }, 302);
      await response.body?.cancel();
      const location = new URL(response.headers.get('location'));
      requireResult(location.protocol === 'https:' && !location.username && !location.password &&
        (location.hostname === 'storage.googleapis.com' || location.hostname.endsWith('.storage.googleapis.com')),
      'unexpected storage destination');
    });
  }
  return results;
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    requireResult(args.length <= 2 && ['--production', '--local'].includes(args[0]), 'Select --local or --production.');
    const results = await checkContent({
      production: args[0] === '--production', stage: args[1], live: process.env.PUBLIC_MS_LIVEOPSCONFIG_BASE_URL,
      news: process.env.PUBLIC_MS_NEWS_BASE_URL
    });
    for (const { name, status, reason } of results) console.log(status, name, reason ?? '');
    if (results.some(row => row.status === 'fail')) process.exitCode = 1;
    else if (results.some(row => row.status === 'unverified')) process.exitCode = 2;
  } catch (error) {
    console.error(error instanceof CheckFailure ? error.message : 'Could not check the supplied origins.');
    process.exitCode = 1;
  }
}
