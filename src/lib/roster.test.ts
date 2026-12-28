import { afterEach, expect, test } from "bun:test";
import type { ClassSlot } from "./booking";
import { fetchRoster, invalidateRoster, withRoster } from "./roster";

const originalFetch = globalThis.fetch;
const slot: ClassSlot = { id: "reformer_2027-01-03_0900", service: "reformer", date: "2027-01-03", time: "09:00", minutes: 50, capacity: 5, instructorId: "shenhav", takenBeds: [], full: false };
afterEach(() => { globalThis.fetch = originalFetch; invalidateRoster(slot.date); });
const respond = (body: unknown, status = 200) => { globalThis.fetch = (async () => Response.json(body, { status })) as typeof fetch; };

test("an unavailable API never reports verified empty availability", async () => {
  respond({ ok: false }, 502);
  expect(await fetchRoster(slot.date)).toBeNull();
  expect((await withRoster(slot)).availability).toBe("unavailable");
});

test("network errors and invalid JSON produce unavailable availability", async () => {
  globalThis.fetch = (async () => { throw new TypeError("offline"); }) as typeof fetch;
  expect((await withRoster(slot)).availability).toBe("unavailable");
  invalidateRoster(slot.date);
  globalThis.fetch = (async () => new Response("<html>error</html>")) as typeof fetch;
  expect((await withRoster(slot)).availability).toBe("unavailable");
});

test("a malformed successful response is not an empty roster", async () => {
  for (const body of [{ ok: true }, { ok: true, slots: [] }, { ok: false, slots: {} }]) {
    invalidateRoster(slot.date);
    respond(body);
    expect((await withRoster(slot)).availability).toBe("unavailable");
  }
});

test("a successful empty roster really does mean all beds are available", async () => {
  respond({ ok: true, slots: {} });
  const result = await withRoster(slot);
  expect(result.availability).toBe("ready");
  expect(result.takenBeds).toEqual([]);
  expect(result.full).toBe(false);
});

test("known bookings including any-bed places determine remaining capacity", async () => {
  respond({ ok: true, slots: { [slot.id]: [{ bed: 2, name: "TEST" }, { bed: null, name: "" }] } });
  const result = await withRoster(slot);
  expect(result.availability).toBe("ready");
  expect(result.takenBeds.sort()).toEqual([0, 2]);
  expect(result.full).toBe(false);
  invalidateRoster(slot.date);
  respond({ ok: true, slots: { [slot.id]: Array.from({ length: 5 }, (_, bed) => ({ bed, name: "TEST" })) } });
  expect((await withRoster(slot)).full).toBe(true);
});

test("retry clears a cached failure and can recover without reloading", async () => {
  let calls = 0;
  globalThis.fetch = (async () => { calls++; return calls === 1 ? Response.json({ ok: false }, { status: 502 }) : Response.json({ ok: true, slots: {} }); }) as typeof fetch;
  expect((await withRoster(slot)).availability).toBe("unavailable");
  expect((await withRoster(slot)).availability).toBe("unavailable");
  expect(calls).toBe(1);
  invalidateRoster(slot.date);
  expect((await withRoster(slot)).availability).toBe("ready");
  expect(calls).toBe(2);
});
