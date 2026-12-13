# BigfootDS Main wireframes

[Open the Pencil document](BigfootDS-Main.epgz) · [View the page map](previews/M00.png) · [Website References and Inspirations](../../../web-bigfootds-wiki/src/content/docs/reference/website-references-and-inspirations.md)

**Design review 04 · 14 December 2026**
M00 links to 122 views. Review is complete through P23. Continue at [P24, mobile article](previews/P24.png). The yellow fields are ready for comments. Your earlier notes sit beside the revised screens. The P06 note is on P04. The [website plan](../../../web-bigfootds-wiki/src/content/docs/ecosystem/web-bigfootds.md) and [roadmap](../../../web-bigfootds-wiki/src/content/docs/work-tracking/service-web-roadmap.md) cover implementation planning.

## Changes through P23

- [Home](previews/P01.png) uses two tinted columns. [News](previews/P08.png) keeps the cover in the coloured header. [Desktop](previews/P22.png) and [phone](previews/P32.png) galleries are overlays on the same story. Closing returns the reader to the same image. The phone uses Previous and Next without thumbnails.
- Compare [upcoming](previews/P10.png), [current](previews/P28.png) and [past](previews/P29.png) Events. [P31](previews/P31.png) shows UTC on hover. At rest only local dates appear. Provide the same disclosure by focus or tap.
- [Close filters](previews/P34.png) keeps all selections and results. **Clear all** removes the selections. Compare [expanded Events](previews/P25.png) with the [closed panel](previews/P35.png).
- [Sitemap](previews/P23.png) links to a [Policies index](previews/P33.png) with the three existing destinations. Individual URLs stay available to stores.
- [Contact](previews/P13.png) uses the seven Simple Icons from the site's [social links](../../src/components/SocialLinks.astro). External arrows in Pencil illustrate handoffs. Open the studio profiles on [LinkedIn](https://www.linkedin.com/company/bigfootds), [GitHub](https://github.com/BigfootDS), [Bluesky](https://bsky.app/profile/bigfootds.com), [YouTube](https://www.youtube.com/channel/UC5dK-u9Ar91WPphpur_MYMA), [Facebook](https://www.facebook.com/BigfootDS), [Instagram](https://www.instagram.com/bigfootds/) and [Steam](https://store.steampowered.com/developer/bigfootds).

## Layout checks

- Start each screen with its title or main content. Leave out breadcrumb trails and repeated section labels. Keep useful navigation in the header and footer. The page ID, notes and review links are outside the website.
- [Desktop Home](previews/P01.png) has three stories and three games. On [a phone](previews/P19.png), stack the same sections. Keep one collection link per heading. Compare the [signed-out](previews/P02.png) and [signed-in](previews/P27.png) menus.
- On [News](previews/P07.png) look for four equal cards in two columns, with **Search** and **Subscribe with RSS** above them. [Filtered stories](previews/P26.png) keep the same width and use the same image, date, title and summary positions. [Events](previews/P10.png) and its [filtered view](previews/P25.png) follow the same rule.
- [Projects](previews/P04.png) uses one grid style across games, software and packages. Show genres or purposes. Keep the image space when artwork is unavailable. Staff tables, conversations and transaction histories keep their own consistent rows.

## Try a journey

