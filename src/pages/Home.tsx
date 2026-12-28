import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { ClassWays, MeetReformer, GoogleReviews, MapEmbed, PersonCard, ScheduleBoard, SpaceMosaic, effectivePrice, planName, pricesVisible } from "../components/blocks";
import { openChat } from "../components/ChatWidget";
import { Logo } from "../components/Shell";
import { Accordion, LoopVideo, Reveal, Verified } from "../components/ui";
import { ReformerLineArt, ReformerTopArt } from "../components/art";
import { heroSeason, type HeroSeason } from "../config/hero";
import { introOffer, pricing } from "../config/pricing";
import { addressLine, isTodo, mapsLink, siteConfig } from "../config/site";
import { founder, instructors, reviews } from "../config/team";
import { track } from "../lib/analytics";
import { fromISO } from "../lib/booking";
import { useI18n } from "../lib/i18n";
import { localBusinessLd, useSeo } from "../lib/seo";
import { useHeroOffer, usePromoText } from "../lib/promoText";
import { useStore } from "../lib/store";
import { WaIcon, useWaLink, waReady } from "../lib/whatsapp";

const FEATURED = ["m1x", "m3x", "munl"];

const HERO_WIDE = "(min-aspect-ratio: 1/1)"; // any screen wider than it is tall (laptops, and phones held sideways) gets the wide shot
const REDUCED = "(prefers-reduced-motion: reduce)";
const mq = (q: string) => typeof window !== "undefined" && window.matchMedia(q).matches;

/** A season's first screen (config/hero.ts): one vivid picture edge to edge, a short headline and two buttons. To a new
 *  customer it sells the intro offer while that runs (claim it on WhatsApp, or book); to everyone else it is a greeting. */
