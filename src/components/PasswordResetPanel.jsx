import { useState } from 'react';

import { BrowserAuthSessionError } from '../lib/browser-auth-session.mjs';
import {
  PasswordRecoveryError,
  completePasswordReset,
  consumePasswordResetTokenFromFragment
} from '../lib/password-recovery.mjs';
import { InterfaceMessage, InterfaceText } from './InterfaceText.jsx';
import '../styles/account.css';

/**
 * Lets a visitor choose a new password after consuming a fragment-only reset
 * token. The token is removed from the address bar as this client-only island
 * starts and is then held solely in React memory until it is redeemed or the
 * page is left.
 *
 * @param {{ apiBaseUrl?: string }} props Public MS-Auth origin.
 * @returns {import('react').ReactNode} Password reset completion form or safe link state.
 */
export default function PasswordResetPanel({ apiBaseUrl }) {
  const [resetToken, setResetToken] = useState(readFragmentToken);
  const [status, setStatus] = useState({ message: '', state: 'ready' });

  async function handleSubmit(event) {
    event.preventDefault();
    if (!apiBaseUrl || status.state === 'loading') return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const password = String(formData.get('password') ?? '');
    const passwordConfirmation = String(formData.get('passwordConfirmation') ?? '');

    if (!password || password !== passwordConfirmation) {
      setStatus({ message: 'Enter a new password and a matching confirmation.', state: 'ready' });
      return;
    }

    // MS-Auth returns the same status for weak passwords and expired links.
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      setStatus({ message: 'Check the password requirements and try again.', state: 'ready' });
      return;
    }
    setStatus({ message: 'Saving your new password…', state: 'loading' });
    try {
      await completePasswordReset({ apiBaseUrl, password, token: resetToken });
      form.reset();
      setResetToken(undefined);
      setStatus({
        message: 'Please sign in again to continue on this device.',
        state: 'succeeded'
      });
    } catch (error) {
      if (error instanceof PasswordRecoveryError && error.kind === 'rejected') {
        setResetToken(undefined);
        return;
      }
      setStatus(statusForError(error));
    }
  }

  if (status.state === 'succeeded') {
    return (
      <section className="panel account-card" aria-labelledby="reset-password-heading">
        <h1 id="reset-password-heading"><InterfaceText id="reset.complete">Password reset complete</InterfaceText></h1>
        <p className="password-recovery-status" aria-live="polite">
          <InterfaceMessage text={status.message} />
        </p>
        <a className="button primary" href="/account/">
          <InterfaceText id="nav.signin">Sign in</InterfaceText>
        </a>
      </section>
    );
  }

  if (!resetToken) {
    return (
      <section className="panel account-card" aria-labelledby="reset-password-heading">
        <h1 id="reset-password-heading"><InterfaceText id="reset.replace">Request a new reset link</InterfaceText></h1>
        <p><InterfaceText id="reset.expired">This password-reset link is missing, invalid or expired. Request a new link to continue.</InterfaceText></p>
        <p>
          <a href="/account/forgot-password/"><InterfaceText id="reset.request">Request a password-reset link</InterfaceText></a>
        </p>
      </section>
    );
  }

  return (
    <section className="panel account-card" aria-labelledby="reset-password-heading">
      <h1 id="reset-password-heading"><InterfaceText id="reset.choose">Choose a new password</InterfaceText></h1>
      {!apiBaseUrl && <p><InterfaceText id="reset.service">This service is currently unavailable.</InterfaceText></p>}
      <form onSubmit={handleSubmit}>
        <fieldset disabled={!apiBaseUrl || status.state === 'loading'}>
          <div className="password-fields">
            <label htmlFor="new-password"><InterfaceText id="reset.new">New password</InterfaceText></label>
            <p id="reset-rule"><InterfaceText id="signup.rules">Use at least 8 characters, including an uppercase letter, a lowercase letter and a number.</InterfaceText></p>
            <input
              id="new-password"
              minLength={8}
              aria-describedby="reset-rule"
              name="password"
              type="password"
              autoComplete="new-password"
              autoCapitalize="none"
              maxLength="1024"
              spellCheck="false"
              required
            />
            <label htmlFor="new-password-confirmation"><InterfaceText id="reset.confirm">Confirm new password</InterfaceText></label>
            <input
              id="new-password-confirmation"
              name="passwordConfirmation"
              type="password"
              autoComplete="new-password"
              autoCapitalize="none"
              maxLength="1024"
              spellCheck="false"
              required
            />
          </div>
          <p><InterfaceText id="reset.sessions">Resetting your password ends saved sessions. Sign in again on each device.</InterfaceText></p>
          <button type="submit" className="primary" disabled={!apiBaseUrl || status.state === 'loading'}>
            <InterfaceText id={status.state === 'loading' ? 'reset.save' : 'map.reset'}>Reset password</InterfaceText>
          </button>
        </fieldset>
      </form>
      <p className="password-recovery-status" aria-live="polite">
        <InterfaceMessage text={status.message} />
      </p>
    </section>
  );
}

function readFragmentToken() {
  if (typeof window === 'undefined') return undefined;

  return consumePasswordResetTokenFromFragment({
    history: window.history,
    location: window.location
  });
}

function statusForError(error) {
  if (error instanceof PasswordRecoveryError && error.kind === 'validation') {
    return { message: 'Enter a new password and a matching confirmation.', state: 'ready' };
  }

  if (error instanceof BrowserAuthSessionError || error instanceof PasswordRecoveryError) {
    return { message: 'Password reset is not available right now. Please try again later.', state: 'unavailable' };
  }

  return { message: 'Password reset is not available right now. Please try again later.', state: 'unavailable' };
}
