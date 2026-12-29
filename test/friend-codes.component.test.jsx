import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import RelationshipPanel from '../src/components/RelationshipPanel.jsx';
import { BROWSER_AUTH_SESSION_STORAGE_KEY } from '../src/lib/browser-auth-session.mjs';

const authBaseUrl = 'http://localhost:3030';
const apiBaseUrl = 'http://localhost:3031';
const code = 'ABcdEFghIJklMNopQRstUV-_';
const replacement = '1234567890_1234567890-aZ';
const click = name => fireEvent.click(screen.getByRole('button', { name }));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const getCodeField = () => screen.getByLabelText('Friend code');

function setAccount(name) {
  const value = JSON.stringify({ accessToken: name, refreshToken: 'refresh-' + name });
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, value);
  return value;
}

async function open(name = 'owner') {
  setAccount(name);
  const view = render(<RelationshipPanel apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByText('Your connection lists are up to date.');
  return view;
}

function submit(value) {
  fireEvent.change(getCodeField(), { target: { value } });
  click('Send friend request');
}

/** Serve two signed-in users from one synthetic relationship. All traffic stays in memory. */
function fixture(override = () => undefined) {
  const writes = [];
  let active;
  let pending = false;
  let friends = false;
  let blocked = false;
  const page = (idField, name) => json({ hasMore: false, items: name ? [{ [idField]: name }] : [], nextCursor: null });
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    const actor = init.headers.get('accessToken');
    const owner = actor === 'owner';
    const path = url.pathname.replace('/api/v1/relationships/', '');
    const body = init.body && JSON.parse(init.body);
    const method = init.method ?? 'GET';
    if (method !== 'GET') writes.push({ actor, method, path, body });
    const custom = override({ actor, method, path, body });
    if (custom) return custom;
    if (url.origin === authBaseUrl) return json({ accessToken: actor });

    if (method === 'GET') {
      switch (path) {
        case 'friend-code': return json({ active: owner && Boolean(active) });
        case 'summary': return json({
          activeBlockCount: Number(owner && blocked), visibleFriendCount: Number(friends),
          incomingPendingCount: Number(owner && pending), outgoingPendingCount: Number(!owner && pending)
        });
        case 'friends': return page('friendAuthUserId', friends && (owner ? 'guest' : 'owner'));
        case 'blocks': return page('blockedAuthUserId', owner && blocked && 'guest');
        case 'friend-requests/outgoing': return page('targetAuthUserId', !owner && pending && 'owner');
        case 'friend-requests/incoming': return page('targetAuthUserId', owner && pending && 'guest');
      }
    }
    if (owner && path === 'friend-code') {
      if (method === 'DELETE') { active = undefined; return json({ active: false }); }
      active = active ? replacement : code;
      return json({ code: active });
    }
    if (!owner && path === 'friend-code/requests') {
      if (blocked || body.code !== active) return json({ reason: 'private rejection' }, 403);
      const changed = !pending;
      pending = true;
      return json({ changed });
    }
    if (owner && path === 'friend-requests/guest/respond' && body.action === 'accept') {
      pending = false;
      friends = true;
    } else if (owner && method === 'DELETE' && path === 'friends/guest') {
      friends = false;
    } else if (owner && path === 'blocks' && body.targetAuthUserId === 'guest') {
      blocked = true;
      pending = false;
    } else throw new Error('Unexpected fixture request');
    return json({ changed: true });
  }));
  return writes;
}

