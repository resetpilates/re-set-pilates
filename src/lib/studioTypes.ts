// What the Studio hub (Orit's command center, /he/studio) and the Worker (worker/studio.ts) say to each other.
// Health details are never part of this: Health & Consent and Trainer Check-ins stay in Airtable, Orit only.

export const LEAD_STATUSES = ["New", "Contacted", "Booked first class", "Converted", "No answer", "Not interested"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Attendance Orit can set from the hub. "Booked" / "Held" are only used to undo a tap. */
export const ATTENDANCE = ["Attended", "No-show", "Booked", "Held"] as const;
export type Attendance = (typeof ATTENDANCE)[number];

export interface StBooking {
  id: string;
  memberId: string;
  name: string; // member's full name ("" when the member row is missing)
  phone: string;
  bed: string;
  status: string;
}
export interface StClass {
  id: string;
  type: string;
  when: string; // ISO instant
  capacity: number | null;
  status: string;
  waitlist: number;
  bookings: StBooking[];
}
export interface StLead {
  id: string;
  name: string;
  phone: string;
  email: string;
  channel: string;
  interested: string[];
  message: string;
  prefTime: string;
  heard: string;
  status: string;
  received: string; // ISO instant
}
export interface StWait {
  id: string;
  name: string;
  phone: string;
  wanted: string;
  slot: string;
  contacted: boolean;
  submitted: string;
}
export interface StMember {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: string;
  source: string;
  added: string; // ISO instant
  plan: string; // status of their plans, e.g. "Active"
  renews: string; // YYYY-MM-DD or ""
  classesLeft: number | null;
  lastClass: string; // YYYY-MM-DD or ""
  attended: number;
}
export interface StPayment {
  id: string;
  name: string; // as saved: "RS-261119-A1B2 · Maya Levi · 10 sessions"
  what: string;
  amount: number;
  method: string;
  status: string;
  paidOn: string;
  created: string; // when the order was placed
  no: string; // receipt number, "" for a payment typed in by hand
  memberId: string;
  member: string; // the customer's name
  receipt: string; // link to the printable receipt, "" when there is none
}
/** One plan a member bought. status "" = bought on the website, waiting for Orit to confirm the payment. */
export interface StPlan {
  id: string;
  name: string;
  status: string;
  type: string; // Monthly / Pass …
  start: string;
  renews: string;
  autoRenew: boolean;
  price: number | null;
  sessionsLeft: number | null;
  memberId: string;
}
export interface StCampaign {
  id: string;
  name: string;
  channels: string[];
  start: string;
  end: string;
  offer: string;
  budget: number | null;
  leads: number;
}
export interface StChat {
  id: string;
  question: string;
  asked: string;
}
/** Meta (Instagram / Facebook) ads, last 30 days. null = not connected yet. */
export interface StMeta {
  ok: boolean; // false = connected but Meta did not answer
  spend: number;
  currency: string;
  impressions: number;
  clicks: number;
  leads: number;
}

export interface StudioData {
  ok: true;
  at: string; // when this snapshot was read
  today: string; // studio date, YYYY-MM-DD
  base: string; // Airtable base id, for "Open in Airtable" links
  tables: Record<"members" | "leads" | "classes" | "bookings" | "payments" | "memberships" | "campaigns" | "waitlist" | "chat", string>;
  classes: StClass[]; // today and the next 7 days
  leads: StLead[]; // newest first
  waitlist: StWait[];
  members: StMember[];
  membersCapped: boolean; // true when there are more members than the hub loads
  pending: StPayment[]; // payments waiting for Orit to confirm
  paid: StPayment[]; // confirmed payments, last 90 days
  plans: StPlan[]; // every plan, newest first (Today counts the Active ones)
  campaigns: StCampaign[];
  chat: StChat[]; // chat questions handed to Orit
  meta: StMeta | null;
  noShows: StNoShow[]; // places marked "No-show" in the last 7 days, newest first
  months: StMonth[]; // confirmed money in per month: this month and the five before it, oldest first
}
/** Someone marked "didn't come" in one of the last 7 days' classes. */
export interface StNoShow {
  id: string; // the booking
  memberId: string;
  name: string;
  phone: string;
  when: string; // the class, ISO instant
  type: string;
}
export interface StMonth {
  month: string; // YYYY-MM
  total: number;
  count: number;
}

/** One line of a customer's history. */
export interface StEvent {
  when: string; // ISO instant or YYYY-MM-DD
  kind: "class" | "payment" | "plan" | "inquiry" | "joined";
  title: string;
  status: string;
  amount?: number;
  receipt?: string;
}
/** Everything about one customer (GET /api/studio/member?id=). Medical answers are not part of it. */
export interface StudioMember {
  ok: true;
  member: StMember;
  language: string;
  notes: string; // Orit's own notes in Airtable (Staff notes)
  memberSince: string;
  spent: number; // confirmed payments, all time
  noShows: number;
  lateCancels: number;
  health: boolean; // a signed health declaration is on file (the answers stay in Airtable)
  plans: StPlan[];
  payments: StPayment[];
  history: StEvent[]; // newest first
  capped: boolean; // true when only the latest 100 classes are listed
}

/** What a document is, chosen by Orit when she saves it. Expenses and invoices can carry an amount. */
export const DOC_CATEGORIES = ["expense", "invoice", "tax", "health", "contract", "other"] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];
export const MONEY_CATEGORIES: DocCategory[] = ["expense", "invoice"];

