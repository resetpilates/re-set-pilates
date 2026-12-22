// The class timetable: the week on the studio's latest poster. Replace `week` (and `source`) when a new poster comes in.
// Every page, class card, booking and calendar file reads it through src/lib/booking.ts; never type class times anywhere else.
import type { BookableService } from "../lib/booking";

export interface WeeklyClass {
  /** Studio weekday: 0 = Sunday … 5 = Friday (Saturday is closed). */
  day: 0 | 1 | 2 | 3 | 4 | 5;
  time: string; // HH:mm, studio time (Asia/Jerusalem)
  service: BookableService;
  instructor: string; // a Person id from config/team.ts
}

export const scheduleConfig = {
  /** Which poster this timetable comes from, so the next update knows what it replaces. */
  source: "Trial week poster, 22–26 Nov 2026 (owner, 21 Nov 2026)",
  /** No classes are shown or bookable before this date. */
  startsOn: "2026-11-22",
  /** The week repeats every week from `startsOn` until a new poster replaces it (owner, 21 Nov 2026). */
  week: [
    { day: 0, time: "09:00", service: "reformer", instructor: "shenhav" },
    { day: 0, time: "10:00", service: "reformer", instructor: "shenhav" },
    { day: 2, time: "09:00", service: "reformer", instructor: "shenhav" },
    { day: 2, time: "18:00", service: "reformer", instructor: "shenhav" },
    { day: 2, time: "19:00", service: "reformer", instructor: "shenhav" },
    { day: 3, time: "09:00", service: "reformer", instructor: "shenhav" },
    { day: 3, time: "10:00", service: "reformer", instructor: "shenhav" },
    { day: 4, time: "09:00", service: "reformer", instructor: "shenhav" },
    { day: 4, time: "10:00", service: "reformer", instructor: "shenhav" },
  ] as WeeklyClass[],
  /**
   * Timetables that take over from a date. From its `from` date a later entry replaces `week` (and any earlier entry)
   * and repeats weekly in its turn, so the current month keeps its classes while the next one is already bookable.
   */
  changes: [
    {
      // Owner, 22 Dec 2026: from January only 09:00, 10:00, 17:00 and 18:00, on the same four days.
      source: "January 2027 timetable (owner, 22 Dec 2026)",
      from: "2027-01-01",
      week: ([0, 2, 3, 4] as const).flatMap((day) =>
        ["09:00", "10:00", "17:00", "18:00"].map((time): WeeklyClass => ({ day, time, service: "reformer", instructor: "shenhav" })),
      ),
    },
  ] as { source: string; from: string; week: WeeklyClass[] }[],
  /**
   * Trial week (poster: "אימון ניסיון במתנה"): a visitor without a plan books her first class free, one per person.
   * The bed is reserved straight away (Airtable booking, via "Free trial"); the Worker refuses a second trial.
   * Set to false to end the offer: class pages go back to single class / plans.
   */
  freeTrial: false, // ended 20 Dec 2026: the 3-for-₪100 intro offer (pricing.ts introOffer) replaces it
};

/** The week in force on a date (ISO): the latest change that has started, else the poster's week; nothing before `startsOn`. */
export const weekOn = (date: string): WeeklyClass[] => {
  if (date < scheduleConfig.startsOn) return [];
  const started = scheduleConfig.changes.filter((c) => c.from <= date).sort((a, b) => b.from.localeCompare(a.from));
  return started[0]?.week ?? scheduleConfig.week;
};

/** Every class in the current week and the ones still to come: for "does this format / weekday ever have a class". */
export const allWeeks = (today: string): WeeklyClass[] => [
  ...weekOn(today),
  ...scheduleConfig.changes.filter((c) => c.from > today).flatMap((c) => c.week),
];