| Start | What to look for |
| --- | --- |
| [Home](previews/P01.png) | Compare [phone home](previews/P19.png) and [phone article](previews/P24.png). Check [Event times](previews/P11.png) in Sydney and UTC. Open [Sitemap](previews/P23.png) from a footer. |
| [My profile](previews/A02.png) | Edit the picture, then try [Nameplate studio](previews/A26.png). Compare the full profile, search and forum sizes before saving. |
| [Friends](previews/A15.png) | Move between the four tabs. Check who can see a profile and where Block appears. A16, A17 and A22 now show incoming, outgoing and blocked accounts. The issue-once, replacement and account ID screens have been retired. |
| [Staff dashboard](previews/T22.png) | Sign-in leads to Account. Authorised staff can open the dashboard there. Each staff view has a way back to the public site. |
| [Write a story](previews/T02.png) | Select **Insert** at the cursor. Compare [one image](previews/T27.png), [a grid](previews/T28.png) and [a carousel](previews/T04.png). Inspect the selected [gallery](previews/T29.png) or [carousel](previews/T25.png), then check [reading order](previews/T03.png). Only the cover belongs with article settings. |
| [Event calendar](previews/T05.png) | Compare [a new Event](previews/T26.png), [a duplicate](previews/T07.png) and [a correction](previews/T24.png). Check exactly which dates disappear on [bulk cancellation](previews/T10.png). |
| [Staff queue](previews/T13.png) | Check the difference between a reporter reply and a private note on T14. T15 shows an unsent draft after another staff member edits the issue. These staff tools live on Main. P13 hands off to the separate Support site. |
| [Discussion](previews/F07.png) | Quote a post, inspect reports and look for moderator tools below the reply box. Compare a locked discussion with a hidden one, which has no public view. |
| [Game shop](previews/F13.png) | Select a currency and check the receipt, inventory and purchase history. Compare the short [reward notification](previews/F22.png) with the [lasting entry](previews/F18.png). |

## Leaving feedback

1. Open the native document in Evolus Pencil. Choose a short page ID, or use **Page map** in a linked preview. The related views are review shortcuts. PNGs are static.
2. Edit the yellow note beside a screen. Duplicate it for another point or add a callout. Keep the page ID so a later review can match the note to the design.
3. Use **Pencil → Save** and wait for the asterisk to disappear. Check the file changed on disk before closing it. Tell the next reviewer which IDs you edited. Refresh the affected PNG previews when sharing the changes.

## Reading the designs

- **Redesign** reworks an existing screen or state. **New view** marks an extra design in this pass. **Future concept** explores game settings, Forum, commerce and rewards. The map marks new pages with a blue line. The [page sources](../../src/pages/) remain the reference for current behaviour. P06 has been retired. The proposed destination for `/work/` is [Projects](previews/P04.png) at `/projects/`. The current [work page](../../src/pages/work.astro) still renders a directory. A14 documents an account redirect and P18 illustrates an RSS reader.
- Use the slide blue `#1155CC` with white on black. Type requests Roboto with a sans-serif fallback. Names, artwork, amounts, dates and policy placeholders are examples. Keep date-only releases on the original day. For instants, reveal UTC on hover, focus or tap. Collapse wide layouts when controls stop fitting.
- Links lead to representative states. The file illustrates actions such as saving, changing filters, uploading, sending messages and buying items. It does not run these operations. Each article, profile, Event or product type uses sample content across records.
- Some proposals need new service behaviour. In particular, Accounts needs a background catalogue, UserRelations needs a decision on persistent friend codes and abuse controls, and IssueTracker needs explicit message audiences. LiveOps needs separate identities for new runs. Partial settings saves, Forum, in-site purchases and the [commerce publishing workflow](../../../web-bigfootds-wiki/src/content/docs/ecosystem/ms-ecommerce.md) also need contract review. The designs do not authorise implementation.

## Public website

