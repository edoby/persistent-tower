import type { SyncClient } from "./types";
import { fetchDailyBundle } from "./bundle";

/** Local/mock sync. Replace with a small HTTPS server later; see README. */
export const mockSync: SyncClient = {
  async fetchDailyBundle(date: string) {
    return fetchDailyBundle(date);
  },
  async uploadQueue(entries: unknown[]) {
    const prev = JSON.parse(localStorage.getItem("pt.mock.uploads") || "[]") as unknown[];
    localStorage.setItem("pt.mock.uploads", JSON.stringify([...prev, ...entries]));
    return { accepted: entries.length };
  },
};
