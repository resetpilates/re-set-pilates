# re:set pilates — working notes for Claude

Bilingual (Hebrew default / English) marketing site + installable booking app for a boutique Reformer Pilates studio in Hod Hasharon.
One Vite + React + TypeScript codebase, served by a Cloudflare Worker (`worker/`). Owner: Eli (cdlvpflooring-prog); studio: Orit.

## Run and check

```bash
bun install
bun run dev          # http://localhost:5173 (the app's .claude/launch.json uses this)
bun test src/        # pricing + plan rules
bun run build        # tsc (app + worker) + vite build; run before every PR
```

## Where things live

- `src/config/pricing.ts` — the whole price list. Every page, checkout, receipt, chat answer and schema.org offer reads it; never hard-code a price in a component or in copy.
- `src/config/schedule.ts` — the class timetable from the studio's latest poster (weekday, time, instructor), repeated weekly from `startsOn`, plus the `freeTrial` switch. A new poster = replace `week`, `source`, `startsOn`; update `src/lib/booking.test.ts`.
- `src/config/packages.ts` — closed-group packages (private group, event). `src/config/shop.ts` — studio shop (coming soon).
- `src/lib/analytics.ts` — GA4 (loaded directly) and Google Tag Manager (ad pixels, own data layer `gtmDataLayer`, loads after page load, never the studio hub, never health events). Container rules in `TAG-MANAGER.md`.
- `src/config/site.ts` — contact, flags (`launchPricing`, `paymentsLive`, `demoMode`), media slots (`studioMedia.ogImage` is the link-preview image).
- Real footage of Orit (20 Dec 2026): clips in `public/media/real` (silent, upright 576×1024, about 1 MB each), photos and clip posters in `public/assets/real/motion`. `studioMedia.heroMode: "reel"` puts the clip on the home first screen (full screen on phones, a tall panel beside the headline on wide screens); `studioMedia.motion` is the "In motion" reels row, one caption each in `home.motion.items`. `LoopVideo` in `ui.tsx` plays a clip only on screen, with a pause button, and not at all by itself under reduced motion. Never mirror or stretch real footage. "The space" on Home is `SpaceMosaic` in `blocks.tsx`: a slow caption-free sweep of the room (`studioMedia.spaceFilm`; owner: the room only, no Reformer close-ups in this section) as the big tile, real photos around it (`studioMedia.spaceTiles`, descriptions in `space.tiles`); About keeps the photo strip `SpaceGallery`. `studioMedia.meetReformer` is the studio's own "Meet the Reformer" tour film (Hebrew captions inside the film), shown by `MeetReformer` in `blocks.tsx` on Home and the Reformer class page; a clip whose caption is part of the film takes `bare: true` in `motion` so no second caption is drawn on it.
- The dark "five beds" look on the app screens (owner, 21 Dec 2026, v5.7 in `global.css`): `.panel-ink` is the ink gradient panel with ivory words and ivory buttons (Profile's signed-out card); `.profile-v2` gives Profile hairline cards and fact-tile progress figures; My classes with nothing booked is the same panel with the clip `studioMedia.duoFilm` on top. v5.8 takes it further: the My progress intro and the empty Payments & receipts list open with `.panel-ink`; `.soft-cards` on a parent (Contact) or `.card--soft` gives the hairline cards anywhere. v5.9: `.pricing-v2` on the Pricing page makes the intro offer the ink panel, plans hairline cards with serif figures, and the popular plan filled dark.
- `src/content/en.ts`, `he.ts` — all copy, same shape (`en.ts` defines the type). Add a key to both.
- `src/components/blocks.tsx` — home "Our classes" (`ClassWays`: In a group / Personal / Whole studio), pricing list, teens plan, packages, class-price strip, lead form. `ui.tsx` — small pieces (`PayCards` = "We accept").
- The services page (`Services` in `src/pages/Services.tsx`, owner 21 Dec 2026) is one numbered list with no photos: three groups (In a group / Personal / Whole studio, labels from `home.ways`), each row opening the service's page; styles are the `.svl` rules in the v5.10 section of `global.css`. Each service's own page still uses its photo from `config/services.ts`.
- `src/components/Shell.tsx` — header (wordmark, language, WhatsApp, Book, menu), tab bar, footer.
- `src/styles/global.css` — one stylesheet, appended in dated "v3.x" sections; later rules override earlier ones. Add a new section at the end rather than editing old ones.
- `worker/preview.ts` — injects title / Open Graph / canonical tags per page for WhatsApp, Instagram, Facebook and Google (the app never runs there).
- **Studio hub** (Orit's command center, `/he/studio` · `/en/studio`, passcode): `src/pages/Studio.tsx` (screens: Today, Leads, Classes, Members with a full page per customer, Money with payments, receipts and memberships, Marketing, Wiki), copy and the help wiki in `src/content/studio.ts`, styles in `src/styles/studio.css`, Worker side in `worker/studio.ts` (`/api/studio/login · data · member · act · docs · file · google · mail · drive`), shared shapes in `src/lib/studioTypes.ts`. It is loaded only when opened, so its copy and CSS stay out of `en.ts` / `he.ts` / `global.css` on purpose. It never reads Health & Consent or Trainer Check-ins. Secrets: `STUDIO_PASSCODE` (8+ characters; without it the hub stays closed), optional `META_ADS_TOKEN` + `META_AD_ACCOUNT` for the ads numbers. **Google** (`worker/google.ts`, secrets `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`, setup in LAUNCH-CHECKLIST.md): Orit connects the studio's Google account once from the Wiki; the refresh token is stored encrypted in the `DOCS` bucket (`system/google.json`). Gmail: emails waiting for her reply on Today, every email with a customer on her page, reply or write from the hub (sent from her Gmail). Calendar: her events on Today and Classes; the classes with who is booked are written into her calendar by the cron trigger every 30 minutes (`syncCalendar`). Drive: every uploaded document is copied into "re:set studio documents" by kind (`drive.file` scope only). **Wiki** (the `help` tab): routines and how-tos from `src/content/studio.ts`, studio rules straight from the site's terms (`t.terms.sections`, never a second copy), and **Documents**: Orit uploads photos and files from her phone into the private R2 bucket `reset-studio-docs` (binding `DOCS`, `worker/docs.ts`), each labelled with a category (expense, invoice, tax, health, contract, other), date, note and, for expenses and invoices, amount and payee; search is over those labels; expense totals and a CSV for the accountant are built on the phone. Files open only through a 6-hour signed link; PDFs and photos show inline, anything else downloads. Health documents sit with the rest under the one studio passcode (owner's choice, 21 Nov 2026), so the hub *does* hold medical papers there, even though it never reads Airtable's Health & Consent. `bun run wiki:export` rewrites `wiki/` (Markdown notes for an Obsidian vault) from the wiki text: run it after changing wiki copy or the terms. Nothing private goes in the repo or the bundle.
- `LAUNCH-CHECKLIST.md` — open business items; its Pricing section mirrors `pricing.ts`.

## Pricing rules (owner, 21 Dec 2026)

- A Reformer single class is ₪60. Passes: 5 classes ₪285 (₪57 a class), 10 ₪550 (₪55), 15 ₪750 (₪50). Monthly: 4 classes ₪220 (₪55), 8 ₪424 (₪53), 12 ₪588 (₪49), 16 ₪750 (₪47), Unlimited ₪900. A Reformer class is never cheaper than ₪47 on any plan (`PRICE_FLOOR`).
- Mat Pilates is ₪5 a class less than Reformer on every general plan (`priceFor(plan, kind)`); never type Mat prices by hand.
- Teens and active-duty soldiers never pay more than ₪50 a class, single or with a plan (`CONCESSION_MAX`).
- Private group ₪375, event package ₪750. Gift cards sell the passes (₪285 / ₪550 / ₪750).
- One dated exception: the year-end intro offer, 3 classes for ₪100 (`introOffer` in `pricing.ts`, new customers, until 31 Dec 2026, claimed on WhatsApp, not in checkout or Airtable). It runs a scrolling strip above the header on every public page and an offer card in the booking sheet and on the price list (`config/promo.ts`, `PromoStrip` in `Shell.tsx`, `IntroOfferCard` in `blocks.tsx`); all of it hides itself after `endsOn`. The free first class (`freeTrial`) is off.
- Mat Pilates shows "Coming soon" instead of any price while it is coming soon (owner, 21 Dec 2026); Reformer, teens and packages show their prices. `priceShown(kind)` in `blocks.tsx` = `flags.showPrices` (site.ts) and `kindOnSale(kind)` (pricing.ts); the chat and schema.org leave Mat prices out too. With `flags.showPrices` off, every price reads "Price on request" with WhatsApp / contact links (`PriceAsk` in `blocks.tsx`).
- No launch overlay: `flags.launchPricing` is off and no item carries `launchPrice` / `bonusSessions`. `src/config/pricing.test.ts` enforces all of this; update the tests with any price change.
- The Worker charges what Airtable *Plans & Prices* says: a price change here needs the same change there.

## Conventions

- Mobile first: most visitors are on phones. Check every change at 390px wide and in both languages (Hebrew is RTL: use logical properties, `inset-inline`, `margin-inline-start`).
- Keep the aesthetic: Cormorant Garamond display, Inter / Heebo UI, warm ivory background, blush accent with a touch of sage (the "Hygge Haven" palette, `--hy-*` tokens in the v5.0 section of `global.css`), rounded cards. Reuse `.card`, `.btn`, `.pill`, `.eyebrow`, `.tiny`.
- Mat Pilates is not running yet (owner, 21 Dec 2026): wherever it is named it says "coming soon" / "בקרוב". The service name, short name and price-list switch carry the label in `en.ts` / `he.ts` (`comingSoon` in `config/services.ts`); keep it in any new copy until Mat classes open. Mat plans cannot be bought meanwhile (`comingSoonKinds` in `pricing.ts`): the price list shows Mat prices but opens the request form, and the checkout page and the Worker refuse a Mat plan.
- The home headline is "Welcome to" + the re:set logo (`home.heroWelcome`, `.home-hero__title--welcome`).
- Business facts marked `TODO_VERIFY` are unresolved, never guessed.
- Branch per task (`claude/<topic>`), PR into `main`. Commit messages say what changed for the owner, not which files.
