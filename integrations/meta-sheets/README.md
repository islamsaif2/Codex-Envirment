# Meta platforms to Google Sheets

Run **syncMetaPlatforms** for setup, manual refresh and continuation. This importer uses Facebook Login and an explicit **ad account ID** in Automation Settings!AO10. It accepts digits or the `act_` prefix, validates the account through Meta and never chooses an account automatically. Newly accessible ad accounts do not need a dropdown refresh. No access token is pasted by the user; Meta issues it during login and the script stores it in the installing user's Apps Script User Properties.

## Current installation

The source is installed as **MetaPlatformsImporter.gs** in the existing Ultramedix Apps Script project, alongside GA4EgyptImporter.gs (shared date, retry classification and cell-conversion helpers). Google Sheets advanced service is already enabled. No Web App deployment, third-party OAuth library or local scheduling server is required.

Settings are in **Automation Settings!AN:AO**, after the GA4 sections. The default interval is **4 hours**. Each cycle refreshes **today and yesterday**, in the selected Meta ad account's timezone. Existing older history is retained. Missed dates since the initial connection are repaired automatically, rather than silently leaving gaps after an outage. Previously completed older dates are not routinely refreshed. Late-attributed conversions outside that window may consequently remain unchanged, as requested.

Output is **Raw Ga4 & Meta Ads Data!AM:AS**, with headers in row 2 and newest rows starting at row 3:

| Column | Header | Meta source |
|---|---|---|
| AM | Day | date_start, daily insights |
| AN | Amount spent | spend, account currency |
| AO | CTR (link click-through rate) | inline_link_click_ctr / 100, displayed as percent |
| AP | Landing page views | actions: landing_page_view |
| AQ | Purchases | first available purchase total: omni_purchase, purchase, offsite_conversion.fb_pixel_purchase, onsite_conversion.purchase |
| AR | Platform | publisher_platform |
| AS | Placement | platform_position |

Purchase aliases are alternatives, not summed, to avoid counting the same purchase twice. Missing optional actions remain blank; reported zero values remain zero. Raw platform/placement identifiers use readable names where known; new identifiers are preserved as text. Currency comes from the selected account; EGP is displayed with E£. Queries are at account level with publisher_platform/platform_position breakdowns. **7-day click only** remains the default, excluding view-through; the attribution dropdown now allows other Meta API windows. Explicit conversions read the selected window's returned field, never silently substituting Meta's ad-set-default total. No country filter is added. Meta API restrictions can affect comparison with another connector's results.

## One-time Meta app connection

Unlike Google's built-in Analytics services, Facebook Login requires an application registered with Meta. A connector such as SyncWith supplies its own registered app. An independent importer needs an app controlled by its owner.

The current installation uses the user's app **New Dashboard**, ID **1692565939119813**, with Marketing API and Facebook Login for Business. Login configuration **1177708964761954** uses a user access token with **ads_read**. The importer reads the App ID, App Secret and configuration ID from **Automation Settings!AR10:AR12**, in the styled **Meta App Connection** section. Credentials are not embedded in source or committed to the repository.

The installed Google preflight completed successfully and generated this callback URL:

    https://script.google.com/macros/d/1eH2lBiidZtj8ibxd8JXxhnM-11dFYo8oZK0O566VETruCaIfE5e7-Lf5/usercallback

To finish connecting:

1. Register that exact URL in the Meta app's allowed OAuth redirect URIs, preserving other entries. This is done for the current app.
2. Complete **AR10** (App ID), **AR11** (App Secret) and **AR12** (login configuration ID). These are populated for the current app; access tokens are never pasted into the sheet.
3. The Facebook Login for Business configuration must request **ads_read** with a **user access token**. App roles, account access, reviews and access tiers remain subject to Meta's requirements.
4. Run syncMetaPlatforms. Open the generated Facebook login URL in **AO12** and complete Facebook authorization personally.
5. Enter the intended ad account ID in **AO10**, then run syncMetaPlatforms again. The Facebook login must have reporting access to that account. The script validates its account ID, timezone and currency, starts the four-hour trigger and imports the two dates.

