import { mkdirSync, writeFileSync } from "node:fs";

// Keep in sync with src/sync/bundle.ts generateDailyBundle for static hosting.
const CHALLENGES = [
  { id: "open-yard", title: "Open Yard", vague: "A plain fight. Learn the tower.", modifiers: [], recommendedHint: "Any craft can walk this yard.", floor: 1 },
  { id: "no-walls", title: "Bare Stone", vague: "Walls do not rise today.", modifiers: [{ id: "shields-off", rule: "shieldsDisabled", label: "Shields disabled" }], recommendedHint: "A Poison master's build still finds a way through bare stone.", floor: 2 },
  { id: "sweet-venom", title: "Sweet Venom", vague: "Sickness feeds the other tower.", modifiers: [{ id: "poison-heal", rule: "poisonHealsEnemy", label: "Poison heals the enemy" }], recommendedHint: "A Shields master's build waits this one out.", floor: 3 },
  { id: "slow-bells", title: "Slow Bells", vague: "Only the patient pieces keep time.", modifiers: [{ id: "slow-only", rule: "onlySlowFire", params: { minCooldown: 3 }, label: "Only items with cooldowns over 3s fire" }], recommendedHint: "A Tempo master's usual rush will not ring these bells.", floor: 3 },
  { id: "stacked-misery", title: "Stacked Misery", vague: "Two sufferings at once.", modifiers: [{ id: "shields-off", rule: "shieldsDisabled", label: "Shields disabled" }, { id: "slow-only", rule: "onlySlowFire", params: { minCooldown: 3 }, label: "Only items with cooldowns over 3s fire" }], recommendedHint: "A single craft rarely clears stacked misery. Guild raids field other builds beside yours.", floor: 5 },
];

function hashSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function bundleFor(date) {
  const seed = hashSeed(`${date}|persistent-tower`);
  const a = CHALLENGES[seed % CHALLENGES.length];
  const b = CHALLENGES[(seed >>> 3) % CHALLENGES.length];
  const challenges = a.id === b.id ? [a, CHALLENGES[(seed >>> 5) % CHALLENGES.length]] : [a, b];
  if (!challenges.some((c) => c.id === "open-yard")) challenges.unshift(CHALLENGES[0]);
  return {
    date,
    challenges,
    ghosts: [
      { id: "gh-1", owner: "Mira", name: "Mira", discipline: "poison", guildTag: "OAK", mastery: 4, maxHp: 520, power: 12, items: [{ uid: "gh-1-0", defId: "venom-fang", stars: 0, slot: 0 }, { uid: "gh-1-1", defId: "spore-ring", stars: 0, slot: 1 }, { uid: "gh-1-2", defId: "reed-bow", stars: 0, slot: 2 }, { uid: "gh-1-3", defId: "moss-salve", stars: 0, slot: 3 }, { uid: "gh-1-4", defId: "oak-club", stars: 0, slot: 4 }, { uid: "gh-1-5", defId: "bone-knife", stars: 0, slot: 5 }] },
      { id: "gh-2", owner: "Bram", name: "Bram", discipline: "shields", guildTag: "SAP", mastery: 6, maxHp: 700, power: 16, items: [{ uid: "gh-2-0", defId: "bark-shield", stars: 1, slot: 0 }, { uid: "gh-2-1", defId: "iron-bulwark", stars: 0, slot: 1 }, { uid: "gh-2-2", defId: "moss-salve", stars: 0, slot: 2 }, { uid: "gh-2-3", defId: "oak-club", stars: 0, slot: 3 }, { uid: "gh-2-4", defId: "reed-bow", stars: 0, slot: 4 }, { uid: "gh-2-5", defId: "honing-stone", stars: 0, slot: 5 }] },
      { id: "gh-3", owner: "Nim", name: "Nim", discipline: "tempo", guildTag: null, mastery: 2, maxHp: 500, power: 11, items: [{ uid: "gh-3-0", defId: "quick-knife", stars: 0, slot: 0 }, { uid: "gh-3-1", defId: "tempo-drum", stars: 0, slot: 1 }, { uid: "gh-3-2", defId: "reed-bow", stars: 0, slot: 2 }, { uid: "gh-3-3", defId: "bone-knife", stars: 0, slot: 3 }, { uid: "gh-3-4", defId: "oak-club", stars: 0, slot: 4 }, { uid: "gh-3-5", defId: "moss-salve", stars: 0, slot: 5 }] },
      { id: "gh-4", owner: "Rook", name: "Rook", discipline: "crit", guildTag: "OAK", mastery: 8, maxHp: 640, power: 18, items: [{ uid: "gh-4-0", defId: "keen-edge", stars: 1, slot: 0 }, { uid: "gh-4-1", defId: "hawk-charm", stars: 0, slot: 1 }, { uid: "gh-4-2", defId: "bone-knife", stars: 0, slot: 2 }, { uid: "gh-4-3", defId: "cinder-bow", stars: 0, slot: 3 }, { uid: "gh-4-4", defId: "honing-stone", stars: 0, slot: 4 }, { uid: "gh-4-5", defId: "reed-bow", stars: 0, slot: 5 }] },
      { id: "gh-5", owner: "Pell", name: "Pell", discipline: "summons", guildTag: "NEST", mastery: 5, maxHp: 580, power: 15, items: [{ uid: "gh-5-0", defId: "sprite-totem", stars: 0, slot: 0 }, { uid: "gh-5-1", defId: "sprite-nest", stars: 0, slot: 1 }, { uid: "gh-5-2", defId: "sapling-call", stars: 0, slot: 2 }, { uid: "gh-5-3", defId: "bark-shield", stars: 0, slot: 3 }, { uid: "gh-5-4", defId: "moss-salve", stars: 0, slot: 4 }, { uid: "gh-5-5", defId: "oak-club", stars: 0, slot: 5 }] },
    ],
    guildNews: [
      { guildTag: "OAK", text: "Oak Circle posted a weekly raid window." },
      { guildTag: "SAP", text: "Night Sap cleared a modifier solo players bounced off." },
      { guildTag: "NEST", text: "High Nest is recruiting a Tempo player without saying so." },
    ],
    weeklyRaid: {
      id: `raid-${date.slice(0, 8)}`,
      title: "Weekly Root Raid",
      vague: "The deepest modifier this week. One tower is rarely enough.",
      modifiers: CHALLENGES.find((c) => c.id === "stacked-misery").modifiers,
      needsDistinctDisciplines: 3,
    },
  };
}

mkdirSync("public/daily", { recursive: true });
const dates = [];
const start = new Date();
for (let i = -1; i < 60; i++) {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i));
  const key = d.toISOString().slice(0, 10);
  dates.push(key);
  writeFileSync(`public/daily/${key}.json`, JSON.stringify(bundleFor(key), null, 2));
}
writeFileSync("public/daily/index.json", JSON.stringify({ dates }, null, 2));
console.log(`Wrote ${dates.length} daily bundles`);
