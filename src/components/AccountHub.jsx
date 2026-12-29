import AccountProfilePanel from './AccountProfilePanel.jsx';
import BrowserAuthSessionPanel from './BrowserAuthSessionPanel.jsx';
import '../styles/account.css';

/** Mount private controls only after MS-Auth accepts the browser session. */
export default function AccountHub({
  accountsBaseUrl, authBaseUrl, relationsBaseUrl
}) {
  return (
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
  );
}
