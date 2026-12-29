import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ProfileSocialApiError,
  createMsAccountsRequest,
  createMsUserRelationsRequest,
  createPublicProfileRequest,
  createRelationshipProfileRequest,
  readEditableProfile,
  readEditableProfileResponse,
  readFriendCodeResult,
  readRelationshipPage,
  readRelationshipSummary,
  readPublicProfile,
  readPublicProfileResponse,
  readPublicProfileServiceBaseUrl
} from '../src/lib/profile-social-api.mjs';

const accountsBaseUrl = 'https://accounts.bigfootds.dev/';
const session = { accessToken: 'access.token-1', refreshToken: 'refresh.token-1' };

test('requires a bare public profile-service origin', () => {
  assert.equal(readPublicProfileServiceBaseUrl(accountsBaseUrl), 'https://accounts.bigfootds.dev');
  assert.equal(readPublicProfileServiceBaseUrl('http://localhost:3031'), 'http://localhost:3031');
  assert.throws(() => readPublicProfileServiceBaseUrl('https://accounts.bigfootds.dev/profiles'), isConfigurationError);
  assert.throws(() => readPublicProfileServiceBaseUrl('http://accounts.bigfootds.dev'), isConfigurationError);
});

test('builds anonymous public profile lookups and pair-carrying MS-Accounts requests', () => {
  const publicRequest = createPublicProfileRequest({ apiBaseUrl: accountsBaseUrl, displayName: 'Alex Stormwood' });
  const ownerRequest = createMsAccountsRequest({
    apiBaseUrl: accountsBaseUrl,
    method: 'PATCH',
    pathname: '/profiles/me',
    session,
    body: { biography: 'BigfootDS tinkerer.' }
  });

  assert.equal(ownerRequest.init.redirect, 'error');
  assert.equal(publicRequest.url.href, 'https://accounts.bigfootds.dev/profiles/Alex%20Stormwood');
  assert.equal(publicRequest.init.credentials, 'omit');
  assert.equal(publicRequest.init.headers.accept, 'application/json; bds-view=2');
  assert.equal('accessToken' in publicRequest.init.headers, false);
  assert.equal(ownerRequest.init.headers.get('Authorization'), 'Bearer access.token-1');
  assert.equal(ownerRequest.init.headers.get('accessToken'), 'access.token-1');
  assert.equal(ownerRequest.init.headers.get('refreshToken'), 'refresh.token-1');
  assert.equal(ownerRequest.init.credentials, 'omit');
  assert.equal(ownerRequest.init.referrerPolicy, 'no-referrer');
});

test('accepts only the public-safe profile response shape', async () => {
  const profile = {
    biography: 'BigfootDS tinkerer.',
    createdAt: '2026-09-12T00:00:00.000Z',
    displayName: 'Alex',
    id: 'profile-id',
    nameplate: 'Founder',
    socialLinks: [{ label: 'BigfootDS', sortOrder: 1, type: 'website', url: 'https://bigfootds.dev/' }],
    tag: 'a1b2',
    updatedAt: '2026-09-12T00:00:00.000Z'
  };

  assert.deepEqual(readPublicProfile(profile), {
    biography: 'BigfootDS tinkerer.',
    displayName: 'Alex',
    id: 'profile-id',
    nameplate: 'Founder',
    socialLinks: [{ label: 'BigfootDS', sortOrder: 1, type: 'website', url: 'https://bigfootds.dev/' }],
    tag: 'a1b2'
  });
  await assert.rejects(readPublicProfileResponse(new Response('not found', { status: 404 })), isNotFoundError);
  assert.throws(() => readPublicProfile({ ...profile, authUserId: 'private' }), isInvalidResponseError);
});

test('selects only editable owner profile fields and preserves private link visibility', () => {
  assert.deepEqual(readEditableProfile({
    _id: 'internal-profile-id',
    authUserId: 'internal-auth-user-id',
    biography: 'BigfootDS tinkerer.',
    displayName: 'Alex',
    displayNameNormalised: 'alex',
    socialLinks: [{ sortOrder: 1, type: 'github', url: 'https://github.com/BigfootDS', visibility: 'private' }]
  }), {
    biography: 'BigfootDS tinkerer.',
    displayName: 'Alex',
    nameplate: '',
    profilePictureBackgroundUrl: '',
    profilePictureForegroundUrl: '',
    socialLinks: [{ sortOrder: 1, type: 'github', url: 'https://github.com/BigfootDS', visibility: 'private' }],
    tag: ''
  });
});

test('accepts a complete bounded cosmetic selection and rejects partial or duplicate badges', () => {
  const selection = { nameplateBackgroundId: 'blue', profilePictureId: null, badgeIds: ['hive', 'star'], titleId: 'keeper' };
  const owner = { displayName: 'River', ...selection };
  assert.deepEqual(readEditableProfile(owner).badgeIds, ['hive', 'star']);
  const publicProfile = { ...owner, biography: '', nameplate: '', tag: '', socialLinks: [] };
  assert.equal(readPublicProfile(publicProfile).titleId, 'keeper');
  assert.throws(() => readEditableProfile({ ...owner, badgeIds: ['hive', 'hive'] }), isInvalidResponseError);
  assert.throws(() => readEditableProfile({ ...owner, badgeIds: ['one', 'two', 'three', 'four'] }), isInvalidResponseError);
  assert.throws(() => readEditableProfile({ ...owner, titleId: undefined }), isInvalidResponseError);
  assert.throws(() => readPublicProfile({ ...publicProfile, badgeIds: ['other/profile'] }), isInvalidResponseError);
});

test('keeps an editable-profile conflict separate from a rejected session', async () => {
  await assert.rejects(
    readEditableProfileResponse(new Response(null, { status: 409 })),
    (error) => error instanceof ProfileSocialApiError && error.kind === 'conflict'
  );
});

