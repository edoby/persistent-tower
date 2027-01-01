export type Side = "player" | "enemy";

export type Discipline = "poison" | "shields" | "crit" | "summons" | "tempo";

export type ItemTag =
  | "melee"
  | "ranged"
  | "spell"
  | "magic"
  | "shield"
  | "heal"
  | "poison"
  | "burn"
  | "bleed"
  | "shock"
  | "freeze"
  | "summon"
  | "tempo"
  | "crit"
  | "support";

export type Rarity = "common" | "rare" | "epic" | "legendary";

export type TriggerKind =
  | "cooldown"
  | "startOfCombat"
  | "onCrit"
  | "everyN"
  | "whenAllyFires";

export interface ItemAbility {
  kind: TriggerKind;
  n?: number;
  /** Opaque effect id resolved by the sim. */
  effect: string;
  value?: number;
  value2?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  rarity: Rarity;
  cost: number;
  budget: number;
  cooldown: number;
  damage: number;
  critChance: number;
  multicast: number;
  poison: number;
  burn: number;
  bleed: number;
  shock: number;
  shield: number;
  heal: number;
  lifesteal: boolean;
  freeze: number;
  charges?: number;
  tags: ItemTag[];
  pack: string;
  discipline?: Discipline;
  ability?: ItemAbility;
  secret?: string;
  vague: string;
  readable: string;
}

export interface LoadoutItem {
  uid: string;
  defId: string;
  stars: 0 | 1 | 2 | 3;
  slot: number;
}

export interface TowerBuild {
  name: string;
  discipline: Discipline | "none";
  guildTag: string | null;
  mastery: number;
  maxHp: number;
  items: LoadoutItem[];
  perks?: string[];
}

export interface CombatModifier {
  id: string;
  /** Data-driven rule key interpreted by the sim. */
  rule: string;
  params?: Record<string, number | string | boolean>;
  label: string;
}

export interface CombatInput {
  seed: number;
  player: TowerBuild;
  enemy: TowerBuild;
  modifiers: CombatModifier[];
  playerMastery: Partial<Record<Discipline, number>>;
}

export type LogKind =
  | "start"
  | "trigger"
  | "hit"
  | "crit"
  | "shield"
  | "heal"
  | "poison"
  | "burn"
  | "bleed"
  | "shock"
  | "freeze"
  | "summon"
  | "suddenDeath"
  | "death"
  | "end"
  | "synergy"
  | "modifier";

export interface CombatLogEntry {
  t: number;
  kind: LogKind;
  side?: Side;
  slot?: number;
  itemId?: string;
  text: string;
  playerHp: number;
  enemyHp: number;
  playerShield: number;
  enemyShield: number;
}

export interface CombatResult {
  winner: Side | "draw";
  duration: number;
  log: CombatLogEntry[];
  playerHp: number;
  enemyHp: number;
  discoveries: string[];
  itemStats: Record<string, { triggers: number; damage: number }>;
  seed: number;
}

export const SLOT_COUNT = 6;
export const MIN_COOLDOWN = 1.0;
export const MAX_TRIGGERS_PER_SEC = 10;
export const CRIT_CAP = 1;
export const CRIT_MULTIPLIER = 2;
export const SUDDEN_DEATH_AT = 40;
export const TICK = 0.1;