function SeasonHero({ season, name }: { season: HeroSeason; name?: string }) {
  const { t, href } = useI18n();
  const s = t.home.seasons[season.id];
  const offer = useHeroOffer();
  const { fill, wa } = usePromoText();
  return (
    <section className="home-hero season">
      <div className="season__frame">
        <picture className="season__photo">
          <source media={HERO_WIDE} srcSet={season.photo.wide} />
          <img src={season.photo.tall} alt={s.alt} decoding="async" {...{ fetchpriority: "high" }} />
        </picture>
        {offer && (
          <p className="season__tag">
            <span>{s.tag}</span> <b dir="ltr">₪{introOffer.price}</b>
          </p>
        )}
        <div className="season__over">
          {name && <p className="season__greet">{name}</p>}
          <h1 className="season__title">
            {(offer ? s.offerTitle : s.title).map((l) => (
              <span key={l}>{l} </span>
            ))}
          </h1>
          <p className="season__location">{t.experience.homeLocation}</p>
          <p className="season__sub">{offer ? s.offerSub : s.sub}</p>
          {offer && <p className="season__terms">{fill(s.offerTerms)}</p>}
          <div className="home-hero__cta season__cta">
            {offer && (
              <a href={wa} target="_blank" rel="noreferrer" className="btn season__main" onClick={() => track("promo_claim", { source: "hero" })}>
                <WaIcon size={19} /> {fill(s.claim)}
              </a>
            )}
            <a href="#schedule" className={`btn ${offer ? "season__second" : "season__main"}`} onClick={() => track("book_reformer_click", { source: "hero" })}>
              {t.nav.bookTitle}
            </a>
            {!offer && (
              <Link to={href("profile")} className="btn season__second" onClick={() => track("hero_join_click")}>
                {t.home.heroJoin}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The first-screen film. The file is chosen here (wide or tall) so every browser gets the right one and it follows a rotate;
 *  it is not rendered at all when motion is switched off, and it stays invisible until it is really playing, so a phone that
 *  refuses autoplay (Low Power Mode) just keeps the still photo underneath. */
function HeroVideo() {
  const [wide, setWide] = useState(() => mq(HERO_WIDE));
  const [reduced, setReduced] = useState(() => mq(REDUCED));
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const m = siteConfig.studioMedia;
  const src = wide ? m.heroVideo : m.heroVideoTall;

  useEffect(() => {
    const w = window.matchMedia(HERO_WIDE);
    const r = window.matchMedia(REDUCED);
    const onW = () => setWide(w.matches);
    const onR = () => setReduced(r.matches);
    w.addEventListener("change", onW);
    r.addEventListener("change", onR);
    return () => {
      w.removeEventListener("change", onW);
      r.removeEventListener("change", onR);
    };
  }, []);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    setPlaying(false);
    v.muted = true; // React sets no muted attribute; browsers want it before they allow autoplay
    v.setAttribute("muted", "");
    v.play().catch(() => {}); // refused: the still stays
  }, [src, reduced]);

  if (reduced) return null;
  return (
    <video
      key={src}
      ref={ref}
      className={`home-hero__video${playing ? " is-playing" : ""}`}
      src={src}
      muted
      loop
      playsInline
      autoPlay
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
    />
  );
}

/** One long page: hero → why → classes → schedule → pricing → people → visit → questions → book. */
export default function Home() {
  const { t, href, isHe, fmtDate } = useI18n();
  const wa = useWaLink();
  const { upcoming, isMember, profile } = useStore();
  useSeo(t.meta.home, localBusinessLd(isHe ? "he" : "en"));
  const next = upcoming[0];
  const c = siteConfig.contact;
  const maps = mapsLink();
  const launch = siteConfig.flags.launchPricing;
  const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
  const loc = useLocation();
  const firstTimer = !isMember && upcoming.length === 0;
  const plans = pricing.memberships.filter((p) => FEATURED.includes(p.id) && pricesVisible(p));
  const city = isHe ? c.cityHe : c.cityEn;

  const media = siteConfig.studioMedia;
  const heroMode: string = media.heroMode;
  const season = heroSeason();
  // The welcome, the one headline and the two buttons: the same on every version of the first screen
  const heroOver = (
    <div className="home-hero__over">
      {profile.firstName && (
        <p className="home-hero__greet fade-up" style={d(100)}>
          <b>{profile.firstName}</b>
        </p>
      )}
      {/* The headline is the welcome itself: "Welcome to" and the studio's logo (always the English mark) */}
      <h1 className="home-hero__title home-hero__title--welcome fade-up" style={d(200)}>
        <span>{t.home.heroWelcome}</span>
        <Logo className="home-hero__wordmark" />
      </h1>
      <div className="home-hero__cta fade-up" style={d(320)}>
        <a href="#schedule" className="btn home-hero__book" onClick={() => track("book_reformer_click", { source: "hero" })}>
          {t.nav.bookTitle}
        </a>
        <Link to={href("profile")} className="btn home-hero__join" onClick={() => track("hero_join_click")}>
          {t.home.heroJoin}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="page page--bleed tone-dark home">
      {/* Hero */}
      {/* First screen: one big studio photo with a cream card on it: the RE:SET logo (always the English mark), the welcome line,
          one headline and the two buttons. Upright screens get the tall photo, screens wider than they are tall the wide one.
          (fetchpriority is spread in lowercase: React 18 does not know the camelCase prop.) */}
      {season ? (
        <SeasonHero season={season} name={profile.firstName} />
      ) : heroMode === "reel" ? (
        // Real footage of Orit. Upright screens: the clip fills the first screen with the headline on it. Wide screens:
        // headline on one side, the clip as a tall panel on the other with a real photo beside it.
        <section className="home-hero home-hero--still home-hero--reel">
          <div className="home-hero__frame">
            <div className="home-hero__media">
              <img className="home-hero__side" src={media.heroReel.side} alt="" loading="lazy" decoding="async" />
              <LoopVideo className="home-hero__reel" src={media.heroReel.video} poster={media.heroReel.poster} alt={t.home.heroReelAlt} focus="82% 50%" eager labels={t.home.motion} />
            </div>
            {heroOver}
          </div>
        </section>
      ) : heroMode === "still" ? (
        <section className="home-hero home-hero--still">
          <div className="home-hero__frame">
            <picture className="home-hero__photo">
              <source media={HERO_WIDE} srcSet={siteConfig.studioMedia.heroPhoto} />
              <img src={siteConfig.studioMedia.heroPhotoTall} alt={t.home.heroAlt} decoding="async" {...{ fetchpriority: "high" }} />
            </picture>
            {/* No card: the welcome, headline and buttons sit straight on the photo, over a soft ivory fade */}
            {heroOver}
          </div>
        </section>
      ) : (
        <section className="home-hero">
          <div className="home-hero__frame">
            <picture className="home-hero__photo">
              <source media={HERO_WIDE} srcSet={siteConfig.studioMedia.heroPhoto} />
              <img src={siteConfig.studioMedia.heroPhotoTall} alt={t.home.heroAlt} decoding="async" {...{ fetchpriority: "high" }} />
            </picture>
            {/* The same shot in motion: silent, looping, never with sound. The still above shows first and stays if the film cannot play. */}
            <HeroVideo />
            <div className="home-hero__card">
              {profile.firstName && (
                <p className="home-hero__greet fade-up" style={d(100)}>
                  <b>{profile.firstName}</b>
                </p>
              )}
              <h1 className="home-hero__title home-hero__title--welcome fade-up" style={d(200)}>
                <span>{t.home.heroWelcome}</span>
                <Logo className="home-hero__wordmark" />
              </h1>
              <div className="home-hero__cta fade-up" style={d(320)}>
                <a href="#schedule" className="btn home-hero__book" onClick={() => track("book_reformer_click", { source: "hero" })}>
                  {t.nav.bookTitle}
                </a>
                <Link to={href("profile")} className="btn home-hero__join" onClick={() => track("hero_join_click")}>
                  {t.home.heroJoin}
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Member: next class */}
      {next && (
        <section className="wrap" style={{ paddingTop: 24 }}>
          <Link to={href("my")} className="card row gap-16">
            <span className="date-tile">
              {t.common.dows[fromISO(next.date).getDay()]}
              <b>{fromISO(next.date).getDate()}</b>
            </span>
            <span className="stack gap-4" style={{ flex: 1 }}>
              <span className="eyebrow">{t.home.nextClass}</span>
              <span className="key">
                <span className="nums">{next.time}</span> · {t.services.items[next.service].name}
              </span>
              <span className="key key--date">{fmtDate(fromISO(next.date))}</span>
            </span>
            <span className="chev" aria-hidden />
          </Link>
        </section>
      )}

      {/* The real room, straight under the first screen */}
      <SpaceMosaic />


      {/* In motion: real clips and photos of Orit, a swipeable row of upright reels (config/site.ts studioMedia.motion) */}
      <section id="motion" className="section--tight motion fill-ink">
        <div className="wrap">
          <Reveal className="stack gap-8 sec-title">
            <p className="eyebrow">{t.home.motion.eyebrow}</p>
            <h2 className="display d-lg">{t.home.motion.title}</h2>
            <p className="small muted">{t.home.motion.sub}</p>
          </Reveal>
        </div>
        <ul className="motion__rail" aria-label={t.home.motion.eyebrow}>
          {media.motion.map((m, i) => (
            <li key={m.src + i} className="motion__reel">
              {m.kind === "video" ? (
                <LoopVideo src={m.src} poster={m.poster ?? ""} alt={t.home.motion.items[i] ?? ""} focus={m.focus} labels={t.home.motion} />
              ) : (
                <img src={m.src} alt={t.home.motion.items[i] ?? ""} style={m.focus ? { objectPosition: m.focus } : undefined} loading="lazy" decoding="async" />
              )}
              {!m.bare && <span className="motion__cap">{t.home.motion.items[i]}</span>}
            </li>
          ))}
        </ul>
      </section>

      {/* Why */}
      <section className="section">
        <div className="wrap block tone-raise block--sketch block--stats">
          <ReformerTopArt className="sketch sketch--small sketch--top" />
          <Reveal>
            <h2 className="display d-lg">
              {t.home.statHead.map((l) => (
                <span key={l} style={{ display: "block" }}>
                  {l}
                </span>
              ))}
            </h2>
          </Reveal>
          <div className="facts3">
            {t.home.stats.map((s, i) => (
              <Reveal key={s.n} delay={i * 90} className="stack gap-4">
                <span className="display d-sm">{s.n}</span>
                <span className="small muted">{s.l}</span>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* First-timer path */}
      {(firstTimer || loc.hash === "#first-class") && (
        <section id="first-class" className="section--tight fill-sage">
          <div className="wrap">
            <Reveal className="stack gap-8 sec-title">
              <p className="eyebrow">{t.home.newHereEyebrow}</p>
              <h2 className="display d-lg">{t.home.newHereTitle}</h2>
            </Reveal>
            <ol className="steps steps--path">
              {t.home.firstSteps.map((st, i) => (
                <Reveal as="li" key={st.t} delay={i * 90} className="step">
                  <span className="step__n">{i + 1}</span>
                  <span className="stack gap-4">
                    <b className="d-sm display">{st.t}</b>
                    <span className="small muted">{st.d}</span>
                  </span>
                </Reveal>
              ))}
            </ol>
            <div className="row gap-12 wrap-row" style={{ marginTop: 24 }}>
              <a href="#schedule" className="btn btn--primary btn--arrow" onClick={() => track("book_reformer_click", { source: "first-timer" })}>
                {t.nav.bookTitle}
              </a>
              <Link to={href("quiz")} className="btn btn--secondary">
                {t.home.notSure}
              </Link>
              <button className="btn btn--ghost" onClick={openChat}>
                {t.home.askTeam}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Meet the Reformer: the studio's short tour of the bed, for anyone who has never been on one */}
      <MeetReformer />

      {/* Classes: three ways to train, straight after the room */}
      <section id="classes" className="section--tight">
        <div className="wrap">
          <Reveal className="stack gap-8 sec-title">
            <p className="eyebrow">{t.home.classesTitle}</p>
            <h2 className="display d-lg">{t.home.classesHead}</h2>
          </Reveal>
          <ClassWays />
        </div>
      </section>

      {/* Schedule */}
      <section id="schedule" className="section fill-blush">
        <div className="wrap split split--top">
          <Reveal>
            <h2 className="display d-lg sec-title">{t.home.upcoming}</h2>
            <p className="lede">{t.schedule.sub}</p>
          </Reveal>
          <ScheduleBoard />
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="section--tight">
        <div className="wrap">
          <Reveal>
            <h2 className="display d-lg sec-title">{t.home.pricingTitle}</h2>
            <p className="lede">{t.pricing.sub}</p>
          </Reveal>
          <div className="plans">
            {plans.map((p, i) => (
              <Reveal key={p.id} delay={i * 90} className="plan">
                <div className={`mcard mcard--${p.tone}`} aria-hidden>
                  <Logo tone={p.tone === "ink" ? "cream" : "ink"} />
                  <div className="stack">
                    <span className="mcard__name">{planName(p, t)}</span>
                    <span className="mcard__sub">PILATES · {(isHe ? "HOD HASHARON" : city).toUpperCase()}</span>
                  </div>
                </div>
                <div className="stack gap-12" style={{ padding: "4px 4px 0" }}>
                  <span className="row gap-8">
                    <span className="display d-sm">{planName(p, t)}</span>
                    {p.popular && <span className="badge">{t.pricing.popular}</span>}
                  </span>
                  <span className="plan__price">
                    {siteConfig.flags.showPrices ? <b>₪{effectivePrice(p)}</b> : <b>{t.pricing.onRequest}</b>}
                    {siteConfig.flags.showPrices && launch && p.launchPrice ? <s>₪{p.price}</s> : null}
                    <span className="small muted">· {t.pricing.validMonth}</span>
                  </span>
                  <Link
                    to={siteConfig.flags.showPrices ? href(`checkout/${p.id}`) : href("contact")}
                    className={`btn btn--block ${p.popular ? "btn--primary" : "btn--secondary"} btn--arrow`}
                    onClick={() => track("membership_click", { plan: p.id })}
                  >
                    {t.pricing.choose}
                  </Link>
                </div>
              </Reveal>
            ))}
          </div>
          <Link to={href("pricing")} className="link" style={{ marginTop: 20 }}>
            {t.home.allPlans}
          </Link>

          {/* Reviews sit right under the prices */}
          <GoogleReviews />
        </div>
      </section>

      {/* People */}
      <section id="team" className="section tone-blush">
        <div className="wrap stack gap-32">
          <Reveal>
            <h2 className="display d-lg">{t.home.teamTitle}</h2>
          </Reveal>
          <div className="grid-3">
            {[founder, ...instructors].map((p, i) => (
              <Reveal key={p.id} delay={i * 80}>
                <PersonCard p={p} sample />
              </Reveal>
            ))}
          </div>
          {/* "Sample profiles" only while an unconfirmed placeholder is shown; Orit is the confirmed founder. */}
          {[founder, ...instructors].some((p) => !p.approved) && <p className="tiny">{t.home.teamNote}</p>}
          {siteConfig.flags.showReviews && reviews.some((r) => r.approved) && (
            <div className="grid-3">
              {reviews
                .filter((r) => r.approved)
                .map((r) => (
                  <blockquote key={r.id} className="stack gap-12" style={{ margin: 0 }}>
                    <p className="display d-sm">“{isHe ? r.quoteHe : r.quoteEn}”</p>
                    <cite className="small" style={{ fontStyle: "normal" }}>
                      {r.author}
                    </cite>
                  </blockquote>
                ))}
            </div>
          )}
        </div>
      </section>

      {/* Visit */}
      <section id="visit" className="section">
        <div className="wrap block tone-raise">
          <Reveal>
            <h2 className="display d-lg">{t.home.visitTitle}</h2>
          </Reveal>
          <div className="facts3">
            <Reveal className="stack gap-12">
              <span className="display d-sm">{addressLine(isHe)}</span>
              <span className="small muted">
                {t.contact.parking}: <Verified value={c.parking[isHe ? "he" : "en"]} />
              </span>
              <a className="btn btn--secondary btn--sm btn--arrow" href={maps} target="_blank" rel="noreferrer" style={{ alignSelf: "flex-start" }}>
                {t.common.directions}
              </a>
            </Reveal>
            <Reveal delay={90} className="stack gap-12">
              <span className="display d-sm">{t.contact.hours}</span>
              {isTodo(c.hours) ? (
                <a href="#schedule" className="small muted">
                  {t.contact.hoursBySchedule}
                </a>
              ) : (
                <span className="small muted">{c.hours}</span>
              )}
            </Reveal>
            <Reveal delay={180} className="stack gap-12">
              <span className="display d-sm">{t.home.sayHello}</span>
              {waReady() && (
                <a href={wa} target="_blank" rel="noreferrer" className="hello__wa" onClick={() => track("whatsapp_click", { source: "home" })}>
                  <WaIcon size={18} />
                  <span dir="ltr">{c.phone}</span>
                  <span className="small muted">· {t.wa.label}</span>
                </a>
              )}
              <a href={`mailto:${c.email}`} className="small muted" dir="ltr" style={{ textAlign: "start" }}>
                {c.email}
              </a>
              <a href={siteConfig.social.instagram} target="_blank" rel="noreferrer" className="small muted" dir="ltr" style={{ textAlign: "start" }}>
                {siteConfig.social.instagramHandle}
              </a>
              <Link to={href("contact")} className="btn btn--secondary btn--sm btn--arrow" style={{ alignSelf: "flex-start" }} onClick={() => track("contact_click", { source: "home" })}>
                {t.nav.contact}
              </Link>
            </Reveal>
          </div>
          <Reveal className="visit-map">
            <MapEmbed />
          </Reveal>
        </div>
      </section>

      {/* Questions */}
      <section id="faq" className="section--tight fill-sage">
        <div className="wrap split split--top">
          <Reveal>
            <h2 className="display d-lg sec-title">{t.faq.title}</h2>
            <p className="lede">{t.faq.sub}</p>
          </Reveal>
          <Reveal delay={100}>
            <Accordion items={t.faq.items.slice(0, 6)} defaultOpen={0} />
            <Link to={href("faq")} className="link" style={{ marginTop: 12 }}>
              {t.nav.faq}
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Book */}
      <section className="section tone-studio band--sketch">
        <ReformerLineArt className="sketch sketch--band" />
        <Reveal className="wrap stack gap-24">
          <h2 className="display d-xl">
            {t.home.ctaTitle.map((l) => (
              <span key={l} style={{ display: "block" }}>
                {l}
              </span>
            ))}
          </h2>
          <p className="lede">{t.home.sub}</p>
          <div>
            <a href="#schedule" className="btn btn--gold btn--arrow" onClick={() => track("book_reformer_click", { source: "footer" })}>
              {t.nav.bookTitle}
            </a>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
