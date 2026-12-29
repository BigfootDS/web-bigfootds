import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const publicOrigins = ['accounts', 'auth', 'liveopsconfig', 'news', 'userrelations'];
const staff = ['live-ops/dashboard', 'live-ops/events', 'news', 'news/editor'];
const account = ['', 'connections/', 'forgot-password/', 'profile/', 'register/', 'reset-password/', 'verify-email/'];

/**
 * Reject a Pages artefact that would expose a deferred route or call a missing
 * service, even if an unplanned client island is hidden by CSS or a signed-out UI.
 * Check the actual generated files, including lazy chunks and legacy redirects.
 * @param {string} root Directory of the finished static build.
 * @param {boolean} production Also check the five reviewed production origins.
 */
export async function checkPages(root, production = false) {
  if (production) {
    for (const service of publicOrigins) {
      const key = 'PUBLIC_MS_' + service.toUpperCase() + '_BASE_URL';
      const expected = 'https://' + service + '.bigfootds.dev';
      assert.ok([expected, expected + '/'].includes(process.env[key]), 'Check the Pages origin for ' + key);
    }
  }
  const paths = (await readdir(root, { recursive: true })).map(p => p.replaceAll('\\', '/'));
  const routes = paths.filter(p => /^(?:account|admin|news|events)\/.*\.html$/.test(p)).sort();
  assert.deepEqual(routes, [
    ...staff.map(p => 'admin/' + p + '/index.html'),
    ...account.map(p => 'account/' + p + 'index.html'),
    'news/index.html', 'news/article/index.html', 'events/index.html', 'events/current/index.html'
  ].sort());
  for (const file of ['index.html', '404.html', 'profiles/index.html', 'projects/index.html']) assert.ok(paths.includes(file), file);
  const hosts = new Set();
  for (const file of paths.filter(p => /\.(?:html|js|xml)$/.test(p))) {
    const source = await readFile(join(root, file), 'utf8');
    const deferred = /\/v1\/users\/protected\/(?:sessions|staff-access)|\/api\/v1\/(?:wallet|cosmetics|achievements)|\/account\/(?:transactions|rewards)\/|\/admin\/(?:economy|support|projects)\/|#nameplate-studio|\/rss\.xml|application\/rss\+xml/;
    assert.ok(!deferred.test(source), 'Deferred route or client in ' + file);
    if (production) {
      for (const [, service] of source.matchAll(/https:\/\/([a-z0-9-]+)\.bigfootds\.dev\b/gi)) hosts.add(service);
      assert.ok(!source.includes('http://127.0.0.1:'), 'Loopback service in ' + file);
    }
  }
  if (production) assert.deepEqual([...hosts].sort(), publicOrigins);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkPages('dist', true);
  console.log('Verified public Pages routes, origins and client bundles.');
}
