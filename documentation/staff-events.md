# Staff Event workspace

Staff can inspect configuration records, read immutable revision history, validate an Event candidate and create a new finite-window revision. The website owns presentation; MS-LiveOpsConfig owns data validation, current administrator authorisation, identity reservation and transactional creation.

## Fixed routes and selected scope

| Route | Purpose |
| --- | --- |
| `/admin/live-ops/dashboard/?project=<projectId>` | Paginated per-project configuration summaries. |
| `/admin/live-ops/events/?project=<projectId>&key=<configKey>` | History and new Event candidate for the selected key. |
| The Event route with `&revision=<UUID>` | Read one saved revision in that project/key. |

Project/key values are lowercase stable identifiers, up to 80 characters. Revision IDs are UUIDs and are distinct from public `evt_` Event IDs. Query values select records only; credentials and payloads never enter these URLs. Missing or invalid selection shows an editable scope form. These fixed routes do not require a static-host rewrite for each future record.

Both pages hydrate with `client:only="react"`. Generated HTML includes a no-JavaScript explanation and public deployment origins, with no staff records, tokens or authoring form. Hiding these routes from public navigation is a presentation choice; the service authorises every read and mutation.

## Session and service requests

Use the existing account page to sign in. The staff workspace uses the selected browser access/refresh pair and calls MS-Auth's existing verification/renewal endpoint before each service request. The LiveOps-specific adapter sends only `accessToken` and `refreshToken` as the human credential headers, without relying on MS-News' bearer transport. MS-LiveOpsConfig removes credential headers and derives the administrator from its separate service-to-service MS-Auth attestation.

Requests use `credentials: omit`, `cache: no-store`, `referrerPolicy: no-referrer` and `redirect: error`. A service `401`/`403` receives one verification/renewal and one retry. Network errors do not automatically retry creation: the UI asks staff to inspect history because an unconfirmed write may have succeeded. Unverified users receive the existing manual email-verification recovery link. Other denied users see no authoring controls or records.

Pending work is invalidated when project/key selection changes, the component unmounts, local sign-out occurs or another tab changes the stored session. Guarded verification storage prevents a delayed response from overwriting a newer sign-in or restoring removed tokens. Candidate form values stay transient. Sign-out clears saved staff data and unsaved candidates from the workspace; it does not claim to revoke an MS-Auth server session.

## Reviewed API boundary

All paths below start with `/api/v1/projects/:projectId/configs` and require current canonical-admin attestation.

| Method and suffix | Result |
| --- | --- |
| `GET /` | `{ items: [{ projectId, configKey, latestRevision }], nextCursor? }`, with payload-free revision summaries. |
| `GET /:configKey/revisions` | `{ items: [revisionSummary], nextCursor? }`. |
| `GET /:configKey/revisions/:revisionId` | `{ revision }`, scoped to project, key and UUID. |
| `POST /:configKey/preview` | `{ preview: { valid: true, advisory: true, evaluatedAt, publicEvent? } }`; zero persistence or reservation. |
| `POST /:configKey/revisions` | Existing immutable-create API, returning `201 { revision }`. |

The catalogue is ordered by key; history is ordered by creation time and UUID. The website requests 20 records per page and follows the service's bounded opaque cursor with a Next page action. Parsers reject unexpected fields, wrong scopes, invalid identifiers and payload-bearing summaries. Error categories use safe local text and never display a raw service message.

## Authoring limits

The UI only creates `event_schedule` candidates. Other configuration types remain readable. A saved revision can be copied into an unsaved candidate where its Event identity is compatible. Copying does not edit, publish or cancel the original.

Enter canonical UTC timestamps, including milliseconds and `Z`, such as `2026-11-16T01:00:00.000Z`. Every UI candidate needs an end later than its start. A scheduled start must be future; a published candidate must be active now. Payloads are JSON data, limited to 32 KiB and depth 12, with prototype-sensitive keys rejected. The service remains authoritative at submission time.

Public title, summary and tags are a separate explicit opt-in projection. A new record receives a cryptographically random `evt_` identifier; later revisions retain the existing record's identity, including when copying an older private revision. A successful first public creation locks the accepted identity immediately. If a history page has no public ID but more pages remain, public authoring stays disabled until an existing identity is found or all history pages have been inspected. Reading a scoped revision with established presentation can also resolve that identity. Records with legacy non-opaque public IDs remain read-only. This workspace neither migrates them nor invents a replacement record/window.

Preview validates against current server time and conflicts. A displayed public presentation is candidate text, including for a draft; it is not a public availability result. Any form change removes preview and confirmation. Creation requires both a successful preview and explicit acknowledgement of immutable persistence and the lack of early cancellation.

