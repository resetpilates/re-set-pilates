import { tabIndexForKey } from "../lib/tabNavigation";
import { motion } from "motion/react";
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ReformerMini } from "./art";
import { Link, useSearchParams } from "react-router-dom";
import { classPrices, generalPlans, kindOnSale, perClass, planClasses, priceFor, pricing, teensPlan, type ClassKind, type PricingItem } from "../config/pricing";
import { packages } from "../config/packages";
import { scheduleConfig } from "../config/schedule";
import { services, type ServiceConfig, type ServiceId } from "../config/services";
import { isTodo, mapsEmbedSrc, siteConfig, waLink } from "../config/site";
import { reviews, roster, type Person } from "../config/team";
import type { Content } from "../content/en";
import { track } from "../lib/analytics";
import { bookingProvider, fromISO, hasClasses, showsDay, toISO, upcomingDays, type BookableService, type ClassSlot } from "../lib/booking";
import { useI18n } from "../lib/i18n";
import type { PlanUsage } from "../lib/plan";
import { relay } from "../lib/relay";
import { PREF_TIMES, type PrefTime } from "../lib/relayTypes";
import { useStore } from "../lib/store";
import { useIntroOfferFor, usePromoText } from "../lib/promoText";
import { sampleBeds, useRoster, type RosterSlots, type RosterStatus } from "../lib/roster";
import { scheduleName } from "../lib/relayTypes";
import { loadTurnstile } from "../lib/turnstile";
import { WaIcon } from "../lib/whatsapp";
import { ConsentField, ContactFields, HeardField, profileFrom, readContact, readExtras } from "./forms";
import { LoopVideo, MaskImg, Price, Reveal, Segmented } from "./ui";

export const instructorName = (id: string, isHe: boolean) => {
  const i = roster.find((x) => x.id === id);
  // First name only on class rows ("with Orit"); the full name stays on the founder's card.
  return i ? (isHe ? i.nameHe : i.nameEn).split(" ")[0] : "";
};

/** Same dark title band at the top of every inner page. */
export function PageHead({ title, sub, app = false }: { title: string; sub?: string; app?: boolean }) {
  return (
    <header className="phead tone-dark">
      <div className={`wrap ${app ? "wrap--app" : ""} stack gap-8 screen`}>
        <h1 className="display phead__title">{title}</h1>
        {sub && <p className="lede">{sub}</p>}
      </div>
    </header>
  );
}

/** Portrait (or monogram placeholder), name, role and short bio. */
export function PersonCard({ p, sample = false }: { p: Person; sample?: boolean }) {
  const { isHe, t } = useI18n();
  const name = isHe ? p.nameHe : p.nameEn;
  return (
    <div className="stack gap-12">
      {p.portrait ? (
        <MaskImg src={p.portrait} alt={name} ratio="4 / 5" />
      ) : (
        <div className="portrait" role="img" aria-label={`${name} · ${t.about.portraitSoon}`}>
          <span className="portrait__mono">{name[0]}</span>
          <span>{t.about.portraitSoon}</span>
        </div>
      )}
      <div className="stack gap-4">
        <span className="display d-sm">{name}</span>
        <span className="eyebrow">{isHe ? p.roleHe : p.roleEn}</span>
      </div>
      <p className="small muted">{isHe ? p.bioHe : p.bioEn}</p>
      {sample && !p.approved && <span className="badge badge--outline" style={{ alignSelf: "flex-start" }}>{t.common.sample}</span>}
    </div>
  );
}

export const planName = (p: PricingItem, t: Content, kind?: ClassKind | null) => {
  if (p.track === "teens") return t.pricing.teensPlan;
  const base =
    p.billingType === "monthly"
      ? p.perWeek === "unlimited"
        ? t.pricing.unlimited
        : `${p.perWeek}× ${t.pricing.perWeek}`
      : p.sessions === 1
        ? t.pricing.single
        : `${p.sessions} ${t.pricing.sessions}`;
  return kind ? `${base} · ${t.pricing.kinds[kind]}` : base;
};
/** What is left on a plan this week (monthly) or on the pass: "3 of 5 classes left on your pass", "1 of 2 classes left this week + 2 carried over". */
export const planLeft = (p: PricingItem, u: PlanUsage, t: Content) => {
  if (u.cap === null) return t.profile.unlimitedNote;
  const fill = (text: string, left: number) => text.replace("{left}", String(left)).replace("{cap}", String(u.cap));
  if (p.billingType !== "monthly") return fill(t.confirm.leftPass, u.left);
  // Carried-over classes sit on top of the weekly allowance, so they are named apart instead of inflating it
  return fill(t.confirm.leftWeek, Math.max(0, u.cap - u.used)) + (u.extra > 0 ? ` ${t.confirm.plusCarried.replace("{n}", String(u.extra))}` : "");
};
/** The booking button for a member: "Redeem 1 class · 3 of 5 left". */
export const redeemLabel = (p: PricingItem, u: PlanUsage, t: Content) => {
  if (u.cap === null) return t.confirm.redeemUnlimited;
  const week = p.billingType === "monthly" ? u.cap - u.used : u.left;
  if (week <= 0) return t.confirm.redeemCarried.replace("{n}", String(u.extra));
  return t.confirm.redeem.replace("{left}", String(week)).replace("{cap}", String(u.cap));
};
/** Price-list title for a pass during the launch month: "5 + 1 free" (poster 2); otherwise the plain name. */
export const listName = (p: PricingItem, t: Content) =>
  siteConfig.flags.launchPricing && p.billingType === "pass" && p.bonusSessions ? t.pricing.plusOne.replace("{n}", String(p.sessions)) : planName(p, t);

