import { expect, test } from "vitest";
import { lapTable } from "../src/calc/laps";
import type { CompactSession, LapRow } from "../src/data/session";

const ends = (laps: LapRow[]) =>
  lapTable({ info: { type: "Race" }, drivers: [], laps, stints: [], pits: [], messages: [] } as unknown as CompactSession)
    .map((l) => l.end);

test("an untimed lap ends when the driver's next lap starts", () => {
  expect(ends([
    [1, 5, 1_000, null, null, null, null, 0],
    [1, 6, 91_000, 90, null, null, null, 0],
  ])).toEqual([91_000, 181_000]);
});

test("an untimed lap before a missing row has no end", () => {
  expect(ends([
    [1, 5, 1_000, null, null, null, null, 0],
    [1, 7, 181_000, 90, null, null, null, 0],
  ])).toEqual([null, 271_000]);
});
