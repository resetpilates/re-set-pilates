import { expect, test } from "bun:test";
import { promo, promoLive } from "./promo";

test("the offer strip shows through the last day, Israel time, and never after", () => {
  expect(promo.endsOn).toBe("2026-12-31");
  expect(promoLive(new Date("2026-12-20T10:00:00Z"))).toBe(true);
  // 31 Dec, 23:30 in Israel (21:30 UTC): still the last day
  expect(promoLive(new Date("2026-12-31T21:30:00Z"))).toBe(true);
  // 1 Jan, 00:30 in Israel (31 Dec 22:30 UTC): over
  expect(promoLive(new Date("2026-12-31T22:30:00Z"))).toBe(false);
  expect(promoLive(new Date("2027-01-15T10:00:00Z"))).toBe(false);
});
