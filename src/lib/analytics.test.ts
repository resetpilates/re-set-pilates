import { describe, expect, test } from "bun:test";
import { NOT_FOR_AD_PIXELS, isStudioPath, sendableParams } from "./analytics";

describe("what Tag Manager (the ad pixels) may receive", () => {
  test("health, body, training profile and chat events never go to the ad pixels", () => {
    for (const e of ["health_declared", "checkin_submit", "milestone_earned", "progress_view", "onboarding_complete", "chat_question"] as const)
      expect(NOT_FOR_AD_PIXELS.has(e)).toBe(true);
  });
  test("marketing events still do", () => {
    for (const e of ["whatsapp_click", "lead_form_submit", "booking_confirmed", "book_reformer_click"] as const)
      expect(NOT_FOR_AD_PIXELS.has(e)).toBe(false);
  });
  test("the studio hub is recognised in both languages", () => {
    expect(isStudioPath("/he/studio")).toBe(true);
    expect(isStudioPath("/en/studio/members/rec1")).toBe(true);
    expect(isStudioPath("/he/schedule")).toBe(false);
  });
});

describe("what GA4 may receive", () => {
  test("a health declaration is counted with no details, whatever the caller passes", () => {
    expect(sendableParams("health_declared", { clearance: true })).toEqual({});
    expect(sendableParams("checkin_submit", { pain: 3 })).toEqual({});
  });
  test("other events keep their details", () => {
    expect(sendableParams("class_way", { way: "group" })).toEqual({ way: "group" });
  });
});
