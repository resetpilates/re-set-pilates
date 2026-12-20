// The Studio hub's Google connection (worker/google.ts) against stand-ins for Google and the R2 bucket: `bun test worker/`.
import { afterEach, beforeEach, expect, test } from "bun:test";
import worker from "./index";
import { eventId, newPart, person, readStored, syncClasses, type CalClass, type Stored } from "./google";
import { issuePass } from "./studio";
import type { StudioGoogle } from "../src/lib/studioTypes";

const PASSCODE = "reformer-studio-11";
const ORIGIN = "https://resetpilates.org";
const REFRESH = "1//refresh-token-secret";
type Obj = { body: Uint8Array; httpMetadata: { contentType?: string }; customMetadata: Record<string, string>; uploaded: Date };
let store: Map<string, Obj>;
let calls: { method: string; url: string; body: string; headers: Headers }[];
let google: (method: string, url: URL, body: string) => Response | undefined;
const realFetch = globalThis.fetch;

const asBytes = (v: unknown) => (typeof v === "string" ? new TextEncoder().encode(v) : new Uint8Array(v as ArrayBuffer));
const fakeBucket = () => ({
  async put(key: string, value: ArrayBuffer | string, o: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> } = {}) {
    store.set(key, { body: asBytes(value), httpMetadata: o.httpMetadata ?? {}, customMetadata: o.customMetadata ?? {}, uploaded: new Date() });
  },
  async head(key: string) {
    return store.has(key) ? { key } : null;
  },
  async get(key: string) {
    const o = store.get(key);
    if (!o) return null;
    return { key, size: o.body.length, uploaded: o.uploaded, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata, body: new Response(o.body).body, arrayBuffer: async () => o.body.slice().buffer, json: async () => JSON.parse(new TextDecoder().decode(o.body)) };
  },
  async delete(key: string) {
    store.delete(key);
  },
  async list(o: { prefix: string }) {
    return { objects: [...store].filter(([k]) => k.startsWith(o.prefix)).map(([key, v]) => ({ key, size: v.body.length, uploaded: v.uploaded, httpMetadata: v.httpMetadata, customMetadata: v.customMetadata })), truncated: false };
  },
});

const env = (keys = true) =>
  ({ AIRTABLE_TOKEN: "t", AIRTABLE_BASE: "appX", STUDIO_PASSCODE: PASSCODE, FORM_LIMIT: { limit: async () => ({ success: true }) }, DOCS: fakeBucket(), ...(keys ? { GOOGLE_CLIENT_ID: "client-1", GOOGLE_CLIENT_SECRET: "shh-secret" } : {}) }) as unknown as Env;
let waiting: Promise<unknown>[];
const call = async (path: string, init: RequestInit = {}, e = env(), pass = true) =>
  worker.fetch(new Request(`${ORIGIN}/api/studio/${path}`, { ...init, headers: { ...(pass ? { Authorization: `Bearer ${await issuePass(PASSCODE)}` } : {}), Origin: ORIGIN, ...(init.headers ?? {}) } }) as never, e, { waitUntil: (p: Promise<unknown>) => waiting.push(p) } as never);
const status = async (e: Env) => (await (await call("google", {}, e)).json()) as StudioGoogle;
const json = (v: unknown, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { "Content-Type": "application/json" } });
const idToken = (email: string) => `x.${btoa(JSON.stringify({ email })).replace(/=+$/, "")}.y`;
const ALL = "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file";

/** Signs in through the real routes: start → Google's page (skipped) → callback with a code. */
async function connect(e: Env, scope = ALL) {
  const start = (await (await call("google/start?lang=he", { method: "POST" }, e)).json()) as { url: string };
  const state = new URL(start.url).searchParams.get("state")!;
  google = (m, u) => (u.href === "https://oauth2.googleapis.com/token" ? json({ access_token: "acc-1", refresh_token: REFRESH, expires_in: 3600, scope, id_token: idToken("resetpilates11@gmail.com") }) : undefined);
  return call(`google/callback?state=${encodeURIComponent(state)}&code=abc`, {}, e, false);
}

