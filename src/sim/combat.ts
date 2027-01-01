import { ITEM_BY_ID } from "../data/items";
import { SYNERGIES } from "../data/synergies";
import { createRng, pickIndex } from "./rng";
import type {
  CombatInput,
  CombatLogEntry,
  CombatModifier,
  CombatResult,
  Discipline,
  ItemDef,
  LoadoutItem,
  Side,
  TowerBuild,
} from "./types";
import {
  CRIT_CAP,
  CRIT_MULTIPLIER,
  MAX_TRIGGERS_PER_SEC,
  MIN_COOLDOWN,
  SUDDEN_DEATH_AT,
  TICK,
} from "./types";

interface LiveItem {
  slot: number;
  def: ItemDef;
  stars: 0 | 1 | 2 | 3;
  cooldown: number;
  remaining: number;
  frozen: number;
  charges: number | null;
  multicast: number;
  damageBonus: number;
  critBonus: number;
  poisonBonus: number;
  burnBonus: number;
  triggerCount: number;
  windowStart: number;
  windowTriggers: number;
}

interface LiveTower {
  side: Side;
  build: TowerBuild;
  hp: number;
  maxHp: number;
  shield: number;
  poison: number;
  burn: number;
  bleed: number;
  shock: number;
  items: LiveItem[];
  summons: Array<{ damage: number; next: number }>;
}

const STAR_MULT = [1, 1.5, 2.1, 3];

function starMult(stars: number): number {
  return STAR_MULT[stars] ?? 1;
}

function hasRule(mods: CombatModifier[], rule: string): CombatModifier | undefined {
  return mods.find((m) => m.rule === rule);
}

function rightSlot(slot: number): number | null {
  return slot % 2 === 0 ? slot + 1 : null;
}

function cloneDef(item: LoadoutItem): ItemDef {
  const def = ITEM_BY_ID[item.defId];
  if (!def) {
    throw new Error(`Unknown item ${item.defId}`);
  }
  return def;
}

function scaled(value: number, stars: number): number {
  if (value === 0) return 0;
  return Math.max(0, Math.round(value * starMult(stars)));
}

function buildLive(side: Side, build: TowerBuild, mods: CombatModifier[]): LiveTower {
  const items: LiveItem[] = [];
  for (const slotted of build.items) {
    if (slotted.slot < 0 || slotted.slot > 5) continue;
    const def = cloneDef(slotted);
    const stars = slotted.stars;
    let cooldown = Math.max(MIN_COOLDOWN, def.cooldown);
    const magicSlot = hasRule(mods, "magicSlot");
    if (magicSlot && (def.tags.includes("spell") || def.tags.includes("magic"))) {
      cooldown = Math.max(MIN_COOLDOWN, cooldown * 0.75);
    }
    items.push({
      slot: slotted.slot,
      def,
      stars,
      cooldown,
      remaining: cooldown,
      frozen: 0,
      charges: def.charges ?? null,
      multicast: Math.max(1, def.multicast),
      damageBonus: 0,
      critBonus: 0,
      poisonBonus: 0,
      burnBonus: 0,
      triggerCount: 0,
      windowStart: 0,
      windowTriggers: 0,
    });
  }
  return {
    side,
    build,
    hp: build.maxHp,
    maxHp: build.maxHp,
    shield: 0,
    poison: 0,
    burn: 0,
    bleed: 0,
    shock: 0,
    items,
    summons: [],
  };
}

function snapshot(t: number, player: LiveTower, enemy: LiveTower, entry: Omit<CombatLogEntry, "t" | "playerHp" | "enemyHp" | "playerShield" | "enemyShield">): CombatLogEntry {
  return {
    t: roundTime(t),
    playerHp: Math.max(0, Math.round(player.hp)),
    enemyHp: Math.max(0, Math.round(enemy.hp)),
    playerShield: Math.max(0, Math.round(player.shield)),
    enemyShield: Math.max(0, Math.round(enemy.shield)),
    ...entry,
  };
}

function roundTime(t: number): number {
  return Math.round(t * 10) / 10;
}

