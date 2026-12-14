# BigfootDS Website

HTML, CSS, JS, and other files relevant to the BigfootDS website.

This is currently deployed to:

- [bigfootds.com](https://bigfootds.com/)

## Purpose

Purpose of the repo: education!

Purpose of the web-app: business!

I need a web client for the back-ends that I'm building so that my customers (of my videogames) can do appropriate things with their user data and game data.

Building this as a classroom example / optional extra-curricular example project means that:

1. I can create time to work on this thing.
2. I can show students some cool functionalities and ways of working.

The repository of this front-end web-app is publicly visible since it holds no API keys or other sensitive data - the back-end servers / microservices will remain private though, as they do have keys and security logic that would become useless if it were public. White-label projects of the back-ends will be made during classes, it's really not special - but things like the JWT decryption keys cannot be shared.

## Core website journeys

The BigfootDS wordmark links to Home. The header links to About, News, Events, Projects and Account. On phones, Menu shows the account area and the main destinations. With a saved session it requests the owner’s display name, picture and nameplate from MS-Accounts when opened. Sign out asks for confirmation before clearing this browser’s local session. Profile lookup and staff administration stay outside the main menu.

Home lists up to three published stories beside up to three games. Phones show News first. An empty News snapshot hides the column. Roboto ships with the site, with Noto Sans JP for Japanese text. Instants display in local time with a UTC fallback. Hover, focus or tap a time to see UTC. A date such as a project release keeps its published day.

Use `/sitemap/` for the public directory and `/sitemap-index.xml` for crawlers. `/policies/` links to the three existing store documents. Contact offers social links, email and the [independent Support form](https://support.bigfootds.com/). The 404 page offers Home and Sitemap.

### Project catalogue

`/work/` redirects to `/projects/`. Each file in `src/content/projects/` supplies a section (Games, Software or Libraries and packages), a short purpose or genre, optional artwork and HTTPS quick links. Assign a unique `featuredOrder` to promote a game. The lowest three numbers appear on Home. Promotion is independent of availability.

Search matches titles and descriptions. The `availability` filter uses the presence of a publication date. The `sort` parameter orders each shelf by newest, oldest or title. **View all** expands a shelf. Applying a filter shows all matches. Without JavaScript the complete directory is visible.

## Trying Account locally

Run `npm run dev` and open `/account/?preview=1` on the printed address. The development preview uses a fictional account. Try profile setup, edit River, search for Ash, manage requests, try the displayed sample code and compare sign-out choices. Refresh to reset. Preview actions use memory only. They never use the browser's saved account or the account services. The fixture build checks that preview data stays out of the deployment.

The local branch lacks the Windows checkout's remote session and friend code clients. Only this browser can sign out through the current Account screen. Keep the shared ID fallback separate from codes. The code preview offers copy on issue, replacement and revocation. A code cannot be copied again after leaving the panel. Reconcile both clients before release.

## Browser account sessions

`/account/` is the direct-client account-management screen. It brings the MS-Auth sign-in controls and the MS-Accounts self-profile editor together without merging their responsibilities. On a successful sign-in it retains only the returned access-token and refresh-token pair in the visitor's `localStorage`; the password, email, raw service errors, and tokens do not belong in the URL, static output, rendered HTML, analytics, or browser-visible error copy. Sign-out removes the local pair only. MS-Auth remains responsible for the persisted refresh-token state, while MS-Accounts remains responsible for profile data.

This follows the selected BigfootDS client model, not a cookie or session-broker model. Browser storage is readable by same-origin JavaScript, so an XSS defect has a larger impact than with an HttpOnly cookie. Keep authenticated surfaces free of unreviewed third-party scripts, and follow the [OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) when extending this boundary. The static GitHub Pages deployment cannot presently configure response security headers, so a reviewed edge or hosting-level Content Security Policy remains a required hardening follow-up. Do not add a permissive meta policy as a substitute.

Only the sign-in form appears while signed out. Failed sign-in keeps the email and clears the password. When another tab changes or ends the login, Account hides the owner data. A late verification response cannot restore a removed pair or replace a newer one. Sign-out requires confirmation on Account and in the mobile menu.

The account island does not attempt the current OAuth flow. Its existing redirect transport places an access token in an OAuth `state` query value, which conflicts with this website's no-token-in-URL rule. A separate reviewed OAuth redesign is required before an OAuth callback is added here.

For local testing, set the non-secret public browser value to a bare HTTPS origin, or a loopback HTTP origin:

```powershell
$env:PUBLIC_MS_AUTH_BASE_URL = 'http://localhost:3000'
npm run dev
```

The production value derives from the existing canonical GitHub organisation variable `MS_AUTH_BASE_URL`; do not create a second unrelated base-URL variable. The Pages workflow maps it to Astro's public `PUBLIC_MS_AUTH_BASE_URL` build value. MS-Auth still needs the exact deployment value `CORS_ALLOWED_ORIGINS=https://bigfootds.com` before a browser request can succeed. Use the exact HTTPS origin, no wildcard, path, or trailing route. The browser requests omit cookies, disable caching, and use [a no-referrer policy](https://developer.mozilla.org/en-US/docs/Web/Security/Practical_implementation_guides/Referrer_policy).

MS-Auth handles sign-in and verification. The profile and relationship sections below cover the other services that receive a pair.

| Action | Request contract |
| --- | --- |
| Sign in | `POST /v1/users/public/login` with JSON email and password; MS-Auth returns the token pair. |
| Verify or renew | `GET /v1/users/protected/verify` with `accessToken` and `refreshToken` headers. A renewed access token preserves the existing refresh token if MS-Auth omits one. |

Do not reuse those header names blindly for another microservice. Each future authenticated browser feature must document and test that service's pair transport before it makes a request. Public news and Events remain anonymous and fully usable without a session.

## Staff Event authoring

`/admin/live-ops/dashboard/` lists a chosen project's configuration records. `/admin/live-ops/events/?project=<projectId>&key=<configKey>` shows revision history and prepares new `event_schedule` revisions. An optional `revision=<UUID>` selects a saved revision. These are fixed, client-only shells suitable for the existing static host; staff content is fetched after hydration and never generated into website HTML. The routes remain outside public navigation.

MS-LiveOpsConfig attests administrator access for every request. Its website adapter verifies/renews the established MS-Auth session, sends the pair in `accessToken` and `refreshToken` headers without a browser `Authorization` header, and retries an authorisation denial at most once. Calls omit cookies, disable caching/referrers and reject redirects. Local sign-out, cross-tab session changes and scope changes discard pending results; a delayed verification cannot restore a signed-out or replaced session.

The workspace validates a complete candidate through the service before offering explicit creation confirmation. Preview is advisory and reserves nothing. Saved revisions remain immutable, new UI candidates require a finite UTC end, and early cancellation/archive/rollback is unavailable. Existing metadata-only duplicate conflicts and overlapping published/scheduled windows remain service decisions. Existing opaque Event IDs are retained; legacy non-opaque Event keys and other configuration types are read-only in this Event editor. No ID migration is performed.

The existing `PUBLIC_MS_LIVEOPSCONFIG_BASE_URL` and `PUBLIC_MS_AUTH_BASE_URL` build mappings are reused. See [staff Event setup and release instructions](documentation/staff-events.md) for exact API boundaries, local checks, production prerequisites, smoke checks and rollback limits. Source completion does not configure or deploy the service or website.

## Account creation and email verification

`/account/register/` submits only email and password after checking the local confirmation. Auth returns generic `202` acceptance without a normal session. `/account/verify-email/` accepts a manually pasted 32-character hexadecimal code in a fixed JSON POST. Codes expire after 24 hours, are single-use and are invalidated by a deliberate replacement. The website never reads a code from a URL, stores one or signs in automatically after verification.

The verification page also requests a replacement through `POST /v1/users/public/email-verification-requests` with JSON email. Its neutral confirmation applies to unknown, verified, account-throttled and failed-delivery cases. Auth enforces a 60-second cooldown, five resends per account per hour and 30 requests per IP per hour; valid anonymous signup/resend responses use its uniform response window. Pending controls reject duplicate submissions and the form offers expiry/resend/support guidance without raw service details.

Normal Auth access now requires current verified-email state, including existing unverified accounts and stale token pairs. The website clears a verification-rejected stored session and directs the visitor to the manual/resend flow. Profile, Connections and staff News panels hide their protected controls and show the same recovery link when this happens. Successful verification returns to explicit sign-in and profile creation. Passwords, email, codes and raw server errors remain transient; only a valid normal token pair enters the established browser session record.

Requests omit cookies/referrers, reject redirects and disable caching. The website never calls MS-Email/Postmark or receives a service credential. The existing canonical service origin mappings and exact Accounts CORS configuration are unchanged. The Auth contract, website and local Email template copy need a separately approved coordinated release; the new Auth encryption key and Postmark publication are production checkpoints. The old website expects eight-character codes, so normal independent pushes do not provide an atomic onboarding rollout.

## Password recovery

`/account/forgot-password/` and `/account/reset-password/` are anonymous MS-Auth screens. They use the same non-secret `PUBLIC_MS_AUTH_BASE_URL` build value as the normal sign-in screen. The website never contacts MS-Email or Postmark, and it has no email-provider or service credential.

The request screen sends `POST /v1/users/public/password-reset-requests` with JSON `{ "email": "..." }`. For every valid-shaped email, it presents the same accepted message. That is deliberate: the screen must not disclose whether the address has a local-password account, an OAuth-only account, an unverified account, or no account at all.

MS-Auth sends its one-time reset token in the link fragment, shaped like `/account/reset-password/#token=<opaque-token>`. A browser does not include the fragment in an HTTP request, but the reset page still removes it from the current history entry as its client-only component starts. It retains the validated token only in component memory, never in local storage, page HTML, a query string, analytics, or a referrer. It then sends `POST /v1/users/public/password-resets` with JSON `{ "token": "...", "password": "..." }` using omitted cookies, `no-store`, an error-on-redirect policy, and no referrer.

The website checks the displayed password rules and matching confirmation before the request. MS-Auth owns the actual password-policy, token-expiry, single-use, and refresh-token-revocation decisions. A successful reset does not sign the visitor in. They return to `/account/` and sign in with the new password. The security constraints follow the [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Profiles and connections

`/profiles/?name=Display%20Name` looks up the public-safe profile returned by MS-Accounts. It sends no token and never receives an MS-Auth user ID, private social link, relationship state, or staff data. The result is deliberately query-addressable because this static host cannot generate an unbounded route for every future display name.

`/account/profile/` remains a compatibility URL and immediately directs visitors to `/account/`; it is not a separate primary journey. The self-profile editor sends the selected access token as `Authorization: Bearer`, `accessToken`, and sends `refreshToken` alongside it. MS-Accounts retains its established bearer validation and does not persist or forward the browser refresh token. The editor submits only MS-Accounts' editable fields: display name, biography, nameplate, profile-picture layer URLs, tag, and the complete visibility-aware social-link collection.

First-time setup keeps display name, picture and nameplate in memory until the final preview. The existing editor also supports optional About me text and ordered social links. The preview omits private links and blank biographies. Save creates the profile with `POST /profiles` and applies its layers with `PATCH /profiles/me`. A failed second step can retry the update in place. The six starter images live under `public/profiles/`. Store the canonical HTTPS URLs in the two existing picture fields. The website uses the background behind the nameplate and the foreground as the portrait. Custom HTTPS URLs remain available.

Find players shows one exact match before opening the public view. The owner alone gets an optional friend count from UserRelations. Public lookup has no activity or count fields. No account ID, game settings, requests or staff actions appear there.

`/account/connections/` is separate because relationships are owned by MS-UserRelations, not profile data. Its requests send the pair in `accessToken` and `refreshToken` headers, without a client `Authorization` header; that service derives the caller through its MS-Auth introspection boundary. The relationship API returns opaque account IDs. Visible friends and pending requests use anonymous `GET /profiles/by-auth-user/:authUserId` lookups to show public nameplates. Blocked accounts skip this lookup. Missing profiles leave the ID and actions available. Changing lists cancels unfinished lookups. Public profile data intentionally cannot map a display name to such an ID, so friend and block actions require an account ID shared through another agreed product flow. The website does not infer a relationship from a profile or expose a public friends list.

Friends shows the four counts and the first service page for each list. Delete request sends a decline. Block is separate and needs confirmation. Accept, remove, cancel and unblock act on the selected entry. A rejected read can renew once. Changes are never replayed automatically. See `test/account-views.component.test.jsx` and `test/profile-social-panels.component.test.jsx` for the service fixtures and failure cases.

These browser routes fail closed as unavailable when their public build value is absent. The Pages workflow now maps the existing canonical organisation variables into `PUBLIC_MS_ACCOUNTS_BASE_URL` and `PUBLIC_MS_USERRELATIONS_BASE_URL`. They are Astro build details, not new organisation variables. Before release, configure each deployed service's exact `CORS_ALLOWED_ORIGINS` for `https://bigfootds.com` through a separately approved operational change. The Accounts workflow's source mapping is prepared in the companion release branch; MS-UserRelations already supports the variable. Keep MS-Auth's exact origin configuration in place as well. All three browser callers omit cookies, use `no-store`, and apply a no-referrer policy.

## Build Your Own

This project is based on the "Astro Starter Kit: Blog" project template. Make your own with this command in your NodeJS-ready terminal:

```sh
npm create astro@latest -- --template blog
```

## Local development requirements

The current Astro 7 toolchain requires Node.js 22.12 or newer and npm 9.6.5 or newer. The deployment workflow uses the current Node LTS release, so use a matching or newer local runtime before installing dependencies.

Start from the lockfile with `npm ci`. Then run `npm test` for the Node and component suites. `npm run build` needs the documented non-secret public service origins because it refreshes the News and Event snapshots before generating static pages.

Features:

- ✅ Minimal styling (make it your own!)
- ✅ 100/100 Lighthouse performance
- ✅ SEO-friendly with canonical URLs and OpenGraph data
- ✅ Sitemap support
- ✅ RSS Feed support
- ✅ Markdown & MDX support

This project does have a few other things added to it beyond the basic blog template, but you can compare the differences yourself as part of your education. Things like `package.json` and any config files will be very worthwhile to dig into! 😉

## Public news publishing

MS-News remains the editorial source of truth. This website turns its public, locale-selected list response into an ignored build-time snapshot, then uses that snapshot to generate static `/news/` pages. The public News experience has no browser credentials. The separate staff News composer below makes direct, attested browser requests and never has a service token.

Set the non-secret GitHub organisation or repository variable `MS_NEWS_BASE_URL` to the bare public MS-News HTTP(S) origin. Do not include a path, query, fragment, or credentials. The Pages workflow uses that one canonical value for both the server-side snapshot sync and Astro's `PUBLIC_MS_NEWS_BASE_URL` staff-composer build value. It is not a second GitHub variable. For local work, set the same environment variable before running:

```powershell
npm run news:sync
npm run build
```

`npm run build` runs the sync first and fails with an actionable message when the variable is missing. The sync requests only `GET /api/v1/news` with `locale=en-AU` and a page size of 50, follows opaque cursors, validates the public DTO, and atomically replaces `src/generated/public-news.json`. That ignored file is not canonical content. A post that was unpublished or expired in MS-News is removed only after the next successful refresh and deployment. A static site cannot revoke an already deployed page immediately.

The build request is server-to-server, so MS-News does not need a browser CORS origin for this particular path. Keep `CORS_ALLOWED_ORIGINS` limited to actual browser callers. If a later approved feature adds browser API calls, add the exact website origin to that service's deployment configuration at that time.

### Rich articles and media

The snapshot accepts either a legacy plain-text body or MS-News’ bounded `tiptap-json-v1` document format. The website validates that document independently before rendering it: it permits only the documented headings, paragraphs, lists, quotes, horizontal rules, text marks, verified image references, image galleries, and YouTube video IDs. It does not interpret article HTML, arbitrary image URLs, base64 data, or arbitrary embeds.

Images resolve through MS-News’ public `/api/v1/news/media/{assetId}` delivery route, never a bucket URL stored in a document. The service checks that the opaque asset is still referenced by a currently visible post before creating a short-lived Cloud Storage redirect. A single image remains an ordinary link; galleries work without JavaScript as image links and then enhance into a keyboard-accessible lightbox with thumbnails, zoom, and fullscreen controls. YouTube embeds use the privacy-enhanced `youtube-nocookie.com` host and a validated video ID.

The staff editor preserves empty paragraphs, including a trailing blank line, when saving a rich article. It encodes each as a paragraph containing a space, which the existing MS-News document contract accepts. Each translation still needs readable text or an image with alt text; a completely blank article cannot be saved.

The three historical articles were recreated in MS-News with their original dates after the December 2026 database cutover. Their old dated slugs and previous News ID URLs generate small HTML redirect pages with a canonical link and a visible fallback link to the recreated records. GitHub Pages serves static files, so these are immediate meta-refresh redirects, not claimed HTTP 301 responses. A redirect is generated only while its target exists in the validated public snapshot; an old ID that is itself public remains a canonical article rather than becoming an alias. The next build removes the aliases when their target is unpublished. RSS uses the same MS-News snapshot and canonical article URLs. The old blog collection and three editable Markdown/MDX copies have been removed; their history remains in Git. Staff author new content through the authenticated MS-News editor.

`npm test` includes a deterministic component journey through registration, email-code verification, sign-in, profile creation/editing, renewal, local sign-out and password recovery. It uses contract fixtures rather than production credentials, mail or user records. Existing staff News tests cover denied access, editor documents and safe media previews. A controlled real-email account journey and credentialed staff publish/upload verification remain release checks that require separate approval.

`npm run test:build` runs the full build pipeline against a loopback-only fixture server. It checks the featured games, project links, policy URLs, Contact, the Event recovery view, News gallery markup, all three generated redirects and canonical article targets, the canonical RSS links and escaping, client-only onboarding shells, and that the build calls only the two public fixture APIs. It replaces ignored snapshots and `dist` with fixture output. Use the normal configured `npm run build` for release output; fixture output is for local verification only.

### Staff News administration

`/admin/news/` is the staff list and `/admin/news/editor/` is the WYSIWYG composer. They are deliberately not linked in the public header or News pages. Both routes are static shells, so they are not the authorisation boundary. The shell immediately verifies the token pair in browser storage with MS-Auth, then MS-News asks MS-Auth to attest the human bearer token for every list, read, edit, publication, and media request. A visitor without a current staff session receives no draft content, metadata, upload intent, or media capability.

The composer uses Tiptap for normal text editing, but it serialises only the small MS-News document format. That means headings, paragraphs, lists, quotes, links, rules, verified images, ordered image galleries, and YouTube IDs are supported. Raw HTML, MDX, arbitrary iframes, arbitrary image URLs, base64 content, and browser-authored publication state are not. MS-News remains the source of truth for drafts, publication status, media readiness, and immutable staff audit history.

The composer presents its [Tiptap](https://tiptap.dev/docs/editor/getting-started/install/react) controls as grouped write tools with an in-place Preview tab. Preview normalises the same bounded document that will be saved, so it is useful for checking headings, links, galleries, and video without creating a second HTML rendering path. During local Vite development only, `/admin/news/editor/?demo=local` opens a marked **DO NOT PUBLISH** fixture with formatted text, a link, three in-memory image previews, a gallery, and a YouTube embed. It makes no MS-Auth, MS-News, MongoDB, bucket, or production request, and it has no save or publication controls. It is a visual QA fixture, not a seeded draft.

Browser editorial requests use `Authorization: Bearer <access token>`, `accessToken`, and `refreshToken` headers with cookies omitted, no-store caching, and a no-referrer policy. The component verifies first and retries one request after an MS-News `401` or `403`, so a renewable browser session does not interrupt an editor. Staff media preview requests a private JSON capability using only the bearer token at /api/v1/editorial/news-media/:assetId/preview-capability. A separate GET then reads the bounded JPEG, PNG or WebP image from the validated HTTPS storage.googleapis.com URL with cookies, auth headers and referrer omitted, refusing redirects. Starting that request from the website preserves its Origin; following an API redirect instead would send Origin: null. Only the resulting blob URL stays in editor memory, and it is revoked on disposal or late completion after unmount. The signed URL never enters a post, browser storage or generated page. Deploy the additive MS-News capability route before releasing this website consumer; the older service redirect remains available.

The [Fetch Standard](https://fetch.spec.whatwg.org/) defines redirect-tainted origin serialisation. [Cloud Storage CORS matching](https://docs.cloud.google.com/storage/docs/cross-origin) compares that Origin with the permitted bucket origins, which is why preview reads must use the fresh request.

An image upload has three steps: the staff browser requests one MS-News upload intent, posts the image form directly to the private bucket, then asks MS-News to inspect and finalise it. Only a JPEG, PNG, or WebP image up to 10 MiB can reach that flow. After verification, the browser tries to fetch the attested staff preview route and retains its returned blob URL in memory. That preview is an editor convenience, not part of the media contract: if it cannot load, the verified opaque asset can still be inserted into the article or added to a gallery. The public website uses the separate visibility-gated MS-News media route after a post is published.

For a one-off migration of an existing article, the staff editor also has a separate **Legacy article migration** control. It accepts an original past calendar date, sends that date as 12:00 UTC through the existing staff scheduling contract, and publishes the article immediately. This keeps the historical date stable in the static site's UTC build output. It is not a replacement for normal `Publish now` or future scheduling.

Before enabling browser media uploads in a deployed environment, configure the following operational pieces:

1. Create a private Google Cloud Storage bucket with Uniform Bucket-Level Access and Public Access Prevention enabled. Do not grant `allUsers` object access or create a static service-account key.
2. Give the MS-News Cloud Run runtime identity only the bucket object permissions it needs to write, inspect, and read its own `news-media/` objects. It must also be allowed to sign its own V4 POST and read URLs, normally by granting that identity `roles/iam.serviceAccountTokenCreator` on itself. Review this against [Cloud Storage signed URL guidance](https://cloud.google.com/storage/docs/access-control/signed-urls).
3. Set the existing non-secret `NEWS_MEDIA_GCS_BUCKET` service environment value and map it through the MS-News Cloud Run deployment. The service should continue to fail closed when that value is absent.
4. Apply a bucket CORS policy for exactly `https://bigfootds.com` (and a deliberately chosen loopback development origin only when needed), allowing `POST` for signed form uploads and `GET` for the short-lived preview read. Do not use `*`, credentials, or broad custom headers. The service itself also needs `CORS_ALLOWED_ORIGINS=https://bigfootds.com` for the editor's MS-News calls.
5. Add a lifecycle rule for unverified staging objects and verify that anonymous bucket listing and reads fail. Then test an attested staff upload, a draft preview, a published image, and an unpublished image separately.

The public News build is still server-to-server and does not need browser CORS. The staff composer does, so keep the two paths distinct when diagnosing a deployment.

### Search and filters

The first four News cards appear in a two-column grid on desktop. **Show more stories** reveals four more. Cards and article headers use the first verified article or gallery image, falling back to the website artwork for text-only posts. Galleries keep ordinary image links without JavaScript. Carousel controls and the enlarged viewer become available after hydration.

Across News, Projects and Events, **Close filters** keeps the selections and results. Remove an applied filter individually, or use **Clear all**. A new search resets the Event cursor. Browser history restores the applied filters.

The static news page offers literal, case-insensitive browser search across the published title and summary, plus project, category, and tag filters. Article bodies are intentionally excluded from the discovery payload and remain only on individual static article pages. MS-News can still search public title, summary, and body through its server-side `q` contract for a later approved dynamic consumer.

The browser index fails the build before it exceeds 2,000 posts or 4,000,000 JSON characters. Each indexed item permits a 24-character ID, 100-character project and category, 30-character publication timestamp, up to 50 tags of 100 characters, a 300-character title, and a 2,000-character summary. These limits keep a full news archive from becoming one large browser response.

State is shareable as URL parameters:

```text
/news/?q=release&project=playergamedata&category=announcement&tag=settings
```

The page does not interpret searches as regular expressions or send them to a service. JavaScript applies filters to the already-public build snapshot; without JavaScript, the page still lists the published posts and explains that filtering needs it.

### Deployment refreshes

The Pages workflow runs after a push to `main`, on a manual workflow dispatch, every hour, and after the `news-publication-refresh` repository-dispatch event. The workflow intentionally ignores dispatch payload fields. One shared concurrency group cancels an older refresh when a newer one arrives, so a delayed scheduled build cannot deploy an older snapshot after a newer push or dispatch. The hourly run remains the safety net for scheduled publish and expiry changes while a separate credential decision is needed before MS-News can send a dispatch event. It also refreshes the independently sourced public Event snapshot described below.

Run the deterministic behaviour tests with `npm test`. `npm run astro -- check` runs Astro diagnostics, and `npm run build` performs the sync and static build.

## Public events

LiveOps is an internal staff term, not player-facing website language. The `/events/` page asks MS-LiveOpsConfig for an opt-in list of currently active public events. It never receives generic configuration payloads, configuration keys, revision IDs, content hashes, staff identities, reward schedules, shop rotations, content sets, or browser credentials.

Set the non-secret GitHub organisation or repository variable `MS_LIVEOPSCONFIG_BASE_URL` to the bare public MS-LiveOpsConfig HTTP(S) origin. The Pages workflow supplies that one canonical variable to two build contexts: `MS_LIVEOPSCONFIG_BASE_URL` for the server-side snapshot sync and `PUBLIC_MS_LIVEOPSCONFIG_BASE_URL` for anonymous browser availability checks. The latter is an Astro implementation detail, not a second GitHub variable. For local work, set both variables to a bare `http://localhost:<port>` or `http://127.0.0.1:<port>` origin before building.

The browser loads current public Events. Visitors can share a literal title and summary search, project, tag and optional month. The month applies to each returned page in local time. An Event ending exactly at the start of the month falls outside it. The browser omits the month from service requests.

```text
/events/?q=spring&project=thebestestbeehive&tag=event
```

The page sends only anonymous, `no-store` requests with cookies omitted and no referrer. Add `https://bigfootds.com` to the deployed MS-LiveOpsConfig `CORS_ALLOWED_ORIGINS` value when releasing the matching events endpoint. CORS is required for this browser feature, unlike the server-to-server news build. The service remains responsible for returning only bounded, explicitly approved event presentation metadata. Staff use the separate authenticated Event editor.

### Event detail pages

`/events/{eventId}/` is a player-facing, read-only page generated from the same bounded anonymous Events catalogue. The identifier is an opaque `evt_` value supplied by staff; it does not expose a configuration key, revision ID, content hash, reward data, or staff information. Staff retain that identifier when they create a later immutable revision of the same event, so public links keep working when copy or dates change.

`npm run events:sync` calls only `GET /api/v1/events` with a page size of 50, follows its opaque cursors, rejects unexpected fields and malformed data, and atomically replaces the ignored `src/generated/public-events.json` snapshot. `npm run build` runs both the news and Event syncs first. The build creates a route for each active Event. The listing links newer runs to `/events/current/?id=…` until the next build supplies a dedicated route. The XML sitemap excludes this lookup route and the Work redirect.

The page requests `GET /api/v1/events/{eventId}` anonymously with `no-store`, omitted cookies and no referrer. Only a matching validated response supplies the title, dates and public copy. A missing, mismatched or unconfirmed response leaves the generic unavailable page visible. Without JavaScript the page gives recovery links and explains why confirmation needs it. The public API supplies current Events only.
