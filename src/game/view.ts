import { ITEM_BY_ID } from "../data/items";
import { SYNERGY_BY_ID } from "../data/synergies";
import type { AccountSave } from "./schema";
import type { ItemDef } from "../sim/types";

export function tooltipFor(def: ItemDef, save: AccountSave, floor: number): string {
  const mastered = save.discipline && def.discipline === save.discipline && (save.mastery[save.discipline] ?? 0) >= 6;
  const known = save.journal.some((j) => j.id === def.secret);
  if (mastered) {
    return `${def.readable} CD ${def.cooldown}s · dmg ${def.damage} · budget ${def.budget}.`;
  }
  if (floor <= 1) return def.readable;
  if (known && def.secret) return `${def.vague} ${SYNERGY_BY_ID[def.secret]?.vague ?? ""}`;
  return def.vague;
}

export function journalTruth(save: AccountSave, id: string, truth: string): string | null {
  const syn = SYNERGY_BY_ID[id];
  if (!syn) return save.discipline ? truth : null;
  if (save.discipline && syn.discipline === save.discipline && (save.mastery[save.discipline] ?? 0) >= 3) {
    return truth;
  }
  return null;
}

export function itemName(defId: string): string {
  return ITEM_BY_ID[defId]?.name ?? defId;
}
