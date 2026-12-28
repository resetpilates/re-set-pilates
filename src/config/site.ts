// Single source of truth for business data. Anything TODO_VERIFY is unresolved
// business data, not design: never hard-code these values inside components.
export const TODO = "TODO_VERIFY";
export const isTodo = (v?: string) => !v || v.startsWith(TODO);

export const siteConfig = {
  brand: {
    name: "re:set pilates",
    tagline: "Reset Your Strength",
    supportingLine: "Strong body · Calm mind · Happier you",
  },
  locale: { default: "he", supported: ["he", "en"] as const },
  capacity: { reformerBeds: 5, maxGroupSize: 5 },
  social: {
    instagram: "https://www.instagram.com/resetpilates_/",
    tiktok: "https://www.tiktok.com/@reset.pilates",
    facebook: "https://www.facebook.com/profile.php?id=61595012095305",
    instagramHandle: "@resetpilates_",
    // Google Business Profile: paste the profile link and the "Ask for reviews" link once the listing is live
    googleBusiness: "https://g.page/r/CYP9NF0IiTdlEBM",
    googleReview: "https://g.page/r/CYP9NF0IiTdlEBM/review",
    // Google Place ID (from the profile, starts with "ChIJ"). Once set, directions and the map open the listing itself.
    googlePlaceId: TODO,
    tiktokHandle: "@reset.pilates",
  },
  contact: {
    // One studio number for WhatsApp and calls. WhatsApp is the first line of contact in Israel.
    phone: "050-837-1101", // shown as is (local format)
    whatsapp: "972508371101", // international digits only: 972 + the number without its leading 0
    email: "resetpilates11@gmail.com", // main customer contact: all important communication goes here
    streetHe: "גזית 1",
    streetEn: "Gazit 1",
    cityHe: "הוד השרון",
    cityEn: "Hod Hasharon",
    publicAddress: "TODO_VERIFY_PUBLIC_ADDRESS",
    mapsQuery: "Gazit 1, Hod Hasharon, Israel",
    geo: { lat: 32.1506, lng: 34.8888 }, // approximate: TODO_VERIFY
    geoVerified: false, // set true once lat/lng match the pin on the Google profile; only then is it published in the schema
    postalCode: TODO,
    hours: TODO,
    // Structured opening hours for Google (schema). Must match the Google Business Profile exactly.
    // Days: Su Mo Tu We Th Fr Sa. Example: { days: ["Su", "Mo", "Tu", "We", "Th"], opens: "07:00", closes: "21:00" }
    openingHours: [] as { days: ("Su" | "Mo" | "Tu" | "We" | "Th" | "Fr" | "Sa")[]; opens: string; closes: string }[],
    parking: { he: "חניה ברחוב", en: "Street parking" },
  },
  // WhatsApp Business extras on the same number. Each link stays hidden on the site until it is filled in.
  whatsappBusiness: {
    catalog: TODO, // wa.me/c/972508371101 once the catalog has items
    channel: TODO, // whatsapp.com/channel/… (studio news, schedule, openings)
    // Invite links for the member groups, one per class (chat.whatsapp.com/…)
    groups: { reformer: TODO, teens: TODO, mat: TODO } as Record<"reformer" | "teens" | "mat", string>,
  },
  // Shown on invoices and receipts once filled (hidden while TODO).
  business: {
    legalName: TODO, // the registered business name, e.g. "Orit Schieber Abitan"
    taxId: TODO, // עוסק פטור / מורשה number
  },
  // Feature flags
  policies: {
    cancelHours: 24, // group classes, private, duo and closed groups: cancel at least 24 hours before to avoid a charge (private events: 5 days, studio terms §8)
    // Date of the studio terms in force. Bump it when Orit changes the terms: everyone is asked to accept again.
    termsVersion: "2026-11-10",
    // Still pending in LAUNCH-CHECKLIST.md. Enable only after the wording and renewal rules are approved.
    healthDeclarationApproved: false,
    privacyPolicyApproved: false,
    pregnancyUpTo: TODO, // e.g. "week 30": Orit to confirm
  },
  flags: {
    // Launch pricing overlay (never overwrites the core pricing model). Off: the price list carries no overlay
    // any more, a class is never under PRICE_FLOOR in pricing.ts.
    launchPricing: false,
    // Prices on the public site. On: Reformer, teens and packages show their prices; Mat Pilates, while it is
    // coming soon (comingSoonKinds in pricing.ts), shows "Coming soon" in place of every price (owner, 21 Dec 2026).
    // Off: every price reads "Price on request" with a WhatsApp / contact link instead.
    showPrices: true,
    // Prototype: show unapproved prices with a "pending approval" marker.
    showUnapprovedPrices: true,
    // Prototype: member/visitor switch on the profile screen. Remove in production.
    demoMode: false,
    // Progress currently has browser-only prototype storage, not instructor sharing.
    progressLive: false,
    // Real reviews/press only; hidden until verified entries exist.
    showReviews: true,
    // Online payment (Bit + card) is not connected yet. While false, every buy/book button ends in the
    // launch waitlist form (Airtable "Launch Waitlist") instead of a checkout. Turn on once a provider is live.
    paymentsLive: false,
  },
  // Payment options offered at the end of checkout (only shown once flags.paymentsLive is on).
  // The booking and payment system is built in-house; add each provider's payment link here.
  payments: [
    { id: "bit", url: TODO },
    { id: "card", url: TODO },
  ] as { id: "bit" | "card"; url: string }[],
  analytics: {
    // Google Analytics 4 web stream for resetpilates.org (property "RE:SET Pilates"). Loaded by src/lib/analytics.ts.
    ga4MeasurementId: "G-H3BZYV48EF",
    // Google Tag Manager container (owner, 10 Dec 2026), for tags other than GA4 (GA4 is loaded directly above:
    // a GA4 tag inside the container would count every page view twice). Public site only, never the studio hub.
    gtmContainerId: "GTM-WBPGQD6B",
  },
  // Public web address (Cloudflare). Used for the sitemap and robots.txt.
  siteUrl: "https://resetpilates.org",
  // Cloudflare Turnstile site key (public). Leave empty to skip the bot check; the secret key lives only in the Worker.
  turnstileSiteKey: "0x4AAAAAAFU9mcKzrVwPIAhL",
  // Opening screen of the installed app (18 Nov 2026): three layouts to choose from, see components/Welcome.tsx.
  // Preview each with ?welcome=a / b / c. Photos are new angles of the real room, rendered from the owner's studio photos.
  welcome: {
    layout: "a" as "a" | "b" | "c",
    // Live (owner, 18 Nov 2026): layout a, full screen, with the room seen from above (the photo first shown in c).
    photo: { a: "/assets/welcome/above.webp", b: "/assets/welcome/arch.webp", c: "/assets/welcome/above.webp" },
  },
  studioMedia: {
    // Home first screen (18 Nov 2026): Orit in a plank with a leg lift on a Reformer, set in the real studio room (arches, sheer curtains).
    // A silent 10-second loop over a still of its first frame; rendered from the owner's real room and portrait photos, replace with
    // real footage after the shoot. Wide for laptops and landscape tablets, tall for phones.
    // "still": the photo fills the whole first screen, headline and buttons sit on the photo itself (19 Nov 2026, owner preview).
    // "video": the same shot as a silent loop with the cream card on it. One word switches between them.
    // "reel" (20 Dec 2026): real phone footage of Orit teaching in the studio. Upright screens get the clip full screen with
    // the headline on it; wide screens get the headline beside the clip as a tall panel, with a real photo next to it
    // (the clips are upright 576×1024, so they are never stretched across a wide screen).
    heroMode: "reel" as "still" | "video" | "reel",
    heroReel: { video: "/media/real/orit-arms.mp4", poster: "/assets/real/motion/orit-arms.webp", side: "/assets/real/motion/orit-bar.webp" },
    // "In motion" on the home page: real clips and photos of Orit, in the order of content `home.motion.items` (one caption
    // each). To add one: drop the file in public/media/real (clips, silent, upright) or public/assets/real/motion (photos and
    // clip posters), add a line here and a caption in en.ts and he.ts. `focus` is the object-position of the upright crop.
    motion: [
      { kind: "video", src: "/media/real/orit-lunge.mp4", poster: "/assets/real/motion/orit-lunge.webp" },
      { kind: "photo", src: "/assets/real/motion/orit-bar.webp", focus: "62% 40%" },
      // The studio's own story clip, "Getting ready for you": its caption is part of the film, so none is drawn on it (`bare`)
      { kind: "video", src: "/media/real/getting-ready.mp4", poster: "/assets/real/motion/getting-ready.webp", bare: true },
      { kind: "photo", src: "/assets/real/motion/orit-springs.webp", focus: "62% 50%" },
    ] as { kind: "video" | "photo"; src: string; poster?: string; focus?: string; bare?: boolean }[],
    // "The space" on Home (20 Dec 2026): a slow sweep across the room (the studio's own footage, slowed, no captions, 4:5,
    // plays forward then back so it loops without a jump) as the big tile of a mosaic, with real photos around it.
    // Owner: the room only here (arches, wall, entrance, coffee corner, the clean boutique feel), no Reformer close-ups.
    // `tiles` follows content `space.tiles`; `wide` tiles take two columns.
    // Owner, 22 Dec 2026: the equipment wall, coffee corner and curtains photos are out until sharper ones arrive; three tiles
    // (one wide, two small) keep the grid even beside the film. Add new photos in pairs, or one wide, to keep it balanced.
    spaceFilm: { video: "/media/real/room.mp4", poster: "/assets/real/motion/room-film.webp" },
    // Two on the Reformers, side by side (owner's clip, 21 Dec 2026: denoised, sharpened, silent). Shown on "My classes" while nothing is booked.
    duoFilm: { video: "/media/real/duo-reformer.mp4", poster: "/assets/real/motion/duo-reformer.webp" },
    // Home "Our classes", the Personal tab (owner's clip, 22 Dec 2026: two on the Reformers with the straps; denoised, sharpened,
    // lifted a touch brighter, silent). Upright, so the tab's frame turns upright with it instead of stretching the clip.
    personalFilm: { video: "/media/real/personal-session.mp4", poster: "/assets/real/motion/personal-session.webp" },
    // Owner, 22 Dec 2026 (later): only the studio's own footage on Home. The three older room photos are out; two upright
    // stills from the 20 Dec footage stand beside the film (the footage has three views of the room: the arches are the film).
    spaceTiles: [
      { src: "/assets/real/wall.webp", focus: "35% 50%" },
      { src: "/assets/real/curtains.webp" },
    ] as { src: string; wide?: boolean; focus?: string }[],
    // "Meet the Reformer" (studio film, 20 Dec 2026): a 47-second tour of the bed, part by part, with its own Hebrew captions.
    // Home (under the first-class steps) and the Reformer class page.
    meetReformer: { video: "/media/real/meet-reformer.mp4", poster: "/assets/real/motion/meet-reformer.webp" },
    heroVideo: "/media/hero-orit-wide.mp4",
    heroVideoTall: "/media/hero-orit-tall.mp4",
    heroPhoto: "/assets/hero-orit-wide.webp",
    heroPhotoTall: "/assets/hero-orit-tall.webp",
    // Link preview (WhatsApp, Instagram, Facebook, Google): the RE:SET logo on white, 1200×630 (new file name so WhatsApp drops its cached preview). og-studio-real.jpg (a real studio
    // photo) is for the schema.org photo list only; the owner asked that a shared link shows the logo, not the studio.
    ogImage: "/assets/og-logo-v2.jpg",
    ogStudio: "/assets/og-studio-real.jpg", // real photo (17 Nov 2026): the two arches and the coffee corner
    // The Studio page (About, 22 Dec 2026): only the studio's own phone footage and photos from 20 Dec, nothing rendered.
    // First screen: a photo of Orit beside the headline (wide screens only) and the film of the room. `story` sits beside
    // "Small on purpose". `room` is the row of upright reels, in the order of content `about.room` (one caption each).
    // To swap in new photos from the owner: drop them in public/assets/real and point these at them.
    about: {
      side: { src: "/assets/real/motion/orit-bar.webp", focus: "62% 30%" },
      film: { video: "/media/real/room.mp4", poster: "/assets/real/motion/room-film.webp" },
      story: { src: "/assets/real/motion/orit-springs.webp", focus: "62% 50%" },
      room: [
        { kind: "video", src: "/media/real/duo-reformer.mp4", poster: "/assets/real/motion/duo-reformer.webp" },
        { kind: "photo", src: "/assets/real/wall.webp" },
        { kind: "video", src: "/media/real/personal-session.mp4", poster: "/assets/real/motion/personal-session.webp" },
        { kind: "photo", src: "/assets/real/curtains.webp" },
      ] as { kind: "video" | "photo"; src: string; poster?: string; focus?: string }[],
    },
    // Real photos of the studio (owner, 17 Nov 2026), Instagram header and captions cropped off.
    real: {
      lead: "/assets/real/room.webp",
    },
    // Chat launcher and chat header avatar: the same logo on white, sized to sit inside a circle.
    chatAvatar: "/icons/icon-chat-512.png",
    // The chat button (owner, 22 Dec 2026): Orit's own photo, head and shoulders cut out of its background, so she can rise
    // out of a blush disc with the logo behind her. Never mirrored. A new photo = a new file name.
    chatFace: "/assets/real/orit-chat.webp",
    // The RE:SET logo with PILATES under it on a white square, sized to sit inside a circle: welcome screen.
    mark: "/assets/reset-mark.png",
    // Vector versions (traced from the logo): the letters alone, and the letters with PILATES under them. Header and hero.
    markSvg: "/assets/reset-mark.svg",
    wordmark: "/assets/reset-wordmark.svg",
    wordmarkCream: "/assets/reset-wordmark-cream.svg", // same lockup in cream, for the dark (ink) membership card
    music: "", // optional user-uploaded track; never autoplays
  },
};