| Preview | Route or area | Design note |
| --- | --- | --- |
| [P01 · Home](previews/P01.png) | `/` | Read down each tinted column. News and games keep the same card layout, with one collection link per heading. |
| [P02 · Mobile navigation](previews/P02.png) | `/` | Keep the main destinations near the bottom. Signing in replaces the prompt with the player’s nameplate. |
| [P03 · About](previews/P03.png) | `/about/` | The studio’s history uses the existing About page. Illustration spaces show where archival images could go. |
| [P04 · Project catalogue](previews/P04.png) | `/projects/` | Each category uses the same grid. Genres or purposes sit above the title. Reserve the image area even if the artwork is missing. The old /work/ link goes here. |
| [P05 · Software detail](previews/P05.png) | `/projects/[...slug]/` | Keep quick links and hosting details beside the tool description. Only timestamps with a time zone convert to local time. |
| [P07 · News discovery](previews/P07.png) | `/news/` | Show four equal cards in two rows. Keep RSS beside Search. Use one column on a phone. |
| [P08 · News article](previews/P08.png) | `/news/[id]/` | Keep the complete coloured header visible while reading, including the cover, title, tags and local time. The gallery opens over this article. |
| [P09 · Older News links](previews/P09.png) | `/news/[id]/` | Known IDs and dated links open the correct story. Show this fallback for a missing article. |
| [P10 · Events discovery](previews/P10.png) | `/events/` | Only confirmed public runs appear. Keep the same card format when filtering. |
| [P11 · Event detail](previews/P11.png) | `/events/[eventId]/` | Show only local times at rest. The UTC tooltip appears on hover, keyboard focus or tap. See P31 for the interaction. |
| [P12 · Past Event](previews/P12.png) | `/events/[eventId]/` | Show only local times at rest. The UTC tooltip appears on hover, keyboard focus or tap. See P31 for the interaction. |
| [P13 · Contact](previews/P13.png) | `/contact/` | The social icons open the studio accounts used in the main site footer. See the guide for working links. Support opens on its own site. |
| [P14 · No data collected](previews/P14.png) | `/policies/01-nothingcollected/` | Store listings link directly to the existing policy URL. Use the approved text and original effective date. This is a reading layout only. |
| [P15 · General privacy policy](previews/P15.png) | `/policies/privacy/general/` | Store listings link directly to the existing policy URL. Use the approved text and original effective date. This is a reading layout only. |
| [P16 · General terms of service](previews/P16.png) | `/policies/termsofservice/general/` | Store listings link directly to the existing policy URL. Use the approved text and original effective date. This is a reading layout only. |
| [P17 · Search and filters](previews/P17.png) | `/news/` | Closing the panel keeps the active filters and results. Each × removes one filter. Clear all resets the entire search. |
| [P18 · RSS feed](previews/P18.png) | `/rss.xml` | Reader preview of /rss.xml. Keep stable links, identifiers and publication timestamps in the feed. |
| [P19 · Mobile home](previews/P19.png) | `/` | Stack News and games. Keep the collection links beside their headings and the site links in Menu. |
| [P20 · Unavailable page](previews/P20.png) | `/events/[eventId]/` | Unconfirmed Events have no public listing or detail. A direct visit shows the same generic page as any unknown link. Reveal no Event data. |
| [P21 · Game detail](previews/P21.png) | `/projects/[...slug]/` | Keep the title, tags and local update time in a compact bar while scrolling. Details restores the full header. |
| [P22 · Article gallery overlay](previews/P22.png) | `/news/[id]/    ·    Modal` | A modal opens over the article at the current scroll position. Close or Escape restores focus to the image. The thumbnail strip is optional on wide screens. |
| [P23 · Sitemap](previews/P23.png) | `Proposed   /sitemap/` | The footer links to this human-readable directory. Preserve the XML sitemap for crawlers. Policy URLs stay stable. |
| [P24 · Mobile article](previews/P24.png) | `/news/[id]/` | Keep the complete coloured header visible while reading, including the cover, title, tags and local time. The gallery opens over this article. |
| [P25 · Event filters](previews/P25.png) | `/events/` | Closing the panel keeps the active filters and results. Each × removes one filter. Clear all resets the entire search. |
| [P26 · Filtered News](previews/P26.png) | `/news/` | Closing the panel keeps the active filters and results. Each × removes one filter. Clear all resets the entire search. |
| [P27 · Signed-in mobile menu](previews/P27.png) | `/` | The picture, name and nameplate open the profile. Sign out applies to this device. |
| [P28 · Current Events](previews/P28.png) | `/events/` | Confirmed Events that have started and are still running. Show the end time in the reader’s time zone. |
| [P29 · Past Events](previews/P29.png) | `/events/` | Use the same cards for completed Events. Keep past details available for readers. |
| [P30 · Current Event](previews/P30.png) | `/events/[eventId]/` | Show only local times at rest. The UTC tooltip appears on hover, keyboard focus or tap. See P31 for the interaction. |
| [P31 · Time on hover](previews/P31.png) | `/events/[eventId]/` | The pointer is over the local start time. Display UTC while hovered or focused. On touch, tap to reveal and dismiss. |
| [P32 · Mobile gallery overlay](previews/P32.png) | `/news/[id]/    ·    Modal` | A modal opens over the article at the current scroll position. Close or Escape restores focus to the image. Show Previous and Next without the thumbnail strip. |
| [P33 · Policies](previews/P33.png) | `Proposed   /policies/` | Group the legal documents here. Existing store links continue to open their individual policy pages. |
| [P34 · Collapsed News filters](previews/P34.png) | `/news/` | Closing the panel keeps the active filters and results. Each × removes one filter. Clear all resets the entire search. |
| [P35 · Filtered Events](previews/P35.png) | `/events/` | Closing the panel keeps the active filters and results. Each × removes one filter. Clear all resets the entire search. |
| [P36 · Edit News filters](previews/P36.png) | `/news/` | Closing the panel keeps the active filters and results. Each × removes one filter. Clear all resets the entire search. |

