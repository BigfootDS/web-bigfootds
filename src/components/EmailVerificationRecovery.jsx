import { useCallback, useState } from 'react';
import { InterfaceMessage } from './InterfaceText.jsx';
import { interfaceText } from '../lib/interface-text.mjs';
import { BrowserAuthSessionError, verifyStoredBrowserAuthSession } from '../lib/browser-auth-session.mjs';

/**
 * Retains only a safe denial flag for protected panels. The shared session
 * boundary clears the rejected pair; callers still receive the original safe
 * error category, while the panel can hide its controls and offer recovery.
 */
export function useEmailVerificationRecovery() {
  const [requiresVerification, setRequiresVerification] = useState(false);
  const resetVerification = useCallback(() => setRequiresVerification(false), []);
  const verifySession = useCallback(async (input) => {
    try { return await verifyStoredBrowserAuthSession(input); }
    catch (error) {
      if (error instanceof BrowserAuthSessionError && error.kind === 'verification-required') setRequiresVerification(true);
      throw error;
    }
  }, []);
  return { requiresVerification, resetVerification, verifySession };
}

/** Recovery contains no account identity, token, stored code or service detail. */
export function EmailVerificationRequiredNotice() {
  return <section aria-label={interfaceText('verify.email-verification-required').text}>
    <p aria-live="polite"><InterfaceMessage text="Verify your email before continuing." /></p>
    <p><a href="/account/verify-email/"><InterfaceMessage text="Verify email or request a new code" /></a></p>
    <p><a href="/account/"><InterfaceMessage text="Return to sign in" /></a></p>
  </section>;
}
