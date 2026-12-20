// Google Analytics 4, loaded straight from the site. Events go through track(); page
// views are sent by <PageViews /> in App.tsx on every route change, because the app changes pages
// without reloading. Google Tag Manager loads alongside for other tags (Meta, Google Ads…) and gets every
// track() event as a dataLayer event; GA4 itself is not in the container, so nothing counts twice.
// Orit's studio hub (/he/studio, /en/studio) is never measured: neither script loads when she opens it
// directly, and no page view or event is sent while she is in it.
import { TODO, siteConfig } from "../config/site";

export type AnalyticsEvent =
  | "book_reformer_click"
  | "hero_join_click"
  | "membership_click"
  | "launch_waitlist_join" // waitlist form shown instead of checkout while payments are not live
  | "plan_kind_select" // Reformer / Mat switch on the price list
  | "class_way" // In a group / Personal / Whole studio switch in "Our classes" on the home page
  | "package_request" // "Book your date" on a closed-group package
  | "terms_accepted" // studio terms (תקנון) ticked on the terms page
  | "health_declared" // health declaration sent (with whether a doctor's approval is needed)
  | "service_view"
  | "schedule_view"
  | "contact_click"
  | "whatsapp_click"
  | "promo_claim" // "Claim it" on the intro-offer strip above the header (opens WhatsApp)
  | "promo_close" // the intro-offer strip closed with ×
  | "phone_click"
  | "language_switch"
  | "lead_form_start"
  | "request_form_submit" // request-a-session page (private, duo, groups)
  | "lead_form_submit"
  | "booking_confirmed"
  | "waitlist_join"
  | "quiz_complete"
  | "gift_card_start"
  | "shop_view"
  | "shop_notify" // "tell me when it's here" on a shop item or the teen set
  | "chat_open"
  | "chat_question"
  // Progress profile: never carries health values, only that something happened
  | "progress_view"
  | "onboarding_step"
  | "onboarding_complete"
  | "checkin_submit"
  | "milestone_earned"
  | "progress_export"
  | "recommendation_view";

type Params = Record<string, string | number | boolean>;
type W = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

const MEASUREMENT_ID = siteConfig.analytics.ga4MeasurementId;
const STUDIO_PATH = /^\/[a-z]{2}\/studio(\/|$)/;
let loaded = false;

/** True for Orit's studio hub, which stays out of every report. */
export function isStudioPath(pathname: string): boolean {
  return STUDIO_PATH.test(pathname);
}

/** Loads gtag.js once, in production, on a public page. Safe to call on every route change. */
export function loadAnalytics(pathname: string): void {
  if (loaded || !import.meta.env.PROD || !MEASUREMENT_ID || MEASUREMENT_ID === TODO) return;
  if (isStudioPath(pathname)) return;
  loaded = true;
  const w = window as W;
  w.dataLayer = w.dataLayer ?? [];
  // gtag must push the arguments object itself, not an array: that is the shape gtag.js reads.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag("js", new Date());
  // Page views are sent by pageView() so that in-app navigation counts, not just the first load.
  w.gtag("config", MEASUREMENT_ID, { send_page_view: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(MEASUREMENT_ID)}`;
  document.head.appendChild(s);
}

/** One page view per route change. Nothing is sent for the studio hub. */
export function pageView(pathname: string): void {
  if (!loaded || isStudioPath(pathname)) return;
  (window as W).gtag?.("event", "page_view", {
    page_path: pathname,
    page_location: location.href,
    page_title: document.title,
    page_language: document.documentElement.lang,
  });
}

export function track(event: AnalyticsEvent, params: Params = {}) {
  if (import.meta.env.DEV) console.debug("[analytics]", event, params);
  if (isStudioPath(location.pathname)) return;
  // Tag Manager reads plain { event } objects from dataLayer (gtag's own pushes are not GTM events).
  if (tagManagerLoaded) (window as W).dataLayer!.push({ event, ...params });
  if (loaded) (window as W).gtag?.("event", event, params);
}

/**
 * Google Tag Manager. The standard snippet, run from our own bundle rather than inline in index.html,
 * so the strict CSP in public/_headers stays free of 'unsafe-inline'. Production only, never the studio hub.
 * In-app page changes reach GTM through its built-in "History Change" trigger.
 */
let tagManagerLoaded = false;
export function loadTagManager(): void {
  const id = siteConfig.analytics.gtmContainerId;
  if (tagManagerLoaded || !import.meta.env.PROD || !id || isStudioPath(location.pathname)) return;
  tagManagerLoaded = true;
  const w = window as W;
  w.dataLayer = w.dataLayer ?? [];
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}
