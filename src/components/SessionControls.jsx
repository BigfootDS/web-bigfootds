import { useEffect, useRef, useState } from 'react';
import { localiseTime } from '../lib/public-time.mjs';

/** Keep the scope and target visible until the visitor commits. Escape and Cancel discard it. */
export function Confirmation({ title, description, action, onConfirm, onCancel }) {
  const dialog = useRef(null);
  useEffect(() => {
    const modal = dialog.current;
    const opener = document.activeElement;
    modal.showModal();
    modal.querySelector('button').focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog ref={dialog} className="panel" aria-labelledby="confirm-scope" onCancel={onCancel}>
      <div className="stack">
        <h2 id="confirm-scope">{title}</h2>
        <p>{description}</p>
        <div className="actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="danger" onClick={onConfirm}>
            {action}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Only offer remote scopes with a session list and a way to revoke those sessions.
 * The browser pair alone carries no trustworthy device name or activity time.
 */
export default function SessionControls({ children, onSignOut, sessions, onRevoke }) {
  const [showList, setShowList] = useState(false);
  const [pending, setPending] = useState();
  const remote = sessions && onRevoke;
  const devices = remote ? sessions : [{ id: 'local', name: 'This browser', current: true }];
  const otherDevices = devices.some((device) => !device.current);
  const local = { action: 'Sign out on this device', description: 'Other devices will stay signed in.', apply: onSignOut };
  return (
    <div className="stack">
      {showList ? (
        <>
          <h1>Login sessions</h1>
          {devices.map((device) => (
            <div className="panel section-heading" key={device.id}>
              <div>
                <h2>
                  {device.name}
                  {device.current && ' · This device'}
                </h2>
                {device.lastActive && (
                  <p>
                    Last active{' '}
                    <time
                      dateTime={device.lastActive}
                      ref={(node) => {
                        if (node) localiseTime(node);
                      }}
                    />
                  </p>
                )}
              </div>
              <button
                onClick={() =>
                  setPending(
                    device.current
                      ? local
                      : {
                          action: 'Sign out of ' + device.name,
                          description: 'Only this session will end. You’ll stay signed in here.',
                          apply: () => onRevoke(device.id)
                        }
                  )
                }
              >
                Sign out
              </button>
            </div>
          ))}
          {remote ? (
            <div className="actions">
              <button
                disabled={!otherDevices}
                onClick={() =>
                  setPending({
                    action: 'Sign out other devices',
                    description: 'Only this device will stay signed in.',
                    apply: () => onRevoke('others')
                  })
                }
              >
                Sign out other devices
              </button>
              <button
                className="danger"
                onClick={() =>
                  setPending({
                    action: 'Sign out everywhere',
                    description: 'All sessions will end, including this device.',
                    apply: () => onRevoke('all')
                  })
                }
              >
                Sign out everywhere
              </button>
            </div>
          ) : (
            <p>Only this browser can be signed out here.</p>
          )}
          <div>
            <button onClick={() => setShowList(false)}>Back to my profile</button>
          </div>
        </>
      ) : (
        <>
          {children}
          {onSignOut && (
            <>
              <div className="panel section-heading">
                <div>
                  <h2>Login sessions</h2>
                  <p>{remote ? 'Manage your devices' : 'Manage this browser'}</p>
                </div>
                <button onClick={() => setShowList(true)}>Manage</button>
              </div>
              <div>
                <button onClick={() => setPending(local)}>Sign out</button>
              </div>
            </>
          )}
        </>
      )}
      {pending && (
        <Confirmation
          {...pending}
          title={pending.action + '?'}
          onCancel={() => setPending(undefined)}
          onConfirm={() => {
            setPending(undefined);
            pending.apply();
          }}
        />
      )}
    </div>
  );
}
