import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import StaffNewsComposer, { StaffNewsRichEditor } from '../src/components/StaffNewsComposer.jsx';
import StaffNewsDashboard from '../src/components/StaffNewsDashboard.jsx';
import { StaffNewsDocumentPreview } from '../src/components/StaffNewsDocumentPreview.jsx';
import { BROWSER_AUTH_SESSION_STORAGE_KEY } from '../src/lib/browser-auth-session.mjs';
import { createLocalNewsEditorDemo, createLocalNewsEditorDemoAssets } from '../src/lib/news-editor-local-demo.mjs';
import { createRichNewsDocumentFromTiptap, createTiptapNewsDocument } from '../src/lib/news-editor-document.mjs';

const authBaseUrl = 'https://auth.bigfootds.dev';
const newsBaseUrl = 'https://news.bigfootds.dev';
const revision = 'c1111111-1111-4111-a111-111111111111';
const nextRevision = 'c2222222-2222-4222-a222-222222222222';

test('renews once after a rejected staff list request without embedding editorial data in the page', async () => {
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial',
    refreshToken: 'refresh.current'
  }));
  const calls = [];
  let newsRequestCount = 0;
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    calls.push({ init, url });
    if (url.origin === authBaseUrl) return json({ accessToken: `access.renewed-${calls.length}` });
    newsRequestCount += 1;
    if (newsRequestCount === 1) return new Response(null, { status: 401 });
    return json({
      pagination: { nextCursor: null },
      results: [{
        category: 'announcement',
        id: '0123456789abcdef01234567',
        locale: 'en-AU',
        projectId: 'website',
        publishAt: '2026-09-12T03:00:00.000Z',
        status: 'draft',
        summary: 'Safe staff summary.',
        tags: ['release'],
        title: 'Safe staff title',
        unpublishAt: null,
        updatedAt: '2026-09-12T03:00:00.000Z'
      }]
    });
  }));

  render(<StaffNewsDashboard apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByRole('link', { name: 'Safe staff title' });
  await waitFor(() => expect(newsRequestCount).toBe(2));
  const serviceCalls = calls.filter(({ url }) => url.origin === newsBaseUrl);
  expect(serviceCalls).toHaveLength(2);
  expect(serviceCalls[0].init.headers.get('Authorization')).toBe('Bearer access.renewed-1');
  expect(serviceCalls[1].init.headers.get('Authorization')).toBe('Bearer access.renewed-3');
  expect(serviceCalls[1].init.headers.get('refreshToken')).toBe('refresh.current');
  expect(screen.queryByText('private-staff-audit-data')).toBeNull();
});

test('does not render a new-draft editor when no stored staff session exists', async () => {
  window.localStorage.clear();

  render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByText('Your staff sign-in has ended. Please sign in again.');
  expect(screen.queryByRole('heading', { name: 'New News draft' })).toBeNull();
  expect(screen.queryByLabelText('Article')).toBeNull();
});

test('renders the new-draft composer only after MS-Auth verifies the stored session', async () => {
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial',
    refreshToken: 'refresh.current'
  }));
  vi.stubGlobal('fetch', vi.fn(async (input) => {
    const url = new URL(input);
    if (url.origin !== authBaseUrl) throw new Error('New drafts must not fetch an editorial record.');
    return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
  }));

  render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByRole('heading', { name: 'New News draft' });
  expect(screen.getByRole('button', { name: 'Save draft' })).toBeTruthy();
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
});

test('updates the existing Tiptap instance when publication changes editability', async () => {
  const onChange = vi.fn();
  const onReady = vi.fn();
  const document = { content: [{ type: 'paragraph' }], type: 'doc' };
  const { container, rerender } = render(<StaffNewsRichEditor disabled document={document} onChange={onChange} onReady={onReady} />);

  await waitFor(() => expect(container.querySelector('.tiptap')?.getAttribute('contenteditable')).toBe('false'));
  rerender(<StaffNewsRichEditor disabled={false} document={document} onChange={onChange} onReady={onReady} />);
  await waitFor(() => expect(container.querySelector('.tiptap')?.getAttribute('contenteditable')).toBe('true'));
});

