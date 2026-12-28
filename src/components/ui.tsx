import { tabIndexForKey } from "../lib/tabNavigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import { isTodo, siteConfig } from "../config/site";

import { useI18n } from "../lib/i18n";

/** Accepted payment methods: the owner's card-logo strip (cropped to the cards the studio takes) with bit beside it. Footer, pricing and live checkout. */
export function PayCards({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  return (
    <div className={`paycards ${className}`} role="group" aria-label={t.footer.payments}>
      <span className="paycards__label">{t.footer.payments}</span>
      <span className="paycards__row">
        <img src="/assets/pay-cards.png" alt="Mastercard, Visa, American Express, Discover" width={257} height={50} loading="lazy" decoding="async" />
        <span className="paycards__bit" aria-label="bit">bit</span>
      </span>
    </div>
  );
}

/** Adds `.is-in` once the element scrolls into view (runs once). */
function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setIn(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    // Safety net: never leave content hidden if the observer doesn't report (background tab, old browser)
    const r = el.getBoundingClientRect();
    const fallback = setTimeout(() => setIn(true), r.top < innerHeight ? 300 : 2500);
    return () => {
      io.disconnect();
      clearTimeout(fallback);
    };
  }, []);
  return { ref, inView };
}

export function Reveal({
  as: Tag = "div",
  delay = 0,
  className = "",
  children,
  style,
}: {
  as?: ElementType;
  delay?: number;
  className?: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const { ref, inView } = useInView<HTMLElement>();
  return (
    <Tag
      ref={ref}
      className={`reveal ${inView ? "is-in" : ""} ${className}`}
      style={{ ...style, "--d": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

/** Image with a slow top-down mask reveal. */
export function MaskImg({
  src,
  alt = "",
  pos = "50% 50%",
  ratio,
  delay = 0,
  className = "",
  zoom = false,
  children,
}: {
  src: string;
  alt?: string;
  pos?: string;
  ratio?: string;
  delay?: number;
  className?: string;
  zoom?: boolean;
  children?: ReactNode;
}) {
  const { ref, inView } = useInView<HTMLDivElement>();
  // The observed wrapper is never clipped; the clip-path lives on the inner layer.
  return (
    <div
      ref={ref}
      className={`media media--bare ${zoom ? "media--zoom" : ""} ${className}`}
      style={{ aspectRatio: ratio, "--d": `${delay}ms` } as CSSProperties}
    >
      <div className={`mask ${inView ? "is-in" : ""}`}>
        <img src={src} alt={alt} loading="lazy" style={{ objectPosition: pos }} />
      </div>
      {children}
    </div>
  );
}

/** Subtle scroll parallax on a child layer. Disabled for reduced motion and touch. */
export function useParallax<T extends HTMLElement>(strength = 0.12) {
  const ref = useRef<T>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.parentElement!.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
      el.style.transform = `translate3d(0, ${(-p * strength * 100).toFixed(2)}px, 0)`;
    };
    const onScroll = () => (raf ||= requestAnimationFrame(update));
    update();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduce, strength]);
  return ref;
}

export function Accordion({ items, defaultOpen = -1 }: { items: { q: string; a: string }[]; defaultOpen?: number }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="acc">
      {items.map((it, i) => (
        <div key={it.q} className={`acc__item ${open === i ? "is-open" : ""}`}>
          <h3>
            <button
              className="acc__btn"
              aria-expanded={open === i}
              aria-controls={`${id}-${i}`}
              onClick={() => setOpen(open === i ? -1 : i)}
            >
              {it.q}
              <span className="acc__sign" aria-hidden />
            </button>
          </h3>
          <div className="acc__panel" id={`${id}-${i}`} role="region" {...(open !== i ? ({ inert: "" } as object) : {})}>
            <div>
              <p>{it.a}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
}) {
  const layoutId = useId();
  const { dir } = useI18n();
  return (
    <div className="seg" role="tablist" aria-label={options.map((o) => o.label).join(" / ")}>
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} tabIndex={value === o.id ? 0 : -1} onClick={() => onChange(o.id)} onKeyDown={(e) => {
          const index = tabIndexForKey(e.key, options.findIndex((option) => option.id === o.id), options.length, dir === "rtl");
          if (index === null) return;
          e.preventDefault();
          onChange(options[index].id);
          (e.currentTarget.parentElement?.children[index] as HTMLElement)?.focus();
        }}>
          {value === o.id && (
            <motion.span
              layoutId={layoutId}
              className="seg__thumb"
              transition={{ type: "spring", duration: 0.35, bounce: 0.12 }}
            />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const openSheets = new Set<HTMLElement>();
let bodyOverflowBeforeSheets = "";
let rootWasInert = false;

/** Bottom sheet: explicit close, keyboard containment, nested-dialog focus restoration. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const desktop = typeof window !== "undefined" && window.matchMedia("(min-width: 1000px)").matches;
  const { t } = useI18n();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || !panel.current) return;
    const element = panel.current;
    const opener = document.activeElement as HTMLElement | null;
    const page = document.getElementById("root");
    if (!openSheets.size) {
      bodyOverflowBeforeSheets = document.body.style.overflow;
      rootWasInert = !!page?.hasAttribute("inert");
    }
    openSheets.forEach((sheet) => sheet.setAttribute("inert", ""));
    openSheets.add(element);
    element.removeAttribute("inert");
    page?.setAttribute("inert", "");
    document.body.style.overflow = "hidden";
    document.body.classList.add("sheet-open");
    const raf = requestAnimationFrame(() => element.focus());
    const onKey = (e: KeyboardEvent) => {
      if ([...openSheets].at(-1) !== element) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close.current();
      }
      if (e.key !== "Tab") return;
      const items = [...element.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
        .filter((item) => item.getClientRects().length && !item.closest('[inert]'));
      const first = items[0], last = items.at(-1);
      if (!first) { e.preventDefault(); element.focus(); return; }
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === element || !element.contains(active))) {
        e.preventDefault(); last?.focus();
      } else if (!e.shiftKey && (active === last || !element.contains(active))) {
        e.preventDefault(); first.focus();
      }
    };
    addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("keydown", onKey);
      openSheets.delete(element);
      element.setAttribute("inert", ""); // exiting animation must not retain focusable controls
      const remaining = [...openSheets].at(-1);
      remaining?.removeAttribute("inert");
      if (!remaining) {
        if (!rootWasInert) page?.removeAttribute("inert");
        document.body.style.overflow = bodyOverflowBeforeSheets;
        document.body.classList.remove("sheet-open");
      }
      if (opener?.isConnected && !opener.closest("[inert]")) opener.focus();
      else remaining?.focus();
    };
  }, [open]);

  const hidden = reduce ? { opacity: 0 } : desktop ? { opacity: 0, y: "-46%", scale: 0.97 } : { y: "100%" };
  const shown = desktop ? { opacity: 1, y: "-50%", scale: 1 } : { opacity: 1, y: 0 };

  // Rendered at the end of <body>: inside the animated page it would sit under the tab bar and the chat bubble
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            // tone-dark carries the page palette (legacy name, light colours): the sheet lives outside the page now
            className="sheet tone-dark"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            ref={panel}
            tabIndex={-1}
            initial={hidden}
            animate={shown}
            exit={hidden}
            transition={{ type: "spring", duration: 0.45, bounce: 0 }}
            drag={desktop || reduce ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 600) onClose();
            }}
          >
            <div className="sheet__tools">
              <span className="sheet__grab" aria-hidden />
              <button type="button" className="sheet__close" onClick={onClose} aria-label={t.common.close}><span aria-hidden>×</span></button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />;
}

/** Shows a value, or a "to be confirmed" marker when business data is still TODO_VERIFY. */
export function Verified({ value }: { value?: string }) {
  const { t } = useI18n();
  return isTodo(value) ? <span className="badge badge--outline">{t.common.pending}</span> : <>{value}</>;
}

/** `soon`: a kind not on sale yet (Mat Pilates) reads "Coming soon" instead of its price. */
export function Price({ amount, was, soon }: { amount: number; was?: number | null; soon?: boolean }) {
  const { t } = useI18n();
  if (!siteConfig.flags.showPrices) return <span className="price-ask">{t.pricing.onRequest}</span>;
  if (soon) return <span className="price-ask">{t.pricing.comingSoon}</span>;
  return (
    <span className="stack" style={{ alignItems: "flex-end", gap: 2 }}>
      {was ? <span className="was">₪{was}</span> : null}
      <span className="price">
        <small>₪</small>
        {amount}
      </span>
    </span>
  );
}

export function Check() {
  return (
    <div className="ring" aria-hidden>
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
        <path d="M7 15.5l5.5 5.5L23 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** Yes / No as a radio group (the trainer onboarding and the health declaration). `labelledBy` = the question's id. */
export function YesNo({ value, onChange, labelledBy, yes, no }: { value: boolean | undefined; onChange: (v: boolean) => void; labelledBy: string; yes: string; no: string }) {
  return (
    <div className="opts" role="radiogroup" aria-labelledby={labelledBy}>
      {[true, false].map((b) => (
        <button key={String(b)} type="button" className="opt" role="radio" aria-checked={value === b} onClick={() => onChange(b)}>
          {b ? yes : no}
        </button>
      ))}
    </div>
  );
}

/**
 * A silent, looping clip over its own first frame (the poster). The film is fetched only when it comes near the screen,
 * plays only while it is on screen, and never plays by itself for someone who asked for less motion. The small button
 * pauses and plays it (always there: moving pictures must be stoppable). Never with sound.
 */
export function LoopVideo({
  src,
  poster,
  alt,
  className = "",
  eager = false,
  focus,
  labels,
}: {
  src: string;
  poster: string;
  alt: string;
  className?: string;
  /** First screen: load straight away instead of waiting to come near. */
  eager?: boolean;
  /** object-position of the crop, e.g. "50% 30%". */
  focus?: string;
  labels: { play: string; pause: string };
}) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(eager);
  const [onScreen, setOnScreen] = useState(eager);
  const [choice, setChoice] = useState<boolean | null>(null); // the visitor's own play / pause, once they press the button
  const [playing, setPlaying] = useState(false);
  const want = (choice ?? !reduce) && onScreen;

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNear(true);
      setOnScreen(true);
      return;
    }
    const nearIo = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "400px" });
    const seenIo = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.35 });
    nearIo.observe(el);
    seenIo.observe(el);
    return () => {
      nearIo.disconnect();
      seenIo.disconnect();
    };
  }, []);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (want) {
      v.muted = true; // React sets no muted attribute; browsers want it before they allow autoplay
      v.setAttribute("muted", "");
      v.play().catch(() => {}); // refused: the poster stays
    } else v.pause();
  }, [want, near]);

  const style = focus ? { objectPosition: focus } : undefined;
  return (
    <div ref={box} className={`loopv ${className}${playing ? " is-playing" : ""}`}>
      <img src={poster} alt={alt} style={style} decoding="async" loading={eager ? "eager" : "lazy"} {...(eager ? { fetchpriority: "high" } : {})} />
      {near && (
        <video
          ref={video}
          src={src}
          style={style}
          muted
          loop
          playsInline
          preload={eager ? "auto" : "metadata"}
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      )}
      <button type="button" className="loopv__toggle" aria-label={playing ? labels.pause : labels.play} onClick={() => setChoice(!playing)}>
        <span className={playing ? "loopv__pause" : "loopv__play"} aria-hidden />
      </button>
    </div>
  );
}
