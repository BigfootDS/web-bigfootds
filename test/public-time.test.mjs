import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarDate, instantLabels } from '../src/lib/public-time.mjs';

test('Sydney summer time rolls over to the following morning and keeps the UTC value', () => {
  const { local, utc } = instantLabels(new Date('2026-12-17T22:00:00Z'), 'en-AU', 'Australia/Sydney');
  assert.match(local, /18 Dec 2026.*9:00.*am AEDT/);
  assert.match(utc, /17 Dec 2026.*22:00 UTC/);
});

test('date-only releases keep the calendar day regardless of viewer time zone', () => {
  const release = new Date('2017-10-13');
  assert.equal(calendarDate(release), '13 Oct 2017');
  assert.match(instantLabels(release, 'en-AU', 'America/Los_Angeles').local, /12 Oct/);
});
