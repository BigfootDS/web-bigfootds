import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import FriendsView from '../src/components/FriendsView.jsx';
import NewsImageGallery from '../src/components/NewsImageGallery.jsx';
import ProfileDiscovery from '../src/components/ProfileDiscovery.jsx';
import { PublicProfile } from '../src/components/ProfileIdentity.jsx';
import { saveDiscoveryPreferences } from '../src/lib/discovery-preferences.mjs';

test('a French block confirmation still sends the original action and account ID', () => {
  saveDiscoveryPreferences('fr', 'CA');
  const onCommand = vi.fn();
  const data = {
    friends: [], incoming: [], outgoing: [], blocks: [],
    summary: { visibleFriendCount: 0, incomingPendingCount: 0, outgoingPendingCount: 0, activeBlockCount: 0 }
  };
  render(<FriendsView data={data} onCommand={onCommand} />);
  fireEvent.click(screen.getByText('Utiliser un identifiant de compte partagé'));
  fireEvent.change(screen.getByLabelText('Identifiant de compte'), { target: { value: 'Friends' } });
  const option = screen.getByRole('option', { name: 'Bloquer' });
  expect(option.value).toBe('Block');
  fireEvent.change(screen.getByLabelText('Action'), { target: { value: option.value } });
  fireEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(onCommand).not.toHaveBeenCalled();
  const dialog = screen.getByRole('dialog', { name: 'Bloquer ce joueur ?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Bloquer' }));
  expect(onCommand).toHaveBeenCalledWith('Block', 'Friends');
});

test('accepting an invitation translates the button while retaining the original command and sender', () => {
  saveDiscoveryPreferences('fr', 'CA');
  const onCommand = vi.fn(() => false);
  const data = {
    friends: [], incoming: [{ id: 'Accept' }], outgoing: [], blocks: [],
    summary: { visibleFriendCount: 0, incomingPendingCount: 1, outgoingPendingCount: 0, activeBlockCount: 0 }
  };
  render(<FriendsView data={data} onCommand={onCommand} />);
  fireEvent.click(screen.getByRole('button', { name: 'Demandes reçues 1' }));
  expect(screen.getByText('Accept').tagName).toBe('CODE');
  fireEvent.click(screen.getByRole('button', { name: 'Accepter' }));
  expect(onCommand).toHaveBeenCalledWith('Accept', 'Accept');
});

test('translated profiles keep authored words and placeholder-like names unchanged', () => {
  saveDiscoveryPreferences('fr-CA', 'US');
  render(<PublicProfile profile={{ displayName: 'Search {name}', biography: 'Friends', socialLinks: [] }} friendCount={2} />);
  expect(screen.getByRole('article', { name: 'Profil public de Search {name}' }).lang).toBe('fr');
  expect(screen.getByText('À propos de Search {name}')).toBeTruthy();
  expect(screen.getByText('Friends').getAttribute('lang')).toBe('');
  expect(screen.getByText('2 amis')).toBeTruthy();
});

test('a language without an account catalogue labels the English fallback accurately', () => {
  saveDiscoveryPreferences('pl-PL', 'PL');
  render(<PublicProfile profile={{ displayName: 'River', biography: 'Friends', socialLinks: [] }} />);
  expect(screen.getByRole('article', { name: 'River public profile' }).lang).toBe('en-AU');
  expect(screen.getByText('About River')).toBeTruthy();
});

test('the pre-rendered profile search remains English and hydrates in the saved language', async () => {
  saveDiscoveryPreferences('fr', '');
  const element = <ProfileDiscovery sample={[]} />;
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = renderToString(element);
  const heading = within(container).getByRole('heading', { name: 'Find players' });
  render(element, { container, hydrate: true });
  expect(await within(container).findByRole('heading', { name: 'Trouver des joueurs' })).toBe(heading);
});

test('the Japanese gallery can put the total before the current image without translating captions', () => {
  saveDiscoveryPreferences('ja', '');
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  render(<NewsImageGallery layout="carousel" images={[
    { src: '/one.png', alt: 'First', caption: 'Friends' }, { src: '/two.png', alt: 'Second' }
  ]} />);
  expect(screen.getByText('Friends')).toBeTruthy();
  expect(screen.getByText('2枚中1枚目')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '次へ' }));
  expect(screen.getByText('2枚中2枚目')).toBeTruthy();
});
