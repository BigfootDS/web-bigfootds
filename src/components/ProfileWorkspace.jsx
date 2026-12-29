import { useAccountText } from './useAccountText.js';
import { InterfaceText, InterfaceMessage } from './InterfaceText.jsx';
import SessionControls from './SessionControls.jsx';
import { useState } from 'react';
import { readEditableProfile } from '../lib/profile-social-api.mjs';
import { Identity, PublicProfile } from './ProfileIdentity.jsx';

const steps = [{ label: 'Display name', step: 0 }, { label: 'Preview', step: 3 }];

/** Keep the saved owner view separate from the disposable editor. */
export default function ProfileWorkspace({
  profile,
  friendCount,
  onSave,
  onFriends,
  onSearch,
  sessionControls,
  onCancelSetup
}) {
  const { t, lang } = useAccountText();
  const [editing, setEditing] = useState(!profile);
  if (editing)
    return (
      <ProfileEditor
        profile={profile}
        friendCount={friendCount}
        onCancel={() => {
          setEditing(false);
          onCancelSetup?.();
        }}
        onSave={async (draft) => {
          await onSave(draft);
          setEditing(false);
        }}
      />
    );

  const Controls = sessionControls ? SessionControls : 'div';
  return (
    <Controls lang={lang} {...sessionControls} className="stack">
      <h1 className="sr-only"><InterfaceText id="profile.heading">Your profile</InterfaceText></h1>
      {profile ? (
        <>
          <Identity profile={profile} />
          <section className="panel section-heading">
            <div>
              <h2><InterfaceText id="profile.about">About me</InterfaceText></h2>
              <p>{profile.biography ? <span lang="">{profile.biography}</span> : <InterfaceText id="profile.emptybio">Add a few words about yourself.</InterfaceText>}</p>
            </div>
            <button onClick={() => setEditing(true)}><InterfaceText id="profile.edit">Edit profile</InterfaceText></button>
          </section>
        </>
      ) : (
        <div>
          <button className="primary" onClick={() => setEditing(true)}>
            <InterfaceText id="profile.create">Create profile</InterfaceText>
          </button>
        </div>
      )}
      <div className="panel section-heading">
        <div>
          <h2><InterfaceText id="profile.friends">Friends</InterfaceText></h2>
          <p>
            {Number.isInteger(friendCount)
              ? t(friendCount === 1 ? '{count} friend' : '{count} friends', { count: friendCount })
              : t('Manage friends and requests')}
          </p>
        </div>
        {onFriends ? (
          <button onClick={onFriends}><InterfaceText id="profile.open">Open</InterfaceText></button>
        ) : (
          <a className="button" href="/account/connections/">
            <InterfaceText id="profile.open">Open</InterfaceText>
          </a>
        )}
      </div>
      <div className="panel section-heading">
        <div>
          <h2><InterfaceText id="profile.find">Find players</InterfaceText></h2>
          <p><InterfaceText id="profile.findhint">Look up a public profile by display name</InterfaceText></p>
        </div>
        {onSearch ? (
          <button onClick={onSearch}><InterfaceText id="profile.search">Search</InterfaceText></button>
        ) : (
          <a className="button" href="/profiles/">
            <InterfaceText id="profile.search">Search</InterfaceText>
          </a>
        )}
      </div>
    </Controls>
  );
}

/** Normalise the complete draft before preview so private links can never appear there. */
function review(draft, links) {
  const socialLinks = links
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, sortOrder) => {
      const parts = line.split('|').map((part) => part.trim());
      if (parts.length > 4) throw new Error('Invalid link');
      const [type, url, visibility, label] = parts;
      return { type, url, visibility, sortOrder, ...(label && { label }) };
    });
  return readEditableProfile({
    ...draft,
    displayName: draft.displayName.trim(),
    nameplate: draft.nameplate.trim(),
    biography: draft.biography.trim(),
    socialLinks
  });
}

