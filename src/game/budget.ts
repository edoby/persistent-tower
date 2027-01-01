import { ITEM_BY_ID } from "../data/items";
import type { AccountSave, VaultItem } from "./schema";

export function itemBudgetCost(item: VaultItem): number {
  const def = ITEM_BY_ID[item.defId];
  if (!def) return 99;
  return def.budget + item.stars;
}

export function loadoutBudget(save: AccountSave): { used: number; cap: number } {
  const cap = 18;
  let used = 0;
  for (const uid of save.loadout) {
    if (!uid) continue;
    const item = save.vault.find((v) => v.uid === uid);
    if (item) used += itemBudgetCost(item);
  }
  return { used, cap };
}

export function canPlace(save: AccountSave, uid: string, slot: number): boolean {
  const item = save.vault.find((v) => v.uid === uid);
  if (!item) return false;
  const next = [...save.loadout];
  next[slot] = uid;
  let used = 0;
  const seen = new Set<string>();
  for (const id of next) {
    if (!id) continue;
    if (seen.has(id)) return false;
    seen.add(id);
    const v = save.vault.find((x) => x.uid === id);
    if (v) used += itemBudgetCost(v);
  }
  return used <= 18;
}
