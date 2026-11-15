import assert from 'node:assert/strict';
import test from 'node:test';
import { BROWSER_AUTH_SESSION_STORAGE_KEY } from '../src/lib/browser-auth-session.mjs';
import {
  StaffEventsApiError, canCopyStaffEvent, createStaffEventCandidate, createStaffEventsRequest,
  generateStaffEventId, readStaffEventPreview, readStaffEventRevision, readStaffEventSelection,
  readStaffEventsPage, requestStaffEvents, staffEventHref
} from '../src/lib/staff-events-api.mjs';

const projectId = 'game-thebestestbeehive';
const configKey = 'festival';
const id = '11111111-1111-4111-8111-111111111111';
const publicId = 'evt_0123456789abcdef0123456789abcdef';
const scope = { projectId, configKey };
const session = { accessToken: 'fake.access', refreshToken: 'fake.refresh' };
const candidateForm = { status: 'scheduled', schemaVersion: '1', startsAt: '2026-11-15T11:00:00.000Z', endsAt: '2026-11-15T12:00:00.000Z',
  payload: '{"weather":"sunny"}', publicVisible: true, eventId: publicId, title: 'Festival', summary: 'A public festival.', tags: 'festival' };
const now = new Date('2026-11-15T10:00:00.000Z');
const summary = { id, ...scope, configType: 'event_schedule', schemaVersion: 1, status: 'scheduled', startsAt: candidateForm.startsAt,
  endsAt: candidateForm.endsAt, publicPresentation: { id: publicId, title: 'Festival', summary: 'A public festival.', tags: ['festival'] },
  contentHash: 'a'.repeat(64), createdAt: now.toISOString(), createdByAuthUserId: 'fake-admin-user' };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('creates only reviewed LiveOps paths with pair headers and credential-free fetch settings', () => {
  for (const operation of ['catalogue', 'history', 'detail', 'preview', 'create']) {
    const request = createStaffEventsRequest({ apiBaseUrl: 'https://liveopsconfig.bigfootds.dev', operation, ...scope, id,
      ...(operation === 'preview' || operation === 'create' ? { body: createStaffEventCandidate(candidateForm, now) } : {}), session });
    assert.equal(request.init.headers.get('accessToken'), session.accessToken);
    assert.equal(request.init.headers.get('refreshToken'), session.refreshToken);
    assert.equal(request.init.headers.get('authorization'), null);
    assert.equal(request.init.credentials, 'omit');
    assert.equal(request.init.cache, 'no-store');
    assert.equal(request.init.redirect, 'error');
    assert.equal(request.init.referrerPolicy, 'no-referrer');
    assert.ok(request.url.pathname.startsWith(`/api/v1/projects/${projectId}/configs`));
    assert.ok(!request.url.href.includes(session.accessToken));
  }
  const page = createStaffEventsRequest({ apiBaseUrl: 'http://127.0.0.1:3000', operation: 'history', ...scope, cursor: 'opaque-cursor', session });
  assert.equal(page.url.search, '?limit=20&cursor=opaque-cursor');
});

test('rejects unsafe origins, missing tokens, invalid scope and arbitrary URL selection', () => {
  const request = { apiBaseUrl: 'https://liveopsconfig.bigfootds.dev', operation: 'detail', ...scope, id, session };
  for (const apiBaseUrl of ['http://example.com', 'https://x:y@example.com', 'https://example.com/path', 'https://example.com/?token=x']) {
    assert.throws(() => createStaffEventsRequest({ ...request, apiBaseUrl }), StaffEventsApiError);
  }
  for (const change of [{ session: {} }, { configKey: '../private' }, { id: 'not-a-uuid' }, { operation: 'delete' }]) {
    assert.throws(() => createStaffEventsRequest({ ...request, ...change }), StaffEventsApiError);
  }
  assert.deepEqual(readStaffEventSelection(`?project=${projectId}&key=${configKey}&revision=${id}`), { ...scope, revisionId: id });
  for (const search of ['?project=a&project=b', '?accessToken=fake', '?key=event', '?project=UPPER']) assert.throws(() => readStaffEventSelection(search));
  assert.equal(staffEventHref({ ...scope, revisionId: id }), `/admin/live-ops/events/?project=${projectId}&key=${configKey}&revision=${id}`);
});

test('validates finite UTC candidates, time boundaries, byte size, safe JSON and explicit public metadata', () => {
  const candidate = createStaffEventCandidate(candidateForm, now);
  assert.equal(candidate.configType, 'event_schedule');
  assert.deepEqual(candidate.payload, { weather: 'sunny' });
  assert.equal(createStaffEventCandidate({ ...candidateForm, status: 'published', startsAt: now.toISOString() }, now).status, 'published');
  for (const change of [{ endsAt: '' }, { endsAt: candidateForm.startsAt }, { startsAt: '2026-11-15T11:00:00Z' },
    { status: 'scheduled', startsAt: now.toISOString() }, { status: 'published' }, { status: 'archived' },
    { payload: '{"__proto__":{}}' }, { payload: JSON.stringify('x'.repeat(32767)) },
    { tags: 'festival,festival' }, { eventId: 'legacy-event' }, { title: ' ' }]) {
    assert.throws(() => createStaffEventCandidate({ ...candidateForm, ...change }, now), StaffEventsApiError);
  }
  assert.doesNotThrow(() => createStaffEventCandidate({ ...candidateForm, publicVisible: false, payload: JSON.stringify('x'.repeat(32766)) }, now));
  assert.equal(canCopyStaffEvent(summary), true);
  assert.equal(canCopyStaffEvent({ ...summary, publicPresentation: { ...summary.publicPresentation, id: 'legacy-event' } }), false);
  assert.equal(canCopyStaffEvent({ ...summary, configType: 'shop_rotation' }), false);
  assert.equal(generateStaffEventId({ getRandomValues(bytes) { bytes.fill(1); } }), `evt_${'01'.repeat(16)}`);
});

