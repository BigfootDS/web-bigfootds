import { useRef, useState } from 'react';
import { AccountOnboardingError, registerWebsiteAccount } from '../lib/account-onboarding.mjs';
import { initialiseSignupRegion } from '../lib/discovery-preferences.mjs';
import { InterfaceText } from './InterfaceText.jsx';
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
  const [status, setStatus] = useState('signup.help');
  const [region, setRegion] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current || !apiBaseUrl) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    pending.current = true;
    setPhase('pending');
    setStatus('signup.pending');
    try {
      await registerWebsiteAccount({
        apiBaseUrl,
        email: String(data.get('email') ?? ''),
        password: String(data.get('password') ?? ''),
        confirmation: String(data.get('confirmation') ?? '')
      });
      form.reset();
      setRegion(initialiseSignupRegion());
      setPhase('complete');
    } catch (error) {
      setPhase('ready');
      setStatus(
        error instanceof AccountOnboardingError && error.kind === 'validation'
          ? 'signup.invalid'
          : error instanceof AccountOnboardingError && error.kind === 'rate-limited'
            ? 'signup.limit'
            : 'signup.error'
      );
    } finally {
      pending.current = false;
    }
  }

  if (phase === 'complete')
    return (
      <section className="panel account-card">
        <h1><InterfaceText id="signup.inbox">Check your inbox</InterfaceText></h1>
        <p><InterfaceText id="signup.sent">If your account is eligible, open the email from BigfootDS to verify your address. You can close this tab.</InterfaceText></p>
        {region && <p role="status"><InterfaceText id="prefs.saved" values={{ region }} /></p>}
        <p>
          <a href="/account/verify-email/"><InterfaceText id="signup.code">Enter or request a verification code</InterfaceText></a>
        </p>
        <p>
          <a href="/account/"><InterfaceText id="signup.return">Return to sign in</InterfaceText></a>
        </p>
      </section>
    );
  if (phase === 'unavailable' && !showLayout)
    return (
      <section className="panel account-card">
        <h1><InterfaceText id="signup.unavailable">Account creation unavailable</InterfaceText></h1>
        <p><InterfaceText id="signup.later">Please try again later.</InterfaceText></p>
        <a href="/account/"><InterfaceText id="signup.back">Return to your account</InterfaceText></a>
      </section>
    );

  return (
    <section className="panel account-card">
      <h1><InterfaceText id="signup.create">Create account</InterfaceText></h1>
      <p aria-live="polite">{!apiBaseUrl ? 'Preview only. Registration is unavailable.' : <InterfaceText id={status} />}</p>
      <form onSubmit={handleSubmit}>
        <fieldset disabled={!apiBaseUrl || phase === 'pending'}>
          <legend className="sr-only"><InterfaceText id="signup.details">Account details</InterfaceText></legend>
          <label htmlFor="register-email"><InterfaceText id="account.email">Email address</InterfaceText></label>
          <input id="register-email" name="email" type="email" autoComplete="email" maxLength={320} required />
          <div className="password-fields">
            <label htmlFor="register-password"><InterfaceText id="account.password">Password</InterfaceText></label>
            <p id="register-password-help">
              <InterfaceText id="signup.rules">Use at least 8 characters, including an uppercase letter, a lowercase letter and a number.</InterfaceText>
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
            <label htmlFor="register-confirmation"><InterfaceText id="signup.confirm">Confirm password</InterfaceText></label>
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
            <InterfaceText id="signup.create">Create account</InterfaceText>
          </button>
        </fieldset>
      </form>
      <a className="button" href="/account/">
        <InterfaceText id="nav.signin">Sign in</InterfaceText>
      </a>
    </section>
  );
}
