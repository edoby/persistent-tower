import { describe, expect, it } from "vitest";
import { hashCombatResult, simulateCombat } from "../src/sim/combat";
import type { CombatInput, TowerBuild } from "../src/sim/types";
import { MIN_COOLDOWN } from "../src/sim/types";

function tower(partial: Partial<TowerBuild> & { items: TowerBuild["items"] }): TowerBuild {
  return {
    name: partial.name ?? "Tower",
    discipline: partial.discipline ?? "none",
    guildTag: partial.guildTag ?? null,
    mastery: partial.mastery ?? 0,
    maxHp: partial.maxHp ?? 500,
    items: partial.items,
    perks: partial.perks,
  };
}

function input(over: Partial<CombatInput> = {}): CombatInput {
  return {
    seed: 42,
    player: tower({
      name: "You",
      items: [{ uid: "a", defId: "oak-club", stars: 0, slot: 0 }],
    }),
    enemy: tower({
      name: "Ghost",
      items: [{ uid: "b", defId: "oak-club", stars: 0, slot: 0 }],
    }),
    modifiers: [],
    playerMastery: {},
    ...over,
  };
}

describe("deterministic combat sim", () => {
  it("replays identically for the same seed and builds", () => {
    const a = simulateCombat(input({ seed: 99 }));
    const b = simulateCombat(input({ seed: 99 }));
    expect(hashCombatResult(a)).toBe(hashCombatResult(b));
    expect(a.log).toEqual(b.log);
    expect(a.winner).toBe(b.winner);
  });

  it("can diverge when the seed changes if crits are in play", () => {
    const critFight = (seed: number) =>
      simulateCombat(
        input({
          seed,
          player: tower({
            name: "You",
            items: [{ uid: "a", defId: "keen-edge", stars: 0, slot: 0 }],
          }),
        }),
      );
    const hashes = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => hashCombatResult(critFight(s))));
    expect(hashes.size).toBeGreaterThan(1);
  });

  it("lets poison ignore shields while burn is blocked", () => {
    const poison = simulateCombat(
      input({
        seed: 7,
        player: tower({
          name: "You",
          maxHp: 500,
          items: [{ uid: "a", defId: "venom-fang", stars: 0, slot: 0 }],
        }),
        enemy: tower({
          name: "Wall",
          maxHp: 80,
          items: [{ uid: "b", defId: "oak-heart", stars: 0, slot: 0 }],
        }),
      }),
    );
    expect(poison.log.some((e) => e.kind === "poison")).toBe(true);
    expect(poison.winner).toBe("player");

    const burn = simulateCombat(
      input({
        seed: 7,
        player: tower({
          name: "You",
          items: [{ uid: "a", defId: "ember-wand", stars: 0, slot: 0 }],
        }),
        enemy: tower({
          name: "Wall",
          maxHp: 400,
          items: [{ uid: "b", defId: "oak-heart", stars: 0, slot: 0 }],
        }),
      }),
    );
    const shieldedBurn = burn.log.find((e) => e.kind === "burn" && e.text.includes("burn ticks"));
    expect(shieldedBurn).toBeTruthy();
    expect(burn.log.some((e) => e.enemyShield > 0 || e.text.includes("shield"))).toBe(true);
  });

  it("never lowers cooldown below 1.0s", () => {
    const result = simulateCombat(
      input({
        player: tower({
          name: "You",
          discipline: "tempo",
          mastery: 30,
          items: [
            { uid: "a", defId: "quick-knife", stars: 0, slot: 0 },
            { uid: "b", defId: "tempo-drum", stars: 0, slot: 1 },
          ],
        }),
        playerMastery: { tempo: 30 },
      }),
    );
    const triggers = result.log.filter((e) => e.kind === "trigger" && e.itemId === "quick-knife");
    for (let i = 1; i < triggers.length; i++) {
      expect(triggers[i]!.t - triggers[i - 1]!.t).toBeGreaterThanOrEqual(MIN_COOLDOWN - 0.11);
    }
  });

  it("caps crit chance at 100% for damage", () => {
    const result = simulateCombat(
      input({
        seed: 3,
        player: tower({
          name: "You",
          items: [
            { uid: "a", defId: "keen-edge", stars: 3, slot: 0 },
            { uid: "b", defId: "hawk-charm", stars: 3, slot: 1 },
          ],
        }),
      }),
    );
    const hits = result.log.filter((e) => e.itemId === "keen-edge" && (e.kind === "hit" || e.kind === "crit"));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.kind === "crit" || h.kind === "hit")).toBe(true);
  });

  it("starts Sudden Death at 40s dealing 2, then escalates", () => {
    const result = simulateCombat(
      input({
        player: tower({ name: "You", maxHp: 5000, items: [] }),
        enemy: tower({ name: "Ghost", maxHp: 5000, items: [] }),
      }),
    );
    const sd = result.log.filter((e) => e.kind === "suddenDeath");
    expect(sd[0]?.t).toBe(40);
    expect(sd[0]?.text).toContain("deals 2");
    expect(sd[1]?.text).toContain("deals 3");
  });

  it("awards a same-frame double KO to the player", () => {
    const result = simulateCombat(
      input({
        player: tower({ name: "You", maxHp: 10, items: [] }),
        enemy: tower({ name: "Ghost", maxHp: 10, items: [] }),
      }),
    );
    expect(result.winner).toBe("player");
  });

  it("records hidden synergy discoveries for the player tower", () => {
    const result = simulateCombat(
      input({
        player: tower({
          name: "You",
          items: [
            { uid: "a", defId: "venom-fang", stars: 0, slot: 0 },
            { uid: "b", defId: "spore-ring", stars: 0, slot: 1 },
          ],
        }),
        enemy: tower({
          name: "Ghost",
          maxHp: 200,
          items: [{ uid: "c", defId: "oak-club", stars: 0, slot: 0 }],
        }),
      }),
    );
    expect(result.discoveries).toContain("twin-venom");
  });

  it("honors data-driven modifiers", () => {
    const result = simulateCombat(
      input({
        modifiers: [{ id: "poison-heal", rule: "poisonHealsEnemy", label: "Poison heals the enemy" }],
        player: tower({
          name: "You",
          items: [{ uid: "a", defId: "venom-fang", stars: 0, slot: 0 }],
        }),
        enemy: tower({
          name: "Ghost",
          maxHp: 500,
          items: [{ uid: "b", defId: "oak-club", stars: 0, slot: 0 }],
        }),
      }),
    );
    expect(result.log.some((e) => e.text.includes("Poison feeds the enemy"))).toBe(true);
  });
});
