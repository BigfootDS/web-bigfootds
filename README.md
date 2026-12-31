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

## Public website candidate

[Screen index](docs/wireframes/README.md) · [Pencil source](docs/wireframes/BigfootDS-Main.epgz)

Home, Projects, News and Events use the selected language. The footer saves the language and optional Discovery region locally. The header identifies machine translations outside the English language family. Registration suggests a country only after Auth accepts the request, using a regional browser preference. An explicit choice or a cleared region takes precedence. The region is a discovery hint.

Home shows up to three current stories and three featured projects. The project directory uses the local project articles and can resolve project labels through LiveOps. Each visit to News and Events reads the public services. A missing translation may fall back to Australian English. A service failure shows the unavailable state. The browser filters News locally. JavaScript and reachable services are required.

Use `/news/article/?id=…` and `/events/current/?id=…&run=…` for detail links. The Pages 404 document recovers older links in JavaScript. A crawler may still get HTTP 404. Articles and Event runs have no static copies or individual sitemap entries. A rewarded Event still opens, with a translated message explaining that claiming is unavailable. There is no RSS feed, hourly task or editorial build trigger.

## Building and checking the site

Use Node 24 and the lockfile. Run `npm ci`, `npm test`, `npm run astro -- check`, `npm run test:build` and `npm run test:language-layout`. The last two need Chromium. Set `CHROMIUM_EXECUTABLE_PATH` when necessary. The build check uses a loopback fixture, refuses service reads during compilation, checks old links and content changes, and exercises registration and profile editing with intercepted responses. The layout test uses that fixture output. Never publish it.

For a deployment rehearsal use a fresh checkout, production dependencies and the reviewed public settings. The workflow exposes each Actions variable to Astro with a `PUBLIC_` prefix. Provide only these five browser origins.

| Actions variable | Public origin |
| --- | --- |
| `MS_AUTH_BASE_URL` | `https://auth.bigfootds.dev/` |
| `MS_ACCOUNTS_BASE_URL` | `https://accounts.bigfootds.dev/` |
| `MS_USERRELATIONS_BASE_URL` | `https://userrelations.bigfootds.dev/` |
| `MS_NEWS_BASE_URL` | `https://news.bigfootds.dev/` |
| `MS_LIVEOPSCONFIG_BASE_URL` | `https://liveopsconfig.bigfootds.dev/` |

Run `npm run build` followed by `node scripts/check-pages.mjs`. The second command checks the delivered routes, browser hosts and deferred API paths. A changed origin needs review. The [Pages workflow](.github/workflows/cd.yml) verifies the output before upload and requires the exact approved `main` SHA in `PAGES_DEPLOY_SHA`. Archive and verify the previous deployment before any authorised switch. Recover only from a compatible copy after checking its publication dates and withdrawals. No deployment is authorised by these instructions.

## Browser account sessions

`/account/` is the direct-client account-management screen. It brings the MS-Auth sign-in controls and the MS-Accounts self-profile editor together without merging their responsibilities. On a successful sign-in it retains only the returned access-token and refresh-token pair in the visitor's `localStorage`; the password, email, raw service errors, and tokens do not belong in the URL, static output, rendered HTML, analytics, or browser-visible error copy. Sign-out removes the local pair only. MS-Auth remains responsible for the persisted refresh-token state, while MS-Accounts remains responsible for profile data.

This follows the selected BigfootDS client model, not a cookie or session-broker model. Browser storage is readable by same-origin JavaScript, so an XSS defect has a larger impact than with an HttpOnly cookie. Keep authenticated surfaces free of unreviewed third-party scripts, and follow the [OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) when extending this boundary. The static GitHub Pages deployment cannot presently configure response security headers, so a reviewed edge or hosting-level Content Security Policy remains a required hardening follow-up. Do not add a permissive meta policy as a substitute.

The account island does not attempt the current OAuth flow. Its existing redirect transport places an access token in an OAuth `state` query value, which conflicts with this website's no-token-in-URL rule. A separate reviewed OAuth redesign is required before an OAuth callback is added here.

For local testing, set the non-secret public browser value to a bare HTTPS origin, or a loopback HTTP origin:

```powershell
$env:PUBLIC_MS_AUTH_BASE_URL = 'http://localhost:3000'
npm run dev
```

