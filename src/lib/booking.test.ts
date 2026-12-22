import { expect, test } from "bun:test";
import { bookingProvider, hasClasses, showsDay } from "./booking";

// The timetable is the trial week poster (22–26 Nov 2026), repeated weekly: config/schedule.ts.
const at = (date: string, time: string) => bookingProvider.getSlot(`reformer_${date}_${time.replace(":", "")}`);

test("the poster's classes exist, taught by Shenhav, with all five beds open until the roster says otherwise", async () => {
  const want: Record<string, string[]> = {
    "2026-11-22": ["09:00", "10:00"], // Sunday
    "2026-11-24": ["09:00", "18:00", "19:00"], // Tuesday
    "2026-11-25": ["09:00", "10:00"], // Wednesday
    "2026-11-26": ["09:00", "10:00"], // Thursday
  };
  for (const [date, times] of Object.entries(want))
    for (const time of times) {
      const s = await at(date, time);
      expect(s?.instructorId).toBe("shenhav");
      expect(s?.capacity).toBe(5);
      expect(s?.takenBeds).toEqual([]);
      expect(s?.full).toBe(false);
    }
});

test("no classes on Monday, Friday or Saturday, at times not on the poster, or before the first day", async () => {
  expect(await at("2026-11-23", "09:00")).toBeNull(); // Monday
  expect(await at("2026-11-27", "09:00")).toBeNull(); // Friday
  expect(await at("2026-11-28", "09:00")).toBeNull(); // Saturday
  expect(await at("2026-11-22", "08:00")).toBeNull();
  expect(await at("2026-11-24", "10:00")).toBeNull(); // Tuesday has no 10:00
  expect(await at("2026-11-15", "09:00")).toBeNull(); // a Sunday before the trial week
});

test("the week repeats until a new poster replaces it; Mat has no classes yet", async () => {
  expect((await at("2026-12-01", "19:00"))?.instructorId).toBe("shenhav"); // the Tuesday after
  expect(hasClasses("reformer")).toBe(true);
  expect(hasClasses("mat")).toBe(false);
});

test("from January 2027 every class day has 09:00, 10:00, 17:00 and 18:00 only (owner, 22 Dec 2026)", async () => {
  // December keeps the poster's week to its last day
  expect((await at("2026-12-29", "19:00"))?.instructorId).toBe("shenhav");
  expect(await at("2026-12-29", "17:00")).toBeNull();
  // Sunday, Tuesday, Wednesday, Thursday of the first January week, and a week at the end of the month
  for (const date of ["2027-01-03", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-26"]) {
    const day = await bookingProvider.getSchedule("reformer", date);
    expect(day.map((s) => s.time)).toEqual(["09:00", "10:00", "17:00", "18:00"]);
    expect(day.every((s) => s.instructorId === "shenhav")).toBe(true);
  }
  expect(await at("2027-01-05", "19:00")).toBeNull(); // the Tuesday 19:00 is gone
  expect(await at("2027-01-04", "09:00")).toBeNull(); // still no Monday
  expect(await at("2027-01-01", "09:00")).toBeNull(); // still no Friday
});

test("the day strip hides Saturday, and Friday while the timetable has no Friday class", () => {
  const day = (iso: string) => showsDay(new Date(`${iso}T12:00:00`));
  expect(day("2026-12-25")).toBe(false); // Friday
  expect(day("2026-12-26")).toBe(false); // Saturday
  for (const iso of ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]) expect(day(iso)).toBe(true);
});
