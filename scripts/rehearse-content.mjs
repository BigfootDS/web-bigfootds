import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const mongo = 'mongo:8.0.38@sha256:479e85ced54ffb8a40dade1dcde2da2a9ae858515b9415e9cc54bfb8f0575d01';
const node = 'node:24-bookworm-slim@sha256:55fb5f5a527ea2c5c4a95f963e48ef90aa38c7b346054fdc8ee9957a2b55d205';
const root = fileURLToPath(new URL('../', import.meta.url));
const parent = resolve(process.argv[2] ?? resolve(root, '..'));
const docker = (args, options = {}) => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true, ...options })?.trim();
const endpoint = process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT ? process.env.DOCKER_HOST
  : docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
if (!endpoint.startsWith('npipe:////./pipe/') && !endpoint.startsWith('unix:///')) throw new Error('Local Docker required.');

/** Mount only compiled services, the reader modules and dependencies. Never mount checkout roots or environment files. */
function mount(directory, target, paths) {
  return paths.flatMap(path => {
    const source = resolve(directory, path);
    if (source.includes(',') || !existsSync(source)) throw new Error('Build both services and install website dependencies first.');
    return ['--mount', 'type=bind,source=' + source + ',target=/' + target + '/' + path + ',readonly'];
  });
}
const mounts = [
  ...mount(root, 'web', ['package.json', 'src/lib', 'scripts/content-readiness.mjs', 'node_modules']),
  ...mount(resolve(parent, 'ms-liveopsconfig'), 'live', ['package.json', 'dist/src', 'node_modules']),
  ...mount(resolve(parent, 'ms-news'), 'news', ['package.json', 'dist/src', 'node_modules'])
];
const start = ['run', '--rm', '--read-only', '--pull=never', '--cap-drop=ALL', '--security-opt=no-new-privileges'];
const id = docker([...start, '--detach', '--network=none', '--user=mongodb',
  '--tmpfs=/data/rehearsal:rw,nosuid,nodev,noexec,mode=1777', '--entrypoint=timeout', mongo,
  '--kill-after=10', '180', 'mongod', '--dbpath', '/data/rehearsal', '--replSet', 'contentTest',
  '--bind_ip', '127.0.0.1', '--port', '27017', '--nounixsocket', '--oplogSize', '50', '--wiredTigerCacheSizeGB', '0.3']);
if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('No private database container.');
try {
  docker([...start, '--network=container:' + id, '--user=node', '--workdir=/web', '--interactive',
    ...mounts, node, 'node', '--input-type=module'], {
    input: 'await (' + rehearse.toString() + ')()', stdio: ['pipe', 'inherit', 'inherit'], timeout: 120000
  });
} finally {
  docker(['stop', '--timeout=10', id]);
}

/**
 * Runs exclusively inside the new database container's private network namespace.
 * The two services use their own Mongoose installations and independent databases.
 * Only signing is simulated. The News service still enforces current publication.
 */
