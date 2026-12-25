import { expect, test } from "vitest";
import { lapTable, type LapRecord } from "../src/calc/laps";
import { undercuts } from "../src/calc/undercuts";
import { lap } from "./helpers";
import { monza } from "./monza";

// AAA leads BBB by 1 s. BBB stops on lap 10 and AAA answers on lap 12, losing more time.
const duel = (over: (l: LapRecord) => Partial<LapRecord> = () => ({}), aaaLoss = 22) =>
  Array.from({ length: 15 }, (_, i) => i + 1).flatMap((n) => {
    const aaa = lap({ car: 1, driver: "AAA", lap: n, end: 1000 * (90 * n + (n >= 13 ? aaaLoss : 0)), pitIn: n === 12, pitOut: n === 13 });
    const bbb = lap({ car: 2, driver: "BBB", lap: n, end: 1000 * (90 * n + (n <= 10 ? 1 : 16)), pitIn: n === 10, pitOut: n === 11 });
    return [aaa, bbb].map((l) => ({ ...l, ...over(l) }));
  });

test("an undercut works when stopping first gets the car ahead once both have stopped", () => {
  expect(undercuts(duel())).toEqual([{ lap: 10, attacker: "BBB", defender: "AAA", gap: 1, replyLap: 12, worked: true }]);
  expect(undercuts(duel(undefined, 10))).toMatchObject([{ worked: false }]);
});

test("no undercut when the gap is too big, the stops share a lap or a safety car is out", () => {
  expect(undercuts(duel((l) => (l.driver === "BBB" ? { end: (l.end as number) + 3000 } : {})))).toEqual([]);
  expect(undercuts(duel((l) => (l.driver === "AAA" ? { pitIn: l.lap === 10 || l.lap === 12 } : {})))).toEqual([]);
  expect(undercuts(duel((l) => (l.driver === "AAA" ? { pitIn: l.lap === 9 || l.lap === 13 } : {})))).toEqual([]);
  expect(undercuts(duel((l) => (l.lap === 13 ? { status: "4" } : {})))).toEqual([]);
});

test("Monza 2025: STR stopped 2 laps before OCO and didn't get past", () => {
  expect(undercuts(lapTable(monza()))).toEqual([
    { lap: 49, attacker: "STR", defender: "OCO", gap: 2.3, replyLap: 51, worked: false },
  ]);
});
