import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import AccountRegistrationPanel from '../src/components/AccountRegistrationPanel.jsx';
import EmailVerificationPanel from '../src/components/EmailVerificationPanel.jsx';
import AccountHub from '../src/components/AccountHub.jsx';
import PasswordResetRequestPanel from '../src/components/PasswordResetRequestPanel.jsx';
import PasswordResetPanel from '../src/components/PasswordResetPanel.jsx';
import { BROWSER_AUTH_SESSION_STORAGE_KEY } from '../src/lib/browser-auth-session.mjs';
import { readDiscoveryPreferences, saveDiscoveryPreferences } from '../src/lib/discovery-preferences.mjs';

const apiBaseUrl = 'https://auth.example.test';
const accountsBaseUrl = 'https://accounts.example.test';
const email = 'player@example.test';
const password = 'ExamplePassword1';

afterEach(() => vi.restoreAllMocks());

test('an accepted signup suggests a browser region once without changing the language or sending the region', async () => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-CA');
  saveDiscoveryPreferences('en-GB', '');
  const request = vi.fn(async () => new Response(null, { status: 202 }));
  vi.stubGlobal('fetch', request);
  const changed = vi.fn();
  window.addEventListener('bigfootds:discovery-region', changed, { once: true });
  const view = render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration();
  expect(readDiscoveryPreferences().region).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByText(/Discovery region set to CA/);
  expect(request).toHaveBeenCalledTimes(1);
  const headers = new Headers(request.mock.calls[0][1].headers);
  expect(headers.get('contentLanguage')).toBe('en-GB');
  expect(headers.get('productName')).toBe('@bigfootds/web-bigfootds');
  expect(headers.has('discoveryRegion')).toBe(false);
  expect(headers.has('osName')).toBe(false);
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ email, password });
  expect(readDiscoveryPreferences()).toEqual({ locale: 'en-GB', region: 'CA' });
  expect(changed).toHaveBeenCalledTimes(1);
  view.unmount();

  saveDiscoveryPreferences('en-GB', '');
  render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByRole('heading', { name: 'Check your inbox' });
  expect(readDiscoveryPreferences().region).toBe('');
});

test('a region chosen while the signup request is in flight wins', async () => {
  let finish;
  vi.stubGlobal('fetch', () => new Promise(resolve => { finish = resolve; }));
  render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  saveDiscoveryPreferences('en', 'NZ');
  finish(new Response(null, { status: 202 }));
  await screen.findByRole('heading', { name: 'Check your inbox' });
  expect(readDiscoveryPreferences()).toEqual({ locale: 'en', region: 'NZ' });
  expect(screen.queryByText(/Discovery region set/)).toBeNull();
});

test('signup failures never save a hint and blocked storage cannot break a later signup', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 202 })));
  const set = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('Private browsing'); });
  render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByText(/Too many attempts/);
  expect(set).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByRole('heading', { name: 'Check your inbox' });
  expect(set).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Discovery region set/)).toBeNull();
});

test('completes signup, verification, sign-in, profile creation/editing and recovery against deterministic contracts', async () => {
  let profile;
  const requests = [];
  const code = 'a012bcdea012bcdea012bcdea012bcde';
  const resetToken = 'A'.repeat(43);
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    requests.push({ url, init });
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (url.pathname.endsWith('/register')) return new Response(JSON.stringify({ message: 'If an eligible account uses that email, verification instructions will be sent.' }), { status: 202 });
    if (url.pathname.endsWith('/emailVerification')) {
      expect(body).toEqual({ code });
      return json({ message: 'Email verified successfully.' });
    }
    if (url.pathname.endsWith('/login')) return json({ accessToken: 'access.current', refreshToken: 'refresh.current' });
    if (url.pathname.endsWith('/verify')) return json({ accessToken: 'access.renewed' });
    if (url.origin === accountsBaseUrl) {
      if (init.method === 'GET') return profile ? json(profile) : new Response(null, { status: 404 });
      profile = { biography: '', nameplate: '', tag: '', socialLinks: [], ...profile, ...body };
      return json(profile);
    }
    if (url.pathname.endsWith('/password-reset-requests')) return new Response(null, { status: 202 });
    if (url.pathname.endsWith('/password-resets')) {
      expect(body.token).toBe(resetToken);
      return new Response(null, { status: 200 });
    }
    throw new Error('Unexpected fixture request');
  }));

  let view = render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByRole('heading', { name: 'Check your inbox' });
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(screen.getByRole('link', { name: 'Enter or request a verification code' }).getAttribute('href')).toBe('/account/verify-email/');
  view.unmount();

  view = render(<EmailVerificationPanel apiBaseUrl={apiBaseUrl} />);
  fireEvent.change(screen.getByLabelText('Code from your email'), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  await screen.findByRole('heading', { name: 'Email verified' });
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(document.body.textContent).not.toContain(code);
  view.unmount();

  view = render(<AccountHub accountsBaseUrl={accountsBaseUrl} authBaseUrl={apiBaseUrl} />);
  await screen.findByRole('button', { name: 'Sign in' });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('heading', { name: 'Choose a display name' });
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Fixture Player' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review profile' }));
  expect(profile).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  await screen.findByRole('heading', { name: 'Your profile' });
  fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
  fireEvent.change(screen.getByLabelText(/About me/), { target: { value: 'Fixture biography' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(() => expect(profile.biography).toBe('Fixture biography'));
  expect(JSON.parse(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)))
    .toEqual({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sign out on this device' }));
  await screen.findByRole('button', { name: 'Sign in' });
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  view.unmount();

  view = render(<PasswordResetRequestPanel apiBaseUrl={apiBaseUrl} />);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reset email' }));
  await screen.findByText('If an eligible account uses that email, password reset instructions will be sent.');
  view.unmount();
  window.history.replaceState(null, '', `/account/reset-password/#token=${resetToken}`);
  view = render(<PasswordResetPanel apiBaseUrl={apiBaseUrl} />);
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
  await screen.findByRole('heading', { name: 'Password reset complete' });
  expect(window.location.hash).toBe('');
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  for (const { url, init } of requests) {
    expect(url.search).toBe('');
    expect(url.hash).toBe('');
    expect(init.credentials).toBe('omit');
    expect(init.cache).toBe('no-store');
  }
});

test('prevents duplicate pending signup, clears the form and does not store signup tokens', async () => {
  let finish;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { finish = resolve; })));
  render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration();
  const form = screen.getByRole('button', { name: 'Create account' }).closest('form');
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Password').closest('fieldset').disabled).toBe(true);
  finish(json({ accessToken: 'discard', refreshToken: 'discard' }));
  await screen.findByRole('heading', { name: 'Check your inbox' });
  expect(screen.queryByDisplayValue(password)).toBeNull();
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
});

