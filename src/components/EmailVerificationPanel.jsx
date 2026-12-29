import { useRef, useState } from 'react';
import { AccountOnboardingError, requestWebsiteVerificationEmail, verifyWebsiteEmail } from '../lib/account-onboarding.mjs';
import { InterfaceMessage, InterfaceText } from './InterfaceText.jsx';
import '../styles/account.css';

/**
 * Manual verification and anonymous recovery. Input remains transient and no
 * capability is read from URLs, persisted or converted into a signed-in session.
 * @param {{ apiBaseUrl?: string, showLayout?: boolean }} props Public MS-Auth origin and development-only disabled form preview.
 * @returns {import('react').ReactNode} Verification and replacement-code controls.
 */
export default function EmailVerificationPanel({ apiBaseUrl, showLayout }) {
  const pending = useRef(false);
  const resendPending = useRef(false);
  const [phase, setPhase] = useState(apiBaseUrl ? 'ready' : 'unavailable');
  const [resending, setResending] = useState(false);
  const [status, setStatus] = useState(
    'Paste the 32-character code from your confirmation email. Codes expire after 24 hours.'
  );
  const [resendStatus, setResendStatus] = useState('Request a new code if yours expired or the email did not arrive.');

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current || !apiBaseUrl) return;
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code') ?? '');
    pending.current = true;
    setPhase('pending');
    setStatus('Verifying your email…');
    try {
      await verifyWebsiteEmail({ apiBaseUrl, code });
      form.reset();
      setPhase('complete');
    } catch (error) {
      setPhase(error instanceof AccountOnboardingError && error.kind === 'rejected' ? 'failed' : 'ready');
      setStatus(
        error instanceof AccountOnboardingError && error.kind === 'validation'
          ? 'Paste the complete 32-character code exactly as shown in your email.'
          : error instanceof AccountOnboardingError && error.kind === 'rejected'
            ? 'That code could not be verified. It may have expired, been replaced or already been used. Request a new code if needed.'
            : error instanceof AccountOnboardingError && error.kind === 'rate-limited'
              ? 'Too many attempts. Please wait before trying again.'
              : 'Email verification is unavailable right now. Please try again later.'
      );
    } finally {
      pending.current = false;
    }
  }

  async function handleResend(event) {
    event.preventDefault();
    if (resendPending.current || !apiBaseUrl) return;
    const form = event.currentTarget;
    const email = String(new FormData(form).get('email') ?? '');
    resendPending.current = true;
    setResending(true);
    setResendStatus('Requesting verification instructions…');
    try {
      await requestWebsiteVerificationEmail({ apiBaseUrl, email });
      form.reset();
      setResendStatus(
        'If an eligible account uses that email, check its inbox for verification instructions. Wait at least 60 seconds before requesting again. A new code replaces the previous one and expires after 24 hours.'
      );
    } catch (error) {
      setResendStatus(
        error instanceof AccountOnboardingError && error.kind === 'validation'
          ? 'Enter the email address used to register your account.'
          : error instanceof AccountOnboardingError && error.kind === 'rate-limited'
            ? 'Too many verification requests. Please wait before trying again.'
            : 'Verification instructions are unavailable right now. Please try again later.'
      );
    } finally {
      resendPending.current = false;
      setResending(false);
    }
  }

  if (phase === 'complete')
    return (
      <section className="panel account-card">
        <h1><InterfaceText id="verify.success">Email verified</InterfaceText></h1>
        <p><InterfaceText id="verify.next">You can now sign in and create your profile.</InterfaceText></p>
        <a href="/account/"><InterfaceText id="verify.signin">Sign in to your account</InterfaceText></a>
      </section>
    );
  if (phase === 'unavailable' && !showLayout)
    return (
      <section className="panel account-card">
        <h1><InterfaceText id="verify.unavailable">Email verification unavailable</InterfaceText></h1>
        <p><InterfaceText id="signup.later">Please try again later.</InterfaceText></p>
        <a href="/account/"><InterfaceText id="signup.back">Return to your account</InterfaceText></a>
      </section>
    );

  return (
    <section className="panel account-card">
      <h1><InterfaceText id="verify.heading">Verify your email</InterfaceText></h1>
      <h2><InterfaceText id="verify.code">Verification code</InterfaceText></h2>
      <p aria-live="polite">{!apiBaseUrl ? 'Preview only. Verification is unavailable.' : <InterfaceMessage text={status} />}</p>
      <form onSubmit={handleSubmit}>
        <label htmlFor="verification-code"><InterfaceText id="verify.label">Code from your email</InterfaceText></label>
        <input
          id="verification-code"
          name="code"
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          minLength={32}
          maxLength={32}
          pattern="[A-Fa-f0-9]{32}"
          required
          disabled={!apiBaseUrl || phase === 'pending'}
        />
        <button className={phase === 'failed' ? '' : 'primary'} type="submit" disabled={!apiBaseUrl || phase === 'pending'}>
          <InterfaceText id="verify.submit">Verify email</InterfaceText>
        </button>
      </form>
      <h2><InterfaceText id="verify.new">Request a new code</InterfaceText></h2>
      <p aria-live="polite"><InterfaceMessage text={resendStatus} /></p>
      <form onSubmit={handleResend}>
        <label htmlFor="verification-email"><InterfaceText id="verify.email">Registered email address</InterfaceText></label>
        <input
          id="verification-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={320}
          required
          disabled={!apiBaseUrl || resending}
        />
        <button className={phase === 'failed' ? 'primary' : ''} type="submit" disabled={!apiBaseUrl || resending}>
          <InterfaceText id="verify.send">Send a new code</InterfaceText>
        </button>
      </form>
      <p>
        <a href="/account/"><InterfaceText id="signup.return">Return to sign in</InterfaceText></a>
      </p>
      <p>
        <InterfaceText id="verify.spam">Check your spam folder if the email has not arrived.</InterfaceText> <a href="/contact/"><InterfaceText id="rewards.support">Contact Support</InterfaceText></a>
      </p>
    </section>
  );
}