test('previews, saves and reloads an empty heading as a paragraph in the real editor', async () => {
  const postId = '0123456789abcdef01234567';
  window.history.replaceState({}, '', `/admin/news/editor/?id=${postId}&locale=en-AU`);
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial', refreshToken: 'refresh.current'
  }));
  let savedDraft;
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    if (url.origin === authBaseUrl) return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
    if (url.pathname.endsWith(`/news/${postId}/versioned`)) {
      if (init.method === 'PUT') {
        savedDraft = JSON.parse(init.body).post;
        return json({ revision, result: { ...draftPost(postId), content: savedDraft.content.map((entry) => ({ ...entry, body: 'Safe staff content.' })) } });
      }
      return json({ revision: savedDraft ? revision : 'legacy', result: savedDraft === undefined ? draftPost(postId) : {
        ...draftPost(postId), content: savedDraft.content.map((entry) => ({ ...entry, body: 'Safe staff content.' }))
      } });
    }
    throw new Error(`Unexpected request ${url}`);
  }));
  const { container, unmount } = render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByRole('heading', { name: 'Edit News record' });
  await waitFor(() => expect(container.querySelector('.tiptap p')?.textContent).toBe('Safe staff content.'));
  const editor = container.querySelector('.tiptap');
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(editor.querySelector('p').firstChild);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
  fireEvent.keyDown(editor, { key: 'Enter', code: 'Enter', keyCode: 13 });
  await waitFor(() => expect(editor.querySelectorAll('p')).toHaveLength(2));
  expect(editor.querySelectorAll('p')[1].textContent).toBe('');
  fireEvent.change(screen.getByRole('combobox', { name: 'Text style' }), { target: { value: '2' } });
  await waitFor(() => expect(editor.querySelector('h2')?.textContent).toBe(''));
  fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
  // Tiptap adds its own trailing paragraph after the heading.
  expect(screen.getByRole('article', { name: 'Article preview' }).querySelectorAll('p')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await screen.findByText('Draft saved.');
  expect(savedDraft.content[0].document.content).toEqual([
    { type: 'paragraph', content: [{ type: 'text', text: 'Safe staff content.' }] },
    { type: 'paragraph', content: [{ type: 'text', text: ' ' }] },
    { type: 'paragraph', content: [{ type: 'text', text: ' ' }] }
  ]);
  unmount();
  const reloaded = render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByRole('heading', { name: 'Edit News record' });
  await waitFor(() => expect(reloaded.container.querySelectorAll('.tiptap p')).toHaveLength(3));
  expect(reloaded.container.querySelectorAll('.tiptap p')[1].textContent.trim()).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(2));
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([, init]) => JSON.parse(init.body).revision)).toEqual(['legacy', revision]);
  expect(savedDraft.content[0].document.content[1]).toEqual({
    type: 'paragraph', content: [{ type: 'text', text: ' ' }]
  });
});

/** Exercise the composer with real user input and a separate, observable News transport. */
async function openComposer(id, handleNews) {
  window.history.replaceState({}, '', '/admin/news/editor/' + (id ? '?id=' + id : '?locale=en-AU'));
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial', refreshToken: 'refresh.current'
  }));
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    if (url.origin === authBaseUrl) return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
    return handleNews(init.method, url.pathname, init.body && JSON.parse(init.body));
  }));
  const { container } = render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
  const title = await screen.findByLabelText('Title');
  const save = screen.getByRole('button', { name: 'Save draft' });
  await waitFor(() => expect(container.querySelector('.tiptap p')).toBeTruthy());
  if (!id) {
    fireEvent.change(title, { target: { value: 'New article' } });
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Summary' } });
    await act(async () => { container.querySelector('.tiptap p').textContent = 'Article body'; });
  }
  return { title, save, container };
}

