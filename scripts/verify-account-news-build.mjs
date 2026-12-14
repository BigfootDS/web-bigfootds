import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const articles = [
  ['2024-12-29-website-overhaul', '6abc9266f576bac82f5f8fe3', '6b13a2ab6dbc48bdf20a9c2f', '2024-12-29', 'Website Overhaul'],
  ['2024-12-31-2024-year-in-review', '6abc934df576bac82f5f8fe5', '6b13a3156dbc48bdf20a9c32', '2024-12-31', '2024 Year In Review'],
  ['2025-12-31-2025-year-in-review', '6abc93e9f576bac82f5f8fe6', '6b13a3886dbc48bdf20a9c36', '2025-12-31', '2025 Year In Review']
];
const posts = articles.map(([, , id, date, title]) => ({ id, projectId: 'web-bigfootds',
  category: 'news', tags: ['news'], publishAt: `${date}T12:00:00.000Z`,
  content: { locale: 'en-AU', title, summary: 'Fixture & summary', body: 'Public fixture article.' } }));

const run = {
  id: 'evt_0123456789abcdef0123456789abcdef', projectId: 'thebestestbeehive',
  title: 'Fixture festival', summary: 'Do not publish a stale summary.', tags: ['garden'],
  startsAt: '2026-12-11T22:00:00.000Z', endsAt: '2026-12-19T22:00:00.000Z'
};
const gallery = ['0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210']
  .map((id, i) => ({ type: 'image', attrs: { assetId: 'nma_' + id, alt: 'Garden ' + i, caption: 'View ' + i } }));
const story = {
  ...posts[0], projectId: run.projectId, id: '6b13a2ab6dbc48bdf20a9c30', publishAt: run.startsAt,
  tags: ['garden'], content: {
    ...posts[0].content, title: 'A new garden', document: {
      type: 'doc', format: 'tiptap-json-v1', content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'A walk around the garden.' }] },
        { type: 'imageGallery', attrs: { layout: 'carousel' }, content: gallery }
      ]
    }
  }
};
posts.push(story, { ...posts[1], id: '6b13a2ab6dbc48bdf20a9c31', publishAt: '2026-01-01T00:00:00.000Z',
  content: { ...posts[1].content, title: 'Studio update' } });

// Only public build reads are implemented. An accidental build-time account or
// editorial request fails rather than reaching any real service or provider.
const requests = [];
const server = createServer((request, response) => {
  requests.push(request.url);
  response.setHeader('Content-Type', 'application/json');
  if (request.url?.startsWith('/api/v1/news?')) {
    response.end(JSON.stringify({ results: posts, pagination: {} }));
  } else if (request.url?.startsWith('/api/v1/events?')) {
    response.end(JSON.stringify({ items: [run] }));
  } else {
    response.statusCode = 404;
    response.end('{}');
  }
});

await new Promise((resolveListening, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolveListening);
});

