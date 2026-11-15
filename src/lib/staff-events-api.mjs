import {
  BROWSER_AUTH_SESSION_STORAGE_KEY,
  readStoredBrowserAuthSession,
  verifyStoredBrowserAuthSession
} from './browser-auth-session.mjs';

const identifier = /^[a-z][a-z0-9._-]{0,79}$/;
const revisionId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const eventId = /^evt_[a-f0-9]{32}$/;
const token = /^[A-Za-z0-9._~-]{1,8192}$/;
const statuses = new Set(['draft', 'published', 'scheduled', 'archived']);
const types = new Set(['event_schedule', 'content_set', 'reward_schedule', 'shop_rotation']);
const summaryKeys = ['id', 'projectId', 'configType', 'configKey', 'schemaVersion', 'status', 'startsAt', 'endsAt', 'publicPresentation', 'contentHash', 'createdAt', 'createdByAuthUserId'];

/** Safe local categories deliberately retain no request, credential or upstream text. */
export class StaffEventsApiError extends Error {
  constructor(kind) {
    super('The staff Event request could not be completed.');
    this.kind = kind;
  }
}

/** Accepts only a bare deployment origin, with HTTP reserved for loopback development. */
export function readStaffEventsOrigin(value) {
  let url;
  try { url = new URL(value); } catch { throw new StaffEventsApiError('configuration'); }
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new StaffEventsApiError('configuration');
  }
  return url.origin;
}

/** Reads non-secret selection only; duplicate, unknown and out-of-scope URL fields are rejected. */
export function readStaffEventSelection(search) {
  const parameters = new URLSearchParams(search);
  for (const key of parameters.keys()) {
    if (!['project', 'key', 'revision'].includes(key) || parameters.getAll(key).length !== 1) throw new StaffEventsApiError('validation');
  }
  const projectId = parameters.get('project') ?? '';
  const configKey = parameters.get('key') ?? '';
  const id = parameters.get('revision') ?? '';
  if ((projectId && !identifier.test(projectId)) || (configKey && (!projectId || !identifier.test(configKey)))
    || (id && (!configKey || !revisionId.test(id)))) throw new StaffEventsApiError('validation');
  return { projectId, configKey, revisionId: id };
}

/** Builds a fixed static shell URL; staff payloads and credentials never enter its query. */
export function staffEventHref({ projectId, configKey, revisionId: id }) {
  const parameters = new URLSearchParams({ project: readIdentifier(projectId) });
  if (configKey) parameters.set('key', readIdentifier(configKey));
  if (id) parameters.set('revision', readRevisionId(id));
  return `/admin/live-ops/events/?${parameters}`;
}

/**
 * Constructs only the reviewed LiveOps routes. Its access/refresh headers are
 * distinct from MS-News' bearer transport; no browser service token is accepted.
 */
export function createStaffEventsRequest({ apiBaseUrl, operation, projectId, configKey, id, cursor, body, session, signal }) {
  const base = `/api/v1/projects/${readIdentifier(projectId)}/configs`;
  const keyPath = operation === 'catalogue' ? base : `${base}/${readIdentifier(configKey)}`;
  const routes = {
    catalogue: { path: base, method: 'GET' },
    history: { path: `${keyPath}/revisions`, method: 'GET' },
    detail: { path: `${keyPath}/revisions/${operation === 'detail' ? readRevisionId(id) : ''}`, method: 'GET' },
    preview: { path: `${keyPath}/preview`, method: 'POST' },
    create: { path: `${keyPath}/revisions`, method: 'POST' }
  };
  const route = routes[operation];
  if (!route) throw new StaffEventsApiError('validation');
  const writing = operation === 'preview' || operation === 'create';
  if (writing ? !isRecord(body) : body !== undefined) throw new StaffEventsApiError('validation');
  if (!isRecord(session) || typeof session.accessToken !== 'string' || typeof session.refreshToken !== 'string'
    || !token.test(session.accessToken) || !token.test(session.refreshToken)) throw new StaffEventsApiError('rejected');
  const url = new URL(route.path, readStaffEventsOrigin(apiBaseUrl));
  if (operation === 'catalogue' || operation === 'history') {
    url.searchParams.set('limit', '20');
    if (cursor !== undefined) {
      if (typeof cursor !== 'string' || cursor.length < 1 || cursor.length > 512 || /[\s\x00-\x1f]/u.test(cursor)) throw new StaffEventsApiError('validation');
      url.searchParams.set('cursor', cursor);
    }
  } else if (cursor !== undefined) throw new StaffEventsApiError('validation');
  return { url, init: {
    method: route.method,
    headers: new Headers({ accept: 'application/json', accessToken: session.accessToken, refreshToken: session.refreshToken,
      ...(writing ? { 'content-type': 'application/json' } : {}) }),
    ...(writing ? { body: JSON.stringify(body) } : {}),
    cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal
  } };
}

