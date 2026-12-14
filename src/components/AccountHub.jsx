import { lazy, Suspense } from 'react';
import AccountProfilePanel from './AccountProfilePanel.jsx';
import BrowserAuthSessionPanel from './BrowserAuthSessionPanel.jsx';
import '../styles/account.css';

const Preview = import.meta.env.DEV ? lazy(() => import('./AccountPreview.jsx')) : null;

/** Mount private controls only after MS-Auth accepts the browser session. */
export default function AccountHub({ accountsBaseUrl, authBaseUrl, relationsBaseUrl }) {
  if (Preview && new URLSearchParams(window.location.search).get('preview') === '1') {
    return (
      <Suspense fallback={<p>Loading preview…</p>}>
        <Preview />
      </Suspense>
    );
  }
  return (
    <>
      {Preview && !authBaseUrl && (
        <p className="preview-note">
          <a href="/account/?preview=1">Explore a fictional account</a> · Local preview only
        </p>
      )}
      <BrowserAuthSessionPanel apiBaseUrl={authBaseUrl}>
        {(onSignOut) => (
          <AccountProfilePanel
            onSignOut={onSignOut}
            verified
            apiBaseUrl={accountsBaseUrl}
            authBaseUrl={authBaseUrl}
            relationsBaseUrl={relationsBaseUrl}
          />
        )}
      </BrowserAuthSessionPanel>
    </>
  );
}
