import { localePattern, readDiscoveryPreferences } from './discovery-preferences.mjs';
import { metadataHeaders } from '@bigfootds/bigfoot-fetcher/metadata';
import { newsCandidates } from './news-legacy-redirects.mjs';
import { createNewsMediaDeliveryUrl } from './news-rich-document.mjs';
import {
  extractRichNewsDocumentText,
  normaliseRichNewsDocument
} from './news-rich-document.mjs';

export const DEFAULT_NEWS_LOCALE = 'en-AU';
export const NEWS_API_BASE_URL_ENVIRONMENT_VARIABLE = 'PUBLIC_MS_NEWS_BASE_URL';
const NEWS_LIST_PATH = '/api/v1/news';
const MAXIMUM_PAGE_COUNT = 40;
const MAXIMUM_PAGE_SIZE = 50;
const objectIdPattern = /^[a-f0-9]{24}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Validate the configured public origin before constructing any service URLs. */
export function readNewsApiBaseUrl(configuredValue) {
  if (typeof configuredValue !== 'string' || configuredValue.trim() === '') {
    throw new Error(
      `${NEWS_API_BASE_URL_ENVIRONMENT_VARIABLE} is required to read public news.`
    );
  }

  let url;

  try {
    url = new URL(configuredValue.trim());
  } catch {
    throw new Error(`${NEWS_API_BASE_URL_ENVIRONMENT_VARIABLE} must be a valid HTTP(S) origin.`);
  }

  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    || url.username !== ''
    || url.password !== ''
    || url.pathname !== '/'
    || url.search !== ''
    || url.hash !== ''
  ) {
    throw new Error(
      `${NEWS_API_BASE_URL_ENVIRONMENT_VARIABLE} must be a bare public HTTP(S) origin without credentials, a path, query, or fragment.`
    );
  }

  return url.origin;
}

/** Read a bounded locale list, rejecting malformed pages and cursor loops. */
export async function fetchPublicNews(options) {
  const apiBaseUrl = readNewsApiBaseUrl(options.apiBaseUrl);
  const fetchImpl = options.fetchImpl ?? fetch;
  const locale = options.locale ?? DEFAULT_NEWS_LOCALE;
  const posts = [];
  const seenIds = new Set();
  const seenCursors = new Set();
  let cursor;

  for (let pageNumber = 1; pageNumber <= MAXIMUM_PAGE_COUNT; pageNumber += 1) {
    const url = new URL(NEWS_LIST_PATH, apiBaseUrl);
    url.searchParams.set('locale', locale);
    url.searchParams.set('limit', String(options.home ? 3 : MAXIMUM_PAGE_SIZE));

    if (cursor !== undefined) {
      url.searchParams.set('cursor', cursor);
    }

    const response = await fetchImpl(url, publicRead(locale, options.region, options.signal));

    if (!response.ok) {
      throw new Error(`MS-News public list request failed with HTTP ${response.status}.`);
    }

    const page = normalisePublicNewsPage(await response.json(), locale);

    for (const post of page.results) {
      if (seenIds.has(post.id)) {
        throw new Error(`MS-News returned duplicate public news ID ${post.id}.`);
      }

      seenIds.add(post.id);
      posts.push(post);
    }

    if (options.home || page.nextCursor === undefined) {
      return {
        locale,
        mediaDeliveryBaseUrl: new URL('/api/v1/news/media/', apiBaseUrl).toString(),
        posts: posts.sort(comparePublicNewsPosts)
      };
    }

    if (seenCursors.has(page.nextCursor)) {
      throw new Error('MS-News returned a repeated public news cursor.');
    }

    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }

  throw new Error(`MS-News returned more than ${MAXIMUM_PAGE_COUNT} public news pages.`);
}

/** Only ask for the selected language, its parent and the canonical fallback. */
function localesFor(locale) {
  if (!localePattern.test(locale)) throw new Error('Invalid News locale.');
  const order = new Set();
  for (let code = locale; code; code = code.includes('-') ? code.slice(0, code.lastIndexOf('-')) : '') {
    order.add(code);
    if (code === DEFAULT_NEWS_LOCALE) break;
  }
  order.add(DEFAULT_NEWS_LOCALE);
  return [...order];
}

/** Public reads must never forward account headers, use cached articles or follow redirects. */
function publicRead(locale, region, signal) {
  return {
    credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
    signal, headers: { accept: 'application/json', ...metadataHeaders({ contentLanguage: locale, discoveryRegion: region || undefined }) }
  };
}

/**
 * Merge only public language projections. A missing translation falls back per story.
 * Limit Home at the source. Discovery keeps pagination and validates the whole list
 * before making it searchable. No result survives across visits.
 */
export async function readNewsListing({ apiBaseUrl, signal, home = false, fetchImpl, preferences = readDiscoveryPreferences() }) {
  const timeout = AbortSignal.timeout(12000);
  const bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const pages = await Promise.all(localesFor(preferences.locale).map(locale =>
    fetchPublicNews({ apiBaseUrl, locale, region: preferences.region, signal: bounded, home, fetchImpl })));
  const byId = new Map();
  for (const page of pages) {
    for (const post of page.posts) if (!byId.has(post.id)) byId.set(post.id, post);
  }
  return { posts: [...byId.values()].sort(comparePublicNewsPosts), mediaDeliveryBaseUrl: pages[0].mediaDeliveryBaseUrl };
}

/**
 * Fetch only one story. Only an explicit 404 permits fallback. Check a former ID
 * before following its migration alias in case it became canonical again.
 */
