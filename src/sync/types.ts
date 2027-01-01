import type { CombatModifier } from "../sim/types";
import type { GhostDef } from "../data/ghosts";

export interface DailyChallenge {
  id: string;
  title: string;
  vague: string;
  modifiers: CombatModifier[];
  recommendedHint: string;
  floor: number;
}

export interface DailyBundle {
  date: string;
  challenges: DailyChallenge[];
  ghosts: GhostDef[];
  guildNews: Array<{ guildTag: string; text: string }>;
  weeklyRaid: {
    id: string;
    title: string;
    vague: string;
    modifiers: CombatModifier[];
    needsDistinctDisciplines: number;
  };
}

export interface SyncClient {
  fetchDailyBundle(date: string): Promise<DailyBundle | null>;
  uploadQueue(entries: unknown[]): Promise<{ accepted: number }>;
}