The existing duplicate fingerprint omits schema version and public-presentation metadata. Changing only those fields can still return `409`; a future edit workflow needs a separately reviewed model. Published/scheduled overlap and Event-ID collisions also return conflicts. The workspace preserves entered values so staff can inspect history and prepare a valid new candidate. There is no archive, hard delete, early withdrawal, automatic ID migration or rollback action here. A finite end is the supported deactivation boundary in this slice.

## Local checks

Use Node 24 for these checks. No production identity, mail, `.env` or database is needed for the website tests:

```powershell
npm test
npm exec -- astro check
npm run test:build
```

The last command starts a loopback-only public API fixture, builds the website and checks both staff shells alongside the existing account/News regressions. It permits only the two public snapshot requests; any editorial build request fails the check. Do not replace this with a plain `npm run build` aimed at production for local acceptance.

For the actual service/website contract, first build the approved MS-LiveOpsConfig source with `npm run build`, then supply its test-only fixture module's absolute path:

```powershell
npm run test:staff-events-contract -- 'C:/GitHubDesktopRepos/BigfootDS/ms-liveopsconfig/dist/tests/helpers/staffContractFixture.js'
```

The path above describes the normal local service checkout; an isolated worktree uses its own absolute path. This optional command accepts a built module path, never a production endpoint or credential. It starts real HTTP handlers with injected fake Auth/persistence on loopback, then checks summaries/history/UUID detail, zero-write preview, creation/conflicts, scoped denial and anonymous no-leak projection. It supplements the service's real MongoDB replica-set concurrency tests; it does not replace them.

## Production prerequisites and release order

These are instructions for a separately approved release. No application/provider setting is changed by local source delivery.

1. Confirm the existing MS-LiveOpsConfig Cloud Run project, region, service name and deployment identity. Actual GCP project/region/identity values are **input required** in the delivery runbook; this website does not introduce a new Cloud Run service, bucket, IAM binding or credential pair.
2. Release the accepted MS-LiveOpsConfig staff routes and retain its previously unpublished Event-detail fixes. Confirm a transaction-capable `MONGODB_URI`, `MS_AUTH_BASE_URL`, sender credential reference `MS_AUTH_SERVICE_TOKEN` and matching MS-Auth receiver reference `ACCEPT_MS_LIVEOPSCONFIG_SERVICE_TOKEN`. Keep values in the existing private configuration destinations. Any additive read indexes are owned and documented by the service; no destructive index migration is included.
3. Confirm service `CORS_ALLOWED_ORIGINS` includes exactly `https://bigfootds.com`, retaining other deliberately approved origins. Browser preflight must permit `accessToken`, `refreshToken` and JSON content type. Unrelated origins must receive no permission. A broad wildcard or website-held service token is not a substitute.
4. Reuse the existing GitHub variable `MS_LIVEOPSCONFIG_BASE_URL`, mapped by the Pages workflow to `PUBLIC_MS_LIVEOPSCONFIG_BASE_URL`. Reuse the existing Auth mapping. They are public bare HTTPS origins; no new organisation variable, secret or host is required. Confirm the service release before the separately approved website main push, which triggers Pages deployment. The existing hourly refresh is also retained.
5. Preserve the existing browser-session hardening constraints, including the documented hosting/edge Content Security Policy follow-up. This slice does not configure hosting/security headers, redesign token storage, expose staff routes publicly in navigation or enable a new role policy.

Human actions are approval of the release targets/automatic workflow effects, provision of unknown actual GCP targets, and any credential entry or provider decision required by existing service setup. An agent may perform specifically approved configuration/release operations afterwards. No new database backfill, DNS change, Postmark template or external provider action is required by this website feature.

## Authorised smoke checks and rollback

Before credentialed tests, verify both static shells load, an anonymous visitor receives no staff data, and a non-admin request is denied. With separately authorised disposable staff fixtures, inspect a project, page its history, read a scoped revision and confirm preview changes no records. Verify the exact browser-origin preflight and denied-origin result.

Only with explicit production mutation authority, create a uniquely named finite-window test Event and inspect its staff history and anonymous projection. Capture the record/key/window and expected expiry without recording tokens. Public pages may lag the API until the next static refresh; candidate preview does not imply a public page exists. No live Event or other production content is created by local tests.

For source rollback, disable use of the new workspace or revert/redeploy the website first, then restore the previously known-good service revision if needed. The exact known-good Cloud Run/Pages revisions must be recorded by the release operator. Source rollback does not cancel or erase an immutable Event already accepted by the service. Its configured end and retained history still apply; there is no early-cancellation/data-reset procedure in this delivery. Do not use destructive Git/database changes as a rollback shortcut.
