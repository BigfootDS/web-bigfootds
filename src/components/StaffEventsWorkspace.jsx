import { useEffect, useRef, useState } from 'react';
import { BROWSER_AUTH_SESSION_STORAGE_KEY, BrowserAuthSessionError, clearStoredBrowserAuthSession } from '../lib/browser-auth-session.mjs';
import {
  StaffEventsApiError, canCopyStaffEvent, createStaffEventCandidate, generateStaffEventId,
  hasStaffBrowserSession, readStaffEventPreview, readStaffEventRevision, readStaffEventSelection,
  readStaffEventsPage, requestStaffEvents, staffEventHref
} from '../lib/staff-events-api.mjs';
import { EmailVerificationRequiredNotice } from './EmailVerificationRecovery.jsx';
import '../styles/staff-events.css';

/**
 * Client-only staff catalogue and immutable Event authoring workspace. Every
 * action re-verifies the selected browser session and is authorised by LiveOps.
 * Generations invalidate pending reads/previews when scope, session or fields
 * change. No service response is interpreted as HTML or executable JSON.
 *
 * @param {{apiBaseUrl?: string, authBaseUrl?: string, view?: 'dashboard' | 'editor'}} props Public origins and fixed shell mode.
 */
export default function StaffEventsWorkspace({ apiBaseUrl, authBaseUrl, view = 'dashboard' }) {
  const [scope, setScope] = useState({ projectId: '', configKey: '', revisionId: '' });
  const [inputs, setInputs] = useState({ projectId: '', configKey: '' });
  const [phase, setPhase] = useState('selection');
  const [status, setStatus] = useState('Choose a project to check staff access.');
  const [busy, setBusy] = useState(false);
  const [catalogue, setCatalogue] = useState(undefined);
  const [history, setHistory] = useState(undefined);
  const [revision, setRevision] = useState(undefined);
  const [recordEventId, setRecordEventId] = useState(undefined);
  const [identityResolved, setIdentityResolved] = useState(false);
  const [recordType, setRecordType] = useState(undefined);
  const [candidate, setCandidate] = useState(emptyCandidate);
  const [preview, setPreview] = useState(undefined);
  const [confirmation, setConfirmation] = useState(false);
  const generation = useRef(0);
  const activeController = useRef(undefined);
  const mounted = useRef(false);

  function invalidate() {
    generation.current += 1;
    activeController.current?.abort();
    setBusy(false);
    setPreview(undefined);
    setConfirmation(false);
  }

  function clearPrivateState() {
    setCatalogue(undefined);
    setHistory(undefined);
    setRevision(undefined);
    setRecordEventId(undefined);
    setIdentityResolved(false);
    setRecordType(undefined);
    setCandidate(emptyCandidate());
  }

  useEffect(() => {
    mounted.current = true;
    function sessionChanged(event) {
      if (event.type === 'storage' && event.key !== null && event.key !== BROWSER_AUTH_SESSION_STORAGE_KEY) return;
      if (event.type === 'focus') {
        try { if (hasStaffBrowserSession(window.localStorage)) return; } catch { /* Hide private data if storage is inaccessible. */ }
      }
      invalidate();
      clearPrivateState();
      setPhase('selection');
      setStatus('The browser session changed. Sign in if needed, then load the project again.');
    }
    window.addEventListener('storage', sessionChanged);
    window.addEventListener('focus', sessionChanged);
    try {
      const selected = readStaffEventSelection(window.location.search);
      setInputs({ projectId: selected.projectId, configKey: selected.configKey });
      if (selected.projectId && (view === 'dashboard' || selected.configKey)) void loadScope(selected);
    } catch {
      setStatus('The selection URL is invalid. Enter a project and configuration key below.');
    }
    return () => {
      mounted.current = false;
      generation.current += 1;
      activeController.current?.abort();
      window.removeEventListener('storage', sessionChanged);
      window.removeEventListener('focus', sessionChanged);
    };
  }, [apiBaseUrl, authBaseUrl, view]);

  async function perform(work, apply, action = 'read') {
    invalidate();
    const current = generation.current;
    const controller = new AbortController();
    activeController.current = controller;
    const isCurrent = () => mounted.current && generation.current === current;
    setBusy(true);
    try {
      const send = (input) => requestStaffEvents({ ...input, apiBaseUrl, authBaseUrl, storage: window.localStorage, isCurrent, signal: controller.signal });
      const result = await work(send);
      if (!isCurrent() || !hasStaffBrowserSession(window.localStorage)) return;
      apply(result);
    } catch (error) {
      if (!isCurrent() || (error instanceof StaffEventsApiError && error.kind === 'stale')) return;
      const verificationRequired = error instanceof BrowserAuthSessionError && error.kind === 'verification-required';
      const denied = verificationRequired || (error instanceof BrowserAuthSessionError && error.kind === 'rejected')
        || (error instanceof StaffEventsApiError && error.kind === 'rejected');
      if (denied) {
        clearPrivateState();
        setPhase(verificationRequired ? 'verification' : 'denied');
      } else if (!(error instanceof StaffEventsApiError && ['validation', 'conflict', 'not-found'].includes(error.kind))) {
        clearPrivateState();
        setPhase('unavailable');
      }
      setStatus(errorMessage(error, action));
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }

  async function loadScope(selected) {
    invalidate();
    clearPrivateState();
    setPhase('selection');
    if (!apiBaseUrl || !authBaseUrl) {
      setStatus('Staff Events are not configured in this deployment.');
      return;
    }
    const next = { projectId: selected.projectId.trim(), configKey: selected.configKey?.trim() ?? '', revisionId: selected.revisionId ?? '' };
    try { readStaffEventSelection(new URLSearchParams({ project: next.projectId, ...(view === 'editor' ? { key: next.configKey } : {}), ...(next.revisionId ? { revision: next.revisionId } : {}) })); }
    catch { setStatus('Use lowercase project/key identifiers, up to 80 characters.'); return; }
    if (!next.projectId || (view === 'editor' && !next.configKey)) {
      setStatus('Enter a project and, for authoring, a configuration key.');
      return;
    }
    setScope(next);
    setStatus('Checking staff access and loading the selected scope…');
    await perform(async (send) => {
      const page = await readStaffEventsPage(await send({ ...next, operation: view === 'dashboard' ? 'catalogue' : 'history' }),
        { projectId: next.projectId, ...(view === 'editor' ? { configKey: next.configKey } : {}) });
      const detail = next.revisionId ? await readStaffEventRevision(await send({ ...next, id: next.revisionId, operation: 'detail' }), { ...next, id: next.revisionId }) : undefined;
      return { page, detail };
    }, ({ page, detail }) => {
      if (view === 'dashboard') setCatalogue(page); else setHistory(page);
      setRevision(detail);
      const knownId = view === 'editor' ? (detail?.publicPresentation?.id ?? page.items.find((item) => item.configType === 'event_schedule' && item.publicPresentation)?.publicPresentation.id) : undefined;
      setRecordEventId(knownId);
      setIdentityResolved(Boolean(knownId) || !page.nextCursor);
      setRecordType(detail?.configType ?? (view === 'editor' ? page.items[0]?.configType : undefined));
      setCandidate({ ...emptyCandidate(), eventId: knownId ?? generateStaffEventId() });
      setPhase('ready');
      setStatus(page.items.length ? 'Staff records loaded. Saved revisions remain immutable.' : 'No records in this scope. You can prepare a new Event revision.');
      const parameters = new URLSearchParams({ project: next.projectId });
      if (view === 'editor') parameters.set('key', next.configKey);
      if (next.revisionId) parameters.set('revision', next.revisionId);
      window.history.replaceState(null, '', `${window.location.pathname}?${parameters}`);
    });
  }

  async function nextPage() {
    const page = view === 'dashboard' ? catalogue : history;
    if (!page?.nextCursor) return;
    await perform(async (send) => readStaffEventsPage(await send({ ...scope, operation: view === 'dashboard' ? 'catalogue' : 'history', cursor: page.nextCursor }),
      { projectId: scope.projectId, ...(view === 'editor' ? { configKey: scope.configKey } : {}) }), (next) => {
      if (view === 'dashboard') setCatalogue(next); else setHistory(next);
      if (view === 'editor') {
        const knownId = next.items.find((item) => item.configType === 'event_schedule' && item.publicPresentation)?.publicPresentation.id;
        if (knownId) {
          setRecordEventId(knownId);
          setIdentityResolved(true);
          setCandidate((previous) => ({ ...previous, eventId: knownId }));
        } else if (!next.nextCursor) setIdentityResolved(true);
      }
      setStatus('Next page loaded.');
    });
  }

  async function loadRevision(id) {
    setRevision(undefined);
    await perform(async (send) => readStaffEventRevision(await send({ ...scope, id, operation: 'detail' }), { ...scope, id }), (detail) => {
      setRevision(detail);
      setRecordType(detail.configType);
      if (detail.configType === 'event_schedule' && detail.publicPresentation) {
        setRecordEventId(detail.publicPresentation.id);
        setIdentityResolved(true);
        setCandidate((previous) => ({ ...previous, eventId: detail.publicPresentation.id }));
      }
      setScope((previous) => ({ ...previous, revisionId: detail.id }));
      window.history.replaceState(null, '', staffEventHref({ ...scope, revisionId: detail.id }));
      setStatus('Saved revision loaded read-only.');
    });
  }

  function updateCandidate(field, value) {
    invalidate();
    setCandidate((previous) => ({ ...previous, [field]: value }));
  }

  function copyRevision() {
    if (!revision || !canCopyStaffEvent(revision)) return;
    invalidate();
    setCandidate({ status: 'draft', startsAt: revision.startsAt, endsAt: revision.endsAt ?? '', schemaVersion: String(revision.schemaVersion),
      payload: JSON.stringify(revision.payload, null, 2), publicVisible: revision.publicPresentation !== undefined,
      eventId: recordEventId ?? revision.publicPresentation?.id ?? generateStaffEventId(), title: revision.publicPresentation?.title ?? '',
      summary: revision.publicPresentation?.summary ?? '', tags: revision.publicPresentation?.tags.join(', ') ?? '' });
    setStatus('Copied into an unsaved candidate. Choose a new valid window; the saved revision has not changed.');
  }

  function previewCandidate(event) {
    event.preventDefault();
    if (candidate.publicVisible && !identityResolved) {
      setStatus('Load the remaining revision history before preparing public Event presentation.');
      return;
    }
    let body;
    try { body = createStaffEventCandidate({ ...candidate, eventId: recordEventId ?? candidate.eventId }); }
    catch {
      setPreview(undefined);
      setConfirmation(false);
      setStatus('Check the candidate: use canonical UTC timestamps, a finite later end, valid JSON and bounded public copy. Scheduled starts must be future; a published window must be active now.');
      event.currentTarget.querySelector('[aria-describedby="staff-event-guidance"]')?.focus();
      return;
    }
    void perform(async (send) => readStaffEventPreview(await send({ ...scope, operation: 'preview', body }), { projectId: scope.projectId, candidate: body }), (result) => {
      setPreview({ result, candidate: body });
      setStatus('Preview valid at the displayed server time. Nothing was saved or reserved.');
    }, 'preview');
  }

  async function createRevision() {
    if (!preview || !confirmation) return;
    if (preview.candidate.publicPresentation && !identityResolved) return;
    const body = preview.candidate;
    await perform(async (send) => readStaffEventRevision(await send({ ...scope, operation: 'create', body }), scope), (saved) => {
      setRevision(saved);
      setRecordType(saved.configType);
      if (saved.publicPresentation) {
        setRecordEventId(saved.publicPresentation.id);
        setIdentityResolved(true);
        setCandidate((previous) => ({ ...previous, eventId: saved.publicPresentation.id }));
      }
      setStatus('New immutable revision created. Refresh history before preparing another candidate.');
    }, 'create');
  }

  function signOut() {
    invalidate();
    clearPrivateState();
    try { clearStoredBrowserAuthSession(window.localStorage); } catch { /* Private state has already been removed. */ }
    setPhase('denied');
    setStatus('Signed out on this browser. Staff data has been removed from this workspace.');
  }

  if (phase === 'verification') return <EmailVerificationRequiredNotice />;
  return <section className="staff-events" aria-labelledby="staff-events-heading">
    <header className="staff-events__header">
      <div><p className="staff-events__eyebrow">Staff workspace</p><h1 id="staff-events-heading">{view === 'dashboard' ? 'LiveOps Event catalogue' : 'Event revision authoring'}</h1>
        <p>Read saved history and create new revisions. Every request requires current administrator access.</p></div>
      <nav aria-label="Staff Events"><a href="/admin/live-ops/dashboard/">Catalogue</a><a href="/account/">Account</a></nav>
    </header>
    <form className="staff-events__scope" onSubmit={(event) => { event.preventDefault(); void loadScope(inputs); }}>
      <label>Project ID<input required value={inputs.projectId} maxLength={80} pattern="[a-z][a-z0-9._-]{0,79}" onChange={(event) => {
        invalidate(); clearPrivateState(); setPhase('selection'); setInputs((previous) => ({ ...previous, projectId: event.target.value }));
      }} /></label>
      {view === 'editor' && <label>Configuration key<input required value={inputs.configKey} maxLength={80} pattern="[a-z][a-z0-9._-]{0,79}" onChange={(event) => {
        invalidate(); clearPrivateState(); setPhase('selection'); setInputs((previous) => ({ ...previous, configKey: event.target.value }));
      }} /></label>}
      <button type="submit" disabled={busy}>Load {view === 'dashboard' ? 'project' : 'history'}</button>
    </form>
    <p role="status" aria-live="polite">{status}</p>
    {phase === 'denied' && <p><a href="/account/">Sign in</a> with an authorised administrator account, then load the scope again.</p>}
    {phase === 'ready' && <>
      <div className="staff-events__actions"><button type="button" onClick={signOut}>Sign out and clear staff data</button>
        {view === 'dashboard' && <a href={staffEventHref({ projectId: scope.projectId })}>Prepare a new Event</a>}</div>
      {view === 'dashboard' ? <>
        <h2>Configuration records</h2>
        <ul className="staff-events__records">{catalogue?.items.map((item) => <li key={item.configKey}><article>
          <h3><a href={staffEventHref(item)}>{item.configKey}</a></h3><p>{item.latestRevision.configType} · {item.latestRevision.status}</p>
          <p>{item.latestRevision.publicPresentation?.title ?? 'No public presentation'}</p><p>Latest revision: {item.latestRevision.createdAt}</p>
        </article></li>)}</ul>
        {catalogue?.items.length === 0 && <p>No configuration records found for this project.</p>}
      </> : <>
        <h2>Saved revision history</h2>
        <ul className="staff-events__records">{history?.items.map((item) => <li key={item.id}><button type="button" disabled={busy} onClick={() => void loadRevision(item.id)}>
          {item.status} · {item.createdAt} · {item.id}
        </button><p>{item.publicPresentation?.title ?? item.configType}</p></li>)}</ul>
        {history?.items.length === 0 && <p>No saved revisions for this key.</p>}
      </>}
      {(catalogue?.nextCursor || history?.nextCursor) && <button type="button" disabled={busy} onClick={() => void nextPage()}>Next page</button>}
      {view === 'editor' && <>
        {revision && <section className="staff-events__saved" aria-label="Saved revision">
          <h2>Saved revision, read-only</h2><p>{revision.id} · {revision.status}</p>
          <pre>{JSON.stringify(revision, null, 2)}</pre>
          {canCopyStaffEvent(revision)
            ? <button type="button" disabled={busy} onClick={copyRevision}>Copy into new candidate</button>
            : <p>This record cannot be copied here. Non-Event records and legacy non-opaque Event IDs remain read-only; no ID migration is performed.</p>}
        </section>}
        {recordType && recordType !== 'event_schedule' ? <p>This configuration key is read-only here. Choose an unused key for a new Event.</p>
          : recordEventId && !/^evt_[a-f0-9]{32}$/.test(recordEventId) ? <p>This legacy Event key remains read-only because its public ID cannot be migrated automatically.</p> : <section className="staff-events__candidate" aria-labelledby="staff-event-candidate-heading">
          <h2 id="staff-event-candidate-heading">New immutable Event candidate</h2>
          <p id="staff-event-guidance">Saved records cannot be edited or cancelled early. Use a finite UTC end. Metadata-only changes with otherwise identical content/window/status may conflict; overlapping published or scheduled windows are rejected.</p>
          <form onSubmit={previewCandidate}>
            <fieldset disabled={busy}>
              <legend>Revision and UTC window</legend>
              <label>Status<select value={candidate.status} onChange={(event) => updateCandidate('status', event.target.value)}>
                <option value="draft">Draft, private</option><option value="scheduled">Scheduled, future start</option><option value="published">Published, active now</option>
              </select></label>
              <label>Schema version<input type="number" min="1" step="1" required value={candidate.schemaVersion} onChange={(event) => updateCandidate('schemaVersion', event.target.value)} /></label>
              <label>Starts at (UTC)<input aria-describedby="staff-event-guidance" required placeholder="2026-11-16T01:00:00.000Z" value={candidate.startsAt} onChange={(event) => updateCandidate('startsAt', event.target.value)} /></label>
              <label>Ends at (UTC, required)<input required placeholder="2026-11-16T02:00:00.000Z" value={candidate.endsAt} onChange={(event) => updateCandidate('endsAt', event.target.value)} /></label>
              <label>Configuration payload (JSON, maximum 32 KiB)<textarea required rows={8} value={candidate.payload} onChange={(event) => updateCandidate('payload', event.target.value)} /></label>
            </fieldset>
            <fieldset disabled={busy}>
              <legend>Explicit public Event copy</legend>
              {!identityResolved && <p>Public Event identity is unresolved. Load older history before adding public presentation; unseen revisions may already own an Event ID.</p>}
              <label className="staff-events__check"><input type="checkbox" disabled={!identityResolved} checked={candidate.publicVisible} onChange={(event) => updateCandidate('publicVisible', event.target.checked)} />Include public presentation when active</label>
              {candidate.publicVisible && <>
                <label>Opaque Event ID<input required value={recordEventId ?? candidate.eventId} pattern="evt_[a-f0-9]{32}" readOnly={Boolean(recordEventId)} onChange={(event) => updateCandidate('eventId', event.target.value)} /></label>
                <label>Public title<input required maxLength={160} value={candidate.title} onChange={(event) => updateCandidate('title', event.target.value)} /></label>
                <label>Public summary<textarea required maxLength={600} rows={3} value={candidate.summary} onChange={(event) => updateCandidate('summary', event.target.value)} /></label>
                <label>Public tags (comma-separated, up to 12)<input value={candidate.tags} onChange={(event) => updateCandidate('tags', event.target.value)} /></label>
              </>}
            </fieldset>
            <button type="submit" disabled={busy}>Validate and preview</button>
          </form>
        </section>}
        {preview && <section className="staff-events__preview" aria-label="Advisory preview">
          <h2>Advisory preview</h2><p>Evaluated at {preview.result.evaluatedAt}. Nothing has been saved, published or reserved. Creation can still conflict.</p>
          {preview.result.publicEvent ? <article><h3>{preview.result.publicEvent.title}</h3><p>{preview.result.publicEvent.summary}</p>
            <p>{preview.result.publicEvent.startsAt} to {preview.result.publicEvent.endsAt}</p><p>Candidate presentation only; this is not a public availability result.</p></article>
            : <p>This candidate has no public Event presentation.</p>}
          <label className="staff-events__check"><input type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} />I understand this creates an immutable revision and cannot cancel it before its end.</label>
          <button type="button" disabled={busy || !confirmation} onClick={() => void createRevision()}>Create immutable revision</button>
        </section>}
      </>}
    </>}
  </section>;
}

