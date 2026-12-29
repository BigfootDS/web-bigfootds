import assert from 'node:assert/strict';
import { checkPages } from './check-pages.mjs';
import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { parseTranslationCsv } from '../src/lib/interface-csv.mjs';
import { translateProject } from '../src/lib/project-text.mjs';
import { createPublicLiveOpsRequestInit } from '../src/lib/liveops-discovery.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const previewMode = process.argv.includes('--preview');
const articles = [
  ['2024-12-29-website-overhaul', '6abc9266f576bac82f5f8fe3', '6b13a2ab6dbc48bdf20a9c2f', '2024-12-29', 'Website Overhaul'],
  ['2024-12-31-2024-year-in-review', '6abc934df576bac82f5f8fe5', '6b13a3156dbc48bdf20a9c32', '2024-12-31', '2024 Year In Review'],
  ['2025-12-31-2025-year-in-review', '6abc93e9f576bac82f5f8fe6', '6b13a3886dbc48bdf20a9c36', '2025-12-31', '2025 Year In Review']
];
const restored = articles.map(([, , id, date, title]) => ({ id, projectId: 'web-bigfootds',
  category: 'news', tags: ['news'], publishAt: `${date}T12:00:00.000Z`,
  content: { locale: 'en-AU', title, summary: 'Fixture & summary', body: 'Public fixture article for ' + id } }));

const changed = [
  { ...restored[0], content: { ...restored[0].content, title: 'Revised fixture', body: 'Replacement body.' } },
  { ...restored[1], id: articles[0][1], content: { ...restored[1].content, title: 'Published at the old ID', body: 'Independent article.' } },
  { ...restored[2], id: 'fedcba9876543210fedcba98', publishAt: '2026-01-01T00:00:00.000Z',
    content: { ...restored[2].content, title: 'A new announcement', body: 'New article body.' } }
];
const activeEvent = { id: 'evt_0123456789abcdef0123456789abcdef', projectId: 'game-thebestestbeehive',
  reward: { productId: 'sunflower-seed', quantity: 3 },
  title: 'Autumn festival', summary: 'Public event & activities.', tags: ['festival'],
  startsAt: '2026-03-01T00:00:00.000Z', endsAt: '2026-04-01T00:00:00.000Z' };
const restoredEvent = { ...activeEvent, title: 'Spring festival', startsAt: '2026-09-01T00:00:00.000Z', endsAt: '2026-10-01T00:00:00.000Z' };
const run = {
  id: 'evt_0123456789abcdef0123456789abcdef', projectId: 'thebestestbeehive',
  title: 'Fixture festival', summary: 'Do not publish a stale summary.', tags: ['garden'],
  startsAt: '2026-12-11T22:00:00.000Z', endsAt: '2026-12-19T22:00:00.000Z'
};
const gallery = ['0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210']
  .map((id, i) => ({ type: 'image', attrs: { assetId: 'nma_' + id, alt: 'Garden ' + i, caption: 'View ' + i } }));
const story = {
  ...restored[0], projectId: run.projectId, id: '6b13a2ab6dbc48bdf20a9c30', publishAt: run.startsAt,
  tags: ['garden'], content: {
    ...restored[0].content, title: 'A new garden', document: {
      type: 'doc', format: 'tiptap-json-v1', content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'A walk around the garden.' }] },
        { type: 'imageGallery', attrs: { layout: 'carousel' }, content: gallery }
      ]
    }
  }
};
const galleryPosts = [...restored, story, { ...restored[1], id: '6b13a2ab6dbc48bdf20a9c31', publishAt: '2026-01-01T00:00:00.000Z',
  content: { ...restored[1].content, title: 'Studio update' } }];
