import { useAccountText } from './useAccountText.js';
import { InterfaceText } from './InterfaceText.jsx';
import { useEffect, useRef, useState } from 'react';
import { createRelationshipProfileRequest, readPublicProfileResponse } from '../lib/profile-social-api.mjs';
import { Identity, PublicProfile } from './ProfileIdentity.jsx';
import { Confirmation } from './SessionControls.jsx';

const lists = {
  friends: ['Friends', 'visibleFriendCount', 'Add your first friend', ['Remove']],
  incoming: ['Incoming requests', 'incomingPendingCount', 'No incoming requests.', ['Accept', 'Delete request', 'Block']],
  outgoing: ['Outgoing requests', 'outgoingPendingCount', 'No outgoing requests.', ['Cancel request']],
  blocks: ['Blocked accounts', 'activeBlockCount', 'No blocked accounts.', ['Unblock']]
};

/**
 * Look up the visible rows only. Never request a blocked player's details.
 * Unmounting a list cancels its pending lookups. A missing or malformed
 * profile leaves the original row usable, including its independent actions.
 */
function FriendIdentity({ entry, accountsBaseUrl, blocked, visit }) {
  const row = useRef(null);
  const [profile, setProfile] = useState(entry.profile);
  useEffect(() => {
    if (blocked || !accountsBaseUrl || entry.profile) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { url, init } = createRelationshipProfileRequest({ apiBaseUrl: accountsBaseUrl, id: entry.id });
        const result = await readPublicProfileResponse(await fetch(url, { ...init, signal: controller.signal }));
        if (!controller.signal.aborted) setProfile(result);
      } catch {
        // A public nameplate is optional and cannot change whose request this is.
      }
    }
    let observer;
    if (typeof IntersectionObserver === 'undefined') void load();
    else {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((item) => item.isIntersecting)) {
          observer.disconnect();
          void load();
        }
      });
      observer.observe(row.current);
    }
    return () => {
      observer?.disconnect();
      controller.abort();
    };
  }, [accountsBaseUrl, blocked, entry.id, entry.profile]);
  if (!profile || blocked) return <code ref={row}>{entry.id}</code>;
  return <Identity size="small" profile={profile} onVisit={() => visit(profile)} />;
}

/** The ID used for a command always comes from the relationship service. */

