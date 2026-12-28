// Who is booked on which bed, per class slot, for the bed sketches on the schedule.
// Read from GET /api/roster (the Worker answers from Airtable with only the name each person chose to show).
import { useEffect, useState } from "react";
import type { ClassSlot } from "./booking";
import type { RosterReply } from "./relayTypes";

export type RosterSlots = NonNullable<RosterReply["slots"]>;
export type RosterStatus = "loading" | "ready" | "unavailable";
export type RosterSlot = ClassSlot & { availability: RosterStatus };

/**
 * Preview only: open any schedule page with ?sample to see the beds filled with made-up names.
 * Never shown otherwise, so visitors don't see invented bookings.
 */
const SAMPLE: Record<string, { bed: number | null; name: string }[]> = {
  "08:00": [{ bed: 0, name: "M. Levi" }, { bed: 2, name: "N. Cohen" }, { bed: 3, name: "" }],
  "09:00": [{ bed: 1, name: "D. Mizrahi" }],
  "10:00": [{ bed: 0, name: "S. Katz" }, { bed: 1, name: "T. Ben-David" }, { bed: 2, name: "" }, { bed: 4, name: "Y. Shapiro" }],
  "11:00": [{ bed: 0, name: "L. Amar" }, { bed: 1, name: "R. Golan" }, { bed: 2, name: "G. Peretz" }, { bed: 3, name: "A. Levi" }, { bed: 4, name: "" }],
};
export const sampleBeds = (time: string) =>
  typeof location !== "undefined" && new URLSearchParams(location.search).has("sample") ? SAMPLE[time] ?? [] : null;
const cache = new Map<string, Promise<RosterSlots | null>>();

export function invalidateRoster(date: string) {
  cache.delete(date);
}

/** Booked beds for every class on one day, or null when the relay can't answer (offline, local dev). */
export function fetchRoster(date: string): Promise<RosterSlots | null> {
  let p = cache.get(date);
  if (!p) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    p = fetch(`/api/roster?date=${date}`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<RosterReply>) : null))
      .then((r) => (r?.ok && r.slots && typeof r.slots === "object" && !Array.isArray(r.slots) ? r.slots : null))
      .catch(() => null)
      .finally(() => clearTimeout(timeout));
    cache.set(date, p);
    setTimeout(() => cache.delete(date), 60_000); // same as the edge cache: a fresh booking shows within a minute
  }
  return p;
}

export function useRoster(date: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ date: string; attempt: number; status: RosterStatus; slots: RosterSlots | null }>({ date, attempt, status: "loading", slots: null });
  useEffect(() => {
    let alive = true;
    fetchRoster(date).then((slots) => alive && setResult({ date, attempt, slots, status: slots ? "ready" : "unavailable" }));
    return () => {
      alive = false;
    };
  }, [date, attempt]);
  // Never show the previous day's availability while a new day or retry is loading.
  const current = result.date === date && result.attempt === attempt ? result : { status: "loading" as const, slots: null };
  return { ...current, retry: () => { invalidateRoster(date); setAttempt((n) => n + 1); } };
}

/**
 * The slot with its real availability: beds taken by the studio's bookings ("any bed" bookings take the first free one).
 * Unknown availability is explicit: callers must not offer beds or reservation actions in that state.
 */
export async function withRoster(slot: ClassSlot): Promise<RosterSlot> {
  if (!slot.capacity) return { ...slot, availability: "ready" };
  const roster = sampleBeds(slot.time) ? null : await fetchRoster(slot.date);
  // A class with no bookings is simply absent from the roster: all beds free (not the sample availability)
  const booked = sampleBeds(slot.time) ?? (roster ? (roster[slot.id] ?? []) : undefined);
  if (!booked) return { ...slot, availability: "unavailable" };
  const taken = new Set(booked.map((b) => b.bed).filter((b): b is number => b !== null && b < slot.capacity!));
  for (let n = booked.filter((x) => x.bed === null).length; n > 0; n--) {
    const free = Array.from({ length: slot.capacity }, (_, i) => i).find((i) => !taken.has(i));
    if (free !== undefined) taken.add(free);
  }
  const takenBeds = [...taken];
  return { ...slot, takenBeds, full: takenBeds.length >= slot.capacity, availability: "ready" };
}