async function rehearse() {
  const { default: assert } = await import('node:assert/strict');
  const { once } = await import('node:events');
  const { createServer } = await import('node:http');
  const { default: eventsDb } = await import('/live/node_modules/mongoose/index.js');
  const { default: newsDb } = await import('/news/node_modules/mongoose/index.js');
  const { createServerConfig: liveApp } = await import('/live/dist/src/serverConfig.js');
  const { createServerConfig: newsApp } = await import('/news/dist/src/serverConfig.js');
  const { initialiseLiveOpsConfigIndexes, MongooseLiveOpsConfigurationRepository } =
    await import('/live/dist/src/configuration/configurationModel.js');
  const { createEditorialConfigurationRevision } = await import('/live/dist/src/configuration/editorialConfiguration.js');
  const { NewsPostModel } = await import('/news/dist/src/database/models/newsPostModel.js');
  const { checkContent } = await import('/web/scripts/content-readiness.mjs');
  const { fetchPublicNews, readNewsArticle } = await import('/web/src/lib/public-news.mjs');
  const { fetchCurrentEvent } = await import('/web/src/lib/event-detail-availability.mjs');
  const { createLiveOpsCatalogueUrl, createPublicLiveOpsRequestInit, readPublicLiveOpsCatalogue } =
    await import('/web/src/lib/liveops-discovery.mjs');

  const base = 'mongodb://127.0.0.1:27017/';
  const client = await eventsDb.mongo.MongoClient.connect(base + '?directConnection=true');
  const admin = client.db('admin');
  await admin.command({ replSetInitiate: { _id: 'contentTest', members: [{ _id: 0, host: '127.0.0.1:27017' }] } });
  while (!(await admin.command({ hello: 1 })).isWritablePrimary) await new Promise(r => setTimeout(r, 200));
  await client.close();
  await eventsDb.connect(base + 'events?replicaSet=contentTest');
  await newsDb.connect(base + 'news?replicaSet=contentTest');
  await initialiseLiveOpsConfigIndexes();
  const repository = new MongooseLiveOpsConfigurationRepository();
  const hour = n => new Date(Date.UTC(2026, 11, 1, 12 + n));
  let now = hour(0);
  const projectId = 'release-rehearsal';
  const assetId = 'nma_' + 'a'.repeat(32);
  for (const [index, offset] of [-3, -1, 1].entries()) {
    await createEditorialConfigurationRevision(repository, {
      projectId, configKey: 'festival-' + index, schemaVersion: 1, configType: 'event_schedule', status: 'scheduled',
      startsAt: hour(offset), endsAt: hour(offset + 2), createdByAuthUserId: 'fixture', payload: { private: true },
      publicPresentation: { id: 'evt_' + String(index + 1).repeat(32), title: 'Festival', summary: 'Public summary.',
        tags: ['event'], regions: ['AU'], showUpcoming: true, retainPast: index === 0 }
    }, hour(-5));
  }
  const document = { type: 'doc', format: 'tiptap-json-v1', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Fixture' }] },
    { type: 'image', attrs: { assetId, alt: 'Poster' } }
  ] };
  const article = {
    category: 'release-notes', projectId, tags: ['news'], mediaAssetIds: [assetId], createdByAuthUserId: 'fixture',
    content: ['fr', 'en-AU'].map(locale => ({ locale, body: 'Fixture', summary: 'Summary', document,
      title: locale === 'fr' ? 'Nouvelles' : 'News' })),
    status: 'published', publishAt: hour(0), unpublishAt: hour(1), createdAt: hour(-1), updatedAt: hour(-1)
  };
  const { insertedId } = await NewsPostModel.collection.insertOne(article);
  await NewsPostModel.collection.insertOne({ ...article, status: 'draft', _id: new newsDb.Types.ObjectId() });
  const settings = { now: () => now, allowedCorsOrigins: ['https://bigfootds.com'], enableRequestLogging: false };
  const servers = [];
  async function listen(app) {
    const server = createServer(app);
    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
  }
  try {
    const live = await listen(liveApp({ ...settings, projectDirectoryRepository: repository, publicLiveOpsCatalogueRepository: repository }));
    const news = await listen(newsApp({ ...settings, newsMediaService: {
      createPublicDeliveryUrl: async () => 'https://storage.googleapis.com/fixture/poster'
    } }));
    const results = await checkContent({ live, news });
    assert.deepEqual(results.filter(row => row.status !== 'pass'), []);
    const items = async region => {
      const url = createLiveOpsCatalogueUrl(live, {});
      if (region) url.searchParams.set('region', region);
      return readPublicLiveOpsCatalogue(await (await fetch(url, createPublicLiveOpsRequestInit(undefined, url))).json()).items;
    };
    assert.equal((await items('CA')).length, 0);
    assert.equal((await items()).length, 0);
    const [event] = await items('AU');
    const detail = () => fetchCurrentEvent({ apiBaseUrl: live, eventId: event.id, run: event.startsAt });
    assert.equal((await detail()).period, 'current');
    const stories = () => fetchPublicNews({ apiBaseUrl: news, locale: 'fr' });
    assert.deepEqual((await stories()).posts.map(post => post.content.title), ['Nouvelles']);
    now = hour(1);
    assert.equal((await detail()).status, 'unavailable');
    assert.equal((await items('AU'))[0].startsAt, now.toISOString());
    assert.equal((await stories()).posts.length, 0);
    assert.equal(await readNewsArticle({ apiBaseUrl: news, id: String(insertedId), locale: 'fr' }), null);
    assert.equal((await fetch(news + '/api/v1/news/media/' + assetId, { redirect: 'manual' })).status, 404);
    console.log(results.length + ' checks passed. Region exclusion, translation, draft, expiry, media withdrawal and run turnover passed.');
  } finally {
    for (const server of servers) server.close();
    await Promise.all([eventsDb.disconnect(), newsDb.disconnect()]);
  }
}
