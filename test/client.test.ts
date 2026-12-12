import { describe, expect, it } from "vitest";
import { OpenF1, type Reply } from "../src/openf1/client";

const reply = (status: number, body: unknown = [], retryAfter?: string): Reply => ({
  status,
  headers: { get: (name) => (name === "Retry-After" ? (retryAfter ?? null) : null) },
  json: async () => body,
});

// A client fed canned replies, recording the URLs asked for and the waits slept.
function setup(replies: Reply[]) {
  const urls: string[] = [];
  const waits: number[] = [];
  const api = new OpenF1(
    async (url) => {
      urls.push(url);
      return replies[Math.min(urls.length - 1, replies.length - 1)];
    },
    async (ms) => {
      waits.push(ms);
    },
  );
  return { api, urls, waits };
}

describe("OpenF1 client", () => {
  it("builds the query from the params", async () => {
    const { api, urls } = setup([reply(200, [{ a: 1 }])]);
    expect(await api.get("laps", { session_key: 9, driver_number: 4 })).toEqual([{ a: 1 }]);
    expect(urls[0]).toBe("https://api.openf1.org/v1/laps?session_key=9&driver_number=4");
  });

  it("treats a 404 as an empty result without retrying", async () => {
    const { api, urls } = setup([reply(404)]);
    expect(await api.get("pit", { session_key: 1 })).toEqual([]);
    expect(urls).toHaveLength(1);
  });

  it("returns an empty list when the body is not an array", async () => {
    const { api } = setup([reply(200, { detail: "oops" })]);
    expect(await api.get("laps", { session_key: 1 })).toEqual([]);
  });

  it("retries a 429 after the Retry-After delay, capped at the resolver budget", async () => {
    const { api, urls, waits } = setup([reply(429, [], "2"), reply(503, [], "60"), reply(200, [{ ok: true }])]);
    expect(await api.get("laps", { session_key: 1 })).toEqual([{ ok: true }]);
    expect(urls).toHaveLength(3);
    expect(waits).toContain(2000);
    expect(waits).toContain(8000);
  });

  it("backs off exponentially when there is no Retry-After header", async () => {
    const { api, waits } = setup([reply(500), reply(500), reply(200)]);
    await api.get("laps", { session_key: 1 });
    expect(waits.filter((w) => w >= 1000)).toEqual([1000, 2000]);
  });

  it("gives up after four tries without a pointless final wait", async () => {
    const { api, urls, waits } = setup([reply(429, [], "5")]);
    await expect(api.get("laps", { session_key: 1 })).rejects.toThrow(/Try again in a minute/);
    expect(urls).toHaveLength(4);
    expect(waits.filter((w) => w >= 1000)).toHaveLength(3);
  });

  it("throws on other client errors instead of retrying", async () => {
    const { api, urls } = setup([reply(403)]);
    await expect(api.get("laps", { session_key: 1 })).rejects.toThrow("OpenF1 answered 403 for laps.");
    expect(urls).toHaveLength(1);
  });
});
