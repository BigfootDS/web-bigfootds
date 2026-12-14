import SessionControls from './SessionControls.jsx';
import { useState } from 'react';
import { readEditableProfile } from '../lib/profile-social-api.mjs';
import { backgrounds, Identity, pictures, pictureSource, PublicProfile } from './ProfileIdentity.jsx';

const steps = ['Display name', 'Picture', 'Nameplate', 'Preview'];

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

  return (
    <SessionControls {...sessionControls}>
      <h1 className="sr-only">Your profile</h1>
      {profile ? (
        <>
          <Identity profile={profile} />
          <section className="panel section-heading">
            <div>
              <h2>About me</h2>
              <p>{profile.biography || 'Add a few words about yourself.'}</p>
            </div>
            <button onClick={() => setEditing(true)}>Edit profile</button>
          </section>
        </>
      ) : (
        <div>
          <button className="primary" onClick={() => setEditing(true)}>
            Create profile
          </button>
        </div>
      )}
      <div className="panel section-heading">
        <div>
          <h2>Friends</h2>
          <p>
            {Number.isInteger(friendCount)
              ? friendCount + (friendCount === 1 ? ' friend' : ' friends')
              : 'Manage friends and requests'}
          </p>
        </div>
        {onFriends ? (
          <button onClick={onFriends}>Open</button>
        ) : (
          <a className="button" href="/account/connections/">
            Open
          </a>
        )}
      </div>
      <div className="panel section-heading">
        <div>
          <h2>Find players</h2>
          <p>Look up a public profile by display name</p>
        </div>
        {onSearch ? (
          <button onClick={onSearch}>Search</button>
        ) : (
          <a className="button" href="/profiles/">
            Search
          </a>
        )}
      </div>
    </SessionControls>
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
  const [step, setStep] = useState(profile ? 'edit' : 0);
  const [draft, setDraft] = useState(() => ({
    ...profile,
    displayName: profile?.displayName || '',
    biography: profile?.biography || '',
    nameplate: profile?.nameplate || 'Explorer',
    tag: profile?.tag || '',
    profilePictureForegroundUrl: profile?.profilePictureForegroundUrl || pictures.Bee,
    profilePictureBackgroundUrl: profile?.profilePictureBackgroundUrl || backgrounds['Blue hills']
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
    if (step === 1 || step === 2) {
      const image = step === 1 ? draft.profilePictureForegroundUrl : draft.profilePictureBackgroundUrl;
      if (!pictureSource(image)) return setMessage('Choose a picture or enter an HTTPS image URL without credentials.');
      if (step === 2 && !draft.nameplate.trim()) return setMessage('Enter a nameplate title.');
      if (profile) return move('edit');
      if (step === 1) return move(2);
    }
    if (!/^[\p{L}\p{N} ._'-]{3,32}$/u.test(draft.displayName.trim())) {
      return setMessage('Use 3 to 32 characters for your display name.');
    }
    if (step === 0) return move(1);
    try {
      setDraft(review(draft, links));
    } catch {
      return setMessage('Check the tag and social links. Use up to eight different HTTPS links with a type and visibility.');
    }
    move(3);
  }

  const action = profile
    ? step === 'edit'
      ? 'Review changes'
      : 'Done'
    : ['Next · Picture', 'Next · Nameplate', 'Review profile'][step];
  const cancel = (
    <button type="button" onClick={onCancel}>
      Cancel
    </button>
  );
  const choosing = step === 1 || step === 2;
  const name = (
    <>
      <label htmlFor="displayName">Display name</label>
      <input {...field('displayName')} minLength={3} maxLength={32} required />
    </>
  );
  return (
    <form onSubmit={submit}>
      {!profile && (
        <ol className="steps">
          {steps.map((label, i) => (
            <li key={label} aria-current={step === i ? 'step' : undefined}>
              {i + 1} · {label}
            </li>
          ))}
        </ol>
      )}
      {step === 3 ? (
        <fieldset disabled={saving}>
          <h1>Preview your profile</h1>
          <PublicProfile profile={draft} ownerDraft friendCount={friendCount} />
          <div className="actions">
            <button className="primary" type="submit">
              {saving ? 'Saving…' : 'Save profile'}
            </button>
            <button type="button" onClick={() => move(profile ? 'edit' : 2)}>
              {profile ? 'Edit profile' : 'Change nameplate'}
            </button>
            {cancel}
          </div>
        </fieldset>
      ) : (
        <div className="pair editor">
          <section className="panel stack">
            {step === 0 && (
              <>
                <h1>Choose a display name</h1>
                {name}
                <p>Other players can use this name to find your public profile.</p>
              </>
            )}
            {step === 'edit' && (
              <>
                <h1>Edit profile</h1>
                {name}
                <label htmlFor="biography">About me · Optional</label>
                <textarea {...field('biography')} rows={4} maxLength={190} placeholder="Leave blank to omit this section." />
                <details>
                  <summary>Profile tag and social links</summary>
                  <div className="stack">
                    <label htmlFor="tag">Profile tag</label>
                    <input
                      {...field('tag')}
                      maxLength={4}
                      pattern="[a-z0-9]{4}"
                      placeholder="Four lowercase letters or digits"
                    />
                    <label htmlFor="links">Social links</label>
                    <textarea
                      id="links"
                      value={links}
                      onChange={(e) => setLinks(e.target.value)}
                      rows={5}
                      aria-describedby="link-help"
                    />
                    <p id="link-help">
                      Enter one link per line in display order. Use website, discord, twitch, youtube, github, bluesky,
                      mastodon or steam. Choose public or private. The label is optional.
                    </p>
                    <code>website | https://example.com | private | Portfolio</code>
                  </div>
                </details>
              </>
            )}
            {choosing && <PicturePicker picture={step === 1} draft={draft} setDraft={setDraft} field={field} />}
            <div className="actions">
              <button className="primary" type="submit">
                {action}
              </button>
              {choosing && !profile && (
                <button type="button" onClick={() => move(step - 1)}>
                  Back
                </button>
              )}
              {cancel}
            </div>
          </section>
          <div className="stack">
            {step !== 'edit' && <h2>{choosing ? 'Profile' : 'Profile preview'}</h2>}
            <Identity profile={draft} />
            {step === 'edit' && (
              <>
                <div className="panel section-heading">
                  <strong>Profile picture · Required</strong>
                  <button type="button" onClick={() => move(1)}>
                    Change
                  </button>
                </div>
                <div className="panel section-heading">
                  <strong>Nameplate · Required</strong>
                  <button type="button" onClick={() => move(2)}>
                    Customise
                  </button>
                </div>
              </>
            )}
            {choosing && (
              <>
                <h2>Search result</h2>
                <Identity profile={draft} size="medium" />
                <h2>Forum reply</h2>
                <Identity profile={draft} size="small" />
                <p>The orchard looks great!</p>
              </>
            )}
          </div>
        </div>
      )}
      <p role="alert">{message}</p>
    </form>
  );
}

function PicturePicker({ picture, draft, setDraft, field }) {
  const key = picture ? 'profilePictureForegroundUrl' : 'profilePictureBackgroundUrl';
  const options = picture ? pictures : backgrounds;
  return (
    <>
      <h1>{picture ? 'Choose a picture' : 'Nameplate studio'}</h1>
      <h2>{picture ? 'Picture library' : 'Background'}</h2>
      <div className="choices">
        {Object.entries(options).map(([label, value]) => (
          <button
            key={label}
            type="button"
            aria-pressed={draft[key] === value}
            onClick={() => setDraft({ ...draft, [key]: value })}
          >
            <img alt="" src={pictureSource(value)} />
            {label}
          </button>
        ))}
      </div>
      {!picture && (
        <>
          <label htmlFor="nameplate">Title</label>
          <input {...field('nameplate')} maxLength={128} required />
        </>
      )}
      <details open={!Object.values(options).includes(draft[key])}>
        <summary>Use an HTTPS image</summary>
        <div className="stack">
          <label htmlFor={key}>{picture ? 'Foreground' : 'Background'} image URL</label>
          <input {...field(key)} type="url" maxLength={2048} required />
        </div>
      </details>
    </>
  );
}
