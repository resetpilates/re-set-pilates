// Limited-time intro offer, shown as a scrolling strip above the header on every public page
// (PromoStrip in src/components/Shell.tsx; never in the studio hub). The price itself lives in pricing.ts (`introOffer`).
// The strip hides itself after the last day (Asia/Jerusalem), so it can never make a stale promise:
// to end it early set enabled to false; to extend it, move `introOffer.endsOn` in pricing.ts (and its test).
import { introOffer } from "./pricing";
import { studioDate } from "../lib/health";

export const promo = {
  enabled: true,
  /** Bump when the offer changes, so people who closed the old strip see the new one. */
  id: "intro-3for100-2026-12",
  endsOn: introOffer.endsOn,
} as const;

/** True while the offer can still be bought: today, studio time, is on or before the last day. */
export const promoLive = (now = new Date()) => promo.enabled && studioDate(now) <= promo.endsOn;
