import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import AccountHub from '../src/components/AccountHub.jsx';
import AccountProfilePanel from '../src/components/AccountProfilePanel.jsx';
import ProfileDiscovery from '../src/components/ProfileDiscovery.jsx';
import RelationshipPanel from '../src/components/RelationshipPanel.jsx';
import { BROWSER_AUTH_SESSION_STORAGE_KEY } from '../src/lib/browser-auth-session.mjs';

const authBaseUrl = 'https://auth.example.test';
const apiBaseUrl = 'https://profiles.example.test';
const session = { accessToken: 'access.current', refreshToken: 'refresh.current' };
const profile = { displayName: 'River', biography: '', nameplate: 'Keeper', tag: '', socialLinks: [] };
const signIn = () => localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const type = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });

test('keeps the email, clears the rejected password and drops private controls on another tab’s sign-out', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response('sensitive', { status: 401 }))
      .mockResolvedValueOnce(Response.json(session))
      .mockImplementation(async url => url.pathname === '/v1/users/protected/staff-access'
        ? Response.json({ admin: false })
        : Response.json(profile))
  );
  render(<AccountHub accountsBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByLabelText('Email address');
  type('Email address', 'owner@example.test');
  type('Password', 'incorrect');
  click('Sign in');
  await screen.findByText(/could not sign you in/);
  expect(screen.getByLabelText('Password').value).toBe('');
  expect(screen.getByLabelText('Email address').value).toBe('owner@example.test');
  type('Password', 'correct');
  click('Sign in');
  await screen.findByText('River');
  expect(screen.queryByRole('link', { name: 'Staff dashboard' })).toBeNull();
  click('Sign out');
  click('Cancel');
  expect(screen.getByText('River')).toBeTruthy();
  localStorage.clear();
  fireEvent(window, new StorageEvent('storage', { key: BROWSER_AUTH_SESSION_STORAGE_KEY }));
  expect(screen.queryByText('River')).toBeNull();
});

test('keeps the draft local, then retries only the failed profile update without legacy image or title fields', async () => {
  signIn();
  const writes = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      if (url.origin === authBaseUrl) return Response.json(session);
      if (init.method === 'GET') return new Response(null, { status: 404 });
      writes.push([init.method, url.pathname, JSON.parse(init.body)]);
      if (writes.length === 2) return new Response(null, { status: 503 });
      return Response.json({ ...profile, ...JSON.parse(init.body) });
    })
  );
  render(<AccountProfilePanel authBaseUrl={authBaseUrl} apiBaseUrl={apiBaseUrl} />);
  await screen.findByLabelText('Display name');
  type('Display name', 'River');
  click('Review profile');
  expect(writes).toHaveLength(0);
  click('Save profile');
  await screen.findByText(/Save again/);
  click('Save profile');
  await screen.findByRole('heading', { name: 'Your profile' });
  expect(writes[0]).toEqual(['POST', '/profiles', { displayName: 'River' }]);
  expect(writes[1][2]).toEqual({ displayName: 'River', biography: '', socialLinks: [] });
  expect(writes.map((item) => item[0])).toEqual(['POST', 'PATCH', 'PATCH']);
  expect(writes[2]).toEqual(writes[1]);
});

test('omits a blank bio and private links on preview and discards cancelled edits', async () => {
  signIn();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) =>
      Response.json(
        url.origin === authBaseUrl
          ? session
          : {
              ...profile,
              socialLinks: [
                { type: 'website', sortOrder: 0, url: 'https://hidden.example.test', visibility: 'private' },
                { type: 'github', sortOrder: 1, url: 'https://public.example.test', visibility: 'public' }
              ]
            }
      )
    )
  );
  render(<AccountProfilePanel authBaseUrl={authBaseUrl} apiBaseUrl={apiBaseUrl} />);
  await screen.findByText('River');
  click('Edit profile');
  type('Display name', 'Jules');
  click('Review changes');
  expect(screen.queryByText('About Jules')).toBeNull();
  expect(screen.getByRole('article').innerHTML).not.toContain('hidden.example');
  expect(screen.getByRole('link').href).toBe('https://public.example.test/');
  click('Cancel');
  expect(screen.getByText('River')).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('an old result cannot replace the current anonymous profile', async () => {
  window.history.replaceState(null, '', '/profiles/?name=Ash');
  let finish;
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      )
      .mockResolvedValueOnce(Response.json(profile))
  );
  render(<ProfileDiscovery apiBaseUrl={apiBaseUrl} />);
  type('Display name', 'River');
  click('Search');
  await screen.findByText('1 matching profile');
  finish(Response.json({ ...profile, displayName: 'Ash' }));
  click('Visit River’s profile');
  expect(screen.getByRole('article').textContent).toContain('River');
  expect(screen.queryByText('Login sessions')).toBeNull();
  click('Back to results');
  expect(screen.getByDisplayValue('River')).toBeTruthy();
  expect(window.location.search).toBe('?name=River');
});