let events;
let posts;
const requests = [];
let previewOrigin = '';
const server = createServer((request, response) => {
  const privateHeaders = ['authorization', 'cookie', 'accesstoken', 'refreshtoken'].some(key => key in request.headers);
  response.setHeader('Content-Type', 'application/json');
  if (previewOrigin) {
    // The preview and sample API have separate loopback ports. Only the
    // anonymous discovery client needs a preflight for its Fetcher hints.
    if (request.method === 'OPTIONS') {
      const path = request.url.split('?')[0];
      const listing = path === '/api/v1/events' || path === '/api/v1/news';
      const known = listing || /^\/api\/v1\/news\/[a-f0-9]{24}$/.test(path) || path === '/api/v1/projects' || path === '/api/v1/events/' + (events[0] ?? restoredEvent).id;
      const names = (request.headers['access-control-request-headers'] ?? '').toLowerCase().split(',').map(name => name.trim());
      if (privateHeaders || !known || request.headers.origin !== previewOrigin
        || request.headers['access-control-request-method'] !== 'GET'
        || !names.every(name => name === 'contentlanguage' || (listing && name === 'discoveryregion'))) {
        response.writeHead(403).end('{}');
        return;
      }
      response.writeHead(204, {
        'Access-Control-Allow-Origin': previewOrigin,
        'Access-Control-Allow-Methods': 'GET',
        'Access-Control-Allow-Headers': names.join(', ')
      }).end();
      return;
    }
    if (request.method !== 'GET' || privateHeaders) {
      response.writeHead(403).end('{}');
      return;
    }
    response.setHeader('Access-Control-Allow-Origin', previewOrigin);
    if (serveDiscovery(request.url, response)) return;
  } else requests.push({ method: request.method, path: request.url, privateHeaders });
  response.writeHead(404).end('{}');
});

await new Promise((resolveListening, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolveListening);
});