export const pricesVisible = (p: PricingItem) => p.active && (p.approved || siteConfig.flags.showUnapprovedPrices);
/** The price to show and charge: the Reformer price, or ₪5 a class less for Mat (`kind`). */
export const effectivePrice = (p: PricingItem, kind?: ClassKind | null) => priceFor(p, kind);
/** Whether a class kind shows its price: prices on, and the kind on sale (Mat Pilates reads "Coming soon" until it opens). */
export const priceShown = (kind?: ClassKind | null) => siteConfig.flags.showPrices && kindOnSale(kind);

/** Where a service's primary CTA leads. */
export const serviceTarget = (s: ServiceConfig, href: (p?: string) => string) =>
  s.bookable ? href(`schedule?service=${s.id}`) : href(`request?type=${s.id}`);

/** Home "Our classes": three ways to train (in a group, personal, the whole studio). One photo per way, its classes as short
 *  rows that open the class page, one action per way, and a line naming what the other two tabs hold. */
type WayId = "group" | "personal" | "studio";
/** `film`: a real clip instead of the photo (upright, so the frame turns upright too: `.ways__photo--film`). */
const WAYS: { id: WayId; photo: string; pos: string; classes: ServiceId[]; film?: { video: string; poster: string } }[] = [
  { id: "group", photo: siteConfig.studioMedia.duoFilm.poster, pos: "50% 50%", classes: ["reformer", "mat", "teens", "women"], film: siteConfig.studioMedia.duoFilm },
  { id: "personal", photo: siteConfig.studioMedia.personalFilm.poster, pos: "50% 50%", classes: ["private", "duo"], film: siteConfig.studioMedia.personalFilm },
  { id: "studio", photo: siteConfig.studioMedia.spaceFilm.poster, pos: "50% 50%", classes: [], film: siteConfig.studioMedia.spaceFilm }, // rows are the two packages
];

