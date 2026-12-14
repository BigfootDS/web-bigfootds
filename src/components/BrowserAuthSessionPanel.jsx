import { useEffect, useState } from 'react';

import {
  BrowserAuthSessionError,
  BROWSER_AUTH_SESSION_STORAGE_KEY,
  clearStoredBrowserAuthSession,
  signInBrowserAuthSession,
  verifyStoredBrowserAuthSession
} from '../lib/browser-auth-session.mjs';
import '../styles/account.css';

const initialStatus = { message: 'Checking this browser session…', state: 'loading' };

/**
 * Lets a visitor establish and manage the direct MS-Auth browser session.
 *
 * This component never displays raw authentication errors, does not store a
 * password in React state, and only reads browser storage after hydration.
 * Its API origin is deliberately public build configuration; credentials and
 * token material are never part of the page's static HTML.
 *
 * Signed-in children receive no credentials. A change in another tab drops
 * any open draft before reading the new browser session.
 */
export default function BrowserAuthSessionPanel({ apiBaseUrl, children }) {
  const [status, setStatus] = useState(initialStatus);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let current = true;
    async function checkSession() {
      if (!apiBaseUrl) {
        setStatus({ message: 'Sign-in is unavailable on this site.', state: 'unavailable' });
        return;
      }
      try {
        const pair = await verifyStoredBrowserAuthSession({ apiBaseUrl, storage: window.localStorage });
        if (current) setStatus({ state: pair ? 'signed-in' : 'signed-out' });
      } catch (error) {
        if (current) setStatus(statusForError(error, 'verify'));
      }
    }
    void checkSession();
    return () => {
      current = false;
    };
  }, [apiBaseUrl]);

  useEffect(() => {
    function changed({ key }) {
      if (!key || key === BROWSER_AUTH_SESSION_STORAGE_KEY) {
        setStatus({ state: 'changed' });
      }
    }
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!apiBaseUrl || pending) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    setPending(true);

    try {
      await signInBrowserAuthSession({
        apiBaseUrl,
        email: String(formData.get('email') ?? ''),
        password: String(formData.get('password') ?? ''),
        storage: window.localStorage
      });
      form.reset();
      setStatus({ message: 'You are signed in on this browser.', state: 'signed-in' });
    } catch (error) {
      form.elements.password.value = '';
      setStatus(statusForError(error, 'sign-in'));
    } finally {
      setPending(false);
    }
  }

  function handleSignOut() {
    try {
      clearStoredBrowserAuthSession(window.localStorage);
      setStatus({ message: 'You have been signed out on this browser.', state: 'signed-out' });
    } catch (error) {
      setStatus(statusForError(error, 'sign-out'));
    }
  }

  if (status.state === 'changed')
    return (
      <section className="panel account-card">
        <h1>Sign-in changed</h1>
        <a href="/account/">Reopen your account</a>
      </section>
    );
  if (status.state === 'loading') {
    return (
      <p className="browser-auth-status" aria-live="polite">
        {status.message}
      </p>
    );
  }

  if (status.state === 'signed-in') {
    return children?.(handleSignOut) ?? <p>You are signed in.</p>;
  }

  return (
    <section className="panel account-card">
      <h1>Sign in</h1>
      <p role="status">{status.message}</p>
      <form onSubmit={handleSubmit}>
        <fieldset disabled={!apiBaseUrl || pending}>
          <label htmlFor="account-email">Email address</label>
          <input id="account-email" name="email" type="email" autoComplete="email" required />
          <label htmlFor="account-password">Password</label>
          <input id="account-password" name="password" type="password" autoComplete="current-password" required />
          <a href="/account/forgot-password/">Forgot your password?</a>
          <button className="primary" type="submit">
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </fieldset>
      </form>
      <a className="button" href="/account/register/">
        Create account
      </a>
      <a href="/account/verify-email/">Verify your email or request a new code</a>
    </section>
  );
}

function statusForError(error, action) {
  if (!(error instanceof BrowserAuthSessionError)) {
    return { message: 'Account sign-in is not available right now. Please try again later.', state: 'unavailable' };
  }

  if (error.kind === 'verification-required') {
    return {
      message: 'Verify your email before signing in. Use the verification page to enter or request a new code.',
      state: 'signed-out'
    };
  }

  if (error.kind === 'rejected') {
    return action === 'verify'
      ? { message: 'Your previous sign-in has ended. Please sign in again.', state: 'signed-out' }
      : { message: 'We could not sign you in. Check your details and try again.', state: 'signed-out' };
  }

  if (error.kind === 'validation') {
    return { message: 'Enter an email address and password, then try again.', state: 'signed-out' };
  }

  if (error.kind === 'storage') {
    return { message: 'This browser is not allowing account storage.', state: 'unavailable' };
  }

  return { message: 'Account sign-in is not available right now. Please try again later.', state: 'unavailable' };
}