/** Run a static build while the fixture records and refuses every request. */
async function buildFixture(published, publicEvents = []) {
  events = publicEvents;
  posts = published;
  requests.length = 0;
  const origin = `http://127.0.0.1:${server.address().port}`;
  // npm_execpath is supplied by `npm run test:build`; the fallback supports
  // direct invocation on the bundled Node/npm installation as well.
  const npmCli = process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  const environment = { ...process.env, NODE_ENV: 'production', MS_NEWS_BASE_URL: origin, MS_LIVEOPSCONFIG_BASE_URL: origin };
  for (const service of ['AUTH', 'ACCOUNTS', 'USERRELATIONS', 'PLAYERGAMEDATA', 'GAMEACTIONS', 'NEWS', 'LIVEOPSCONFIG', 'ISSUETRACKER']) {
    environment[`PUBLIC_MS_${service}_BASE_URL`] = previewMode && !['NEWS', 'LIVEOPSCONFIG'].includes(service) ? '' : origin;
  }
  const build = spawn(process.execPath, [npmCli, 'run', 'build'], { cwd: root, env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  build.stdout.on('data', (chunk) => { output += chunk; });
  build.stderr.on('data', (chunk) => { output += chunk; });
  const exitCode = await new Promise((resolveExit, reject) => { build.once('error', reject); build.once('close', resolveExit); });
  assert.deepEqual(requests, [], "A static build must not contact the services");
  assert.equal(exitCode, 0, 'Fixture build failed:\n' + output.slice(-12_000));
}

const output = path => readFile(resolve(root, 'dist', path), 'utf8');
// Detached documents check actual markup and XML escaping without running site scripts or loading styles.
const { DOMParser } = new JSDOM().window;
async function documentFor(path) {
  const doc = new DOMParser().parseFromString(await output(path), path.endsWith('.xml') ? 'text/xml' : 'text/html');
  assert.equal(doc.querySelector('parsererror'), null, 'Malformed output in ' + path);
  return doc;
}
async function checkPublicPages() {
  const page = async (route) => new JSDOM(await readFile(resolve(root, 'dist', route, 'index.html'), 'utf8')).window.document;
  const home = await page('');
  assert.equal(home.querySelectorAll('.site-header [data-interface-key="language.machine"][hidden]').length, 1);
  assert.equal(home.querySelectorAll('main .card').length, 3);
  assert.deepEqual([...home.querySelectorAll('main a[href^="/projects/"]:not([href*="#"])')].map(link => link.textContent),
    ['Planet Protector VR', 'Godmaker: Patrons & Prophets', 'The Bestest Beehive']);
  assert.ok(home.querySelector('header a[href="/events/"]'));
  assert.ok(home.querySelector('a[href="/sitemap/"]'));
  assert.equal((await page('news')).querySelectorAll('[data-news-id]').length, 0);
  assert.equal((await page('news/article')).querySelectorAll('[data-news-language]').length, 0);
  assert.equal(home.querySelector('link[type="application/rss+xml"]'), null);
  await assert.rejects(output('rss.xml'), { code: 'ENOENT' });
  assert.ok(!(await readdir(resolve(root, 'dist/news'), {recursive:true})).some(name => name.endsWith('.png')));
  for (const route of ['news/' + story.id, 'events/' + run.id]) {
    await assert.rejects(output(route + '/index.html'), { code: 'ENOENT' });
  }
  const projects = await page('projects');
  assert.equal(projects.querySelectorAll('#games .card').length, 3);
  const files = await readdir(resolve(root, 'src/content/projects'));
  const catalogue = parseTranslationCsv(await readFile(resolve(root, 'src/translations/projects.csv'), 'utf8'));
  for (const file of files.filter(name => /\.mdx?$/.test(name))) {
    const slug = file.replace(/\.mdx?$/, '');
    assert.ok(projects.querySelector(`[data-project-id="${slug}"] a[href="/projects/${slug}/"]`), file);
    const detail = await page('projects/' + slug);
    assert.ok(detail.querySelector('#quick-info a'), file);
    const code = detail.querySelector('pre')?.textContent;
    assert.deepEqual(translateProject(detail, catalogue, 'fr'), [], file);
    assert.ok(detail.querySelector('.project .prose p[lang="fr"]'), file);
    assert.equal(detail.querySelector('pre')?.textContent, code, file);
  }
  const xml = await readFile(resolve(root, 'dist/sitemap-0.xml'), 'utf8');
  assert.ok(xml.includes('https://bigfootds.com/projects/'));
  assert.ok(!xml.includes('/work/') && !xml.includes('/events/current/'));
  assert.equal((await page('work')).querySelector('meta[http-equiv="refresh"]').content, '0; url=/projects/');
  const sitemap = await page('sitemap');
  assert.equal(sitemap.querySelectorAll('main a[href^="/policies/"]').length, 1);
  const policies = await page('policies');
  for (const target of ['01-nothingcollected', 'privacy/general', 'termsofservice/general']) {
    assert.ok(policies.querySelector(`a[href="/policies/${target}/"]`));
    assert.ok((await page('policies/' + target)).querySelector('main h1'));
  }
  const contact = await page('contact');
  assert.equal(contact.querySelector('head title').dataset.pageTitle, 'nav.contact');
  assert.equal(contact.querySelectorAll('.social-links a [data-interface-key="contact.follow"][data-network]').length, 7);
  assert.ok(contact.querySelector('a[href="https://github.com/BigfootDS"] [data-network="GitHub"]'));
  // Unknown keys fall back silently to English in the browser, even when all CSV locales agree.
  const messages = parseTranslationCsv(await readFile(resolve(root, 'src/translations/interface.csv'), 'utf8'));
  const dist = resolve(root, 'dist');
  for (const file of await readdir(dist, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const html = await readFile(resolve(dist, file), 'utf8');
    for (const [, key] of html.matchAll(/data-(?:interface-key|interface-label|interface-title|page-title)="([^"]*)"/g)) {
      assert.ok(Object.hasOwn(messages['en-AU'], key), file + ' has an unknown interface key ' + key);
    }
  }
  const detail = await page('events/current');
  assert.ok(!detail.documentElement.outerHTML.includes(run.title) && !detail.documentElement.outerHTML.includes(run.summary));
  assert.ok(detail.querySelector('#event-unavailable a[href="/sitemap/"]'));
  assert.ok((await page('events/current')).querySelector('meta[name="robots"][content="noindex"]'));
  for (const file of await readdir(resolve(root, 'dist/_astro'))) {
    if (!file.endsWith('.js')) continue;
    const script = await readFile(resolve(root, 'dist/_astro', file), 'utf8');
    assert.ok(!script.includes('SAMPLEFRIEND') && !script.includes('Explore a fictional account'), 'Development account preview leaked into the build');
  }
  for (const route of ['', 'register', 'verify-email', 'forgot-password', 'reset-password']) {
    const html = await readFile(resolve(root, `dist/account/${route}/index.html`), 'utf8');
    assert.ok(html.includes('<noscript>'));
    assert.ok(!html.includes('type="password"') && !html.includes('name="code"'), 'An onboarding form was prerendered');
  }
}

/** Serve only the anonymous directory, filtered active Event and its exact run. */
function serveDiscovery(path, response) {
  if (!path.startsWith('/api/v1/')) return false;
  const { pathname, searchParams } = new URL(path, 'http://127.0.0.1');
  if (pathname === '/api/v1/news' || pathname.startsWith('/api/v1/news/')) {
    if (!posts) {
      response.writeHead(503).end('{}');
      return true;
    }
    const locale = searchParams.get('locale');
    const results = locale === 'en-AU' ? posts : locale === 'fr' ? posts.slice(0, 1).map(post => ({ ...post,
      content: { ...post.content, locale, title: 'Les abeilles', body: 'Des nouvelles de la ruche.' }
    })) : [];
    if (pathname === '/api/v1/news') response.end(JSON.stringify({results, pagination:{}}));
    else {
      const result = results.find(post => pathname === '/api/v1/news/' + post.id);
      if (result) response.end(JSON.stringify({result}));
      else response.writeHead(404).end('{}');
    }
    return true;
  }
  const event = events?.[0];
  if (!event) return false;
  const send = data => response.end(JSON.stringify(data));
  if (pathname === '/api/v1/projects') {
    send({ items: [{ id: event.projectId, displayName: 'BigfootDS', aliases: [], slug: '' }] });
  } else if (pathname === '/api/v1/events') {
    const visible = (!searchParams.has('project') || searchParams.get('project') === event.projectId)
      && (!searchParams.has('tag') || event.tags.includes(searchParams.get('tag')))
      && (!searchParams.has('period') || searchParams.get('period') === 'current')
      && (event.title + ' ' + event.summary).toLowerCase().includes((searchParams.get('q') ?? '').toLowerCase());
    send({ items: visible ? events : [] });
  } else if (pathname === '/api/v1/events/' + event.id) {
    if (!searchParams.has('run')) send({ event });
    else if (searchParams.get('run') === event.startsAt) send({ event, period: 'current' });
    else response.writeHead(404).end('{}');
  } else return false;
  return true;
}

/** Keep the public fixture origin alive for the lifetime of Astro preview. */
async function previewLocal() {
  const now = Date.now();
  const sample = restored.map(post => ({ ...post, content: { ...post.content,
    summary: 'Local preview of the BigfootDS news archive.',
    body: 'This sample article shows the layout of the archive. The live article remains unchanged.' } }));
  await buildFixture(sample, [{ ...activeEvent, projectId: 'web-bigfootds', title: 'Studio open day',
    summary: 'Explore the website preview and discover the latest studio news.',
    startsAt: new Date(now - 86400000).toISOString(), endsAt: new Date(now + 604800000).toISOString() }]);
  const { preview } = await import('astro');
  const site = await preview({ server: { host: '127.0.0.1', port: 4376, open: false } });
  previewOrigin = 'http://127.0.0.1:' + site.port;
  console.log('Local sample content only. Sign-in is disabled. http://127.0.0.1:' + site.port + '/');
  await site.closed();
}

/** Exercise the deployed account contract with fictional responses in a fresh browser.
 * Keep every request local and reject unexpected service calls, including background ones.
 */
async function checkAccount(browser, apiOrigin) {
  const page = await browser.newPage({ locale: 'en-AU', serviceWorkers: 'block' });
  page.setDefaultTimeout(7000);
  const pair = { accessToken: 'fixture.access', refreshToken: 'fixture.refresh' };
  const profile = { displayName: 'River', biography: 'Hello', nameplate: 'Keeper',
    tag: 'abcd', socialLinks: [], profilePictureBackgroundUrl: 'https://image.invalid/background' };
  const requests = [];
  const unexpected = [];
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === previewOrigin) return route.continue();
    if (url.origin !== apiOrigin) return route.abort();
    const key = req.method() + ' ' + url.pathname;
    const headers = { 'access-control-allow-origin': previewOrigin, 'cache-control': 'no-store' };
    requests.push(key);
    switch (key) {
      case 'POST /v1/users/public/register':
      case 'POST /v1/users/public/login': {
        const h = req.headers();
        if (h.productname !== '@bigfootds/web-bigfootds' || h.contentlanguage !== 'en-AU' ||
          h.discoveryregion || h.accesstoken || Object.keys(req.postDataJSON()).sort().join() !== 'email,password') {
          unexpected.push('Unexpected public Auth metadata or body');
        }
        return route.fulfill({ headers, json: key.endsWith('/register') ? {} : pair });
      }
      case 'GET /v1/users/protected/verify':
        return route.fulfill({ headers, json: pair });
      case 'GET /profiles/me':
        return route.fulfill({ headers, json: profile });
      case 'PATCH /profiles/me': {
        const patch = req.postDataJSON();
        if (patch.biography !== 'Edited locally' || patch.nameplate || patch.profilePictureBackgroundUrl) {
          unexpected.push('Unexpected profile edit');
        }
        Object.assign(profile, patch);
        return route.fulfill({ headers, json: profile });
      }
      case 'GET /api/v1/relationships/summary':
        return route.fulfill({ headers, json: { visibleFriendCount: 0, incomingPendingCount: 0,
          outgoingPendingCount: 0, activeBlockCount: 0 } });
      default:
        unexpected.push(key);
        return route.abort();
    }
  });
  try {
    const submit = () => page.locator('main button[type=submit]').click();
    const click = name => page.locator('main').getByRole('button', { name, exact: true }).click();
    await page.goto(previewOrigin + '/account/register/');
    await page.locator('#register-email').fill('visitor@example.test');
    for (const field of ['password', 'confirmation']) {
      await page.locator('main input[name=' + field + ']').fill('fixture-only-password');
    }
    await submit();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('bigfootds.discovery.v1'))?.region === 'AU');
    await page.goto(previewOrigin + '/account/');
    await page.locator('#account-email').fill('visitor@example.test');
    await page.locator('#account-password').fill('fixture-only-password');
    await submit();
    await page.locator('main').getByText('Keeper', { exact: true }).waitFor();
    await page.reload();
    await click('Edit profile');
    assert.equal(await page.locator('#profilePictureBackgroundUrl').inputValue(), profile.profilePictureBackgroundUrl);
    await page.locator('#biography').fill('Edited locally');
    await click('Review changes');
    await click('Save profile');
    await page.locator('main').getByText('Edited locally', { exact: true }).waitFor();
    await click('Sign out');
    await click('Sign out on this device');
    await page.locator('#account-password').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('bigfootds.web.auth-session.v1')), null);
    assert.equal(requests.filter(key => key === 'PATCH /profiles/me').length, 1);
    assert.ok(requests.includes('GET /v1/users/protected/verify'));
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

