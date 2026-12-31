import { useEffect, useRef, useState } from 'react';

import { articleImages } from './NewsMediaPicker.jsx';
import { BrowserAuthSessionError, bindBrowserLogin, BROWSER_AUTH_SESSION_STORAGE_KEY } from '../lib/browser-auth-session.mjs';
import { EmailVerificationRequiredNotice, useEmailVerificationRecovery } from './EmailVerificationRecovery.jsx';
import {
  EditorialNewsApiError,
  createEditorialMediaCompleteRequest,
  createEditorialMediaPreviewRequest,
  createEditorialMediaUploadIntentRequest,
  createEditorialNewsHistoricalPublicationInput,
  createEditorialNewsPostInput,
  createEditorialNewsPostRequest,
  createEditorialNewsScheduleInput,
  readEditorialMediaCompletionResponse,
  readEditorialMediaPreviewResponse,
  readEditorialMediaUploadIntentResponse,
  readEditorialNewsPostResponse,
  readVersionedEditorialNewsPostResponse,
  sendEditorialMediaUpload
} from '../lib/editorial-news-api.mjs';
import { createRichNewsDocumentFromTiptap, createTiptapNewsDocument } from '../lib/news-editor-document.mjs';
import { createLocalNewsEditorDemo, createLocalNewsEditorDemoAssets, isLocalNewsEditorDemo } from '../lib/news-editor-local-demo.mjs';
import { StaffNewsRichEditor } from './StaffNewsRichEditor.jsx';
import '../styles/staff-news.css';

export { StaffNewsRichEditor };

const emptyEditorDocument = { content: [{ type: 'paragraph' }], type: 'doc' };

/**
 * Provides the staff-only MS-News composer on a static route.
 *
 * Records, media capabilities and preview blobs stay in browser memory. Only
 * the normal token pair uses the established session storage boundary; none
 * is emitted into Astro's static HTML. MS-News owns attestation, validation,
 * lifecycle decisions, and its audit history.
 */
