import assert from 'node:assert/strict';
import test from 'node:test';

import { fetchCurrentEvent, resolvePublicEventAvailability } from '../src/lib/event-detail-availability.mjs';

const eventId = 'evt_0123456789abcdef0123456789abcdef';

function publicEvent(overrides = {}) {
  return {
    id: eventId,
    projectId: 'thebestestbeehive',
    startsAt: '2026-09-12T00:00:00.000Z',
    summary: 'A public Event detail.',
    tags: ['event'],
    title: 'Public Event',
    ...overrides
  };
}

test('shows only the service-confirmed period for the selected run and never infers history', async () => {
  const event = publicEvent({ endsAt: '2026-09-13T00:00:00.000Z' });
  const request = async (body, run = event.startsAt) => fetchCurrentEvent({
    apiBaseUrl: 'https://liveops.example.test', eventId, run,
    fetchImpl: async url => {
      assert.equal(url.searchParams.get('run'), run);
      return body instanceof Response ? body : Response.json(body);
    }
  });
  for (const period of ['upcoming', 'current', 'past']) {
    assert.deepEqual(await request({ event, period }), { status: 'available', event, period });
  }
  for (const body of [{ event }, { event, period: 'inactive' }, { event: publicEvent(), period: 'past' },
    { event, period: 'past', internal: true }, { event: { ...event, retainPast: true }, period: 'past' },
    { event: { ...event, startsAt: '2026-09-10T00:00:00.000Z' }, period: 'past' },
    new Response(null, { status: 503 })]) assert.equal((await request(body)).status, 'unconfirmed');
  assert.equal((await request({ event, period: 'past' }, 'bad')).status, 'unconfirmed');
  assert.equal((await request(new Response(null, { status: 404 }))).status, 'unavailable');
});

test('treats an Event detail 404 as authoritative unavailability', async () => {
  const availability = await resolvePublicEventAvailability({
    apiBaseUrl: 'https://liveops.example.test',
    eventId,
    fetchImpl: async () => new Response('', { status: 404 })
  });

  assert.equal(availability, 'unavailable');
});

test('accepts only a matching, documented current Event response', async () => {
  let requestedUrl;
  let requestOptions;
  const availability = await resolvePublicEventAvailability({
    apiBaseUrl: 'https://liveops.example.test',
    eventId,
    fetchImpl: async (url, options) => {
      requestedUrl = url;
      requestOptions = options;
      return new Response(JSON.stringify({ event: publicEvent() }), { status: 200 });
    }
  });

  assert.equal(availability, 'available');
  assert.equal(requestedUrl.toString(), `https://liveops.example.test/api/v1/events/${eventId}?locale=en-AU`);
  assert.equal(requestOptions.credentials, 'omit');
  assert.equal(requestOptions.cache, 'no-store');
  assert.equal(requestOptions.referrerPolicy, 'no-referrer');
});

test('keeps generated copy marked unconfirmed when current availability cannot be safely verified', async () => {
  assert.equal(await resolvePublicEventAvailability({
    apiBaseUrl: undefined,
    eventId
  }), 'unconfirmed');
  assert.equal(await resolvePublicEventAvailability({
    apiBaseUrl: 'https://liveops.example.test',
    eventId,
    fetchImpl: async () => new Response(JSON.stringify({ event: publicEvent({ id: 'evt_fedcba9876543210fedcba9876543210' }) }), { status: 200 })
  }), 'unconfirmed');
});

test('renders only current copy and never returns a rejected, mismatched or private response', async () => {
  const current = publicEvent({ title: 'Corrected title' });
  const get = event => fetchCurrentEvent({
    apiBaseUrl: 'https://liveops.example.test', eventId,
    fetchImpl: async () => Response.json({ event })
  });
  assert.deepEqual(await get(current), { status: 'available', event: current });
  assert.deepEqual(await get({ ...current, privateReason: 'private' }), { status: 'unconfirmed' });
  assert.deepEqual(await get({ ...current, id: 'evt_fedcba9876543210fedcba9876543210' }), { status: 'unconfirmed' });
  assert.deepEqual(await fetchCurrentEvent({
    apiBaseUrl: 'https://liveops.example.test', eventId, fetchImpl: async () => new Response('', { status: 503 })
  }), { status: 'unconfirmed' });
});

test('hides stale copy when a restored revision uses the same public Event ID', async () => {
  const expectedEvent = publicEvent();
  const check = event => resolvePublicEventAvailability({
    apiBaseUrl: 'https://liveops.example.test', eventId, expectedEvent,
    fetchImpl: async () => Response.json({ event })
  });
  assert.equal(await check(publicEvent()), 'available');
  for (const update of [
    { title: 'New title' }, { tags: ['new'] }, { summary: 'New summary' }, { projectId: 'new-project' },
    { startsAt: '2026-10-01T00:00:00.000Z' }, { endsAt: '2026-11-01T00:00:00.000Z' }
  ]) assert.equal(await check(publicEvent(update)), 'changed');
  for (const field of ['endedBy', 'restoredFrom', 'authUserId']) {
    assert.equal(await check(publicEvent({ [field]: 'private' })), 'unconfirmed');
  }
});
