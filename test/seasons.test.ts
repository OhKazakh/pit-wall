import { expect, test } from "vitest";
import { dropIfEmpty, seasonsUpTo } from "../src/frontend/seasons";

test("before its first race the newest season is left out, so last season is offered first", () => {
  const seasons = seasonsUpTo(2027);
  expect(seasons).toEqual(["2027", "2026", "2025", "2024", "2023"]);
  expect(dropIfEmpty(seasons, "2027", 0)[0]).toBe("2026");
  expect(dropIfEmpty(seasons, "2027", 1)).toEqual(seasons);
  expect(dropIfEmpty(seasons, "2025", 0)).toEqual(seasons);
});