test('delete declines only the invitation, reloads counts and never repeats a rejected write', async () => {
  signIn();
  const writes = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      if (url.origin === authBaseUrl) return Response.json(session);
      if (init.method !== 'GET') {
        writes.push([init.method, url.pathname, init.body]);
        return new Response(null, { status: writes.length === 1 ? 204 : 401 });
      }
      const invited = writes.length === 0;
      if (url.pathname.endsWith('summary'))
        return Response.json({
          incomingPendingCount: Number(invited),
          visibleFriendCount: 1,
          outgoingPendingCount: 0,
          activeBlockCount: 0
        });
      const items = url.pathname.endsWith('friends')
        ? [{ friendAuthUserId: 'friend' }]
        : invited && url.pathname.endsWith('incoming')
          ? [{ targetAuthUserId: 'invite' }]
          : [];
      return Response.json({ items, hasMore: false, nextCursor: null });
    })
  );
  render(<RelationshipPanel authBaseUrl={authBaseUrl} apiBaseUrl={apiBaseUrl} />);
  await screen.findByText('Your connection lists are up to date.');
  click('Incoming requests 1');
  click('Delete request');
  await screen.findByText(/Request deleted/);
  expect(writes).toEqual([['POST', '/api/v1/relationships/friend-requests/invite/respond', '{"action":"decline"}']]);
  expect(screen.getByRole('button', { name: 'Incoming requests 0' })).toBeTruthy();
  click('Friends 1');
  click('Remove');
  await screen.findByText(/Sign in to manage your connections/);
  expect(writes).toHaveLength(2);
  expect(screen.queryByText('friend')).toBeNull();
});

test('only resolves non-blocked rows and keeps failed profile actions available', async () => {
  signIn();
  const lookups = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      if (url.origin === authBaseUrl) return Response.json(session);
      if (url.origin === apiBaseUrl) {
        lookups.push([url.pathname, init.headers]);
        return url.pathname.endsWith('/hidden') ? new Response(null, { status: 404 }) : Response.json(profile);
      }
      if (url.pathname.endsWith('summary'))
        return Response.json({
          incomingPendingCount: 0,
          visibleFriendCount: 2,
          outgoingPendingCount: 0,
          activeBlockCount: 1
        });
      const items = url.pathname.endsWith('friends')
        ? [{ friendAuthUserId: 'visible' }, { friendAuthUserId: 'hidden' }]
        : url.pathname.endsWith('blocks')
          ? [{ blockedAuthUserId: 'blocked' }]
          : [];
      return Response.json({ items, hasMore: false, nextCursor: null });
    })
  );
  render(
    <RelationshipPanel authBaseUrl={authBaseUrl} apiBaseUrl="https://social.example.test" accountsBaseUrl={apiBaseUrl} />
  );
  await screen.findByText('River');
  expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(2);
  click('Visit River’s profile');
  expect(screen.getByRole('article')).toBeTruthy();
  click('Back to Friends');
  click('Blocked accounts 1');
  expect(screen.getByText('blocked')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Visit/ })).toBeNull();
  expect(lookups.length).toBeGreaterThanOrEqual(2);
  for (const [path, headers] of lookups) {
    expect(path).toMatch(/^\/profiles\/by-auth-user\/(visible|hidden)$/);
    expect(headers).toEqual({ accept: 'application/json; bds-view=2' });
  }
});

test('the published profile keeps legacy settings private and sends only edited fields', async () => {
  signIn();
  const saved = { ...profile, profilePictureBackgroundUrl: 'https://images.example.test/blue',
    profilePictureForegroundUrl: 'https://images.example.test/face' };
  const requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    requests.push(url.pathname);
    if (url.pathname === '/v1/users/protected/verify') return Response.json(session);
    if (url.pathname !== '/profiles/me') throw new Error('Unexpected route');
    if (init.method === 'PATCH') Object.assign(saved, JSON.parse(init.body));
    return Response.json(saved);
  }));
  render(<AccountHub authBaseUrl={authBaseUrl} accountsBaseUrl={apiBaseUrl} />);
  await screen.findByText('Keeper');
  expect(screen.queryByText('Manage login sessions')).toBeNull();
  click('Edit profile');
  expect(screen.getByLabelText('Your nameplate').value).toBe('Keeper');
  expect(screen.getByLabelText(/Background:/).value).toBe(saved.profilePictureBackgroundUrl);
  type('Your nameplate', 'New title');
  type(/Profile picture/, 'https://images.example.test/new');
  click('Review changes');
  expect(screen.getByText('New title')).toBeTruthy();
  expect(document.querySelector('img, a[href*="images.example"], a[href*="studio"]')).toBeNull();
  click('Save profile');
  await screen.findByRole('heading', { name: 'Your profile' });
  const writes = fetch.mock.calls.filter(([, init]) => init.method === 'PATCH');
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0][1].body)).toEqual({ displayName: 'River', biography: '', socialLinks: [],
    nameplate: 'New title', profilePictureForegroundUrl: 'https://images.example.test/new' });
  click('Sign out');
  click('Sign out on this device');
  await screen.findByRole('heading', { name: 'Sign in' });
  expect(localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect([...new Set(requests)]).toEqual(['/v1/users/protected/verify', '/profiles/me']);
});
