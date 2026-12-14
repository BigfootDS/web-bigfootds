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

export default function FriendsView({ data, onCommand, onSearch, codes, status, accountsBaseUrl }) {
  const [visiting, visit] = useState();
  const [active, setActive] = useState('friends');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [block, setBlock] = useState();
  const [label, count, empty, actions] = lists[active];

  async function run(action, id) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await onCommand(action, id);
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
      <section className="stack">
        <h1 className="sr-only">{visiting.displayName}’s profile</h1>
        <PublicProfile profile={visiting} />
        <div>
          <button onClick={() => visit(undefined)}>Back to Friends</button>
        </div>
      </section>
    );

  return (
    <section className="stack">
      <h1>Friends</h1>
      <section className="panel stack">
        <div className="section-heading">
          <h2>Add a friend</h2>
          {onSearch ? <button onClick={onSearch}>Find players</button> : <a href="/profiles/">Find players</a>}
        </div>
        {codes ? (
          <FriendCodes codes={codes} />
        ) : (
          <details>
            <summary>Use a shared account ID</summary>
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
              <p>Friend codes are unavailable here. Only use an account ID shared with you.</p>
              <label htmlFor="connection-id">Account ID</label>
              <input id="connection-id" name="targetAuthUserId" maxLength={128} required />
              <label htmlFor="connection-action">Action</label>
              <select id="connection-action" name="action">
                <option>Send request</option>
                <option>Block</option>
              </select>
              <button disabled={busy} type="submit">
                Apply
              </button>
            </form>
          </details>
        )}
      </section>
      <div className="lists" role="group" aria-label="Choose a list">
        {Object.entries(lists).map(([key, [title, counter]]) => (
          <button
            key={key}
            aria-pressed={key === active}
            onClick={() => {
              setActive(key);
              setMessage('');
            }}
          >
            {title} <span>{data.summary[counter]}</span>
          </button>
        ))}
      </div>
      <p role="status" className="notice">
        {message || status}
      </p>
      <section className="stack" aria-label={label}>
        {data[active].length === 0 && <h2>{empty}</h2>}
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
                  disabled={busy}
                  className={action === 'Accept' ? 'primary' : action === 'Block' ? 'danger' : ''}
                  onClick={() => (action === 'Block' ? setBlock(entry.id) : run(action, entry.id))}
                >
                  {action}
                </button>
              ))}
            </div>
          </div>
        ))}
        {data[active].length < data.summary[count] && <p>Showing the first {data[active].length} entries.</p>}
      </section>
      {block && (
        <Confirmation
          title="Block this player?"
          description="This closes the request and prevents new invitations."
          action="Block"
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
          <label htmlFor="friend-code">Friend code</label>
          <input
            id="friend-code"
            name="code"
            minLength={24}
            maxLength={24}
            autoComplete="off"
            spellCheck={false}
            required
            placeholder="Enter a friend code"
          />
          <button className="primary" type="submit">
            Send request
          </button>
        </form>
        <div className="stack">
          <strong>Your reusable friend code</strong>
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
                Copy code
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
              {codes.active ? 'Replace code' : 'Create code'}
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
                Revoke code
              </button>
            )}
          </div>
        </div>
      </div>
      <p>Sending a request won’t show a profile. If this player already invited you, sending accepts their request.</p>
      <p className="notice" role="status">
        {status}
      </p>
    </>
  );
}
