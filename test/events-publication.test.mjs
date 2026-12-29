import assert from 'node:assert/strict';
import test from 'node:test';
import { readPublicLiveOpsCatalogue, readPublicLiveOpsEvent } from '../src/lib/liveops-discovery.mjs';

const firstId = 'evt_0123456789abcdef0123456789abcdef';

function publicEvent(id, overrides = {}) {
  return {
    id,
    projectId: 'thebestestbeehive',
    startsAt: '2026-09-12T00:00:00.000Z',
    summary: 'A short public Event summary.',
    tags: ['event'],
    title: 'A public Event',
    ...overrides
  };
}

function page(items, nextCursor) {
  return {
    items,
    ...(nextCursor === undefined ? {} : { nextCursor })
  };
}

test('live list and detail readers permit only the public product and positive whole reward quantity', async () => {
  const reward = { productId: 'honey-tokens', quantity: 3 };
  const event = publicEvent(firstId, { reward });
  assert.deepEqual(readPublicLiveOpsEvent({ event }).reward, reward);
  assert.deepEqual(readPublicLiveOpsCatalogue(page([event])).items[0].reward, reward);
  for (const malformed of [null, { ...reward, quantity: 0 }, { ...reward, quantity: 0.5 },
    { ...reward, productId: '../other' }, { ...reward, staffId: 'private' }]) {
    const item = { ...event, reward: malformed };
    assert.throws(() => readPublicLiveOpsEvent({ event: item }), /reward/);
    assert.throws(() => readPublicLiveOpsCatalogue(page([item])), /reward/);
  }
});
