import { expect, test } from "vitest";
import { lapTable } from "../src/calc/laps";
import { pitStops } from "../src/calc/pits";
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

test("following the safety car through the pit lane is not a stop, but stopping on the way is", () => {
  const rows = (car: number): LapRow[] => [1, 2, 3, 4].map((n) => [car, n, (n - 1) * 100_000, 100, null, null, null, n === 3 ? 1 : 0]);
  const session = {
    info: { type: "Race" },
    drivers: [],
    laps: [...rows(1), ...rows(2)],
    stints: [],
    // Both leave the pit lane on lap 3; only car 2 stood still.
    pits: [[1, 2, 205_000, 15, null], [2, 2, 210_000, 20, 2.5]],
    messages: [
      [50_000, null, null, null, "SAFETY CAR DEPLOYED"],
      [150_000, null, null, null, "SAFETY CAR THROUGH THE PIT LANE"],
      [350_000, "CLEAR", "Track", null, "TRACK CLEAR"],
    ],
  } as unknown as CompactSession;
  const visits = lapTable(session).filter((l) => l.pitIn || l.pitOut).map((l) => [l.car, l.lap]);
  expect(visits).toEqual([[2, 2], [2, 3]]);
  expect(pitStops(session).map((s) => s.car)).toEqual([2]);
});
