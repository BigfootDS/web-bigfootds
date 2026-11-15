import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { isAbsolute } from 'node:path';
import {
  createStaffEventCandidate, createStaffEventsRequest, readStaffEventPreview,
  readStaffEventRevision, readStaffEventsPage
} from '../src/lib/staff-events-api.mjs';

// The caller supplies a built test-only module, never an API URL or credential.
// Its injected database/Auth seams run the actual service's HTTP route handlers.
const fixturePath = process.argv[2];
if (!fixturePath || !isAbsolute(fixturePath)) throw new Error('Pass the absolute path to the built MS-LiveOpsConfig tests/helpers/staffContractFixture.js module.');
const { createStaffContractFixture, contractNow, staffCandidate } = await import(pathToFileURL(fixturePath).href);
const fixture = await createStaffContractFixture();
try {
  const origin = new URL(fixture.baseUrl);
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1', 'The contract fixture must listen only on loopback.');
  const scope = { projectId: 'game-thebestestbeehive', configKey: 'contract-event' };
  const session = { accessToken: 'contract-admin', refreshToken: 'fake.contract-refresh' };
  const body = staffCandidate();
  const candidate = createStaffEventCandidate({ status: body.status, schemaVersion: String(body.schemaVersion), startsAt: body.startsAt, endsAt: body.endsAt,
    payload: JSON.stringify(body.payload), publicVisible: true, eventId: body.publicPresentation.id,
    title: body.publicPresentation.title, summary: body.publicPresentation.summary, tags: body.publicPresentation.tags.join(', ') }, contractNow);
  async function send(operation, extra = {}, overrideSession = session) {
    const request = createStaffEventsRequest({ apiBaseUrl: fixture.baseUrl, operation, ...scope, ...extra, session: overrideSession });
    return fetch(request.url, request.init);
  }
  assert.deepEqual((await readStaffEventsPage(await send('catalogue'), scope)).items, []);
  const writesBefore = fixture.repository.writes;
  const preview = await readStaffEventPreview(await send('preview', { body: candidate }), { projectId: scope.projectId, candidate });
  assert.equal(preview.advisory, true);
  assert.equal(fixture.repository.writes, writesBefore);
  assert.equal(fixture.repository.records.length, 0);
  const createdResponse = await send('create', { body: candidate });
  assert.equal(createdResponse.status, 201);
  const created = await readStaffEventRevision(createdResponse, scope);
  assert.equal(fixture.repository.writes, writesBefore + 1);
  assert.equal((await readStaffEventsPage(await send('catalogue'), { projectId: scope.projectId })).items[0].latestRevision.id, created.id);
  const history = await readStaffEventsPage(await send('history'), scope);
  assert.equal(history.items[0].id, created.id);
  assert.ok(!('payload' in history.items[0]));
  assert.equal((await readStaffEventRevision(await send('detail', { id: created.id }), { ...scope, id: created.id })).id, created.id);
  assert.equal((await send('detail', { id: created.id, projectId: 'other-project' })).status, 404);
  assert.equal((await send('detail', { id: created.id, configKey: 'other-key' })).status, 404);
  assert.equal((await send('preview', { body: candidate })).status, 409);
  assert.equal((await send('preview', { body: { ...candidate, schemaVersion: 2 } })).status, 409);
  assert.equal((await send('preview', { configKey: 'other-key', body: candidate })).status, 409);
  assert.equal(fixture.repository.writes, writesBefore + 1, 'Preview reserved or wrote a record.');
  for (const [accessToken, status] of [['not-admin', 401], ['contract-banned', 403], ['contract-unavailable', 500]]) {
    const denied = await send('history', {}, { ...session, accessToken });
    assert.equal(denied.status, status);
    assert.equal(denied.headers.get('cache-control'), 'no-store');
    await assert.rejects(() => readStaffEventsPage(denied, scope));
  }
  const publicBefore = await (await fetch(`${fixture.baseUrl}/api/v1/events`)).json();
  assert.deepEqual(publicBefore.items, [], 'A future/draft candidate leaked into anonymous Events.');
  const activeBody = staffCandidate({ status: 'published', startsAt: '2026-11-15T09:00:00.000Z',
    publicPresentation: { ...body.publicPresentation, id: 'evt_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' } });
  const active = await readStaffEventRevision(await send('create', { configKey: 'active-event', body: activeBody }), { ...scope, configKey: 'active-event' });
  const publicResult = await (await fetch(`${fixture.baseUrl}/api/v1/events/${active.publicPresentation.id}`)).json();
  assert.equal(publicResult.event.id, active.publicPresentation.id);
  for (const key of ['payload', 'configKey', 'contentHash', 'createdByAuthUserId', 'schemaVersion']) assert.ok(!(key in publicResult.event));
  console.log('Actual service/website HTTP contract passed: catalogue, history, UUID detail, zero-write preview, immutable creation/conflicts, scoped denial and public no-leak projection.');
} finally {
  await fixture.close();
}
