import { CHALLENGE_LIBRARY } from "../data/challenges";
import { GHOST_POOL, pickGhosts } from "../data/ghosts";
import { GUILDS } from "../data/guilds";
import { hashSeed } from "../sim/rng";
import type { DailyBundle } from "./types";

export function utcDateString(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function generateDailyBundle(date: string, playerPower = 12): DailyBundle {
  const seed = hashSeed([date, "persistent-tower"]);
  const a = CHALLENGE_LIBRARY[seed % CHALLENGE_LIBRARY.length]!;
  const b = CHALLENGE_LIBRARY[(seed >>> 3) % CHALLENGE_LIBRARY.length]!;
  const challenges = a.id === b.id ? [a, CHALLENGE_LIBRARY[(seed >>> 5) % CHALLENGE_LIBRARY.length]!] : [a, b];
  if (!challenges.some((c) => c.id === "open-yard") && challenges.length < 3) {
    challenges.unshift(CHALLENGE_LIBRARY[0]!);
  }
  return {
    date,
    challenges,
    ghosts: pickGhosts(playerPower, 5, seed).length ? pickGhosts(playerPower, 5, seed) : GHOST_POOL.slice(0, 5),
    guildNews: GUILDS.flatMap((g) => g.news.map((text) => ({ guildTag: g.tag, text }))),
    weeklyRaid: {
      id: `raid-${date.slice(0, 8)}`,
      title: "Weekly Root Raid",
      vague: "The deepest modifier this week. One tower is rarely enough.",
      modifiers: CHALLENGE_LIBRARY.find((c) => c.id === "stacked-misery")!.modifiers,
      needsDistinctDisciplines: 3,
    },
  };
}

export async function fetchDailyBundle(date: string): Promise<DailyBundle> {
  const urls = [
    `./daily/${date}.json`,
    `${__PAGES_ORIGIN__}/daily/${date}.json`,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (res.ok) {
        const remote = (await res.json()) as DailyBundle;
        if (!remote.ghosts?.length) remote.ghosts = generateDailyBundle(date).ghosts;
        return remote;
      }
    } catch {
      // offline or missing file
    }
  }
  const cached = localStorage.getItem(`pt.daily.${date}`);
  if (cached) return JSON.parse(cached) as DailyBundle;
  return generateDailyBundle(date);
}

export function cacheDailyBundle(bundle: DailyBundle): void {
  localStorage.setItem(`pt.daily.${bundle.date}`, JSON.stringify(bundle));
}
