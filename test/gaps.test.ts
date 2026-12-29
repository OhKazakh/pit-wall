import { describe, expect, it } from "vitest";
import { finishingOrder, gapsToLeader } from "../src/calc/gaps";
import { lap } from "./helpers";

describe("gapsToLeader", () => {
  it("measures each car against the first to finish the same lap", () => {
    const gaps = gapsToLeader([
      lap({ driver: "BBB", lap: 1, end: 91_250 }),
      lap({ driver: "AAA", lap: 1, end: 90_000 }),
      lap({ driver: "AAA", lap: 2, end: 180_000 }),
      lap({ driver: "BBB", lap: 2, end: 179_000 }),
    ]);
    expect(gaps).toEqual([
      { driver: "AAA", lap: 1, gap: 0, position: 1 },
      { driver: "BBB", lap: 1, gap: 1.3, position: 2 },
      { driver: "BBB", lap: 2, gap: 0, position: 1 },
      { driver: "AAA", lap: 2, gap: 1, position: 2 },
    ]);
  });

  it("skips laps that never finished", () => {
    const gaps = gapsToLeader([lap({ driver: "AAA", end: null }), lap({ driver: "BBB", end: 90_000 })]);
    expect(gaps).toEqual([{ driver: "BBB", lap: 2, gap: 0, position: 1 }]);
  });
});

describe("finishingOrder", () => {
  it("puts more laps first, then the earlier finish", () => {
    const order = finishingOrder([
      lap({ driver: "AAA", lap: 1, end: 90_000 }),
      lap({ driver: "AAA", lap: 2, end: 180_000 }),
      lap({ driver: "BBB", lap: 1, end: 91_000 }),
      lap({ driver: "BBB", lap: 2, end: 179_000 }),
      lap({ driver: "CCC", lap: 1, end: 85_000 }), // a lap down, though ahead on the clock
    ]);
    expect(order).toEqual(["BBB", "AAA", "CCC"]);
  });

  it("ignores an unfinished last lap", () => {
    const order = finishingOrder([
      lap({ driver: "AAA", lap: 1, end: 90_000 }),
      lap({ driver: "AAA", lap: 2, end: null }),
      lap({ driver: "BBB", lap: 1, end: 91_000 }),
    ]);
    expect(order).toEqual(["AAA", "BBB"]);
  });
});