function applyDamage(
  target: LiveTower,
  amount: number,
  opts: { pierceShield: boolean; shieldsDisabled: boolean },
): { dealt: number; absorbed: number } {
  let remaining = Math.max(0, amount);
  let absorbed = 0;
  if (!opts.pierceShield && !opts.shieldsDisabled && target.shield > 0) {
    absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.hp -= remaining;
  return { dealt: remaining, absorbed };
}

function detectSynergies(build: TowerBuild): string[] {
  const ids = new Set(build.items.map((i) => i.defId));
  return SYNERGIES.filter((s) => s.items.every((id) => ids.has(id))).map((s) => s.id);
}

function applySynergyPassives(tower: LiveTower, found: string[]): void {
  if (found.includes("twin-venom")) {
    for (const item of tower.items) {
      if (item.def.poison > 0) item.poisonBonus += 2;
    }
  }
  if (found.includes("true-strike")) {
    for (const item of tower.items) {
      if (item.def.id === "keen-edge") item.critBonus += 0.2;
    }
  }
  if (found.includes("drum-and-bow")) {
    for (const item of tower.items) {
      if (item.def.id === "reed-bow") {
        item.cooldown = Math.max(MIN_COOLDOWN, item.cooldown * 0.85);
        item.remaining = item.cooldown;
      }
    }
  }
  if (found.includes("glass-fever")) {
    for (const item of tower.items) {
      if (item.def.id === "night-glass") item.burnBonus += scaled(item.def.burn, item.stars);
    }
  }
}

function masteryLevel(input: CombatInput, side: Side, disc: Discipline): number {
  if (side === "player") return input.playerMastery[disc] ?? 0;
  return input.enemy.discipline === disc ? input.enemy.mastery : 0;
}

function applyMastery(tower: LiveTower, input: CombatInput): void {
  const disc = tower.build.discipline;
  if (disc === "none") return;
  const m = masteryLevel(input, tower.side, disc);
  const rank = Math.min(10, Math.floor(m / 3));
  if (rank <= 0) return;
  for (const item of tower.items) {
    if (item.def.discipline !== disc) continue;
    if (disc === "poison") item.poisonBonus += rank;
    if (disc === "shields") item.damageBonus += 0; // shield bonus applied on trigger
    if (disc === "crit") item.critBonus += rank * 0.02;
    if (disc === "tempo") {
      item.cooldown = Math.max(MIN_COOLDOWN, item.cooldown * (1 - rank * 0.015));
      item.remaining = item.cooldown;
    }
    if (disc === "summons") item.damageBonus += rank;
  }
}

function canTrigger(item: LiveItem, t: number): boolean {
  if (item.charges !== null && item.charges <= 0) return false;
  if (t - item.windowStart >= 1 - 1e-9) {
    item.windowStart = t;
    item.windowTriggers = 0;
  }
  return item.windowTriggers < MAX_TRIGGERS_PER_SEC;
}

function noteTrigger(item: LiveItem): void {
  item.windowTriggers += 1;
  item.triggerCount += 1;
  if (item.charges !== null) item.charges -= 1;
}

function fireItem(
  t: number,
  actor: LiveTower,
  target: LiveTower,
  item: LiveItem,
  input: CombatInput,
  log: CombatLogEntry[],
  stats: CombatResult["itemStats"],
  rng: () => number,
  discoveries: Set<string>,
  playerSyn: string[],
  enemySyn: string[],
): void {
  const mods = input.modifiers;
  const onlySlow = hasRule(mods, "onlySlowFire");
  if (onlySlow) {
    const minCd = Number(onlySlow.params?.minCooldown ?? 3);
    if (item.def.cooldown <= minCd) return;
  }
  if (!canTrigger(item, t)) return;
  noteTrigger(item);

  const key = `${actor.side}:${item.def.id}:${item.slot}`;
  stats[key] ??= { triggers: 0, damage: 0 };
  stats[key].triggers += 1;

  log.push(
    snapshot(t, actor.side === "player" ? actor : target, actor.side === "enemy" ? actor : target, {
      kind: "trigger",
      side: actor.side,
      slot: item.slot,
      itemId: item.def.id,
      text: `${actor.build.name}'s ${item.def.name} triggers`,
    }),
  );

  const shieldsDisabled = Boolean(hasRule(mods, "shieldsDisabled"));
  const poisonHeals = Boolean(hasRule(mods, "poisonHealsEnemy"));
  const playerTower = actor.side === "player" ? actor : target;
  const enemyTower = actor.side === "enemy" ? actor : target;

  const dmgBase = scaled(item.def.damage, item.stars) + item.damageBonus;
  if (dmgBase > 0) {
    const rawCrit = item.def.critChance + item.critBonus;
    const critChance = Math.min(CRIT_CAP, rawCrit);
    const crit = rng() < critChance;
    const meleeBonus =
      item.def.tags.includes("melee") && hasRule(mods, "meleeSlot") ? 1.25 : 1;
    let dmg = dmgBase * meleeBonus * (crit ? CRIT_MULTIPLIER : 1);
    dmg = Math.round(dmg);
    const hit = applyDamage(target, dmg, { pierceShield: false, shieldsDisabled });
    stats[key].damage += hit.dealt + hit.absorbed;
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: crit ? "crit" : "hit",
        side: actor.side,
        slot: item.slot,
        itemId: item.def.id,
        text: `${item.def.name} hits for ${Math.round(dmg)}${crit ? " (crit)" : ""}${hit.absorbed ? `, ${hit.absorbed} absorbed` : ""}`,
      }),
    );
    if (target.bleed > 0) {
      const bleedHit = applyDamage(target, target.bleed, { pierceShield: false, shieldsDisabled });
      log.push(
        snapshot(t, playerTower, enemyTower, {
          kind: "bleed",
          side: actor.side,
          text: `Bleed deals ${target.bleed}${bleedHit.absorbed ? " (shielded)" : ""}`,
        }),
      );
    }
    if (item.def.lifesteal) {
      const heal = Math.round(dmg * 0.5);
      actor.hp = Math.min(actor.maxHp, actor.hp + heal);
      log.push(
        snapshot(t, playerTower, enemyTower, {
          kind: "heal",
          side: actor.side,
          text: `${item.def.name} lifesteals ${heal}`,
        }),
      );
    }
  }

  const poison = scaled(item.def.poison, item.stars) + item.poisonBonus;
  if (poison > 0) {
    if (poisonHeals) {
      target.hp = Math.min(target.maxHp, target.hp + poison);
      log.push(
        snapshot(t, playerTower, enemyTower, {
          kind: "modifier",
          side: actor.side,
          text: `Poison feeds the enemy for ${poison}`,
        }),
      );
    } else {
      target.poison += poison;
      log.push(
        snapshot(t, playerTower, enemyTower, {
          kind: "poison",
          side: actor.side,
          text: `${item.def.name} applies ${poison} poison`,
        }),
      );
    }
  }

  const burn = scaled(item.def.burn, item.stars) + item.burnBonus;
  if (burn > 0) {
    target.burn += burn;
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "burn",
        side: actor.side,
        text: `${item.def.name} applies ${burn} burn`,
      }),
    );
  }

  const bleed = scaled(item.def.bleed, item.stars);
  if (bleed > 0) {
    target.bleed += bleed;
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "bleed",
        side: actor.side,
        text: `${item.def.name} applies ${bleed} bleed`,
      }),
    );
  }

  const shock = scaled(item.def.shock, item.stars);
  if (shock > 0) {
    target.shock += shock;
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "shock",
        side: actor.side,
        text: `${item.def.name} applies ${shock} shock`,
      }),
    );
  }

  let shieldGain = scaled(item.def.shield, item.stars);
  if (actor.build.discipline === "shields") {
    shieldGain += masteryLevel(input, actor.side, "shields") >= 3 ? 4 : 0;
  }
  const syn = actor.side === "player" ? playerSyn : enemySyn;
  if (syn.includes("layered-bark") && (item.def.id === "bark-shield" || item.def.id === "iron-bulwark")) {
    shieldGain += 10;
    discoveries.add("layered-bark");
  }
  if (shieldGain > 0 && !shieldsDisabled) {
    actor.shield += shieldGain;
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "shield",
        side: actor.side,
        text: `${item.def.name} grants ${shieldGain} shield`,
      }),
    );
  }

  const heal = scaled(item.def.heal, item.stars);
  if (heal > 0) {
    actor.hp = Math.min(actor.maxHp, actor.hp + heal);
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "heal",
        side: actor.side,
        text: `${item.def.name} heals ${heal}`,
      }),
    );
  }

  if (item.def.freeze > 0 && target.items.length > 0) {
    const count = Math.min(target.items.length, item.def.freeze + item.stars);
    const pool = [...target.items];
    for (let i = 0; i < count && pool.length; i++) {
      const idx = pickIndex(rng, pool.length);
      const victim = pool.splice(idx, 1)[0];
      if (victim) victim.frozen = Math.max(victim.frozen, 2);
    }
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "freeze",
        side: actor.side,
        text: `${item.def.name} freezes ${count} item(s)`,
      }),
    );
  }

  const ability = item.def.ability;
  if (ability?.effect === "buffAllDamage") {
    for (const ally of actor.items) ally.damageBonus += ability.value ?? 1;
  }
  if (ability?.effect === "buffAllyCrit") {
    const other = actor.items.find((a) => a.slot !== item.slot);
    if (other) other.critBonus += ability.value ?? 0.15;
  }
  if (ability?.effect === "hasteRight") {
    const rs = rightSlot(item.slot);
    const right = actor.items.find((a) => a.slot === rs);
    if (right) {
      right.cooldown = Math.max(MIN_COOLDOWN, right.cooldown * (1 - (ability.value ?? 0.08)));
    }
  }
  if (ability?.effect === "summon") {
    let sdmg = (ability.value ?? 8) + item.damageBonus;
    if (syn.includes("nest-call") && item.def.id === "sprite-totem") {
      sdmg += 6;
      discoveries.add("nest-call");
    }
    actor.summons.push({ damage: sdmg, next: t + 0.1 });
    log.push(
      snapshot(t, playerTower, enemyTower, {
        kind: "summon",
        side: actor.side,
        text: `${item.def.name} summons a helper (${sdmg})`,
      }),
    );
  }

  if (syn.includes("twin-venom") && (item.def.id === "venom-fang" || item.def.id === "spore-ring")) {
    discoveries.add("twin-venom");
  }
  if (syn.includes("true-strike") && (item.def.id === "keen-edge" || item.def.id === "hawk-charm")) {
    discoveries.add("true-strike");
  }
  if (syn.includes("drum-and-bow") && (item.def.id === "tempo-drum" || item.def.id === "reed-bow")) {
    discoveries.add("drum-and-bow");
  }
  if (syn.includes("glass-fever") && (item.def.id === "night-glass" || item.def.id === "ember-wand")) {
    discoveries.add("glass-fever");
  }

  for (const ally of actor.items) {
    if (ally.def.ability?.kind === "whenAllyFires" && ally.def.ability.effect === "summonEcho" && item.def.tags.includes("summon") && ally.slot !== item.slot) {
      const echo = ally.def.ability.value ?? 6;
      applyDamage(target, echo, { pierceShield: false, shieldsDisabled });
      log.push(
        snapshot(t, playerTower, enemyTower, {
          kind: "summon",
          side: actor.side,
          text: `${ally.def.name} echoes for ${echo}`,
        }),
      );
    }
  }
}