test('only offers removal for unsaved locales because versioned saves retain stored translations', async () => {
  const post = draftPost('0123456789abcdef01234567');
  post.content.push({ ...post.content[0], locale: 'fr-FR' });
  await openComposer(post.id, () => json({ result: post, revision }));
  fireEvent.change(screen.getByLabelText('Editing locale'), { target: { value: 'fr-FR' } });
  expect(screen.queryByRole('button', { name: 'Remove locale' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Add locale'), { target: { value: 'ja-JP' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add translation' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove locale' }));
  expect(Array.from(screen.getByLabelText('Editing locale').options, option => option.value)).toEqual(['en-AU', 'fr-FR']);
});

test('creates once, reads back the revision and advances it on each successive save and publication', async () => {
  const id = '0123456789abcdef01234567';
  const calls = [];
  let post;
  const { title, save } = await openComposer(null, (method, path, body) => {
    calls.push([method, path, body?.revision]);
    if (method === 'POST' && path.endsWith('/news')) {
      post = { ...draftPost(id), ...body, content: [{ ...body.content[0], body: 'Article body' }] };
      return json({ result: post });
    }
    if (method === 'GET') return json({ result: post, revision: 'legacy' });
    if (method === 'PUT') {
      post = { ...post, ...body.post, content: [{ ...body.post.content[0], body: 'Article body' }] };
      return json({ result: post, revision: body.revision === 'legacy' ? revision : nextRevision });
    }
    return json({ revision, result: { ...post, status: path.endsWith('/publish') ? 'published' : 'unpublished' } });
  });
  fireEvent.click(save);
  await screen.findByText('Draft saved.');
  expect(window.location.search).toContain('id=' + id);
  for (const value of ['First revision', 'Second revision']) {
    fireEvent.change(title, { target: { value } });
    expect(screen.getByRole('button', { name: 'Publish now' }).disabled).toBe(true);
    fireEvent.click(save);
    await screen.findByText('Draft saved.');
    expect(post.content[0].title).toBe(value);
  }
  fireEvent.click(screen.getByRole('button', { name: 'Publish now' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Unpublish News' }));
  await screen.findByText('News was unpublished and can now be edited.');
  const base = '/api/v1/editorial/news';
  const record = base + '/' + id + '/versioned';
  expect(calls).toEqual([
    ['POST', base, undefined], ['GET', record, undefined], ['PUT', record, 'legacy'],
    ['PUT', record, revision], ['POST', record + '/publish', nextRevision], ['POST', record + '/unpublish', revision]
  ]);
});

test('keeps the new record ID and prevents duplicate creation when the revision read fails', async () => {
  const id = '0123456789abcdef01234567';
  const calls = [];
  const { save } = await openComposer(null, method => {
    calls.push(method);
    return method === 'POST' ? json({ result: draftPost(id) }) : new Response(null, { status: 503 });
  });
  fireEvent.click(save);
  expect((await screen.findByRole('alert')).textContent).toContain('Draft created');
  expect(save.disabled).toBe(true);
  expect(window.location.search).toContain('id=' + id);
  fireEvent.click(save);
  expect(calls).toEqual(['POST', 'GET']);
});

test.each([[409, 'revision_conflict', 'Copy your edits'], [409, 'translation_review_required', 'Translation changes'],
  [503, 'unknown', 'not available']])('keeps unsaved edits and focuses the alert beside Save on %s %s', async (status, code, message) => {
  const id = '0123456789abcdef01234567';
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const calls = [];
  const { title, save, container } = await openComposer(id, method => {
    calls.push(method);
    return method === 'GET' ? json({ revision, result: draftPost(id) }) : pending;
  });
  fireEvent.change(title, { target: { value: 'My unsaved changes' } });
  fireEvent.click(save);
  expect(save.disabled).toBe(true);
  fireEvent.click(save);
  finish(Response.json({ error: { code, detail: 'private diagnostics' } }, { status }));
  const alert = await screen.findByRole('alert');
  expect(alert.parentElement).toBe(save.parentElement);
  await waitFor(() => expect(document.activeElement).toBe(alert));
  expect(alert.textContent).toContain(message);
  expect(container.textContent).not.toContain('private diagnostics');
  expect(title.value).toBe('My unsaved changes');
  expect(container.querySelector('.tiptap').textContent).toBe('Safe staff content.');
  expect(calls).toEqual(['GET', 'PUT']);
  expect(save.disabled).toBe(false);
  expect(screen.getByRole('button', { name: 'Publish now' }).disabled).toBe(true);
});

test('explains a blank article before making a News request', async () => {
  window.history.replaceState({}, '', '/admin/news/editor/');
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial', refreshToken: 'refresh.current'
  }));
  const fetch = vi.fn(async (input) => {
    if (new URL(input).origin !== authBaseUrl) throw new Error('Blank drafts must not contact News.');
    return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
  });
  vi.stubGlobal('fetch', fetch);
  render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByRole('heading', { name: 'New News draft' });
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft title' } });
  fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Draft summary' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await screen.findByText('Add article text or an image with alt text, and check each locale, title, summary, and metadata before saving.');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('reports unsupported editor formatting without calling it a service outage', async () => {
  const postId = '0123456789abcdef01234567';
  window.history.replaceState({}, '', `/admin/news/editor/?id=${postId}&locale=en-AU`);
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial', refreshToken: 'refresh.current'
  }));
  const fetch = vi.fn(async (input, init) => {
    const url = new URL(input);
    if (url.origin === authBaseUrl) return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
    if (url.pathname.endsWith(`/news/${postId}/versioned`) && init.method === 'GET') return json({ revision, result: draftPost(postId) });
    throw new Error('Unsupported editor content must not be sent to News.');
  });
  vi.stubGlobal('fetch', fetch);
  const { container } = render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByRole('heading', { name: 'Edit News record' });
  await waitFor(() => expect(container.querySelector('.tiptap p')?.textContent).toBe('Safe staff content.'));
  const editor = container.querySelector('.tiptap');
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(editor.querySelector('p').firstChild);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
  fireEvent.keyDown(editor, { key: 'Enter', code: 'Enter', keyCode: 13, shiftKey: true });
  await waitFor(() => expect(editor.querySelector('br:not(.ProseMirror-trailingBreak)')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await screen.findByText('Check the article content for unsupported formatting before saving.');
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('alert')));
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(0);
});