beforeEach(() => {
  store = new Map();
  calls = [];
  waiting = [];
  google = () => undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? init.body : init.body instanceof URLSearchParams ? init.body.toString() : init.body ? "<bytes>" : "";
    calls.push({ method, url: url.href, body, headers: new Headers(init.headers) });
    return google(method, url, body) ?? new Response("not stubbed", { status: 500 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("without the Google keys the hub says it isn't set up and refuses to start", async () => {
  const e = env(false);
  expect(await status(e)).toMatchObject({ ok: true, configured: false, connected: false });
  expect((await call("google/start", { method: "POST" }, e)).status).toBe(503);
  const health = await (await worker.fetch(new Request(`${ORIGIN}/api/health`) as never, e, {} as never)).json();
  expect(health.google).toBe(false);
});

test("connecting: Google's page asks for Gmail, Calendar and Drive; the sign-in is stored encrypted", async () => {
  const e = env();
  const start = (await (await call("google/start?lang=en", { method: "POST" }, e)).json()) as { url: string };
  const u = new URL(start.url);
  expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
  expect(u.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/studio/google/callback`);
  expect(u.searchParams.get("access_type")).toBe("offline");
  expect(u.searchParams.get("scope")).toContain("gmail.send");
  expect(u.searchParams.get("scope")).toContain("calendar.events");
  expect(u.searchParams.get("scope")).toContain("drive.file");

  // A made-up state is turned away; a real one comes back to the wiki with "connected".
  const forged = await call("google/callback?state=he.9999999999999.abc&code=x", {}, e, false);
  expect(forged.headers.get("Location")).toBe(`${ORIGIN}/he/studio/help?google=failed`);
  const back = await connect(e);
  expect(back.status).toBe(303);
  expect(back.headers.get("Location")).toBe(`${ORIGIN}/he/studio/help?google=connected`);
  const raw = new TextDecoder().decode(store.get("system/google.json")!.body);
  expect(raw).not.toContain(REFRESH);
  expect((await readStored(e))!.email).toBe("resetpilates11@gmail.com");

  // Pressing Cancel on Google's page.
  const s2 = new URL(((await (await call("google/start?lang=he", { method: "POST" }, e)).json()) as { url: string }).url).searchParams.get("state")!;
  expect((await call(`google/callback?state=${encodeURIComponent(s2)}&error=access_denied`, {}, e, false)).headers.get("Location")).toBe(`${ORIGIN}/he/studio/help?google=denied`);
});

test("Today: emails whose last word is hers are left out; the studio's own class events are not shown twice", async () => {
  const e = env();
  await connect(e);
  const meta = (id: string, from: string, labels: string[], subject = "שאלה על מנוי") => ({ id, threadId: id, labelIds: labels, snippet: "היי, רציתי לשאול &#39;מה&#39;", internalDate: "1766217600000", payload: { headers: [{ name: "From", value: from }, { name: "Subject", value: subject }] } });
  google = (m, u) => {
    if (u.pathname.endsWith("/threads")) return json({ threads: [{ id: "a1" }, { id: "b2" }] });
    if (u.pathname.endsWith("/threads/a1")) return json({ id: "a1", messages: [meta("m1", '"Dana Bodek" <Dana@Example.com>', ["INBOX", "UNREAD"])] });
    if (u.pathname.endsWith("/threads/b2")) return json({ id: "b2", messages: [meta("m2", "noa@example.com", ["INBOX"]), meta("m3", "resetpilates11@gmail.com", ["SENT"])] });
    if (u.pathname.endsWith("/calendars/primary/events"))
      return json({
        items: [
          { id: "e1", summary: "רואה חשבון", start: { dateTime: "2026-12-20T10:00:00+02:00" }, end: { dateTime: "2026-12-20T11:00:00+02:00" }, htmlLink: "https://calendar.google.com/e1" },
          { id: "e2", summary: "רפורמר · 3/6 · re:set", start: { dateTime: "2026-12-20T18:00:00+02:00" }, extendedProperties: { private: { reset: "class" } } },
          { id: "e3", summary: "חופש", start: { date: "2026-12-24" }, end: { date: "2026-12-25" } },
        ],
      });
  };
  const g = await status(e);
  expect(g).toMatchObject({ connected: true, email: "resetpilates11@gmail.com", parts: { mail: true, calendar: true, drive: true }, problem: "" });
  expect(g.inbox).toHaveLength(1);
  expect(g.inbox[0]).toMatchObject({ id: "a1", name: "Dana Bodek", email: "dana@example.com", unread: true, mine: false, snippet: "היי, רציתי לשאול 'מה'" });
  expect(g.events.map((x) => x.title)).toEqual(["רואה חשבון", "חופש"]);
  expect(g.events[1].allDay).toBe(true);
  // Every Google call carries the access token, never the refresh token.
  expect(calls.filter((c) => c.url.includes("googleapis.com/gmail")).every((c) => c.headers.get("Authorization") === "Bearer acc-1")).toBe(true);
});

test("a reply goes into the same conversation, to the customer, with Hebrew intact", async () => {
  const e = env();
  await connect(e);
  google = (m, u) => {
    if (u.pathname.endsWith("/threads/18c2f0a1b2c3d4e5"))
      return json({ messages: [{ id: "m1", labelIds: ["INBOX"], payload: { headers: [{ name: "From", value: "Dana <dana@example.com>" }, { name: "Subject", value: "שאלה על מנוי" }, { name: "Message-ID", value: "<m1@mail.gmail.com>" }] } }] });
    if (u.pathname.endsWith("/messages/send") && m === "POST") return json({ id: "sent1" });
  };
  const r = await call("mail/send", { method: "POST", body: JSON.stringify({ threadId: "18c2f0a1b2c3d4e5", text: "שלום דנה,\nכן, אפשר להקפיא מנוי." }) }, e);
  expect(r.status).toBe(200);
  const sent = JSON.parse(calls.find((c) => c.url.endsWith("/messages/send"))!.body) as { raw: string; threadId: string };
  expect(sent.threadId).toBe("18c2f0a1b2c3d4e5");
  const mime = atob(sent.raw.replace(/-/g, "+").replace(/_/g, "/"));
  expect(mime).toContain("To: dana@example.com");
  expect(mime).toContain("In-Reply-To: <m1@mail.gmail.com>");
  const subject = mime.match(/Subject: =\?UTF-8\?B\?([^?]+)\?=/)![1];
  expect(new TextDecoder().decode(Uint8Array.from(atob(subject), (ch) => ch.charCodeAt(0)))).toBe("Re: שאלה על מנוי");
  const body = mime.split("\r\n\r\n")[1].replace(/\r\n/g, "");
  expect(new TextDecoder().decode(Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0)))).toBe("שלום דנה,\r\nכן, אפשר להקפיא מנוי.");

  // A new email needs an address and a subject.
  expect((await call("mail/send", { method: "POST", body: JSON.stringify({ to: "not-an-email", subject: "x", text: "hi" }) }, e)).status).toBe(400);
  expect((await call("mail/send", { method: "POST", body: JSON.stringify({ to: "dana@example.com", subject: "", text: "hi" }) }, e)).status).toBe(400);
  // From another site: refused.
  expect((await call("mail/send", { method: "POST", body: "{}", headers: { Origin: "https://evil.example" } }, e)).status).toBe(403);
});

test("when Google stops accepting the sign-in, the hub asks Orit to connect again", async () => {
  const e = env();
  await connect(e);
  // Her password changed: the access token is refused and the saved sign-in no longer works.
  google = (m, u) => (u.href === "https://oauth2.googleapis.com/token" ? json({ error: "invalid_grant" }, 400) : u.hostname.endsWith("googleapis.com") ? new Response("", { status: 401 }) : undefined);
  const g = await status(e);
  expect(g).toMatchObject({ connected: true, problem: "reconnect", inbox: [], events: [] });
  const r = await call("mail/send", { method: "POST", body: JSON.stringify({ threadId: "18c2f0a1b2c3d4e5", text: "hi" }) }, e);
  expect(r.status).toBe(409);
  expect(await r.json()).toEqual({ ok: false, error: "reconnect" });
});

test("calendar: new classes are written once, unchanged ones are skipped, a cancelled future class is removed", async () => {
  const e = env();
  await connect(e);
  const s = (await readStored(e)) as Stored;
  const now = new Date("2026-12-20T08:00:00Z");
  const cls = (id: string, start: string, details = "רשומות:\n• דנה"): CalClass => ({ id, title: "רפורמר · 1/6 · re:set", start, end: new Date(Date.parse(start) + 50 * 60e3).toISOString(), details });
  const events = new Map<string, string>();
  google = (m, u, body) => {
    const id = u.pathname.split("/").at(-1)!;
    if (m === "PUT") return events.has(id) ? (events.set(id, body), json({ id })) : new Response("", { status: 404 });
    if (m === "POST") return events.set(JSON.parse(body).id, body), json({ id: JSON.parse(body).id });
    if (m === "DELETE") return events.delete(id), new Response(null, { status: 204 });
  };
  const first = [cls("recAAAAAAAAAAAAAA", "2026-12-21T16:00:00Z"), cls("recBBBBBBBBBBBBBB", "2026-12-22T16:00:00Z")];
  expect(await syncClasses(e, s, first, now)).toEqual({ written: 2, left: 0 });
  const a = await eventId("recAAAAAAAAAAAAAA");
  expect(a).toMatch(/^[0-9a-v]{5,1024}$/);
  const written = JSON.parse(events.get(a)!);
  expect(written).toMatchObject({ summary: "רפורמר · 1/6 · re:set", start: { timeZone: "Asia/Jerusalem" }, extendedProperties: { private: { reset: "class", classId: "recAAAAAAAAAAAAAA" } } });

  calls = [];
  expect(await syncClasses(e, (await readStored(e))!, first, now)).toEqual({ written: 0, left: 0 });
  expect(calls.filter((c) => c.url.includes("calendar"))).toHaveLength(0);

  // B was cancelled; A has a new booking.
  const second = [cls("recAAAAAAAAAAAAAA", "2026-12-21T16:00:00Z", "רשומות:\n• דנה\n• נועה")];
  expect(await syncClasses(e, (await readStored(e))!, second, now)).toEqual({ written: 2, left: 0 });
  expect(events.has(await eventId("recBBBBBBBBBBBBBB"))).toBe(false);
  expect(JSON.parse(events.get(a)!).description).toContain("נועה");
  expect((await readStored(e))!.calendarAt).toBe(now.toISOString());

  // Once A is over it stays in her calendar as a record, and is no longer tracked.
  const later = new Date("2026-12-23T08:00:00Z");
  expect(await syncClasses(e, (await readStored(e))!, [], later)).toEqual({ written: 0, left: 0 });
  expect(events.has(a)).toBe(true);
  expect((await readStored(e))!.calendar).toEqual({});
});

test("a document uploaded in the hub is copied into its Drive folder once", async () => {
  const e = env();
  await connect(e);
  let folders = 0;
  google = (m, u, body) => {
    if (u.pathname === "/drive/v3/files" && m === "POST") return json({ id: `folder${++folders}`, ...JSON.parse(body) });
    if (u.pathname.startsWith("/drive/v3/files/")) return json({ trashed: false });
    if (u.pathname === "/upload/drive/v3/files" && m === "POST") return new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/upload/session/1" } });
    if (u.href === "https://www.googleapis.com/upload/session/1" && m === "PUT") return json({ id: "drivefile1" });
  };
  const form = new FormData();
  form.append("file", new File([new Uint8Array([1, 2, 3])], "IMG_2001.jpg", { type: "image/jpeg" }));
  for (const [k, v] of Object.entries({ title: "קבלה חשמל", category: "expense", date: "2026-12-18", amount: "412.5", payee: "חברת החשמל" })) form.append(k, v);
  const r = (await (await call("docs", { method: "POST", body: form }, e)).json()) as { ok: boolean; id: string };
  expect(r.ok).toBe(true);
  await Promise.all(waiting);
  const meta = JSON.parse(calls.find((c) => c.url.includes("uploadType=resumable"))!.body);
  expect(meta).toMatchObject({ name: "2026-12-18 קבלה חשמל.jpg", parents: ["folder2"], description: "חברת החשמל · ₪412.5" });
  expect(JSON.parse(calls.filter((c) => c.url.endsWith("/drive/v3/files?fields=id"))[0].body)).toMatchObject({ name: "re:set studio documents" });
  expect(new TextDecoder().decode(store.get(`system/drive/${r.id}`)!.body)).toBe("drivefile1");
  expect((await status(e)).drive).toEqual({ copied: 1, total: 1 });

  // Asking again copies nothing twice.
  calls = [];
  const again = (await (await call("drive/sync", { method: "POST" }, e)).json()) as { copied: number; total: number };
  expect(again).toMatchObject({ copied: 1, total: 1 });
  expect(calls.some((c) => c.url.includes("upload"))).toBe(false);
});

test("reading an email keeps only the new part, without the quoted history", () => {
  expect(newPart("כן, מגיעה מחר!\n\nOn Sun, 20 Dec 2026 at 9:00 re:set <x@y.com> wrote:\n> שלום")).toBe("כן, מגיעה מחר!");
  expect(newPart("thanks\n> quoted")).toBe("thanks");
  expect(person('"Noa Levi" <NOA@x.co.il>')).toEqual({ name: "Noa Levi", email: "noa@x.co.il" });
  expect(person("plain@x.com")).toEqual({ name: "plain@x.com", email: "plain@x.com" });
});