test('uses MS-UserRelations documented pair headers without a client bearer header', () => {
  const request = createMsUserRelationsRequest({
    apiBaseUrl: 'https://userrelations.bigfootds.dev/',
    method: 'POST',
    pathname: '/api/v1/relationships/friend-requests',
    session,
    body: { targetAuthUserId: 'opaque-account-id' }
  });

  assert.equal(request.init.headers.get('accessToken'), session.accessToken);
  assert.equal(request.init.headers.get('refreshToken'), session.refreshToken);
  assert.equal(request.init.headers.get('Authorization'), null);
  assert.equal(request.init.credentials, 'omit');
});

test('accepts bounded opaque relationship data without profile fields', () => {
  assert.deepEqual(readRelationshipSummary({
    activeBlockCount: 1,
    incomingPendingCount: 3,
    outgoingPendingCount: 4,
    visibleFriendCount: 2
  }), {
    activeBlockCount: 1,
    incomingPendingCount: 3,
    outgoingPendingCount: 4,
    visibleFriendCount: 2
  });
  assert.deepEqual(readRelationshipPage({ hasMore: false, items: [{ friendAuthUserId: 'opaque-user' }], nextCursor: null }, 'friendAuthUserId'), [{ id: 'opaque-user' }]);
  assert.throws(() => readRelationshipPage({ hasMore: false, items: [{ displayName: 'not allowed' }], nextCursor: null }, 'friendAuthUserId'), isInvalidResponseError);
});

function isConfigurationError(error) {
  return error instanceof ProfileSocialApiError && error.kind === 'configuration';
}

function isInvalidResponseError(error) {
  return error instanceof ProfileSocialApiError && error.kind === 'invalid-response';
}

function isNotFoundError(error) {
  return error instanceof ProfileSocialApiError && error.kind === 'not-found';
}

test('only sends a bounded relationship identifier to the anonymous public profile route', () => {
  const lookup = id => createRelationshipProfileRequest({ apiBaseUrl: accountsBaseUrl, id });
  for (const id of ['', '..', '.', 'a/b', 'a?name', 'a#b', 'a'.repeat(129), null]) {
    assert.throws(() => lookup(id), error => error.kind === 'validation');
  }
  const { url, init } = lookup('friend-1');
  assert.equal(url.href, 'https://accounts.bigfootds.dev/profiles/by-auth-user/friend-1');
  assert.equal(init.credentials, 'omit');
  assert.equal(init.redirect, 'error');
  assert.deepEqual(init.headers, { accept: 'application/json; bds-view=2' });
});

test('accepts codes only in the authenticated redemption POST and disallows redirects', () => {
  const path = '/api/v1/relationships/friend-code';
  const redeem = path + '/requests';
  const code = 'ABcdEFghIJklMNopQRstUV-_';
  const build = (method, pathname, body) => createMsUserRelationsRequest({
    apiBaseUrl: 'http://localhost:3051', session, method, pathname, body
  });
  const { url, init } = build('POST', redeem, { code });
  assert.equal(url.href, 'http://localhost:3051' + redeem);
  assert.equal(init.body, JSON.stringify({ code }));
  assert.equal(init.headers.get('content-type'), 'application/json');
  assert.equal(init.headers.get('accessToken'), session.accessToken);
  assert.equal(init.headers.get('refreshToken'), session.refreshToken);
  assert.equal(init.headers.get('Authorization'), null);
  assert.equal(init.redirect, 'error');
  assert.equal(init.referrerPolicy, 'no-referrer');
  assert.equal(init.credentials, 'omit');
  assert.equal(init.cache, 'no-store');
  assert.equal(build('POST', path, {}).init.body, '{}');
  for (const method of ['GET', 'DELETE']) assert.equal(build(method, path).init.body, undefined);
  for (const args of [
    ['GET', redeem], ['DELETE', redeem], ['GET', path, { code }], ['POST', path, { code }],
    ['POST', redeem, { code, targetAuthUserId: 'extra' }], ['POST', redeem, { code: code + '1' }],
    ['POST', redeem, { code: code.slice(1) }], ['POST', redeem, { code: 'a'.repeat(23) + '/' }],
    ['POST', redeem + '?code=' + code], ['GET', path + '/' + code], ['DELETE', '/api/v1/relationships/friends/..']
  ]) assert.throws(() => build(...args), { kind: 'validation' });
});

test('rejects malformed issuance, failed revocation and identity or code disclosure', () => {
  const path = '/api/v1/relationships/friend-code';
  const code = 'ABcdEFghIJklMNopQRstUV-_';
  for (const args of [
    ['GET', path, { active: 'false' }], ['GET', path, { active: true, code }],
    ['POST', path, { code: 'invalid' }], ['POST', path, { code, authUserId: 'extra' }],
    ['DELETE', path, { active: true }], ['POST', path + '/requests', { changed: true, code }],
    ['POST', path + '/requests', { changed: 'true' }], ['POST', path, null]
  ]) assert.throws(() => readFriendCodeResult(...args), isInvalidResponseError);
});

test('rejects invalid relationship IDs before profile lookup or command selection', () => {
  const page = id => ({ hasMore: false, items: [{ friendAuthUserId: id }], nextCursor: null });
  for (const id of ['.', '..', '', 'a/b', 'a?foo', 'x'.repeat(129), null, 4]) {
    assert.throws(() => readRelationshipPage(page(id), 'friendAuthUserId'), isInvalidResponseError);
  }
  const id = 'x'.repeat(128);
  assert.deepEqual(readRelationshipPage(page(id), 'friendAuthUserId'), [{ id }]);
});
