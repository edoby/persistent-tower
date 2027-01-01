import { ITEMS, ITEM_BY_ID } from "../data/items";
import { createRng, pickIndex } from "../sim/rng";
import type { Rarity } from "../sim/types";

export const SHOP_ODDS: Record<number, Record<Rarity, number>> = {
  1: { common: 0.75, rare: 0.25, epic: 0, legendary: 0 },
  2: { common: 0.65, rare: 0.3, epic: 0.05, legendary: 0 },
  3: { common: 0.54, rare: 0.35, epic: 0.1, legendary: 0.01 },
  4: { common: 0.5, rare: 0.3, epic: 0.15, legendary: 0.05 },
  5: { common: 0.4, rare: 0.3, epic: 0.2, legendary: 0.1 },
  6: { common: 0.3, rare: 0.3, epic: 0.25, legendary: 0.15 },
  7: { common: 0.2, rare: 0.3, epic: 0.3, legendary: 0.2 },
};

export function oddsForLevel(level: number): Record<Rarity, number> {
  return SHOP_ODDS[Math.min(7, Math.max(1, level))] ?? SHOP_ODDS[1]!;
}

export function xpToLevel(level: number): number {
  return 52 + (level - 1) * 4;
}

export function incomeForLevel(level: number): number {
  return 40 + 5 * level;
}

export function rerollCost(rerollsToday: number): number {
  return 3 + 2 * Math.max(0, rerollsToday - 14);
}

export function sellValue(defId: string): number {
  return Math.floor((ITEM_BY_ID[defId]?.cost ?? 0) / 2);
}

function rollRarity(rng: () => number, level: number): Rarity {
  const odds = oddsForLevel(level);
  const r = rng();
  let acc = 0;
  for (const rarity of ["legendary", "epic", "rare", "common"] as Rarity[]) {
    acc += odds[rarity];
    if (r <= acc) return rarity;
  }
  return "common";
}

export function rollShop(seed: number, level: number, packs: string[], slots: number): string[] {
  const rng = createRng(seed);
  const pool = ITEMS.filter((i) => packs.includes(i.pack) || i.pack === "neutral");
  const out: string[] = [];
  for (let i = 0; i < slots; i++) {
    const rarity = rollRarity(rng, level);
    const choices = pool.filter((p) => p.rarity === rarity);
    const bag = (choices.length ? choices : pool).filter((p) => !out.includes(p.id));
    const fallback = bag.length ? bag : pool;
    out.push(fallback[pickIndex(rng, fallback.length)]!.id);
  }
  return out;
}

export function levelHpGain(currentHp: number): number {
  if (currentHp >= 20000) return Math.max(1, Math.round(currentHp * 0.08));
  return Math.max(1, Math.round(currentHp * 0.3));
}

export function lifeLossForDay(day: number): number {
  if (day <= 2) return 1;
  if (day <= 4) return 2;
  return 3;
}