test('uses a familiar grouped toolbar, link form, and same-document preview', async () => {
  const onChange = vi.fn();
  const onReady = vi.fn();
  const document = {
    content: [{ content: [{ text: 'A previewable paragraph.', type: 'text' }], type: 'paragraph' }],
    type: 'doc'
  };
  render(<StaffNewsRichEditor assets={[]} disabled={false} document={document} onChange={onChange} onReady={onReady} />);

  await screen.findByRole('toolbar', { name: 'Article formatting' });
  expect(screen.getByRole('group', { name: 'History' })).toBeTruthy();
  expect(screen.getByRole('combobox', { name: 'Text style' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Link' }));
  expect(screen.getByLabelText('Link destination')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
  expect(screen.getByRole('article', { name: 'Article preview' })).toBeTruthy();
  expect(screen.getByText('A previewable paragraph.')).toBeTruthy();
});

test('renders the local demonstration document with preview-only media and a video', () => {
  const demo = createLocalNewsEditorDemo('en-AU');
  render(<StaffNewsDocumentPreview assets={createLocalNewsEditorDemoAssets()} document={demo.content[0].document} />);

  expect(screen.getByRole('heading', { name: 'Everything the News editor can display' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'clickable BigfootDS repository link' }).getAttribute('href')).toBe('https://github.com/BigfootDS');
  expect(screen.getAllByRole('img')).toHaveLength(3);
  expect(screen.getByTitle('Embedded YouTube video preview').getAttribute('src')).toContain('www.youtube-nocookie.com/embed/M7lc1UVf-VE');
});

test('loads the standalone local demonstration without a staff session or network request', async () => {
  window.history.replaceState({}, '', '/admin/news/editor/?demo=local&locale=en-AU');
  window.localStorage.clear();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);

  render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByText('Local-only content demonstration loaded. It does not contact MS-Auth, MS-News, MongoDB, or a production service.');
  expect(screen.getByText(/DO NOT PUBLISH:/)).toBeTruthy();
  expect(screen.getByDisplayValue('DO NOT PUBLISH: News editor content demo')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save local demo draft' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Publish now' })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['capability-failure', 'capability-denied', 'upload-rejected', 'image-failure', 'success', 'late-completion'])('handles private preview %s without forwarding credentials or retaining capabilities', async (mode) => {
  const postId = '0123456789abcdef01234567';
  const assetId = 'nma_0123456789abcdef0123456789abcdef';
  const storageReadUrl = 'https://storage.googleapis.com/news-test/verified?X-Goog-Signature=fixture-only';
  const calls = [];
  let savedDraft;
  let completeImage;
  const pendingImage = new Promise((resolve) => { completeImage = resolve; });
  const createObjectURL = vi.fn(() => 'blob:private-news-preview');
  const revokeObjectURL = vi.fn();
  const BrowserURL = URL;
  vi.stubGlobal('URL', class extends BrowserURL {
    static createObjectURL = createObjectURL;
    static revokeObjectURL = revokeObjectURL;
  });
  window.history.replaceState({}, '', `/admin/news/editor/?id=${postId}&locale=en-AU`);
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial',
    refreshToken: 'refresh.current'
  }));
  const image = new File([new Uint8Array(42)], 'website.png', { type: 'image/png' });
  vi.stubGlobal('FormData', class {
    constructor(form) {
      this.form = form;
      this.entries = [];
    }

    append(name, value) {
      this.entries.push([name, value]);
    }

    get(name) {
      if (!this.form) return null;
      if (name === 'image') return image;
      if (name === 'alt') return 'Website overhaul preview';
      return '';
    }
  });
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    calls.push({ init, url });
    if (mode === 'upload-rejected' && url.origin === authBaseUrl && calls.length > 2) return new Response(null, { status: 401 });
    if (url.origin === authBaseUrl) return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });

    if (url.pathname.endsWith(`/news/${postId}/versioned`)) {
      if (init.method === 'PUT') {
        savedDraft = JSON.parse(init.body).post;
        return json({ result: { ...draftPost(postId), content: savedDraft.content.map(entry => ({ ...entry, body: 'Safe staff content.' })) }, revision });
      }
      return json({ result: draftPost(postId), revision: 'legacy' });
    }
    if (url.pathname.endsWith('/upload-intents')) return json({
      result: {
        assetId,
        expiresAt: '2030-09-12T03:10:00.000Z',
        upload: { formFields: { key: 'news-media/staging/opaque' }, method: 'POST', url: 'https://storage.example.test/upload' }
      }
    });
    if (url.origin === 'https://storage.example.test') return new Response(null, { status: 204 });
    if (url.pathname.endsWith(`/${assetId}/complete`)) return json({
      result: { assetId, byteLength: 42, contentType: 'image/png', dimensions: { height: 180, width: 320 }, status: 'ready' }
    });
    if (url.pathname.endsWith(`/${assetId}/preview-capability`)) {
      if (mode === 'capability-denied') return new Response(null, { status: 403 });
      if (mode === 'capability-failure') throw new Error('private preview transport failure');
      return json({ result: { url: storageReadUrl } });
    }
    if (url.origin === 'https://storage.googleapis.com') {
      if (mode === 'image-failure') return new Response('private storage failure', { status: 403 });
      if (mode === 'late-completion') return pendingImage;
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } });
    }
    throw new Error(`Unexpected request ${url}`);
  }));

  const { unmount } = render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByRole('heading', { name: 'Edit News record' });
  fireEvent.click(await screen.findByRole('button', { name: '+ Insert' }));
  fireEvent.submit(screen.getByRole('button', { name: 'Upload and verify image' }).closest('form'));

  if (mode === 'upload-rejected') {
    await screen.findByText('Your staff sign-in has ended. Please sign in again.');
    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(calls.some(({ url }) => url.pathname.endsWith('/upload-intents'))).toBe(false);
    return;
  }
  if (mode === 'late-completion') {
    await waitFor(() => expect(calls.some(({ url }) => url.href === storageReadUrl)).toBe(true));
    unmount();
    await act(async () => { completeImage(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } })); });
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:private-news-preview'));
  } else if (mode === 'success') {
    expect((await screen.findByRole('img', { name: 'Website overhaul preview' })).getAttribute('src')).toBe('blob:private-news-preview');
    expect(screen.getByText(/will use the default/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Uploaded but outside the article')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Insert' }));
    fireEvent.click(screen.getByRole('button', { name: 'Website overhaul preview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Insert image' }));
    expect(screen.queryByText('Uploaded but outside the article')).toBeNull();
    expect(screen.getByRole('region', { name: 'Article cover' }).querySelector('img').src).toBe('blob:private-news-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('Draft saved.');
    expect(JSON.stringify(savedDraft)).toContain(assetId);
    expect(JSON.stringify(savedDraft)).not.toContain('X-Goog-Signature');
    expect(JSON.stringify(savedDraft)).not.toContain('blob:');
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:private-news-preview');
  } else {
    await screen.findByText(/Temporary image preview unavailable/);
    expect(screen.getByRole('button', { name: 'Insert image' })).toBeTruthy();
    expect(createObjectURL).not.toHaveBeenCalled();
  }
  const capabilityCall = calls.find(({ url }) => url.pathname.endsWith('/preview-capability'));
  expect(capabilityCall.init.headers.get('Authorization')).toBe('Bearer access.renewed');
  expect(capabilityCall.init.headers.get('accessToken')).toBeNull();
  expect(capabilityCall.init.headers.get('refreshToken')).toBeNull();
  for (const call of calls.filter(({ url }) => url.origin === 'https://storage.googleapis.com')) {
    expect([...call.init.headers.entries()]).toEqual([['accept', 'image/*']]);
    expect(call.init.credentials).toBe('omit');
    expect(call.init.redirect).toBe('error');
    expect(call.init.referrerPolicy).toBe('no-referrer');
  }
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).not.toContain(storageReadUrl);
  expect(document.body.innerHTML).not.toContain('X-Goog-Signature');
  expect(screen.queryByText('private preview transport failure')).toBeNull();
  expect(screen.queryByText('private storage failure')).toBeNull();
});

