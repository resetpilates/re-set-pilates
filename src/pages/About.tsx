import { Link } from "react-router-dom";
import { ClosingBand, PageHead, PersonCard } from "../components/blocks";
import { Accordion, LoopVideo, MaskImg, Reveal } from "../components/ui";
import { siteConfig } from "../config/site";
import { founder, instructors, pressMentions } from "../config/team";
import { track } from "../lib/analytics";
import { CLASS_MINUTES } from "../lib/booking";
import { useI18n } from "../lib/i18n";
import { faqLd, useSeo } from "../lib/seo";

export function About() {
  const { t, href, isHe } = useI18n();
  useSeo(t.meta.about);
  const founderName = isHe ? founder.nameHe : founder.nameEn;
  const m = siteConfig.studioMedia.about;
  const a = t.about;
  const stats = [
    { n: String(siteConfig.capacity.reformerBeds), l: a.statBeds },
    { n: String(CLASS_MINUTES), l: a.statMin },
    { n: "1:1", l: a.statPrivate },
  ];
  return (
    <div className="page page--bleed tone-dark abt">
      {/* First screen: the headline between a real photo of Orit (wide screens) and the film of the room */}
      <section className="abt-hero">
        <div className="wrap abt-hero__in">
          <img className="abt-hero__side" src={m.side.src} alt={a.sideAlt} style={{ objectPosition: m.side.focus }} decoding="async" />
          <div className="abt-hero__text">
            <p className="eyebrow fade-up">{a.eyebrow}</p>
            <h1 className="display d-xl fade-up">{a.headline}</h1>
            <p className="lede fade-up">{a.p1}</p>
            <ul className="abt-stats fade-up">
              {stats.map((s) => (
                <li key={s.l}>
                  <b>{s.n}</b>
                  <span>{s.l}</span>
                </li>
              ))}
            </ul>
            <Link to={href("schedule")} className="btn btn--primary fade-up" onClick={() => track("book_reformer_click", { source: "about_top" })}>
              {t.common.book}
            </Link>
          </div>
          <div className="abt-hero__film">
            <LoopVideo src={m.film.video} poster={m.film.poster} alt={t.space.filmAlt} labels={t.home.motion} eager />
          </div>
        </div>
      </section>

      {/* The room: real clips and photos, the same row of upright reels as Home's "In motion" */}
      <section className="section--tight motion fill-ink">
        <div className="wrap">
          <Reveal className="stack gap-8 sec-title">
            <p className="eyebrow">{a.roomEyebrow}</p>
            <h2 className="display d-lg">{a.roomTitle}</h2>
            <p className="small muted">{a.roomSub}</p>
          </Reveal>
        </div>
        <ul className="motion__rail" aria-label={a.roomTitle}>
          {m.room.map((r, i) => (
            <li key={r.src} className="motion__reel">
              {r.kind === "video" ? (
                <LoopVideo src={r.src} poster={r.poster ?? ""} alt={a.room[i] ?? ""} focus={r.focus} labels={t.home.motion} />
              ) : (
                <img src={r.src} alt={a.room[i] ?? ""} style={r.focus ? { objectPosition: r.focus } : undefined} loading="lazy" decoding="async" />
              )}
              <span className="motion__cap">{a.room[i]}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Our way: the studio's belief beside a real photo, then the three teaching principles */}
      <section className="section">
        <div className="wrap abt-story">
          <Reveal className="abt-story__photo">
            <img src={m.story.src} alt={a.storyAlt} style={{ objectPosition: m.story.focus }} loading="lazy" decoding="async" />
          </Reveal>
          <Reveal className="abt-story__text stack gap-16" delay={100}>
            <div>
              <p className="eyebrow">{a.storyEyebrow}</p>
              <h2 className="display d-lg">{a.storyTitle}</h2>
            </div>
            <p className="lede">{a.p2}</p>
            <ol className="abt-ways" aria-label={a.philosophyTitle}>
              {a.philosophy.map((p, i) => (
                <li key={p.t}>
                  <b className="abt-ways__n">0{i + 1}</b>
                  <div>
                    <h3>{p.t}</h3>
                    <p className="muted">{p.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      {/* Founder */}
      <section className="section fill-blush">
        <div className="wrap abt-founder">
          <Reveal className="abt-founder__photo">
            {founder.portrait ? (
              <MaskImg src={founder.portrait} alt={founderName} ratio="4 / 5" pos="60% 40%" />
            ) : (
              <div className="portrait">
                <span className="portrait__mono">{founderName[0]}</span>
                <span>{a.portraitSoon}</span>
              </div>
            )}
          </Reveal>
          <Reveal className="stack gap-16" delay={100}>
            <div>
              <p className="eyebrow">{a.founder}</p>
              <h2 className="display d-lg">{founderName}</h2>
            </div>
            <p className="lede">{isHe ? founder.bioHe : founder.bioEn}</p>
          </Reveal>
        </div>
      </section>

      {/* Instructors */}
      <section className="section">
        <div className="wrap stack gap-32">
          <Reveal className="stack gap-8 sec-title">
            <p className="eyebrow">{a.team}</p>
            <h2 className="display d-lg">{a.teamTitle}</h2>
            <p className="small muted">{a.teamIntro}</p>
          </Reveal>
          {instructors.length > 0 && (
            <Reveal className="stack gap-16">
              <div className="abt-team">
                {instructors.map((ins) => (
                  <PersonCard key={ins.id} p={ins} sample />
                ))}
              </div>
              {instructors.some((ins) => !ins.approved) && <p className="tiny">{t.home.teamNote}</p>}
            </Reveal>
          )}
          {pressMentions.length > 0 && (
            <Reveal className="stack gap-12 abt-press">
              <p className="eyebrow">{a.press}</p>
              <div className="row gap-24" style={{ flexWrap: "wrap" }}>
                {pressMentions.map((p) => (
                  <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="display d-sm">
                    {p.name}
                  </a>
                ))}
              </div>
            </Reveal>
          )}
        </div>
      </section>

      {/* Closing invitation */}
      <section className="section--tight fill-sage">
        <div className="wrap">
          <Reveal className="stack gap-16 sec-title abt-cta">
            <h2 className="display d-lg">{a.ctaTitle}</h2>
            <p className="lede">{a.ctaSub}</p>
            <Link to={href("schedule")} className="btn btn--primary" onClick={() => track("book_reformer_click", { source: "about" })}>
              {t.common.book}
            </Link>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

export function Faq() {
  const { t, href } = useI18n();
  useSeo(t.meta.faq, faqLd(t.faq.items));
  return (
    <div className="page tone-dark">
      <PageHead title={t.faq.title} sub={t.faq.sub} />
      <div className="wrap wrap--narrow pbody">
        <div className="screen stack gap-32">
          <Accordion items={t.faq.items} defaultOpen={0} />
          <div className="card row between gap-16 faq-more">
            <span className="display d-sm">{t.faq.more}</span>
            <Link to={href("contact")} className="btn btn--primary btn--sm">
              {t.nav.contact}
            </Link>
          </div>
        </div>
      </div>
      <ClosingBand source="faq" />
    </div>
  );
}
