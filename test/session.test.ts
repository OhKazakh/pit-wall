import { expect, test } from "vitest";
import { loadSession } from "../src/data/session";
import type { OpenF1 } from "../src/openf1/client";

test("a stored session with a lost lap chunk is read again, not served short", async () => {
  const saved = new Map<string, unknown>([["session:1:v1", { chunks: 2 }], ["session:1:v1:laps:0", []]]);
  const store = { get: async <T>(key: string) => saved.get(key) as T | undefined, set: async () => {} };
  const asked: string[] = [];
  const api = { get: async (path: string) => (asked.push(path), []) } as unknown as OpenF1;
  await expect(loadSession(1, api, store)).rejects.toThrow("OpenF1 has no session 1.");
  expect(asked).toEqual(["sessions"]);
});
