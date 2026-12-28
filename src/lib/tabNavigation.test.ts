import { expect, test } from "bun:test";
import { tabIndexForKey } from "./tabNavigation";

test("date tabs follow visual direction and wrap in English and Hebrew", () => {
  expect(tabIndexForKey("ArrowRight", 1, 4)).toBe(2);
  expect(tabIndexForKey("ArrowLeft", 0, 4)).toBe(3);
  expect(tabIndexForKey("ArrowRight", 1, 4, true)).toBe(0);
  expect(tabIndexForKey("ArrowLeft", 3, 4, true)).toBe(0);
  expect(tabIndexForKey("Home", 3, 4, true)).toBe(0);
  expect(tabIndexForKey("End", 0, 4, true)).toBe(3);
  expect(tabIndexForKey("Tab", 0, 4)).toBeNull();
  expect(tabIndexForKey("ArrowRight", 0, 0)).toBeNull();
});
