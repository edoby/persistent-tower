import type { Discipline } from "../sim/types";

export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_DB = "persistent-tower";
export const SAVE_STORE = "saves";
export const SAVE_KEY = "account";

export interface VaultItem {
  uid: string;
  defId: string;
  stars: 0 | 1 | 2 | 3;
}

export interface JournalEntry {
  id: string;
  title: string;
  vague: string;
  truth: string | null;
  discoveredAt: string;
  source: "combat" | "guild" | "use";
}

export interface QueuedUpload {
  id: string;
  kind: "result" | "build" | "invite" | "discovery";
  payload: unknown;
  createdAt: string;
}

export interface ClimbState {
  active: boolean;
  mode: "casual" | "ranked";
  day: number;
  lives: number;
  trophies: number;
  gold: number;
  level: number;
  xp: number;
  maxHp: number;
  income: number;
  shop: string[];
  frozen: boolean;
  rerollsToday: number;
  perksChosen: string[];
  perkActive: string | null;
  packs: string[];
  tower: Array<string | null>;
  inventory: string[];
  lastResult: "win" | "loss" | null;
  encounter: string | null;
}

export interface AccountSave {
  schemaVersion: number;
  accountId: string;
  displayName: string;
  discipline: Discipline | null;
  mastery: Record<Discipline, number>;
  vault: VaultItem[];
  loadout: Array<string | null>;
  persistentGold: number;
  journal: JournalEntry[];
  guildId: string | null;
  guildCodex: JournalEntry[];
  pendingInvites: Array<{ ghostId: string; guildTag: string; queuedAt: string }>;
  uploads: QueuedUpload[];
  climb: ClimbState | null;
  elo: number;
  dailyClears: Record<string, boolean>;
  weeklyRaidClears: Record<string, boolean>;
  lastBundleDate: string | null;
  obscurityFloor: number;
  createdAt: string;
}

export function emptyMastery(): Record<Discipline, number> {
  return { poison: 0, shields: 0, crit: 0, summons: 0, tempo: 0 };
}

export function newAccount(name = "Wanderer"): AccountSave {
  const starter = [
    "oak-club",
    "reed-bow",
    "bark-shield",
    "moss-salve",
    "venom-fang",
    "bone-knife",
    "quick-knife",
    "ember-wand",
    "spore-ring",
  ];
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    accountId: `local-${Math.random().toString(36).slice(2, 10)}`,
    displayName: name,
    discipline: null,
    mastery: emptyMastery(),
    vault: starter.map((defId, i) => ({ uid: `start-${i}-${defId}`, defId, stars: 0 })),
    loadout: [null, null, null, null, null, null],
    persistentGold: 40,
    journal: [],
    guildId: null,
    guildCodex: [],
    pendingInvites: [],
    uploads: [],
    climb: null,
    elo: 1000,
    dailyClears: {},
    weeklyRaidClears: {},
    lastBundleDate: null,
    obscurityFloor: 1,
    createdAt: new Date().toISOString(),
  };
}

export function migrateSave(raw: unknown): AccountSave {
  if (!raw || typeof raw !== "object") return newAccount();
  const save = raw as AccountSave;
  if (save.schemaVersion === SAVE_SCHEMA_VERSION) return save;
  const fresh = newAccount(save.displayName || "Wanderer");
  return { ...fresh, ...save, schemaVersion: SAVE_SCHEMA_VERSION };
}
