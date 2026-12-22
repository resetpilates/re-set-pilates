import type { CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ReformerMini } from "../components/art";
import { LoopVideo } from "../components/ui";
import { ClosingBand, Packages, TeensPlan, pricesVisible, serviceTarget, MeetReformer } from "../components/blocks";
import { classPrices, teensPlan } from "../config/pricing";

/** Group classes that can also be bought one at a time (shows "Single class: ₪60", Mat ₪55, teens ₪50). */
const SINGLE_CLASS = ["reformer", "mat", "teens"];
import { serviceBySlug, services, type ServiceId } from "../config/services";
import { packages } from "../config/packages";
import { siteConfig, waLink } from "../config/site";
import { track } from "../lib/analytics";
import { useI18n } from "../lib/i18n";
import { useSeo } from "../lib/seo";

/** The price line a service shows on its card and page: single class and plan price, a group package price, or "price on request". */
function ServicePrice({ id }: { id: ServiceId }) {
  const { t } = useI18n();
  if (siteConfig.flags.showPrices && id === "mat")
    return (
      <span className="svc__price svc__price--ask">
        <small>{t.pricing.comingSoon}</small>
      </span>
    );
  if (siteConfig.flags.showPrices && SINGLE_CLASS.includes(id)) {
    const cp = classPrices(id === "teens" ? "teen" : "adult", undefined, id === "mat" ? "mat" : "reformer");
    if (cp.plan >= cp.single)
      return (
        <span className="svc__price">
          <b className="nums">₪{cp.single}</b>
          <small>{t.services.samePrice}</small>
        </span>
      );
    return (
      <span className="svc__price">
        <b className="nums">₪{cp.single}</b>
        <small>{t.schedule.introSingle}</small>
        <i aria-hidden>·</i>
        <span className="svc__from">
          {t.schedule.introFrom}
          <b className="nums">₪{cp.plan}</b> {t.schedule.introPlan}
        </span>
      </span>
    );
  }
  if (siteConfig.flags.showPrices && id === "groups") {
    const from = Math.min(...packages.filter((p) => p.approved).map((p) => p.price));
    return (
      <span className="svc__price">
        <small>{t.schedule.introFrom.trim()}</small>
        <b className="nums">₪{from}</b>
        <small>{t.services.perGroup}</small>
      </span>
    );
  }
  return (
    <span className="svc__price svc__price--ask">
      <small>{t.services.priceOnRequest}</small>
    </span>
  );
}

/** The three ways to train, in the order the home page names them; Mat sits last in its group while it is coming soon. */
const GROUPS: { id: "group" | "personal" | "studio"; classes: ServiceId[] }[] = [
  { id: "group", classes: ["reformer", "teens", "women", "mat"] },
  { id: "personal", classes: ["private", "duo"] },
  { id: "studio", classes: ["groups"] },
];

