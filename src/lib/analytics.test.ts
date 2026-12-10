import { describe, expect, test } from "bun:test";
import { isStudioPath } from "./analytics";

describe("analytics", () => {
  test("the studio hub is never measured", () => {
    for (const p of ["/he/studio", "/en/studio", "/he/studio/", "/he/studio/members/rec123", "/en/studio/money"]) {
      expect(isStudioPath(p)).toBe(true);
    }
  });
  test("public pages are measured", () => {
    for (const p of ["/", "/he/", "/en/schedule", "/he/pricing", "/he/studiophotos", "/en/about"]) {
      expect(isStudioPath(p)).toBe(false);
    }
  });
});