test('uses the versioned schedule route to publish a legacy article at its source date', async () => {
  const postId = '0123456789abcdef01234567';
  window.history.replaceState({}, '', `/admin/news/editor/?id=${postId}&locale=en-AU`);
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial',
    refreshToken: 'refresh.current'
  }));
  const schedules = [];
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    if (url.origin === authBaseUrl) return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
    if (url.pathname.endsWith(`/news/${postId}/versioned`)) return json({ revision, result: draftPost(postId) });
    if (url.pathname.endsWith('/versioned/schedule')) {
      schedules.push(JSON.parse(init.body));
      return json({ revision: nextRevision, result: { ...draftPost(postId), publishAt: '2024-12-29T12:00:00.000Z', status: 'published' } });
    }
    throw new Error(`Unexpected request ${url}`);
  }));

  render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByRole('heading', { name: 'Edit News record' });
  fireEvent.change(screen.getByLabelText('Original publication date'), { target: { value: '2024-12-29' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Publish with historical date' }).closest('form'));

  await screen.findByText('News was published with its historical date.');
  expect(schedules).toEqual([{
    revision,
    publishAt: '2024-12-29T12:00:00.000Z',
    unpublishAt: null
  }]);
});

test('keeps ordinary scheduling future-only and reserves historical dates for migration', async () => {
  const postId = '0123456789abcdef01234567';
  window.history.replaceState({}, '', `/admin/news/editor/?id=${postId}&locale=en-AU`);
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
    accessToken: 'access.initial',
    refreshToken: 'refresh.current'
  }));
  const schedules = [];
  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    if (url.origin === authBaseUrl) return json({ accessToken: 'access.renewed', refreshToken: 'refresh.current' });
    if (url.pathname.endsWith(`/news/${postId}/versioned`)) return json({ revision, result: draftPost(postId) });
    if (url.pathname.endsWith('/versioned/schedule')) {
      schedules.push(JSON.parse(init.body));
      return json({ revision: nextRevision, result: { ...draftPost(postId), publishAt: '2030-01-02T12:00:00.000Z', status: 'published' } });
    }
    throw new Error(`Unexpected request ${url}`);
  }));

  render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);

  await screen.findByRole('heading', { name: 'Edit News record' });
  const publicationForm = screen.getByRole('button', { name: 'Schedule publication' }).closest('form');
  fireEvent.change(screen.getByLabelText('Publish at (your local time)'), { target: { value: '2024-12-29T12:00' } });
  fireEvent.submit(publicationForm);
  await screen.findByText('Enter a future publishing time and, if needed, a later unpublish time.');
  expect(schedules).toEqual([]);

  fireEvent.change(screen.getByLabelText('Publish at (your local time)'), { target: { value: '2030-01-02T12:00' } });
  fireEvent.submit(publicationForm);
  await screen.findByText('News schedule saved.');
  expect(schedules).toHaveLength(1);
  expect(new Date(schedules[0].publishAt).getUTCFullYear()).toBe(2030);
  expect(schedules[0].unpublishAt).toBeNull();
});