/** All services as one numbered list under a single wide photo of the room (owner, 22 Dec 2026): three groups, each row with a little moving Reformer over its number, its description, facts and price, opening the service's page. */
export function Services() {
  const { t, href } = useI18n();
  useSeo(t.meta.services);
  let n = 0;
  return (
    <div className="page page--bleed tone-dark page--still">
      <figure className="svl__banner">
        <img src="/assets/real/services-banner.webp" alt={t.services.bannerAlt} width={1448} height={1086} decoding="async" />
      </figure>
      <div className="wrap svl">
        <header className="svl__head">
          <span className="eyebrow">{t.welcome.eyebrow}</span>
          <h1 className="display">{t.services.title}</h1>
          <p className="lede">{t.services.sub}</p>
        </header>
        <div className="svl__cols">
          {GROUPS.map((g) => (
            <section key={g.id} className="svl__group" aria-labelledby={`svl-${g.id}`}>
              <div className="svl__grouphead">
                <h2 id={`svl-${g.id}`} className="eyebrow">
                  {t.home.ways[g.id].tab}
                </h2>
                <span className="tiny muted">{t.home.ways[g.id].chip}</span>
              </div>
              <ul className="svl__list">
                {g.classes.map((id) => {
                  const s = services.find((x) => x.id === id)!;
                  const c = t.services.items[id];
                  const ask = !siteConfig.flags.showPrices || (!SINGLE_CLASS.includes(id) && id !== "groups");
                  n += 1;
                  return (
                    <li key={id} className={`svl__row${s.comingSoon ? " svl__row--soon" : ""}`}>
                      <span className="svl__n" aria-hidden style={{ "--mini-delay": `${-((n - 1) % 3) * 1.4}s` } as CSSProperties}>
                        <ReformerMini />
                        <span className="nums">{String(n).padStart(2, "0")}</span>
                      </span>
                      <div className="svl__body">
                        <h3 className="display svl__title">
                          <Link to={href(`services/${s.slug}`)} className="svl__link" onClick={() => track("service_view", { service: id })}>
                            {c.name}
                          </Link>
                        </h3>
                        <p className="svl__desc">{c.desc}</p>
                        <p className="svl__meta">{[c.meta, ...c.tags.filter((tag) => !c.meta.toLowerCase().includes(tag.toLowerCase())).slice(0, 2)].join(" · ")}</p>
                        {!s.comingSoon && (
                          <div className="svl__foot">
                            {ask ? (
                              <a href={waLink(`${t.services.priceOnRequest}: ${c.name}`)} target="_blank" rel="noreferrer" className="svc__ask">
                                {t.services.askOnWhatsApp}
                              </a>
                            ) : (
                              <ServicePrice id={id} />
                            )}
                            <span className="chev" aria-hidden />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <div className="svl__cta">
          <Link to={href("schedule")} className="btn btn--primary">
            {t.common.seeSchedule}
          </Link>
          <Link to={href("quiz")} className="btn btn--secondary">
            {t.nav.quiz}
          </Link>
        </div>
      </div>
      <ClosingBand source="services" />
    </div>
  );
}

export function ServiceDetail() {
  const { slug = "" } = useParams();
  const { t, href } = useI18n();
  const s = serviceBySlug(slug) ?? services[0];
  const c = t.services.items[s.id];
  const cp = classPrices(s.id === "teens" ? "teen" : "adult", undefined, s.id === "mat" ? "mat" : "reformer");
  useSeo({ title: `${c.name} | re:set pilates`, desc: c.desc });
  return (
    <div className="page page--bleed tone-dark svd">
      {/* First screen: the name and what it is, beside a real clip or photo from the studio's own footage */}
      <section className="svd-hero">
        <div className="wrap svd-hero__in">
          <div className="svd-hero__text">
            <p className="eyebrow fade-up">{c.meta}</p>
            <h1 className="display d-lg fade-up">{c.name}</h1>
            <p className="lede fade-up">{c.desc}</p>
            <div className="row gap-12 fade-up svd-hero__go">
              <Link to={serviceTarget(s, href)} className="btn btn--primary" onClick={() => s.id === "reformer" && track("book_reformer_click", { source: "service_top" })}>
                {s.bookable ? t.common.seeSchedule : t.common.requestSession}
              </Link>
            </div>
          </div>
          <div className="svd-hero__media">
            {s.film ? (
              <LoopVideo src={s.film.video} poster={s.film.poster} alt="" focus={s.pos} labels={t.home.motion} eager />
            ) : (
              <img src={s.image} alt="" style={{ objectPosition: s.pos }} decoding="async" />
            )}
          </div>
        </div>
      </section>
      <section className="section--tight">
        <div className="wrap wrap--narrow stack gap-32">
          <div className="rows card" style={{ paddingBlock: 6 }}>
            <div>
              <span className="muted">{t.services.forWho}</span>
              <span style={{ textAlign: "end", maxWidth: "60%", paddingBlock: 12 }}>{c.who}</span>
            </div>
            <div>
              <span className="muted">{t.services.format}</span>
              <span style={{ textAlign: "end", maxWidth: "60%", paddingBlock: 12 }}>{c.format}</span>
            </div>
            <div>
              <span className="muted">{t.services.duration}</span>
              <span>
                {s.minutes} {t.common.min}
              </span>
            </div>
            {siteConfig.flags.showPrices && s.id === "mat" && (
              <div>
                <span className="muted">{t.services.price}</span>
                <b style={{ paddingBlock: 12 }}>{t.pricing.comingSoon}</b>
              </div>
            )}
            {siteConfig.flags.showPrices && SINGLE_CLASS.includes(s.id) && s.id !== "mat" && (
              <div>
                <span className="muted">{t.pricing.single}</span>
                <span className="stack" style={{ alignItems: "flex-end", gap: 2, paddingBlock: 10 }}>
                  <b>₪{cp.single}</b>
                  <Link to={href(s.id === "teens" ? "pricing" : `pricing?kind=${s.id}`)} className="link tiny">
                    {cp.plan < cp.single ? t.pricing.singlePlan.replace("{price}", String(cp.plan)) : t.pricing.concession}
                  </Link>
                </span>
              </div>
            )}
            {(!siteConfig.flags.showPrices || (!SINGLE_CLASS.includes(s.id) && s.id !== "groups")) && (
              <div>
                <span className="muted">{t.services.price}</span>
                <span className="stack" style={{ alignItems: "flex-end", gap: 2, paddingBlock: 10 }}>
                  <b>{t.services.priceOnRequest}</b>
                  <a href={waLink(`${t.services.priceOnRequest}: ${c.name}`)} target="_blank" rel="noreferrer" className="link tiny">
                    {t.services.askOnWhatsApp}
                  </a>
                </span>
              </div>
            )}
            {s.capacity && (
              <div>
                <span className="muted">{t.services.capacity}</span>
                <span>
                  {t.services.upTo} {s.capacity}
                </span>
              </div>
            )}
          </div>
          {s.id === "teens" && teensPlan && pricesVisible(teensPlan) && (
            <div className="stack gap-12">
              <h2 className="display d-sm">{t.pricing.title}</h2>
              <TeensPlan plan={teensPlan} brief />
            </div>
          )}
          {s.id === "groups" && (
            <div className="stack gap-12">
              <h2 className="display d-sm">{t.services.packagesTitle}</h2>
              <Packages />
            </div>
          )}
          <div className="row gap-12" style={{ flexWrap: "wrap" }}>
            <Link to={serviceTarget(s, href)} className={`btn ${s.bookable ? "btn--primary" : "btn--blue"}`} onClick={() => s.id === "reformer" && track("book_reformer_click", { source: "service" })}>
              {s.bookable ? t.common.seeSchedule : t.common.requestSession}
            </Link>
            <Link to={href("pricing")} className="btn btn--secondary">
              {t.nav.pricing}
            </Link>
          </div>
        </div>
      </section>
      {s.id === "reformer" && <MeetReformer />}
      <ClosingBand source={`service_${s.id}`} />
    </div>
  );
}
