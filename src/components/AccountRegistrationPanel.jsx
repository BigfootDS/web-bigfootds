import { useRef, useState } from 'react';
import { AccountOnboardingError, registerWebsiteAccount } from '../lib/account-onboarding.mjs';
import '../styles/account.css';

/**
 * Collects signup values in a transient form. Returned signup tokens are
 * deliberately discarded; the existing account screen owns later sign-in.
 * @param {{ apiBaseUrl?: string, showLayout?: boolean }} props Public MS-Auth origin and development-only disabled form preview.
 * @returns {import('react').ReactNode} Signup form and safe next steps.
 */
export default function AccountRegistrationPanel({ apiBaseUrl, showLayout }) {
  const pending = useRef(false);
  const [phase, setPhase] = useState(apiBaseUrl ? 'ready' : 'unavailable');
  const [status, setStatus] = useState('Use an email address you can access.');

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current || !apiBaseUrl) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    pending.current = true;
    setPhase('pending');
    setStatus('Submitting your signup…');
    try {
      await registerWebsiteAccount({
        apiBaseUrl,
        email: String(data.get('email') ?? ''),
        password: String(data.get('password') ?? ''),
        confirmation: String(data.get('confirmation') ?? '')
      });
      form.reset();
      setPhase('complete');
    } catch (error) {
      setPhase('ready');
      setStatus(
        error instanceof AccountOnboardingError && error.kind === 'validation'
          ? 'Enter a valid email address and a password of at least 8 characters with a matching confirmation.'
          : error instanceof AccountOnboardingError && error.kind === 'rate-limited'
            ? 'Too many attempts. Please wait before trying again.'
            : 'We could not create your account. Check your details or try signing in. Contact support if your confirmation email has not arrived.'
      );
    } finally {
      pending.current = false;
    }
  }

  if (phase === 'complete')
    return (
      <section className="panel account-card">
        <h1>Check your inbox</h1>
        <p>If your account is eligible, open the email from BigfootDS to verify your address. You can close this tab.</p>
        <p>
          <a href="/account/verify-email/">Enter or request a verification code</a>
        </p>
        <p>
          <a href="/account/">Return to sign in</a>
        </p>
      </section>
    );
  if (phase === 'unavailable' && !showLayout)
    return (
      <section className="panel account-card">
        <h1>Account creation unavailable</h1>
        <p>Please try again later.</p>
        <a href="/account/">Return to your account</a>
      </section>
    );

  return (
    <section className="panel account-card">
      <h1>Create account</h1>
      <p aria-live="polite">{!apiBaseUrl ? 'Preview only. Registration is unavailable.' : status}</p>
      <form onSubmit={handleSubmit}>
        <fieldset disabled={!apiBaseUrl || phase === 'pending'}>
          <legend className="sr-only">Account details</legend>
          <label htmlFor="register-email">Email address</label>
          <input id="register-email" name="email" type="email" autoComplete="email" maxLength={320} required />
          <div className="password-fields">
            <label htmlFor="register-password">Password</label>
            <p id="register-password-help">
              Use at least 8 characters, including an uppercase letter, a lowercase letter and a number.
            </p>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={1024}
              required
              aria-describedby="register-password-help"
            />
            <label htmlFor="register-confirmation">Confirm password</label>
            <input
              id="register-confirmation"
              name="confirmation"
              type="password"
              autoComplete="new-password"
              maxLength={1024}
              required
            />
          </div>
          <button className="primary" type="submit">
            Create account
          </button>
        </fieldset>
      </form>
      <a className="button" href="/account/">
        Sign in
      </a>
    </section>
  );
}