function startOfCombat(
  tower: LiveTower,
  other: LiveTower,
  input: CombatInput,
  log: CombatLogEntry[],
): void {
  const player = tower.side === "player" ? tower : other;
  const enemy = tower.side === "enemy" ? tower : other;
  const shieldsDisabled = Boolean(hasRule(input.modifiers, "shieldsDisabled"));
  for (const item of tower.items) {
    const ability = item.def.ability;
    if (!ability || ability.kind !== "startOfCombat") continue;
    if (ability.effect === "gainShield" && !shieldsDisabled) {
      const gain = scaled(ability.value ?? 0, item.stars);
      tower.shield += gain;
      log.push(
        snapshot(0, player, enemy, {
          kind: "shield",
          side: tower.side,
          slot: item.slot,
          itemId: item.def.id,
          text: `${item.def.name} starts with ${gain} shield`,
        }),
      );
    }
    if (ability.effect === "warhorn") {
      for (const ally of tower.items) {
        const raw = ally.def.critChance + ally.critBonus;
        ally.damageBonus += Math.round(raw * 10);
      }
      log.push(
        snapshot(0, player, enemy, {
          kind: "trigger",
          side: tower.side,
          text: `${item.def.name} turns crit chance into damage`,
        }),
      );
    }
  }
}