## Account and friends

| Preview | Route or area | Design note |
| --- | --- | --- |
| [A01 · Sign in](previews/A01.png) | `/account/` | Everyone returns to Account after sign-in. Authorised staff also see the dashboard link. |
| [A02 · My profile](previews/A02.png) | `/account/` | The profile is for viewing. Editing opens a separate workspace. Only authorised accounts see staff shortcuts. The game links preview future features. |
| [A03 · Choose a display name](previews/A03.png) | `/account/` | Start with one decision. Draft changes stay local until the final preview. |
| [A04 · Login sessions](previews/A04.png) | `/account/` | Label this device and keep the wider sign-out actions distinct. Ask for confirmation before signing out everywhere. |
| [A05 · Create account](previews/A05.png) | `/account/register/` | Show password rules above the inputs so a mobile keyboard is less likely to obscure them. |
| [A06 · Registration inbox](previews/A06.png) | `/account/register/` | This tab ends here. The email starts a fresh journey. Avoid a countdown or an account existence claim. |
| [A07 · Verify email](previews/A07.png) | `/account/verify-email/` | Open from email with the code filled in. Allow manual entry. Keep secrets out of URL queries and logs. A failed code makes the replacement action primary. |
| [A08 · Forgot password](previews/A08.png) | `/account/forgot-password/` | Keep this recovery flow short. |
| [A09 · Reset inbox](previews/A09.png) | `/account/forgot-password/` | This tab ends here. The email starts a fresh journey. Avoid a countdown or an account existence claim. |
| [A10 · Choose a new password](previews/A10.png) | `/account/reset-password/` | Explain the effect on saved sessions before the final action. |
| [A11 · Invalid reset link](previews/A11.png) | `/account/reset-password/` | Leave one clear route back to recovery. |
| [A12 · Sign-in error](previews/A12.png) | `/account/` | Keep the email and show one clear recovery path. |
| [A13 · Profile search results](previews/A13.png) | `/profiles/` | Search by display name only. The picture and nameplate link to a BigfootDS profile. Respect visibility settings. |
| [A14 · Retired profile link](previews/A14.png) | `/account/profile/` | Remove the standalone page from the journey. Existing links resolve to Account. This frame documents the destination. |
| [A15 · Friends](previews/A15.png) | `/account/connections/` | One reusable code is assigned automatically. It is separate from the account ID. Copying it again needs a service change. Each row opens a visible profile. |
| [A16 · Incoming requests](previews/A16.png) | `/account/connections/` | Block belongs on the request. Each button acts independently of the linked profile. Blocking closes this request. |
| [A17 · Outgoing requests](previews/A17.png) | `/account/connections/` | An entered friend code sends a request without a profile preview. Cancel acts on this pending request. |
| [A18 · Confirm sign-out](previews/A18.png) | `/account/` | The confirmation repeats the selected scope. The current device is included in this example. |
| [A19 · Email verified](previews/A19.png) | `/account/verify-email/` | A matching valid session continues to Account. Otherwise redirect to sign-in. Verification alone cannot create a session. |
| [A20 · Password reset complete](previews/A20.png) | `/account/reset-password/` | Restore access with a fresh sign-in. |
| [A21 · Find a profile](previews/A21.png) | `/profiles/` | Search by display name only. The picture and nameplate link to a BigfootDS profile. Respect visibility settings. |
| [A22 · Blocked accounts](previews/A22.png) | `/account/connections/` | This tab replaces the retired account ID entry. Unblock is a separate action. Suppress profile links where privacy prevents access. |
| [A23 · Add your first friend](previews/A23.png) | `/account/connections/` | Keep Add a friend first and every tab visible with its count. A code sends a request without a profile preview. |
| [A24 · Edit profile](previews/A24.png) | `/account/` | Return here from either picker when editing. Cancel restores the saved profile. First-time setup uses the four steps instead. |
| [A25 · Choose a picture](previews/A25.png) | `/account/` | Check the crop at profile size and beside a reply. Illustrations stand in for approved picture options. |
| [A26 · Nameplate studio](previews/A26.png) | `/account/` | Choose a backdrop and title. Keep text clear of busy art at every size. A catalogue of choices needs a new Accounts contract. |
| [A27 · Preview your profile](previews/A27.png) | `/account/` | Save applies the whole draft. The public preview excludes private account and staff controls. |
| [A28 · Public profile](previews/A28.png) | `Proposed profile view` | Only show the parts of this profile that the player has made visible. Private or blocked accounts must respect visibility rules. |
| [A29 · Verification failed](previews/A29.png) | `/account/verify-email/` | Open from email with the code filled in. Allow manual entry. Keep secrets out of URL queries and logs. A failed code makes the replacement action primary. |
| [A30 · Sign out on this device](previews/A30.png) | `/account/` | This confirmation affects the current device only. A separate action in Login sessions signs out everywhere. |