/** Exercise the built files against a changing, anonymous loopback service. */
async function checkVisits() {
  const { chromium } = await import('playwright-core');
  const { preview } = await import('astro');
  const app = await preview({ server: { host: '127.0.0.1', port: 4376, open: false } });
  previewOrigin = 'http://127.0.0.1:' + app.port;
  const apiOrigin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
    await checkAccount(browser, apiOrigin);
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => [previewOrigin, apiOrigin].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    const visit = path => page.goto(previewOrigin + path);
    // Reproduce GitHub Pages serving the custom 404 document at a historical path.
    const missing = await output('404.html');
    await page.route(previewOrigin + '/news/' + articles[0][0] + '/', route =>
      route.fulfill({ status: 404, contentType: 'text/html', body: missing }));
    const article = id => '/news/article/?id=' + id;
    const visible = selector => page.locator(selector).first().waitFor({state:'visible'});
    await visit('/');
    await visible('#latest-news a');
    assert.equal(await page.locator('#latest-news li').count(), 3);
    await visit('/news/');
    await visible('[data-news-id]');
    assert.equal(await page.locator('[data-news-id]').count(), 5);
    await page.locator('#news-more').click();
    assert.equal(await page.locator('[data-news-id]:visible').count(), 5);
    await page.locator('[data-search]').click();
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
    });
    await visible('[data-search]');
    assert.equal(await page.locator('[data-search]').getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('#news-filters').isVisible(), false);
    await page.locator('[data-search]').click();
    await page.locator('#news-query').fill('garden');
    await page.locator('#news-query').press('Enter');
    await visible('#news-clear-filters');
    assert.equal(await page.locator('[data-news-id]:visible').count(), 1);
    await page.locator('[data-news-id]:visible h2 a').click();
    await visible('.reading-bar img');
    assert.equal(new URL(page.url()).searchParams.get('id'), story.id);
    assert.ok((await page.locator('.reading-bar img').getAttribute('src')).endsWith(gallery[0].attrs.assetId));
    assert.equal(await page.locator('figure a img').count(), 2);
    assert.equal(await page.locator('.reading-bar time').getAttribute('datetime'), run.startsAt);
    await visible('text=A walk around the garden.');
    await visible('main a[href="/projects/thebestestbeehive/"]');
    assert.match(await page.locator('main a[href="/projects/thebestestbeehive/"]').textContent(), /The Bestest Beehive/);
    posts = changed;
    await visit(article(story.id));
    await visible('main h1');
    assert.equal(await page.locator('main h1').textContent(), 'Page unavailable');
    await visit(article(articles[0][1]));
    await visible('text=Independent article.');
    await visit('/news/' + articles[0][0] + '/');
    await visible('text=Replacement body.');
    assert.equal(page.url(), previewOrigin + article(changed[0].id));
    await visit('/');
    await visible('text=A new announcement');
    posts = undefined;
    await visit('/news/');
    await visible('text=This service is currently unavailable.');
    assert.equal(await page.locator('[data-news-id]').count(), 0);
    posts = [];
    await visit('/news/');
    await visible('#news-empty-state');
    posts = restored;
    await page.evaluate(() => localStorage.setItem('bigfootds.discovery.v1', JSON.stringify({locale:'fr', region:'CA'})));
    await visit('/news/');
    await visible('text=Les abeilles');
    await visit(article(restored[0].id));
    await visible('text=Des nouvelles de la ruche.');
    await page.evaluate(() => localStorage.clear());
    // No rebuild between visits.
    events = [restoredEvent];
    const eventUrl = '/events/current/?' + new URLSearchParams({id:restoredEvent.id, run:restoredEvent.startsAt});
    await visit(eventUrl);
    await visible('#event-detail h1');
    assert.equal(await page.locator('#event-detail h1').textContent(), restoredEvent.title);
    assert.equal(await page.locator('#event-reward button, #event-reward a').count(), 0);
    assert.ok((await page.locator('#event-reward').textContent()).trim());
    events = [];
    await visit(eventUrl);
    await visible('#event-unavailable');
    await page.locator('#event-loading').waitFor({state:'hidden'});
    assert.equal(await page.locator('#event-detail').isVisible(), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await app.stop();
  }
}

