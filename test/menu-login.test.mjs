import assert from 'node:assert/strict';
import test from 'node:test';
import { createMenuLogin } from '../src/lib/menu-login.mjs';
import { writeStoredBrowserAuthSession, readStoredBrowserAuthSession } from '../src/lib/browser-auth-session.mjs';

const url = new URL('http://127.0.0.1/account/?preview=1');
test('the fictional menu cannot read a real login or start sign-out', () => {
  const menu = createMenuLogin({ development: true, url, storage: () => assert.fail('storage accessed') });
  assert.equal(menu.read(), undefined);
  assert.equal(menu.begin(), false);
  assert.equal(menu.confirm(), false);
});

test('losing access to storage cancels a pending sign-out', () => {
  let blocked = false;
  const storage = {
    getItem() {
      if (blocked) throw new Error('Storage disabled');
      return JSON.stringify({ accessToken: 'first', refreshToken: 'old' });
    },
    removeItem() { assert.fail('An unconfirmed login was cleared'); }
  };
  const menu = createMenuLogin({ development: false, url, storage: () => storage });
  menu.read();
  assert.equal(menu.begin(), true);
  blocked = true;
  assert.equal(menu.begin(), false);
  blocked = false;
  assert.equal(menu.confirm(), false);
});

test('menu confirmation is single use and cannot sign out another login', () => {
  let data;
  const storage = { getItem: () => data ?? null, setItem: (_, value) => { data = value; }, removeItem: () => { data = undefined; } };
  const first = { accessToken: 'first', refreshToken: 'old' };
  const second = { accessToken: 'second', refreshToken: 'new' };
  const menu = createMenuLogin({ development: false, url, storage: () => storage });
  writeStoredBrowserAuthSession(storage, first);
  assert.deepEqual(menu.read(), first);
  assert.equal(menu.begin(), true);
  writeStoredBrowserAuthSession(storage, second);
  assert.equal(menu.confirm(), false);
  assert.deepEqual(readStoredBrowserAuthSession(storage), second);
  menu.read();
  assert.equal(menu.begin(), true);
  menu.cancel();
  assert.equal(menu.confirm(), false);
  menu.read();
  assert.equal(menu.begin(), true);
  assert.equal(menu.confirm(), true);
  assert.equal(menu.confirm(), false);
  assert.equal(readStoredBrowserAuthSession(storage), undefined);
});
