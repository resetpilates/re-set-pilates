// The home page's seasonal first screens start and stop by themselves, on studio time.
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { heroSeason, heroSeasons } from "./hero";
import { en } from "../content/en";
import { he } from "../content/he";

const at = (iso: string) => heroSeason(new Date(iso))?.id;

test("New Year runs to the end of 31 January 2027, Israel time, then the everyday first screen is back", () => {
  expect(at("2026-12-26T21:59:00Z")).toBeUndefined();
  expect(at("2026-12-26T22:01:00Z")).toBe("newYear");
  expect(at("2027-01-31T21:59:00Z")).toBe("newYear");
  expect(at("2027-01-31T22:01:00Z")).toBeUndefined();
});

test("seasons are in order and never overlap", () => {
  heroSeasons.forEach((s, i) => {
    expect(s.from <= s.to).toBe(true);
    if (i) expect(heroSeasons[i - 1].to < s.from).toBe(true);
  });
});

test("every season has its pictures and its words in both languages", () => {
  for (const s of heroSeasons) {
    for (const f of Object.values(s.photo)) expect(existsSync(`public${f}`)).toBe(true);
    for (const t of [en, he]) expect(t.home.seasons[s.id].title.length).toBeGreaterThan(0);
  }
});