Facebook authorization and account listing have succeeded. The user selected **Ultra Medix [act_677835955347613]**. The first live cycle completed on **2026-11-28 at 20:04 Africa/Cairo**, publishing 17 placements for today and 18 for yesterday from row 3, with older history still present. One recurring trigger was verified at **every 4 hours**. The old SyncWith platform report remains scheduled hourly. The user chose to disable it personally later; until then it can overwrite this export.

The entry point checks that all existing Google project permissions have been granted before opening Facebook login. If Google requests missing permissions, complete its review in the editor; a callback cannot display that consent screen itself.

## Settings and recovery

- AO10: ad account ID, stored as text; AO11: validated currency; AO12: Facebook login link/status; AO13: callback URL; AO14: **Reconnect Facebook** checkbox.
- AO16: export tab; AO17: AM:AS; AO18: header 2; AO19: first data 3.
- AO22: refresh interval (1, 2, 4, 6, 8 or 12 hours); AO23: one previous day; AO24: account timezone; AO25: attribution dropdown, default **7-day click**.
- AO27: run function; AO30: last complete cycle; AO31: progress/error; AO32: provisional-data reminder.

After changing the interval, run syncMetaPlatforms to apply it immediately; otherwise the next old scheduled run applies it.

To use another ad account later, **manually clear only Raw Ga4 & Meta Ads Data!AM3:AS**, keeping row 2 and every other column, enter the new account ID in AO10 and run syncMetaPlatforms. The script never clears the old account's history to perform a switch. It refuses to switch if existing export rows remain. After Meta validates access and confirms that the export is empty, the new account starts with today and yesterday; its continuation state and initial date are reset, while the recurring trigger is reused. No second account is connected during installation/testing.

To change Facebook login, check **AO14**, run syncMetaPlatforms and open the new AO12 login link. On Facebook, use **Log into another account** to select the intended login, authorize, then run syncMetaPlatforms again. The checkbox resets after the reconnect request is processed. This replaces the saved Meta login without clearing export data. A new ad account still requires access under the authorized Facebook login and the app's permissions.

The script validates every API page before publication. A complete day replaces its previous full platform/placement set; data and the day's completion metadata commit atomically. New values push older values down by rewriting only AM:AS, without inserting entire spreadsheet rows or touching adjacent exports. Partial reports never clear the previous day.

A shared script lock avoids overlapping automations. A saved cycle and a per-day developer-metadata ledger allow replay without duplicate rows. One recurring trigger and at most one continuation/watchdog belong to this importer. Transient errors retry and then continue automatically; revoked authorization or invalid settings require repair. Login has expiration and single-use nonce validation, and Meta errors are sanitized so credentials are not written to logs or the sheet. Expired/revoked Meta login requires reconnecting; this is not a promise of permanent authorization.

## Validation

Run **node --test integrations/meta-sheets/test/importer.test.mjs** from the dashboard repository. Sixteen local tests cover numeric conversion, missing/zero actions, purchase alias deduplication, exact-day requests, pagination, interrupted downloads, AM:AS-only atomic publication, history preservation, account selection, OAuth state, sheet credential configuration, explicit 7-day click values, ID parsing, guarded account switching and credential-safe errors. Google-side installation, Meta OAuth, selected-account validation, today's/yesterday's export and the four-hour trigger passed. An independent Ads Manager reconciliation has not been performed. Switching to another live account is tested with mocks, preserving the current Ultramedix connection.

