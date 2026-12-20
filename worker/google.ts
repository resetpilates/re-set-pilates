// The Studio hub's Google connection: the studio's own Google account (Gmail, Calendar, Drive), signed in once
// by Orit from the Wiki screen. Nothing here runs until the two Google secrets are set (see LAUNCH-CHECKLIST.md).
//
//   Gmail     read the inbox and the emails with one customer; reply or write from the hub (sent from her account)
//   Calendar  her own events show on Today and Classes; the studio's classes, with who is booked, are written into
//             her calendar and kept up to date (every 30 minutes from the cron trigger, or "sync now")
//   Drive     every document uploaded to the hub is also copied into "re:set studio documents" in her Drive,
//             one folder per kind (expenses, invoices…). Only files the hub made are visible to it (drive.file).
//
// The refresh token is kept encrypted in the documents bucket (system/google.json), never in the browser.
import { DOC_CATEGORIES, type DocCategory, type GEvent, type GMailMessage, type GMailThread } from "../src/lib/studioTypes";
import { bucketOf, DOC_ID, PREFIX } from "./docs";

declare global {
  interface Env {
    GOOGLE_CLIENT_ID?: string; // OAuth client (Web application) from Google Cloud
    GOOGLE_CLIENT_SECRET?: string; // its secret. Also the key the stored refresh token is encrypted with.
  }
}

const TZ = "Asia/Jerusalem";
const STATE = "system/google.json";
const MARK = "system/drive/"; // system/drive/<doc id> → the Drive file id of its copy
export const SCOPE = {
  mail: ["https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/gmail.send"],
  calendar: ["https://www.googleapis.com/auth/calendar.events"],
  drive: ["https://www.googleapis.com/auth/drive.file"],
};
const SCOPES = ["openid", "email", ...SCOPE.mail, ...SCOPE.calendar, ...SCOPE.drive];
const FOLDER = "re:set studio documents";
const SUBFOLDER: Record<DocCategory, string> = {
  expense: "Expenses · הוצאות",
  invoice: "Invoices · חשבוניות",
  tax: "Tax · מסים",
  health: "Health · בריאות",
  contract: "Contracts · חוזים",
  other: "Other · אחר",
};
/** Calendar writes per run. A first sync of two busy weeks finishes over the next runs, well inside the Worker's limits. */
const WRITES_PER_RUN = 25;

export class GoogleError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`Google ${status}`);
  }
}
/** Google no longer accepts the saved sign-in (password changed, access removed): Orit connects again. */
export class Reconnect extends Error {}

export interface Stored {
  email: string;
  token: string; // the refresh token, encrypted
  scopes: string[];
  connected: string; // ISO
  root?: string; // Drive folder ids
  folders?: Partial<Record<DocCategory, string>>;
  calendar?: Record<string, { h: string; start: string }>; // class record id → what was last written
  calendarAt?: string; // last completed sync
}

export const googleConfigured = (env: Env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && bucketOf(env));

// ---------- stored sign-in ----------

