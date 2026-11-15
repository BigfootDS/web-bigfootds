import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import StaffEventsWorkspace from '../src/components/StaffEventsWorkspace.jsx';
import { BROWSER_AUTH_SESSION_STORAGE_KEY } from '../src/lib/browser-auth-session.mjs';

const authBaseUrl = 'https://auth.bigfootds.dev';
const apiBaseUrl = 'https://liveopsconfig.bigfootds.dev';
const project = 'game-thebestestbeehive';
const key = 'festival';
const id = '11111111-1111-4111-8111-111111111111';
const presentation = { id: 'evt_0123456789abcdef0123456789abcdef', title: 'Festival', summary: 'Safe public copy.', tags: ['festival'] };
const summary = { id, projectId: project, configKey: key, configType: 'event_schedule', schemaVersion: 1, status: 'draft',
  startsAt: '2026-11-15T11:00:00.000Z', endsAt: '2026-11-15T12:00:00.000Z', createdAt: '2026-11-15T10:00:00.000Z',
  contentHash: 'a'.repeat(64), publicPresentation: presentation };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const pair = { accessToken: 'fake.access', refreshToken: 'fake.refresh' };

beforeEach(() => { window.history.replaceState(null, '', `/admin/live-ops/events/?project=${project}&key=${key}`); });

function signIn() { window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify(pair)); }
function mockFetch(service) {
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    if (url.origin === authBaseUrl) return json({ accessToken: pair.accessToken });
    return service(url, init);
  }));
}

