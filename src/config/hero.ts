// Seasonal first screens for the home page: New Year, holidays, the studio's anniversary, specials.
// While today (studio time) is inside a season's dates its picture and words replace the everyday first screen
// (`studioMedia.heroMode` in site.ts); outside them the everyday one comes back by itself.
//
// To add one: put a tall and a wide picture in public/assets/season (new file names every time; the wide one keeps its
// left side calm, the words sit there), add a line to `heroSeasons`, and its words under `home.seasons.<id>` in en.ts and he.ts.
import { studioDate } from "../lib/health";

export type SeasonId = "newYear";
export type HeroSeason = {
  id: SeasonId;
  /** First and last day it shows, both included. Seasons never overlap (hero.test.ts). */
  from: string;
  to: string;
  photo: { tall: string; wide: string };
  /** Sells the intro offer (`introOffer` in pricing.ts) to new customers while it runs; everyone else, and every day after
   *  the offer ends, gets the season's plain words and the usual two buttons. */
  offer: boolean;
};

export const heroSeasons: HeroSeason[] = [
  {
    id: "newYear",
    from: "2026-12-27",
    to: "2027-01-31",
    photo: { tall: "/assets/season/new-year-2027-bed-tall.webp", wide: "/assets/season/new-year-2027-bed-wide.webp" },
    offer: true,
  },
];

/** The season showing today, or undefined for the everyday first screen. */
export const heroSeason = (now = new Date()) => {
  const today = studioDate(now);
  return heroSeasons.find((s) => s.from <= today && today <= s.to);
};