export default function StaffNewsComposer({ apiBaseUrl, authBaseUrl }) {
  const [draft, setDraft] = useState(undefined);
  const [phase, setPhase] = useState('loading');
  const [selectedLocale, setSelectedLocale] = useState('en-AU');
  const [status, setStatus] = useState('Checking staff access…');
  const [revision, setRevision] = useState();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveNotice, setSaveNotice] = useState();
  const saveError = useRef(null);
  useEffect(() => {
    if (saveNotice?.error) saveError.current?.focus();
  }, [saveNotice]);
  const { requiresVerification, verifySession } = useEmailVerificationRecovery();
  const [assets, setAssets] = useState([]);
  const [isLocalDemo, setIsLocalDemo] = useState(false);
  const [isStandaloneLocalDemo, setIsStandaloneLocalDemo] = useState(false);
  const login = useRef();
  const previewUrls = useRef(new Set());

  function clearPreviews() {
    for (const url of previewUrls.current) URL.revokeObjectURL(url);
    previewUrls.current.clear();
  }

  /** Storage events only reach other documents. End this visit explicitly on local rejection too. */
  function endVisit(visit, message = 'Your staff sign-in has ended. Please sign in again.') {
    if (!visit?.active) return;
    visit.active = false;
    login.current = undefined;
    clearPreviews();
    setDraft(undefined);
    setRevision(undefined);
    setAssets([]);
    setDirty(false);
    setSaveNotice(undefined);
    setPhase('signed-out');
    setStatus(message);
  }

  /** Ignore old requests after unmount and discard private state when the login changes mid-request. */
  function currentLogin(guard) {
    if (!guard || guard !== login.current || !guard.visit.active) return false;
    try {
      if (guard.current()) return true;
    } catch {
      // Storage is unreadable, so this draft can no longer be tied to a verified login.
    }
    endVisit(guard.visit);
    return false;
  }

  useEffect(() => {
    const visit = { active: true };
    function changed(event) {
      if (event.key && event.key !== BROWSER_AUTH_SESSION_STORAGE_KEY) return;
      if (event.type === 'storage' && event.key && currentLogin(login.current)) return;
      endVisit(visit, 'Your sign-in changed. Reopen the editor before continuing.');
    }
    window.addEventListener('pagehide', changed);
    window.addEventListener('storage', changed);
    void loadDraft(visit);
    return () => {
      visit.active = false;
      login.current = undefined;
      clearPreviews();
      window.removeEventListener('pagehide', changed);
      window.removeEventListener('storage', changed);
    };
  }, [apiBaseUrl, authBaseUrl]);

  async function loadDraft(visit) {
    if (!apiBaseUrl || !authBaseUrl) {
      setPhase('unavailable');
      setStatus('News administration is not available in this deployment yet.');
      return;
    }
    const parameters = new URLSearchParams(window.location.search);
    const id = parameters.get('id');
    const locale = parameters.get('locale') ?? 'en-AU';
    if (isLocalEditorDevelopment() && parameters.get('demo') === 'local') {
      setDraft(createLocalNewsEditorDemo(locale));
      setAssets(createLocalNewsEditorDemoAssets());
      setSelectedLocale(locale);
      setIsLocalDemo(true);
      setIsStandaloneLocalDemo(true);
      setPhase('ready');
      setStatus('Local-only content demonstration loaded. It does not contact MS-Auth, MS-News, MongoDB, or a production service.');
      return;
    }
    try {
      const guard = { ...bindBrowserLogin(localStorage), visit };
      login.current = guard;
      const session = await verifySession({ apiBaseUrl: authBaseUrl, storage: window.localStorage });
      if (!session) throw new EditorialNewsApiError('rejected');
      if (!visit.active) return;
      guard.check();
      if (id === null) {
        setDraft(createEmptyDraft(locale));
        setIsLocalDemo(false);
        setIsStandaloneLocalDemo(false);
        setSelectedLocale(locale);
        setPhase('ready');
        setStatus('Create a draft. A rich article needs a title, summary, and content before it can be saved.');
        return;
      }
      const { post, revision } = await readVersionedDraft(id, session);
      if (!currentLogin(guard)) return;
      const normalisedDraft = createEditableDraft(post);
      void loadImages(normalisedDraft, visit);
      setRevision(revision);
      setDraft(normalisedDraft);
      setIsLocalDemo(false);
      setIsStandaloneLocalDemo(false);
      setSelectedLocale(normalisedDraft.content.some((entry) => entry.locale === locale) ? locale : normalisedDraft.content[0].locale);
      setPhase('ready');
      setStatus(post.status === 'published'
        ? 'This post is published. Unpublish it before changing its content.'
        : 'News record loaded.');
    } catch (error) {
      if (!visit.active) return;
      if (isSignInRejection(error)) return endVisit(visit);
      setPhase('unavailable');
      setStatus(statusForError(error));
    }
  }

  /** Retry reads once after renewal. Writes are never replayed. */
  async function requestWithCurrentSession(createRequest, verifiedSession = undefined) {
    const guard = login.current;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!currentLogin(guard)) throw new BrowserAuthSessionError('stale');
        const session = attempt === 0 && verifiedSession
          ? verifiedSession
          : await verifySession({ apiBaseUrl: authBaseUrl, storage: window.localStorage });
        if (!session || !currentLogin(guard)) throw new EditorialNewsApiError('rejected');
        const request = createRequest(session);
        let response;
        try {
          response = await fetch(request.url, request.init);
        } catch {
          throw new EditorialNewsApiError('unavailable');
        }
        if (!currentLogin(guard)) throw new BrowserAuthSessionError('stale');
        if (![401, 403].includes(response.status)) return response;
        if (request.init.method !== 'GET') break;
        // The reader decides whether access to an individual resource is optional.
        // An asset capability can be denied even after MS-Auth confirms this login.
        if (attempt === 1) return response;
      }
      throw new EditorialNewsApiError('rejected');
    } catch (error) {
      if (isSignInRejection(error) || !currentLogin(guard)) endVisit(guard?.visit);
      throw error;
    }
  }

  /** Resolve only opaque references from the loaded record, in sequence to avoid racing renewals. */
  async function loadImages(record, visit) {
    const images = new Map(articleImages(record.content).map(image => [image.assetId, image]));
    for (const image of images.values()) {
      if (!visit.active) return;
      const previewUrl = await loadPreview(image.assetId);
      if (visit.active) setAssets(current => [...current, { ...image, previewUrl }]);
    }
  }

  async function loadPreview(assetId) {
    const guard = login.current;
    try {
      const response = await requestWithCurrentSession(session => createEditorialMediaPreviewRequest({
        apiBaseUrl, assetId, session
      }));
      const url = await readEditorialMediaPreviewResponse({ response });
      if (!currentLogin(guard)) {
        URL.revokeObjectURL(url);
        return;
      }
      previewUrls.current.add(url);
      return url;
    } catch {
      // Storage and capability failures may fall back to alt text only for a current login.
      currentLogin(guard);
      return undefined;
    }
  }

  /** Use the same read after creation as when reopening a saved article. */
  async function readVersionedDraft(id, verifiedSession) {
    const response = await requestWithCurrentSession(session => createEditorialNewsPostRequest({
      apiBaseUrl, id, operation: 'read', session
    }), verifiedSession);
    return readVersionedEditorialNewsPostResponse(response, id);
  }

  function markDirty() {
    setDirty(true);
    setSaveNotice(undefined);
  }

  function updateDraft(update) {
    markDirty();
    setDraft((current) => current === undefined ? current : { ...current, ...update });
  }

  function updateSelectedContent(update) {
    markDirty();
    setDraft((current) => current === undefined ? current : {
      ...current,
      content: current.content.map((entry) => entry.locale === selectedLocale ? { ...entry, ...update } : entry)
    });
  }

  function addLocale(event) {
    event.preventDefault();
    const locale = String(new FormData(event.currentTarget).get('locale') ?? '').trim();
    if (!locale || draft.content.some((entry) => entry.locale === locale)) {
      setStatus('Use a new locale code such as en-AU before adding another translation.');
      return;
    }
    markDirty();
    setDraft((current) => ({
      ...current,
      content: [...current.content, { document: emptyEditorDocument, locale, summary: '', title: '' }]
    }));
    setSelectedLocale(locale);
    event.currentTarget.reset();
  }

  function removeSelectedLocale() {
    if (draft.content.length < 2) return;
    markDirty();
    setDraft((current) => ({ ...current, content: current.content.filter((entry) => entry.locale !== selectedLocale) }));
    setSelectedLocale(draft.content.find((entry) => entry.locale !== selectedLocale).locale);
  }

  async function saveDraft() {
    if (busy || (draft.id && !revision)) return;
    const guard = login.current;
    let contents;
    try {
      contents = draft.content.map((entry) => ({
        ...entry,
        document: createRichNewsDocumentFromTiptap(entry.document)
      }));
    } catch {
      setSaveNotice({ error: true, text: 'Check the article content for unsupported formatting before saving.' });
      return;
    }
    let created;
    try {
      const body = createEditorialNewsPostInput({
        category: draft.category,
        contents,
        projectId: draft.projectId,
        tags: splitTags(draft.tags)
      });
      const operation = draft.id === undefined ? 'create' : 'save';
      setBusy(true);
      setSaveNotice({ text: 'Saving draft…' });
      const response = await requestWithCurrentSession((session) => createEditorialNewsPostRequest({
        apiBaseUrl,
        body: operation === 'create' ? body : { revision, post: body },
        id: draft.id ?? '',
        operation,
        session
      }));
      let saved;
      if (operation === 'create') {
        // POST has no revision. Keep the new ID even if the follow-up GET
        // fails, otherwise clicking Save again would create a second post.
        created = await readEditorialNewsPostResponse(response);
        if (!currentLogin(guard)) return;
        replaceDraft(created, 'Draft created. Checking its revision…');
        saved = await readVersionedDraft(created.id);
        if (JSON.stringify(saved.post) !== JSON.stringify(created)) {
          throw new EditorialNewsApiError('conflict');
        }
      } else {
        saved = await readVersionedEditorialNewsPostResponse(response, draft.id);
      }
      if (!currentLogin(guard)) return;
      setRevision(saved.revision);
      replaceDraft(saved.post, 'News record loaded.');
      setSaveNotice({ text: 'Draft saved.' });
    } catch (error) {
      if (!currentLogin(guard)) return;
      if (created) {
        setStatus('Draft created.');
        setSaveNotice({ error: true, text: 'Draft created, but its revision could not be confirmed. Reopen it from News administration before editing.' });
      } else {
        setSaveNotice({ error: true, text: error instanceof EditorialNewsApiError && error.kind === 'validation'
          ? 'Add article text or an image with alt text, and check each locale, title, summary, and metadata before saving.'
          : statusForError(error) });
      }
    } finally {
      setBusy(false);
    }
  }

  async function publishNow() {
    await runLifecycleAction('publish', undefined, 'News was published.');
  }

  async function unpublish() {
    await runLifecycleAction('unpublish', undefined, 'News was unpublished and can now be edited.');
  }

  async function schedule(event) {
    event.preventDefault();
    try {
      const form = new FormData(event.currentTarget);
      const body = createEditorialNewsScheduleInput({
        publishAt: localTimeToIso(String(form.get('publishAt') ?? '')),
        unpublishAt: readOptionalLocalTime(String(form.get('unpublishAt') ?? ''))
      });
      await runLifecycleAction('schedule', body, 'News schedule saved.');
    } catch (error) {
      setStatus(error instanceof EditorialNewsApiError && error.kind === 'validation'
        ? 'Enter a future publishing time and, if needed, a later unpublish time.'
        : statusForError(error));
    }
  }

  async function publishHistorically(event) {
    event.preventDefault();
    try {
      const form = new FormData(event.currentTarget);
      const body = createEditorialNewsHistoricalPublicationInput({
        publishedOn: String(form.get('publishedOn') ?? '')
      });
      await runLifecycleAction('schedule', body, 'News was published with its historical date.');
    } catch (error) {
      setStatus(error instanceof EditorialNewsApiError && error.kind === 'validation'
        ? 'Enter the original publication date as a valid calendar date.'
        : statusForError(error));
    }
  }

  async function runLifecycleAction(operation, body, success) {
    if (busy || dirty || !revision) return;
    if (isLocalDemo || isLocalNewsEditorDemo(draft)) {
      setStatus('This local content demonstration is deliberately protected from publication. Create a normal News record for a real release.');
      return;
    }
    if (draft.id === undefined) {
      setStatus('Save this draft before changing its publication state.');
      return;
    }
    const guard = login.current;
    setBusy(true);
    setSaveNotice(undefined);
    try {
      const response = await requestWithCurrentSession((session) => createEditorialNewsPostRequest({
        apiBaseUrl,
        body: { revision, ...body },
        id: draft.id,
        operation,
        session
      }));
      const changed = await readVersionedEditorialNewsPostResponse(response, draft.id);
      if (!currentLogin(guard)) return;
      setRevision(changed.revision);
      replaceDraft(changed.post, success);
    } catch (error) {
      if (currentLogin(guard)) setStatus(statusForError(error));
    } finally {
      setBusy(false);
    }
  }

  function replaceDraft(post, nextStatus) {
    const nextDraft = createEditableDraft(post);
    setDirty(false);
    setDraft(nextDraft);
    setSelectedLocale(nextDraft.content.some((entry) => entry.locale === selectedLocale) ? selectedLocale : nextDraft.content[0].locale);
    if (post.id && !draft.id) {
      window.history.replaceState({}, '', `/admin/news/editor/?id=${encodeURIComponent(post.id)}&locale=${encodeURIComponent(selectedLocale)}`);
    }
    setStatus(nextStatus);
  }

  /** Keep verified uploads available in this tab until the author places them in the document. */
  async function uploadImage(uploadForm) {
    const guard = login.current;
    const form = new FormData(uploadForm);
    const file = form.get('image');
    const alt = String(form.get('alt') ?? '').trim();
    const caption = String(form.get('caption') ?? '').trim();
    if (!(file instanceof File) || file.size === 0 || !alt) {
      throw new EditorialNewsApiError('validation');
    }
    const intentResponse = await requestWithCurrentSession((session) => createEditorialMediaUploadIntentRequest({
      apiBaseUrl,
      byteLength: file.size,
      contentType: file.type,
      session
    }));
    const intent = await readEditorialMediaUploadIntentResponse(intentResponse);
    if (!currentLogin(guard)) return;
    try {
      await sendEditorialMediaUpload({ file, upload: intent.upload });
    } catch (error) {
      currentLogin(guard);
      throw error;
    }
    if (!currentLogin(guard)) return;
    const completionResponse = await requestWithCurrentSession((session) => createEditorialMediaCompleteRequest({
      apiBaseUrl,
      assetId: intent.assetId,
      session
    }));
    const completed = await readEditorialMediaCompletionResponse(completionResponse);
    const previewUrl = await loadPreview(completed.assetId);
    if (!currentLogin(guard)) return;
    const asset = { assetId: completed.assetId, alt, caption, previewUrl, uploaded: true };
    setAssets(current => [...current.filter(item => item.assetId !== asset.assetId), asset]);
    uploadForm.reset();
    return asset;
  }

  function videoFromForm(form) {
    const videoId = readYoutubeVideoId(String(form.get('video') ?? ''));
    const startAt = String(form.get('startAt') ?? '').trim();
    if (videoId === undefined || (startAt !== '' && (!/^\d+$/.test(startAt) || Number(startAt) > 86_400))) {
      return undefined;
    }
    return { type: 'youtube', attrs: { videoId, ...(startAt ? { startAt: Number(startAt) } : {}) } };
  }

  if (requiresVerification) return <EmailVerificationRequiredNotice />;

  if (phase === 'loading' || phase === 'signed-out' || phase === 'unavailable') {
    return <p aria-live="polite">{status}</p>;
  }

  const content = draft.content.find((entry) => entry.locale === selectedLocale);
  const locked = draft.status === 'published' || draft.status === 'archived';
  const readOnly = locked || busy || Boolean(draft.id && !revision);
  const localDemo = isLocalDemo || isLocalNewsEditorDemo(draft);
  const cover = articleImages([content])[0];
  const coverPreview = assets.find(asset => asset.assetId === cover?.assetId)?.previewUrl;
  const used = new Set(articleImages(draft.content).map(image => image.assetId));
  const unused = assets.filter(asset => asset.uploaded && !used.has(asset.assetId));
  return (
    <section className="staff-news" aria-labelledby="staff-news-composer-heading">
      <p><a href="/admin/news/">← News administration</a></p>
      <header className="staff-news__composer-header">
        <h1 id="staff-news-composer-heading">{draft.id ? 'Edit News record' : 'New News draft'}</h1>
        <p aria-live="polite">{status}</p>
        {localDemo && <p className="staff-news__local-demo-notice"><strong>DO NOT PUBLISH:</strong> this is a local content demonstration. Its fixture media references are for editor preview only.{isStandaloneLocalDemo ? ' This development URL does not contact any service or database.' : ''}</p>}
      </header>

      <div className="staff-news__workspace">
        <details className="staff-news__settings" open inert={busy || Boolean(draft.id && !revision)}>
          <summary>Article settings</summary>
          <fieldset className="staff-news__fieldset" disabled={locked}>
            <label>Project ID<input value={draft.projectId} onChange={(event) => updateDraft({ projectId: event.target.value })} required /></label>
            <label>Category<input value={draft.category} onChange={(event) => updateDraft({ category: event.target.value })} required /></label>
            <label>Tags (space or comma separated)<input value={draft.tags} onChange={(event) => updateDraft({ tags: event.target.value })} /></label>
          </fieldset>
          <div className="staff-news__locale-row">
            <label>Editing locale<select value={selectedLocale} onChange={(event) => setSelectedLocale(event.target.value)}>{draft.content.map((entry) => <option key={entry.locale} value={entry.locale}>{entry.locale}</option>)}</select></label>
            {draft.content.length > 1 && !content.saved && <button type="button" onClick={removeSelectedLocale} disabled={locked}>Remove locale</button>}
          </div>
          <form className="staff-news__inline-form" onSubmit={addLocale}>
            <label>Add locale<input name="locale" placeholder="ja-JP" disabled={locked} /></label>
            <button type="submit" disabled={locked}>Add translation</button>
          </form>
        </details>

        <section className="staff-news-cover" aria-labelledby="cover-heading">
          {!cover && <img src="/OpenGraphFallback.png" alt="Default BigfootDS artwork" />}
          {coverPreview && <img src={coverPreview} alt={cover.alt} />}
          <div>
            <h2 id="cover-heading">Article cover</h2>
            <p aria-live="polite">{cover
              ? <>Banner and News card for {selectedLocale} · <strong>{cover.alt}</strong>{!coverPreview && ' (preview unavailable)'}</>
              : 'The banner and News card will use the default BigfootDS artwork.'}</p>
            <p>The first image in the article also appears on the banner and News card. A gallery or carousel counts from its first image.</p>
            {!locked && <p>Place the cursor in the article and choose <strong>+ Insert</strong> to add media. Select an image block to edit or move it.</p>}
          </div>
        </section>

        <fieldset className="staff-news__content" disabled={readOnly}>
          <legend>Article content</legend>
          <label>Title<input value={content.title} onChange={(event) => updateSelectedContent({ title: event.target.value })} maxLength="200" required /></label>
          <label>Summary<textarea value={content.summary} onChange={(event) => updateSelectedContent({ summary: event.target.value })} maxLength="600" rows="3" required /></label>
          <StaffNewsRichEditor
            assets={assets}
            key={`${draft.id ?? 'new'}-${selectedLocale}`}
            disabled={readOnly}
            document={content.document}
            onChange={(document) => updateSelectedContent({ document })}
            onUpload={localDemo ? undefined : uploadImage}
            onVideo={videoFromForm}
          />
        </fieldset>

        {!locked && unused.length > 0 && <p className="staff-news__unused" role="status">
          <strong>Uploaded but outside the article</strong> · {unused.map(asset => asset.alt).join(', ')}.
          {' '}These images are available in this tab only. Choose + Insert, select the image and insert it before saving.
        </p>}
        {!locked && !isStandaloneLocalDemo && <div className="staff-news__save">
          <button className="staff-news__primary-action" disabled={readOnly} type="button" onClick={() => void saveDraft()}>{localDemo ? 'Save local demo draft' : 'Save draft'}</button>
          {saveNotice?.error
            ? <div className="staff-news__save-error" role="alert" tabIndex={-1} ref={saveError}>
                <strong>{revision || !draft.id ? 'Could not confirm save' : 'Editing paused'}</strong>
                <p>{saveNotice.text}</p>
              </div>
            : <span role="status">{saveNotice?.text ?? (dirty ? 'Unsaved changes' : '')}</span>}
        </div>}
        {draft.id && !localDemo && <PublicationControls draft={draft} locked={locked} disabled={busy || dirty || !revision} onPublish={() => void publishNow()} onPublishHistorically={publishHistorically} onSchedule={schedule} onUnpublish={() => void unpublish()} />}
      </div>
    </section>
  );
}

