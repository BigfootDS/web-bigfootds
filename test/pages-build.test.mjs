import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { checkPages } from '../scripts/check-pages.mjs';

test('Pages rejects missing or swapped origins, leaked chunks and unexpected routes before upload', async t => {
  const root = await mkdtemp(join(tmpdir(), 'bigfootds-pages-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const add = async (file, body = '') => {
    const path = join(root, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  };
  const origins = ['auth', 'accounts', 'userrelations', 'news', 'liveopsconfig'].map(name => {
    const key = 'PUBLIC_MS_' + name.toUpperCase() + '_BASE_URL';
    const prior = process.env[key];
    t.after(() => { if (prior === undefined) delete process.env[key]; else process.env[key] = prior; });
    return process.env[key] = 'https://' + name + '.bigfootds.dev/';
  });
  for (const page of ['account', 'account/connections', 'account/forgot-password', 'account/profile',
    'account/register', 'account/reset-password', 'account/verify-email', 'admin/news', 'admin/news/editor',
    'admin/live-ops/dashboard', 'admin/live-ops/events', 'news', 'news/article', 'events', 'events/current',
    'projects', 'profiles']) await add(page + '/index.html');
  await add('index.html', origins.join(' '));
  await add('404.html');
  await checkPages(root, true);
  delete process.env.PUBLIC_MS_AUTH_BASE_URL;
  await assert.rejects(checkPages(root, true), /PUBLIC_MS_AUTH/);
  process.env.PUBLIC_MS_AUTH_BASE_URL = origins[1];
  await assert.rejects(checkPages(root, true), /PUBLIC_MS_AUTH/);
  process.env.PUBLIC_MS_AUTH_BASE_URL = origins[0];
  await add('_astro/lazy.js', '/v1/users/protected/sessions/revoke');
  await assert.rejects(checkPages(root, true), /Deferred route/);
  await add('_astro/lazy.js', '/api/v1/wallet');
  await assert.rejects(checkPages(root, true), /Deferred route/);
  await add('_astro/lazy.js', 'http://127.0.0.1:5000');
  await assert.rejects(checkPages(root, true), /Loopback service/);
  await add('_astro/lazy.js', '/v1/users/protected/verify');
  await checkPages(root, true);
  await add('admin/support/index.html');
  await assert.rejects(checkPages(root, true), /admin\/support/);
});
