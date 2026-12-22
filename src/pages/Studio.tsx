// Studio hub: Orit's command center. One private page (passcode) that shows everything the website sends to
// Airtable: who needs an answer, who is coming today, the week's schedule, every member, where people come from,
// and a small help wiki. Data and edits go through worker/studio.ts; copy lives in src/content/studio.ts.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { siteConfig } from "../config/site";
import { studioCopy, type StudioCopy, type TabId, type WikiArticle } from "../content/studio";
import { useI18n } from "../lib/i18n";
import { driveSync, forgetPass, googleDisconnect, googleStart, googleSync, hasPass, loadDocs, loadGoogle, loadMember, loadStudio, mailThread, mailWith, removeDoc, saveDocLabels, sendAction, sendMail, signIn, uploadDoc, waDigits } from "../lib/studio";
import { DOC_CATEGORIES, LEAD_STATUSES, MONEY_CATEGORIES, type Attendance, type DocCategory, type DocMeta, type LeadStatus, type StClass, type GEvent, type GMailThread, type StDoc, type StLead, type StMember, type StPayment, type StPlan, type StudioAction, type StudioData, type StudioDocs, type StudioGoogle, type StudioMail, type StudioMember } from "../lib/studioTypes";
import "../styles/studio.css";

const TZ = "Asia/Jerusalem";
const TABS: TabId[] = ["today", "leads", "schedule", "members", "money", "marketing", "help"];
const ICONS: Record<TabId, string> = {
  today: "M4 11.5 12 5l8 6.5V20h-5v-5H9v5H4z",
  leads: "M4 6h16v10H9l-5 4z",
  schedule: "M5 6h14v14H5zM5 10h14M9 3v5M15 3v5",
  members: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  money: "M4 7h16v11H4zM4 11h16M8 15h3",
  marketing: "M5 20V11M12 20V4M19 20v-6",
  help: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10M9 8h5",
};

const dayKey = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(typeof d === "string" ? new Date(d) : d);
const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const money = (n: number) => `₪${Math.round(n).toLocaleString("en-US")}`;
/** A word from Airtable (a source, a payment method…) in the page's language when we know it. */
const val = (c: StudioCopy, s: string) => c.values[s] ?? s;

function useFmt(c: StudioCopy, lang: string, today: string) {
  return useMemo(() => {
    const time = new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
    const date = (key: string) => {
      if (!key) return "";
      const [, m, d] = key.split("-").map(Number);
      return lang === "he" ? `${d}.${m}` : `${d} ${c.common.months[m - 1]}`;
    };
    const dow = (key: string) => c.common.dows[new Date(`${key}T12:00:00Z`).getUTCDay()];
    return {
      time: (iso: string) => (iso ? time.format(new Date(iso)) : ""),
      date,
      /** "Today", "Tomorrow" or "Sunday, 22 Nov". */
      dayName: (key: string) => (key === today ? c.common.today : key === addDays(today, 1) ? c.common.tomorrow : `${dow(key)}, ${date(key)}`),
      /** When something arrived: "09:14" today, otherwise the date. */
      when: (iso: string) => (!iso ? "" : dayKey(iso) === today ? time.format(new Date(iso)) : date(dayKey(iso))),
    };
  }, [c, lang, today]);
}
type Fmt = ReturnType<typeof useFmt>;

// ---------- small pieces ----------