function PublicationControls({ draft, locked, disabled, onPublish, onPublishHistorically, onSchedule, onUnpublish }) {
  if (draft.status === 'published') {
    return <button type="button" disabled={disabled} onClick={onUnpublish}>Unpublish News</button>;
  }
  if (locked) return null;
  return <section className="staff-news__publication" aria-labelledby="staff-news-publication-heading">
    <h2 id="staff-news-publication-heading">Publication</h2>
    <button type="button" disabled={disabled} onClick={onPublish}>Publish now</button>
    <form onSubmit={onSchedule}>
      <label>Publish at (your local time)<input name="publishAt" type="datetime-local" required /></label>
      <label>Unpublish at (optional, your local time)<input name="unpublishAt" type="datetime-local" /></label>
      <button type="submit" disabled={disabled}>Schedule publication</button>
    </form>
    <details className="staff-news__legacy-publication">
      <summary>Legacy article migration</summary>
      <p>Use this only when an existing article has a known original publication date. It makes the article public immediately and preserves that calendar date.</p>
      <form onSubmit={onPublishHistorically}>
        <label>Original publication date<input name="publishedOn" type="date" required /></label>
        <button type="submit" disabled={disabled}>Publish with historical date</button>
      </form>
    </details>
  </section>;
}

function createEmptyDraft(locale) {
  return {
    category: 'announcement',
    content: [{ document: emptyEditorDocument, locale, summary: '', title: '' }],
    projectId: 'website',
    status: 'draft',
    tags: ''
  };
}

