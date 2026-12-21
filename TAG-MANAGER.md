# Google Tag Manager — how it is wired, and the rules for the container

Container **GTM-WBPGQD6B**, for the ad pixels: Meta (Facebook / Instagram), Google Ads, TikTok.
Google Analytics 4 (`G-H3BZYV48EF`) is **not** in the container: the site loads it directly (`src/lib/analytics.ts`).

## How the site loads it

- Public pages only, never the studio hub (`/he/studio`, `/en/studio`), never in local dev.
- After the page has finished loading, when the phone is idle, so it never slows the first screen.
  Anything that happened before that waits in the data layer and is processed in order.
- Own data layer: **`gtmDataLayer`** (not `dataLayer`, which belongs to GA4). Data Layer Variables in the
  container read from it automatically.

## Triggers to use

| What | Trigger in Tag Manager | Event name |
| --- | --- | --- |
| Page view (every page, also in-app navigation) | Custom Event | `virtual_page_view` (has `page_path`, `page_location`, `page_title`, `page_language`) |
| A click or form the site tracks | Custom Event | the event name, e.g. `whatsapp_click`, `lead_form_submit`, `booking_confirmed` |

Events Tag Manager receives: `book_reformer_click`, `hero_join_click`, `membership_click`, `launch_waitlist_join`,
`plan_kind_select`, `class_way`, `package_request`, `terms_accepted`, `service_view`, `schedule_view`,
`contact_click`, `whatsapp_click`, `promo_claim`, `promo_close`, `phone_click`, `language_switch`,
`lead_form_start`, `request_form_submit`, `lead_form_submit`, `booking_confirmed`, `waitlist_join`,
`quiz_complete`, `gift_card_start`, `shop_view`, `shop_notify`.

Never sent to Tag Manager (health, body, training profile, chat): see `NOT_FOR_AD_PIXELS` in `src/lib/analytics.ts`.

## Rules for the container

1. **No GA4 tag** (no "Google tag" with `G-H3BZYV48EF`, no GA4 Event tags): GA4 is already on the site, so every
   page view and event would count twice.
2. **Page tags fire on `virtual_page_view`**, not on "All Pages", "History Change" or "Initialization":
   "All Pages" misses in-app navigation, "History Change" also fires when Orit opens the studio hub from the site.
3. **Template tags only** (Meta Pixel, Google Ads Conversion / Remarketing, Conversion Linker, TikTok Pixel from the
   Community Template Gallery). **No Custom HTML tags and no Custom JavaScript variables**: the site's security
   policy blocks inline scripts and `eval`, so they silently do nothing.
4. **A new service needs its address allowed first** in `public/_headers` (Content-Security-Policy). Allowed now:
   Google Ads, Meta, TikTok, and Tag Manager's Preview mode. Check with Tag Assistant → "Page issues" after publishing.
5. **One Meta pixel, one TikTok pixel, one Google Ads account**, each firing once per trigger. Fewer tags = faster.
6. Publish with a version name and note, so a bad version can be rolled back in one click.