test('a privately shared code goes straight to a request, acceptance, removal, reuse and blocking', async () => {
  const writes = fixture();
  vi.stubGlobal('confirm', vi.fn(() => true));
  const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
  vi.stubGlobal('navigator', { clipboard });
  let view = await open();
  expect(writes).toEqual([]);
  click('Create code');
  await screen.findByText(code);
  click('Copy code');
  await screen.findByText('Friend code copied to your clipboard.');
  expect(clipboard.writeText).toHaveBeenCalledWith(code);
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).not.toContain(code);
  click('Hide code');
  expect(screen.queryByText(code)).toBeNull();
  view.unmount();

  view = await open('guest');
  submit('  ' + code + ' ');
  expect(getCodeField().value).toBe('');
  await screen.findByText('Your connections have been updated. Check friends and requests below.');
  click('Outgoing requests 1');
  expect(within(screen.getByRole('region', { name: 'Outgoing requests' })).getByText('owner')).toBeTruthy();
  expect(writes).toEqual([
    { actor: 'owner', method: 'POST', path: 'friend-code', body: {} },
    { actor: 'guest', method: 'POST', path: 'friend-code/requests', body: { code } }
  ]);
  submit(code);
  await screen.findByText('No change needed. Check your connections below.');
  view.unmount();

  view = await open();
  expect(screen.queryByText(code)).toBeNull();
  click('Incoming requests 1');
  expect(within(screen.getByRole('region', { name: 'Incoming requests' })).getByText('guest')).toBeTruthy();
  click('Accept');
  await screen.findByRole('button', { name: 'Friends 1' });
  click('Friends 1');
  await screen.findByRole('button', { name: 'Remove' });
  expect(within(screen.getByRole('region', { name: 'Friends' })).getByText('guest')).toBeTruthy();
  click('Remove');
  await waitFor(() => expect(screen.queryByText('guest')).toBeNull());
  view.unmount();

  // Resume after the service's seven-day removal cooldown. This fixture has no clock.
  view = await open('guest');
  submit(code);
  await screen.findByText('Your connections have been updated. Check friends and requests below.');
  view.unmount();
  view = await open();
  click('Incoming requests 1');
  click('Block');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Block' }));
  await screen.findByRole('button', { name: 'Unblock' });
  expect(within(screen.getByRole('region', { name: 'Blocked accounts' })).getByText('guest')).toBeTruthy();
  view.unmount();
  await open('guest');
  submit(code);
  await screen.findByText(/We could not send that request/);
  expect(screen.queryByText('owner')).toBeNull();
  expect(document.body.textContent).not.toContain('private rejection');
  for (const [url, init] of fetch.mock.calls) {
    expect(url.href).not.toContain(code);
    expect(url.origin === apiBaseUrl || url.origin === authBaseUrl).toBe(true);
    expect(url.search).toBe('');
    expect(init.redirect).toBe('error');
  }
});

test('owner can cancel replacement, replace and revoke without retrieving a hidden code', async () => {
  const writes = fixture();
  vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValue(true));
  await open();
  click('Create code');
  await screen.findByText(code);
  click('Copy code');
  await screen.findByText('Select the code and copy it manually.');
  click('Replace code');
  expect(writes).toHaveLength(1);
  expect(screen.getByText(code)).toBeTruthy();
  click('Replace code');
  await screen.findByText(replacement);
  expect(screen.queryByText(code)).toBeNull();
  click('Refresh');
  await screen.findByText('Your connection lists are up to date.');
  expect(screen.queryByText(replacement)).toBeNull();
  click('Revoke code');
  await screen.findByRole('button', { name: 'Create code' });
  expect(writes.map(write => write.method)).toEqual(['POST', 'POST', 'DELETE']);
  expect(writes.at(-1).body).toBeUndefined();
});

test.each([
  [401, /Sign in to manage/],
  [403, /We could not send that request/],
  [429, /Too many attempts/],
  [500, /We could not send that request/]
])('validates input and never retries or discloses a denied redemption (%i)', async (status, message) => {
  const writes = fixture(({ path }) => path === 'friend-code/requests' && json({ error: 'sensitive reason', code }, status));
  await open('guest');
  expect(getCodeField().getAttribute('autocomplete')).toBe('off');
  expect(getCodeField().name).toBe('');
  submit(code + 'x');
  await screen.findByText(/Enter the 24-character code/);
  expect(writes).toHaveLength(0);
  submit(code);
  await screen.findByText(message);
  expect(writes).toHaveLength(1);
  expect(document.body.textContent).not.toContain('sensitive reason');
  expect(document.body.textContent).not.toContain(code);
  if (status === 401) expect(screen.queryByLabelText('Friend code')).toBeNull();
});