/**
 * Verifies before every staff request and retries a denial once. A guarded
 * storage boundary prevents a delayed verification response restoring a pair
 * after local sign-out or overwriting a newer sign-in. Callers invalidate
 * `isCurrent` on unmount/selection change and must discard stale results.
 */
export async function requestStaffEvents({ authBaseUrl, storage, isCurrent = () => true, fetchImpl = fetch, ...input }) {
  let expected = storage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY);
  const ensureCurrent = () => {
    if (!isCurrent() || storage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY) !== expected) throw new StaffEventsApiError('stale');
  };
  const guardedStorage = {
    getItem(key) { ensureCurrent(); return storage.getItem(key); },
    setItem(key, value) { ensureCurrent(); storage.setItem(key, value); expected = value; },
    removeItem(key) { ensureCurrent(); storage.removeItem(key); expected = null; }
  };
  async function verify() {
    ensureCurrent();
    try {
      const session = await verifyStoredBrowserAuthSession({ apiBaseUrl: authBaseUrl, storage: guardedStorage, fetchImpl });
      ensureCurrent();
      if (!session) throw new StaffEventsApiError('rejected');
      return session;
    } catch (error) {
      ensureCurrent();
      throw error;
    }
  }
  let session = await verify();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    ensureCurrent();
    const request = createStaffEventsRequest({ ...input, session });
    let response;
    try { response = await fetchImpl(request.url, request.init); }
    catch { ensureCurrent(); throw new StaffEventsApiError('unavailable'); }
    ensureCurrent();
    if (attempt === 0 && (response.status === 401 || response.status === 403)) session = await verify();
    else return response;
  }
}

/** Parses a bounded catalogue/history page without accepting unexpected staff or token fields. */
export async function readStaffEventsPage(response, { projectId, configKey } = {}) {
  const body = await readResponse(response);
  exact(body, ['items', 'nextCursor'], ['items']);
  if (!Array.isArray(body.items) || body.items.length > 50) invalidResponse();
  if (body.nextCursor !== undefined && (typeof body.nextCursor !== 'string' || body.nextCursor.length < 1 || body.nextCursor.length > 512)) invalidResponse();
  const items = body.items.map((item) => {
    if (configKey !== undefined) return readSummary(item, { projectId, configKey });
    exact(item, ['projectId', 'configKey', 'latestRevision']);
    const latestRevision = readSummary(item.latestRevision, { projectId, configKey: item.configKey });
    if (item.projectId !== projectId || item.configKey !== latestRevision.configKey) invalidResponse();
    return { projectId: item.projectId, configKey: item.configKey, latestRevision };
  });
  const identities = items.map((item) => configKey !== undefined ? item.id : item.configKey);
  if (new Set(identities).size !== identities.length) invalidResponse();
  return { items, ...(body.nextCursor === undefined ? {} : { nextCursor: body.nextCursor }) };
}

