import { useAccountText } from './useAccountText.js';
import { useEffect, useRef, useState } from 'react';

import { BROWSER_AUTH_SESSION_STORAGE_KEY, BrowserAuthSessionError } from '../lib/browser-auth-session.mjs';
import { createRelationshipClient } from '../lib/relationship-client.mjs';
import { friendCodePath, friendCodeRequestPath, isFriendCode } from '../lib/profile-social-api.mjs';
import { EmailVerificationRequiredNotice } from './EmailVerificationRecovery.jsx';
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



/**
 * Keep all private controls inside one verified browser session. Navigation
 * and changes from other tabs discard the workspace, including unsent inputs.
 *
 * @param {{ apiBaseUrl?: string, authBaseUrl?: string, accountsBaseUrl?: string }} props Public MS-UserRelations and MS-Auth origins.
 */
export default function RelationshipPanel({ apiBaseUrl, authBaseUrl, accountsBaseUrl }) {
  const { t, lang } = useAccountText();
  const [client, setClient] = useState();
  const [failure, setFailure] = useState();

  useEffect(() => {
    let active;
    let mounted = true;
    try {
      active = createRelationshipClient({ apiBaseUrl, authBaseUrl, storage: window.localStorage });
    } catch {
      setFailure('configuration');
      return;
    }

    function discard(reason) {
      if (!mounted) return;
      active.dispose();
      setClient(undefined);
      setFailure(reason);
    }
    function sessionChanged(event) {
      if (event.type === 'storage' && event.key !== null && event.key !== BROWSER_AUTH_SESSION_STORAGE_KEY) return;
      if (event.type === 'focus' && active.current()) return;
      discard('stale');
    }
    setFailure(undefined);
    setClient({ ...active, discard });
    window.addEventListener('storage', sessionChanged);
    window.addEventListener('focus', sessionChanged);
    window.addEventListener('pagehide', sessionChanged);
    return () => {
      mounted = false;
      active.dispose();
      window.removeEventListener('storage', sessionChanged);
      window.removeEventListener('focus', sessionChanged);
      window.removeEventListener('pagehide', sessionChanged);
    };
  }, [apiBaseUrl, authBaseUrl]);

  if (failure === 'verification-required') return <EmailVerificationRequiredNotice />;
  return <section lang={lang} className="stack">
    {failure && <h1>{t('Friends')}</h1>}
    {failure ? <div role="alert">
      <p>{t(({
        configuration: 'Connections are not available in this deployment yet.',
        'signed-out': 'Sign in to manage your connections.',
        stale: 'Your browser session changed. Reload to check your connections.',
        'refresh-failed': 'Your change was accepted. Reload to check your updated connections.',
        unavailable: 'Connections are not available right now. Please try again later.'
      })[failure])}</p>
      <a href="/account/">{t('Go to account')}</a> · <a href="/account/connections/">{t('Reload connections')}</a>
    </div> : client && <Connections client={client} accountsBaseUrl={accountsBaseUrl} />}
    {!failure && <a href="/account/">{t('Back to my account')}</a>}
  </section>;
}