function tickDots(
  t: number,
  player: LiveTower,
  enemy: LiveTower,
  mods: CombatModifier[],
  log: CombatLogEntry[],
): void {
  const shieldsDisabled = Boolean(hasRule(mods, "shieldsDisabled"));
  const poisonHeals = Boolean(hasRule(mods, "poisonHealsEnemy"));
  for (const tower of [player, enemy]) {
    if (Math.abs(t * 10 - Math.round(t * 10)) > 1e-6) continue;
    const tenth = Math.round(t * 10);
    if (tower.poison > 0 && tenth % 10 === 0) {
      if (poisonHeals) {
        tower.hp = Math.min(tower.maxHp, tower.hp + tower.poison);
      } else {
        applyDamage(tower, tower.poison, { pierceShield: true, shieldsDisabled });
      }
      log.push(
        snapshot(t, player, enemy, {
          kind: "poison",
          side: tower.side,
          text: `${tower.build.name} poison ticks for ${tower.poison}`,
        }),
      );
    }
    if (tower.burn > 0 && tenth % 5 === 0) {
      applyDamage(tower, tower.burn, { pierceShield: false, shieldsDisabled });
      log.push(
        snapshot(t, player, enemy, {
          kind: "burn",
          side: tower.side,
          text: `${tower.build.name} burn ticks for ${tower.burn}`,
        }),
      );
      tower.burn = Math.max(0, tower.burn - 1);
    }
    if (tower.shock > 0 && tenth % 10 === 0) {
      applyDamage(tower, 20, { pierceShield: false, shieldsDisabled });
      log.push(
        snapshot(t, player, enemy, {
          kind: "shock",
          side: tower.side,
          text: `${tower.build.name} shock ticks for 20`,
        }),
      );
      tower.shock = Math.max(0, tower.shock - 1);
    }
  }
}

