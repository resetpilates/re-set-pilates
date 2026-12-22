export type ServiceId = "reformer" | "mat" | "private" | "duo" | "women" | "teens" | "groups";

export interface ServiceConfig {
  id: ServiceId;
  slug: string;
  image: string; // upright still from the studio's own 20 Dec footage (the clip's poster when there is a `film`)
  pos: string; // object-position
  film?: { video: string; poster: string }; // real clip shown on the service's own page in place of the still
  thumb: string; // the same still, cropped small for tabs and class cards
  thumbPos?: string;
  bookable: boolean; // bookable in the schedule vs. by request
  comingSoon?: boolean; // not running yet, advertised as "coming soon"
  capacity?: number;
  minutes: number;
  approved: boolean; // launch-approved to present as bookable
}

// Service photos (owner, 22 Dec 2026): only the studio's own footage from 20 Dec, nothing rendered. A service with a clip
// that fits it plays the clip on its page; the others show a real still. There is no footage of a Mat or a teens class,
// so those two show the room, never people who are not in that class. Women-only shows the curtained room too (a page
// about privacy and modesty is not the place for a training photo).
// Wide spots in the app (the booking page banner, the quiz result) use `serviceBanner`: the upright stills are too narrow.
export const serviceBanner = { src: "/assets/real/services-banner.webp", pos: "50% 30%" };
export const services: ServiceConfig[] = [
  { id: "reformer", slug: "reformer-groups", image: "/assets/real/motion/duo-reformer.webp", pos: "50% 45%", film: { video: "/media/real/duo-reformer.mp4", poster: "/assets/real/motion/duo-reformer.webp" }, thumb: "/assets/real/motion/duo-reformer.webp", thumbPos: "50% 60%", bookable: true, capacity: 5, minutes: 50, approved: true },
  { id: "mat", slug: "mat-pilates", image: "/assets/real/wall.webp", pos: "35% 50%", thumb: "/assets/real/wall.webp", thumbPos: "35% 50%", bookable: false, comingSoon: true, minutes: 50, approved: true }, // labelled "coming soon" everywhere (owner, 21 Dec 2026)
  { id: "private", slug: "private-1to1", image: "/assets/real/motion/orit-springs.webp", pos: "62% 50%", thumb: "/assets/real/motion/orit-springs.webp", thumbPos: "62% 50%", bookable: false, minutes: 50, approved: true },
  { id: "duo", slug: "duo", image: "/assets/real/motion/personal-session.webp", pos: "50% 50%", film: { video: "/media/real/personal-session.mp4", poster: "/assets/real/motion/personal-session.webp" }, thumb: "/assets/real/motion/personal-session.webp", thumbPos: "60% 55%", bookable: false, minutes: 50, approved: true },
  { id: "women", slug: "women-only", image: "/assets/real/curtains.webp", pos: "50% 60%", thumb: "/assets/real/curtains.webp", thumbPos: "50% 60%", bookable: false, minutes: 50, approved: false },
  // Teens (girls 12-17): a fixed weekly group, sold as its own monthly plan (pricing.ts: "teens").
  { id: "teens", slug: "teens", image: "/assets/real/motion/room-film.webp", pos: "50% 50%", thumb: "/assets/real/motion/room-film.webp", thumbPos: "50% 50%", bookable: false, capacity: 5, minutes: 50, approved: true },
  // Closed groups: the studio closes for your group. Two packages (packages.ts): private group and event.
  { id: "groups", slug: "closed-groups", image: "/assets/real/motion/room-film.webp", pos: "50% 50%", film: { video: "/media/real/room.mp4", poster: "/assets/real/motion/room-film.webp" }, thumb: "/assets/real/motion/room-film.webp", thumbPos: "50% 50%", bookable: false, capacity: 5, minutes: 50, approved: true },
];

export const serviceById = (id: string) => services.find((s) => s.id === id);
export const serviceBySlug = (slug: string) => services.find((s) => s.slug === slug);
