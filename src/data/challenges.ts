import type { DailyChallenge } from "../sync/types";

export const CHALLENGE_LIBRARY: DailyChallenge[] = [
  {
    id: "open-yard",
    title: "Open Yard",
    vague: "A plain fight. Learn the tower.",
    modifiers: [],
    recommendedHint: "Any craft can walk this yard.",
    floor: 1,
  },
  {
    id: "no-walls",
    title: "Bare Stone",
    vague: "Walls do not rise today.",
    modifiers: [{ id: "shields-off", rule: "shieldsDisabled", label: "Shields disabled" }],
    recommendedHint: "A Poison master's build still finds a way through bare stone.",
    floor: 2,
  },
  {
    id: "sweet-venom",
    title: "Sweet Venom",
    vague: "Sickness feeds the other tower.",
    modifiers: [{ id: "poison-heal", rule: "poisonHealsEnemy", label: "Poison heals the enemy" }],
    recommendedHint: "A Shields master's build waits this one out.",
    floor: 3,
  },
  {
    id: "slow-bells",
    title: "Slow Bells",
    vague: "Only the patient pieces keep time.",
    modifiers: [{ id: "slow-only", rule: "onlySlowFire", params: { minCooldown: 3 }, label: "Only items with cooldowns over 3s fire" }],
    recommendedHint: "A Tempo master's usual rush will not ring these bells.",
    floor: 3,
  },
  {
    id: "stacked-misery",
    title: "Stacked Misery",
    vague: "Two sufferings at once.",
    modifiers: [
      { id: "shields-off", rule: "shieldsDisabled", label: "Shields disabled" },
      { id: "slow-only", rule: "onlySlowFire", params: { minCooldown: 3 }, label: "Only items with cooldowns over 3s fire" },
    ],
    recommendedHint: "A single craft rarely clears stacked misery. Guild raids field other builds beside yours.",
    floor: 5,
  },
];