## Staff tools

| Preview | Route or area | Design note |
| --- | --- | --- |
| [T01 · News administration](previews/T01.png) | `/admin/news/` | Use the available width for a scannable list. Pair colour with a status label. The date reveals UTC on hover, focus or tap. |
| [T02 · News editor](previews/T02.png) | `/admin/news/editor/` | Insert media at the cursor from the writing toolbar or keyboard. Keep cover and tags in article settings. Selecting an inserted block reopens the same picker. |
| [T03 · News preview](previews/T03.png) | `/admin/news/editor/` | Check the first image after paragraph one and the carousel after paragraph four. Reopen the draft to test order, captions and alt text. |
| [T04 · Insert at the cursor](previews/T04.png) | `/admin/news/editor/` | This dialogue belongs to the WYSIWYG editor. Keep the cursor position, validate each file and return focus to the block. Select a block to move, edit or remove it. |
| [T05 · Event calendar](previews/T05.png) | `/admin/live-ops/dashboard/` | Compare independent Events by project title. Overlaps are valid across different Events. Only published, confirmed runs appear publicly. |
| [T06 · Event runs and history](previews/T06.png) | `/admin/live-ops/events/` | Separate runs have distinct identities. Change history belongs to one Event. A series view is a proposal. Staff can also review pending changes to this run. |
| [T07 · New Event draft](previews/T07.png) | `/admin/live-ops/events/` | Duplicate copies the starting content into a new private draft. Pick fresh dates, check rewards and confirm visibility. Create Event starts blank. |
| [T08 · Event preview](previews/T08.png) | `/admin/live-ops/events/` | Preview a new run or an edit. The review summary names the action and shows local and UTC dates. Editing keeps the existing Event identity. |
| [T09 · Cancel a scheduled run](previews/T09.png) | `/admin/live-ops/events/` | Cancel only the selected future run. Preserve history and unrelated dates. |
| [T10 · Cancel all scheduled changes](previews/T10.png) | `/admin/live-ops/events/` | Limit this bulk action to one Event. List every future item before confirmation. It does not cancel other runs in the series. |
| [T11 · End a live Event](previews/T11.png) | `/admin/live-ops/events/` | End the selected live Event now. Keep its history and leave independent Events as scheduled. |
| [T12 · Restore earlier settings](previews/T12.png) | `/admin/live-ops/events/` | Restore earlier values as a new change to this Event. Keep the original history and dates. |
| [T13 · Staff support queue](previews/T13.png) | `/admin/support/` | Filter by project, priority and status. Remove filters one at a time or clear them beside Search. This queue lives in the main website. |
| [T14 · Update an issue](previews/T14.png) | `/admin/support/` | Messaging and audience controls need service support. Only the message marked for the reporter can be sent. Internal reasons stay private. |
| [T15 · Issue changed](previews/T15.png) | `/admin/support/` | Keep the unsent draft private. Load the latest record and check the audience again before sending. |
| [T16 · Schedule News](previews/T16.png) | `/admin/news/editor/` | Show the publication time in both zones. Explain when a scheduled story reaches readers before staff confirm. |
| [T17 · Published News](previews/T17.png) | `/admin/news/editor/` | Keep the record and reader view easy to compare. Published content can take a site refresh to appear. |
| [T18 · Staff access required](previews/T18.png) | `/admin/live-ops/dashboard/` | Signed-out visitors sign in through Account. Only authorised people see the dashboard there. |
| [T19 · Scheduling conflict](previews/T19.png) | `/admin/live-ops/events/` | Only overlapping windows for the same project and configuration key are blocked. Independent Events can run at the same time. Preserve the draft. |
| [T20 · Confirm a correction](previews/T20.png) | `/admin/live-ops/events/` | The same run keeps its identity. A reason and a before and after comparison make the change traceable. |
| [T21 · No matching issues](previews/T21.png) | `/admin/support/` | Filter by project, priority and status. Remove filters one at a time or clear them beside Search. This queue lives in the main website. |
| [T22 · Staff dashboard](previews/T22.png) | `Proposed   /admin/` | Land on Account after sign-in. Show only the tools this person can access. Keep a direct path back to the public site. |
| [T23 · Mobile News editor](previews/T23.png) | `/admin/news/editor/` | Insert media at the cursor from the writing toolbar or keyboard. Article settings collapse below the text. The toolbar scrolls with the article. |
| [T24 · Edit existing Event](previews/T24.png) | `Staff  /  Proposed view` | Correct the December listing here. Duplicating would start a new private draft. Keep earlier values and the staff reason in the history. |
| [T25 · Edit an inserted block](previews/T25.png) | `/admin/news/editor/` | The carousel is selected in the article. Change layout, order or captions in place. Moving or removing the block keeps the surrounding paragraphs. |
| [T26 · Create Event](previews/T26.png) | `Staff  /  Proposed view` | A sequel or a concurrent challenge starts here. A new identity allows overlapping dates with an independent Event. |
| [T27 · Insert a single image](previews/T27.png) | `/admin/news/editor/` | Insert one verified file after paragraph one. The cover stays in article settings. Use the same dialogue to replace the selected image. |
| [T28 · Insert a gallery](previews/T28.png) | `/admin/news/editor/` | A grid shows all selected images together. Switch to Carousel for one at a time. Preserve the selection and the writing cursor. |
| [T29 · Inline gallery](previews/T29.png) | `/admin/news/editor/` | The gallery stays between the same paragraphs after inserting. Reopen it from either image. Reader order goes left to right, then down. |