const enc = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
async function aes(env: Env) {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(`reset-studio-google:${env.GOOGLE_CLIENT_SECRET}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(env: Env, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(env), enc.encode(text)));
  return `${b64(iv)}.${b64(ct)}`;
}
async function unseal(env: Env, sealed: string) {
  const [iv, ct] = sealed.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aes(env), unb64(ct)));
}

export async function readStored(env: Env): Promise<Stored | null> {
  const obj = await bucketOf(env)?.get(STATE);
  if (!obj) return null;
  try {
    return (await obj.json()) as Stored;
  } catch {
    return null;
  }
}
export async function writeStored(env: Env, s: Stored) {
  await bucketOf(env)!.put(STATE, JSON.stringify(s), { httpMetadata: { contentType: "application/json" } });
}
const has = (s: Stored | null, part: keyof typeof SCOPE) => Boolean(s && SCOPE[part].every((x) => s.scopes.includes(x)));
export const parts = (s: Stored | null) => ({ mail: has(s, "mail"), calendar: has(s, "calendar"), drive: has(s, "drive") });

// ---------- OAuth ----------

export const redirectUri = (origin: string) => `${origin}/api/studio/google/callback`;

export function authUrl(env: Env, origin: string, state: string) {
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent", // always hands back a refresh token, also when connecting again
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** The code Google sent back → a stored, encrypted sign-in. */
export async function finishAuth(env: Env, origin: string, code: string): Promise<Stored> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(origin), grant_type: "authorization_code" }),
  });
  if (!r.ok) throw new GoogleError(r.status, await r.text());
  const t = (await r.json()) as { access_token: string; refresh_token?: string; expires_in: number; scope?: string; id_token?: string };
  if (!t.refresh_token) throw new GoogleError(400, "no refresh token");
  // The id token comes straight from Google over TLS in answer to our own request, so its payload can be read as is.
  let email = "";
  try {
    email = String(JSON.parse(atob((t.id_token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? "");
  } catch {
    /* the email is only shown to Orit */
  }
  const old = await readStored(env);
  const stored: Stored = {
    email,
    token: await seal(env, t.refresh_token),
    scopes: (t.scope ?? "").split(" ").filter(Boolean),
    connected: new Date().toISOString(),
    // The same account again keeps its Drive folders and the calendar it was already writing to.
    ...(old && old.email === email ? { root: old.root, folders: old.folders, calendar: old.calendar, calendarAt: old.calendarAt } : {}),
  };
  await writeStored(env, stored);
  cache = { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000, of: stored.token };
  return stored;
}

export async function disconnect(env: Env) {
  const s = await readStored(env);
  if (s) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(await unseal(env, s.token))}`, { method: "POST" });
    } catch {
      /* forgetting it here is what matters */
    }
  }
  await bucketOf(env)?.delete(STATE);
  cache = null;
}

let cache: { token: string; exp: number; of: string } | null = null;
async function accessToken(env: Env, s: Stored): Promise<string> {
  if (cache && cache.of === s.token && cache.exp > Date.now()) return cache.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: await unseal(env, s.token), client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, grant_type: "refresh_token" }),
  });
  const text = await r.text();
  if (r.status === 400 && text.includes("invalid_grant")) throw new Reconnect();
  if (!r.ok) throw new GoogleError(r.status, text);
  const t = JSON.parse(text) as { access_token: string; expires_in: number };
  cache = { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000, of: s.token };
  return t.access_token;
}