function json(value) {
  return new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
}

function draftPost(id) {
  return {
    category: 'announcement',
    content: [{
      body: 'Safe staff content.',
      locale: 'en-AU',
      summary: 'Safe staff summary.',
      title: 'Safe staff title'
    }],
    id,
    projectId: 'website',
    publishAt: '2026-09-12T03:00:00.000Z',
    status: 'draft',
    tags: ['release'],
    unpublishAt: null,
    updatedAt: '2026-09-12T03:00:00.000Z'
  };
}

test.each([['dashboard', StaffNewsDashboard], ['editor', StaffNewsComposer]])('offers verification recovery before showing the staff %s', async (_name, Panel) => {
  window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({ accessToken: 'access.old', refreshToken: 'refresh.old' }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'email_verification_required', detail: 'private staff detail' }), { status: 403 })));
  render(<Panel apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
  await screen.findByText('Verify your email before continuing.');
  expect(screen.getByRole('link', { name: 'Verify email or request a new code' }).getAttribute('href')).toBe('/account/verify-email/');
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByLabelText('Article')).toBeNull();
  expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  expect(document.body.textContent).not.toContain('private staff detail');
  expect(fetch).toHaveBeenCalledTimes(1);
});


test('inserts at the saved cursor, edits a carousel, reorders its images and moves or removes the block', async () => {
  const assets = createLocalNewsEditorDemoAssets();
  const initial = {
    type: 'doc',
    content: ['One', 'Two'].map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
  };
  let editor;
  const { container } = render(<StaffNewsRichEditor document={initial} assets={assets}
    disabled={false} onChange={() => {}} onReady={instance => { editor = instance; }} />);
  const click = name => fireEvent.click(screen.getByRole('button', { name }));
  await screen.findByRole('toolbar');
  act(() => { editor.commands.setTextSelection(4); });
  fireEvent.keyDown(container.querySelector('.tiptap'), { key: 'i', ctrlKey: true, altKey: true });
  click('Carousel');
  click(assets[0].alt);
  expect(screen.getByRole('button', { name: 'Insert carousel' }).disabled).toBe(true);
  click(assets[1].alt);
  fireEvent.change(screen.getByLabelText('Alt text 1'), { target: { value: 'New alt' } });
  click('Move down');
  click('Insert carousel');
  await screen.findByRole('button', { name: 'Edit carousel with 2 images' });
  const document = editor.getJSON();
  expect(document.content.map(node => node.type)).toEqual(['paragraph', 'imageGallery', 'paragraph']);
  const serialized = createRichNewsDocumentFromTiptap(document);
  expect(JSON.stringify(serialized)).not.toContain(assets[0].previewUrl);
  expect(createTiptapNewsDocument(serialized).content[1].content.map(item => item.attrs.alt))
    .toEqual([assets[1].alt, 'New alt']);
  click('Edit carousel with 2 images');
  click('Gallery');
  click('Apply changes');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit grid with 2 images' }));
  fireEvent.change(screen.getByLabelText('Caption 1'), { target: { value: 'Updated caption' } });
  click('Move block earlier');
  expect(editor.getJSON().content[0].content[0].attrs.caption).toBe('Updated caption');
  expect(editor.getJSON().content[0].type).toBe('imageGallery');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit grid with 2 images' }));
  click('Remove block');
  expect(editor.getJSON()).toEqual(initial);
  click('+ Insert');
  click(assets[1].alt);
  click('Cancel');
  expect(editor.getJSON()).toEqual(initial);
});

