import { useState } from 'react';
import ProfileWorkspace from './ProfileWorkspace.jsx';
import ProfileDiscovery from './ProfileDiscovery.jsx';
import FriendsView from './FriendsView.jsx';
import { backgrounds, pictures } from './ProfileIdentity.jsx';

function player(displayName, foreground = pictures.Bee, background = backgrounds['Blue hills']) {
  return {
    displayName,
    profilePictureForegroundUrl: foreground,
    profilePictureBackgroundUrl: background,
    nameplate: 'Orchard keeper',
    biography: '',
    socialLinks: [],
    tag: ''
  };
}
const river = { ...player('River'), biography: 'I grow orchards, collect bees and play co-op games.' };
const ash = player('Ash', pictures.Sunrise, backgrounds.Dusk);
const jules = player('Jules', pictures.River, backgrounds.Lagoon);
const initialLists = {
  friends: [ash, player('Sam', pictures.River)],
  incoming: [jules],
  outgoing: [player('Quinn')],
  blocks: [player('Casey')]
};

/** Development only. All changes disappear on refresh. Never read credentials or contact a service. */
export default function AccountPreview() {
  const [view, setView] = useState('owner');
  const [profile, setProfile] = useState(river);
  const [lists, setLists] = useState(initialLists);
  const [issued, setIssued] = useState(false);
  const [devices, setDevices] = useState([
    { id: 'here', name: 'Chrome on Windows', current: true },
    { id: 'phone', name: 'Safari on iPhone', lastActive: '2026-12-12T08:34:00Z' }
  ]);

  function update(action, name) {
    setLists((previous) => {
      const next = { ...previous };
      const source = { Remove: 'friends', 'Cancel request': 'outgoing', Unblock: 'blocks' }[action] || 'incoming';
      next[source] = previous[source].filter((member) => member.displayName !== name);
      const destination = { Accept: 'friends', Block: 'blocks' }[action];
      if (destination)
        next[destination] = [...previous[destination], previous[source].find((member) => member.displayName === name)];
      return next;
    });
  }

  const data = {
    summary: {
      visibleFriendCount: lists.friends.length,
      incomingPendingCount: lists.incoming.length,
      outgoingPendingCount: lists.outgoing.length,
      activeBlockCount: lists.blocks.length
    }
  };
  for (const [key, members] of Object.entries(lists)) {
    data[key] = members.map((member) => ({ id: member.displayName, profile: member }));
  }
  const codes = {
    active: issued,
    issue() {
      setIssued(true);
      return 'SAMPLE' + crypto.randomUUID().replaceAll('-', '').slice(0, 18).toUpperCase();
    },
    revoke() {
      setIssued(false);
    },
    send(value) {
      if (value !== 'SAMPLEFRIEND000000000001' || lists.outgoing.some((member) => member.displayName === 'Sky'))
        throw new Error();
      setLists({ ...lists, outgoing: [...lists.outgoing, player('Sky', pictures.Sunrise)] });
    }
  };
  const publicOwner = { ...profile, socialLinks: profile.socialLinks.filter((link) => link.visibility === 'public') };
  const exit = () => setView('exit');
  const search = () => setView('search');
  return (
    <>
      <aside className="preview-note stack">
        <div className="section-heading">
          <strong>Local preview · Fictional account · Refresh to reset</strong>
          <a href="/account/">Exit preview</a>
        </div>
        {view === 'owner' && (
          <div>
            <button onClick={() => setView('new')}>Try profile setup</button>
          </div>
        )}
        {view === 'search' && <p>Try {profile.displayName}, Ash or Jules.</p>}
        {view === 'friends' && (
          <p>
            Try the sample code <code>SAMPLEFRIEND000000000001</code>.
          </p>
        )}
        {['friends', 'search', 'new'].includes(view) && (
          <div>
            <button onClick={() => setView('owner')}>My profile</button>
          </div>
        )}
      </aside>
      {view === 'exit' && <h1>Signed out of the preview</h1>}
      {view === 'friends' && <FriendsView data={data} onCommand={update} codes={codes} onSearch={search} />}
      {view === 'search' && <ProfileDiscovery sample={[publicOwner, ash, jules]} />}
      {['owner', 'new'].includes(view) && (
        <ProfileWorkspace
          key={view}
          onCancelSetup={view === 'new' ? () => setView('owner') : undefined}
          sessionControls={{
            sessions: devices,
            onSignOut: exit,
            onRevoke: (id) =>
              id === 'all'
                ? exit()
                : setDevices(devices.filter((device) => device.current || (id !== 'others' && device.id !== id)))
          }}
          profile={view === 'new' ? undefined : profile}
          friendCount={lists.friends.length}
          onSave={(draft) => {
            setProfile(draft);
            setView('owner');
          }}
          onFriends={() => setView('friends')}
          onSearch={search}
        />
      )}
    </>
  );
}