/** Reads only a revision in the exact requested project/key/ID scope. */
export async function readStaffEventRevision(response, scope) {
  const body = await readResponse(response);
  exact(body, ['revision']);
  const revision = body.revision;
  exact(revision, [...summaryKeys, 'payload'], ['id', 'projectId', 'configType', 'configKey', 'schemaVersion', 'status', 'startsAt', 'contentHash', 'createdAt', 'payload']);
  const { payload, ...summary } = revision;
  const safe = readSummary(summary, scope);
  validatePayload(payload, 'invalid-response');
  if (scope.id && safe.id !== scope.id) invalidResponse();
  return { ...safe, payload };
}

/** Keeps advisory preview copy separate from publication state and rejects widened DTOs. */
export async function readStaffEventPreview(response, { projectId, candidate }) {
  const body = await readResponse(response);
  exact(body, ['preview']);
  exact(body.preview, ['valid', 'advisory', 'evaluatedAt', 'publicEvent'], ['valid', 'advisory', 'evaluatedAt']);
  if (body.preview.valid !== true || body.preview.advisory !== true) invalidResponse();
  readTimestamp(body.preview.evaluatedAt, 'invalid-response');
  const projected = body.preview.publicEvent;
  if (candidate.publicPresentation === undefined ? projected !== undefined : projected === undefined) invalidResponse();
  if (projected !== undefined) {
    exact(projected, ['id', 'projectId', 'title', 'summary', 'tags', 'startsAt', 'endsAt'], ['id', 'projectId', 'title', 'summary', 'tags', 'startsAt']);
    const expected = { ...candidate.publicPresentation, projectId, startsAt: candidate.startsAt, ...(candidate.endsAt === undefined ? {} : { endsAt: candidate.endsAt }) };
    for (const key of Object.keys(expected)) if (JSON.stringify(projected[key]) !== JSON.stringify(expected[key])) invalidResponse();
    if (projected.endsAt !== expected.endsAt) invalidResponse();
  }
  return body.preview;
}

/**
 * Builds an immutable Event candidate from transient form values. UI candidates
 * always have a finite UTC end, even though the existing service also accepts
 * open-ended revisions. `now` is injectable for exact boundary tests.
 */
export function createStaffEventCandidate(form, now = new Date()) {
  if (!['draft', 'scheduled', 'published'].includes(form.status)) throw new StaffEventsApiError('validation');
  const startsAt = readTimestamp(form.startsAt, 'validation');
  const endsAt = readTimestamp(form.endsAt, 'validation');
  if (endsAt <= startsAt || (form.status === 'scheduled' && new Date(startsAt) <= now)
    || (form.status === 'published' && (new Date(startsAt) > now || new Date(endsAt) <= now))) throw new StaffEventsApiError('validation');
  if (!Number.isSafeInteger(Number(form.schemaVersion)) || Number(form.schemaVersion) < 1) throw new StaffEventsApiError('validation');
  let payload;
  try { payload = JSON.parse(form.payload); } catch { throw new StaffEventsApiError('validation'); }
  validatePayload(payload, 'validation');
  const candidate = { configType: 'event_schedule', schemaVersion: Number(form.schemaVersion), status: form.status, startsAt, endsAt, payload };
  if (form.publicVisible) {
    if (!eventId.test(form.eventId) || typeof form.title !== 'string' || typeof form.summary !== 'string') throw new StaffEventsApiError('validation');
    const publicPresentation = { id: form.eventId, title: form.title.trim(), summary: form.summary.trim(),
      tags: form.tags.trim() === '' ? [] : form.tags.split(',').map((tag) => tag.trim()) };
    readPresentation(publicPresentation, 'validation');
    candidate.publicPresentation = publicPresentation;
  }
  return candidate;
}

/** Legacy identities cannot be migrated by copying into a new immutable revision. */
export function canCopyStaffEvent(revision) {
  return revision.configType === 'event_schedule' && (revision.publicPresentation === undefined || eventId.test(revision.publicPresentation.id));
}