export function ClassWays() {
  const { t, href } = useI18n();
  const [way, setWay] = useState<WayId>("group");
  const w = WAYS.find((x) => x.id === way)!;
  const copy = t.home.ways[way];
  const svc = (id: ServiceId) => services.find((s) => s.id === id)!;
  const inside = (x: (typeof WAYS)[number]) =>
    x.id === "studio" ? t.services.items.groups.name : x.classes.map((id) => t.services.items[id].short).join(" · ");
  const rows =
    way === "studio"
      ? packages.map((p) => ({
          key: p.id,
          to: href(`services/${svc("groups").slug}`),
          name: t.services.packages[p.id].name,
          meta: `${t.services.upTo} ${p.capacity} · ${p.minutes} ${t.common.min}`,
          id: "groups" as ServiceId,
        }))
      : w.classes.map((id) => ({ key: id, to: href(`services/${svc(id).slug}`), name: t.services.items[id].name, meta: t.services.items[id].meta, id }));
  const cta =
    way === "group"
      ? { to: "#schedule", label: t.common.seeSchedule, primary: true }
      : way === "personal"
        ? { to: serviceTarget(svc("private"), href), label: t.common.requestSession, primary: false }
        : { to: serviceTarget(svc("groups"), href), label: t.home.ways.studio.cta, primary: false };

  return (
    <div className="ways">
      <div className="seg-wrap">
        <Segmented
          value={way}
          onChange={(v) => {
            setWay(v);
            track("class_way", { way: v });
          }}
          options={WAYS.map((x) => ({ id: x.id, label: t.home.ways[x.id].tab }))}
        />
      </div>
      <p className="ways__also tiny">
        <span>{t.home.classesAlso}:</span>{" "}
        {WAYS.filter((x) => x.id !== way).map((x, i) => (
          <button key={x.id} type="button" onClick={() => setWay(x.id)}>
            {i > 0 && <span aria-hidden> / </span>}
            <b>{t.home.ways[x.id].tab}</b> ({inside(x)})
          </button>
        ))}
      </p>
      <div className="ways__panel" role="tabpanel" key={way}>
        <figure className={`ways__photo${w.film ? " ways__photo--film" : ""}`}>
          {w.film ? (
            <LoopVideo src={w.film.video} poster={w.film.poster} alt="" focus={w.pos} labels={t.home.motion} />
          ) : (
            <img src={w.photo} alt="" style={{ objectPosition: w.pos }} loading="lazy" decoding="async" />
          )}
          <figcaption>{copy.chip}</figcaption>
        </figure>
        <div className="ways__body">
          <h3 className="display d-md ways__title">{copy.title}</h3>
          <ul className="ways__list">
            {rows.map((r) => (
              <li key={r.key}>
                <Link to={r.to} className="ways__row" onClick={() => track("service_view", { service: r.id })}>
                  <span className="ways__name">{r.name}</span>
                  <span className="ways__meta">{r.meta}</span>
                  <span className="chev" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {cta.to.startsWith("#") ? (
            <a href={cta.to} className="btn btn--primary btn--arrow ways__cta" onClick={() => track("book_reformer_click", { source: "classes" })}>
              {cta.label}
            </a>
          ) : (
            <Link to={cta.to} className={`btn ${cta.primary ? "btn--primary" : "btn--secondary"} btn--arrow ways__cta`}>
              {cta.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function ServiceCard({ s, delay = 0 }: { s: ServiceConfig; delay?: number }) {
  const { t, href } = useI18n();
  const c = t.services.items[s.id];
  return (
    <Link to={href(`services/${s.slug}`)} className="svc-card" onClick={() => track("service_view", { service: s.id })}>
      <MaskImg src={s.image} pos={s.pos} delay={delay} zoom>
        {!s.bookable && !s.comingSoon && <span className="badge badge--blush svc-card__badge">{t.common.byRequest}</span>}
      </MaskImg>
      <div className="svc-card__cap">
        <span className="eyebrow">{c.meta}</span>
        <span className="display d-sm">{c.name}</span>
      </div>
    </Link>
  );
}

/** Trial week: a visitor with no plan who hasn't had her free trial yet (config/schedule.ts freeTrial). */
export function useFreeTrial() {
  const { planId, bookings } = useStore();
  return scheduleConfig.freeTrial && !planId && !bookings.some((b) => b.trial);
}

/** Trial week banner over the schedule, from the studio's poster. */
export function TrialBanner() {
  const { t } = useI18n();
  if (!useFreeTrial()) return null;
  return (
    <div className="card trial-banner stack gap-8">
      <span className="eyebrow">{t.trial.eyebrow}</span>
      <h2 className="display d-sm">{t.trial.title}</h2>
      <p className="small muted">{t.trial.sub}</p>
    </div>
  );
}

export function SlotRow({ slot, index = 0, roster, availability }: { slot: ClassSlot; index?: number; roster: RosterSlots | null; availability: RosterStatus }) {
  const { t, href, isHe } = useI18n();
  const { upcoming, profile } = useStore();
  const freeTrial = useFreeTrial();
  const myBooking = upcoming.find((b) => b.slotId === slot.id);
  const mine = !!myBooking;
  const cap = slot.capacity;
  // Who is on the beds: the studio's bookings (names as each person chose), plus your own from this phone.
  const sample = sampleBeds(slot.time);
  const known = sample !== null || availability === "ready";
  const booked = sample ?? roster?.[slot.id] ?? [];
  const beds = cap && known ? placeBeds(cap, booked, mine ? { bed: myBooking.bed, name: scheduleName(profile, profile.showAs ?? "short") || t.schedule.you, mine: true } : undefined) : null;
  const taken = beds ? beds.filter(Boolean).length : slot.takenBeds.length + (mine ? 1 : 0);
  const left = cap ? cap - taken : null;
  // With real bookings known, "full" means all beds taken (the sample availability flag no longer applies)
  const full = beds ? left === 0 : slot.full || left === 0;
  const status = !known
    ? availability === "loading" ? t.schedule.checkingAvailability : t.schedule.availabilityUnavailable
    : mine
    ? t.schedule.booked
    : cap === null
      ? t.schedule.smallGroup
      : full
        ? t.schedule.full
        : left === 1
          ? t.schedule.lastSpot
          : `${left} ${t.schedule.spotsLeft}`;
  return (
    <Link to={href(`class/${slot.id}`)} className="slot2" style={{ "--i": index } as CSSProperties}>
      <span className="row between gap-12">
        <span className="slot2__time nums">{slot.time}</span>
        <span className={`slot2__spots ${!known ? "is-unknown" : mine ? "is-mine" : full ? "is-full" : left === 1 ? "is-last" : ""}`}>{status}</span>
      </span>
      <span className="slot2__name">{t.services.items[slot.service].name}</span>
      <span className="small muted">
        {t.home.withInstructor} {instructorName(slot.instructorId, isHe)}
      </span>
      {known && freeTrial && !mine && !full && <span className="pill slot2__trial">{t.trial.tag}</span>}
      {priceShown(slot.service) && <span className="slot2__price">
        <b>₪{classPrices("adult", undefined, slot.service).single}</b> {t.schedule.introSingle} <i aria-hidden>·</i> {t.schedule.introFrom}<b>₪{classPrices("adult", undefined, slot.service).plan}</b> {t.schedule.introPlan}
      </span>}
      {beds && <BedsRow beds={beds} />}
      <span className="row between gap-12" style={{ marginTop: 6 }}>
        <span className="small muted">
          {slot.minutes} {t.common.min}
        </span>
        <span className={`btn btn--sm ${!known || mine || full ? "btn--secondary" : "btn--primary"} slot2__go`}>
          {!known ? t.schedule.classDetails : mine ? t.schedule.booked : full ? t.my.waitlist : t.common.bookShort}
        </span>
      </span>
    </Link>
  );
}

type BedSeat = { name: string; mine?: boolean } | null;

/** Puts each booking on its bed (1-5); "any bed" bookings take the first free one. */
function placeBeds(cap: number, booked: { bed: number | null; name: string }[], me?: { bed: number | null; name: string; mine: true }): BedSeat[] {
  const beds: BedSeat[] = Array.from({ length: cap }, () => null);
  const all = me ? [...booked, me] : booked;
  const free = () => beds.findIndex((b) => b === null);
  for (const b of all.filter((x) => x.bed !== null)) if (b.bed! < cap && !beds[b.bed!]) beds[b.bed!] = { name: b.name, mine: "mine" in b };
  for (const b of all.filter((x) => x.bed === null || beds[x.bed] === null || beds[x.bed]?.name !== x.name)) {
    if (b.bed !== null && beds[b.bed] && beds[b.bed]!.name === b.name) continue;
    const i = free();
    if (i !== -1) beds[i] = { name: b.name, mine: "mine" in b };
  }
  return beds;
}

/** Five little reformers in a row: filled when booked, with the name the person chose to show underneath. */
function BedsRow({ beds }: { beds: BedSeat[] }) {
  const { t } = useI18n();
  const names = beds.filter((b): b is NonNullable<BedSeat> => !!b).map((b) => b.name || t.schedule.someone);
  return (
    <span className="beds5" role="img" aria-label={names.length ? `${t.schedule.whoBooked}: ${names.join(", ")}` : t.schedule.nobodyYet}>
      {beds.map((b, i) => (
        <span key={i} className={`bed5 ${b ? "is-taken" : ""} ${b?.mine ? "is-mine" : ""}`} style={{ "--mini-delay": `${-i * 0.84}s` } as CSSProperties}>
          {/* The little angled Reformer from the services list, its carriage gliding: light when free, filled when booked */}
          <ReformerMini />
          <small>{b?.name ?? ""}</small>
        </span>
      ))}
    </span>
  );
}

type PriceTab = "monthly" | "passes" | "teens" | "groups";

/**
 * The price list: Monthly / Passes (the switch picks Reformer or Mat, Mat being ₪5 a class less, and travels to
 * checkout), plus the Teens plan and the closed-group packages on their own tabs.
 */
export function planValidity(plan: PricingItem, t: Content) {
  return plan.validityMonths === 1 ? t.pricing.validMonth : plan.validityMonths === 2 ? t.pricing.validPass : t.experience.validMonths.replace("{n}", String(plan.validityMonths));
}

export function PricingList({ next, limit, initialKind }: { next?: string; limit?: boolean; initialKind?: ClassKind }) {
  const { t, href } = useI18n();
  const [tab, setTab] = useState<PriceTab>("monthly");
  const [kind, setKind] = useState<ClassKind>(initialKind ?? "reformer");
  const launch = siteConfig.flags.launchPricing;
  const teens = teensPlan && pricesVisible(teensPlan) ? teensPlan : undefined;
  const groups = packages.filter((p) => p.approved);
  let rows = generalPlans(tab === "passes" ? pricing.passes : pricing.memberships).filter(pricesVisible);
  if (limit) rows = rows.filter((r) => r.popular || r.perWeek === 1 || r.perWeek === "unlimited" || r.sessions === 5);
  const anyUnapproved = rows.some((r) => !r.approved);
  const query = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
    const str = q.toString();
    return str ? `?${str}` : "";
  };

  const shown = priceShown(kind);
  if (![...pricing.memberships, ...pricing.passes].some(pricesVisible)) {
    return <p className="card muted">{t.pricing.hidden}</p>;
  }
  const tabs: { id: PriceTab; label: string }[] = [
    { id: "monthly", label: t.pricing.monthly },
    { id: "passes", label: t.pricing.passes },
    ...(teens ? [{ id: "teens" as const, label: t.pricing.teens }] : []),
    ...(groups.length ? [{ id: "groups" as const, label: t.pricing.groups }] : []),
  ];
  return (
    <div className="stack gap-16">
      <div className={tabs.length > 2 ? "seg-wrap" : undefined}>
        <Segmented value={tab} onChange={setTab} options={tabs} />
      </div>

      {!limit && <PlanPhoto tab={tab} />}

      {!siteConfig.flags.showPrices && <PriceAsk />}

      {(tab === "monthly" || tab === "passes") && (
        <>
          <div className="row gap-12" style={{ flexWrap: "wrap", alignItems: "center" }}>
            <span className="tiny">{t.pricing.kindLabel}</span>
            <Segmented
              value={kind}
              onChange={(k) => {
                setKind(k);
                track("plan_kind_select", { kind: k });
              }}
              options={[
                { id: "reformer", label: t.pricing.kinds.reformer },
                { id: "mat", label: t.pricing.kinds.mat },
              ]}
            />
          </div>
          {launch && <div className="notice">{t.common.announcement}</div>}
          {/* Not running yet (Mat): the prices show, but a row opens the request form instead of checkout */}
          {!kindOnSale(kind) && <div className="notice">{t.pricing.kindSoon}</div>}
          <div className="stack gap-12 list-in" key={`${tab}-${kind}`}>
            {rows.map((p, i) => (
              <Link
                key={p.id}
                to={!siteConfig.flags.showPrices ? href("contact") : kindOnSale(kind) ? href(`checkout/${p.id}${query({ kind, next })}`) : href(`request?type=${kind}`)}
                className={`price-row ${p.popular ? "is-pop" : ""}`}
                style={{ "--i": i } as CSSProperties}
                onClick={() => track("membership_click", { plan: p.id, kind })}
              >
                <span className="stack gap-4" style={{ flex: 1 }}>
                  <span className="row gap-8 key">
                    {listName(p, t)}
                    {p.popular && <span className="badge">{t.pricing.popular}</span>}
                  </span>
                  <span className="tiny">
                    {t.pricing.kinds[kind]} ·{" "}
                    {p.sessions === 1 || p.perWeek === "unlimited"
                      ? planValidity(p, t)
                      : p.billingType === "monthly"
                        ? `${planValidity(p, t)} · ${t.pricing.classes.replace("{n}", String(planClasses(p, launch)))}${shown ? ` · ₪${perClass(p, launch, kind)} ${t.pricing.perSession}` : ""}`
                        : `${planValidity(p, t)} · ${t.pricing.classes.replace("{n}", String(planClasses(p, launch)))}${shown ? ` · ₪${perClass(p, launch, kind)} ${t.pricing.perSession}` : ""}${launch && p.bonusSessions ? ` · ${t.pricing.bonus}` : ""}`}
                  </span>
                </span>
                <Price amount={effectivePrice(p, kind)} was={launch && p.launchPrice ? p.price : null} soon={!kindOnSale(kind)} />
              </Link>
            ))}
          </div>
          {siteConfig.flags.showPrices && (
            <p className="tiny">
              {t.pricing.validity} {t.pricing.concession}
              {launch ? ` ${t.pricing.launchNote}` : ""}
            </p>
          )}
          {anyUnapproved && (
            <p className="small" style={{ color: "var(--accent)" }}>
              ● {t.pricing.pendingApproval}
            </p>
          )}
        </>
      )}

      {tab === "teens" && teens && <TeensPlan plan={teens} next={next} />}

      {tab === "groups" && <Packages />}
    </div>
  );
}

/** A quiet photo strip above each pricing tab (full pricing page only; the Home excerpt stays plain). */
const PLAN_PHOTOS: Record<PriceTab, { src: string; pos: string }> = {
  monthly: { src: "/assets/real/room.webp", pos: "50% 32%" },
  passes: { src: "/assets/real/detail.webp", pos: "50% 55%" },
  teens: { src: "/assets/real/entry.webp", pos: "50% 65%" },
  groups: { src: "/assets/real/coffee.webp", pos: "50% 55%" },
};
function PlanPhoto({ tab }: { tab: PriceTab }) {
  const p = PLAN_PHOTOS[tab];
  return (
    <div className="plan-photo" aria-hidden key={tab}>
      <img src={p.src} alt="" style={{ objectPosition: p.pos }} loading="lazy" />
    </div>
  );
}

/** The girls' weekly group: one monthly plan, bought like any other. */
export function TeensPlan({ plan, next, brief }: { plan: PricingItem; next?: string; brief?: boolean }) {
  const { t, href } = useI18n();
  const c = t.services.items.teens;
  return (
    <div className="stack gap-12 list-in">
      <Link
        to={siteConfig.flags.showPrices ? href(`checkout/${plan.id}${next ? `?next=${next}` : ""}`) : href("contact")}
        className="price-row is-pop"
        onClick={() => track("membership_click", { plan: plan.id })}
      >
        <span className="stack gap-4" style={{ flex: 1 }}>
          <span className="row gap-8 key">{planName(plan, t)}</span>
          <span className="tiny">{t.pricing.teensNote}</span>
          {siteConfig.flags.showPrices && <span className="tiny">
            {classPrices("teen").single <= classPrices("teen").plan
              ? t.pricing.concession
              : `${t.pricing.singlePrice.replace("{price}", String(classPrices("teen").single))} · ${t.pricing.singlePlan.replace("{price}", String(classPrices("teen").plan))}`}
          </span>}
        </span>
        <span className="stack" style={{ alignItems: "flex-end", gap: 2 }}>
          <Price amount={effectivePrice(plan)} />
          {siteConfig.flags.showPrices && <span className="tiny">{t.pricing.perMonth}</span>}
        </span>
      </Link>
      {!brief && (
        <>
          <div className="row gap-8" style={{ flexWrap: "wrap" }}>
            {c.tags.map((tag) => (
              <span key={tag} className="tag">
                {tag}
              </span>
            ))}
          </div>
          <p className="tiny">{c.desc}</p>
        </>
      )}
      {!plan.approved && (
        <p className="small" style={{ color: "var(--accent)" }}>
          ● {t.pricing.pendingApproval}
        </p>
      )}
    </div>
  );
}

/** Closed-group packages (private group, event): priced per group, booked by request. */
export function Packages() {
  const { t, href } = useI18n();
  return (
    <div className="stack gap-12 list-in">
      {packages
        .filter((p) => p.approved)
        .map((p, i) => {
          const c = t.services.packages[p.id];
          return (
            <article key={p.id} className="card pkg stack gap-12" style={{ "--i": i } as CSSProperties}>
              {p.image && (
                <div className="pkg__photo" aria-hidden>
                  <img src={p.image} alt="" style={{ objectPosition: p.pos }} loading="lazy" />
                </div>
              )}
              <div className="row between gap-12" style={{ alignItems: "flex-start" }}>
                <span className="stack gap-4">
                  <span className="eyebrow">{c.tagline}</span>
                  <span className="display d-sm">{c.name}</span>
                </span>
                <span className="stack" style={{ alignItems: "flex-end", gap: 2 }}>
                  <Price amount={p.price} />
                  <span className="tiny">{t.services.perGroup}</span>
                </span>
              </div>
              <div className="row gap-8" style={{ flexWrap: "wrap" }}>
                <span className="tag">
                  {t.services.upTo} {p.capacity} {t.services.participants}
                </span>
                <span className="tag">
                  {p.minutes} {t.common.min}
                </span>
                <span className="tag">{t.services.byArrangement}</span>
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                {c.desc}
              </p>
              {c.includes.length > 0 && (
                <div className="stack gap-6">
                  <span className="tiny" style={{ fontWeight: 700 }}>
                    {t.services.includes}
                  </span>
                  <ul className="pkg__list">
                    {c.includes.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
              <Link
                to={href(`request?type=groups&package=${p.id}`)}
                className="btn btn--blue btn--block"
                onClick={() => track("package_request", { package: p.id })}
              >
                {t.services.requestDate}
              </Link>
            </article>
          );
        })}
    </div>
  );
}

export function LeadForm({ initialInterest, note }: { initialInterest?: string; note?: string }) {
  const { t, lang } = useI18n();
  const { profile, saveProfile } = useStore();
  const [interest, setInterest] = useState<string>(initialInterest ?? "reformer");
  const [prefTime, setPrefTime] = useState<PrefTime | undefined>();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "queued" | "failed">("idle");
  const [error, setError] = useState<"phone" | "bot" | null>(null);
  const [started, setStarted] = useState(false);
  const turnstile = useTurnstile(started);
  const onStart = () => {
    if (!started) {
      setStarted(true);
      track("lead_form_start");
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement);
    const contact = readContact(f);
    const x = readExtras(f);
    setState("sending");
    track("lead_form_submit", { interest });
    setError(null);
    const r = await relay("lead", { lang, contact, interest, note, prefTime, heard: x.heard, consent: x.consent, website: x.website, turnstile: turnstile.token });
    if (r.ok || r.queued) saveProfile(profileFrom(contact, x));
    // The visitor can fix these two; anything else is an infrastructure failure.
    if (!r.ok && !r.queued && (r.error === "turnstile" || r.error?.startsWith("bad ") || r.error === "missing field")) {
      setError(r.error === "turnstile" ? "bot" : "phone");
      setState("idle");
      return;
    }
    setState(r.ok ? "sent" : r.queued ? "queued" : "failed");
  };
  const done = state === "sent" || state === "queued";
  return (
    <form className="card stack gap-16" onSubmit={submit} onFocus={onStart}>
      <div className="stack gap-4">
        <h2 className="display d-sm">{t.contact.leadTitle}</h2>
        <p className="small muted">{t.contact.leadSub}</p>
      </div>
      <ContactFields id="lead" profile={profile} />
      <div className="stack gap-8">
        <span className="tiny">{t.contact.fInterest}</span>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          {services.map((s) => (
            <button
              type="button"
              key={s.id}
              className="pill pill--blush"
              aria-pressed={interest === s.id}
              onClick={() => setInterest(s.id)}
            >
              {t.services.items[s.id as ServiceId].short}
            </button>
          ))}
        </div>
      </div>
      <div className="stack gap-8">
        <span className="tiny">{t.form.prefTime}</span>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          {PREF_TIMES.map((p) => (
            <button type="button" key={p} className="pill pill--blush" aria-pressed={prefTime === p} onClick={() => setPrefTime(prefTime === p ? undefined : p)}>
              {t.form.times[p as keyof typeof t.form.times]}
            </button>
          ))}
        </div>
      </div>
      <HeardField id="lead" profile={profile} />
      <ConsentField profile={profile} />
      <div ref={turnstile.ref} />
      {error && (
        <p className="small" role="alert" style={{ color: "var(--accent)" }}>
          {error === "phone" ? t.contact.errPhone : t.contact.errBot}
        </p>
      )}
      <button className={`btn ${done ? "btn--secondary" : "btn--blush"}`} disabled={done || state === "sending"} aria-live="polite">
        {state === "sending" ? t.form.sending : done ? t.contact.sent : t.contact.send}
      </button>
      <p className="small" aria-live="polite" style={{ margin: 0 }}>
        {state === "queued" ? t.form.saved : state === "failed" ? t.form.failed : ""}
      </p>
    </form>
  );
}

/** Cloudflare Turnstile bot check. Loads only once the visitor starts the form, and only when a site key is set. */
export function useTurnstile(active: boolean) {
  const { lang } = useI18n();
  const [token, setToken] = useState("");
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!active || !el) return;
    let id = "";
    let gone = false;
    loadTurnstile().then((api) => {
      if (!api || gone) return;
      id = api.render(el, { sitekey: siteConfig.turnstileSiteKey, language: lang, size: "flexible", theme: "light", callback: setToken, "expired-callback": () => setToken("") });
    });
    return () => {
      gone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [active, el, lang]);
  return { ref: setEl, token };
}

/** Service chips, day strip and bookable class list. State lives in the URL (?service=&date=). */
/** Formats that can be booked from the schedule (the others are by request). */
const bookableServices = services.filter((s) => s.bookable && hasClasses(s.id as BookableService));

export function ScheduleBoard() {
  const { t, href, lang, dir } = useI18n();
  const panelId = useId();
  const dateButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const [params, setParams] = useSearchParams();
  const service: BookableService = params.get("service") === "mat" && hasClasses("mat") ? "mat" : "reformer";
  const days = upcomingDays(16).filter(showsDay); // about two weeks ahead, without Friday and Saturday while they have no classes
  // Default to the first day that still has classes (today may already be over).
  const [firstOpen, setFirstOpen] = useState(toISO(days[0]));
  // A shared or bookmarked link with a past ?date= falls back to the first open day.
  const wanted = params.get("date");
  const date = wanted && days.some((day) => toISO(day) === wanted) ? wanted : firstOpen;
  const [slots, setSlots] = useState<ClassSlot[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      for (const d of upcomingDays(7)) {
        if ((await bookingProvider.getSchedule(service, toISO(d))).length) {
          if (alive) setFirstOpen(toISO(d));
          return;
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [service]);

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    setParams(p, { replace: true, preventScrollReset: true });
  };

  useEffect(() => {
    track("schedule_view", { service });
  }, [service]);

  const roster = useRoster(date);
  useEffect(() => {
    let alive = true;
    setSlots(null);
    bookingProvider.getSchedule(service, date).then((s) => alive && setSlots(s));
    return () => {
      alive = false;
    };
  }, [service, date]);

  const selectedIndex = days.findIndex((day) => toISO(day) === date);
  const fullDate = (d: Date) => new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
  const selectDate = (index: number, focus = false) => {
    const button = dateButtons.current[index];
    if (!days[index]) return;
    set("date", toISO(days[index]));
    if (focus) button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
  };

  return (
    <div className="stack gap-16 schedule-board">
      {bookableServices.length > 1 && (
      <div className="ctabs" role="tablist" aria-label={t.home.classesTitle}>
        {bookableServices.map((svc) => {
          const s = svc.id as BookableService;
          const on = service === s;
          return (
            <button
              key={s}
              role="tab"
              className="ctab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => set("service", s)}
              onKeyDown={(e) => {
                const index = tabIndexForKey(e.key, bookableServices.findIndex((b) => b.id === service), bookableServices.length, dir === "rtl");
                if (index === null) return;
                e.preventDefault();
                const next = bookableServices[index];
                set("service", next.id);
                (e.currentTarget.parentElement?.children[bookableServices.indexOf(next)] as HTMLElement | undefined)?.focus();
              }}
            >
              <span className="ctab__img">
                <img src={svc.thumb} alt="" style={{ objectPosition: svc.thumbPos }} />
              </span>
              <span className="ctab__txt">
                <b>{t.services.items[s].short}</b>
                <small>{t.services.items[s].meta}</small>
              </span>
              {on && <motion.span layoutId="ctab-ring" className="ctab__ring" transition={{ type: "spring", duration: 0.4, bounce: 0.15 }} />}
            </button>
          );
        })}
      </div>
      )}
      <div className="schedule-datebar">
        <button type="button" className="date-nav" aria-label={t.experience.previousDate} disabled={selectedIndex <= 0} onClick={() => selectDate(selectedIndex - 1)}><span aria-hidden>{dir === "rtl" ? "→" : "←"}</span></button>
        <p className="schedule-selected" aria-live="polite">{fullDate(fromISO(date))}</p>
        <button type="button" className="date-nav" aria-label={t.experience.nextDate} disabled={selectedIndex >= days.length - 1} onClick={() => selectDate(selectedIndex + 1)}><span aria-hidden>{dir === "rtl" ? "←" : "→"}</span></button>
      </div>
      <div className="days" role="tablist" aria-label={t.schedule.title}>
        {days.map((d, i) => {
          const iso = toISO(d);
          return (
            <button key={iso} id={`${panelId}-date-${iso}`} ref={(element) => { dateButtons.current[i] = element; }} role="tab" className="day" aria-label={fullDate(d)} aria-controls={panelId} aria-selected={iso === date} tabIndex={iso === date ? 0 : -1} onClick={() => selectDate(i)} onKeyDown={(e) => {
              const index = tabIndexForKey(e.key, i, days.length, dir === "rtl");
              if (index === null) return;
              e.preventDefault();
              selectDate(index, true);
            }}>
              {toISO(d) === toISO(new Date()) ? t.common.today : t.common.dows[d.getDay()]}
              <b>{d.getDate()}</b>
              <small>{t.common.months[d.getMonth()]}</small>
            </button>
          );
        })}
      </div>
      <p className="tiny schedule-datehint">{t.experience.dateHint}</p>
      {!!slots?.length && roster.status === "unavailable" && (
        <div className="notice stack gap-12 availability-notice" role="status">
          <p>{t.schedule.availabilityHelp}</p>
          <div className="availability-actions">
            <button type="button" className="btn btn--secondary btn--sm" onClick={roster.retry}>{t.schedule.retryAvailability}</button>
            <Link to={href("contact")} className="link small">{t.schedule.contactStudio}</Link>
          </div>
        </div>
      )}
      <div className="stack list-in" id={panelId} role="tabpanel" aria-labelledby={`${panelId}-date-${date}`} aria-busy={slots === null} key={`${service}-${date}`} aria-live="polite">
        {slots?.length === 0 && (
          <div className="card card--dashed stack gap-12 center">
            <p className="small muted">{t.schedule.closedDay}</p>
            <Link to={href("request?type=private")} className="btn btn--secondary btn--sm">
              {t.common.requestTime}
            </Link>
          </div>
        )}
        {slots?.map((s, i) => <SlotRow key={s.id} slot={s} index={i} roster={roster.slots} availability={roster.status} />)}
      </div>
      {!bookingProvider.isLive && <p className="tiny center">{t.common.demoData}</p>}
    </div>
  );
}

/** Class prices: one class on its own against one class with a plan, adults and teens/soldiers, and the saving (when there is one). */
/** While prices are off: a quiet card asking the visitor to message the studio for prices. */
export function PriceAsk({ topic }: { topic?: string }) {
  const { t, href } = useI18n();
  return (
    <div className="card price-ask-card stack gap-12">
      <span className="eyebrow">{t.pricing.askTitle}</span>
      <p className="small" style={{ margin: 0 }}>{t.pricing.askSub}</p>
      <div className="row gap-8" style={{ flexWrap: "wrap" }}>
        <a href={waLink(topic ? `${t.pricing.askTitle}: ${topic}` : t.pricing.askTitle)} target="_blank" rel="noreferrer" className="btn btn--primary btn--sm" onClick={() => track("whatsapp_click", { source: "price_ask", topic: topic ?? "pricing" })}>
          {t.pricing.askWhatsApp}
        </a>
        <Link to={href("contact")} className="btn btn--secondary btn--sm">
          {t.pricing.askContact}
        </Link>
      </div>
    </div>
  );
}

export function IntroPrices() {
  const { t, href } = useI18n();
  const rows: { who: "adult" | "teen"; kind: ClassKind | null; label: string }[] = [
    { who: "adult", kind: "reformer", label: t.schedule.introAdults },
    { who: "adult", kind: "mat", label: t.schedule.introMat },
    { who: "teen", kind: null, label: t.schedule.introTeens },
  ];
  return (
    <div className="intro card">
      <div className="row between gap-12 wrap-row">
        <span className="eyebrow">{t.schedule.introTitle}</span>
        <Link to={href("pricing")} className="link tiny">
          {t.schedule.introSeePlans}
        </Link>
      </div>
      <div className="intro__grid">
        {rows.map(({ who, kind, label }) => {
          const p = classPrices(who, undefined, kind);
          return (
            <div key={`${who}-${kind}`} className="intro__row">
              <span className="intro__who">{label}</span>
              <span className="intro__cell">
                <b>₪{p.single}</b>
                <small>{t.schedule.introSingle}</small>
              </span>
              <span className="intro__cell intro__cell--plan">
                <b>
                  <span className="tiny">{t.schedule.introFrom}</span>₪{p.plan}
                </b>
                <small>
                  {t.schedule.introPlan} · {t.schedule.introPerClass}
                </small>
              </span>
              {p.single > p.plan && <span className="intro__save">{t.schedule.introSave.replace("{n}", String(p.single - p.plan))}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Google-style review cards. Real, approved reviews always show; labelled samples only in demo mode. */
export function GoogleReviews() {
  const { t, isHe } = useI18n();
  if (!siteConfig.flags.showReviews) return null;
  const real = reviews.filter((r) => r.approved);
  const list = real.length > 0 ? real : siteConfig.flags.demoMode ? reviews.filter((r) => r.sample) : [];
  if (list.length === 0) return null;
  const g = siteConfig.social;
  return (
    <div className="quotes">
      <div className="row between gap-12 wrap-row">
        <p className="row gap-8 eyebrow" style={{ color: "var(--ink)" }}>
          <GoogleG /> {t.home.googleTitle}
        </p>
        <div className="row gap-8 wrap-row">
          {!isTodo(g.googleBusiness) && (
            <a className="btn btn--sm btn--secondary" href={g.googleBusiness} target="_blank" rel="noreferrer">
              {t.home.googleRead}
            </a>
          )}
          <a
            className="btn btn--sm btn--primary btn--arrow"
            href={isTodo(g.googleReview) ? undefined : g.googleReview}
            aria-disabled={isTodo(g.googleReview)}
            target="_blank"
            rel="noreferrer"
          >
            {t.home.googleWrite}
          </a>
        </div>
      </div>
      <div className="grid-3">
        {list.slice(0, 3).map((r) => (
          <figure key={r.id} className={`quote ${r.sample ? "quote--sample" : ""}`}>
            <span className="stars" aria-label={`${r.stars ?? 5} / 5`}>
              {"★★★★★".slice(0, r.stars ?? 5)}
            </span>
            <blockquote>“{isHe ? r.quoteHe : r.quoteEn}”</blockquote>
            <figcaption className="row between gap-8 tiny">
              <span>{r.author}</span>
              {r.source === "google" && <GoogleG small />}
            </figcaption>
            {r.sample && <span className="badge badge--outline">{t.home.sampleBadge}</span>}
          </figure>
        ))}
      </div>
    </div>
  );
}

function GoogleG({ small = false }: { small?: boolean }) {
  const s = small ? 14 : 18;
  return (
    <svg width={s} height={s} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Live Google map of the studio (keyless embed; Google adds its own "Open in Maps" link). */
export function MapEmbed() {
  const { t, lang } = useI18n();
  return (
    <div className="map map--embed">
      <iframe title={t.contact.mapTitle} src={mapsEmbedSrc(lang)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
    </div>
  );
}

/** Intro offer card (config/promo.ts) for someone new: no plan, never booked. One tap opens WhatsApp with the
 *  offer written, the shortest way to a first class while online payment is closed. Hides after the last day. */
export function IntroOfferCard({ source }: { source: string }) {
  const show = useIntroOfferFor();
  const { p, fill, countdown, wa } = usePromoText();
  if (!show) return null;
  return (
    <div className={`card intro-offer stack gap-8 ${source === "booking_sheet" ? "intro-offer--compact" : ""}`}>
      <span className="intro-offer__head">
        <span className="eyebrow">{fill(p.cardEyebrow)}</span>
        <span className="pill intro-offer__count">{countdown}</span>
      </span>
      <b className="display d-sm">{fill(p.cardTitle)}</b>
      <span className="small">{p.cardSub}</span>
      <a className="btn btn--primary btn--block" href={wa} target="_blank" rel="noreferrer" onClick={() => track("promo_claim", { source })}>
        <WaIcon size={18} /> {p.cardCta}
      </a>
    </div>
  );
}

/** "Meet the Reformer": the studio's own short film of the bed, part by part (its captions are in the film), beside a
 *  few words and the list of parts in the page's language. Home and the Reformer class page. */
/** The dark closing band of a marketing page (same words as Home's last section): "Your Reformer is waiting", book, say hello.
 * `talk={false}` leaves out "Say hello" (the Contact page is already that). Styles: v6.5 in global.css. */
export function ClosingBand({ source, talk = true, soon = false }: { source: string; talk?: boolean; soon?: boolean }) {
  const { t, href } = useI18n();
  // on a coming-soon service's page (Mat) the band says so, then points at the Reformer, which is what can be booked
  const title = soon ? t.services.soonBand.title : t.home.ctaTitle;
  return (
    <section className="fill-ink closing">
      <Reveal className="wrap stack gap-16">
        <h2 className="display d-lg">
          {title.map((l) => (
            <span key={l} style={{ display: "block" }}>
              {l}
            </span>
          ))}
        </h2>
        <p className="lede">{soon ? t.services.soonBand.sub : t.home.sub}</p>
        <div className="closing__go">
          <Link to={href("schedule")} className="btn btn--primary btn--arrow" onClick={() => track("book_reformer_click", { source })}>
            {t.nav.bookTitle}
          </Link>
          {talk && (
            <Link to={href("contact")} className="btn btn--secondary">
              {t.home.sayHello}
            </Link>
          )}
        </div>
      </Reveal>
    </section>
  );
}

export function MeetReformer() {
  const { t } = useI18n();
  const m = siteConfig.studioMedia.meetReformer;
  const c = t.meetReformer;
  return (
    <section id="reformer-tour" className="section--tight">
      <div className="wrap">
        <div className="meet block tone-raise">
          <Reveal className="meet__text stack gap-12">
            <p className="eyebrow">{c.eyebrow}</p>
            <h2 className="display d-lg">{c.title}</h2>
            <p className="lede">{c.sub}</p>
            <ul className="meet__parts">
              {c.parts.map((p) => (
                <li key={p} className="pill">
                  {p}
                </li>
              ))}
            </ul>
            {c.note && <p className="tiny">{c.note}</p>}
          </Reveal>
          <Reveal className="meet__film">
            <LoopVideo src={m.video} poster={m.poster} alt={c.alt} labels={t.home.motion} />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** "The space" on Home: the room as a short silent film (the big tile) inside a mosaic of real photos
 *  (config/site.ts spaceFilm + spaceTiles). The Studio page (About) has its own film and reels. */
export function SpaceMosaic() {
  const { t } = useI18n();
  const m = siteConfig.studioMedia;
  return (
    <section id="space" className="section--tight mosaic">
      <div className="wrap stack gap-16">
        <Reveal className="stack gap-8 sec-title">
          <p className="eyebrow">{t.space.eyebrow}</p>
          <h2 className="display d-lg">{t.space.motionTitle}</h2>
          <p className="small muted">{t.space.motionSub}</p>
        </Reveal>
        <div className="mosaic__grid">
          <Reveal className="mosaic__film">
            <LoopVideo src={m.spaceFilm.video} poster={m.spaceFilm.poster} alt={t.space.filmAlt} labels={t.home.motion} />
            <span className="mosaic__tag">{t.space.filmTag}</span>
          </Reveal>
          {m.spaceTiles.map((tile, i) => (
            <Reveal key={tile.src} delay={(i % 4) * 70} className={`mosaic__tile${tile.wide ? " mosaic__tile--wide" : ""}`}>
              <img src={tile.src} alt={t.space.tiles[i] ?? ""} style={tile.focus ? { objectPosition: tile.focus } : undefined} loading="lazy" decoding="async" />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