test('hides authoring without a session, missing deployment configuration or rejected administrator access', async () => {
  mockFetch(() => { throw new Error('No service call expected without session.'); });
  const { unmount } = render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText('Staff access was denied. Sign in with an authorised administrator account.');
  expect(screen.queryByRole('button', { name: 'Validate and preview' })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  unmount();
  signIn();
  mockFetch(() => json({ error: { code: 'unauthorized', message: 'private staff detail' } }, 401));
  const denied = render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText('Staff access was denied. Sign in with an authorised administrator account.');
  expect(screen.queryByRole('button', { name: 'Validate and preview' })).toBeNull();
  expect(document.body.textContent).not.toContain('private staff detail');
  expect(fetch).toHaveBeenCalledTimes(4);
  denied.unmount();
  render(<StaffEventsWorkspace authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText('Staff Events are not configured in this deployment.');
  expect(screen.queryByLabelText('Status')).toBeNull();
});

test('unverified sessions clear credentials and show the established verification recovery without controls', async () => {
  signIn();
  vi.stubGlobal('fetch', vi.fn(async () => json({ code: 'email_verification_required', detail: 'private' }, 403)));
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText('Verify your email before continuing.');
  expect(screen.getByRole('link', { name: 'Verify email or request a new code' }).getAttribute('href')).toBe('/account/verify-email/');
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

test('requires successful advisory preview and explicit immutable confirmation, and invalidates preview after field changes', async () => {
  signIn();
  const mutations = [];
  mockFetch((url, init) => {
    if (init.method === 'GET') return json({ items: [] });
    const body = JSON.parse(init.body);
    mutations.push({ url, init, body });
    if (url.pathname.endsWith('/preview')) return json({ preview: { valid: true, advisory: true, evaluatedAt: '2026-11-15T10:00:00.000Z' } });
    return json({ revision: { ...summary, ...body, payload: body.payload, publicPresentation: undefined } }, 201);
  });
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByRole('heading', { name: 'New immutable Event candidate' });
  fireEvent.change(screen.getByLabelText('Starts at (UTC)'), { target: { value: summary.startsAt } });
  fireEvent.change(screen.getByLabelText('Ends at (UTC, required)'), { target: { value: summary.endsAt } });
  expect(screen.queryByRole('button', { name: 'Create immutable revision' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Advisory preview' });
  expect(screen.getByRole('button', { name: 'Create immutable revision' }).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Configuration payload (JSON, maximum 32 KiB)'), { target: { value: '{"weather":"sunny"}' } });
  expect(screen.queryByRole('heading', { name: 'Advisory preview' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Advisory preview' });
  fireEvent.click(screen.getByLabelText('I understand this creates an immutable revision and cannot cancel it before its end.'));
  fireEvent.click(screen.getByRole('button', { name: 'Create immutable revision' }));
  await screen.findByText('New immutable revision created. Refresh history before preparing another candidate.');
  expect(mutations).toHaveLength(3);
  expect(mutations[2].init.headers.get('accessToken')).toBe(pair.accessToken);
  expect(mutations[2].init.headers.get('refreshToken')).toBe(pair.refreshToken);
  expect(mutations[2].init.headers.has('Authorization')).toBe(false);
  expect(mutations[2].body.configType).toBe('event_schedule');
  expect(mutations[2].body.endsAt).toBe(summary.endsAt);
});

test('keeps candidate values after validation/conflict and refuses a non-finite UTC window locally', async () => {
  signIn();
  let previews = 0;
  mockFetch((_url, init) => {
    if (init.method === 'GET') return json({ items: [] });
    previews += 1;
    return json({ error: { code: 'conflict', message: 'private database detail' } }, 409);
  });
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByLabelText('Starts at (UTC)');
  fireEvent.change(screen.getByLabelText('Starts at (UTC)'), { target: { value: summary.startsAt } });
  fireEvent.change(screen.getByLabelText('Ends at (UTC, required)'), { target: { value: summary.startsAt } });
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByText(/Check the candidate: use canonical UTC/);
  expect(previews).toBe(0);
  fireEvent.change(screen.getByLabelText('Ends at (UTC, required)'), { target: { value: summary.endsAt } });
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByText(/This candidate conflicts with an existing revision/);
  expect(screen.getByLabelText('Starts at (UTC)').value).toBe(summary.startsAt);
  expect(screen.getByLabelText('Ends at (UTC, required)').value).toBe(summary.endsAt);
  expect(document.body.textContent).not.toContain('private database detail');
});

test('hides staff data and authoring controls when a service becomes unavailable', async () => {
  signIn();
  let unavailable = false;
  mockFetch(() => unavailable ? json({ error: { code: 'internal_error', message: 'private upstream' } }, 500) : json({ items: [summary] }));
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  const record = await screen.findByRole('button', { name: `draft · ${summary.createdAt} · ${id}` });
  unavailable = true;
  fireEvent.click(record);
  await screen.findByText('Staff Events are temporarily unavailable. Try loading the scope again.');
  expect(screen.queryByRole('button', { name: 'Validate and preview' })).toBeNull();
  expect(screen.queryByText('Festival')).toBeNull();
  expect(document.body.textContent).not.toContain('private upstream');
});

test('preserves an existing opaque Event identity and keeps legacy keys read-only without migration', async () => {
  signIn();
  mockFetch(() => json({ items: [summary] }));
  const { unmount } = render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByRole('heading', { name: 'New immutable Event candidate' });
  fireEvent.click(screen.getByLabelText('Include public presentation when active'));
  expect(screen.getByLabelText('Opaque Event ID').value).toBe(presentation.id);
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(true);
  unmount();
  mockFetch(() => json({ items: [{ ...summary, publicPresentation: { ...presentation, id: 'legacy-event' } }] }));
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText('This legacy Event key remains read-only because its public ID cannot be migrated automatically.');
  expect(screen.queryByRole('button', { name: 'Validate and preview' })).toBeNull();
});

test('copying an older private revision retains the key identity in both displayed and submitted public candidates', async () => {
  signIn();
  const privateId = '22222222-2222-4222-8222-222222222222';
  const { publicPresentation: omitted, ...privateSummary } = { ...summary, id: privateId };
  const submitted = [];
  mockFetch((url, init) => {
    if (url.pathname.endsWith(`/${privateId}`)) return json({ revision: { ...privateSummary, payload: { weather: 'private-copy' } } });
    if (init.method === 'GET') return json({ items: [summary, privateSummary] });
    const body = JSON.parse(init.body);
    submitted.push(body);
    if (url.pathname.endsWith('/preview')) return advisory(body);
    return json({ revision: { ...summary, ...body, id: '33333333-3333-4333-8333-333333333333' } }, 201);
  });
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  fireEvent.click(await screen.findByRole('button', { name: `draft · ${summary.createdAt} · ${privateId}` }));
  fireEvent.click(await screen.findByRole('button', { name: 'Copy into new candidate' }));
  fireEvent.click(screen.getByLabelText('Include public presentation when active'));
  expect(screen.getByLabelText('Opaque Event ID').value).toBe(presentation.id);
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(true);
  fireEvent.change(screen.getByLabelText('Public title'), { target: { value: 'Copied private revision' } });
  fireEvent.change(screen.getByLabelText('Public summary'), { target: { value: 'Explicit new public copy.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Advisory preview' });
  fireEvent.click(screen.getByLabelText('I understand this creates an immutable revision and cannot cancel it before its end.'));
  fireEvent.click(screen.getByRole('button', { name: 'Create immutable revision' }));
  await screen.findByText('New immutable revision created. Refresh history before preparing another candidate.');
  expect(submitted).toHaveLength(2);
  expect(submitted.map((body) => body.publicPresentation.id)).toEqual([presentation.id, presentation.id]);
});

test('first public creation immediately locks its accepted record identity for the next candidate', async () => {
  signIn();
  const submitted = [];
  mockFetch((url, init) => {
    if (init.method === 'GET') return json({ items: [] });
    const body = JSON.parse(init.body);
    submitted.push(body);
    return url.pathname.endsWith('/preview') ? advisory(body) : json({ revision: { ...summary, ...body } }, 201);
  });
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByRole('heading', { name: 'New immutable Event candidate' });
  fillPublicCandidate();
  const chosenId = screen.getByLabelText('Opaque Event ID').value;
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Advisory preview' });
  fireEvent.click(screen.getByLabelText('I understand this creates an immutable revision and cannot cancel it before its end.'));
  fireEvent.click(screen.getByRole('button', { name: 'Create immutable revision' }));
  await screen.findByText('New immutable revision created. Refresh history before preparing another candidate.');
  expect(screen.getByLabelText('Opaque Event ID').value).toBe(chosenId);
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Copy into new candidate' }));
  fireEvent.change(screen.getByLabelText('Configuration payload (JSON, maximum 32 KiB)'), { target: { value: '{"next":true}' } });
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Advisory preview' });
  expect(submitted.at(-1).publicPresentation.id).toBe(chosenId);
});

test('unseen older history blocks public authoring until an established identity is found and retained', async () => {
  signIn();
  const { publicPresentation: omitted, ...privateSummary } = { ...summary, id: '22222222-2222-4222-8222-222222222222', createdAt: '2026-11-15T11:00:00.000Z' };
  let previewBody;
  mockFetch((url, init) => {
    if (init.method === 'POST') {
      previewBody = JSON.parse(init.body);
      return advisory(previewBody);
    }
    const cursor = url.searchParams.get('cursor');
    if (!cursor) return json({ items: [privateSummary], nextCursor: 'older' });
    if (cursor === 'older') return json({ items: [summary], nextCursor: 'oldest' });
    return json({ items: [{ ...privateSummary, id: '33333333-3333-4333-8333-333333333333', createdAt: '2026-11-15T09:00:00.000Z' }] });
  });
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText(/Public Event identity is unresolved/);
  expect(screen.getByLabelText('Include public presentation when active').disabled).toBe(true);
  expect(screen.queryByRole('button', { name: 'Create immutable revision' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => expect(screen.getByLabelText('Include public presentation when active').disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull());
  fillPublicCandidate();
  expect(screen.getByLabelText('Opaque Event ID').value).toBe(presentation.id);
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Advisory preview' });
  expect(previewBody.publicPresentation.id).toBe(presentation.id);
});

test('exhausting private-only history permits a new Event ID and a selected public detail resolves unseen history', async () => {
  signIn();
  const { publicPresentation: omitted, ...privateSummary } = { ...summary, id: '22222222-2222-4222-8222-222222222222', createdAt: '2026-11-15T11:00:00.000Z' };
  mockFetch((url) => json({ items: [privateSummary], ...(url.searchParams.has('cursor') ? {} : { nextCursor: 'older' }) }));
  const { unmount } = render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByText(/Public Event identity is unresolved/);
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => expect(screen.getByLabelText('Include public presentation when active').disabled).toBe(false));
  fireEvent.click(screen.getByLabelText('Include public presentation when active'));
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(false);
  expect(screen.getByLabelText('Opaque Event ID').value).toMatch(/^evt_[a-f0-9]{32}$/);
  unmount();
  window.history.replaceState(null, '', `/admin/live-ops/events/?project=${project}&key=${key}&revision=${id}`);
  mockFetch((url) => url.pathname.endsWith(`/${id}`) ? json({ revision: { ...summary, payload: {} } }) : json({ items: [privateSummary], nextCursor: 'older' }));
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await screen.findByRole('heading', { name: 'Saved revision, read-only' });
  expect(screen.queryByText(/Public Event identity is unresolved/)).toBeNull();
  expect(screen.getByLabelText('Include public presentation when active').disabled).toBe(false);
  fireEvent.click(screen.getByLabelText('Include public presentation when active'));
  expect(screen.getByLabelText('Opaque Event ID').value).toBe(presentation.id);
  expect(screen.getByLabelText('Opaque Event ID').readOnly).toBe(true);
});

test('discards a delayed staff response after local sign-out and removes saved private JSON', async () => {
  signIn();
  let resolveDetail;
  mockFetch((url) => url.pathname.endsWith(`/${id}`) ? new Promise((resolve) => { resolveDetail = resolve; }) : json({ items: [summary] }));
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  const record = await screen.findByRole('button', { name: `draft · ${summary.createdAt} · ${id}` });
  fireEvent.click(record);
  await waitFor(() => expect(resolveDetail).toBeTypeOf('function'));
  fireEvent.click(screen.getByRole('button', { name: 'Sign out and clear staff data' }));
  await act(async () => resolveDetail(json({ revision: { ...summary, payload: { private: 'late-private-staff-payload' } } })));
  expect(document.body.textContent).not.toContain('late-private-staff-payload');
  expect(screen.queryByRole('heading', { name: 'Saved revision, read-only' })).toBeNull();
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
});

test('discards old project results when selection changes and loads bounded catalogue pages', async () => {
  signIn();
  window.history.replaceState(null, '', `/admin/live-ops/dashboard/?project=${project}`);
  let resolveOld;
  let count = 0;
  mockFetch((url) => {
    count += 1;
    if (count === 1) return new Promise((resolve) => { resolveOld = resolve; });
    return json({ items: [], ...(url.searchParams.has('cursor') ? {} : { nextCursor: 'next-page' }) });
  });
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} />);
  await waitFor(() => expect(resolveOld).toBeTypeOf('function'));
  fireEvent.change(screen.getByLabelText('Project ID'), { target: { value: 'other-project' } });
  fireEvent.click(screen.getByRole('button', { name: 'Load project' }));
  await screen.findByText('No configuration records found for this project.');
  await act(async () => resolveOld(json({ items: [{ projectId: project, configKey: key, latestRevision: { ...summary, publicPresentation: { ...presentation, title: 'Old private selection' } } }] })));
  expect(document.body.textContent).not.toContain('Old private selection');
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await screen.findByText('Next page loaded.');
  expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
});

test('cross-tab sign-out clears displayed data and a delayed Auth response cannot restore its token pair', async () => {
  signIn();
  let resolveAuth;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { resolveAuth = resolve; })));
  render(<StaffEventsWorkspace apiBaseUrl={apiBaseUrl} authBaseUrl={authBaseUrl} view="editor" />);
  await waitFor(() => expect(resolveAuth).toBeTypeOf('function'));
  window.localStorage.clear();
  fireEvent(window, new StorageEvent('storage', { key: BROWSER_AUTH_SESSION_STORAGE_KEY }));
  await act(async () => resolveAuth(json({ accessToken: 'fake.late' })));
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(screen.queryByRole('heading', { name: 'New immutable Event candidate' })).toBeNull();
});

function fillPublicCandidate() {
  fireEvent.change(screen.getByLabelText('Starts at (UTC)'), { target: { value: summary.startsAt } });
  fireEvent.change(screen.getByLabelText('Ends at (UTC, required)'), { target: { value: summary.endsAt } });
  fireEvent.click(screen.getByLabelText('Include public presentation when active'));
  fireEvent.change(screen.getByLabelText('Public title'), { target: { value: presentation.title } });
  fireEvent.change(screen.getByLabelText('Public summary'), { target: { value: presentation.summary } });
}

function advisory(body) {
  return json({ preview: { valid: true, advisory: true, evaluatedAt: '2026-11-15T10:00:00.000Z',
    ...(body.publicPresentation ? { publicEvent: { ...body.publicPresentation, projectId: project, startsAt: body.startsAt, endsAt: body.endsAt } } : {}) } });
}