function suddenDeath(t: number, player: LiveTower, enemy: LiveTower, log: CombatLogEntry[]): void {
  if (t + 1e-9 < SUDDEN_DEATH_AT) return;
  const elapsed = t - SUDDEN_DEATH_AT;
  const tenth = Math.round(elapsed * 10);
  if (tenth % 5 !== 0) return;
  const tickIndex = tenth / 5;
  const dmg = 2 + tickIndex;
  player.hp -= dmg;
  enemy.hp -= dmg;
  log.push(
    snapshot(t, player, enemy, {
      kind: "suddenDeath",
      text: `Sudden Death deals ${dmg} to both towers`,
    }),
  );
}

/**
 * Pure, seeded combat. Same input always yields the same log and winner.
 * Server re-verification can replay this function with the recorded seed and builds.
 */
export function simulateCombat(input: CombatInput): CombatResult {
  const rng = createRng(input.seed >>> 0);
  const player = buildLive("player", input.player, input.modifiers);
  const enemy = buildLive("enemy", input.enemy, input.modifiers);
  const playerSyn = detectSynergies(input.player);
  const enemySyn = detectSynergies(input.enemy);
  applySynergyPassives(player, playerSyn);
  applySynergyPassives(enemy, enemySyn);
  applyMastery(player, input);
  applyMastery(enemy, input);

  const log: CombatLogEntry[] = [];
  const stats: CombatResult["itemStats"] = {};
  const discoveries = new Set<string>();

  log.push(
    snapshot(0, player, enemy, {
      kind: "start",
      text: `Fight begins: ${input.player.name} vs ${input.enemy.name}`,
    }),
  );
  for (const mod of input.modifiers) {
    log.push(snapshot(0, player, enemy, { kind: "modifier", text: `Rule: ${mod.label}` }));
  }

  startOfCombat(player, enemy, input, log);
  startOfCombat(enemy, player, input, log);

  const maxT = 90;
  let t = 0;
  while (t <= maxT && player.hp > 0 && enemy.hp > 0) {
    t = roundTime(t + TICK);

    for (const tower of [player, enemy]) {
      for (const item of tower.items) {
        if (item.frozen > 0) {
          item.frozen = Math.max(0, item.frozen - TICK);
          continue;
        }
        item.remaining = Math.max(0, item.remaining - TICK);
      }
    }

    const ready: Array<{ tower: LiveTower; other: LiveTower; item: LiveItem }> = [];
    for (const [tower, other] of [
      [player, enemy],
      [enemy, player],
    ] as const) {
      for (const item of tower.items) {
        if (item.remaining <= 1e-9 && item.frozen <= 0) {
          ready.push({ tower, other, item });
        }
      }
    }
    ready.sort((a, b) => a.item.slot - b.item.slot || (a.tower.side === "player" ? -1 : 1));

    for (const entry of ready) {
      const casts = entry.item.multicast;
      for (let c = 0; c < casts; c++) {
        if (player.hp <= 0 || enemy.hp <= 0) break;
        fireItem(
          t,
          entry.tower,
          entry.other,
          entry.item,
          input,
          log,
          stats,
          rng,
          discoveries,
          playerSyn,
          enemySyn,
        );
      }
      entry.item.remaining = entry.item.cooldown;
    }

    for (const tower of [player, enemy]) {
      const other = tower.side === "player" ? enemy : player;
      for (const summon of tower.summons) {
        if (summon.next <= t + 1e-9) {
          applyDamage(other, summon.damage, {
            pierceShield: false,
            shieldsDisabled: Boolean(hasRule(input.modifiers, "shieldsDisabled")),
          });
          log.push(
            snapshot(t, player, enemy, {
              kind: "summon",
              side: tower.side,
              text: `Helper strikes for ${summon.damage}`,
            }),
          );
          summon.next = 999;
        }
      }
    }

    tickDots(t, player, enemy, input.modifiers, log);
    suddenDeath(t, player, enemy, log);
  }

  let winner: CombatResult["winner"];
  if (player.hp <= 0 && enemy.hp <= 0) winner = "player";
  else if (enemy.hp <= 0) winner = "player";
  else if (player.hp <= 0) winner = "enemy";
  else winner = player.hp >= enemy.hp ? "player" : "enemy";

  if (player.hp <= 0) {
    log.push(snapshot(t, player, enemy, { kind: "death", side: "player", text: `${player.build.name} falls` }));
  }
  if (enemy.hp <= 0) {
    log.push(snapshot(t, player, enemy, { kind: "death", side: "enemy", text: `${enemy.build.name} falls` }));
  }
  log.push(
    snapshot(t, player, enemy, {
      kind: "end",
      text: winner === "player" ? "Victory" : winner === "enemy" ? "Defeat" : "Draw",
    }),
  );

  const playerDiscoveries = [...discoveries].filter((id) => playerSyn.includes(id));

  return {
    winner,
    duration: t,
    log,
    playerHp: Math.max(0, Math.round(player.hp)),
    enemyHp: Math.max(0, Math.round(enemy.hp)),
    discoveries: playerDiscoveries,
    itemStats: stats,
    seed: input.seed,
  };
}

export function hashCombatResult(result: CombatResult): string {
  const payload = JSON.stringify({
    winner: result.winner,
    duration: result.duration,
    playerHp: result.playerHp,
    enemyHp: result.enemyHp,
    seed: result.seed,
    log: result.log.map((e) => [e.t, e.kind, e.text, e.playerHp, e.enemyHp]),
  });
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
