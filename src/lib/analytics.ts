// Google Analytics 4, loaded straight from the site. Events go through track(); page
// views are sent by <PageViews /> in App.tsx on every route change, because the app changes pages
// without reloading. Google Tag Manager loads alongside for the ad pixels (Meta, Google Ads, TikTok) on its
// own data layer, `gtmDataLayer`, so GA4's gtag commands never reach it: it gets one `virtual_page_view` per
// public page and one event per track() call, nothing else (setup and triggers: TAG-MANAGER.md).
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
  | "health_declared" // health declaration sent; no details ever (not its answers, not the doctor-approval result)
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

/** One page view per route change, to GA4 and to Tag Manager. Nothing is sent for the studio hub. */
export function pageView(pathname: string): void {
  if (isStudioPath(pathname)) return;
  const page = {
    page_path: pathname,
    page_location: location.href,
    page_title: document.title,
    page_language: document.documentElement.lang,
  };
  // Tag Manager's page trigger: use this, never "History Change" (that one also fires inside the studio hub).
  gtmPush({ event: "virtual_page_view", ...page });
  if (loaded) (window as W).gtag?.("event", "page_view", page);
}

/**
 * Never sent to Tag Manager, so never to an ad pixel (Meta, Google Ads, TikTok): anything about a visitor's
 * health, body or training profile, and the chat (its topic can be a health question). Ad platforms forbid
 * health data and Israeli privacy law treats it as sensitive.
 */
export const NOT_FOR_AD_PIXELS: ReadonlySet<AnalyticsEvent> = new Set<AnalyticsEvent>([
  "health_declared",
  "progress_view",
  "onboarding_step",
  "onboarding_complete",
  "checkin_submit",
  "milestone_earned",
  "progress_export",
  "recommendation_view",
  "chat_open",
  "chat_question",
]);

/**
 * Events that may say only that they happened: no details at all, to GA4 or anywhere else.
 * health_declared once carried whether a doctor's approval is needed; health data never goes to analytics.
 */
export const NO_DETAILS: ReadonlySet<AnalyticsEvent> = new Set<AnalyticsEvent>(["health_declared", "checkin_submit"]);

/** The details that may be sent with an event: none for NO_DETAILS events, whatever a caller passes. */
export function sendableParams(event: AnalyticsEvent, params: Params): Params {
  return NO_DETAILS.has(event) ? {} : params;
}

export function track(event: AnalyticsEvent, rawParams: Params = {}) {
  const params = sendableParams(event, rawParams);
  if (import.meta.env.DEV) console.debug("[analytics]", event, params);
  if (isStudioPath(location.pathname)) return;
  if (!NOT_FOR_AD_PIXELS.has(event)) gtmPush({ event, ...params });
  if (loaded) (window as W).gtag?.("event", event, params);
}

/**
 * Google Tag Manager, for the ad pixels. The standard snippet, run from our own bundle rather than inline in
 * index.html, so the strict CSP in public/_headers stays free of 'unsafe-inline'. Production only, never the
 * studio hub.
 * - Own data layer (`gtmDataLayer`, the snippet's `l=` option): GA4's gtag commands on `dataLayer` never reach
 *   the container, so no GA4 call can fire a Tag Manager trigger or be counted twice.
 * - Loads after the page has finished loading, when the browser is idle (owner, 21 Dec 2026), so it never
 *   competes with the first screen on a phone. Events from before that wait in the data layer and are
 *   processed in order once it arrives; a visitor who leaves in the first seconds is not seen by the pixels.
 */
const GTM_LAYER = "gtmDataLayer";
let tagManagerOn = false;

function gtmPush(entry: Record<string, unknown>): void {
  if (tagManagerOn) ((window as unknown as Record<string, unknown[]>)[GTM_LAYER]).push(entry);
}

export function loadTagManager(): void {
  const id = siteConfig.analytics.gtmContainerId;
  if (tagManagerOn || !import.meta.env.PROD || !id || isStudioPath(location.pathname)) return;
  tagManagerOn = true;
  const w = window as unknown as Record<string, unknown[]>;
  w[GTM_LAYER] = w[GTM_LAYER] ?? [];
  w[GTM_LAYER].push({ "gtm.start": Date.now(), event: "gtm.js" });
  const inject = () => {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}&l=${GTM_LAYER}`;
    document.head.appendChild(s);
  };
  const whenIdle = () =>
    "requestIdleCallback" in window ? requestIdleCallback(inject, { timeout: 3000 }) : setTimeout(inject, 200);
  if (document.readyState === "complete") whenIdle();
  else addEventListener("load", whenIdle, { once: true });
}