test.each(['save', 'automatic preview', 'stale login', 'verification required'])(
  'clears drafts and revokes earlier blobs on %s without a storage event', async mode => {
    const post = draftPost('0123456789abcdef01234567');
    const images = createLocalNewsEditorDemoAssets().slice(0, mode === 'automatic preview' ? 3 : 1);
    post.content[0].document = createRichNewsDocumentFromTiptap({
      type: 'doc',
      content: images.map(({ assetId, alt }) => ({ type: 'image', attrs: { assetId, alt } }))
    });
    window.history.replaceState({}, '', '/admin/news/editor/?id=' + post.id);
    window.localStorage.setItem(BROWSER_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
      accessToken: 'access.initial', refreshToken: 'refresh.current'
    }));
    const revoke = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = () => 'blob:private-preview';
      static revokeObjectURL = revoke;
    });
    let verifications = 0;
    const requests = [];
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
      const url = new URL(input);
      if (url.origin === authBaseUrl) {
        if (++verifications <= 2) return json({ accessToken: 'access.renewed' });
        return mode === 'verification required'
          ? new Response(JSON.stringify({ code: 'email_verification_required' }), { status: 403 })
          : new Response(null, { status: 401 });
      }
      requests.push(init.method);

      if (url.pathname.endsWith('/preview-capability')) {
        return json({ result: { url: 'https://storage.googleapis.com/news-test/verified?X-Goog-Signature=fixture' } });
      }
      if (url.origin === 'https://storage.googleapis.com') {
        return new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } });
      }
      return json({ result: post, ...(url.pathname.endsWith('/versioned') ? { revision: 'legacy' } : {}) });
    }));

    render(<StaffNewsComposer apiBaseUrl={newsBaseUrl} authBaseUrl={authBaseUrl} />);
    if (mode !== 'automatic preview') {
      await waitFor(() => expect(document.querySelector('img[src="blob:private-preview"]')).toBeTruthy());
      if (mode === 'stale login') window.localStorage.clear();
      fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    }
    await screen.findByText(mode === 'verification required'
      ? 'Verify your email before continuing.' : 'Your staff sign-in has ended. Please sign in again.');
    expect(revoke).toHaveBeenCalledWith('blob:private-preview');
    expect(requests).toEqual(['GET', 'GET', 'GET']);
    expect(verifications).toBe(mode === 'stale login' ? 2 : 3);
    expect(window.localStorage.getItem(BROWSER_AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(document.body.textContent).not.toContain(images[0].alt);
  }
);