function ProfileEditor({ profile, friendCount, onSave, onCancel }) {
  const { t, lang } = useAccountText();
  const [step, setStep] = useState(profile ? 'edit' : 0);
  const [draft, setDraft] = useState(() => ({
    ...profile,
    displayName: profile?.displayName || '',
    biography: profile?.biography || '',
    nameplate: profile?.nameplate || '',
    profilePictureBackgroundUrl: profile?.profilePictureBackgroundUrl || '',
    profilePictureForegroundUrl: profile?.profilePictureForegroundUrl || '',
    tag: profile?.tag || ''
  }));
  const [links, setLinks] = useState(() =>
    (profile?.socialLinks || [])
      .map((link) => [link.type, link.url, link.visibility, link.label || ''].join(' | '))
      .join('\n')
  );
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  function field(name) {
    return { name, id: name, value: draft[name], onChange: (event) => setDraft({ ...draft, [name]: event.target.value }) };
  }
  function move(next) {
    setMessage('');
    setStep(next);
  }
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (step === 3) {
      setSaving(true);
      try {
        await onSave(draft);
      } catch (error) {
        setMessage(error.message);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!/^[\p{L}\p{N} ._'-]{3,32}$/u.test(draft.displayName.trim())) {
      return setMessage('Use 3 to 32 characters for your display name.');
    }
    try {
      setDraft(review(draft, links));
    } catch {
      return setMessage('Check the tag and social links. Use up to eight different HTTPS links with a type and visibility.');
    }
    move(3);
  }

  const action = profile ? 'Review changes' : 'Review profile';
  const cancel = (
    <button type="button" onClick={onCancel}>
      <InterfaceText id="profile.cancel">Cancel</InterfaceText>
    </button>
  );
  const name = (
    <>
      <label htmlFor="displayName"><InterfaceText id="profile.display">Display name</InterfaceText></label>
      <input {...field('displayName')} minLength={3} maxLength={32} required />
    </>
  );
  return (
    <form lang={lang} onSubmit={submit}>
      {!profile && (
        <ol className="steps">
          {steps.map(({ label, step: target }, i) => (
            <li key={label} aria-current={step === target ? 'step' : undefined}>
              {i + 1} · <InterfaceMessage text={label} />
            </li>
          ))}
        </ol>
      )}
      {step === 3 ? (
        <fieldset disabled={saving}>
          <h1><InterfaceText id="profile.preview">Preview your profile</InterfaceText></h1>
          <PublicProfile profile={draft} ownerDraft friendCount={friendCount} />
          <div className="actions">
            <button className="primary" type="submit">
              <InterfaceMessage text={saving ? 'Saving…' : 'Save profile'} />
            </button>
            <button type="button" onClick={() => move(profile ? 'edit' : 0)}>
              <InterfaceMessage text={profile ? 'Edit profile' : 'Change display name'} />
            </button>
            {cancel}
          </div>
        </fieldset>
      ) : (
        <div className="pair editor">
          <section className="panel stack">
            {step === 0 && (
              <>
                <h1><InterfaceText id="profile.choose">Choose a display name</InterfaceText></h1>
                {name}
                <p><InterfaceText id="profile.hint">Other players can use this name to find your public profile.</InterfaceText></p>
              </>
            )}
            {step === 'edit' && (
              <>
                <h1><InterfaceText id="profile.edit">Edit profile</InterfaceText></h1>
                {name}
                <label htmlFor="biography"><InterfaceText id="profile.aboutoptional">About me · Optional</InterfaceText></label>
                <textarea {...field('biography')} rows={4} maxLength={190} placeholder={t('Leave blank to omit this section.')} />
                <details>
                  <summary><InterfaceText id="profile.social">Profile tag and social links</InterfaceText></summary>
                  <div className="stack">
                    <label htmlFor="tag"><InterfaceText id="profile.tag">Profile tag</InterfaceText></label>
                    <input
                      {...field('tag')}
                      maxLength={4}
                      pattern="[a-z0-9]{4}"
                      placeholder={t('Four lowercase letters or digits')}
                    />
                    <label htmlFor="links"><InterfaceText id="profile.links">Social links</InterfaceText></label>
                    <textarea
                      id="links"
                      value={links}
                      onChange={(e) => setLinks(e.target.value)}
                      rows={5}
                      aria-describedby="link-help"
                    />
                    <p id="link-help">
                      <InterfaceText id="profile.linkhelp">Enter one link per line in display order. Use website, discord, twitch, youtube, github, bluesky, mastodon or steam. Choose public or private. The label is optional.</InterfaceText>
                    </p>
                    <code>website | https://example.com | private | Portfolio</code>
                  </div>
                </details>
              </>
            )}
            <div className="actions">
              <button className="primary" type="submit">
                <InterfaceMessage text={action} />
              </button>
              {cancel}
            </div>
          </section>
          <div className="stack">
            {step !== 'edit' && <h2><InterfaceMessage text="Profile preview" /></h2>}
            <Identity profile={draft} />
            {step === 'edit' && (
              <>
                <section className="panel stack">
                  <label htmlFor="nameplate">{t('Your nameplate')}</label>
                  <input {...field('nameplate')} maxLength={128} />
                  <label htmlFor="profilePictureBackgroundUrl">{t('Background:')} HTTPS URL</label>
                  <input {...field('profilePictureBackgroundUrl')} type="url" pattern="https://.+" maxLength={2048} />
                  <label htmlFor="profilePictureForegroundUrl">{t('Profile picture')} · HTTPS URL</label>
                  <input {...field('profilePictureForegroundUrl')} type="url" pattern="https://.+" maxLength={2048} />
                </section>
              </>
            )}
          </div>
        </div>
      )}
      <p role="alert">{message && <InterfaceMessage text={message} />}</p>
    </form>
  );
}
