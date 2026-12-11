// Limited-time launch offer shown on the home page (components rendered in src/pages/Home.tsx).
// It is pure marketing framing on top of the free first class that already exists (schedule.ts freeTrial):
// no price changes and nothing to mirror in Airtable. The band hides itself once endsOn has passed, so it
// can never make a stale promise — to end the push early, set enabled to false; to extend it, move endsOn.
export const promo = {
  enabled: true,
  // The real deadline for the opening offer, Asia/Jerusalem. Set by the studio.
  endsOn: "2026-12-31",
} as const;
