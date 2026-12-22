import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ConsentField, ContactFields, profileFrom, readContact, readExtras } from "../components/forms";
import { Accordion, Check, Reveal, Sheet } from "../components/ui";
import { bundleSinglesTotal, shopCategories, shopItem, shopItems, shopMedia, teenBundle, type ShopCategory, type ShopItem, type ShopItemId } from "../config/shop";
import { track } from "../lib/analytics";
import { useI18n } from "../lib/i18n";
import { relay } from "../lib/relay";
import { useSeo } from "../lib/seo";
import { useStore } from "../lib/store";

type Pick = { id: ShopItemId; name: string; price: number; sizes?: string[] };

/**
 * Studio shop, "coming soon": the catalog (teen set first), each piece with a planned price and a
 * "tell me when it's here" button that saves the person to the launch waitlist (source "Shop").
 */
export default function Shop() {
  const { t, href } = useI18n();
  const c = t.shop;
  useSeo(t.meta.shop);
  const [cat, setCat] = useState<ShopCategory | "all">("all");
  const [pick, setPick] = useState<Pick | null>(null);
  useEffect(() => track("shop_view"), []);

  const items = shopItems.filter((i) => i.active && (cat === "all" || i.category === cat));
  const saves = bundleSinglesTotal() - teenBundle.price;
  const bundleName = c.items["teen-set"].name;
  const open = (p: Pick) => setPick(p);
  const active = shopItems.filter((i) => i.active);
  const openSet = () => open({ id: teenBundle.id, name: bundleName, price: teenBundle.price });
  const stats = [
    { n: String(active.length), l: c.statPieces },
    { n: `₪${Math.min(...active.map((i) => i.price))}`, l: c.statFrom },
    { n: `₪${teenBundle.price}`, l: c.statSet },
  ];

  return (
    <div className="page page--bleed tone-dark has-tabbar shp">
      {/* First screen: the real flat-lay · headline, facts and the waitlist button · a moment before class (wide screens) */}
      <section className="shp-hero">
        <div className="wrap shp-hero__in">
          <div className="shp-hero__photo shp-hero__photo--main">
            <img src={shopMedia.hero.src} alt="" style={{ objectPosition: shopMedia.hero.pos }} loading="eager" decoding="async" />
            <span className="shp-tag">{c.comingSoon}</span>
          </div>
          <div className="shp-hero__text">
            <p className="eyebrow fade-up">{c.eyebrow}</p>
            <h1 className="display d-xl fade-up">{c.heroTitle}</h1>
            <p className="lede fade-up">{c.heroBody}</p>
            <ul className="abt-stats shp-stats fade-up">
              {stats.map((s) => (
                <li key={s.l}>
                  <b dir="ltr">{s.n}</b>
                  <span>{s.l}</span>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn--primary fade-up" onClick={openSet}>
              {c.notify}
            </button>
          </div>
          <div className="shp-hero__photo shp-hero__photo--side">
            <img src={shopMedia.moment.src} alt="" style={{ objectPosition: shopMedia.moment.pos }} loading="eager" decoding="async" />
          </div>
        </div>
      </section>

      {/* The team set, on ink */}
      <section className="section--tight fill-ink shp-set">
        <div className="wrap shp-set__in">
          <Reveal className="shp-set__photo">
            <img src={teenBundle.image} alt="" style={{ objectPosition: teenBundle.pos }} loading="lazy" decoding="async" />
            <span className="shp-tag">{c.comingSoon}</span>
          </Reveal>
          <Reveal className="shp-set__body" delay={80}>
            <div>
              <p className="eyebrow">{c.setEyebrow}</p>
              <h2 className="display d-lg">{c.setTitle}</h2>
            </div>
            <p className="lede">{c.setBody}</p>
            <div className="shp-set__list">
              <span className="shp-label">{c.setIncludes}</span>
              <ul>
                {teenBundle.items.map((id) => {
                  const it = shopItem(id);
                  return (
                    <li key={id}>
                      <span>{c.items[id].name}</span>
                      {it && <b dir="ltr">₪{it.price}</b>}
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="shp-set__price">
              <div className="stack gap-4">
                <span className="shp-label">{c.setPrice}</span>
                <b className="shp-set__fig" dir="ltr">
                  <small>₪</small>
                  {teenBundle.price}
                </b>
              </div>
              {saves > 0 && <span className="shp-save">{c.setSaves.replace("{amount}", String(saves))}</span>}
            </div>
            <button type="button" className="btn btn--primary btn--block" onClick={openSet}>
              {c.notify}
            </button>
          </Reveal>
        </div>
      </section>

      {/* Catalog */}
      <section className="section">
        <div className="wrap shp-cat">
          <Reveal className="stack gap-8 sec-title">
            <p className="eyebrow">{c.comingSoon}</p>
            <h2 className="display d-lg">{c.catalogTitle}</h2>
          </Reveal>
          <div className="shp-filter" role="group" aria-label={c.catalogTitle}>
            <button type="button" className="pill" aria-pressed={cat === "all"} onClick={() => setCat("all")}>
              {c.all}
            </button>
            {shopCategories.map((k) => (
              <button type="button" key={k} className="pill" aria-pressed={cat === k} onClick={() => setCat(k)}>
                {c.cats[k]}
              </button>
            ))}
          </div>
          <div className="shp-grid list-in">
            {items.map((it, i) => (
              <ProductCard key={it.id} it={it} index={i} onNotify={() => open({ id: it.id, name: c.items[it.id].name, price: it.price, sizes: it.sizes })} />
            ))}
          </div>
          <p className="tiny shp-note">{c.priceNote}</p>
        </div>
      </section>

      {/* A quiet moment before class, on blush */}
      <section className="section fill-blush">
        <div className="wrap shp-moment">
          <Reveal className="shp-moment__photo">
            <img src={shopMedia.moment.src} alt="" style={{ objectPosition: shopMedia.moment.pos }} loading="lazy" decoding="async" />
          </Reveal>
          <Reveal className="shp-moment__text stack gap-16" delay={80}>
            <div>
              <p className="eyebrow">{c.momentEyebrow}</p>
              <h2 className="display d-lg">{c.momentTitle}</h2>
            </div>
            <p className="lede">{c.momentBody}</p>
          </Reveal>
        </div>
      </section>

      {/* Good to know */}
      <section className="section">
        <div className="wrap shp-faq">
          <Reveal className="stack gap-8 sec-title">
            <h2 className="display d-lg">{c.faqTitle}</h2>
          </Reveal>
          <Accordion items={c.faq} />
          <p className="tiny center" style={{ marginTop: 16 }}>
            <a href={href("faq")}>{t.nav.faq}</a>
          </p>
        </div>
      </section>

      {/* Closing invitation */}
      <section className="section--tight fill-sage">
        <div className="wrap">
          <Reveal className="stack gap-16 sec-title shp-cta">
            <h2 className="display d-lg">{c.ctaTitle}</h2>
            <p className="lede">{c.ctaSub}</p>
            <button type="button" className="btn btn--primary" onClick={openSet}>
              {c.notify}
            </button>
          </Reveal>
        </div>
      </section>

      <Sheet open={!!pick} onClose={() => setPick(null)} label={c.sheet.title}>
        {pick && <NotifyForm pick={pick} />}
      </Sheet>
    </div>
  );
}

function ProductCard({ it, index, onNotify }: { it: ShopItem; index: number; onNotify: () => void }) {
  const { t } = useI18n();
  const c = t.shop;
  const copy = c.items[it.id];
  return (
    <article className="shp-card" style={{ "--i": index } as CSSProperties}>
      <button type="button" className="shp-card__media" onClick={onNotify} aria-label={`${copy.name} · ${c.notifyShort}`}>
        <img src={it.image} alt="" style={{ objectPosition: it.pos }} loading="lazy" decoding="async" />
        <span className="shp-tag">{c.comingSoon}</span>
      </button>
      <div className="shp-card__body">
        <div className="shp-card__top">
          <h3 className="shp-card__name">{copy.name}</h3>
          <b className="shp-card__price" dir="ltr">
            ₪{it.price}
          </b>
        </div>
        <p className="shp-card__blurb">{copy.blurb}</p>
        <span className="tiny">{it.sizes?.length ? `${c.sizes}: ${it.sizes.join(" · ")}` : c.oneSize}</span>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onNotify}>
          {c.notifyShort}
        </button>
      </div>
    </article>
  );
}

/** Saves the person to the launch waitlist with what they want; one message when it lands, nothing charged. */
function NotifyForm({ pick }: { pick: Pick }) {
  const { t, lang } = useI18n();
  const c = t.shop.sheet;
  const store = useStore();
  const [size, setSize] = useState<string | null>(null);
  const [who, setWho] = useState<"teen" | "me">("teen");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<"sent" | "queued" | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement);
    const contact = readContact(f);
    const x = readExtras(f);
    setSending(true);
    setFailed(false);
    const r = await relay("launch-waitlist", {
      lang,
      contact,
      classType: who === "teen" ? "Teens" : "Not sure",
      source: "Shop",
      planId: pick.id,
      wanted: [pick.name, size, `₪${pick.price}`].filter(Boolean).join(" · "),
      consent: x.consent,
      website: x.website,
    });
    setSending(false);
    if (!r.ok && !r.queued) return setFailed(true);
    store.saveProfile(profileFrom(contact, x));
    track("shop_notify", { item: pick.id, who });
    track("launch_waitlist_join", { source: "Shop", item: pick.id });
    setDone(r.ok ? "sent" : "queued");
  };

  if (done)
    return (
      <div className="stack gap-16 center" style={{ paddingBlock: 16 }}>
        <Check />
        <h2 className="display d-md">{c.doneTitle}</h2>
        <p className="muted">{c.doneSub}</p>
        {done === "queued" && <p className="small">{t.form.saved}</p>}
      </div>
    );

  return (
    <form className="stack gap-24" onSubmit={submit}>
      <div className="stack gap-8">
        <h2 className="display d-md">{c.title}</h2>
        <p className="small muted" style={{ margin: 0 }}>
          {c.sub.replace("{item}", pick.name)}
        </p>
      </div>
      {pick.sizes && pick.sizes.length > 0 && (
        <fieldset className="stack gap-8" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="eyebrow" style={{ marginBottom: 8 }}>
            {c.size}
          </legend>
          <div className="row gap-8" style={{ flexWrap: "wrap" }}>
            {pick.sizes.map((s) => (
              <button type="button" key={s} className="pill" aria-pressed={size === s} onClick={() => setSize(size === s ? null : s)}>
                {s}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="stack gap-8" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="eyebrow" style={{ marginBottom: 8 }}>
          {c.forWho}
        </legend>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          <label className="chip-radio">
            <input type="radio" name="who" checked={who === "teen"} onChange={() => setWho("teen")} />
            <span>{c.teen}</span>
          </label>
          <label className="chip-radio">
            <input type="radio" name="who" checked={who === "me"} onChange={() => setWho("me")} />
            <span>{c.me}</span>
          </label>
        </div>
      </fieldset>
      <fieldset className="stack gap-12" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="eyebrow" style={{ marginBottom: 12 }}>
          {t.form.yourDetails}
        </legend>
        <ContactFields id="shop" profile={store.profile} />
      </fieldset>
      <ConsentField profile={store.profile} />
      <button className="btn btn--blue btn--block" disabled={sending}>
        {sending ? t.form.sending : c.cta}
      </button>
      {failed && (
        <p className="small center" role="alert" style={{ margin: 0 }}>
          {t.form.failed}
        </p>
      )}
      <p className="tiny center">{t.launchWaitlist.note}</p>
    </form>
  );
}