test('an ambiguous issue cannot reveal an invalid response or silently replace the code on retry', async () => {
  let issued = false;
  const writes = fixture(({ path, method }) => {
    if (path !== 'friend-code') return;
    if (method === 'GET') return json({ active: issued });
    issued = true;
    return json({ code, account: 'private' });
  });
  await open();
  click('Create code');
  await screen.findByText(/Refresh to check your code status/);
  expect(screen.queryByText(code)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Create code' })).toBeNull();
  click('Refresh');
  await screen.findByRole('button', { name: 'Replace code' });
  expect(writes).toHaveLength(1);
});

test('a late verification cannot sign back in or mutate as another user', async () => {
  const deferred = Promise.withResolvers();
  let verifying = false;
  const writes = fixture(({ path }) => verifying && path.endsWith('/verify') && deferred.promise);
  await open();
  verifying = true;
  click('Create code');
  const next = setAccount('guest');
  await act(async () => deferred.resolve(json({ accessToken: 'late-owner' })));
  await screen.findByText(/Your browser session changed/);
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBe(next);
  expect(writes).toHaveLength(0);
});

test('a pending issue runs once and cannot display its result after cross-tab sign-out', async () => {
  const deferred = Promise.withResolvers();
  const writes = fixture(({ method }) => method === 'POST' && deferred.promise);
  await open();
  click('Create code');
  click('Create code');
  await waitFor(() => expect(writes).toHaveLength(1));
  window.localStorage.clear();
  fireEvent(window, new StorageEvent('storage', { key: null }));
  await act(async () => deferred.resolve(json({ code })));
  expect(screen.queryByText(code)).toBeNull();
  expect(screen.queryByLabelText('Friend code')).toBeNull();
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(writes).toHaveLength(1);
});

test.each(['focus', 'storage', 'pagehide'])('clears the visible code and unsent input on %s after account change', async event => {
  fixture();
  await open();
  click('Create code');
  await screen.findByText(code);
  fireEvent.change(getCodeField(), { target: { value: replacement } });
  setAccount('guest');
  fireEvent(window, event === 'storage'
    ? new StorageEvent('storage', { key: BROWSER_AUTH_SESSION_STORAGE_KEY }) : new Event(event));
  expect(screen.queryByText(code)).toBeNull();
  expect(screen.queryByDisplayValue(replacement)).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

test('warns that submitting a reverse request accepts it and renders the friendship', async () => {
  let friends = false;
  const writes = fixture(({ path, method }) => {
    if (path === 'friend-code/requests' && method === 'POST') {
      friends = true;
      return json({ changed: true });
    }
    if (path === 'summary') return json({
      activeBlockCount: 0, visibleFriendCount: Number(friends),
      incomingPendingCount: Number(!friends), outgoingPendingCount: 0
    });
    if (path === 'friend-requests/incoming' && !friends) {
      return json({ items: [{ targetAuthUserId: 'owner' }], hasMore: false, nextCursor: null });
    }
    if (path === 'friends' && friends) {
      return json({ items: [{ friendAuthUserId: 'owner' }], hasMore: false, nextCursor: null });
    }
  });
  await open('guest');
  expect(within(screen.getByRole('form', { name: 'Send a request' })).getByText(/become friends straight away/)).toBeTruthy();
  click('Incoming requests 1');
  expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
  submit(code);
  await screen.findByText('Your connections have been updated. Check friends and requests below.');
  click('Friends 1');
  expect(within(screen.getByRole('region', { name: 'Friends' })).getByText('owner')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  expect(writes).toHaveLength(1);
});

test('an older service without the code endpoint still allows account ID actions', async () => {
  fixture(({ path }) => path === 'friend-code' && json({}, 404));
  await open();
  expect(screen.queryByRole('button', { name: 'Create code' })).toBeNull();
  expect(screen.getByText(/Code status unavailable/)).toBeTruthy();
  click('Refresh');
  await screen.findByText('Your connection lists are up to date.');
  fireEvent.click(screen.getByText('Use an account ID'));
  expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
});
