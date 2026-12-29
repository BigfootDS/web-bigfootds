import { useEffect, useRef, useState } from 'react';
import { InterfaceMessage, InterfaceText } from './InterfaceText.jsx';

import {
  BROWSER_AUTH_SESSION_STORAGE_KEY,
  bindBrowserLogin,
  BrowserAuthSessionError,
  readStoredBrowserAuthSession,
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
 * Render private children only while the verified login is still current.
 * Discard drafts and outstanding selections on navigation or a login change.
 */
export default function BrowserAuthSessionPanel({ apiBaseUrl, children }) {
  const [status, setStatus] = useState(initialStatus);
  const [pending, setPending] = useState(false);
  const login = useRef();

  function update(next) {
    setPending(false);
    setStatus(next);

  }

  function stale() {
    login.current = undefined;
    update({ state: 'changed', message: 'The sign-in on this browser changed. Reload your account to continue.' });
  }

  function current() {
    try { if (login.current?.current()) return true; } catch { /* Discard private data when storage is unavailable. */ }
    stale();
    return false;
  }

  useEffect(() => {
    let mounted = true;
    function sessionChanged(event) {
      if (event.type === 'storage' && event.key !== null && event.key !== BROWSER_AUTH_SESSION_STORAGE_KEY) return;
      if (event.type !== 'focus') stale();
      else current();
    }
    window.addEventListener('storage', sessionChanged);
    window.addEventListener('focus', sessionChanged);
    window.addEventListener('pagehide', sessionChanged);
    void checkSession();
    return () => {
      mounted = false;
      login.current = undefined;
      window.removeEventListener('storage', sessionChanged);
      window.removeEventListener('focus', sessionChanged);
      window.removeEventListener('pagehide', sessionChanged);
    };

    async function checkSession() {
      if (!apiBaseUrl) {
        setStatus({
          message: 'Account sign-in is not available in this deployment yet.',
          state: 'unavailable'
        });

        return;
      }

      try {
        login.current = bindBrowserLogin(window.localStorage);
        const session = await verifyStoredBrowserAuthSession({
          apiBaseUrl,
          storage: window.localStorage
        });
        if (!mounted || !current()) return;
        const nextStatus = session === undefined
          ? { message: 'Sign in to manage your account.', state: 'signed-out' }
          : { message: 'You are signed in on this browser.', state: 'signed-in' };
        update(nextStatus);
      } catch (error) {
        if (!mounted) return;
        if (error.kind === 'stale') return stale();
        if (['verification-required', 'rejected'].includes(error.kind)) login.current = bindBrowserLogin(window.localStorage);
        update(statusForError(error, 'verify'));
      }
    }
  }, [apiBaseUrl]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending || !apiBaseUrl || !current()) return;
    const started = login.current;

    const form = event.currentTarget;
    const formData = new FormData(form);
    setPending(true);

    try {
      const session = await signInBrowserAuthSession({
        apiBaseUrl,
        email: String(formData.get('email') ?? ''),
        password: String(formData.get('password') ?? ''),
        storage: window.localStorage
      });
      if (login.current !== started) return;
      login.current = bindBrowserLogin(window.localStorage, session);
      if (!current()) return;
      form.reset();
      setStatus({ message: 'You are signed in on this browser.', state: 'signed-in' });

    } catch (error) {
      form.elements.password.value = '';
      if (login.current === started && current()) setStatus(statusForError(error, 'sign-in'));
    } finally {
      setPending(false);
    }
  }

  function endSession(reason) {
    try {
      if (reason === 'local') {
        if (!current()) return;
        clearStoredBrowserAuthSession(window.localStorage);
      }
      if (reason === 'stale' || readStoredBrowserAuthSession(window.localStorage)) return stale();
      login.current = bindBrowserLogin(window.localStorage);
      const message = {
        all: 'Signed out everywhere, including this browser. Existing access tokens can still work until they expire.',
        local: 'You have been signed out on this browser.',
        'verification-required': 'Verify your email before signing in. Use the verification page to enter or request a new code.',
        rejected: 'Your previous sign-in has ended. Please sign in again.'
      }[reason];
      update({ message, state: 'signed-out' });
    } catch (error) {
      update(statusForError(error, 'sign-out'));
    }
  }

  if (status.state === 'changed')
    return (
      <section className="panel account-card">
        <h1><InterfaceText id="login.changed">Sign-in changed</InterfaceText></h1>
        <p><InterfaceMessage text={status.message} /></p>
        <a href="/account/"><InterfaceText id="login.reopen">Reopen your account</InterfaceText></a>
      </section>
    );
  if (status.state === 'loading') {
    return (
      <p className="browser-auth-status" aria-live="polite">
        <InterfaceMessage text={status.message} />
      </p>
    );
  }

  if (status.state === 'signed-in') {
    return children?.(() => endSession('local'), { apiBaseUrl, login: login.current, onEnd: endSession }) ?? <p><InterfaceMessage text="You are signed in." /></p>;
  }

  return (
    <section className="panel account-card">
      <h1><InterfaceText id="account.signin">Sign in</InterfaceText></h1>
      <p role="status"><InterfaceMessage text={status.message} /></p>
      <form onSubmit={handleSubmit}>
        <fieldset disabled={!apiBaseUrl || pending}>
          <label htmlFor="account-email"><InterfaceText id="account.email">Email address</InterfaceText></label>
          <input id="account-email" name="email" type="email" autoComplete="email" required />
          <label htmlFor="account-password"><InterfaceText id="account.password">Password</InterfaceText></label>
          <input id="account-password" name="password" type="password" autoComplete="current-password" required />
          <a href="/account/forgot-password/"><InterfaceText id="login.forgot">Forgot your password?</InterfaceText></a>
          <button className="primary" type="submit">
            <InterfaceText id={pending ? 'login.pending' : 'nav.signin'}>Sign in</InterfaceText>
          </button>
        </fieldset>
      </form>
      <a className="button" href="/account/register/">
        <InterfaceText id="signup.create">Create account</InterfaceText>
      </a>
      <a href="/account/verify-email/"><InterfaceText id="login.verify">Verify your email or request a new code</InterfaceText></a>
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