function emptyCandidate() {
  return { status: 'draft', startsAt: '', endsAt: '', schemaVersion: '1', payload: '{}', publicVisible: false, eventId: '', title: '', summary: '', tags: '' };
}

function errorMessage(error, action) {
  if (error instanceof BrowserAuthSessionError && error.kind === 'verification-required') return 'Verify your email before continuing.';
  if ((error instanceof BrowserAuthSessionError && error.kind === 'rejected') || (error instanceof StaffEventsApiError && error.kind === 'rejected')) return 'Staff access was denied. Sign in with an authorised administrator account.';
  if (error instanceof StaffEventsApiError) {
    if (error.kind === 'validation') return 'The service rejected the candidate or selection. Check its fields and UTC window; entered values have been kept.';
    if (error.kind === 'conflict') return 'This candidate conflicts with an existing revision, window or Event ID. Metadata-only changes can also conflict. Refresh history before trying a different candidate.';
    if (error.kind === 'not-found') return 'That revision is unavailable in this project and key.';
    if (error.kind === 'invalid-response') return 'An unsafe or unexpected service response was hidden.';
    if (error.kind === 'configuration') return 'Staff Events are not configured in this deployment.';
  }
  return action === 'create' ? 'Creation could not be confirmed. Refresh history before retrying; the earlier request may have succeeded.' : 'Staff Events are temporarily unavailable. Try loading the scope again.';
}
