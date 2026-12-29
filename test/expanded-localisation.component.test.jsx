import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import ProfileWorkspace from '../src/components/ProfileWorkspace.jsx';
import { saveDiscoveryPreferences } from '../src/lib/discovery-preferences.mjs';
import { translateInterface } from '../src/lib/interface-text.mjs';

test('localised landmarks preserve focus targets, authored content and external destinations', () => {
  saveDiscoveryPreferences('ja', 'AU');
  const { container } = render(<>
    <nav data-interface-label="nav.primary" aria-label="Primary">
      <a href="/" data-interface-label="nav.home" aria-label="BigfootDS home">BigfootDS</a>
      <a href="https://github.com/BigfootDS">
        <span data-interface-key="contact.follow" data-network="GitHub">Follow BigfootDS on GitHub</span>
      </a>
    </nav>
    <iframe data-interface-title="news.video" title="Embedded YouTube video" />
    <div data-interface-label="missing" aria-label="Keep this name">Authored copy</div>
  </>);
  const home = screen.getByRole('link', { name: 'BigfootDS home' });
  home.focus();
  translateInterface(container);
  expect(screen.getByRole('navigation', { name: 'メインナビゲーション' }).lang).toBe('ja');
  expect(screen.getByRole('link', { name: 'BigfootDS ホーム' })).toBe(home);
  expect(document.activeElement).toBe(home);
  expect(screen.getByRole('link', { name: 'GitHubでBigfootDSをフォロー' }).href).toBe('https://github.com/BigfootDS');
  expect(screen.getByTitle('埋め込み YouTube 動画').lang).toBe('ja');
  expect(screen.getByText('Authored copy').getAttribute('aria-label')).toBe('Keep this name');
});

test('a missing discovery panel leaves neighbouring translations alone', () => {
  saveDiscoveryPreferences('fr', 'AU');
  const { container } = render(<>
    <details><summary data-interface-key="prefs.heading">Preferences</summary></details>
    <span data-interface-key="prefs.heading">Elsewhere</span>
  </>);
  translateInterface(container.querySelector('.news-discovery'));
  expect(screen.getByText('Preferences').lang).toBe('');
  translateInterface(container.querySelector('details'));
  expect(container.querySelector('summary').lang).toBe('fr');
  expect(screen.getByText('Elsewhere').lang).toBe('');
});

test('French profile labels leave user-authored biography unchanged', async () => {
  saveDiscoveryPreferences('fr', 'AU');
  const profile = { displayName: 'Player', biography: 'Private words stay intact', nameplate: 'My banner', socialLinks: [] };
  render(<ProfileWorkspace profile={profile} onSave={() => {}} />);
  const heading = await screen.findByRole('heading', { name: 'À propos de moi' });
  expect(heading.querySelector('[lang="fr"]')).toBeTruthy();
  expect(screen.getByText('Private words stay intact').getAttribute('lang')).toBe('');
  expect(await screen.findByRole('button', { name: 'Modifier le profil' })).toBeTruthy();
});
