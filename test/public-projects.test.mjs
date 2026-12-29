import assert from 'node:assert/strict';
import test from 'node:test';
import { eventProjectOptions, indexProjects, newsProjectIndex } from '../src/lib/event-project-options.mjs';
import { loadPublicDirectory, readPublicProjects } from '../src/lib/public-project-directory.mjs';
import { filterPublicNews, readNewsFilters, serialiseNewsFilters } from '../src/lib/news-discovery.mjs';

const id = 'game-thebestestbeehive';
const slug = 'thebestestbeehive';
const defaults = eventProjectOptions([
  { id: slug, data: { title: 'The Bestest Beehive' } },
  { id, data: { title: 'Duplicate' } },
  { id: 'sourcepool', data: { title: 'Sourcepool' } }
]);
const project = { id, displayName: 'Beehive', slug: 'bee', aliases: [slug, 'hive'] };
const base = 'https://events.example.test';

test('one entry per project with stable static links and no prefix guessing', () => {
  const fallback = indexProjects(defaults);
  assert.equal(defaults.length, 2);
  assert.equal(fallback.label(id), 'The Bestest Beehive');
  assert.equal(fallback.canonical(slug), id);
  assert.equal(fallback.canonical('sourcepool'), 'sourcepool');
  assert.equal(fallback.label('game-sourcepool'), 'game-sourcepool');
});

test('public display and News filters treat every spelling as the same project without rewriting articles', () => {
  const directory = readPublicProjects({ items: [project] });
  const posts = [slug, id, 'bee', 'hive', 'bees'].map(projectId => Object.freeze({ projectId }));
  for (const key of [slug, id, 'hive', 'bee']) {
    assert.equal(directory.canonical(key), id);
    assert.equal(directory.label(key), 'Beehive');
    assert.deepEqual(filterPublicNews(posts, { project: key }, directory.canonical), posts.slice(0, 4));
  }
  assert.equal(posts[0].projectId, slug);
});

test('refuses staff metadata, conflicting names, malformed records and unbounded payloads', () => {
  for (const items of [
    [{ ...project, archived: false }], [project, { ...project, id: 'other' }],
    [{ ...project, displayName: ' ' }], [{ ...project, aliases: ['x/y'] }],
    [{ ...project, slug: '../../' }], [{ ...project, aliases: Array(17).fill('key') }],
    Array(501).fill(project)
  ]) assert.throws(() => readPublicProjects({ items }));
  assert.throws(() => readPublicProjects({ items: [project], audit: [] }));
});

test('fresh, anonymous reads observe renames and hide archived entries without falling back on valid empty results', async () => {
  const signal = new AbortController().signal;
  for (const items of [[project], [{ ...project, displayName: 'Renamed' }], []]) {
    const result = await loadPublicDirectory(base, defaults, signal, async (url, init) => {
      assert.equal(url.href, base + '/api/v1/projects?locale=en-AU');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.cache, 'no-store');
      assert.equal(init.redirect, 'error');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.deepEqual(init.headers, { accept: 'application/json', contentLanguage: 'en-AU' });
      return Response.json({ items });
    });
    assert.equal(result.label(slug), items[0]?.displayName ?? slug);
    assert.equal(result.entries.length, items.length);
  }
});

test('invalid, failed and unavailable directory requests use only the original public names', async () => {
  let requests = 0;
  for (const [origin, response] of [[base, new Response(null, { status: 503 })],
    [base, Response.json({ items: [{ ...project, audit: true }] })], [base], ['http://unsafe.test']]) {
    const result = await loadPublicDirectory(origin, defaults, new AbortController().signal, async () => {
      requests++;
      if (!response) throw new Error('offline');
      return response;
    });
    assert.equal(result.label(id), 'The Bestest Beehive');
  }
  assert.equal(requests, 3);
});

test('News preserves dotted and underscored project aliases without loosening category and tag filters', () => {
  const aliases = ['hive.v2', 'hive_old'];
  const directory = readPublicProjects({ items: [{ ...project, aliases }] });
  const posts = [{ projectId: id }, { projectId: 'game-godmaker' }];
  for (const alias of aliases) {
    const filters = readNewsFilters(new URLSearchParams({ project: alias, category: alias, tag: alias }));
    assert.deepEqual(filters, { project: alias });
    assert.equal(serialiseNewsFilters(filters).get('project'), alias);
    assert.deepEqual(filterPublicNews(posts, filters, directory.canonical), [posts[0]]);
  }
});

test('delisting from Events keeps one name and filter for published News under both IDs', () => {
  const directory = readPublicProjects({ items: [] });
  const news = newsProjectIndex(directory, defaults);
  const posts = [slug, id, 'other'].map(projectId => ({ projectId }));
  assert.deepEqual([...new Set(posts.map(post => news.canonical(post.projectId)))], [id, 'other']);
  assert.deepEqual(filterPublicNews(posts, { project: slug }, news.canonical), posts.slice(0, 2));
  assert.equal(news.label(id), 'The Bestest Beehive');
  assert.deepEqual(directory.entries, []);
  const edited = newsProjectIndex(readPublicProjects({ items: [project] }), defaults);
  assert.equal(edited.label(slug), project.displayName);
});