/** The labels Orit gives a document (worker/docs.ts checks them). */
export interface DocMeta {
  title: string;
  category: DocCategory;
  date: string; // YYYY-MM-DD: the date on the document, not the upload
  note: string;
  amount: number | null; // ₪, for expenses and invoices
  payee: string; // who was paid
}
/** One saved document in the wiki's Documents section. */
export interface StDoc extends DocMeta {
  id: string;
  fileName: string;
  kind: "pdf" | "image" | "file";
  size: number;
  uploaded: string; // ISO
  link: string; // opens the file; good for a few hours
}
export interface StudioDocs {
  ok: true;
  connected: boolean; // false until the document storage (R2 bucket) is switched on
  items: StDoc[]; // newest first
  capped: boolean; // more than the hub lists at once
}

// ---------- Google (worker/google.ts) ----------

/** One email conversation. `name`/`email` are the other person; `mine` = her reply was the last word. */
export interface GMailThread {
  id: string;
  name: string;
  email: string;
  subject: string;
  snippet: string; // the latest email, first words
  when: string; // ISO, latest email
  count: number;
  unread: boolean;
  mine: boolean;
}
export interface GMailMessage {
  from: string;
  email: string;
  to: string;
  when: string;
  text: string; // the new part only, without the quoted earlier emails
  mine: boolean;
}
/** One event from her own Google Calendar. */
export interface GEvent {
  id: string;
  title: string;
  start: string; // ISO instant, or YYYY-MM-DD for an all-day event
  end: string;
  allDay: boolean;
  link: string;
}
export interface StudioGoogle {
  ok: true;
  configured: boolean; // the Google keys are set in Cloudflare
  connected: boolean; // Orit signed in with the studio's Google account
  email: string;
  parts: { mail: boolean; calendar: boolean; drive: boolean }; // what she allowed on Google's screen
  problem: "" | "reconnect" | "unavailable";
  inbox: GMailThread[]; // waiting for her reply
  events: GEvent[]; // her own events, today and the next 7 days
  calendarAt: string; // last time the classes were written into her calendar
  drive: { copied: number; total: number };
}
export interface StudioMail {
  ok: true;
  threads?: GMailThread[];
  subject?: string;
  messages?: GMailMessage[];
}

export type StudioAction =
  | { kind: "lead"; id: string; status: LeadStatus }
  | { kind: "wait"; id: string; contacted: boolean }
  | { kind: "booking"; id: string; status: Attendance };

export type StudioReply = { ok: true; token?: string; status?: string; id?: string; url?: string; written?: number; left?: number; copied?: number; total?: number } | { ok: false; error: "code" | "setup" | "auth" | "slow down" | "bad request" | "unavailable" | "origin" | "too large" | "not found" | "reconnect" };