/** Uses browser cryptographic randomness; the backend still decides global identity ownership. */
export function generateStaffEventId(cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  cryptoImpl.getRandomValues(bytes);
  return `evt_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** Allows UI checks without retaining the raw stored serialisation in component state. */
export function hasStaffBrowserSession(storage) {
  return readStoredBrowserAuthSession(storage) !== undefined;
}

function readSummary(value, { projectId, configKey }) {
  exact(value, summaryKeys, ['id', 'projectId', 'configType', 'configKey', 'schemaVersion', 'status', 'startsAt', 'contentHash', 'createdAt']);
  if (!revisionId.test(value.id) || value.projectId !== projectId || value.configKey !== configKey || !identifier.test(value.configKey)
    || !types.has(value.configType) || !statuses.has(value.status) || !Number.isSafeInteger(value.schemaVersion) || value.schemaVersion < 1
    || typeof value.contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.contentHash)
    || (value.createdByAuthUserId !== undefined && (typeof value.createdByAuthUserId !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(value.createdByAuthUserId)))) invalidResponse();
  readTimestamp(value.startsAt, 'invalid-response');
  readTimestamp(value.createdAt, 'invalid-response');
  if (value.endsAt !== undefined && readTimestamp(value.endsAt, 'invalid-response') <= value.startsAt) invalidResponse();
  if (value.publicPresentation !== undefined) readPresentation(value.publicPresentation, 'invalid-response', true);
  return value;
}

function readPresentation(value, failure, allowLegacy = false) {
  if (!isRecord(value) || Object.keys(value).some((key) => !['id', 'title', 'summary', 'tags'].includes(key))
    || typeof value.id !== 'string' || !(allowLegacy ? identifier : eventId).test(value.id)
    || typeof value.title !== 'string' || value.title !== value.title.trim() || value.title.length < 1 || value.title.length > 160
    || typeof value.summary !== 'string' || value.summary !== value.summary.trim() || value.summary.length < 1 || value.summary.length > 600
    || !Array.isArray(value.tags) || value.tags.length > 12 || value.tags.some((tag) => typeof tag !== 'string' || !identifier.test(tag))
    || new Set(value.tags).size !== value.tags.length) throw new StaffEventsApiError(failure);
}

function validatePayload(value, failure, depth = 0) {
  if (depth > 12) throw new StaffEventsApiError(failure);
  if (value === null || typeof value === 'string' || typeof value === 'boolean') { }
  else if (typeof value === 'number') { if (!Number.isFinite(value)) throw new StaffEventsApiError(failure); }
  else if (Array.isArray(value)) value.forEach((item) => validatePayload(item, failure, depth + 1));
  else if (isRecord(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    for (const [key, item] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new StaffEventsApiError(failure);
      validatePayload(item, failure, depth + 1);
    }
  } else throw new StaffEventsApiError(failure);
  if (depth === 0 && new TextEncoder().encode(JSON.stringify(value)).byteLength > 32768) throw new StaffEventsApiError(failure);
}

async function readResponse(response) {
  if (!response.ok) {
    const kind = ({ 400: 'validation', 401: 'rejected', 403: 'rejected', 404: 'not-found', 409: 'conflict' })[response.status] ?? 'unavailable';
    throw new StaffEventsApiError(kind);
  }
  try { return await response.json(); } catch { invalidResponse(); }
}

function readIdentifier(value) {
  if (typeof value !== 'string' || !identifier.test(value)) throw new StaffEventsApiError('validation');
  return value;
}

function readRevisionId(value) {
  if (typeof value !== 'string' || !revisionId.test(value)) throw new StaffEventsApiError('validation');
  return value;
}

function readTimestamp(value, failure) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    || Number.isNaN(new Date(value).getTime()) || new Date(value).toISOString() !== value) throw new StaffEventsApiError(failure);
  return value;
}

function exact(value, allowed, required = allowed) {
  if (!isRecord(value) || Object.keys(value).some((key) => !allowed.includes(key)) || required.some((key) => !(key in value))) invalidResponse();
}

function invalidResponse() { throw new StaffEventsApiError('invalid-response'); }
function isRecord(value) { return typeof value === 'object' && value !== null && !Array.isArray(value); }