## Future concepts

| Preview | Route or area | Design note |
| --- | --- | --- |
| [F01 · Choose a game](previews/F01.png) | `Account / Game settings` | Start from Account. Load settings for the selected game only. |
| [F02 · Edit game settings](previews/F02.png) | `Account / Game settings` | Each game chooses its own fields. Keep the form in a single column. Partial saves require a service change. |
| [F03 · Settings saved](previews/F03.png) | `Account / Game settings` | PATCH only changed fields. Use the full record returned after saving. Keep unrelated edits from other devices. The latest save wins per field. |
| [F04 · First visit](previews/F04.png) | `Account / Game settings` | Use this game’s defaults on the first visit. No settings need to be stored until the player saves. |
| [F05 · Forum categories](previews/F05.png) | `Community   ·   Forum` | Start with the studio. Each project has its own discussions, troubleshooting and threads connected to tagged News articles. |
| [F06 · Discussion list](previews/F06.png) | `Community   ·   Forum` | Page numbers jump into long threads. Unread counts start at the last visit. Only moderators see reports. |
| [F07 · Discussion](previews/F07.png) | `Community   ·   Forum` | Keep each author’s picture and nameplate beside their post. This moderator view includes report counts. |
| [F08 · Start a discussion](previews/F08.png) | `Community   ·   Forum` | Use the same rich-text writing controls as News. Check formatting in a preview before posting. |
| [F09 · Reply with a quote](previews/F09.png) | `Community   ·   Forum` | Keep the current page above the composer. Quoted text is part of the message. Replies append to the end of the discussion. |
| [F10 · Moderator tools](previews/F10.png) | `Community   ·   Forum` | Place moderator tools below the usual reply box. Locking preserves reading access. Hiding removes the thread from public view. |
| [F11 · Locked discussion](previews/F11.png) | `Community   ·   Forum` | Keep all pages readable after locking. Hidden threads have no public page. |
| [F12 · Report a post](previews/F12.png) | `Community   ·   Forum` | Open a dialogue on the current page. The report stays in Forum. Return to the same post after sending. |
| [F13 · Game shop](previews/F13.png) | `Commerce / Shop` | Each game has its own shop destination. Show both prices on every item. Payment verification is a separate decision. |
| [F14 · Offer details](previews/F14.png) | `Commerce / Offer` | Keep currency choice and confirmation within BigfootDS. The balance preview follows the selected currency. |
| [F15 · Purchase complete](previews/F15.png) | `Commerce   ·   In-site purchase` | The receipt stays on this site. Show it only after a confirmed purchase. Retain the result in purchase history. |
| [F16 · Inventory and balances](previews/F16.png) | `Account / Inventory` | Group durable items and consumable quantities by game. Keep access to both histories. |
| [F17 · Included benefits](previews/F17.png) | `Account / Benefits` | Only show a subscription link for an active or historical subscription. Separate permanent benefits from ones that expire. |
| [F18 · Reward history](previews/F18.png) | `Account / Rewards` | Use familiar words to explain each balance change. The newest claim remains visible after its notification fades. |
| [F19 · Purchase history](previews/F19.png) | `Account / Purchases` | Use the clean Support link. Players can supply a purchase ID themselves. Keep details out of the destination URL. |
| [F20 · Subscription details](previews/F20.png) | `Account / Subscription` | Keep the start and end together. Label the end of access even when renewal has stopped. |
| [F21 · Claim a reward](previews/F21.png) | `Events / Eligible reward` | Allow the same claim in game or on the website. Grant the reward once across both. |
| [F22 · Reward received](previews/F22.png) | `Events / Reward result` | The notification fades. Keep the amount and new balance in history and announce the result to assistive technology. |
| [F23 · Reward expired](previews/F23.png) | `Events / Reward result` | Keep the expired result visible with a link to the right game shop. |
| [F24 · Changes to publish](previews/F24.png) | `Staff   ·   Commerce` | A proposed CommerceRelease groups related edits. List the exact changes together so staff can see what will be published. |
| [F25 · Review benefits](previews/F25.png) | `Staff   ·   Commerce` | Keep quantity, account limit and duration beside each proposed benefit. Check the offer and its benefits as a group. |
| [F26 · Check changes](previews/F26.png) | `Staff   ·   Commerce` | A failed check keeps the draft and shows the reason immediately below the field. Only enable publishing once validation succeeds. |
| [F27 · Item change history](previews/F27.png) | `Staff   ·   Commerce` | Place a small history panel on the item. Record who changed what, when and why. A wider audit dashboard can wait. |
| [F28 · Post reports](previews/F28.png) | `Community   ·   Forum` | Reports are visible only to moderators. Close this dialogue to return to the post, or use the tools below the reply box. |