/** WhatsApp chat link to the studio, with an optional pre-written first message. */
export function waLink(text?: string) {
  const base = `https://wa.me/${siteConfig.contact.whatsapp}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/** Phone link in international form (works from abroad too). */
export const telLink = () => `tel:+${siteConfig.contact.whatsapp}`;

/** Google Maps link: opens the Google listing once the Place ID is set, the address until then. */
/** Public address line. The street is deliberately left out: the owner asked that it not appear on the site. */
export const addressLine = (he: boolean) => (he ? siteConfig.contact.cityHe : siteConfig.contact.cityEn);

export function mapsLink() {
  const c = siteConfig.contact;
  const q = isTodo(siteConfig.social.googleBusiness) ? c.mapsQuery : `${siteConfig.brand.name}, ${c.mapsQuery}`;
  const place = isTodo(siteConfig.social.googlePlaceId) ? "" : `&query_place_id=${siteConfig.social.googlePlaceId}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}${place}`;
}

/** Keyless Google Maps embed. Searches the business name once the profile is live so the pin shows the listing. */
export function mapsEmbedSrc(lang: string) {
  const c = siteConfig.contact;
  const q = isTodo(siteConfig.social.googleBusiness) ? c.mapsQuery : `${siteConfig.brand.name}, ${c.mapsQuery}`;
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&hl=${lang}&z=17&output=embed`;
}

export type Lang = (typeof siteConfig.locale.supported)[number];