test('keeps signup validation local and renders neutral rejection copy', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('private-provider-detail', { status: 400 })));
  render(<AccountRegistrationPanel apiBaseUrl={apiBaseUrl} />);
  fillRegistration('different');
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByText(/matching confirmation/);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByText(/We could not create your account/);
  expect(document.body.textContent).not.toContain('private-provider-detail');
});

test('allows retry after verification rejection or unavailability without exposing the response', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response('private-detail', { status: 401 }))
    .mockRejectedValueOnce(new Error('private-network-detail'))
    .mockResolvedValueOnce(json({ message: 'Email verified successfully.' })));
  render(<EmailVerificationPanel apiBaseUrl={apiBaseUrl} />);
  fireEvent.change(screen.getByLabelText('Code from your email'), { target: { value: 'a012bcdea012bcdea012bcdea012bcde' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  await screen.findByText(/That code could not be verified/);
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  await screen.findByText(/unavailable right now/);
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  await screen.findByRole('heading', { name: 'Email verified' });
  expect(document.body.textContent).not.toContain('private-detail');
  expect(document.body.textContent).not.toContain('private-network-detail');
});

test('keeps unconfigured onboarding unavailable and sends no request', () => {
  vi.stubGlobal('fetch', vi.fn());
  const view = render(<AccountRegistrationPanel />);
  expect(screen.getByRole('heading', { name: 'Account creation unavailable' })).toBeTruthy();
  view.unmount();
  render(<EmailVerificationPanel />);
  expect(screen.getByRole('heading', { name: 'Email verification unavailable' })).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});

function fillRegistration(confirmation = password) {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: confirmation } });
}
function json(body) { return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }); }

test('supports safe resend without signup, storage or repeated pending submissions', async () => {
  let finish;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { finish = resolve; })));
  render(<EmailVerificationPanel apiBaseUrl={apiBaseUrl} />);
  expect(screen.getByLabelText('Code from your email').maxLength).toBe(32);
  fireEvent.change(screen.getByLabelText('Registered email address'), { target: { value: email } });
  const form = screen.getByRole('button', { name: 'Send a new code' }).closest('form');
  fireEvent.submit(form); fireEvent.submit(form);
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0];
  expect(url.pathname).toBe('/v1/users/public/email-verification-requests');
  expect(JSON.parse(init.body)).toEqual({ email });
  expect(init.credentials).toBe('omit');
  finish(new Response(null, { status: 202 }));
  await screen.findByText(/If an eligible account uses that email/);
  expect(screen.getByLabelText('Registered email address').value).toBe('');
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(document.body.textContent).not.toContain(email);
  expect(document.body.textContent).toContain('60 seconds');
});

test('shows resend throttling and verification-required sign-in guidance without raw responses', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('private-email-detail', { status: 429 })));
  const view = render(<EmailVerificationPanel apiBaseUrl={apiBaseUrl} />);
  fireEvent.change(screen.getByLabelText('Registered email address'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
  await screen.findByText(/Too many verification requests/);
  expect(document.body.textContent).not.toContain('private-email-detail');
  view.unmount();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'email_verification_required', error: 'private account detail' }), { status: 403 })));
  render(<AccountHub accountsBaseUrl={accountsBaseUrl} authBaseUrl={apiBaseUrl} />);
  await screen.findByRole('button', { name: 'Sign in' });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText(/Verify your email before signing in/);
  expect(document.body.textContent).not.toContain('private account detail');
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
});
