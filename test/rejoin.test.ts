import { expect, test } from "vitest";
import { lapTable } from "../src/calc/laps";
import { pitWindow, rejoin, stopLosses, typicalLoss } from "../src/calc/rejoin";
import { lap } from "./helpers";
import { monza } from "./monza";

test("Monza 2025: a green-flag stop cost 24.7 s, the median of 19 stops", () => {
  const losses = stopLosses(lapTable(monza()));
  expect(typicalLoss(losses, false)).toEqual({ seconds: 24.7, stops: 19 });
  // STR's slow stop and OCO's served penalty are in the list but don't move the median.
  expect(losses.find((l) => l.driver === "STR")?.loss).toBe(38.8);
});

test("Monza 2025: pitting NOR on lap 46 puts him third, as it did", () => {
  const r = rejoin(lapTable(monza()), "NOR", 46);
  expect(r).toMatchObject({
    positionBefore: 1,
    projectedPosition: 3,
    carAhead: { driver: "PIA", gap: 3.1 },
    carBehind: { driver: "LEC", gap: 1.1 },
    actual: { pittedThisLap: true, loss: 26.7, positionAfter: 3 },
  });
});

test("Monza 2025: the pit window has the agent's rejoin position for each lap but the last", () => {
  const laps = lapTable(monza());
  const window = pitWindow(laps, ["NOR"]);
  expect(window.map((p) => p.lap)).toEqual(Array.from({ length: 52 }, (_, i) => i + 1));
  expect(window[45]).toEqual({ driver: "NOR", lap: 46, position: 3 });
  expect(window[29].position).toBe(rejoin(laps, "NOR", 30)?.projectedPosition);
});

test("the pit window leaves out safety car laps and a lapped car's own last lap", () => {
  const laps = lapTable(monza()).filter((l) => l.driver !== "NOR" || l.lap <= 50);
  const slow = laps.map((l) => (l.lap === 30 ? { ...l, status: "4" } : l));
  const window = pitWindow(slow, ["NOR"]).map((p) => p.lap);
  expect(window).not.toContain(30);
  expect(window.at(-1)).toBe(49);
});

test("a lap the driver never finished has no rejoin", () => {
  expect(rejoin(lapTable(monza()), "NOR", 99)).toBeNull();
});

test("a stop's loss is in-lap plus out-lap less two laps at the car's pace before it", () => {
  const before = [1, 2, 3, 4, 5].map((n) => lap({ lap: n, time: 90, start: (n - 1) * 90_000, end: n * 90_000 }));
  const inLap = lap({ lap: 6, time: 100, pitIn: true, accurate: false, start: 450_000, end: 550_000 });
  const outLap = lap({ lap: 7, time: 105, pitOut: true, accurate: false, start: 550_000, end: 655_000 });
  expect(stopLosses([...before, inLap, outLap])).toEqual([{ driver: "AAA", lap: 6, loss: 25, neutralised: false }]);
});

// Five cars 2 s apart lap in 90 s, then in 140 s behind a safety car on laps 6 and 7. AAA stops on lap 6.
const safetyCar = (stopCost: number) =>
  ["AAA", "BBB", "CCC", "DDD", "EEE"].flatMap((driver, i) =>
    [1, 2, 3, 4, 5, 6, 7].map((n) => {
      const stops = driver === "AAA";
      const cost = stops ? (n === 6 ? 2 : n === 7 ? stopCost : 0) : 0;
      const end = 1000 * (90 * Math.min(n, 5) + 140 * Math.max(n - 5, 0) + 2 * i + cost);
      return lap({ car: i + 1, driver, lap: n, time: (n > 5 ? 140 : 90) + cost, end, status: n > 5 ? "4" : "1", pitIn: stops && n === 6, pitOut: stops && n === 7 });
    }),
  );

test("a safety car stop is measured against the cars that stayed out, not green-flag pace", () => {
  const laps = safetyCar(5);
  expect(stopLosses(laps)).toEqual([{ driver: "AAA", lap: 6, loss: 5, neutralised: true }]);
  // Against 90 s laps the stop would look like 105 s and put any car last.
  expect(rejoin(laps, "BBB", 6)).toMatchObject({ pitLoss: { seconds: 5, stops: 1 }, projectedPosition: 4 });
  expect(typicalLoss(stopLosses(safetyCar(-3)), true)).toEqual({ seconds: 0, stops: 1 });
});
