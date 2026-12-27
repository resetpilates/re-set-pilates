// Wording helpers for the intro offer (config/promo.ts): fills {price}, {date} and {n} the same way on the
// strip above the header and on the offer card in the booking sheet and on the price list.
import { introOffer } from "../config/pricing";
import { heroSeason } from "../config/hero";
import { promo, promoLive } from "../config/promo";
import { waLink } from "../config/site";
import { daysUntil } from "./health";
import { useI18n } from "./i18n";
import { useStore } from "./store";
import { waReady } from "./whatsapp";

export function usePromoText() {
  const { t, lang } = useI18n();
  const end = new Date(`${promo.endsOn}T12:00:00`);
  const date = lang === "he" ? `${end.getDate()}.${end.getMonth() + 1}` : `${end.getDate()} ${t.common.months[end.getMonth()]}`;
  const left = daysUntil(promo.endsOn);
  const fill = (s: string) => s.replace("{price}", String(introOffer.price)).replace("{date}", date).replace("{n}", String(left));
  const p = t.promoStrip;
  return { p, fill, left, countdown: left <= 0 ? p.lastDay : fill(p.daysLeft), wa: waLink(fill(p.wa)) };
}

/** The offer is for new customers: someone with no plan who has never booked on this device. */
export function useIntroOfferFor() {
  const store = useStore();
  return promoLive() && waReady() && !store.planId && !store.planPending && store.bookings.length === 0;
}

/** True while the home page's first screen itself sells the offer, so the strip above the header stays off that page. */
export function useHeroOffer() {
  const forMe = useIntroOfferFor();
  return forMe && !!heroSeason()?.offer;
}