export default function FriendsView({ data, onCommand, onSearch, codes, status, accountsBaseUrl, codeControls, locked = false }) {
  const { t, lang } = useAccountText();
  const [visiting, visit] = useState();
  const [active, setActive] = useState('friends');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [block, setBlock] = useState();
  const [label, count, empty, actions] = lists[active];

  async function run(action, id) {
    if (busy || locked) return;
    setBusy(true);
    setMessage('');
    try {
      if ((await onCommand(action, id)) === false) return;
      if (action === 'Delete request') setMessage('Request deleted. This player can still send a new request.');
      if (action === 'Block') setActive('blocks');
      if (action === 'Send request') setActive('outgoing');
    } catch {
      setMessage('This change could not be completed. Check your sign-in and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (visiting)
    return (
      <section lang={lang} className="stack">
        <h1 className="sr-only">{t('{name}’s profile', { name: visiting.displayName })}</h1>
        <PublicProfile profile={visiting} />
        <div>
          <button onClick={() => visit(undefined)}>{t('Back to Friends')}</button>
        </div>
      </section>
    );

  return (
    <section lang={lang} className="stack">
      <h1>{t('Friends')}</h1>
      <section className="panel stack">
        <div className="section-heading">
          <h2>{t('Add a friend')}</h2>
          {onSearch ? <button onClick={onSearch}><InterfaceText id="profile.find" /></button> : <a href="/profiles/"><InterfaceText id="profile.find" /></a>}
        </div>
        {codeControls ?? (codes ? (
          <FriendCodes codes={codes} />
        ) : (
          <details>
            <summary>{t('Use a shared account ID')}</summary>
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const id = form.elements.targetAuthUserId.value.trim();
                if (!/^[A-Za-z0-9._~-]{1,128}$/.test(id) || ['.', '..'].includes(id))
                  return setMessage('Enter a valid account ID.');
                if (form.elements.action.value === 'Block') setBlock(id);
                else void run('Send request', id);
              }}
            >
              <p>{t('Friend codes are unavailable here. Only use an account ID shared with you.')}</p>
              <label htmlFor="connection-id">{t('Account ID')}</label>
              <input id="connection-id" name="targetAuthUserId" maxLength={128} required />
              <label htmlFor="connection-action">{t('Action')}</label>
              <select id="connection-action" name="action">
                <option value="Send request">{t('Send request')}</option>
                <option value="Block">{t('Block')}</option>
              </select>
              <button disabled={busy || locked} type="submit">
                {t('Apply')}
              </button>
            </form>
          </details>
        ))}
      </section>
      <div className="lists" role="group" aria-label={t('Choose a list')}>
        {Object.entries(lists).map(([key, [title, counter]]) => (
          <button
            key={key}
            aria-pressed={key === active}
            onClick={() => {
              setActive(key);
              setMessage('');
            }}
          >
            {t(title)} <span>{data.summary[counter]}</span>
          </button>
        ))}
      </div>
      {(message || status) && <p role="status" className="notice">{t(message || status)}</p>}
      <section className="stack" aria-label={t(label)}>
        {data[active].length === 0 && <h2>{t(empty)}</h2>}
        {data[active].map((entry) => (
          <div className="panel section-heading" key={active + entry.id}>
            <FriendIdentity
              entry={entry}
              accountsBaseUrl={accountsBaseUrl}
              visit={visit}
              blocked={active === 'blocks' || data.blocks.some((person) => person.id === entry.id)}
            />
            <div className="actions">
              {actions.map((action) => (
                <button
                  key={action}
                  disabled={busy || locked}
                  className={action === 'Accept' ? 'primary' : action === 'Block' ? 'danger' : ''}
                  onClick={() => (action === 'Block' ? setBlock(entry.id) : run(action, entry.id))}
                >
                  {t(action)}
                </button>
              ))}
            </div>
          </div>
        ))}
        {data[active].length < data.summary[count] && <p>{t('Showing the first {count} entries.', { count: data[active].length })}</p>}
      </section>
      {block && (
        <Confirmation
          title={t('Block this player?')}
          description={t('This closes the request and prevents new invitations.')}
          action={t('Block')}
          onCancel={() => setBlock(undefined)}
          onConfirm={() => {
            setBlock(undefined);
            void run('Block', block);
          }}
        />
      )}
    </section>
  );
}

/** A new code is available only while this panel remains open. Never persist or resolve a recipient. */
function FriendCodes({ codes }) {
  const { t } = useAccountText();
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const pending = useRef(false);

  async function perform(action) {
    if (pending.current) return;
    pending.current = true;
    try {
      setStatus(await action());
    } catch {
      setStatus('Could not complete this action. Try again.');
    } finally {
      pending.current = false;
    }
  }

  return (
    <>
      <div className="pair editor">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const input = event.currentTarget.elements.code;
            const value = input.value.trim();
            input.value = '';
            void perform(async () => {
              await codes.send(value);
              return 'Request sent.';
            });
          }}
        >
          <label htmlFor="friend-code">{t('Friend code')}</label>
          <input
            id="friend-code"
            name="code"
            minLength={24}
            maxLength={24}
            autoComplete="off"
            spellCheck={false}
            required
            placeholder={t('Enter a friend code')}
          />
          <button className="primary" type="submit">
            {t('Send request')}
          </button>
        </form>
        <div className="stack">
          <strong>{t('Your reusable friend code')}</strong>
          {code && (
            <>
              <code>{code}</code>
              <button
                onClick={() =>
                  perform(async () => {
                    await navigator.clipboard.writeText(code);
                    return 'Code copied.';
                  })
                }
              >
                {t('Copy code')}
              </button>
            </>
          )}
          <div className="actions">
            <button
              onClick={() =>
                perform(async () => {
                  setCode(await codes.issue());
                  return 'Copy your code before leaving this page. Earlier codes have stopped working.';
                })
              }
            >
              {t(codes.active ? 'Replace code' : 'Create code')}
            </button>
            {codes.active && (
              <button
                onClick={() =>
                  perform(async () => {
                    await codes.revoke();
                    setCode('');
                    return 'Code revoked.';
                  })
                }
              >
                {t('Revoke code')}
              </button>
            )}
          </div>
        </div>
      </div>
      <p>{t('Sending a request won’t show a profile. If this player already invited you, sending accepts their request.')}</p>
      <p className="notice" role="status">
        {t(status)}
      </p>
    </>
  );
}