async function verifyBuild() {
  await buildFixture(galleryPosts, [{...run, projectId:'web-bigfootds'}]);
  await checkPages(resolve(root, 'dist'));
  await checkPublicPages();
  for (const route of ['dashboard', 'events']) {
    const html = await readFile(resolve(root, `dist/admin/live-ops/${route}/index.html`), 'utf8');
    assert.ok(html.includes('<noscript>'), 'A staff shell omitted its no-JavaScript guidance');
    assert.ok(!html.includes('<input') && !html.includes('<textarea'), 'A staff authoring form was prerendered');
    assert.ok(!html.includes('createdByAuthUserId') && !html.includes('contentHash') && !html.includes('fake.access'), 'Staff state leaked into generated HTML');
  }
  // The shared mobile menu includes a local confirmation dialog on both pages.
  for (const path of ['account/index.html', 'account/connections/index.html']) {
    const doc = await documentFor(path);
    for (const form of doc.querySelectorAll('form')) {
      assert.ok(form.matches('dialog form[method="dialog"]') && !form.closest('main'), 'Unexpected prerendered form on ' + path);
    }
  }
  const account = await readFile(resolve(root, 'dist/account/index.html'), 'utf8');
  assert.match(account, /<noscript>/);
  assert.match(account, /noindex,nofollow/);
  assert.doesNotMatch(account, /settingsBaseUrl|gameActionsBaseUrl|transactionId|Claim reward|reward-history/);
  assert.doesNotMatch(account, /View inventory|itemCategory|My items/);
  assert.doesNotMatch(account, /subtitlesOn|disableAnimatedUIBackgrounds|Edit settings/);
  assert.doesNotMatch(account, /<input|accessToken|refreshToken|sessionId|This device|Confirm sign-out/);
  const connections = await readFile(resolve(root, 'dist/account/connections/index.html'), 'utf8');
  assert.match(connections, /<noscript>/);
  assert.match(connections, /noindex,nofollow/);
  assert.doesNotMatch(connections, /<input|targetAuthUserId|accessToken|id="friend-code"/);
  for (const path of ['admin/news/', 'admin/news/editor/', 'admin/live-ops/dashboard/', 'admin/live-ops/events/']) {
    const staff = await documentFor(path + 'index.html');
    assert.ok(staff.querySelector('meta[name="robots"][content="noindex,nofollow"]'));
    assert.ok(staff.querySelector('meta[name="referrer"][content="no-referrer"]'));
    assert.ok(staff.querySelector('header a[href="/account/"]'));
    assert.ok(staff.querySelector('header a[href="/"]'));
    assert.ok(!staff.querySelector('main input, main textarea, main [aria-label="Staff tools"]'));
  }
  const game = await documentFor('projects/thebestestbeehive/index.html');
  for (const area of ['events', 'news']) {
    assert.ok(game.querySelector('a[href="/' + area + '/?project=game-thebestestbeehive"]'));
  }
  const projectSelect = (await documentFor('events/index.html')).querySelector('select#live-ops-project');
  const choices = JSON.parse(projectSelect.dataset.projects);
  assert.deepEqual(choices.filter(item => item.title === 'The Bestest Beehive'), [
    { id: 'game-thebestestbeehive', title: 'The Bestest Beehive', aliases: ['thebestestbeehive'] }
  ]);
  const contact = await readFile(resolve(root, 'dist/contact/index.html'), 'utf8');
  assert.ok((await documentFor('contact/index.html')).querySelector('main a[href="https://support.bigfootds.com/"]'));
  assert.ok(contact.includes('href="mailto:support@bigfootds.com"'));
  const home = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  assert.match(home, /href="https:\/\/support\.bigfootds\.com\/"[^>]*>Get support ↗<\/a>/);
  assert.ok(!home.includes('/admin/support'), 'The public links must lead to intake only');

  await checkVisits();
  events = [restoredEvent];
  // Check preview reads without starting a second Astro process.
  previewOrigin = 'http://127.0.0.1:4376';
  const api = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  const lookup = api + 'events/' + restoredEvent.id + '?run=';
  const preflight = (path, names, origin = previewOrigin, method = 'GET') => fetch(api + path, {
    method: 'OPTIONS', headers: { origin, 'access-control-request-method': method, 'access-control-request-headers': names }
  });
  for (const path of ['projects?locale=fr', 'events?locale=fr&region=CA', 'events/' + restoredEvent.id + '?locale=fr']) {
    const url = new URL(api + path);
    const init = createPublicLiveOpsRequestInit(new AbortController().signal, url);
    const names = [...new Headers(init.headers).keys()].filter(name => name !== 'accept');
    const permission = await preflight(path, names.join(', '));
    assert.equal(permission.status, 204);
    assert.equal(permission.headers.get('access-control-allow-origin'), previewOrigin);
    assert.equal(permission.headers.get('access-control-allow-methods'), 'GET');
    assert.equal(permission.headers.get('access-control-allow-headers'), names.join(', '));
    const response = await fetch(url, init);
    assert.equal(response.headers.get('access-control-allow-origin'), previewOrigin);
    assert.equal(response.status, 200);
  }
  assert.equal((await preflight('events', 'contentlanguage, authorization')).status, 403);
  assert.equal((await preflight('events', 'productname')).status, 403);
  assert.equal((await preflight('projects', 'discoveryregion')).status, 403);
  assert.equal((await preflight('wallet', 'contentlanguage')).status, 403);
  assert.equal((await preflight('events', 'contentlanguage', 'https://example.invalid')).status, 403);
  assert.equal((await preflight('events', 'contentlanguage', previewOrigin, 'POST')).status, 403);
  assert.deepEqual(await (await fetch(api + 'events?q=spring')).json(), { items: [restoredEvent] });
  assert.deepEqual(await (await fetch(api + 'events?period=past')).json(), { items: [] });
  assert.equal((await fetch(lookup + activeEvent.startsAt)).status, 404);
  assert.equal((await (await fetch(lookup + restoredEvent.startsAt)).json()).period, 'current');
  assert.equal((await fetch(api + 'projects', { headers: { accessToken: 'fixture' } })).status, 403);
  assert.equal((await fetch(api + 'events', { method: 'POST' })).status, 403);
  assert.equal((await fetch(api + 'wallet')).status, 404);
  console.log('Visit-time content, withdrawal, availability, translations, static shells and CORS passed in one build.');
}

try {
  if (previewMode) await previewLocal();
  else await verifyBuild();
} finally {
  await new Promise((resolveClose) => server.close(resolveClose));
}