test('accepts exact scoped UUID revision DTOs and refuses widened, cross-project or payload-bearing summaries', async () => {
  const catalogue = { items: [{ projectId, configKey, latestRevision: summary }], nextCursor: 'next' };
  assert.equal((await readStaffEventsPage(json(catalogue), { projectId })).items[0].configKey, configKey);
  assert.equal((await readStaffEventsPage(json({ items: [summary] }), scope)).items[0].id, id);
  assert.deepEqual((await readStaffEventRevision(json({ revision: { ...summary, payload: {} } }), { ...scope, id })).payload, {});
  for (const row of [{ ...summary, projectId: 'other-project' }, { ...summary, accessToken: 'private' }, { ...summary, payload: {} }]) {
    await assert.rejects(() => readStaffEventsPage(json({ items: [row] }), scope), StaffEventsApiError);
  }
  await assert.rejects(() => readStaffEventRevision(json({ revision: { ...summary, payload: {} } }), { ...scope, id: '22222222-2222-4222-8222-222222222222' }));
  await assert.rejects(() => readStaffEventsPage(json({ items: [summary, summary] }), scope));
  await assert.rejects(() => readStaffEventRevision(json({ revision: { ...summary, payload: { constructor: {} } } }), scope));
});

test('keeps preview advisory, checks candidate projection and never exposes rejected upstream text', async () => {
  const candidate = createStaffEventCandidate(candidateForm, now);
  const preview = { valid: true, advisory: true, evaluatedAt: now.toISOString(), publicEvent: { ...candidate.publicPresentation, projectId, startsAt: candidate.startsAt, endsAt: candidate.endsAt } };
  assert.deepEqual(await readStaffEventPreview(json({ preview }), { projectId, candidate }), preview);
  await assert.rejects(() => readStaffEventPreview(json({ preview: { ...preview, advisory: false } }), { projectId, candidate }));
  await assert.rejects(() => readStaffEventPreview(json({ preview: { ...preview, publicEvent: { ...preview.publicEvent, projectId: 'other' } } }), { projectId, candidate }));
  for (const [status, kind] of [[400, 'validation'], [401, 'rejected'], [403, 'rejected'], [404, 'not-found'], [409, 'conflict'], [500, 'unavailable']]) {
    await assert.rejects(() => readStaffEventsPage(json({ private: 'secret upstream message' }, status), scope), (error) => error.kind === kind && !error.message.includes('secret'));
  }
});

test('verifies before staff calls, renews/retries a denial once and preserves the refresh token', async () => {
  const storage = memoryStorage(session);
  const calls = [];
  let staffCalls = 0;
  const response = await requestStaffEvents({ apiBaseUrl: 'https://liveopsconfig.bigfootds.dev', authBaseUrl: 'https://auth.bigfootds.dev', operation: 'history', ...scope, storage,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.origin === 'https://auth.bigfootds.dev') return json({ accessToken: 'fake.renewed' });
      staffCalls += 1;
      return json({}, 401);
    } });
  assert.equal(response.status, 401);
  assert.equal(staffCalls, 2);
  assert.equal(calls.length, 4);
  assert.equal(calls.at(-1).init.headers.get('refreshToken'), session.refreshToken);
});

test('does not start staff calls without a session or restore a session after delayed verification/sign-out', async () => {
  let calls = 0;
  const input = { apiBaseUrl: 'https://liveopsconfig.bigfootds.dev', authBaseUrl: 'https://auth.bigfootds.dev', operation: 'history', ...scope };
  await assert.rejects(() => requestStaffEvents({ ...input, storage: memoryStorage(), fetchImpl: async () => { calls += 1; return json({}); } }));
  assert.equal(calls, 0);
  const storage = memoryStorage(session);
  let resolveAuth;
  const pending = requestStaffEvents({ ...input, storage, fetchImpl: () => new Promise((resolve) => { resolveAuth = resolve; }) });
  storage.removeItem(BROWSER_AUTH_SESSION_STORAGE_KEY);
  resolveAuth(json({ accessToken: 'fake.late' }));
  await assert.rejects(() => pending, (error) => error.kind === 'stale');
  assert.equal(storage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY), null);
});

test('selection invalidation and newer sign-in prevent stale verification from overwriting current credentials', async () => {
  const storage = memoryStorage(session);
  let current = true;
  let resolveAuth;
  const pending = requestStaffEvents({ apiBaseUrl: 'https://liveopsconfig.bigfootds.dev', authBaseUrl: 'https://auth.bigfootds.dev', operation: 'history', ...scope, storage,
    isCurrent: () => current, fetchImpl: () => new Promise((resolve) => { resolveAuth = resolve; }) });
  current = false;
  const replacement = { accessToken: 'fake.new-user', refreshToken: 'fake.new-refresh' };
  storage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify(replacement));
  resolveAuth(json({ accessToken: 'fake.old-user-renewed' }));
  await assert.rejects(() => pending, (error) => error.kind === 'stale');
  assert.deepEqual(JSON.parse(storage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)), replacement);
});

function memoryStorage(pair) {
  const values = new Map(pair ? [[BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify(pair)]] : []);
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
}
