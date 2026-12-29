import { BROWSER_AUTH_SESSION_STORAGE_KEY, BrowserAuthSessionError, verifyStoredBrowserAuthSession } from './browser-auth-session.mjs';
import {
  createMsUserRelationsRequest, friendCodePath, friendCodeRequestPath,
  ProfileSocialApiError, readFriendCodeResult, readPublicProfileServiceBaseUrl,
  readRelationshipPage, readRelationshipSummary
} from './profile-social-api.mjs';

const root = '/api/v1/relationships/';
const listPaths = ['summary', 'friends', 'friend-requests/incoming', 'friend-requests/outgoing', 'blocks'];

/**
 * Bind the Connections panel to the browser sign-in present at hydration.
 * Dispose on navigation or account change. A late verification must neither
 * overwrite a newer sign-in nor restore the previous one after sign-out.
 * Callers serialise user actions and check current() before rendering results.
 *
 * @param {object} options Public service origins, browser storage and optional test transport.
 */
export function createRelationshipClient({ apiBaseUrl, authBaseUrl, storage, fetchImpl = fetch }) {
  const origin = readPublicProfileServiceBaseUrl(apiBaseUrl);
  const controller = new AbortController();
  let expected = storage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY);
  function current() {
    try { return !controller.signal.aborted && storage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY) === expected; }
    catch { return false; }
  }
  function check() {
    if (!current()) throw new ProfileSocialApiError('stale');
  }
  const guarded = {
    getItem(key) { check(); return storage.getItem(key); },
    setItem(key, value) { check(); storage.setItem(key, value); expected = value; },
    removeItem(key) { check(); storage.removeItem(key); expected = null; }
  };
  function send(url, init) {
    check();
    return fetchImpl(url, { ...init, signal: controller.signal, redirect: 'error' });
  }
  async function verify() {
    check();
    const session = await verifyStoredBrowserAuthSession({ apiBaseUrl: authBaseUrl, storage: guarded, fetchImpl: send });
    check();
    if (!session) throw new ProfileSocialApiError('signed-out');
    return session;
  }

  async function request(session, method, pathname, body) {
    const { url, init } = createMsUserRelationsRequest({ apiBaseUrl: origin, session, method, pathname, body });
    const response = await send(url, init);
    check();
    if (response.status === 401) throw new ProfileSocialApiError('signed-out');
    if (response.status === 403) throw new ProfileSocialApiError('forbidden');
    if (response.status === 429) throw new ProfileSocialApiError('rate-limited');
    if (!response.ok) throw new ProfileSocialApiError(response.status >= 500 ? 'unavailable' : 'rejected');
    // Ordinary relationship writes can acknowledge success without a body.
    if (response.status === 204 && method !== 'GET' && pathname !== friendCodePath && pathname !== friendCodeRequestPath) return;
    const value = await response.json();
    check();
    if (pathname === friendCodePath || pathname === friendCodeRequestPath) {
      return readFriendCodeResult(method, pathname, value);
    }
    return value;
  }

  /** Share one renewal across rejected reads. Older services can still serve the lists without a code endpoint. */
  async function load() {
    const session = await verify();
    let renewal;
    async function read(pathname) {
      try { return await request(session, 'GET', pathname); }
      catch (error) {
        if (!['signed-out', 'forbidden'].includes(error.kind)) throw error;
        renewal ??= verify();
        return request(await renewal, 'GET', pathname);
      }
    }
    const results = await Promise.allSettled([...listPaths.map(path => read(root + path)), read(friendCodePath)]);
    check();
    const codeStatus = results.pop();
    if (codeStatus.status === 'rejected' && (codeStatus.reason instanceof BrowserAuthSessionError
        || ['signed-out', 'forbidden'].includes(codeStatus.reason.kind))) throw codeStatus.reason;
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
    const [summary, friends, incoming, outgoing, blocks] = results.map(result => result.value);
    return {
      active: codeStatus.value?.active,
      blocks: readRelationshipPage(blocks, 'blockedAuthUserId'),
      friends: readRelationshipPage(friends, 'friendAuthUserId'),
      incoming: readRelationshipPage(incoming, 'targetAuthUserId'),
      outgoing: readRelationshipPage(outgoing, 'targetAuthUserId'),
      summary: readRelationshipSummary(summary)
    };
  }

  /** Verify before sending. Even a rejected or interrupted write may have taken effect, so never replay it. */
  async function command(method, pathname, body) {
    if (method !== 'POST' && method !== 'DELETE') throw new ProfileSocialApiError('validation');
    return request(await verify(), method, pathname, body);
  }

  return { current, load, command, dispose() { controller.abort(); } };
}
