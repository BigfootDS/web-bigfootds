/** The service stores absolute HTTPS layer URLs. Local builds serve these same six files. */
const asset = (name) => 'https://bigfootds.com/profiles/' + name + '.svg';
export const pictures = { Bee: asset('bee'), Sunrise: asset('sunrise'), River: asset('river') };
export const backgrounds = { 'Blue hills': asset('blue-hills'), Dusk: asset('dusk'), Lagoon: asset('lagoon') };

const builtIns = new Set([...Object.values(pictures), ...Object.values(backgrounds)]);

/** Resolve only built-in artwork locally. Never load an invalid draft URL. */
export function pictureSource(value) {
  if (builtIns.has(value)) return new URL(value).pathname;
  if (value && URL.canParse(value)) {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  }
}

/** Shared nameplate for the owner, player lookup, draft previews and Friends. */
export function Identity({ profile, size = 'large', onVisit }) {
  const background = pictureSource(profile.profilePictureBackgroundUrl);
  const picture = pictureSource(profile.profilePictureForegroundUrl);
  const name = profile.displayName || 'Your display name';
  const Wrapper = onVisit ? 'button' : 'div';
  return (
    <Wrapper
      className={'identity ' + size}
      onClick={onVisit}
      aria-label={onVisit ? 'Visit ' + name + '’s profile' : undefined}
    >
      {background && <img className="backdrop" alt="" referrerPolicy="no-referrer" src={background} />}
      <span className="portrait" aria-hidden="true">
        {picture ? <img alt="" referrerPolicy="no-referrer" src={picture} /> : name.charAt(0)}
      </span>
      <span className="identity-text">
        <strong>
          {name}
          {profile.tag && ' [' + profile.tag + ']'}
        </strong>
        {profile.nameplate && <span>{profile.nameplate}</span>}
      </span>
    </Wrapper>
  );
}

/**
 * Public service results carry only public links. Owner drafts must instead
 * explicitly opt each link in. Never infer a public count from private requests.
 */
export function PublicProfile({ profile, ownerDraft = false, friendCount }) {
  const links = profile.socialLinks.filter((link) => !ownerDraft || link.visibility === 'public');
  return (
    <article className="stack" aria-label={profile.displayName + ' public profile'}>
      <Identity profile={profile} />
      {Number.isInteger(friendCount) && (
        <p>
          {friendCount} {friendCount === 1 ? 'friend' : 'friends'}
        </p>
      )}
      {profile.biography?.trim() && (
        <section className="panel stack">
          <h2>About {profile.displayName}</h2>
          <p>{profile.biography}</p>
        </section>
      )}
      {links.length > 0 && (
        <nav className="actions" aria-label="Public links">
          {links.map((link) => (
            <a key={link.url} href={link.url} rel="noreferrer noopener" target="_blank">
              {link.label || link.type}
            </a>
          ))}
        </nav>
      )}
    </article>
  );
}