function Connections({ client, accountsBaseUrl }) {
  const { t } = useAccountText();
  const [data, setData] = useState();
  const [code, setCode] = useState();
  const [status, setStatus] = useState('Loading your connections…');
  const [busy, setBusy] = useState(true);
  const pending = useRef(false);

  useEffect(() => { void perform(); }, [client]);

  /** Never let an old tab send a command with a replacement sign-in or display late data. */
  function current() {
    if (client.current()) return true;
    client.discard('stale');
    return false;
  }

  /** A failed owner write has an uncertain outcome. Clear the old code until a fresh status read. */
  async function perform(method, path, body) {
    if (pending.current || !current()) return false;
    pending.current = true;
    setBusy(true);
    setStatus(method ? 'Updating connections…' : 'Loading your connections…');
    const owner = path === friendCodePath;
    const redeem = path === friendCodeRequestPath;
    if (owner || !method) setCode(undefined);
    let applied = false;
    try {
      const result = method && await client.command(method, path, body);
      if (!current()) return false;
      if (owner) {
        setData({ ...data, active: method === 'POST' });
        setCode(result.code);
        setStatus(result.code ? 'Your new friend code is ready to copy.' : 'Your friend code has been revoked.');
        return;
      }
      applied = Boolean(method);
      const next = await client.load();
      if (!current()) return;
      if (!next.active) setCode(undefined);
      setData(next);
      setStatus(redeem
        ? (result.changed ? 'Your connections have been updated. Check friends and requests below.' : 'No change needed. Check your connections below.')
        : 'Your connection lists are up to date.');
    } catch (error) {
      if (!current()) return;
      if (error instanceof BrowserAuthSessionError && error.kind === 'verification-required') {
        client.discard('verification-required');
      } else if (error instanceof BrowserAuthSessionError || error.kind === 'signed-out') {
        client.discard(['signed-out', 'rejected'].includes(error.kind) ? 'signed-out' : 'unavailable');
      } else if (!method || applied) {
        client.discard(applied ? 'refresh-failed' : 'unavailable');
      } else {
        if (owner) setData({ ...data, active: undefined });
        if (error.kind === 'rate-limited') setStatus('Too many attempts. Please wait before trying again.');
        else if (owner) setStatus('We could not confirm that change. Refresh to check your code status.');
        else if (redeem) setStatus('We could not send that request. Check the code with your friend and try again later.');
        else setStatus('We could not confirm that change. Refresh your connections before trying again.');
      }
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function sendByCode(event) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem('friend-code');
    const value = field.value.trim();
    if (!isFriendCode(value)) {
      setStatus('Enter the 24-character code exactly as your friend shared it.');
      field.focus();
      return;
    }
    field.value = '';
    void perform('POST', friendCodeRequestPath, { code: value });
  }

  function sendById(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const targetAuthUserId = String(form.get('targetAuthUserId') ?? '').trim();
    if (!/^[A-Za-z0-9._~-]{1,128}$/.test(targetAuthUserId)) {
      setStatus('Enter a valid opaque account ID.');
      return;
    }
    void perform('POST', form.get('action') === 'block' ? '/api/v1/relationships/blocks'
      : '/api/v1/relationships/friend-requests', { targetAuthUserId });
  }

  async function copyCode() {
    if (!current()) return;
    try {
      await navigator.clipboard.writeText(code);
      if (current()) setStatus('Friend code copied to your clipboard.');
    } catch {
      if (current()) setStatus('Select the code and copy it manually.');
    }
  }

  async function run(action, id) {
    const [method, path, body] = command(action, id);
    return perform(method, root + path, body);
  }

  if (!data) return <p role="status">{t(status)}</p>;
  const controls = (
    <fieldset className="friend-code-controls" disabled={busy} aria-busy={busy}>
      <legend className="sr-only">{t('Manage connections')}</legend>
      <div className="pair editor">
        <form autoComplete="off" onSubmit={sendByCode} aria-labelledby="send-heading">
          <h3 id="send-heading">{t('Send a request')}</h3>
          <p id="friend-code-hint">{t('Use a code from someone you trust. You’ll share your account ID without a profile preview. If they’ve already sent you a request, you’ll become friends straight away.')}</p>
          <label htmlFor="friend-code">{t('Friend code')}</label>
          <input id="friend-code" aria-describedby="friend-code-hint" autoComplete="off" autoCapitalize="none"
            spellCheck={false} required placeholder={t('Paste a 24-character code')} />
          <button type="submit" className="primary">{t('Send friend request')}</button>
        </form>
        <section aria-labelledby="share-heading">
          <h2 id="share-heading">{t('Your friend code')}</h2>
          <p>{t('Only share this code privately. People can reuse it to send you friend requests until you replace or revoke it.')}</p>
          {data.active === undefined ? <p>{t('Code status unavailable. Refresh to check again.')}</p>
            : !data.active ? <button type="button" onClick={() => perform('POST', friendCodePath, {})}>{t('Create code')}</button>
            : <>
              {code ? <>
                <p>{t('Copy it now. Once hidden or refreshed, it can’t be shown again.')}</p>
                <code className="issued-code">{code}</code>
                <div className="actions">
                  <button type="button" className="primary" onClick={copyCode}>{t('Copy code')}</button>
                  <button type="button" onClick={() => setCode(undefined)}>{t('Hide code')}</button>
                </div>
              </> : <p>{t('Your code is active. If you’ve lost it, replace it to get a new one.')}</p>}
              <div className="actions">
                <button type="button" onClick={() => {
                  if (window.confirm(t('Replace your friend code? Your old code will stop working immediately.'))) {
                    void perform('POST', friendCodePath, {});
                  }
                }}>{t('Replace code')}</button>
                <button type="button" onClick={() => {
                  if (window.confirm(t('Revoke your friend code? Requests already sent and friendships will stay in place.'))) {
                    void perform('DELETE', friendCodePath);
                  }
                }}>{t('Revoke code')}</button>
              </div>
            </>}
        </section>
      </div>
      {data.active === undefined && <details>
        <summary>{t('Use an account ID')}</summary>
        <form onSubmit={sendById} autoComplete="off">
          <p>{t('If you send a request to someone who’s already invited you, you’ll become friends straight away.')}</p>
          <label>{t('Account ID')}<input name="targetAuthUserId" maxLength="128" required /></label>
          <label>{t('Action')}<select name="action" defaultValue="friend">
            <option value="friend">{t('Send friend request')}</option>
            <option value="block">{t('Block account')}</option>
          </select></label>
          <button type="submit">{t('Apply')}</button>
        </form>
      </details>}
    </fieldset>
  );
  return <>
    <FriendsView data={data} accountsBaseUrl={accountsBaseUrl} onCommand={run}
      locked={busy} codeControls={controls} />
    <div className="actions">
      <p role="status">{t(status)}</p>
      <button type="button" disabled={busy} onClick={() => perform()}>{t('Refresh')}</button>
    </div>
  </>;
}
