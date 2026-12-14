import assert from 'node:assert/strict';
import test from 'node:test';
import { PRIMARY_NAVIGATION_LINKS } from '../src/lib/primary-navigation.mjs';

test('includes Events alongside the four other public destinations, keeping staff and player search out of the menu', () => {
  assert.deepEqual(PRIMARY_NAVIGATION_LINKS.map(({ href }) => href),
    ['/about/', '/news/', '/events/', '/projects/', '/account/']);
});