test('the picker validates video timing and saves just the YouTube ID and start time', async () => {
  const post = draftPost('0123456789abcdef01234567');
  let submitted;
  const { save } = await openComposer(post.id, (method, _path, body) => {
    if (method === 'PUT') {
      submitted = body.post.content[0].document;
      post.content[0].document = submitted;
    }
    return json({ result: post, revision: submitted ? nextRevision : revision });
  });
  const click = name => fireEvent.click(screen.getByRole('button', { name }));
  click('+ Insert');
  click('YouTube');
  fireEvent.change(screen.getByLabelText('YouTube URL or video ID'), { target: { value: 'https://youtu.be/M7lc1UVf-VE' } });
  const start = screen.getByLabelText(/Start time in seconds/);
  fireEvent.change(start, { target: { value: '86401' } });
  click('Insert YouTube video');
  expect(screen.getByText(/Use a YouTube URL/)).toBeTruthy();
  fireEvent.change(start, { target: { value: '45' } });
  click('Insert YouTube video');
  fireEvent.click(save);
  await screen.findByText('Draft saved.');
  expect(submitted.content).toContainEqual({ type: 'youtube', attrs: { videoId: 'M7lc1UVf-VE', startAt: 45 } });
});

test('the cover follows the first image of the current language, including gallery reordering and removal', async () => {
  const post = draftPost('0123456789abcdef01234567');
  const [first, second, third] = createLocalNewsEditorDemoAssets().map(({ assetId, alt }) => ({
    type: 'image', attrs: { assetId, alt }
  }));
  post.content[0].document = createRichNewsDocumentFromTiptap({
    type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Introduction' }] },
      { type: 'imageGallery', attrs: { layout: 'grid' }, content: [first, second] },
      third
    ]
  });
  post.content.push({ ...draftPost(post.id).content[0], locale: 'ja-JP' });
  const { container } = await openComposer(post.id, (_, path) => path.endsWith('/preview-capability')
    ? new Response(null, { status: 503 })
    : json({ result: post, revision }));
  const cover = () => container.querySelector('.staff-news-cover strong').textContent;
  const click = async name => fireEvent.click(await screen.findByRole('button', { name }));
  expect(cover()).toBe(first.attrs.alt);
  await click('Edit grid with 2 images');
  await click('Move down');
  await click('Apply changes');
  expect(cover()).toBe(second.attrs.alt);
  await click('Edit grid with 2 images');
  await click('Remove block');
  expect(cover()).toBe(third.attrs.alt);
  fireEvent.change(screen.getByLabelText('Editing locale'), { target: { value: 'ja-JP' } });
  expect(screen.getByText(/will use the default/)).toBeTruthy();
  expect(screen.getByAltText('Default BigfootDS artwork').getAttribute('src')).toBe('/OpenGraphFallback.png');
  fireEvent.change(screen.getByLabelText('Editing locale'), { target: { value: 'en-AU' } });
  expect(cover()).toBe(third.attrs.alt);
});