The production value derives from the existing canonical GitHub organisation variable `MS_AUTH_BASE_URL`; do not create a second unrelated base-URL variable. The Pages workflow maps it to Astro's public `PUBLIC_MS_AUTH_BASE_URL` build value. MS-Auth still needs the exact deployment value `CORS_ALLOWED_ORIGINS=https://bigfootds.com` before a browser request can succeed. Use the exact HTTPS origin, no wildcard, path, or trailing route. The browser requests omit cookies, disable caching, and use [a no-referrer policy](https://developer.mozilla.org/en-US/docs/Web/Security/Practical_implementation_guides/Referrer_policy).

Auth owns login and verification. Accounts, UserRelations and the direct editorial clients also send the token pair to their configured origins for protected operations. Each client uses the headers its service expects. Public reads omit credentials.

| Action | Request contract |
| --- | --- |
| Sign in | `POST /v1/users/public/login` with JSON email and password; MS-Auth returns the token pair. |
| Verify or renew | `GET /v1/users/protected/verify` with `accessToken` and `refreshToken` headers. A renewed access token preserves the existing refresh token if MS-Auth omits one. |

Do not reuse those header names blindly for another microservice. Each future authenticated browser feature must document and test that service's pair transport before it makes a request. Public news and Events remain anonymous and fully usable without a session.

## Account creation and email verification

`/account/register/` submits only email and password after checking the local confirmation. Auth returns generic `202` acceptance without a normal session. `/account/verify-email/` accepts a manually pasted 32-character hexadecimal code in a fixed JSON POST. Codes expire after 24 hours, are single-use and are invalidated by a deliberate replacement. The website never reads a code from a URL, stores one or signs in automatically after verification.

The verification page also requests a replacement through `POST /v1/users/public/email-verification-requests` with JSON email. Its neutral confirmation applies to unknown, verified, account-throttled and failed-delivery cases. Auth enforces a 60-second cooldown, five resends per account per hour and 30 requests per IP per hour; valid anonymous signup/resend responses use its uniform response window. Pending controls reject duplicate submissions and the form offers expiry/resend/support guidance without raw service details.

Normal Auth access now requires current verified-email state, including existing unverified accounts and stale token pairs. The website clears a verification-rejected stored session and directs the visitor to the manual/resend flow. Profile, Connections and staff News panels hide their protected controls and show the same recovery link when this happens. Successful verification returns to explicit sign-in and profile creation. Passwords, email, codes and raw server errors remain transient; only a valid normal token pair enters the established browser session record.

Requests omit cookies/referrers, reject redirects and disable caching. The website never calls MS-Email/Postmark or receives a service credential. The existing canonical service origin mappings and exact Accounts CORS configuration are unchanged. Both the deployed website and this candidate accept 32-character verification codes. A future change to that format requires a coordinated rollout with Auth and the email template.

## Password recovery

`/account/forgot-password/` and `/account/reset-password/` are anonymous MS-Auth screens. They use the same non-secret `PUBLIC_MS_AUTH_BASE_URL` build value as the normal sign-in screen. The website never contacts MS-Email or Postmark, and it has no email-provider or service credential.

The request screen sends `POST /v1/users/public/password-reset-requests` with JSON `{ "email": "..." }`. For every valid-shaped email, it presents the same accepted message. That is deliberate: the screen must not disclose whether the address has a local-password account, an OAuth-only account, an unverified account, or no account at all.

MS-Auth sends its one-time reset token in the link fragment, shaped like `/account/reset-password/#token=<opaque-token>`. A browser does not include the fragment in an HTTP request, but the reset page still removes it from the current history entry as its client-only component starts. It retains the validated token only in component memory, never in local storage, page HTML, a query string, analytics, or a referrer. It then sends `POST /v1/users/public/password-resets` with JSON `{ "token": "...", "password": "..." }` using omitted cookies, `no-store`, an error-on-redirect policy, and no referrer.

