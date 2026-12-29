import { useAccountText } from './useAccountText.js';
import { InterfaceText } from './InterfaceText.jsx';
import { useEffect, useRef, useState } from 'react';
import { ProfileSocialApiError, createPublicProfileRequest, readPublicProfileResponse } from '../lib/profile-social-api.mjs';
import { Identity, PublicProfile } from './ProfileIdentity.jsx';
import '../styles/account.css';

/** Exact public lookup. Only display names can appear in a shareable search URL. */
export default function ProfileDiscovery({ apiBaseUrl, sample = undefined }) {
  const { t, lang } = useAccountText();
  const [name, setName] = useState('');
  const [profile, setProfile] = useState();
  const [visiting, setVisiting] = useState(false);
  const [status, setStatus] = useState('Enter a display name to view a public profile.');
  const generation = useRef(0);

  useEffect(() => {
    if (sample) return;
    const query = new URLSearchParams(window.location.search).get('name');
    if (query) {
      setName(query);
      void load(query);
    }
    return () => {
      generation.current++;
    };
  }, [apiBaseUrl, sample]);

  async function load(displayName) {
    const search = ++generation.current;
    setProfile(undefined);
    setStatus('Searching…');
    try {
      let result;
      if (sample) {
        result = sample.find((player) => player.displayName.toLowerCase() === displayName.toLowerCase());
        if (!result) throw new ProfileSocialApiError('not-found');
      } else {
        if (!apiBaseUrl) throw new ProfileSocialApiError('unavailable');
        const request = createPublicProfileRequest({ apiBaseUrl, displayName });
        result = await readPublicProfileResponse(await fetch(request.url, request.init));
      }
      if (generation.current !== search) return;
      setProfile(result);
      setStatus('1 matching profile');
    } catch (error) {
      if (generation.current !== search) return;
      if (error.kind === 'not-found') setStatus('No public profile matches that display name.');
      else if (error.kind === 'validation') setStatus('Use a display name between 3 and 32 characters.');
      else setStatus('Public profiles are unavailable right now. Please try again later.');
    }
  }

  function submit(event) {
    event.preventDefault();
    const displayName = name.trim();
    if (!sample) window.history.replaceState({}, '', '/profiles/?' + new URLSearchParams({ name: displayName }));
    void load(displayName);
  }

  if (visiting && profile)
    return (
      <section lang={lang} className="stack">
        <h1 className="sr-only">{t('{name}’s profile', { name: profile.displayName })}</h1>
        <PublicProfile profile={profile} />
        <div>
          <button onClick={() => setVisiting(false)}>{t('Back to results')}</button>
        </div>
      </section>
    );

  return (
    <section lang={lang} className="stack">
      <h1><InterfaceText id="profile.find">Find players</InterfaceText></h1>
      <form className="panel" onSubmit={submit}>
        <label htmlFor="profile-display-name">{t('Display name')}</label>
        <div className="actions">
          <input
            id="profile-display-name"
            name="name"
            type="search"
            minLength={3}
            maxLength={32}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button className="primary" type="submit">
            {t('Search')}
          </button>
        </div>
      </form>
      <p role="status">{t(status)}</p>
      {profile && (
        <>
          <Identity profile={profile} size="medium" />
          <div>
            <button onClick={() => setVisiting(true)}>{t('Visit {name}’s profile', { name: profile.displayName })}</button>
          </div>
        </>
      )}
    </section>
  );
}