/** One call to a Google API as the studio's account. `null` for 404/410 when `missing` is allowed. */
async function api<T>(env: Env, s: Stored, url: string, init: RequestInit = {}, missing = false): Promise<T | null> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await accessToken(env, s)}`, ...(init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...init.headers } });
  if (missing && (r.status === 404 || r.status === 410)) return null;
  if (r.status === 401) {
    cache = null;
    throw new Reconnect();
  }
  if (!r.ok) throw new GoogleError(r.status, (await r.text()).slice(0, 500));
  return r.status === 204 ? (null as T) : ((await r.json()) as T);
}

// ---------- Gmail ----------

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
interface GmMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmPart;
}
interface GmPart {
  mimeType?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string };
  parts?: GmPart[];
}
const header = (m: GmMessage, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k: string) => ENTITIES[k]).replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
/** `"Dana Cohen" <dana@x.com>` → name and address. */
export function person(from: string): { name: string; email: string } {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const email = (m ? m[2] : from).trim().toLowerCase();
  return { name: (m?.[1] ?? "").trim() || email, email };
}
export const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

const META = "format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date";
function toThread(t: { id: string; messages?: GmMessage[] }, me: string): GMailThread | null {
  const msgs = t.messages ?? [];
  const last = msgs.at(-1);
  if (!last) return null;
  const firstOther = msgs.find((m) => !(m.labelIds ?? []).includes("SENT")) ?? last;
  const who = person(header(firstOther, (firstOther.labelIds ?? []).includes("SENT") ? "To" : "From"));
  return {
    id: t.id,
    name: who.name,
    email: who.email === me ? "" : who.email,
    subject: header(msgs[0], "Subject"),
    snippet: unescape(last.snippet ?? ""),
    when: new Date(Number(last.internalDate ?? 0)).toISOString(),
    count: msgs.length,
    unread: msgs.some((m) => (m.labelIds ?? []).includes("UNREAD")),
    mine: (last.labelIds ?? []).includes("SENT"),
  };
}
async function threads(env: Env, s: Stored, q: string, max: number): Promise<GMailThread[]> {
  const list = await api<{ threads?: { id: string }[] }>(env, s, `${GMAIL}/threads?${new URLSearchParams({ q, maxResults: String(max) })}`);
  const full = await Promise.all((list?.threads ?? []).map((t) => api<{ id: string; messages?: GmMessage[] }>(env, s, `${GMAIL}/threads/${t.id}?${META}`)));
  return full.map((t) => t && toThread(t, s.email)).filter((t): t is GMailThread => Boolean(t));
}

/** Conversations in the main inbox from the last two weeks whose latest email is not hers: they wait for a reply. */
export async function inbox(env: Env, s: Stored): Promise<GMailThread[]> {
  return (await threads(env, s, "in:inbox category:primary newer_than:14d", 15)).filter((t) => !t.mine);
}

/** Every conversation with one person, newest first. */
export async function withPerson(env: Env, s: Stored, email: string): Promise<GMailThread[]> {
  if (!EMAIL.test(email)) return [];
  return threads(env, s, `from:${email} OR to:${email}`, 10);
}

const fromB64url = (data: string) => new TextDecoder().decode(unb64(data.replace(/-/g, "+").replace(/_/g, "/")));
function bodyText(p: GmPart | undefined): string {
  if (!p) return "";
  const walk = (x: GmPart, type: string): string => (x.mimeType === type && x.body?.data ? fromB64url(x.body.data) : (x.parts ?? []).map((y) => walk(y, type)).find(Boolean) ?? "");
  const plain = walk(p, "text/plain");
  if (plain) return plain;
  const html = walk(p, "text/html");
  return unescape(html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n").replace(/<[^>]+>/g, ""));
}
/** The new part of an email: the quoted earlier messages under "On … wrote:" are left out. */
export function newPart(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  const cut = lines.findIndex((l) => /^\s*(On\b.*wrote:|.*כתב\/ה:|.*כתב:|בתאריך .*:|-{2,}\s*Original Message|From: .+)\s*$/.test(l) || /^>/.test(l));
  return (cut > 0 ? lines.slice(0, cut) : lines).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 6000);
}

export async function thread(env: Env, s: Stored, id: string): Promise<{ subject: string; messages: GMailMessage[] } | null> {
  if (!/^[0-9a-f]{6,24}$/i.test(id)) return null;
  const t = await api<{ messages?: GmMessage[] }>(env, s, `${GMAIL}/threads/${id}?format=full`, {}, true);
  if (!t) return null;
  const msgs = t.messages ?? [];
  return {
    subject: msgs[0] ? header(msgs[0], "Subject") : "",
    messages: msgs.map((m) => {
      const from = person(header(m, "From"));
      return { from: from.name, email: from.email, to: header(m, "To"), when: new Date(Number(m.internalDate ?? 0)).toISOString(), text: newPart(bodyText(m.payload)) || unescape(m.snippet ?? ""), mine: (m.labelIds ?? []).includes("SENT") };
    }),
  };
}

const mimeWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(enc.encode(s))}?=`);
const b64url = (bytes: Uint8Array) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** An email from her account: a reply in an existing conversation (threadId) or a new one. */
export async function send(env: Env, s: Stored, m: { to: string; subject: string; text: string; threadId?: string }): Promise<boolean> {
  let { to, subject } = m;
  const head: string[] = [];
  if (m.threadId) {
    const t = await api<{ messages?: GmMessage[] }>(env, s, `${GMAIL}/threads/${m.threadId}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Message-ID&metadataHeaders=References`, {}, true);
    const msgs = t?.messages ?? [];
    const last = msgs.at(-1);
    if (!last) return false;
    const theirs = [...msgs].reverse().find((x) => !(x.labelIds ?? []).includes("SENT"));
    to = to || (theirs ? person(header(theirs, "From")).email : "");
    const orig = header(msgs[0], "Subject");
    subject = subject || (/^re:/i.test(orig) ? orig : `Re: ${orig}`);
    const id = header(last, "Message-ID");
    if (id) head.push(`In-Reply-To: ${id}`, `References: ${[header(last, "References"), id].filter(Boolean).join(" ")}`);
  }
  if (!EMAIL.test(to) || !m.text.trim()) return false;
  const body = b64(enc.encode(m.text.replace(/\r?\n/g, "\r\n"))).replace(/.{76}/g, "$&\r\n");
  const raw = [`To: ${to}`, `Subject: ${mimeWord(subject.replace(/[\r\n]+/g, " ").slice(0, 200))}`, ...head, "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", body].join("\r\n");
  await api(env, s, `${GMAIL}/messages/send`, { method: "POST", body: JSON.stringify({ raw: b64url(enc.encode(raw)), ...(m.threadId ? { threadId: m.threadId } : {}) }) });
  return true;
}