export async function readNewsArticle({ apiBaseUrl, id, signal, fetchImpl = fetch, locale = readDiscoveryPreferences().locale }) {
  const origin = readNewsApiBaseUrl(apiBaseUrl);
  const timeout = AbortSignal.timeout(12000);
  const bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
  for (const candidate of newsCandidates(id)) {
    for (const language of localesFor(locale)) {
      const url = new URL(NEWS_LIST_PATH + '/' + candidate, origin);
      url.searchParams.set('locale', language);
      const response = await fetchImpl(url, publicRead(language, undefined, bounded));
      if (response.status === 404) continue;
      if (!response.ok) throw new Error('MS-News unavailable.');
      const post = normalisePublicNewsPost((await response.json()).result, language);
      if (post.id !== candidate) throw new Error('Unexpected article.');
      return { post, mediaDeliveryBaseUrl: new URL(NEWS_LIST_PATH + '/media/', origin).href };
    }
  }
  return null;
}

/** @typedef {{ body: string, document?: import('./news-rich-document.mjs').RichNewsDocument, locale: string, summary: string, title: string }} NewsTranslation */
/** @typedef {{ category: string, translations?: NewsTranslation[], content: { body: string, document?: import('./news-rich-document.mjs').RichNewsDocument, locale: string, summary: string, title: string }, id: string, projectId: string, publishAt: string, tags: readonly string[] }} PublicNewsPost */

function normalisePublicNewsPage(value, locale) {
  if (!isRecord(value) || !Array.isArray(value.results) || !isRecord(value.pagination)) {
    throw new Error('MS-News returned a malformed public news page.');
  }

  const nextCursor = value.pagination.nextCursor;

  if (nextCursor !== undefined && (typeof nextCursor !== 'string' || nextCursor.length === 0 || nextCursor.length > 1_024)) {
    throw new Error('MS-News returned an invalid public news cursor.');
  }

  return {
    nextCursor,
    results: value.results.map((post) => normalisePublicNewsPost(post, locale))
  };
}

function normalisePublicNewsPost(value, requestedLocale) {
  if (!isRecord(value) || !isRecord(value.content)) {
    throw new Error('MS-News returned a malformed public news post.');
  }

  const id = normaliseObjectId(value.id, 'id');
  const projectId = normaliseSlug(value.projectId, 'projectId');
  const category = normaliseSlug(value.category, 'category');
  const publishAt = normaliseIsoDate(value.publishAt, 'publishAt');
  const content = normalisePublicNewsContent(value.content);

  if (content.locale !== requestedLocale) {
    throw new Error(`MS-News returned ${content.locale} content while ${requestedLocale} was requested.`);
  }

  if (!Array.isArray(value.tags) || value.tags.length > 50) {
    throw new Error('MS-News returned invalid public news tags.');
  }

  const tags = [...new Set(value.tags.map((tag) => normaliseSlug(tag, 'tags')))].sort();

  if (tags.length !== value.tags.length) {
    throw new Error('MS-News returned duplicate public news tags.');
  }

  return { category, content, id, projectId, publishAt, tags };
}

function normalisePublicNewsContent(value) {
  if (
    !isRecord(value)
    || Object.keys(value).some((key) => !['body', 'document', 'locale', 'summary', 'title'].includes(key))
  ) {
    throw new Error('MS-News returned malformed public news content.');
  }

  const body = normaliseText(value.body, 'content.body', 100_000);
  const locale = normaliseText(value.locale, 'content.locale', 35);
  const summary = normaliseText(value.summary, 'content.summary', 2_000);
  const title = normaliseText(value.title, 'content.title', 300);
  if (value.document === undefined) {
    return { body, locale, summary, title };
  }

  const document = normaliseRichNewsDocument(value.document);
  const derivedBody = extractRichNewsDocumentText(document);
  if (derivedBody.length === 0 || derivedBody.length > 100_000) {
    throw new Error('MS-News returned an invalid rich document body.');
  }

  return { body: derivedBody, document, locale, summary, title };
}

function normaliseText(value, field, maximumLength) {
  if (typeof value !== 'string') {
    throw new Error(`MS-News returned a non-text ${field} value.`);
  }

  const normalised = value.normalize('NFC').trim();

  if (normalised.length === 0 || normalised.length > maximumLength) {
    throw new Error(`MS-News returned an invalid ${field} value.`);
  }

  return normalised;
}

function normaliseObjectId(value, field) {
  const normalised = normaliseText(value, field, 24).toLowerCase();

  if (!objectIdPattern.test(normalised)) {
    throw new Error(`MS-News returned an invalid ${field} value.`);
  }

  return normalised;
}

function normaliseSlug(value, field) {
  const normalised = normaliseText(value, field, 100).toLowerCase();

  if (!slugPattern.test(normalised)) {
    throw new Error(`MS-News returned an invalid ${field} value.`);
  }

  return normalised;
}

function normaliseIsoDate(value, field) {
  const normalised = normaliseText(value, field, 30);
  const date = new Date(normalised);

  if (Number.isNaN(date.getTime()) || date.toISOString() !== normalised) {
    throw new Error(`MS-News returned an invalid ${field} value.`);
  }

  return normalised;
}

function comparePublicNewsPosts(left, right) {
  return right.publishAt.localeCompare(left.publishAt) || right.id.localeCompare(left.id);
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}


/**
 * Choose a preview only from the validated public document. A text-only
 * story uses the website artwork and never needs an editorial API request.
 * @param {PublicNewsPost} post
 * @param {string} mediaDeliveryBaseUrl Public prefix from the configured service.
 */
export function newsCover(post, mediaDeliveryBaseUrl) {
  for (const node of post.content.document?.content ?? []) {
    const image = node.type === 'imageGallery' ? node.content[0] : node;
    if (image?.type === 'image') return createNewsMediaDeliveryUrl(mediaDeliveryBaseUrl, image.attrs.assetId);
  }
  return '/OpenGraphFallback.png';
}
