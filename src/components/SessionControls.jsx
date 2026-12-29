import { useAccountText } from './useAccountText.js';
import { useEffect, useRef, useState } from 'react';

/** Keep the scope and target visible until the visitor commits. Escape and Cancel discard it. */
export function Confirmation({ title, description, action, onConfirm, onCancel }) {
  const { t, lang } = useAccountText();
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
    <dialog lang={lang} ref={dialog} className="panel" aria-labelledby="confirm-scope" onCancel={onCancel}>
      <div className="stack">
        <h2 id="confirm-scope">{title}</h2>
        <p>{description}</p>
        <div className="actions">
          <button type="button" onClick={onCancel}>
            {t('Cancel')}
          </button>
          <button type="button" className="danger" onClick={onConfirm}>
            {action}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Only this browser can be signed out against the deployed Auth contract. */
export default function SessionControls({ children, onSignOut }) {
  const { t, lang } = useAccountText();
  const [pending, setPending] = useState(false);
  return (
    <div lang={lang} className="stack">
      {children}
      {onSignOut && <div><button onClick={() => setPending(true)}>{t('Sign out')}</button></div>}
      {pending && (
        <Confirmation
          title={t('Sign out on this device?')}
          action={t('Sign out on this device')}
          description={t('Other devices will stay signed in.')}
          onCancel={() => setPending(false)}
          onConfirm={() => {
            setPending(false);
            onSignOut();
          }}
        />
      )}
    </div>
  );
}
