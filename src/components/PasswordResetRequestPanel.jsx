import { useState } from 'react';

import { BrowserAuthSessionError } from '../lib/browser-auth-session.mjs';
import { PasswordRecoveryError, requestPasswordReset } from '../lib/password-recovery.mjs';
import { InterfaceMessage, InterfaceText } from './InterfaceText.jsx';
import '../styles/account.css';

const acceptedMessage = 'If an eligible account uses that email, password reset instructions will be sent.';

/**
 * Provides the anonymous entry point for requesting password-reset email.
 *
 * The email value stays in the form DOM rather than React state, and every
 * valid-shaped request uses the same accepted copy. That prevents the website
 * from becoming an account-existence oracle.
 *
 * @param {{ apiBaseUrl?: string }} props Public MS-Auth origin.
 * @returns {import('react').ReactNode} Password reset request form.
 */
export default function PasswordResetRequestPanel({ apiBaseUrl }) {
  const [status, setStatus] = useState({ message: '', state: 'ready' });

  async function handleSubmit(event) {
    event.preventDefault();
    if (!apiBaseUrl || status.state === 'loading') return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    setStatus({ message: 'Requesting password reset instructions…', state: 'loading' });

    try {
      await requestPasswordReset({
        apiBaseUrl,
        email: String(formData.get('email') ?? '')
      });
      form.reset();
      setStatus({ message: acceptedMessage, state: 'accepted' });
    } catch (error) {
      setStatus(statusForError(error));
    }
  }

  if (status.state === 'accepted')
    return (
      <section className="panel account-card">
        <h1><InterfaceText id="signup.inbox">Check your inbox</InterfaceText></h1>
        <p role="status"><InterfaceMessage text={acceptedMessage} /></p>
        <p><InterfaceText id="reset.close">You can close this tab.</InterfaceText></p>
      </section>
    );

  return (
    <section className="panel account-card" aria-labelledby="forgot-password-heading">
      <h1 id="forgot-password-heading"><InterfaceText id="login.forgot">Forgot your password?</InterfaceText></h1>
      <p><InterfaceText id="reset.address">Enter the email address you use for BigfootDS.</InterfaceText></p>
      {!apiBaseUrl && <p><InterfaceText id="reset.service">This service is currently unavailable.</InterfaceText></p>}
      <form onSubmit={handleSubmit}>
        <fieldset disabled={!apiBaseUrl || status.state === 'loading'}>
          <label htmlFor="password-reset-email"><InterfaceText id="account.email">Email address</InterfaceText></label>
          <input id="password-reset-email" name="email" type="email" autoComplete="email" maxLength="320" required />
          <button type="submit" className="primary" disabled={!apiBaseUrl || status.state === 'loading'}>
            <InterfaceText id={status.state === 'loading' ? 'reset.wait' : 'reset.send'}>Send reset email</InterfaceText>
          </button>
        </fieldset>
      </form>
      <p className="password-recovery-status" aria-live="polite">
        <InterfaceMessage text={status.message} />
      </p>
      <p>
        <a href="/account/"><InterfaceText id="signup.return">Return to sign in</InterfaceText></a>
      </p>
    </section>
  );
}

function statusForError(error) {
  if (error instanceof PasswordRecoveryError && error.kind === 'validation') {
    return { message: 'Enter a valid email address and try again.', state: 'ready' };
  }

  if (error instanceof PasswordRecoveryError && error.kind === 'rejected') {
    return { message: 'Enter a valid email address and try again.', state: 'ready' };
  }

  if (error instanceof BrowserAuthSessionError || error instanceof PasswordRecoveryError) {
    return { message: 'Password reset is not available right now. Please try again later.', state: 'unavailable' };
  }

  return { message: 'Password reset is not available right now. Please try again later.', state: 'unavailable' };
}
