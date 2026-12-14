import { useEffect, useRef, useState } from 'react';
import { BROWSER_AUTH_SESSION_STORAGE_KEY, isCurrentSession } from '../lib/browser-auth-session.mjs';
import { EmailVerificationRequiredNotice, useEmailVerificationRecovery } from './EmailVerificationRecovery.jsx';
import {
  ProfileSocialApiError,
  createMsUserRelationsRequest,
  readRelationshipPage,
  readRelationshipSummary
} from '../lib/profile-social-api.mjs';
import FriendsView from './FriendsView.jsx';
import '../styles/account.css';

const root = '/api/v1/relationships/';

/** Declining an invitation leaves its sender unblocked. A block is a separate command. */
function command(action, id) {
  if (!/^[A-Za-z0-9._~-]+$/.test(id) || id === '.' || id === '..') throw new ProfileSocialApiError('validation');
  switch (action) {
    case 'Block':
      return ['POST', 'blocks', { targetAuthUserId: id }];
    case 'Send request':
      return ['POST', 'friend-requests', { targetAuthUserId: id }];
    case 'Accept':
    case 'Delete request':
      return ['POST', 'friend-requests/' + id + '/respond', { action: action === 'Accept' ? 'accept' : 'decline' }];
    case 'Remove':
      return ['DELETE', 'friends/' + id];
    case 'Cancel request':
      return ['DELETE', 'friend-requests/' + id];
    case 'Unblock':
      return ['DELETE', 'blocks/' + id];
    default:
      throw new ProfileSocialApiError('validation');
  }
}

/** Keep all relationship data owner-only. Never replay a write after a denial. */
export default function RelationshipPanel({ apiBaseUrl, authBaseUrl, accountsBaseUrl }) {
  const [data, setData] = useState();
  const [status, setStatus] = useState('Loading your connections…');
  const { requiresVerification, verifySession } = useEmailVerificationRecovery();
  const session = useRef();

  useEffect(() => {
    let current = true;
    function invalidate({ key }) {
      if (key && key !== BROWSER_AUTH_SESSION_STORAGE_KEY) return;
      current = false;
      session.current = undefined;
      setData(undefined);
      setStatus('Your sign-in changed. Reopen Friends from your account.');
    }
    window.addEventListener('storage', invalidate);
    async function load() {
      if (!apiBaseUrl || !authBaseUrl) {
        setStatus('Friends are unavailable on this site.');
        return;
      }
      try {
        const verified = await verifySession({ apiBaseUrl: authBaseUrl, storage: localStorage });
        if (!current) return;
        if (!verified) return setStatus('Sign in to manage your friends.');
        session.current = verified;
        await refresh();
      } catch {
        if (current) setStatus('Friends are unavailable right now. Please try again later.');
      }
    }
    void load();
    return () => {
      current = false;
      session.current = undefined;
      window.removeEventListener('storage', invalidate);
    };
  }, [apiBaseUrl, authBaseUrl, verifySession]);

  function check() {
    if (!session.current || !isCurrentSession(localStorage, session.current)) throw new ProfileSocialApiError('rejected');
  }

  async function renew() {
    check();
    const verified = await verifySession({ apiBaseUrl: authBaseUrl, storage: localStorage });
    if (!session.current || !verified) throw new ProfileSocialApiError('rejected');
    session.current = verified;
  }

  async function send(method, path, body) {
    check();
    const request = createMsUserRelationsRequest({
      apiBaseUrl,
      body,
      method,
      pathname: root + path,
      session: session.current
    });
    return fetch(request.url, request.init);
  }

  /** Renew once for all denied reads together so concurrent renewals cannot overwrite each other. */
  async function refresh() {
    const paths = ['summary', 'friends', 'friend-requests/incoming', 'friend-requests/outgoing', 'blocks'];
    const responses = await Promise.all(paths.map((path) => send('GET', path)));
    const denied = paths.map((_, index) => index).filter((index) => [401, 403].includes(responses[index].status));
    if (denied.length) {
      await renew();
      await Promise.all(
        denied.map(async (index) => {
          responses[index] = await send('GET', paths[index]);
        })
      );
    }
    if (responses.some((response) => !response.ok)) throw new ProfileSocialApiError('unavailable');
    const [summary, friends, incoming, outgoing, blocks] = await Promise.all(responses.map((response) => response.json()));
    check();
    setData({
      blocks: readRelationshipPage(blocks, 'blockedAuthUserId'),
      friends: readRelationshipPage(friends, 'friendAuthUserId'),
      incoming: readRelationshipPage(incoming, 'targetAuthUserId'),
      outgoing: readRelationshipPage(outgoing, 'targetAuthUserId'),
      summary: readRelationshipSummary(summary)
    });
    setStatus('Your connection lists are up to date.');
  }

  async function run(action, id) {
    try {
      await renew();
    } catch (error) {
      if (!session.current || !isCurrentSession(localStorage, session.current)) {
        setData(undefined);
        setStatus('Your sign-in has ended. Please sign in again.');
      }
      throw error;
    }
    const response = await send(...command(action, id));
    if (!response.ok) throw new ProfileSocialApiError('unavailable');
    try {
      await refresh();
    } catch {
      setData(undefined);
      setStatus('Change saved. Reopen Friends to refresh your lists.');
    }
  }

  if (requiresVerification) return <EmailVerificationRequiredNotice />;
  return (
    <div className="stack">
      {data ? (
        <FriendsView accountsBaseUrl={accountsBaseUrl} data={data} status={status} onCommand={run} />
      ) : (
        <>
          <h1>Friends</h1>
          <p role="status">{status}</p>
        </>
      )}
      <a href="/account/">Back to my account</a>
    </div>
  );
}
