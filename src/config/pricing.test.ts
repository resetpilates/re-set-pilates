// The price list must follow the owner's list (21 Dec 2026): a single class is ₪60, every plan brings the class price down,
// a Reformer class is never under ₪47 (PRICE_FLOOR), teens and soldiers never pay over ₪50. Run with `bun test src/`.
import { expect, test } from "bun:test";
import { CONCESSION_MAX, MAT_OFF_PER_CLASS, PRICE_FLOOR, allPlans, introOffer, classPrices, perClass, planById, planClasses, priceFor, pricing, singleClass, teenSingleClass } from "./pricing";
import { packageById } from "./packages";

const price = (id: string) => planById(id)!;

test("a single class is ₪60; the floor is ₪47", () => {
  expect(singleClass.price).toBe(60);
  expect(PRICE_FLOOR).toBe(47);
  expect(CONCESSION_MAX).toBe(50);
});

test("monthly plans: 220 / 424 / 588 / 750 / 900, a class at 55 → 53 → 49 → 47, valid one month", () => {
  const want = { m1x: [1, 220, 55], m2x: [2, 424, 53], m3x: [3, 588, 49], m4x: [4, 750, 47] } as const;
  for (const [id, [perWeek, ils, each]] of Object.entries(want)) {
    const p = price(id);
    expect([p.billingType, p.perWeek, p.price, p.validityMonths, p.active, p.approved]).toEqual(["monthly", perWeek, ils, 1, true, true]);
    expect(perClass(p, false)).toBe(each);
  }
  expect([price("munl").perWeek, price("munl").price, price("munl").validityMonths]).toEqual(["unlimited", 900, 1]);
  expect(perClass(price("munl"), false)).toBeNull();
});

test("passes 5/10/15 at 285/550/750 = ₪57/55/50 a class, valid two months", () => {
  const want = { p5: [5, 285, 57], p10: [10, 550, 55], p15: [15, 750, 50] } as const;
  for (const [id, [sessions, ils, each]] of Object.entries(want)) {
    const p = price(id);
    expect([p.billingType, p.sessions, p.price, p.validityMonths]).toEqual(["pass", sessions, ils, 2]);
    expect(perClass(p, false)).toBe(each);
    expect(planClasses(p, true)).toBe(sessions); // no launch +1 any more
  }
});

test("no plan takes a class under the ₪47 floor, with or without a launch overlay", () => {
  for (const p of allPlans) {
    for (const launch of [false, true]) {
      const each = perClass(p, launch);
      if (each !== null) expect(each).toBeGreaterThanOrEqual(PRICE_FLOOR);
    }
    expect(p.launchPrice).toBeUndefined();
    expect(p.bonusSessions).toBeUndefined();
  }
});

test("the price per class only goes down as the plan grows, and every plan beats a single class", () => {
  const each = (ids: string[]) => ids.map((id) => perClass(price(id), false)!);
  for (const seq of [each(["m1x", "m2x", "m3x", "m4x"]), each(["p5", "p10", "p15"])]) {
    for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeLessThan(seq[i - 1]);
    expect(seq[0]).toBeLessThan(singleClass.price);
  }
  // Unlimited costs more than 16 classes a month
  expect(price("munl").price).toBeGreaterThan(price("m4x").price);
});

test("teens (and soldiers): ₪200 a month for 4 classes, single ₪50, never over ₪50 a class", () => {
  expect([price("teens").track, price("teens").price, price("teens").perWeek]).toEqual(["teens", 200, 1]);
  expect(teenSingleClass.price).toBe(50);
  expect(perClass(price("teens"), false)).toBeLessThanOrEqual(CONCESSION_MAX);
  expect(teenSingleClass.price).toBeLessThanOrEqual(CONCESSION_MAX);
});

test("by class count: monthly plans cost less per class than passes, and nothing undercuts the floor", () => {
  const byCount = [...pricing.memberships, ...pricing.passes]
    .filter((p) => !p.track && p.sessions !== 1 && p.perWeek !== "unlimited")
    .map((p) => ({ id: p.id, n: planClasses(p, false)!, each: perClass(p, false)! }))
    .sort((a, b) => a.n - b.n);
  // 4, 5, 8, 10, 12, 15, 16 classes → 55, 57, 53, 55, 49, 50, 47
  expect(byCount.map((x) => [x.n, x.each])).toEqual([[4, 55], [5, 57], [8, 53], [10, 55], [12, 49], [15, 50], [16, 47]]);
});

test("Mat is ₪5 a class less than Reformer on every general plan; teens unchanged", () => {
  expect(MAT_OFF_PER_CLASS).toBe(5);
  expect(priceFor(singleClass, "mat")).toBe(55);
  const want = { m1x: 200, m2x: 384, m3x: 528, m4x: 670, munl: 800, p5: 260, p10: 500, p15: 675 } as const;
  for (const [id, ils] of Object.entries(want)) expect(priceFor(price(id), "mat")).toBe(ils);
  for (const p of allPlans) {
    if (p.track) expect(priceFor(p, "mat")).toBe(p.price);
    else if (perClass(p, false) !== null) expect(perClass(p, false)! - perClass(p, false, "mat")!).toBe(MAT_OFF_PER_CLASS);
    const each = perClass(p, false, "mat");
    if (each !== null) expect(each).toBeGreaterThanOrEqual(PRICE_FLOOR - MAT_OFF_PER_CLASS);
  }
  expect(classPrices("adult", false, "mat")).toEqual({ single: 55, plan: 42 });
});

test("closed groups: private group ₪375, event package ₪750", () => {
  expect([packageById("group")!.price, packageById("event")!.price]).toEqual([375, 750]);
});

test("class-price strip is derived from the list: adults ₪60 / from ₪47 with a plan, teens ₪50 / ₪50", () => {
  expect(classPrices("adult", false)).toEqual({ single: 60, plan: 47 });
  expect(classPrices("teen", false)).toEqual({ single: 50, plan: 50 });
});

test("every plan is in exactly one list and ids are unique", () => {
  const ids = [...pricing.memberships, ...pricing.passes].map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("the intro offer (3 for ₪100) is the one dated exception to the floor, and only until 31 Dec 2026", () => {
  expect(introOffer.classes).toBe(3);
  expect(introOffer.price).toBe(100);
  expect(introOffer.endsOn).toBe("2026-12-31");
  expect(introOffer.validityMonths).toBe(1);
  // Not a plan: nothing in the price list or checkout carries it
  expect(allPlans.some((p) => p.price === introOffer.price)).toBe(false);
});
