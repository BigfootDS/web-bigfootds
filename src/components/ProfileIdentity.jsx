import { useAccountText } from './useAccountText.js';
/**
 * Keep the published profile text and initials. User-supplied image links are
 * editable owner data and must never trigger a third-party image request.
 */
export function Identity({ profile, size = 'large', onVisit }) {
  const { t, lang } = useAccountText();
  const name = profile.displayName || t('Your display name');
  const Wrapper = onVisit ? 'button' : 'div';
  return (
    <Wrapper lang={lang} className={'identity ' + size} onClick={onVisit}
      aria-label={onVisit ? t('Visit {name}’s profile', { name }) : undefined}>
      <span className="portrait" aria-hidden="true">{name.charAt(0)}</span>
      <span className="identity-text">
        <strong lang={profile.displayName ? '' : lang}>{name}{profile.tag && ' [' + profile.tag + ']'}</strong>
        {profile.nameplate && <span lang="">{profile.nameplate}</span>}
      </span>
    </Wrapper>
  );
}

/**
 * Public service results carry only public links. Owner drafts must instead
 * explicitly opt each link in. Never infer a public count from private requests.
 */
export function PublicProfile({ profile, ownerDraft = false, friendCount }) {
  const { t, lang } = useAccountText();
  const links = profile.socialLinks.filter((link) => !ownerDraft || link.visibility === 'public');
  return (
    <article lang={lang} className="stack" aria-label={t('{name} public profile', { name: profile.displayName })}>
      <Identity profile={profile} />
      {Number.isInteger(friendCount) && (
        <p>
          {t(friendCount === 1 ? '{count} friend' : '{count} friends', { count: friendCount })}
        </p>
      )}
      {profile.biography?.trim() && (
        <section className="panel stack">
          <h2>{t('About {name}', { name: profile.displayName })}</h2>
          <p lang="">{profile.biography}</p>
        </section>
      )}
      {links.length > 0 && (
        <nav className="actions" aria-label={t('Public links')}>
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