try {
  const origin = `http://127.0.0.1:${server.address().port}`;
  // npm_execpath is supplied by `npm run test:build`; the fallback supports
  // direct invocation on the bundled Node/npm installation as well.
  const npmCli = process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  const environment = { ...process.env, NODE_ENV: 'production', MS_NEWS_BASE_URL: origin, MS_LIVEOPSCONFIG_BASE_URL: origin };
  for (const service of ['AUTH', 'ACCOUNTS', 'USERRELATIONS', 'NEWS', 'LIVEOPSCONFIG']) {
    environment[`PUBLIC_MS_${service}_BASE_URL`] = origin;
  }
  const build = spawn(process.execPath, [npmCli, 'run', 'build'], { cwd: root, env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  build.stdout.on('data', (chunk) => { output += chunk; });
  build.stderr.on('data', (chunk) => { output += chunk; });
  const exitCode = await new Promise((resolveExit, reject) => { build.once('error', reject); build.once('close', resolveExit); });
  assert.equal(exitCode, 0, `Fixture build failed:\n${output.slice(-12_000)}`);
  const page = async (route) => new JSDOM(await readFile(resolve(root, 'dist', route, 'index.html'), 'utf8')).window.document;
  const home = await page('');
  assert.equal(home.querySelectorAll('main .card').length, 6);
  assert.deepEqual([...home.querySelectorAll('main a[href^="/projects/"]:not([href*="#"])')].map(link => link.textContent),
    ['Planet Protector VR', 'Godmaker: Patrons & Prophets', 'The Bestest Beehive']);
  assert.ok(home.querySelector('header a[href="/events/"]'));
  assert.ok(home.querySelector('a[href="/sitemap/"]'));
  assert.equal((await page('news')).querySelectorAll('[data-news-id]').length, 5, 'No-script readers get every story');
  const garden = await page('news/' + story.id);
  assert.ok(garden.querySelector('.reading-bar img').src.endsWith(gallery[0].attrs.assetId));
  assert.equal(garden.querySelectorAll('figure a img').length, 2);
  assert.ok(garden.querySelector('time').dateTime === run.startsAt);
  const projects = await page('projects');
  assert.equal(projects.querySelectorAll('#games .card').length, 3);
  const files = await readdir(resolve(root, 'src/content/projects'));
  for (const file of files.filter(name => /\.mdx?$/.test(name))) {
    const slug = file.replace(/\.mdx?$/, '');
    assert.ok(projects.querySelector(`[data-project-id="${slug}"] a[href="/projects/${slug}/"]`), file);
    assert.ok((await page('projects/' + slug)).querySelector('#quick-info a'), file);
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
  assert.equal((await page('contact')).querySelectorAll('.social-links a').length, 7);
  const detail = await page('events/' + run.id);
  assert.ok(!detail.documentElement.outerHTML.includes(run.title) && !detail.documentElement.outerHTML.includes(run.summary));
  assert.ok(detail.querySelector('#event-unavailable a[href="/sitemap/"]'));
  assert.ok((await page('events/current')).querySelector('meta[name="robots"][content="noindex"]'));
  const feed = await readFile(resolve(root, 'dist/rss.xml'), 'utf8');
  for (const [slug, previousId, id] of articles) {
    const article = await readFile(resolve(root, `dist/news/${id}/index.html`), 'utf8');
    for (const alias of [slug, previousId]) {
      const redirect = await readFile(resolve(root, `dist/news/${alias}/index.html`), 'utf8');
      assert.ok(redirect.includes(`content="0; url=/news/${id}/"`), `Missing redirect for ${alias}`);
      assert.ok(redirect.includes(`href="https://bigfootds.com/news/${id}/"`), `Missing canonical for ${alias}`);
      assert.ok(redirect.includes('noindex, follow'));
      assert.ok(!redirect.includes('Public fixture article.'), 'A legacy route retained article content');
    }
    assert.ok(article.includes('Public fixture article.'));
    assert.ok(feed.includes(`/news/${id}/`));
    assert.ok(!feed.includes(`/news/${slug}/`));
  }
  assert.ok(feed.includes('Fixture &amp; summary'));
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
  for (const route of ['dashboard', 'events']) {
    const html = await readFile(resolve(root, `dist/admin/live-ops/${route}/index.html`), 'utf8');
    assert.ok(html.includes('<noscript>'), 'A staff shell omitted its no-JavaScript guidance');
    assert.ok(!html.includes('<input') && !html.includes('<textarea'), 'A staff authoring form was prerendered');
    assert.ok(!html.includes('createdByAuthUserId') && !html.includes('contentHash') && !html.includes('fake.access'), 'Staff state leaked into generated HTML');
  }
  assert.equal(requests.length, 2, 'The build requested an unexpected service path');
  assert.ok(requests.every((path) => path.startsWith('/api/v1/news?') || path.startsWith('/api/v1/events?')), 'An editorial request ran during static build');
  console.log('Fixture build passed: public pages, Projects, current Event fallback, News galleries/redirects/RSS, five client-only account pages, two staff Event shells and no editorial build calls.');
} finally {
  await new Promise((resolveClose) => server.close(resolveClose));
}
