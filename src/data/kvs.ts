import { fetch } from "@forge/api";
import { kvs } from "@forge/kvs";
import { OpenF1 } from "../openf1/client";
import type { Store } from "./session";

export const store: Store = {
  async get<T>(key: string) {
    return (await kvs.get<T>(key)) ?? undefined;
  },
  async set(key, value, ttlDays) {
    await kvs.set(key, value, ttlDays > 0 ? { ttl: { value: ttlDays, unit: "DAYS" } } : undefined);
  },
};

const CLAIM_MS = 5 * 60 * 1000;

// Takes a key for one caller. Forge refuses a second write to an existing key, so only one wins.
export async function claim(key: string): Promise<boolean> {
  try {
    await kvs.set(key, { at: Date.now() }, { keyPolicy: "FAIL_IF_EXISTS", ttl: { value: 5, unit: "MINUTES" } });
    return true;
  } catch (error) {
    const held = await kvs.get<{ at: number }>(key);
    if (!held) throw error; // not a clash, a real failure
    if (Date.now() - held.at < CLAIM_MS) return false;
    // Expiry in Forge can lag. A claim this old belongs to a call that died, so take it over.
    await kvs.set(key, { at: Date.now() });
    return true;
  }
}

export const release = (key: string) => kvs.delete(key);

// Forge's fetch goes through the egress allow-list in the manifest (api.openf1.org).
export const openf1 = () => new OpenF1((url) => fetch(url));
