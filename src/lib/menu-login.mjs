import { bindBrowserLogin, clearStoredBrowserAuthSession, readStoredBrowserAuthSession } from './browser-auth-session.mjs';

/**
 * Bind a confirmation to the login shown in the mobile menu. Neither opening
 * the menu nor confirming in a development preview may touch browser storage.
 * Recheck on confirmation even if the other tab's storage event is still queued.
 */
export function createMenuLogin({ development, url, storage = () => window.localStorage }) {
  const preview = development && /^\/account\/?$/.test(url.pathname) && url.searchParams.get('preview') === '1';
  let displayed;
  let pending;
  function read() {
    displayed = undefined;
    if (preview) return;
    const session = readStoredBrowserAuthSession(storage());
    if (session) displayed = bindBrowserLogin(storage(), session);
    return session;
  }
  function cancel() {
    pending = undefined;
  }
  function begin() {
    try {
      pending = displayed?.current() ? displayed : undefined;
      return Boolean(pending);
    } catch {
      cancel();
      return false;
    }
  }
  function confirm() {
    const guard = pending;
    cancel();
    if (!guard?.current()) return false;
    clearStoredBrowserAuthSession(storage());
    return true;
  }
  return { read, begin, confirm, cancel, preview };
}