// ---------- Calendar ----------

const CAL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
interface GcEvent {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
}

/** Her own events between two instants. The studio classes the hub wrote are left out: the hub shows those itself. */
export async function events(env: Env, s: Stored, from: string, to: string): Promise<GEvent[]> {
  const r = await api<{ items?: GcEvent[] }>(env, s, `${CAL}?${new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: "true", orderBy: "startTime", maxResults: "100", timeZone: TZ })}`);
  return (r?.items ?? [])
    .filter((e) => e.status !== "cancelled" && e.extendedProperties?.private?.reset !== "class")
    .map((e) => ({ id: e.id, title: e.summary ?? "", start: e.start?.dateTime ?? e.start?.date ?? "", end: e.end?.dateTime ?? e.end?.date ?? "", allDay: !e.start?.dateTime, link: e.htmlLink ?? "" }));
}

/** One studio class as it should look in her calendar. */
export interface CalClass {
  id: string; // Classes record id
  title: string;
  start: string; // ISO instant
  end: string;
  details: string;
}
const hex = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
/** Calendar event ids allow only 0-9 and a-v: a fixed id per class lets every run find its own event again. */
export const eventId = async (classId: string) => `reset${(await hex(classId)).slice(0, 26)}`;

/**
 * Brings her calendar in line with the studio's classes from now on: new and changed classes are written, cancelled
 * ones removed. Only what changed since the last run is sent, at most WRITES_PER_RUN at a time; the rest follows.
 */
export async function syncClasses(env: Env, s: Stored, classes: CalClass[], now = new Date()): Promise<{ written: number; left: number }> {
  const seen = { ...(s.calendar ?? {}) };
  let written = 0;
  let left = 0;
  const write = async (fn: () => Promise<void>) => (written < WRITES_PER_RUN ? (await fn(), written++, true) : (left++, false));
  for (const c of classes) {
    const h = (await hex(JSON.stringify([c.title, c.start, c.end, c.details]))).slice(0, 16);
    if (seen[c.id]?.h === h) continue;
    const id = await eventId(c.id);
    const body = JSON.stringify({
      id,
      summary: c.title,
      description: c.details,
      start: { dateTime: c.start, timeZone: TZ },
      end: { dateTime: c.end, timeZone: TZ },
      status: "confirmed",
      colorId: "4", // flamingo, the closest to the studio's blush
      transparency: "opaque",
      reminders: { useDefault: false, overrides: [] }, // she teaches these: no ping for each one
      extendedProperties: { private: { reset: "class", classId: c.id } },
    });
    const done = await write(async () => {
      const put = await api(env, s, `${CAL}/${id}`, { method: "PUT", body }, true);
      if (put === null) await api(env, s, CAL, { method: "POST", body });
    });
    if (done) seen[c.id] = { h, start: c.start };
  }
  const wanted = new Set(classes.map((c) => c.id));
  for (const [classId, was] of Object.entries(seen)) {
    if (wanted.has(classId)) continue;
    // A class that has already started stays in her calendar as a record; a future one that is gone was cancelled.
    if (Date.parse(was.start) <= now.getTime()) {
      delete seen[classId];
      continue;
    }
    const done = await write(async () => void (await api(env, s, `${CAL}/${await eventId(classId)}`, { method: "DELETE" }, true)));
    if (done) delete seen[classId];
  }
  const fresh = (await readStored(env)) ?? s;
  if (fresh.token === s.token) await writeStored(env, { ...fresh, calendar: seen, ...(left === 0 ? { calendarAt: now.toISOString() } : {}) });
  return { written, left };
}

