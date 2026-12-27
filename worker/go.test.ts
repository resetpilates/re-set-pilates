import { expect, test } from "bun:test";
import { go } from "./index";

const at = (slug: string, now: Date) => go(slug, new URL(`https://resetpilates.org/go/${slug}`), now).headers.get("location")!;

test("/go/offer (the flyer's QR) opens WhatsApp with the intro offer written while the offer runs", () => {
  const to = new URL(at("offer", new Date("2027-01-10T10:00:00Z")));
  expect(to.origin + to.pathname).toBe("https://wa.me/972508371101");
  expect(to.searchParams.get("text")).toBe("היי! אשמח לממש את מבצע ההיכרות: 3 אימונים ב־₪100.");
});

test("/go/offer opens the price list once the offer has ended", () => {
  expect(at("offer", new Date("2027-02-01T10:00:00Z"))).toBe("https://resetpilates.org/he/pricing");
});