function createEditableDraft(post) {
  return {
    ...post,
    content: post.content.map((entry) => ({
      document: entry.document === undefined ? createRichDocumentFromLegacy(entry.body) : createTiptapNewsDocument(entry.document),
      locale: entry.locale,
      // A source-only PUT retains translations. Only a local addition can be removed here.
      saved: true,
      summary: entry.summary,
      title: entry.title
    })),
    tags: post.tags.join(', ')
  };
}

function createRichDocumentFromLegacy(body) {
  const paragraphs = body.split(/\r?\n\s*\r?\n/).map((value) => value.trim()).filter(Boolean);
  return {
    content: paragraphs.map((value) => ({ content: [{ text: value.replace(/\s+/g, ' '), type: 'text' }], type: 'paragraph' })),
    type: 'doc'
  };
}

function splitTags(value) {
  return value.split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean);
}

function readYoutubeVideoId(value) {
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.hostname === 'youtu.be') return /^[A-Za-z0-9_-]{11}$/.test(url.pathname.slice(1)) ? url.pathname.slice(1) : undefined;
    if (url.hostname.endsWith('youtube.com')) {
      const id = url.pathname.startsWith('/embed/') ? url.pathname.split('/')[2] : url.searchParams.get('v');
      return id !== null && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function localTimeToIso(value) {
  const date = new Date(value);
  if (value === '' || Number.isNaN(date.getTime())) throw new EditorialNewsApiError('validation');
  return date.toISOString();
}

function readOptionalLocalTime(value) {
  return value === '' ? '' : localTimeToIso(value);
}

/**
 * Allows the browser-only content fixture only in a Vite development server.
 * Vitest uses the `test` mode rather than setting `DEV`, so it is included to
 * exercise the same no-network path in component tests; neither mode is part
 * of a production client build.
 *
 * @returns {boolean} Whether the current browser is a supported local development host.
 */
function isLocalEditorDevelopment() {
  const isDevelopmentMode = import.meta.env.DEV || import.meta.env.MODE === 'test';
  return isDevelopmentMode && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

function statusForError(error) {
  if (isSignInRejection(error)) return 'Your staff sign-in has ended. Please sign in again.';
  if (error instanceof EditorialNewsApiError && error.kind === 'not-found') return 'That News record no longer exists or is not available to this staff account.';
  if (error instanceof EditorialNewsApiError && error.kind === 'conflict') return 'The saved version has changed. Copy your edits before reopening the article in another tab to compare versions.';
  if (error instanceof EditorialNewsApiError && error.kind === 'translation') return 'Save the original language separately. Translation changes require review.';
  if (error instanceof EditorialNewsApiError && error.kind === 'validation') return 'MS-News did not accept that News change. Check the content and try again.';
  return 'News administration is not available right now. Please try again later.';
}

function isSignInRejection(error) {
  return (error instanceof BrowserAuthSessionError && ['rejected', 'stale', 'verification-required'].includes(error.kind))
    || (error instanceof EditorialNewsApiError && error.kind === 'rejected');
}
