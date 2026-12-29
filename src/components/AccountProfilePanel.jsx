import { InterfaceMessage } from './InterfaceText.jsx';
import { useEffect, useRef, useState } from 'react';
import { BrowserAuthSessionError, isCurrentSession, readStoredBrowserAuthSession } from '../lib/browser-auth-session.mjs';
import { EmailVerificationRequiredNotice, useEmailVerificationRecovery } from './EmailVerificationRecovery.jsx';
import {
  ProfileSocialApiError,
  createMsAccountsRequest,
  createMsUserRelationsRequest,
  readEditableProfileResponse,
  readRelationshipSummary
} from '../lib/profile-social-api.mjs';
import SessionControls from './SessionControls.jsx';
import ProfileWorkspace from './ProfileWorkspace.jsx';
import '../styles/account.css';

/** Only MS-Accounts can supply an editable profile. A missing Friends summary is independent. */
export default function AccountProfilePanel({
  apiBaseUrl, authBaseUrl, relationsBaseUrl, verified = false, onSignOut
}) {
  const [profile, setProfile] = useState();
  const [count, setCount] = useState();
  const [status, setStatus] = useState('Loading your profile…');
  const { requiresVerification, verifySession } = useEmailVerificationRecovery();
  const session = useRef();
  const [partialProfile, setPartialProfile] = useState();

  useEffect(() => {
    let current = true;
    async function load() {
      if (!apiBaseUrl || !authBaseUrl) {
        setStatus('Profile editing is unavailable on this site.');
        return;
      }
      try {
        session.current = verified
          ? readStoredBrowserAuthSession(localStorage)
          : await verifySession({ apiBaseUrl: authBaseUrl, storage: localStorage });
        if (!current) return;
        ensureCurrent();
        const response = await request('GET');
        if (!current) return;
        if (response.status !== 404) {
          const result = await readEditableProfileResponse(response);
          if (!current) return;
          ensureCurrent();
          setProfile(result);
        }
        setStatus('');
        if (relationsBaseUrl) {
          const { url, init } = createMsUserRelationsRequest({
            apiBaseUrl: relationsBaseUrl,
            method: 'GET',
            pathname: '/api/v1/relationships/summary',
            session: session.current
          });
          const summary = await fetch(url, init);
          if (summary.ok) {
            const data = readRelationshipSummary(await summary.json());
            if (current && isCurrentSession(localStorage, session.current)) setCount(data.visibleFriendCount);
          }
        }
      } catch (error) {
        if (current) setStatus((previous) => (previous ? statusForError(error) : previous));
      }
    }
    void load();
    return () => {
      current = false;
      session.current = undefined;
    };
  }, [apiBaseUrl, authBaseUrl, relationsBaseUrl, verified, verifySession]);

  function ensureCurrent() {
    if (!session.current || !isCurrentSession(localStorage, session.current)) throw new ProfileSocialApiError('rejected');
  }

  async function renew() {
    ensureCurrent();
    const pair = await verifySession({ apiBaseUrl: authBaseUrl, storage: localStorage });
    if (!session.current || !pair) throw new ProfileSocialApiError('rejected');
    session.current = pair;
  }

  async function request(method, body, retry = true) {
    ensureCurrent();
    const pathname = method === 'POST' ? '/profiles' : '/profiles/me';
    const { url, init } = createMsAccountsRequest({ apiBaseUrl, body, method, pathname, session: session.current });
    const response = await fetch(url, init);
    ensureCurrent();
    if (retry && method !== 'POST' && [401, 403].includes(response.status)) {
      await renew();
      return request(method, body, false);
    }
    return response;
  }

  /** A successful create is permanent even if the following picture update fails.
   * Keep the draft mounted and retry only the update within this editor. */
  async function save(draft) {
    let createdNow = false;
    try {
      await renew();
      const { displayName, biography, tag, socialLinks } = draft;
      // The deployed editor omits blank image URLs. Unrelated edits must never
      // clear or re-submit legacy layers, or send unavailable cosmetic IDs.
      const changes = {};
      if (draft.nameplate !== (profile?.nameplate || '')) changes.nameplate = draft.nameplate;
      for (const key of ['profilePictureBackgroundUrl', 'profilePictureForegroundUrl']) {
        if (draft[key] && draft[key] !== profile?.[key]) changes[key] = draft[key];
      }
      if (!profile && !partialProfile) {
        const response = await request('POST', { displayName });
        if ([400, 422].includes(response.status)) throw new ProfileSocialApiError('validation');
        if (!response.ok) throw new ProfileSocialApiError(response.status === 409 ? 'conflict' : 'unavailable');
        createdNow = true;
        setPartialProfile({ displayName, nameplate: '', biography: '', tag: '', socialLinks: [] });
      }
      const response = await request('PATCH', { displayName, biography, socialLinks, ...changes, ...(tag ? { tag } : {}) });
      if ([400, 422].includes(response.status)) throw new ProfileSocialApiError('validation');
      const result = await readEditableProfileResponse(response);
      ensureCurrent();
      setProfile(result);
    } catch (error) {
      if (!session.current || !isCurrentSession(localStorage, session.current)) {
        setStatus('Your sign-in has ended. Please sign in again.');
      }
      if (createdNow) throw new Error('Your profile was created. Save again to finish the update.');
      throw new Error(statusForError(error));
    }
  }

  if (requiresVerification) return <EmailVerificationRequiredNotice />;
  return (
    <SessionControls onSignOut={onSignOut}>
      {status ? <p role="status"><InterfaceMessage text={status} /></p> : (
        <ProfileWorkspace
          profile={profile}
          onCancelSetup={!profile && partialProfile ? () => setProfile(partialProfile) : undefined}
          friendCount={count}
          onSave={save}
        />
      )}
    </SessionControls>
  );
}

function statusForError(error) {
  if (error instanceof ProfileSocialApiError && error.kind === 'conflict')
    return 'That display name or profile data is already in use. Change it and try again.';
  if (error instanceof ProfileSocialApiError && error.kind === 'validation')
    return 'Check your profile details and try again.';
  if ((error instanceof BrowserAuthSessionError || error instanceof ProfileSocialApiError) && error.kind === 'rejected')
    return 'Your sign-in has ended. Please sign in again.';
  return 'Profile changes are not available right now. Please try again later.';
}