// ---------- Drive ----------

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const FOLDER_TYPE = "application/vnd.google-apps.folder";

async function folder(env: Env, s: Stored, cat: DocCategory): Promise<string> {
  const alive = async (id?: string) => Boolean(id && (await api<{ trashed?: boolean }>(env, s, `${DRIVE}/${id}?fields=trashed`, {}, true).then((f) => f && !f.trashed)));
  const make = async (name: string, parent?: string) => (await api<{ id: string }>(env, s, `${DRIVE}?fields=id`, { method: "POST", body: JSON.stringify({ name, mimeType: FOLDER_TYPE, ...(parent ? { parents: [parent] } : {}) }) }))!.id;
  const fresh = (await readStored(env)) ?? s;
  let { root, folders = {} } = fresh;
  if (!(await alive(root))) (root = await make(FOLDER)), (folders = {});
  let sub = folders[cat];
  if (!(await alive(sub))) sub = await make(SUBFOLDER[cat], root);
  await writeStored(env, { ...((await readStored(env)) ?? fresh), root, folders: { ...folders, [cat]: sub } });
  return sub!;
}

/** Copies one hub document into her Drive (once). Returns false when there was nothing to copy. */
export async function copyDoc(env: Env, s: Stored, id: string): Promise<boolean> {
  const bucket = bucketOf(env);
  if (!bucket || !has(s, "drive") || !DOC_ID.test(id) || (await bucket.head(MARK + id))) return false;
  const obj = await bucket.get(PREFIX + id);
  if (!obj) return false;
  const m = obj.customMetadata ?? {};
  const cat = (DOC_CATEGORIES as readonly string[]).includes(m.category) ? (m.category as DocCategory) : "other";
  const parent = await folder(env, s, cat);
  const ext = (m.fileName ?? "").match(/\.[a-z0-9]{1,5}$/i)?.[0] ?? "";
  const name = `${m.date ? `${m.date} ` : ""}${m.title || "document"}${ext}`.replace(/[\\/]/g, "-");
  const description = [m.payee, m.amount ? `₪${m.amount}` : "", m.note].filter(Boolean).join(" · ");
  const type = obj.httpMetadata?.contentType ?? "application/octet-stream";
  // Resumable upload: one request names the file, the second sends it (works for every size the hub accepts).
  const start = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(env, s)}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(obj.size) },
    body: JSON.stringify({ name, parents: [parent], description }),
  });
  const at = start.headers.get("Location");
  if (!start.ok || !at) throw new GoogleError(start.status, await start.text());
  const put = await fetch(at, { method: "PUT", headers: { "Content-Type": type }, body: await obj.arrayBuffer() });
  if (!put.ok) throw new GoogleError(put.status, await put.text());
  const file = (await put.json()) as { id: string };
  await bucket.put(MARK + id, file.id);
  return true;
}

/** How many hub documents have a copy in Drive. */
export async function driveCount(env: Env): Promise<{ copied: number; total: number; missing: string[] }> {
  const bucket = bucketOf(env);
  if (!bucket) return { copied: 0, total: 0, missing: [] };
  const keys = async (prefix: string) => {
    const out: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await bucket.list({ prefix, cursor, limit: 1000 });
      out.push(...page.objects.map((o) => o.key.slice(prefix.length)));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor && out.length < 5000);
    return out;
  };
  const [docs, marks] = await Promise.all([keys(PREFIX), keys(MARK)]);
  const done = new Set(marks);
  const missing = docs.filter((id) => !done.has(id));
  return { copied: docs.length - missing.length, total: docs.length, missing };
}

/** Copies the next few documents that are not in Drive yet; the hub calls it again until none are left. */
export async function driveCatchUp(env: Env, s: Stored, max = 5) {
  const { missing } = await driveCount(env);
  for (const id of missing.slice(0, max)) await copyDoc(env, s, id);
  return driveCount(env);
}

/** A document removed from the hub keeps its copy in Drive; only the note that it was copied goes. */
export const forgetCopy = (env: Env, id: string) => bucketOf(env)?.delete(MARK + id);
