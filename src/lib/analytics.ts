// Google Analytics 4, loaded straight from the site (no tag manager). Events go through track(); page
// views are sent by <PageViews /> in App.tsx on every route change, because the app changes pages
// without reloading. Orit's studio hub (/he/studio, /en/studio) is never measured: the script is not
// loaded when she opens it directly, and no page view or event is sent while she is in it.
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
  if (!loaded || isStudioPath(location.pathname)) return;
  (window as W).gtag?.("event", event, params);
}