function Icon({ d, className = "st-ico" }: { d: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** WhatsApp, call and (when there is one) email, as three big buttons. */
function Reach({ c, phone, email }: { c: StudioCopy; phone: string; email?: string }) {
  if (!phone && !email) return null;
  return (
    <div className="st-reach">
      {phone && (
        <a className="st-btn st-btn--wa" href={`https://wa.me/${waDigits(phone)}`} target="_blank" rel="noreferrer">
          {c.common.whatsapp}
        </a>
      )}
      {phone && (
        <a className="st-btn" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
          {c.common.call}
        </a>
      )}
      {email && (
        <a className="st-btn" href={`mailto:${email}`}>
          {c.common.email}
        </a>
      )}
    </div>
  );
}

/**
 * "Maya Levi · 2× per week · Nov 2026": each piece keeps its own direction, so English plan names inside
 * Hebrew stay in the order they were written. `drop` leaves a piece out (the customer's own name on her page).
 */
function Parts({ text, drop, or = "" }: { text: string; drop?: string; or?: string }) {
  const parts = text.split(" · ").map((x) => x.trim()).filter((x) => x && x !== drop);
  if (!parts.length) return <>{or}</>;
  return (
    <>
      {parts.map((x, i) => (
        <span key={i}>
          {i > 0 && " · "}
          <bdi>{x}</bdi>
        </span>
      ))}
    </>
  );
}

/** A big number. The shekel sign is set in the text font: the display serif draws it oddly. */
function Num({ v }: { v: string }) {
  return v.startsWith("₪") ? (
    <b>
      <i className="st-cur">₪</i>
      {v.slice(1)}
    </b>
  ) : (
    <b>{v}</b>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="st-empty">{children}</p>;
}

function Chips<T extends string>({ value, options, onPick }: { value: T; options: [T, string, number?][]; onPick: (v: T) => void }) {
  return (
    <div className="st-chips">
      {options.map(([id, label, n]) => (
        <button key={id} type="button" aria-pressed={value === id} className={`st-chip${value === id ? " is-on" : ""}`} onClick={() => onPick(id)}>
          {label}
          {n ? <b>{n}</b> : null}
        </button>
      ))}
    </div>
  );
}

// ---------- sign-in ----------

function Gate({ c, onOpen }: { c: StudioCopy; onOpen: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    const fail = await signIn(code.trim());
    setBusy(false);
    if (!fail) return onOpen();
    setError(fail === "code" ? c.gate.wrong : fail === "slow down" ? c.gate.slow : fail === "setup" ? c.gate.setup : c.gate.offline);
  }
  return (
    <main className="st-gate">
      <form className="st-gate__card" onSubmit={submit}>
        <img className="st-gate__logo" src={siteConfig.studioMedia.wordmark} alt="re:set pilates" />
        <p className="st-eyebrow">{c.sub}</p>
        <h1 className="st-h1">{c.gate.hello}</h1>
        <p className="st-muted">{c.gate.lede}</p>
        <label className="st-field">
          <span>{c.gate.label}</span>
          <input type="password" autoComplete="current-password" autoFocus value={code} onChange={(e) => (setCode(e.target.value), setError(""))} />
        </label>
        {error && (
          <p className="st-error" role="alert">
            {error}
          </p>
        )}
        <button className="st-btn st-btn--ink st-btn--block" disabled={busy || !code.trim()}>
          {c.gate.go}
        </button>
      </form>
    </main>
  );
}

// ---------- classes ----------

function ClassCard({ c, f, cls, open, onToggle, onMark, who }: { c: StudioCopy; f: Fmt; cls: StClass; open: boolean; onToggle: () => void; onMark?: (id: string, from: string, to: Attendance) => void; who: (id: string) => string }) {
  const n = cls.bookings.length;
  return (
    <article className={`st-card st-class${open ? " is-open" : ""}`}>
      <button type="button" className="st-class__head" onClick={onToggle} aria-expanded={open}>
        <span className="st-class__time">{f.time(cls.when)}</span>
        <span className="st-class__what">
          <b>{c.cls.types[cls.type] ?? cls.type}</b>
          <small>
            {n ? c.cls.booked(n, cls.capacity) : c.cls.empty}
            {cls.waitlist ? ` · ${c.cls.waiting(cls.waitlist)}` : ""}
          </small>
        </span>
        {cls.capacity ? (
          <span className="st-dots" aria-hidden>
            {Array.from({ length: cls.capacity }, (_, i) => (
              <i key={i} className={i < n ? "is-on" : ""} />
            ))}
          </span>
        ) : null}
      </button>
      {open && n > 0 && (
        <ul className="st-people">
          {cls.bookings.map((b) => (
            <li key={b.id}>
              <span className="st-people__name">
                {b.memberId ? (
                  <Link className="st-name" to={who(b.memberId)}>
                    {b.name || "—"}
                  </Link>
                ) : (
                  <b>{b.name || "—"}</b>
                )}
                <small>
                  {b.bed ? `${c.cls.bed} ${b.bed}` : ""}
                  {b.status === "Held" ? `${b.bed ? " · " : ""}${c.cls.held}` : ""}
                </small>
              </span>
              {onMark && (
                <span className="st-mark">
                  {(["Attended", "No-show"] as const).map((s) => (
                    <button key={s} type="button" className={`st-mark__btn st-mark__btn--${s === "Attended" ? "yes" : "no"}${b.status === s ? " is-on" : ""}`} aria-pressed={b.status === s} onClick={() => onMark(b.id, b.status, b.status === s ? "Booked" : s)}>
                      {s === "Attended" ? c.cls.came : c.cls.noShow}
                    </button>
                  ))}
                </span>
              )}
              {!onMark && b.phone && (
                <a className="st-link" href={`https://wa.me/${waDigits(b.phone)}`} target="_blank" rel="noreferrer">
                  {c.common.whatsapp}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

// ---------- Google: emails and calendar ----------

/** What the email sheet shows: one conversation (threadId), or a new email to someone (to). */
interface MailOpen {
  threadId?: string;
  to?: string;
  name?: string;
  subject?: string;
  /** Link to the customer's page, when the email is from a member. */
  member?: string;
}

function MailSheet({ c, f, open, account, onClose, say }: { c: StudioCopy; f: Fmt; open: MailOpen; account: string; onClose: (sent: boolean) => void; say: (msg: string) => void }) {
  const g = c.google;
  const [t, setT] = useState<StudioMail | null>(null);
  const [failed, setFailed] = useState(false);
  const [subject, setSubject] = useState(open.subject ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open.threadId) return;
    let live = true;
    void mailThread(open.threadId).then((r) => live && (r.ok ? setT(r) : setFailed(true)));
    return () => void (live = false);
  }, [open.threadId]);
  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closing.current(false);
    document.addEventListener("keydown", esc);
    document.documentElement.classList.add("st-locked");
    return () => (document.removeEventListener("keydown", esc), document.documentElement.classList.remove("st-locked"));
  }, []);
  const ready = text.trim() && (open.threadId || (open.to && subject.trim()));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const r = await sendMail(open.threadId ? { threadId: open.threadId, text } : { to: open.to, subject, text });
    setBusy(false);
    if (r.ok) return say(g.sent), onClose(true);
    say(g.notSent);
  };
  const title = t?.subject || open.subject || open.name || open.to || "";
  return (
    <div className="st-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && onClose(false)}>
      <form className="st-sheet__panel" onSubmit={submit}>
        <header className="st-sheet__top">
          <span>
            <b dir="auto">{title}</b>
            <small dir="auto">{open.threadId ? open.name : `${open.name ? `${open.name} · ` : ""}${open.to}`}</small>
          </span>
          <button type="button" className="st-btn st-btn--sm" onClick={() => onClose(false)}>
            {g.close}
          </button>
        </header>
        <div className="st-sheet__body">
          {open.threadId ? (
            failed ? (
              <Empty>{g.failedThread}</Empty>
            ) : !t ? (
              <Empty>{g.loading}</Empty>
            ) : (
              (t.messages ?? []).map((m, i) => (
                <article key={i} className={`st-mail${m.mine ? " st-mail--mine" : ""}`}>
                  <header>
                    <b dir="auto">{m.mine ? g.you : m.from}</b>
                    <time>{f.when(m.when)}</time>
                  </header>
                  <p className="st-pre" dir="auto">{m.text}</p>
                </article>
              ))
            )
          ) : (
            <label className="st-field">
              <span>{g.subject}</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} dir="auto" required />
            </label>
          )}
          <div className="st-sheet__links">
            {open.member && (
              <Link className="st-link" to={open.member} onClick={() => onClose(false)}>
                {g.member}
              </Link>
            )}
            {open.threadId && (
              <a className="st-link" href={`https://mail.google.com/mail/u/?authuser=${encodeURIComponent(account)}#all/${open.threadId}`} target="_blank" rel="noreferrer">
                {g.inGmail}
              </a>
            )}
          </div>
        </div>
        <footer className="st-sheet__foot">
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={open.threadId ? g.reply : g.message} aria-label={open.threadId ? g.replyTo : g.message} rows={4} dir="auto" />
          <button type="submit" className="st-btn st-btn--ink" disabled={!ready || busy}>
            {busy ? g.sending : g.send}
          </button>
        </footer>
      </form>
    </div>
  );
}

function MailRows({ c, f, items, onOpen }: { c: StudioCopy; f: Fmt; items: GMailThread[]; onOpen: (t: GMailThread) => void }) {
  return (
    <ul className="st-card st-rows st-mails">
      {items.map((t) => (
        <li key={t.id}>
          <button type="button" onClick={() => onOpen(t)}>
            <span>
              <b dir="auto" className={t.unread ? "is-new" : ""}>
                {t.mine ? c.google.you : t.name}
                {c.google.count(t.count) && <small> · {c.google.count(t.count)}</small>}
              </b>
              <em dir="auto">{t.subject}</em>
              <small dir="auto">{t.snippet}</small>
            </span>
            <strong>{f.when(t.when)}</strong>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Her own calendar events: time (or "All day") and title; each opens in Google Calendar. */
function EventRows({ c, f, items }: { c: StudioCopy; f: Fmt; items: GEvent[] }) {
  return (
    <ul className="st-card st-rows st-gcal">
      {items.map((e) => (
        <li key={e.id}>
          <a href={e.link || "https://calendar.google.com"} target="_blank" rel="noreferrer">
            <strong>{e.allDay ? c.google.allDay : f.time(e.start)}</strong>
            <span>
              <b dir="auto">{e.title || "—"}</b>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
const eventDay = (e: GEvent) => (e.allDay ? e.start.slice(0, 10) : dayKey(e.start));

/** "Connect Google" / "connect again", shown on Today until it works. */
function GoogleNudge({ c, g, connect }: { c: StudioCopy; g: StudioGoogle | null; connect: () => void }) {
  if (!g?.configured) return null;
  const again = g.connected && g.problem === "reconnect";
  if (g.connected && !again) return g.problem === "unavailable" ? <p className="st-muted">{c.google.unavailable}</p> : null;
  return (
    <section className="st-card st-nudge">
      <b>{again ? c.google.reconnectTitle : c.google.connectTitle}</b>
      <p>{again ? c.google.reconnectText : c.google.connectText}</p>
      <button type="button" className="st-btn st-btn--ink" onClick={connect}>
        {again ? c.google.reconnect : c.google.connect}
      </button>
    </section>
  );
}

function GoogleCard({ c, f, g, reload, connect, say }: { c: StudioCopy; f: Fmt; g: StudioGoogle | null; reload: () => Promise<void>; connect: () => void; say: (msg: string) => void }) {
  const k = c.google;
  const [busy, setBusy] = useState<"" | "sync" | "drive" | "off">("");
  const [copying, setCopying] = useState<{ copied: number; total: number } | null>(null);
  if (!g) return null;
  const sync = async () => {
    setBusy("sync");
    const r = await googleSync();
    setBusy("");
    say(r.ok ? (r.left ? k.syncMore : k.syncDone) : r.error === "reconnect" ? k.reconnectTitle : c.common.notSaved);
    void reload();
  };
  const copyAll = async () => {
    setBusy("drive");
    let n = { copied: g.drive.copied, total: g.drive.total };
    setCopying(n);
    for (let round = 0; round < 40 && n.copied < n.total; round++) {
      const r = await driveSync();
      if (!r.ok || r.copied == null || r.total == null || r.copied <= n.copied) {
        if (!r.ok) say(c.common.notSaved);
        break;
      }
      n = { copied: r.copied, total: r.total };
      setCopying(n);
    }
    setBusy("");
    setCopying(null);
    if (n.copied >= n.total) say(k.driveDone);
    void reload();
  };
  const off = async () => {
    if (!window.confirm(k.disconnectAsk)) return;
    setBusy("off");
    const r = await googleDisconnect();
    setBusy("");
    say(r.ok ? k.disconnected : c.common.notSaved);
    void reload();
  };
  return (
    <section className="st-sec" id="st-google">
      <h2 className="st-h2">{k.title}</h2>
      <div className="st-card st-google">
        {!g.configured ? (
          <p className="st-muted">{k.off}</p>
        ) : !g.connected ? (
          <>
            <p className="st-muted">{k.notConnected}</p>
            <button type="button" className="st-btn st-btn--ink st-btn--block" onClick={connect}>
              {k.connect}
            </button>
          </>
        ) : (
          <>
            <p>
              <b>{k.connectedAs(g.email)}</b>
            </p>
            {g.problem === "reconnect" && (
              <>
                <p className="st-warn">{k.reconnectText}</p>
                <button type="button" className="st-btn st-btn--ink st-btn--block" onClick={connect}>
                  {k.reconnect}
                </button>
              </>
            )}
            <ul className="st-checks">
              {(["mail", "calendar", "drive"] as const).map((p) => (
                <li key={p} className={g.parts[p] ? "is-on" : ""}>
                  <span aria-hidden>{g.parts[p] ? "✓" : "–"}</span>
                  <span>
                    {k.partNames[p]}
                    {!g.parts[p] && <small>{k.missing}</small>}
                  </span>
                </li>
              ))}
            </ul>
            {g.parts.calendar && (
              <div className="st-google__row">
                <small className="st-muted">{g.calendarAt ? k.synced(`${f.dayName(dayKey(g.calendarAt))} ${f.time(g.calendarAt)}`) : k.neverSynced}</small>
                <button type="button" className="st-btn st-btn--sm" disabled={busy !== ""} onClick={() => void sync()}>
                  {busy === "sync" ? k.syncing : k.syncNow}
                </button>
              </div>
            )}
            {g.parts.drive && g.drive.total > 0 && (
              <div className="st-google__row">
                <small className="st-muted">{copying ? k.driveCopying(copying.copied, copying.total) : g.drive.copied >= g.drive.total ? k.driveDone : k.drive(g.drive.copied, g.drive.total)}</small>
                {g.drive.copied < g.drive.total && (
                  <button type="button" className="st-btn st-btn--sm" disabled={busy !== ""} onClick={() => void copyAll()}>
                    {k.driveCopy}
                  </button>
                )}
              </div>
            )}
            {(!g.parts.mail || !g.parts.calendar || !g.parts.drive) && g.problem !== "reconnect" && (
              <button type="button" className="st-btn st-btn--sm" onClick={connect}>
                {k.reconnect}
              </button>
            )}
            <button type="button" className="st-link st-google__off" disabled={busy !== ""} onClick={() => void off()}>
              {k.disconnect}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

// ---------- screens ----------

interface ScreenProps {
  c: StudioCopy;
  f: Fmt;
  d: StudioData;
  go: (t: TabId) => void;
  /** Shows the change at once (`set(false)`), sends it, and on failure puts back just that row (`set(true)`). */
  act: (a: StudioAction, set: (undo: boolean, serverStatus?: string) => (d: StudioData) => StudioData) => void;
  air: (table: keyof StudioData["tables"], id: string) => string;
  /** Link to one customer's page. */
  who: (id: string) => string;
  /** The studio's Google account (null until loaded or when it isn't set up). */
  g: StudioGoogle | null;
  mail: (o: MailOpen) => void;
  connect: () => void;
}

// ---------- the numbers at a glance (Today's cards, the wide-screen overview, Money's tiles) ----------

const first = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const monthOf = (iso: string) => (iso ? dayKey(iso).slice(0, 7) : "");
const paidDay = (p: StPayment) => dayKey(p.paidOn || p.created || new Date());
const isCard = (p: StPlan) => p.type === "Pass";
/** Plans that need Orit soon: monthly plans renewing within 7 days, punch cards with 2 classes or fewer. */
function endingSoon(d: StudioData) {
  const active = d.plans.filter((p) => p.status === "Active");
  const plans = active.filter((p) => !isCard(p) && p.renews && daysBetween(d.today, p.renews) >= 0 && daysBetween(d.today, p.renews) <= 7);
  const cards = active.filter((p) => isCard(p) && p.sessionsLeft != null && p.sessionsLeft <= 2);
  return { plans, cards };
}

/** A WhatsApp button that opens a chat with the message written, for Orit to read and send herself. */
function Remind({ c, phone, text }: { c: StudioCopy; phone: string; text: string }) {
  if (!phone) return null;
  return (
    <a className="st-remind" href={`https://wa.me/${waDigits(phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
      {c.dash.remind}
    </a>
  );
}

type Kpi = { n: string; label: string; sub: string; tone: "ok" | "alert" | "plain"; to: string | (() => void); wide?: boolean };
function Kpis({ items }: { items: Kpi[] }) {
  return (
    <div className="st-kpis">
      {items.map((k) => {
        const cls = `st-kpi st-kpi--${k.tone}${k.wide ? " st-kpi--wide" : ""}`;
        const inner = (
          <>
            <span>{k.label}</span>
            <Num v={k.n} />
            <small>{k.sub}</small>
          </>
        );
        return typeof k.to === "string" ? (
          <a key={k.label} href={k.to} className={cls}>
            {inner}
          </a>
        ) : (
          <button key={k.label} type="button" className={cls} onClick={k.to}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** Money in this month against last month, in words. */
function versus(c: StudioCopy, d: StudioData) {
  const [last, now] = d.months.slice(-2).map((m) => m.total);
  const diff = (now ?? 0) - (last ?? 0);
  return diff === 0 ? c.dash.same : diff > 0 ? c.dash.up(money(diff)) : c.dash.down(money(-diff));
}

function Line({ points, label }: { points: number[]; label: string }) {
  const max = Math.max(1, ...points);
  const xy = points.map((v, i) => `${(i / Math.max(1, points.length - 1)) * 600} ${150 - (v / max) * 130 - 6}`);
  return (
    <svg className="st-line" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label={label}>
      <path d={`M0 150 L${xy.join(" L")} L600 150Z`} className="st-line__fill" />
      <path d={`M${xy.join(" L")}`} className="st-line__stroke" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Six months, oldest first: "Jul" … "Dec". */
function monthNames(c: StudioCopy, keys: string[]) {
  return keys.map((k) => c.common.months[Number(k.slice(5, 7)) - 1]);
}

function Overview({ c, d }: { c: StudioCopy; d: StudioData }) {
  const [tab, setTab] = useState<"all" | "monthly" | "pass">("all");
  const keys = d.months.map((m) => m.month);
  const names = monthNames(c, keys);
  const counted = d.members.filter((m) => m.status && m.status !== "Lead");
  const before = counted.filter((m) => monthOf(m.added) < keys[0]).length;
  const series =
    tab === "all"
      ? keys.map((k) => before + counted.filter((m) => monthOf(m.added) && monthOf(m.added) <= k && monthOf(m.added) >= keys[0]).length)
      : keys.map((k) => d.plans.filter((p) => p.status !== "" && p.start.slice(0, 7) === k && (tab === "pass") === isCard(p)).length);
  const month = d.today.slice(0, 7);
  const leads = d.leads.filter((l) => monthOf(l.received) === month);
  const steps: [string, number][] = [
    [c.dash.funnel.new, leads.length],
    [c.dash.funnel.answered, leads.filter((l) => l.status !== "New").length],
    [c.dash.funnel.trial, leads.filter((l) => l.status === "Booked first class" || l.status === "Converted").length],
    [c.dash.funnel.joined, leads.filter((l) => l.status === "Converted").length],
  ];
  const sources = Object.entries(leads.reduce<Record<string, number>>((o, l) => ((o[l.heard || l.channel || "—"] = (o[l.heard || l.channel || "—"] ?? 0) + 1), o), {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const top = Math.max(1, ...d.months.map((m) => m.total));
  return (
    <section className="st-sec st-over" aria-label={c.dash.overview}>
      <h2 className="st-h2">{c.dash.overview}</h2>
      <div className="st-over__grid">
        <div className="st-card st-panel st-panel--wide">
          <h3>{c.dash.members}</h3>
          <Chips value={tab} onPick={setTab} options={[["all", c.dash.memberTabs.all], ["monthly", c.dash.memberTabs.monthly], ["pass", c.dash.memberTabs.pass]]} />
          {series.some(Boolean) ? (
            <Line points={series} label={`${c.dash.members}: ${names.map((n, i) => `${n} ${series[i]}`).join(", ")}`} />
          ) : (
            <p className="st-muted st-nochart">{c.dash.noChart}</p>
          )}
          <div className="st-axis">
            {names.map((n, i) => (
              <span key={keys[i]}>
                {n} <b>{series[i]}</b>
              </span>
            ))}
          </div>
        </div>
        <div className="st-card st-panel">
          <h3>{c.dash.leads}</h3>
          <div className="st-funnel">
            {steps.map(([label, n]) => (
              <div key={label}>
                <span>{label}</span>
                <i style={{ width: `${steps[0][1] ? Math.max(4, (n / steps[0][1]) * 100) : 0}%` }} />
                <b>{n}</b>
              </div>
            ))}
          </div>
          {sources.length > 0 && <p className="st-muted st-small">{`${c.dash.from}: ${sources.map(([s, n]) => `${val(c, s)} ${n}`).join(" · ")}`}</p>}
        </div>
        <div className="st-card st-panel">
          <h3>{c.dash.moneyByMonth}</h3>
          {d.months.every((m) => !m.total) && <p className="st-muted st-nochart st-nochart--sm">{c.dash.noMoney}</p>}
          <div className="st-bars">
            {d.months.map((m, i) => (
              <div key={m.month} title={money(m.total)}>
                <small>{m.total ? money(m.total) : ""}</small>
                <i style={{ height: `${Math.max(2, (m.total / top) * 100)}%` }} className={i === d.months.length - 1 ? "is-now" : ""} />
                <span>{names[i]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** One box that finds a member or a lead by name, phone or email (wide screens, in the top bar). */
function Search({ c, d, who, go }: { c: StudioCopy; d: StudioData; who: (id: string) => string; go: (t: TabId) => void }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const digits = t.replace(/\D/g, "");
  const hit = (name: string, phone: string, email: string) => t.length > 1 && (name.toLowerCase().includes(t) || email.toLowerCase().includes(t) || (digits.length > 2 && phone.replace(/\D/g, "").includes(digits)));
  const people = t.length > 1 ? d.members.filter((m) => hit(m.name, m.phone, m.email)).slice(0, 6) : [];
  const leads = t.length > 1 ? d.leads.filter((l) => hit(l.name, l.phone, l.email)).slice(0, 4) : [];
  return (
    <div className="st-find">
      <input type="search" id="st-find" value={q} onChange={(e) => setQ(e.target.value)} placeholder={c.dash.search} aria-label={c.dash.search} />
      {t.length > 1 && (
        <ul className="st-card st-find__list">
          {people.map((m) => (
            <li key={m.id}>
              <Link to={who(m.id)} onClick={() => setQ("")}>
                <b>{m.name || m.phone}</b>
                <small>{c.dash.member}</small>
              </Link>
            </li>
          ))}
          {leads.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => (setQ(""), go("leads"))}>
                <b>{l.name || l.phone}</b>
                <small>{c.dash.lead}</small>
              </button>
            </li>
          ))}
          {people.length + leads.length === 0 && <li className="st-muted st-find__none">{c.dash.noMatch}</li>}
        </ul>
      )}
    </div>
  );
}

function Today({ c, f, d, go, act, air, who, g, mail, connect }: ScreenProps) {
  const [open, setOpen] = useState<string | null>(null);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date()));
  const todays = d.classes.filter((x) => dayKey(x.when) === d.today);
  const newLeads = d.leads.filter((l) => l.status === "New").length;
  const waiting = d.waitlist.filter((w) => !w.contacted).length;
  const active = d.plans.filter((p) => p.status === "Active");
  const soon = endingSoon(d);
  const ending = [...soon.plans, ...soon.cards];
  const phoneOf = useMemo(() => new Map(d.members.map((m) => [m.id, m])), [d.members]);
  const places = todays.reduce((n, x) => n + (x.capacity ?? 0), 0);
  const coming = todays.reduce((n, x) => n + x.bookings.filter((b) => b.status !== "No-show").length, 0);
  const owed = d.pending.reduce((n, p) => n + p.amount, 0);
  const kpis: Kpi[] = [
    { n: money(d.months.at(-1)?.total ?? 0), label: c.dash.moneyIn, sub: versus(c, d), tone: "ok", to: () => go("money") },
    { n: money(owed), label: c.dash.unpaid, sub: d.pending.length ? c.dash.people(new Set(d.pending.map((p) => p.memberId || p.id)).size) : c.dash.nothing, tone: d.pending.length ? "alert" : "plain", to: "#st-unpaid" },
    { n: String(coming), label: c.dash.coming, sub: places ? c.dash.ofPlaces(places) : c.today.noClasses, tone: "plain", to: "#st-today" },
    { n: String(d.noShows.length), label: c.dash.noShows, sub: d.noShows.length ? c.dash.people(new Set(d.noShows.map((x) => x.memberId || x.id)).size) : c.dash.nothing, tone: d.noShows.length ? "alert" : "plain", to: "#st-noshow" },
    { n: String(ending.length), label: c.dash.ending, sub: ending.length ? c.dash.endingSub(soon.plans.length, soon.cards.length) : c.dash.nothing, tone: ending.length ? "alert" : "plain", to: "#st-renewals", wide: true },
  ];
  const needs: [number, string, (() => void) | string][] = [
    [newLeads, c.today.newLeads, () => go("leads")],
    [g?.inbox.length ?? 0, c.google.mailNeed, "#st-mail"],
    [d.pending.length, c.today.payments, () => go("money")],
    [waiting, c.today.waitlist, () => go("leads")],
    [ending.length, c.today.renewals, "#st-renewals"],
    [d.chat.length, c.today.chat, "#st-chat"],
  ];
  const live = needs.filter(([n]) => n > 0);
  const mine = (g?.events ?? []).filter((e) => eventDay(e) === d.today);
  // An email from someone who is already a member links to her page.
  const byEmail = useMemo(() => new Map(d.members.filter((m) => m.email).map((m) => [m.email.toLowerCase(), m.id])), [d.members]);
  const openMail = (t: GMailThread) => mail({ threadId: t.id, name: t.name, subject: t.subject, member: byEmail.has(t.email) ? who(byEmail.get(t.email)!) : undefined });
  const since = (days: number) => addDays(d.today, -days);
  const stats: [string, string][] = [
    [String(d.leads.filter((l) => l.received && dayKey(l.received) >= since(7)).length), c.today.leads7],
    [String(d.classes.reduce((n, x) => n + x.bookings.length, 0)), c.today.booked7],
    [String(active.length), c.today.active],
    [money(d.paid.filter((p) => (p.paidOn || p.created) && dayKey(p.paidOn || p.created) >= since(30)).reduce((n, p) => n + p.amount, 0)), c.today.money30],
  ];
  // "Booked" here means "undo my tap": the server decides whether the place goes back to Booked or to Held (not paid yet).
  const mark = (id: string, from: string, to: Attendance) => {
    const put = (status: string) => (x: StudioData) => ({ ...x, classes: x.classes.map((k) => ({ ...k, bookings: k.bookings.map((b) => (b.id === id ? { ...b, status } : b)) })) });
    act({ kind: "booking", id, status: to }, (undo, server) => put(undo ? from : (server ?? to)));
  };
  return (
    <>
      <header className="st-hello">
        <p className="st-eyebrow">{`${c.common.dows[new Date(`${d.today}T12:00:00Z`).getUTCDay()]}, ${f.date(d.today)}`}</p>
        <h1 className="st-h1">{hour < 12 ? c.today.morning : hour < 17 ? c.today.afternoon : c.today.evening}</h1>
      </header>

      <Kpis items={kpis} />

      <section className="st-sec">
        <h2 className="st-h2">{c.today.needs}</h2>
        {live.length === 0 ? (
          <p className="st-card st-clear">{c.today.clear}</p>
        ) : (
          <div className="st-needs">
            {live.map(([n, label, to]) =>
              typeof to === "string" ? (
                <a key={label} className="st-need" href={to}>
                  <b>{n}</b>
                  <span>{label}</span>
                </a>
              ) : (
                <button key={label} type="button" className="st-need" onClick={to}>
                  <b>{n}</b>
                  <span>{label}</span>
                </button>
              ),
            )}
          </div>
        )}
      </section>

      <GoogleNudge c={c} g={g} connect={connect} />

      {mine.length > 0 && (
        <section className="st-sec">
          <h2 className="st-h2">{c.google.yourDay}</h2>
          <EventRows c={c} f={f} items={mine} />
        </section>
      )}

      <Overview c={c} d={d} />

      <section className="st-sec" id="st-today">
        <h2 className="st-h2">{c.today.classes}</h2>
        {todays.length === 0 ? <Empty>{c.today.noClasses}</Empty> : todays.map((x) => <ClassCard key={x.id} c={c} f={f} cls={x} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} onMark={mark} who={who} />)}
      </section>

      {g && g.inbox.length > 0 && (
        <section className="st-sec" id="st-mail">
          <h2 className="st-h2">{c.google.mailTitle}</h2>
          <MailRows c={c} f={f} items={g.inbox} onOpen={openMail} />
        </section>
      )}

      <section className="st-sec">
        <h2 className="st-h2">{c.today.week}</h2>
        <div className="st-stats">
          {stats.map(([n, label]) => (
            <div key={label} className="st-card st-stat">
              <Num v={n} />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      {d.pending.length > 0 && (
        <section className="st-sec" id="st-unpaid">
          <h2 className="st-h2">{c.dash.unpaid}</h2>
          <p className="st-muted st-sec__note">{c.dash.unpaidHelp}</p>
          <ul className="st-card st-rows st-rows--act">
            {d.pending.map((p) => {
              const m = phoneOf.get(p.memberId);
              return (
                <li key={p.id}>
                  <Link to={p.memberId ? who(p.memberId) : "#"}>
                    <span>
                      <b>{p.member || <Parts text={p.name.replace(p.no, "")} />}</b>
                      <small>{[val(c, p.what), f.date(paidDay(p))].filter(Boolean).join(" · ")}</small>
                    </span>
                    <strong>{money(p.amount)}</strong>
                  </Link>
                  <Remind c={c} phone={m?.phone ?? ""} text={c.dash.msgPay(first(p.member || m?.name || ""))} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {ending.length > 0 && (
        <section className="st-sec" id="st-renewals">
          <h2 className="st-h2">{c.today.renewalsTitle}</h2>
          <ul className="st-card st-rows st-rows--act">
            {ending.map((p) => {
              const m = phoneOf.get(p.memberId);
              const card = isCard(p);
              return (
                <li key={p.id}>
                  <Link to={p.memberId ? who(p.memberId) : "#"}>
                    <span>
                      <b>
                        <Parts text={p.name} />
                      </b>
                      <small>{[card && p.sessionsLeft != null ? c.dash.left(p.sessionsLeft) : "", p.autoRenew ? c.today.autoRenew : ""].filter(Boolean).join(" · ")}</small>
                    </span>
                    {!card && <strong>{f.date(p.renews)}</strong>}
                  </Link>
                  {!p.autoRenew && <Remind c={c} phone={m?.phone ?? ""} text={(card ? c.dash.msgCard : c.dash.msgEnd)(first(m?.name ?? ""))} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {d.noShows.length > 0 && (
        <section className="st-sec" id="st-noshow">
          <h2 className="st-h2">{c.dash.noShowTitle}</h2>
          <ul className="st-card st-rows st-rows--act">
            {d.noShows.map((x) => (
              <li key={x.id}>
                <Link to={x.memberId ? who(x.memberId) : "#"}>
                  <span>
                    <b>{x.name || "—"}</b>
                    <small>{[c.cls.types[x.type] ?? x.type, x.when ? `${f.dayName(dayKey(x.when))} ${f.time(x.when)}` : ""].filter(Boolean).join(" · ")}</small>
                  </span>
                </Link>
                <Remind c={c} phone={x.phone} text={c.dash.msgMiss(first(x.name))} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {d.chat.length > 0 && (
        <section className="st-sec" id="st-chat">
          <h2 className="st-h2">{c.today.chatTitle}</h2>
          <ul className="st-card st-rows">
            {d.chat.slice(0, 8).map((q) => (
              <li key={q.id}>
                <a href={air("chat", q.id)} target="_blank" rel="noreferrer">
                  <span>
                    <b className="st-wrap">{q.question}</b>
                  </span>
                  <small>{f.when(q.asked)}</small>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const LEAD_GROUP: Record<string, "open" | "progress" | "done"> = { New: "open", Contacted: "progress", "Booked first class": "progress", "No answer": "progress", Converted: "done", "Not interested": "done" };

function LeadCard({ c, f, lead, onStatus, link }: { c: StudioCopy; f: Fmt; lead: StLead; onStatus: (s: LeadStatus) => void; link: string }) {
  const facts: [string, string][] = [
    [c.leads.wants, lead.interested.map((x) => val(c, x)).join(", ")],
    [c.leads.time, val(c, lead.prefTime)],
    [c.leads.heard, val(c, lead.heard)],
  ];
  return (
    <article className="st-card st-lead">
      <header>
        <h3>{lead.name || lead.phone || "—"}</h3>
        <small>{f.when(lead.received)}</small>
      </header>
      {lead.message && <p className="st-lead__msg">{lead.message}</p>}
      <dl className="st-facts">
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <Reach c={c} phone={lead.phone} email={lead.email} />
      <div className="st-next">
        <span>{c.leads.next}</span>
        <div className="st-next__opts">
          {LEAD_STATUSES.filter((s) => s !== "New").map((s) => (
            <button key={s} type="button" className={`st-pill${lead.status === s ? " is-on" : ""}`} aria-pressed={lead.status === s} onClick={() => onStatus(lead.status === s ? "New" : s)}>
              {c.leads.status[s]}
            </button>
          ))}
        </div>
      </div>
      <a className="st-link" href={link} target="_blank" rel="noreferrer">
        {c.common.airtable}
      </a>
    </article>
  );
}

function Leads({ c, f, d, act, air }: ScreenProps) {
  const [tab, setTab] = useState<"open" | "progress" | "done" | "waitlist">("open");
  const count = (g: string) => d.leads.filter((l) => (LEAD_GROUP[l.status] ?? "open") === g).length;
  const shown = d.leads.filter((l) => (LEAD_GROUP[l.status] ?? "open") === tab);
  const waiting = d.waitlist.filter((w) => !w.contacted).length;
  return (
    <>
      <h1 className="st-h1">{c.tabs.leads}</h1>
      <Chips value={tab} onPick={setTab} options={[["open", c.leads.filters.open, count("open")], ["progress", c.leads.filters.progress, count("progress")], ["done", c.leads.filters.done], ["waitlist", c.leads.filters.waitlist, waiting]]} />
      {tab !== "waitlist" ? (
        shown.length === 0 ? (
          <Empty>{c.leads.empty}</Empty>
        ) : (
          shown.map((l) => <LeadCard key={l.id} c={c} f={f} lead={l} link={air("leads", l.id)} onStatus={(status) => act({ kind: "lead", id: l.id, status }, (undo) => (x) => ({ ...x, leads: x.leads.map((k) => (k.id === l.id ? { ...k, status: undo ? l.status : status } : k)) }))} />)
        )
      ) : (
        <>
          <p className="st-muted st-sec__note">{c.leads.waitlistHelp}</p>
          {d.waitlist.length === 0 ? (
            <Empty>{c.leads.empty}</Empty>
          ) : (
            d.waitlist.map((w) => (
              <article key={w.id} className={`st-card st-lead${w.contacted ? " is-done" : ""}`}>
                <header>
                  <h3>{w.name || w.phone || "—"}</h3>
                  <small>{f.when(w.submitted)}</small>
                </header>
                {(w.wanted || w.slot) && (
                  <dl className="st-facts">
                    <div>
                      <dt>{c.leads.wanted}</dt>
                      <dd>{[w.wanted, w.slot].filter(Boolean).join(" · ")}</dd>
                    </div>
                  </dl>
                )}
                <Reach c={c} phone={w.phone} />
                <label className="st-tick">
                  <input type="checkbox" checked={w.contacted} onChange={(e) => {
                    const contacted = e.target.checked;
                    act({ kind: "wait", id: w.id, contacted }, (undo) => (x) => ({ ...x, waitlist: x.waitlist.map((k) => (k.id === w.id ? { ...k, contacted: undo ? !contacted : contacted } : k)) }));
                  }} />
                  <span>{c.leads.contacted}</span>
                </label>
              </article>
            ))
          )}
        </>
      )}
    </>
  );
}

function Schedule({ c, f, d, who, g }: ScreenProps) {
  const [open, setOpen] = useState<string | null>(null);
  const days = useMemo(() => {
    const by = new Map<string, { classes: StClass[]; events: GEvent[] }>();
    const day = (k: string) => by.get(k) ?? (by.set(k, { classes: [], events: [] }), by.get(k)!);
    for (const x of d.classes) day(dayKey(x.when)).classes.push(x);
    const last = addDays(d.today, 7);
    for (const e of g?.events ?? []) if (eventDay(e) >= d.today && eventDay(e) <= last) day(eventDay(e)).events.push(e);
    return [...by].sort(([a], [b]) => a.localeCompare(b));
  }, [d.classes, d.today, g]);
  return (
    <>
      <h1 className="st-h1">{c.schedule.title}</h1>
      {days.length === 0 ? (
        <Empty>{c.schedule.empty}</Empty>
      ) : (
        days.map(([key, { classes: list, events }]) => (
          <section key={key} className="st-sec">
            <h2 className="st-h2">{f.dayName(key)}</h2>
            {events.length > 0 && (
              <>
                <p className="st-eyebrow st-gcal__label">{c.google.yours}</p>
                <EventRows c={c} f={f} items={events} />
              </>
            )}
            {list.map((x) => (
              <ClassCard key={x.id} c={c} f={f} cls={x} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} who={who} />
            ))}
          </section>
        ))
      )}
      <p className="st-muted st-foot">{c.schedule.note}</p>
    </>
  );
}

const QUIET = new Set(["Lapsed", "Lost", "Paused"]);

function Members({ c, f, d, who }: ScreenProps) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "leads" | "quiet">("all");
  const [limit, setLimit] = useState(100);
  const is = (m: StMember, g: typeof filter) => g === "all" || (g === "active" ? m.plan === "Active" : g === "quiet" ? QUIET.has(m.status) : m.plan !== "Active" && !QUIET.has(m.status));
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "");
  const shown = d.members.filter((m) => is(m, filter) && (!needle || m.name.toLowerCase().includes(needle) || (digits.length >= 3 && m.phone.replace(/\D/g, "").includes(digits))));
  const n = (g: typeof filter) => d.members.filter((m) => is(m, g)).length;
  return (
    <>
      <h1 className="st-h1">{c.tabs.members}</h1>
      <input className="st-search" type="search" inputMode="search" placeholder={c.members.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={c.members.search} />
      <Chips value={filter} onPick={setFilter} options={[["all", c.members.filters.all, n("all")], ["active", c.members.filters.active, n("active")], ["leads", c.members.filters.leads, n("leads")], ["quiet", c.members.filters.quiet, n("quiet")]]} />
      {shown.length === 0 ? (
        <Empty>{c.members.empty}</Empty>
      ) : (
        <ul className="st-card st-members">
          {shown.slice(0, limit).map((m) => (
            <li key={m.id}>
              <Link className="st-member" to={who(m.id)}>
                <MemberLine c={c} f={f} m={m} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <button type="button" className="st-btn st-btn--block" onClick={() => setLimit(limit + 100)}>
          {c.members.more(shown.length - limit)}
        </button>
      )}
      {d.membersCapped && <p className="st-muted st-foot">{c.members.capped}</p>}
    </>
  );
}

function MemberLine({ c, f, m }: { c: StudioCopy; f: Fmt; m: StMember }) {
  return (
    <>
      <span className="st-avatar" aria-hidden>
        {(m.name.trim()[0] ?? "·").toUpperCase()}
      </span>
      <span className="st-member__main">
        <b>{m.name || m.phone || "—"}</b>
        <small>{m.plan === "Active" ? [m.classesLeft != null && m.classesLeft > 0 ? c.members.classesLeft(m.classesLeft) : "", m.renews ? `${c.members.renews} ${f.date(m.renews)}` : ""].filter(Boolean).join(" · ") : m.lastClass ? `${c.members.last} ${f.date(m.lastClass)}` : c.members.never}</small>
      </span>
      {m.status && <span className={`st-tag${m.plan === "Active" ? " st-tag--on" : ""}`}>{c.members.status[m.status] ?? m.status}</span>}
    </>
  );
}

// ---------- money: payments, receipts, memberships ----------

function PaymentRow({ c, f, p, who, link }: { c: StudioCopy; f: Fmt; p: StPayment; who?: (id: string) => string; link?: string }) {
  const title = p.name.replace(p.no, "");
  const what = <Parts text={title} drop={p.member} or={val(c, p.what)} />;
  return (
    <li className="st-pay">
      <div className="st-pay__top">
        <span>
          {who && p.memberId ? (
            <Link className="st-name" to={who(p.memberId)}>
              {p.member || "—"}
            </Link>
          ) : (
            <b>{who ? p.member || <Parts text={title} /> : what}</b>
          )}
          <small>
            {who && <>{what} · </>}
            {[val(c, p.method), f.date(dayKey(p.paidOn || p.created || new Date()))].filter(Boolean).join(" · ")}
          </small>
        </span>
        <strong>{money(p.amount)}</strong>
      </div>
      <div className="st-pay__foot">
        <span className={`st-tag${p.status === "Paid" ? " st-tag--on" : ""}`}>{c.money.pay[p.status] ?? p.status}</span>
        {p.receipt ? (
          <a className="st-link" href={p.receipt} target="_blank" rel="noreferrer">
            {c.money.receipt}
          </a>
        ) : (
          <small className="st-muted">{c.money.noReceipt}</small>
        )}
        {p.no && <small className="st-pay__no">{p.no}</small>}
        {link && (
          <a className="st-link st-link--end" href={link} target="_blank" rel="noreferrer">
            {c.common.airtable}
          </a>
        )}
      </div>
    </li>
  );
}

const planGroup = (p: StPlan) => (p.status === "Active" || p.status === "Paused" ? "active" : p.status === "" ? "waiting" : "ended");

function PlanRow({ c, f, p, name, link }: { c: StudioCopy; f: Fmt; p: StPlan; name: ReactNode; link?: string }) {
  return (
    <li className="st-pay">
      <div className="st-pay__top">
        <span>
          {name}
          <small>{[p.start ? `${c.money.from}${c.money.from.endsWith("-") ? "" : " "}${f.date(p.start)}` : "", p.renews ? `${c.money.until} ${f.date(p.renews)}` : "", p.sessionsLeft != null ? c.today.left(p.sessionsLeft) : "", p.autoRenew ? c.today.autoRenew : ""].filter(Boolean).join(" · ")}</small>
        </span>
        {p.price != null && <strong>{money(p.price)}</strong>}
      </div>
      <div className="st-pay__foot">
        <span className={`st-tag${p.status === "Active" ? " st-tag--on" : ""}`}>{c.money.plan[p.status] ?? p.status}</span>
        {link && (
          <a className="st-link st-link--end" href={link} target="_blank" rel="noreferrer">
            {c.common.airtable}
          </a>
        )}
      </div>
    </li>
  );
}

function Money({ c, f, d, air, who }: ScreenProps) {
  const [tab, setTab] = useState<"pending" | "paid" | "plans">(d.pending.length ? "pending" : "paid");
  const [group, setGroup] = useState<"active" | "waiting" | "ended">("active");
  const [period, setPeriod] = useState<"month" | "last" | "all">("month");
  const [method, setMethod] = useState("");
  const month = d.today.slice(0, 7);
  const lastMonth = addDays(`${month}-01`, -1).slice(0, 7);
  const inPeriod = d.paid.filter((p) => period === "all" || paidDay(p).slice(0, 7) === (period === "month" ? month : lastMonth));
  const paid = inPeriod.filter((p) => !method || (p.method || "—") === method);
  const rows = tab === "pending" ? d.pending : paid;
  const sum = (xs: StPayment[]) => xs.reduce((n, p) => n + p.amount, 0);
  const group2 = (key: (p: StPayment) => string) => Object.entries(inPeriod.reduce<Record<string, [number, number]>>((o, p) => {
    const k = key(p) || "—";
    o[k] = [(o[k]?.[0] ?? 0) + p.amount, (o[k]?.[1] ?? 0) + 1];
    return o;
  }, {})).sort((a, b) => b[1][0] - a[1][0]);
  const nextKey = addDays(`${month}-28`, 7).slice(0, 7);
  const next = d.plans.filter((p) => p.status === "Active" && p.autoRenew && p.renews.slice(0, 7) === nextKey);
  const tiles: Kpi[] = [
    { n: money(sum(d.paid.filter((p) => paidDay(p) === d.today))), label: c.dash.today, sub: c.dash.payments(d.paid.filter((p) => paidDay(p) === d.today).length), tone: "plain", to: () => (setTab("paid"), setPeriod("month")) },
    { n: money(d.months.at(-1)?.total ?? 0), label: c.dash.thisMonth, sub: versus(c, d), tone: "ok", to: () => (setTab("paid"), setPeriod("month")) },
    { n: money(sum(d.pending)), label: c.dash.unpaid, sub: c.dash.payments(d.pending.length), tone: d.pending.length ? "alert" : "plain", to: () => setTab("pending") },
    { n: money(next.reduce((n, p) => n + (p.price ?? 0), 0)), label: c.dash.nextMonth, sub: c.dash.nextHelp, tone: "plain", to: () => (setTab("plans"), setGroup("active")) },
  ];
  const plans = d.plans.filter((p) => planGroup(p) === group);
  const count = (g: string) => d.plans.filter((p) => planGroup(p) === g).length;
  return (
    <>
      <h1 className="st-h1">{c.tabs.money}</h1>
      <Kpis items={tiles} />
      <Chips value={tab} onPick={setTab} options={[["pending", c.money.filters.pending, d.pending.length], ["paid", c.money.filters.paid], ["plans", c.money.filters.plans, count("active")]]} />
      {tab !== "plans" ? (
        <>
          {tab === "paid" && <Chips value={period} onPick={(v) => (setPeriod(v), setMethod(""))} options={[["month", c.dash.periods.month], ["last", c.dash.periods.last], ["all", c.dash.periods.all]]} />}
          <p className="st-muted st-sec__note">{tab === "pending" ? c.money.pendingHelp : c.money.paidHelp}</p>
          {tab === "paid" && inPeriod.length > 0 && (
            <div className="st-sum">
              <div className="st-card st-panel">
                <h3>{c.dash.byMethod}</h3>
                <ul className="st-sum__list">
                  {group2((p) => p.method).map(([k, [total, n]]) => (
                    <li key={k}>
                      <button type="button" aria-pressed={method === k} className={method === k ? "is-on" : ""} onClick={() => setMethod(method === k ? "" : k)}>
                        <span>{val(c, k)}</span>
                        <small>{c.dash.payments(n)}</small>
                        <b>{money(total)}</b>
                      </button>
                    </li>
                  ))}
                </ul>
                {method && (
                  <button type="button" className="st-link" onClick={() => setMethod("")}>
                    {c.dash.showAll}
                  </button>
                )}
              </div>
              <div className="st-card st-panel">
                <h3>{c.dash.byWhat}</h3>
                <ul className="st-sum__list">
                  {group2((p) => val(c, p.what)).map(([k, [total, n]]) => (
                    <li key={k}>
                      <div>
                        <span>{k}</span>
                        <small>{c.dash.payments(n)}</small>
                        <b>{money(total)}</b>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {rows.length === 0 ? (
            <Empty>{c.money.empty}</Empty>
          ) : (
            <>
              <div className="st-card st-total">
                <span>{c.money.total}</span>
                <Num v={money(rows.reduce((n, p) => n + p.amount, 0))} />
              </div>
              <ul className="st-card st-pays">
                {rows.map((p) => (
                  <PaymentRow key={p.id} c={c} f={f} p={p} who={who} link={tab === "pending" ? air("payments", p.id) : undefined} />
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <>
          <Chips value={group} onPick={setGroup} options={[["active", c.money.planFilters.active, count("active")], ["waiting", c.money.planFilters.waiting, count("waiting")], ["ended", c.money.planFilters.ended]]} />
          {plans.length === 0 ? (
            <Empty>{c.money.empty}</Empty>
          ) : (
            <ul className="st-card st-pays">
              {plans.map((p) => (
                <PlanRow key={p.id} c={c} f={f} p={p} link={group === "waiting" ? air("memberships", p.id) : undefined} name={p.memberId ? <Link className="st-name" to={who(p.memberId)}><Parts text={p.name} /></Link> : <b><Parts text={p.name} /></b>} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

// ---------- one customer ----------

function Profile({ c, f, id, air, back, stamp, g, mail }: { c: StudioCopy; f: Fmt; id: string; air: ScreenProps["air"]; back: string; stamp: string; g: StudioGoogle | null; mail: ScreenProps["mail"] }) {
  const [p, setP] = useState<StudioMember | null>(null);
  const [failed, setFailed] = useState(false);
  const [mails, setMails] = useState<GMailThread[] | null>(null);
  const email = p?.member.email ?? "";
  const canMail = Boolean(g?.connected && g.parts.mail && g.problem !== "reconnect" && email);
  useEffect(() => {
    if (!canMail) return;
    let live = true;
    void mailWith(email).then((r) => live && setMails(r.ok ? (r.threads ?? []) : []));
    return () => void (live = false);
  }, [canMail, email, stamp]);
  useEffect(() => {
    let live = true;
    void loadMember(id).then((r) => live && (r.ok ? (setP(r), setFailed(false)) : (setFailed(true), setP((old) => (old?.member.id === id ? old : null)))));
    return () => void (live = false);
  }, [id, stamp]); // read again whenever the hub refreshes
  const backLink = (
    <Link className="st-back" to={back}>
      <Icon d="M15 6l-6 6 6 6" className="st-ico st-ico--sm st-ico--flip" />
      {c.profile.back}
    </Link>
  );
  if (!p) return <>{backLink}<Empty>{failed ? c.profile.failed : c.common.loading}</Empty></>;
  const m = p.member;
  const k = c.profile.facts;
  const facts: [string, string][] = [
    [k.phone, m.phone],
    [k.email, m.email],
    [k.source, val(c, m.source)],
    [k.added, m.added ? f.date(dayKey(m.added)) : ""],
    [k.since, f.date(p.memberSince)],
    [k.language, val(c, p.language)],
    [k.health, p.health ? c.profile.yes : c.profile.no],
  ];
  const stats: [string, string][] = [
    [money(p.spent), k.spent],
    [String(m.attended), k.classes],
    [String(p.noShows), k.missed],
    [String(p.lateCancels), k.late],
  ];
  return (
    <>
      {backLink}
      <header className="st-who">
        <span className="st-avatar st-avatar--lg" aria-hidden>
          {(m.name.trim()[0] ?? "·").toUpperCase()}
        </span>
        <div>
          <h1 className="st-h1" dir="auto">{m.name || m.phone || "—"}</h1>
          {m.status && <span className={`st-tag${m.plan === "Active" ? " st-tag--on" : ""}`}>{c.members.status[m.status] ?? m.status}</span>}
        </div>
      </header>
      <Reach c={c} phone={m.phone} email={m.email} />
      <div className="st-stats">
        {stats.map(([n, label]) => (
          <div key={label} className="st-card st-stat">
            <Num v={n} />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <dl className="st-card st-facts st-facts--card">
        {facts
          .filter(([, v]) => v)
          .map(([key, v]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd dir="auto">{v}</dd>
            </div>
          ))}
      </dl>
      {p.notes && (
        <section className="st-sec">
          <h2 className="st-h2">{c.profile.notes}</h2>
          <p className="st-card st-note st-pre" dir="auto">{p.notes}</p>
        </section>
      )}

      <section className="st-sec">
        <h2 className="st-h2">{c.profile.plans}</h2>
        {p.plans.length === 0 ? (
          <Empty>{c.profile.nothing}</Empty>
        ) : (
          <ul className="st-card st-pays">
            {p.plans.map((x) => (
              <PlanRow key={x.id} c={c} f={f} p={x} link={air("memberships", x.id)} name={<b><Parts text={x.name} drop={m.name} or={x.name} /></b>} />
            ))}
          </ul>
        )}
      </section>

      <section className="st-sec">
        <h2 className="st-h2">{c.profile.payments}</h2>
        {p.payments.length === 0 ? (
          <Empty>{c.profile.nothing}</Empty>
        ) : (
          <ul className="st-card st-pays">
            {p.payments.map((x) => (
              <PaymentRow key={x.id} c={c} f={f} p={x} link={air("payments", x.id)} />
            ))}
          </ul>
        )}
      </section>

      {canMail && (
        <section className="st-sec">
          <h2 className="st-h2">{c.google.emails}</h2>
          {mails === null ? <Empty>{c.common.loading}</Empty> : mails.length === 0 ? <Empty>{c.google.noEmails}</Empty> : <MailRows c={c} f={f} items={mails} onOpen={(t) => mail({ threadId: t.id, name: m.name || t.name, subject: t.subject })} />}
          <button type="button" className="st-btn st-btn--block" onClick={() => mail({ to: email, name: m.name })}>
            {c.google.write}
          </button>
        </section>
      )}

      <section className="st-sec">
        <h2 className="st-h2">{c.profile.history}</h2>
        {p.history.length === 0 ? (
          <Empty>{c.profile.nothing}</Empty>
        ) : (
          <ol className="st-card st-line">
            {p.history.map((e, i) => (
              <li key={i} className={`st-line__item st-line__item--${e.kind}`}>
                <time>{f.date(dayKey(e.when.length === 10 ? `${e.when}T12:00:00Z` : e.when))}</time>
                <div>
                  <b>
                    {c.profile.kinds[e.kind]}
                    {e.status && <span className="st-line__status">{(e.kind === "class" ? c.profile.booking[e.status] : e.kind === "payment" ? c.money.pay[e.status] : e.kind === "plan" ? c.money.plan[e.status] : c.leads.status[e.status]) ?? e.status}</span>}
                  </b>
                  {e.title && <p>{e.kind === "inquiry" ? <bdi>{e.title}</bdi> : e.kind === "joined" ? val(c, e.title) : <Parts text={e.title} />}</p>}
                  {e.kind === "plan" && !e.status && <span className="st-line__status">{c.money.plan[""]}</span>}
                </div>
                {e.amount != null && <strong>{money(e.amount)}</strong>}
              </li>
            ))}
          </ol>
        )}
        {p.capped && <p className="st-muted st-foot">{c.profile.capped}</p>}
      </section>
      <a className="st-link" href={air("members", m.id)} target="_blank" rel="noreferrer">
        {c.common.airtable}
      </a>
    </>
  );
}

function Marketing({ c, f, d, air }: ScreenProps) {
  const sources = useMemo(() => {
    const from = addDays(d.today, -30);
    const by = new Map<string, number>();
    for (const m of d.members) if (m.added && dayKey(m.added) >= from) by.set(m.source || c.marketing.unknown, (by.get(m.source || c.marketing.unknown) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1]);
  }, [d.members, d.today, c]);
  const top = sources[0]?.[1] ?? 1;
  const s = siteConfig.social;
  return (
    <>
      <h1 className="st-h1">{c.tabs.marketing}</h1>

      <section className="st-sec">
        <h2 className="st-h2">{c.marketing.sources}</h2>
        <p className="st-muted st-sec__note">{c.marketing.sourcesSub}</p>
        {sources.length === 0 ? (
          <Empty>{c.marketing.noSources}</Empty>
        ) : (
          <ul className="st-card st-bars">
            {sources.map(([name, n]) => (
              <li key={name}>
                <span>{val(c, name)}</span>
                <i style={{ inlineSize: `${Math.max(6, (n / top) * 100)}%` }} />
                <b>{n}</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="st-sec">
        <h2 className="st-h2">{c.marketing.meta}</h2>
        <p className="st-muted st-sec__note">{c.marketing.metaSub}</p>
        {!d.meta ? (
          <p className="st-card st-note">{c.marketing.metaOff}</p>
        ) : !d.meta.ok ? (
          <p className="st-card st-note">{c.marketing.metaDown}</p>
        ) : (
          <div className="st-stats">
            {(
              [
                [`${d.meta.currency === "ILS" || !d.meta.currency ? "₪" : `${d.meta.currency} `}${Math.round(d.meta.spend).toLocaleString("en-US")}`, c.marketing.spend],
                [d.meta.impressions.toLocaleString("en-US"), c.marketing.seen],
                [d.meta.clicks.toLocaleString("en-US"), c.marketing.clicks],
                [String(d.meta.leads), c.marketing.adLeads],
              ] as [string, string][]
            ).map(([n, label]) => (
              <div key={label} className="st-card st-stat">
                <Num v={n} />
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="st-sec">
        <h2 className="st-h2">{c.marketing.campaigns}</h2>
        {d.campaigns.length === 0 ? (
          <p className="st-card st-note">{c.marketing.noCampaigns}</p>
        ) : (
          d.campaigns.map((k) => (
            <a key={k.id} className="st-card st-camp" href={air("campaigns", k.id)} target="_blank" rel="noreferrer">
              <header>
                <h3>{k.name}</h3>
                <small>{[k.channels.map((x) => val(c, x)).join(", "), [f.date(k.start), f.date(k.end)].filter(Boolean).join(" – ")].filter(Boolean).join(" · ")}</small>
              </header>
              {k.offer && <p className="st-muted">{k.offer}</p>}
              <dl className="st-trio">
                <div>
                  <dt>{c.marketing.budget}</dt>
                  <dd>{k.budget != null ? money(k.budget) : "—"}</dd>
                </div>
                <div>
                  <dt>{c.marketing.leads}</dt>
                  <dd>{k.leads}</dd>
                </div>
                <div>
                  <dt>{c.marketing.perLead}</dt>
                  <dd>{k.budget != null && k.leads > 0 ? money(k.budget / k.leads) : "—"}</dd>
                </div>
              </dl>
            </a>
          ))
        )}
      </section>

      <section className="st-sec">
        <h2 className="st-h2">{c.marketing.links}</h2>
        <div className="st-reach st-reach--wrap">
          {(
            [
              [c.marketing.instagram, s.instagram],
              [c.marketing.facebook, s.facebook],
              [c.marketing.google, s.googleBusiness],
              [c.marketing.reviews, s.googleReview],
            ] as [string, string][]
          ).map(([label, url]) => (
            <a key={label} className="st-btn" href={url} target="_blank" rel="noreferrer">
              {label}
            </a>
          ))}
        </div>
      </section>
    </>
  );
}

// ---------- the wiki: routines, studio rules, how-tos and the documents in Google Drive ----------

function Articles({ items, forceOpen }: { items: WikiArticle[]; forceOpen?: boolean }) {
  const { href } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="st-card st-wiki">
      {items.map((w) => {
        const on = open === w.id || (forceOpen === true && items.length === 1);
        return (
          <section key={w.id} className={on ? "is-open" : ""}>
            <button type="button" onClick={() => setOpen(on ? null : w.id)} aria-expanded={on}>
              <span>{w.q}</span>
              <Icon d="M6 9l6 6 6-6" className="st-ico st-ico--sm" />
            </button>
            {on && (
              <div className="st-wiki__body">
                {w.a.map((p) => (p.startsWith("• ") ? <p key={p} className="st-step">{p.slice(2)}</p> : <p key={p}>{p}</p>))}
                {w.link && (
                  <Link className="st-link" to={href(w.link.to)}>
                    {w.link.label}
                  </Link>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

const DOC_ICON: Record<StDoc["kind"], string> = {
  pdf: "M6 3h9l4 4v14H6zM15 3v4h4M9 13h6M9 17h6",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  file: "M6 3h9l4 4v14H6zM15 3v4h4",
};
const DOC_ACCEPT = "image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt";
const MAX_DOC_MB = 20;
// Phone cameras name photos IMG_1234 / PXL_… / image.jpg: not worth offering as a name.
const cameraName = (name: string) => /^(img|image|photo|pxl|dsc|scan|whatsapp image)[\s_-]?/i.test(name);
/** Receipt amounts keep their agorot: ₪1,250.50, but ₪640 stays ₪640. */
const shekels = (n: number) => `₪${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const docSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Words to look for in a document: its name, note, who was paid, file name and category, in both languages. */
const docText = (c: StudioCopy, d: StDoc) => `${d.title} ${d.note} ${d.payee} ${d.fileName} ${c.help.docs.cats[d.category]} ${d.category} ${d.amount ?? ""}`.toLowerCase();

/** Add a new document (photo or file), or change the labels of one already saved. */
function DocForm({ c, doc, onSaved, onCancel }: { c: StudioCopy; doc?: StDoc; onSaved: (msg: string) => void; onCancel: () => void }) {
  const d = c.help.docs;
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<DocMeta>(() => (doc ? { title: doc.title, category: doc.category, date: doc.date, note: doc.note, amount: doc.amount, payee: doc.payee } : { title: "", category: "expense", date: dayKey(new Date()), note: "", amount: null, payee: "" }));
  const [amount, setAmount] = useState(doc?.amount != null ? String(doc.amount) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<DocMeta>) => (setMeta((m) => ({ ...m, ...patch })), setError(""));
  const money = MONEY_CATEGORIES.includes(meta.category);

  const take = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_DOC_MB * 1024 * 1024) return setError(d.tooBig);
    setFile(f);
    setError("");
    const base = f.name.replace(/\.[a-z0-9]{1,5}$/i, "");
    if (!meta.title && !cameraName(base)) set({ title: base.slice(0, 120) });
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!doc && !file) return setError(d.pick);
    const n = amount.trim() === "" ? null : Number(amount.replace(/[,\s₪]/g, ""));
    const m: DocMeta = { ...meta, amount: money && n !== null && Number.isFinite(n) && n >= 0 ? n : null, payee: money ? meta.payee : "" };
    setBusy(true);
    const r = doc ? await saveDocLabels(doc.id, m) : await uploadDoc(file!, m);
    setBusy(false);
    if (r.ok) return onSaved(d.saved);
    setError(r.error === "too large" ? d.tooBig : d.failedSave);
  }

  return (
    <form className="st-card st-docform" onSubmit={save}>
      <h2 className="st-h2">{doc ? d.edit : d.add}</h2>
      {!doc && (
        <>
          <p className="st-muted">{d.addHint}</p>
          <div className="st-reach">
            <label className="st-btn st-btn--ink">
              {d.photo}
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => take(e.target.files?.[0])} />
            </label>
            <label className="st-btn">
              {d.file}
              <input type="file" accept={DOC_ACCEPT} hidden onChange={(e) => take(e.target.files?.[0])} />
            </label>
          </div>
          {file && (
            <p className="st-docform__file">
              <Icon d={DOC_ICON[file.type === "application/pdf" ? "pdf" : file.type.startsWith("image/") ? "image" : "file"]} />
              <bdi>{file.name}</bdi>
              <small>{docSize(file.size)}</small>
            </p>
          )}
        </>
      )}
      <label className="st-field">
        <span>{d.title}</span>
        <input value={meta.title} maxLength={120} placeholder={d.titlePh} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <div className="st-field">
        <span>{d.category}</span>
        <div className="st-next__opts">
          {DOC_CATEGORIES.map((k) => (
            <button key={k} type="button" className={`st-pill${meta.category === k ? " is-on" : ""}`} aria-pressed={meta.category === k} onClick={() => set({ category: k })}>
              {d.cats[k]}
            </button>
          ))}
        </div>
      </div>
      <label className="st-field">
        <span>{d.date}</span>
        <input type="date" value={meta.date} max="2099-12-31" onChange={(e) => set({ date: e.target.value || dayKey(new Date()) })} />
      </label>
      {money && (
        <div className="st-docform__row">
          <label className="st-field">
            <span>{d.amount}</span>
            <input inputMode="decimal" value={amount} placeholder="0" onChange={(e) => (setAmount(e.target.value), setError(""))} />
          </label>
          <label className="st-field">
            <span>{d.payee}</span>
            <input value={meta.payee} maxLength={80} onChange={(e) => set({ payee: e.target.value })} />
          </label>
        </div>
      )}
      <label className="st-field">
        <span>{d.note}</span>
        <textarea rows={2} maxLength={400} value={meta.note} onChange={(e) => set({ note: e.target.value })} />
      </label>
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      <div className="st-reach">
        <button className="st-btn st-btn--ink" disabled={busy}>
          {busy ? d.saving : d.save}
        </button>
        <button type="button" className="st-btn" disabled={busy} onClick={onCancel}>
          {d.cancel}
        </button>
      </div>
    </form>
  );
}

function DocRows({ c, f, items, onChanged }: { c: StudioCopy; f: Fmt; items: StDoc[]; onChanged: (msg: string) => void }) {
  const d = c.help.docs;
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  async function remove(doc: StDoc) {
    if (!window.confirm(d.confirmRemove)) return;
    const r = await removeDoc(doc.id);
    onChanged(r.ok ? d.removed : d.failedSave);
  }
  return (
    <ul className="st-card st-docs">
      {items.map((doc) =>
        editing === doc.id ? (
          <li key={doc.id} className="st-docs__edit">
            <DocForm c={c} doc={doc} onCancel={() => setEditing(null)} onSaved={(msg) => (setEditing(null), onChanged(msg))} />
          </li>
        ) : (
          <li key={doc.id} className={open === doc.id ? "is-open" : ""}>
            <button type="button" className="st-doc" aria-expanded={open === doc.id} onClick={() => setOpen(open === doc.id ? null : doc.id)}>
              <Icon d={DOC_ICON[doc.kind]} />
              <span className="st-doc__main">
                <b>
                  <bdi>{doc.title}</bdi>
                </b>
                <small>
                  {[d.cats[doc.category], f.date(doc.date)].join(" · ")}
                  {doc.payee && (
                    <>
                      {" · "}
                      <bdi>{doc.payee}</bdi>
                    </>
                  )}
                </small>
              </span>
              {doc.amount != null && <strong className="st-doc__amount">{shekels(doc.amount)}</strong>}
            </button>
            {open === doc.id && (
              <div className="st-doc__more">
                {doc.note && (
                  <p className="st-pre">
                    <bdi>{doc.note}</bdi>
                  </p>
                )}
                <p className="st-muted st-doc__file">
                  <bdi>{doc.fileName}</bdi> · {docSize(doc.size)}
                </p>
                <div className="st-reach">
                  <a className="st-btn st-btn--ink" href={doc.link} target="_blank" rel="noreferrer">
                    {d.open}
                  </a>
                  <button type="button" className="st-btn" onClick={() => setEditing(doc.id)}>
                    {d.edit}
                  </button>
                  <button type="button" className="st-btn st-btn--quiet" onClick={() => void remove(doc)}>
                    {d.remove}
                  </button>
                </div>
              </div>
            )}
          </li>
        ),
      )}
    </ul>
  );
}

/** Expenses by period, and the list for the accountant as a spreadsheet file (opens in Excel and Google Sheets). */
function Expenses({ c, items }: { c: StudioCopy; items: StDoc[] }) {
  const d = c.help.docs;
  const paid = items.filter((x) => MONEY_CATEGORIES.includes(x.category) && x.amount != null);
  if (!paid.length) return null;
  const today = dayKey(new Date());
  const month = today.slice(0, 7);
  const prev = addDays(`${month}-01`, -1).slice(0, 7);
  const sum = (pre: string) => paid.filter((x) => x.date.startsWith(pre)).reduce((n, x) => n + (x.amount ?? 0), 0);
  function download() {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = [d.date, d.title, d.category, d.payee, d.amount, d.note, d.chosen];
    const rows = [...paid].sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.date, x.title, d.cats[x.category], x.payee, x.amount ?? "", x.note, x.fileName]);
    // The byte-order mark lets Excel read the Hebrew correctly.
    const csv = "\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `reset-pilates-expenses-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
  }
  return (
    <section className="st-sec">
      <h2 className="st-h2">{d.spent}</h2>
      <div className="st-stats st-stats--3">
        {(
          [
            [shekels(Math.round(sum(month) * 100) / 100), d.thisMonth],
            [shekels(Math.round(sum(prev) * 100) / 100), d.lastMonth],
            [shekels(Math.round(sum(today.slice(0, 4)) * 100) / 100), d.thisYear],
          ] as [string, string][]
        ).map(([n, label]) => (
          <div key={label} className="st-card st-stat">
            <Num v={n} />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <button type="button" className="st-btn st-btn--block" onClick={download}>
        {d.export}
      </button>
      <p className="st-muted st-sec__note">{d.exportNote}</p>
    </section>
  );
}

type WikiSection = "docs" | "routines" | "rules" | "howto";
type DocFilter = "all" | DocCategory;

function Wiki({ c, f, other, onSignOut, say, g, reloadGoogle, connect }: { c: StudioCopy; f: Fmt; other: { to: string; label: string }; onSignOut: () => void; say: (msg: string) => void; g: StudioGoogle | null; reloadGoogle: () => Promise<void>; connect: () => void }) {
  const { t } = useI18n();
  const [sec, setSec] = useState<WikiSection>("docs");
  const [q, setQ] = useState("");
  const [docs, setDocs] = useState<StudioDocs | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [cat, setCat] = useState<DocFilter>("all");

  const reload = useCallback(async () => {
    const r = await loadDocs();
    if (r.ok) return setDocs(r), setFailed(false);
    setFailed(true);
  }, []);
  useEffect(() => void reload(), [reload]);
  const changed = (msg: string) => (say(msg), setAdding(false), void reload());

  // The studio terms customers accept are the studio's rules: same wording as the website, never a second copy.
  const rules = useMemo<WikiArticle[]>(() => t.terms.sections.map((x, i) => ({ id: `rule${i}`, q: x.h, a: x.items.map((line) => `• ${line}`) })), [t]);
  const groups: Record<Exclude<WikiSection, "docs">, WikiArticle[]> = { routines: c.help.routines, rules, howto: c.help.wiki };
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const found = searching ? [...groups.routines, ...groups.howto, ...groups.rules].filter((w) => words.every((x) => `${w.q} ${w.a.join(" ")}`.toLowerCase().includes(x))) : [];
  const items = docs?.items ?? [];
  const foundDocs = searching ? items.filter((x) => words.every((w) => docText(c, x).includes(w))) : [];
  const count = (k: DocFilter) => (k === "all" ? items.length : items.filter((x) => x.category === k).length);
  const shown = cat === "all" ? items : items.filter((x) => x.category === cat);
  const d = c.help.docs;

  return (
    <>
      <h1 className="st-h1">{c.help.title}</h1>
      <p className="st-muted">{c.help.lede}</p>
      <input className="st-search" type="search" placeholder={c.help.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={c.help.search} />

      {searching ? (
        <>
          {foundDocs.length > 0 && (
            <section className="st-sec">
              <h2 className="st-h2">{d.found}</h2>
              <DocRows c={c} f={f} items={foundDocs} onChanged={changed} />
            </section>
          )}
          {found.length > 0 && <Articles items={found} forceOpen />}
          {found.length === 0 && foundDocs.length === 0 && <Empty>{c.help.empty}</Empty>}
        </>
      ) : (
        <>
          <Chips value={sec} onPick={setSec} options={[["docs", c.help.sections.docs, items.length || undefined], ["routines", c.help.sections.routines], ["rules", c.help.sections.rules], ["howto", c.help.sections.howto]]} />
          {sec !== "docs" ? (
            <>
              {sec === "rules" && <p className="st-muted st-sec__note">{c.help.rulesNote}</p>}
              <Articles key={sec} items={groups[sec]} />
            </>
          ) : failed ? (
            <Empty>{d.failed}</Empty>
          ) : !docs ? (
            <Empty>{c.common.loading}</Empty>
          ) : !docs.connected ? (
            <p className="st-card st-note">{d.off}</p>
          ) : (
            <>
              {adding ? (
                <DocForm c={c} onCancel={() => setAdding(false)} onSaved={changed} />
              ) : (
                <button type="button" className="st-btn st-btn--ink st-btn--block st-add" onClick={() => setAdding(true)}>
                  + {d.add}
                </button>
              )}
              {items.length === 0 ? (
                <Empty>{d.empty}</Empty>
              ) : (
                <>
                  <Chips value={cat} onPick={setCat} options={(["all", ...DOC_CATEGORIES] as DocFilter[]).filter((k) => k === "all" || count(k) > 0).map((k) => [k, d.cats[k], count(k)] as [DocFilter, string, number])} />
                  {shown.length === 0 ? <Empty>{d.none}</Empty> : <DocRows c={c} f={f} items={shown} onChanged={changed} />}
                  {docs.capped && <p className="st-muted st-foot">{d.capped}</p>}
                  <Expenses c={c} items={items} />
                </>
              )}
            </>
          )}
        </>
      )}

      {!searching && <GoogleCard c={c} f={f} g={g} reload={reloadGoogle} connect={connect} say={say} />}

      <div className="st-reach st-help__foot">
        <Link className="st-btn" to={other.to}>
          {other.label}
        </Link>
        <button type="button" className="st-btn" onClick={onSignOut}>
          {c.common.signOut}
        </button>
      </div>
    </>
  );
}

// ---------- the hub ----------

export default function Studio() {
  const { lang } = useI18n();
  const c = studioCopy[lang];
  const nav = useNavigate();
  const params = useParams();
  const tab: TabId = TABS.includes(params.tab as TabId) ? (params.tab as TabId) : "today";
  const personId = tab === "members" && /^rec[A-Za-z0-9]{14}$/.test(params.id ?? "") ? params.id! : "";
  const [signedIn, setSignedIn] = useState(hasPass);
  const [data, setData] = useState<StudioData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [g, setG] = useState<StudioGoogle | null>(null);
  const [mailing, setMailing] = useState<MailOpen | null>(null);
  const [, tick] = useState(0);
  const f = useFmt(c, lang, data?.today ?? dayKey(new Date()));
  const go = useCallback((t: TabId) => (nav(`/${lang}/studio${t === "today" ? "" : `/${t}`}`), window.scrollTo(0, 0)), [nav, lang]);

  const reloadGoogle = useCallback(async () => {
    const r = await loadGoogle();
    if (r.ok) setG(r);
  }, []);
  const refresh = useCallback(async () => {
    setState((s) => (s === "ready" ? s : "loading"));
    setBusy(true);
    void reloadGoogle(); // Google answers on its own: a slow inbox never holds up the studio data
    const r = await loadStudio();
    setBusy(false);
    if (r.ok) return setData(r), setState("ready");
    if (r.error === "auth") return forgetPass(), setSignedIn(false);
    setState((s) => (s === "ready" ? s : "failed"));
  }, [reloadGoogle]);
  const connect = useCallback(async () => {
    const r = await googleStart(lang);
    if (r.ok && r.url) window.location.assign(r.url);
    else setToast(c.common.notSaved);
  }, [lang, c]);
  // Back from Google's screen: say how it went, then drop the ?google= from the address.
  useEffect(() => {
    const back = new URLSearchParams(window.location.search).get("google");
    if (!back) return;
    setToast(c.google.back[back] ?? "");
    nav(window.location.pathname, { replace: true });
  }, [c, nav]);

  useEffect(() => {
    document.title = `${c.title} · ${siteConfig.brand.name}`;
  }, [c]);
  useEffect(() => {
    if (!signedIn) return;
    void refresh();
    const again = () => document.visibilityState === "visible" && void refresh();
    const timer = setInterval(again, 120_000); // a fresh look every two minutes while the page is open
    const clock = setInterval(() => tick((n) => n + 1), 30_000);
    document.addEventListener("visibilitychange", again);
    return () => (clearInterval(timer), clearInterval(clock), document.removeEventListener("visibilitychange", again));
  }, [signedIn, refresh]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Show the change at once; if Airtable did not take it, put back that one row and nothing else.
  const act = useCallback<ScreenProps["act"]>(
    (a, set) => {
      setData((d) => (d ? set(false)(d) : d));
      void sendAction(a).then((r) => {
        if (!r.ok) setData((d) => (d ? set(true)(d) : d));
        else if (r.status) setData((d) => (d ? set(false, r.status)(d) : d));
        setToast(r.ok ? c.common.saved : c.common.notSaved);
      });
    },
    [c],
  );
  const who = useCallback((id: string) => `/${lang}/studio/members/${id}`, [lang]);
  const air = useCallback((table: keyof StudioData["tables"], id: string) => (data ? `https://airtable.com/${data.base}/${data.tables[table]}/${id}` : "#"), [data]);

  if (!signedIn) return <div className="st"><Gate c={c} onOpen={() => setSignedIn(true)} /></div>;

  const signOut = () => (forgetPass(), setSignedIn(false), setData(null));
  const mins = data ? Math.floor((Date.now() - Date.parse(data.at)) / 60000) : 0;
  const badge: Partial<Record<TabId, number>> = data ? { leads: data.leads.filter((l) => l.status === "New").length + data.waitlist.filter((w) => !w.contacted).length } : {};
  const here = `/studio${tab === "today" ? "" : `/${tab}`}${personId ? `/${personId}` : ""}`;
  const closeMail = (sent: boolean) => (setMailing(null), sent && void reloadGoogle());
  const props = data && { c, f, d: data, go, act, air, who, g, mail: setMailing, connect: () => void connect() };
  return (
    <div className="st">
      <nav className="st-nav" aria-label={c.sub}>
        <Link to={`/${lang}/studio`} className="st-nav__brand" onClick={() => window.scrollTo(0, 0)}>
          <img src={siteConfig.studioMedia.wordmark} alt="re:set pilates" />
          <span>{c.sub}</span>
        </Link>
        <div className="st-nav__tabs">
          {TABS.map((t) => (
            <button key={t} type="button" className={`st-tab${tab === t ? " is-on" : ""}`} aria-current={tab === t ? "page" : undefined} onClick={() => go(t)}>
              <Icon d={ICONS[t]} />
              <span>{c.tabs[t]}</span>
              {badge[t] ? <b>{badge[t]}</b> : null}
            </button>
          ))}
        </div>
        <div className="st-nav__foot">
          <Link className="st-link" to={`/${lang === "he" ? "en" : "he"}${here}`}>
            {lang === "he" ? "English" : "עברית"}
          </Link>
          <button type="button" className="st-link" onClick={signOut}>
            {c.common.signOut}
          </button>
        </div>
      </nav>

      <div className="st-body">
        <header className="st-top">
          <Link to={`/${lang}/studio`} className="st-top__logo">
            <img src={siteConfig.studioMedia.wordmark} alt="re:set pilates" />
          </Link>
          {data && <Search c={c} d={data} who={who} go={go} />}
          <span className="st-top__time">{data ? `${c.common.updated} ${mins < 1 ? c.common.justNow : c.common.minAgo(mins)}` : ""}</span>
          <button type="button" className="st-btn st-btn--sm" disabled={busy} onClick={() => void refresh()}>
            {busy ? c.common.refreshing : c.common.refresh}
          </button>
          <Link className="st-top__lang" to={`/${lang === "he" ? "en" : "he"}${here}`}>
            {lang === "he" ? "EN" : "עב"}
          </Link>
        </header>
        <main className="st-main">
          {tab === "help" ? (
            <Wiki c={c} f={f} say={setToast} other={{ to: `/${lang === "he" ? "en" : "he"}${here}`, label: lang === "he" ? "English" : "עברית" }} onSignOut={signOut} g={g} reloadGoogle={reloadGoogle} connect={() => void connect()} />
          ) : !props ? (
            <Empty>{state === "failed" ? c.common.failed : c.common.loading}</Empty>
          ) : personId ? (
            <Profile key={personId} c={c} f={f} id={personId} air={air} back={`/${lang}/studio/members`} stamp={props.d.at} g={g} mail={setMailing} />
          ) : tab === "money" ? (
            <Money {...props} />
          ) : tab === "leads" ? (
            <Leads {...props} />
          ) : tab === "schedule" ? (
            <Schedule {...props} />
          ) : tab === "members" ? (
            <Members {...props} />
          ) : tab === "marketing" ? (
            <Marketing {...props} />
          ) : (
            <Today {...props} />
          )}
        </main>
      </div>
      {mailing && <MailSheet c={c} f={f} open={mailing} account={g?.email ?? ""} onClose={closeMail} say={setToast} />}
      {toast && (
        <p className="st-toast" role="status">
          {toast}
        </p>
      )}
    </div>
  );
}