References: [Meta authorization](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization), [login flow](https://developers.facebook.com/documentation/facebook-login/guides/advanced/manual-flow), [Insights API](https://developers.facebook.com/docs/graph-api/reference/adaccount/insights), [Google OAuth callback pattern](https://github.com/googleworkspace/apps-script-oauth2).

## Daily ad performance

**Daily.gs** is installed as **MetaDailyImporter.gs**, alongside the platform importer. Run only **syncMetaDaily** for setup, manual refresh, scheduled execution or continuation. It shares the existing Meta App Connection credentials and the installing user's Facebook authorization; it does not require a second Meta app or a pasted token.

Settings are in **Automation Settings!AT:AU**, styled like the adjacent sections. Daily account ID **AU10** is independent of the platforms account ID. The default is the currently connected Ultra Medix account. Output is **Raw Ga4 & Meta Ads Data!A:AF**: row 2 headers, data from row 3, dates descending. The first 30 columns match the requested example; **AE = Frequency** (Meta's ad/day frequency, not a sum across dates) and **AF = Video length** (seconds, when accessible). Daily IDs are written as strings to preserve all 18 digits. Only A:AF is rewritten; adjacent exports are untouched and no complete spreadsheet rows are inserted.

The daily cycle refreshes **today and yesterday every 4 hours** in the ad account's timezone. It retains older rows and repairs dates missed since installation. Complete API pages, creative details and validation are required before a day is published atomically with its completion ledger. A watchdog, a saved cycle, bounded retries and a single continuation trigger recover interrupted runs. Creative metadata is cached as each ad finishes, allowing later runs to reuse completed detail reads. Meta v26+ removed the root `ids` query, so this importer reads individual authorized ad/video nodes instead.

Delivery labels and creative details are **current at sync time**, not reconstructed historical status. A video length is used only when the creative exposes one unambiguous video ID and its length is accessible. Static ads, inaccessible video objects and multi-video creatives remain blank. No length is estimated from watch time, and no additional Page permissions are granted automatically. Missing optional metrics stay blank; reported zeros remain zero.

| Operation | Platforms | Daily performance |
|---|---|---|
| Run function | syncMetaPlatforms | syncMetaDaily |
| Ad account ID | AO10 | AU10 |
| Reconnect Facebook checkbox | AO14 | AU14 |
| Generated Facebook login link | AO12 | AU12 |
| Attribution choice | AO25 | AU25 |
| Manual clear before switching account | AM3:AS | A3:AF |

Checking Reconnect and running the matching function generates a fresh login link; open it and choose **Log into another account** on Facebook to change the login. Both exports share that login. Changing only an ad account ID does not require reconnecting if the current Facebook authorization already has reporting access. The script never deletes one account's history to switch to another: the user clears the relevant data block themselves, keeping row 2 and every other column.

Both attribution dropdowns list the v27 Insights API's individual windows/models, including click, view, engaged-view, default, data-driven, incremental, SKAN and sequenced variants. Availability depends on the account, campaign and breakdown; unsupported selections can fail or have unavailable values. These choices change **reporting**, not campaign delivery/optimization settings. Choose a window and run the matching function to refresh today/yesterday immediately. Earlier rows retain their previous attribution, so historical periods can intentionally contain different reporting windows. Inline metrics use their reported totals; explicit conversion metrics use the chosen attribution field. Separate attribution-window totals are never added together.

Live daily cycles passed on **2026-11-28**, including the v27-compatible detail reader. Frequency, current delivery and creative URLs were verified; unavailable video lengths are identified in AU32. An older 144-row sample remained unchanged after daily publication. The single daily trigger was inspected at **Every 4 hours**. Both old SyncWith schedules/settings are left for the user to manage.

Run **node --test integrations/meta-sheets/test/importer.test.mjs integrations/meta-sheets/test/daily.test.mjs tests/creative-discovery.test.mjs**. The 27 checks cover conversion attribution, zero/missing data, native dates, identifier precision, publication boundaries, video-source ambiguity, metadata caching inputs, pagination, interrupted downloads, account-switch protection and creative discovery.

## Creative Analysis coverage fix

The dashboard already detects creatives dynamically by Ad ID; the missing ads were hidden by the default **Active ads** filter. A live comparison found 18 recent ads in both the raw sheet and report API, while that filter showed 12. Selecting **All ads** immediately exposed the missing White Friday videos. The permanent default is now **All ads**, with explicit matching-ad and visible-card counts. Pagination still uses Load more creatives; date, search and status filters remain available. The canonical release and the launcher checkout were updated and tested on localhost:10000. The current business and host were retained.
