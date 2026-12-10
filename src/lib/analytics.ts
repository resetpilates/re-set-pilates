// GA4-ready event layer. Pushes to dataLayer when present; no-op otherwise.
import { siteConfig } from "../config/site";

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

export function track(event: AnalyticsEvent, params: Record<string, string | number | boolean> = {}) {
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer?.push({ event, ...params });
  if (import.meta.env.DEV) console.debug("[analytics]", event, params);
}

/**
 * Google Tag Manager. The standard snippet, run from our own bundle rather than inline in index.html,
 * so the strict CSP in public/_headers stays free of 'unsafe-inline'.
 * Skipped in local dev and in the studio hub (Orit's private screens are not marketing traffic).
 * Page views on in-app navigation come from GA4's "page changes based on browser history events" setting.
 */
export function loadTagManager() {
  const id = siteConfig.analytics.gtmContainerId;
  if (!id || import.meta.env.DEV) return;
  if (/^\/(he|en)\/studio(\/|$)/.test(location.pathname)) return;
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}
