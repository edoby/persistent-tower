import type { Discipline, TowerBuild } from "../sim/types";

export interface GhostDef extends TowerBuild {
  id: string;
  power: number;
  owner: string;
}

function g(
  id: string,
  owner: string,
  discipline: Discipline,
  guildTag: string | null,
  mastery: number,
  maxHp: number,
  power: number,
  items: Array<[string, number, 0 | 1 | 2 | 3]>,
): GhostDef {
  return {
    id,
    owner,
    name: owner,
    discipline,
    guildTag,
    mastery,
    maxHp,
    power,
    items: items.map(([defId, slot, stars]) => ({
      uid: `${id}-${slot}`,
      defId,
      stars,
      slot,
    })),
  };
}

export const GHOST_POOL: GhostDef[] = [
  g("gh-1", "Mira", "poison", "OAK", 4, 520, 12, [
    ["venom-fang", 0, 0],
    ["spore-ring", 1, 0],
    ["reed-bow", 2, 0],
    ["moss-salve", 3, 0],
    ["oak-club", 4, 0],
    ["bone-knife", 5, 0],
  ]),
  g("gh-2", "Bram", "shields", "SAP", 6, 700, 16, [
    ["bark-shield", 0, 1],
    ["iron-bulwark", 1, 0],
    ["moss-salve", 2, 0],
    ["oak-club", 3, 0],
    ["reed-bow", 4, 0],
    ["honing-stone", 5, 0],
  ]),
  g("gh-3", "Nim", "tempo", null, 2, 500, 11, [
    ["quick-knife", 0, 0],
    ["tempo-drum", 1, 0],
    ["reed-bow", 2, 0],
    ["bone-knife", 3, 0],
    ["oak-club", 4, 0],
    ["moss-salve", 5, 0],
  ]),
  g("gh-4", "Rook", "crit", "OAK", 8, 640, 18, [
    ["keen-edge", 0, 1],
    ["hawk-charm", 1, 0],
    ["bone-knife", 2, 0],
    ["cinder-bow", 3, 0],
    ["honing-stone", 4, 0],
    ["reed-bow", 5, 0],
  ]),
  g("gh-5", "Pell", "summons", "NEST", 5, 580, 15, [
    ["sprite-totem", 0, 0],
    ["sprite-nest", 1, 0],
    ["sapling-call", 2, 0],
    ["bark-shield", 3, 0],
    ["moss-salve", 4, 0],
    ["oak-club", 5, 0],
  ]),
  g("gh-6", "Ivo", "poison", "SAP", 9, 800, 22, [
    ["briar-lash", 0, 1],
    ["spore-ring", 1, 1],
    ["venom-fang", 2, 1],
    ["night-glass", 3, 0],
    ["bark-shield", 4, 0],
    ["moss-salve", 5, 0],
  ]),
  g("gh-7", "Sera", "shields", null, 3, 610, 13, [
    ["bark-shield", 0, 0],
    ["iron-bulwark", 1, 0],
    ["oak-heart", 2, 0],
    ["moss-salve", 3, 0],
    ["reed-bow", 4, 0],
    ["oak-club", 5, 0],
  ]),
  g("gh-8", "Calder", "crit", "NEST", 7, 660, 19, [
    ["war-horn", 0, 0],
    ["keen-edge", 1, 0],
    ["hawk-charm", 2, 0],
    ["twin-cast", 3, 0],
    ["bone-knife", 4, 0],
    ["cinder-bow", 5, 0],
  ]),
  g("gh-9", "Wynn", "tempo", "OAK", 5, 540, 14, [
    ["pulse-rod", 0, 0],
    ["quick-knife", 1, 1],
    ["tempo-drum", 2, 0],
    ["reed-bow", 3, 0],
    ["storm-needle", 4, 0],
    ["moss-salve", 5, 0],
  ]),
  g("gh-10", "Hearth", "summons", "SAP", 4, 600, 15, [
    ["sprite-totem", 0, 1],
    ["sapling-call", 1, 0],
    ["sprite-nest", 2, 0],
    ["leech-amulet", 3, 0],
    ["bark-shield", 4, 0],
    ["oak-club", 5, 0],
  ]),
];

export function pickGhosts(power: number, count: number, seed: number): GhostDef[] {
  const ranked = [...GHOST_POOL].sort((a, b) => {
    const da = Math.abs(a.power - power) + ((seed + a.power) % 3);
    const db = Math.abs(b.power - power) + ((seed + b.power) % 3);
    return da - db;
  });
  const weaker = ranked.filter((g) => g.power <= power + 1);
  const stronger = ranked.filter((g) => g.power > power + 1);
  const mixed = [...weaker.slice(0, Math.ceil(count / 2)), ...stronger.slice(0, Math.floor(count / 2))];
  return mixed.slice(0, count);
}