The website checks that password confirmation matches before the request, but MS-Auth owns the actual password-policy, token-expiry, single-use, and refresh-token-revocation decisions. A successful reset does not sign the visitor in. They return to `/account/` and sign in with the new password. The security constraints follow the [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Profiles and connections

Sign in at `/account/`. The legacy profile URL redirects there. Edit the display name, biography, tag, social links, nameplate and optional background and foreground HTTPS URLs. The editor only submits changed image links. Leaving a URL blank omits it as in the deployed client. The preview uses initials and keeps private links off the public view. A saved link never causes a profile image request. Sign out removes this browser's stored pair. Other devices are unaffected.

`/profiles/` supports public lookup. `/account/connections/` uses UserRelations. Session listing and remote revocation, the staff dashboard, Issue Tracker queue, project administration, player settings, wallet, shop, achievements and claims remain outside this release. The four existing editorial URLs remain available directly. Each service still decides authorisation.

## Staff Event authoring

`/admin/live-ops/dashboard/` lists a chosen project's configuration records. `/admin/live-ops/events/?project=<projectId>&key=<configKey>` shows revision history and prepares new `event_schedule` revisions. An optional `revision=<UUID>` selects a saved revision. These are fixed, client-only shells suitable for the existing static host; staff content is fetched after hydration and never generated into website HTML. The routes remain outside public navigation.

MS-LiveOpsConfig attests administrator access for every request. Its website adapter verifies/renews the established MS-Auth session, sends the pair in `accessToken` and `refreshToken` headers without a browser `Authorization` header, and retries an authorisation denial at most once. Calls omit cookies, disable caching/referrers and reject redirects. Local sign-out, cross-tab session changes and scope changes discard pending results; a delayed verification cannot restore a signed-out or replaced session.

The workspace validates a complete candidate through the service before offering explicit creation confirmation. Preview is advisory and reserves nothing. Saved revisions remain immutable, new UI candidates require a finite UTC end, and early cancellation/archive/rollback is unavailable. Existing metadata-only duplicate conflicts and overlapping published/scheduled windows remain service decisions. Existing opaque Event IDs are retained; legacy non-opaque Event keys and other configuration types are read-only in this Event editor. No ID migration is performed.

The existing `PUBLIC_MS_LIVEOPSCONFIG_BASE_URL` and `PUBLIC_MS_AUTH_BASE_URL` build mappings are reused. See [staff Event setup and release instructions](documentation/staff-events.md) for exact API boundaries, local checks, production prerequisites, smoke checks and rollback limits. Source completion does not configure or deploy the service or website.

## Staff News administration

Save a new article in one language first. **Save draft** creates the record, then reads its edit revision. If that read fails, the editor keeps the new ID and pauses editing. Reopen the record from News administration. Check the list before retrying a creation after a network failure.

Existing articles use `GET` and `PUT /api/v1/editorial/news/:id/versioned`. Each update sends `{ revision, post }`. Publication, scheduling and unpublishing use the matching versioned commands. Save any changes before publishing. MS-News checks the revision and enforces translation review. You can remove a locale you just added here. Saved translations stay on the record. Never replace a missing revision with a guessed value or retry a conflict with a newer revision.

Preview and Save treat empty headings as blank paragraphs. The save result appears beside the button. If a save fails, the alert receives focus. Keep the tab open and copy unsaved edits before comparing with a fresh copy. A failed save leaves the server's earlier version in place when MS-News rejects the edit.

Run `node --test test/news-editor-document.test.mjs test/editorial-news-api.test.mjs` for formatting and request contracts. Run `npm run test:components -- test/staff-news-dashboard.component.test.jsx` for the editor, repeated saves, conflicts and publication controls.

`/admin/news/` is the staff list and `/admin/news/editor/` is the WYSIWYG composer. They are deliberately not linked in the public header or News pages. Both routes are static shells, so they are not the authorisation boundary. The shell immediately verifies the token pair in browser storage with MS-Auth, then MS-News asks MS-Auth to attest the human bearer token for every list, read, edit, publication, and media request. A visitor without a current staff session receives no draft content, metadata, upload intent, or media capability.

The composer uses Tiptap for normal text editing, but it serialises only the small MS-News document format. That means headings, paragraphs, lists, quotes, links, rules, verified images, ordered image galleries, and YouTube IDs are supported. Raw HTML, MDX, arbitrary iframes, arbitrary image URLs, base64 content, and browser-authored publication state are not. MS-News remains the source of truth for drafts, publication status, media readiness, and immutable staff audit history.

The composer presents its [Tiptap](https://tiptap.dev/docs/editor/getting-started/install/react) controls as grouped write tools with an in-place Preview tab. Preview normalises the same bounded document that will be saved, so it is useful for checking headings, links, galleries, and video without creating a second HTML rendering path. During local Vite development only, `/admin/news/editor/?demo=local` opens a marked **DO NOT PUBLISH** fixture with formatted text, a link, three in-memory image previews, a gallery, and a YouTube embed. It makes no MS-Auth, MS-News, MongoDB, bucket, or production request, and it has no save or publication controls. It is a visual QA fixture, not a seeded draft.

To add an image, place the cursor in the article, choose **+ Insert** (Ctrl or Command + Alt + I), add the file and alt text, then choose **Upload and verify image**. The verified image is available in that tab. Choose **Insert image** and **Save draft** to keep it in the article. If you close the picker before inserting, choose **+ Insert** again in the same tab. The editor lists unused uploads above the save controls. Reloading the page loses access to those unused uploads.

**Article cover** shows the first image in the current language, including the first image in a gallery or carousel. The banner and News card use this image and it stays in the body. With no image, both use the default artwork. Select an inserted block to change its alt text, caption, layout or position. A gallery or carousel takes two to twelve images. Moving or removing a block or reordering the images updates the cover. Check **Preview** and save the draft. The YouTube option accepts a video ID or URL and an optional start time.

Browser editorial requests use `Authorization: Bearer <access token>`, `accessToken`, and `refreshToken` headers with cookies omitted, no-store caching, and a no-referrer policy. The composer verifies first and retries a read once after an MS-News `401` or `403`. It never replays a write. When staff reopen a draft, the composer requests a private preview for each distinct image. A missing preview leaves its alt text and image reference intact. Changing accounts or leaving the page clears the private previews. Staff media preview requests a private JSON capability using only the bearer token at /api/v1/editorial/news-media/:assetId/preview-capability. A separate GET then reads the bounded JPEG, PNG or WebP image from the validated HTTPS storage.googleapis.com URL with cookies, auth headers and referrer omitted, refusing redirects. Starting that request from the website preserves its Origin; following an API redirect instead would send Origin: null. Only the resulting blob URL stays in editor memory, and it is revoked on disposal or late completion after unmount. The signed URL never enters a post, browser storage or generated page. Deploy the additive MS-News capability route before releasing this website consumer; the older service redirect remains available.

The [Fetch Standard](https://fetch.spec.whatwg.org/) defines redirect-tainted origin serialisation. [Cloud Storage CORS matching](https://docs.cloud.google.com/storage/docs/cross-origin) compares that Origin with the permitted bucket origins, which is why preview reads must use the fresh request.

An image upload has three steps: the staff browser requests one MS-News upload intent, posts the image form directly to the private bucket, then asks MS-News to inspect and finalise it. Only a JPEG, PNG, or WebP image up to 10 MiB can reach that flow. After verification, the browser tries to fetch the attested staff preview route and retains its returned blob URL in memory. That preview is an editor convenience, not part of the media contract: if it cannot load, the verified opaque asset can still be inserted into the article or added to a gallery. The public website uses the separate visibility-gated MS-News media route after a post is published.

For a one-off migration of an existing article, the staff editor also has a separate **Legacy article migration** control. It accepts an original past calendar date, sends that date as 12:00 UTC through the existing staff scheduling contract, and publishes the article immediately. The browser uses the publication timestamp from News. It is not a replacement for normal `Publish now` or future scheduling.

Before enabling browser media uploads in a deployed environment, configure the following operational pieces:

1. Create a private Google Cloud Storage bucket with Uniform Bucket-Level Access and Public Access Prevention enabled. Do not grant `allUsers` object access or create a static service-account key.
2. Give the MS-News Cloud Run runtime identity only the bucket object permissions it needs to write, inspect, and read its own `news-media/` objects. It must also be allowed to sign its own V4 POST and read URLs, normally by granting that identity `roles/iam.serviceAccountTokenCreator` on itself. Review this against [Cloud Storage signed URL guidance](https://cloud.google.com/storage/docs/access-control/signed-urls).
3. Set the existing non-secret `NEWS_MEDIA_GCS_BUCKET` service environment value and map it through the MS-News Cloud Run deployment. The service should continue to fail closed when that value is absent.
4. Apply a bucket CORS policy for exactly `https://bigfootds.com` (and a deliberately chosen loopback development origin only when needed), allowing `POST` for signed form uploads and `GET` for the short-lived preview read. Do not use `*`, credentials, or broad custom headers. The service itself also needs `CORS_ALLOWED_ORIGINS=https://bigfootds.com` for the editor's MS-News calls.
5. Add a lifecycle rule for unverified staging objects and verify that anonymous bucket listing and reads fail. Then test an attested staff upload, a draft preview, a published image, and an unpublished image separately.

The public News build is still server-to-server and does not need browser CORS. The staff composer does, so keep the two paths distinct when diagnosing a deployment.
