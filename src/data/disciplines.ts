import type { Discipline } from "../sim/types";

export const DISCIPLINES: Array<{
  id: Discipline;
  name: string;
  vague: string;
  masteryHint: string;
}> = [
  {
    id: "poison",
    name: "Poison",
    vague: "Sickness that walks through walls.",
    masteryHint: "Masters learn how venom keeps time.",
  },
  {
    id: "shields",
    name: "Shields",
    vague: "Stand until the other tower tires.",
    masteryHint: "Masters learn which blows a wall can drink.",
  },
  {
    id: "crit",
    name: "Crit",
    vague: "Wait for the opening, then spend it.",
    masteryHint: "Masters learn what leftover luck is for.",
  },
  {
    id: "summons",
    name: "Summons",
    vague: "Do not fight alone, even when you do.",
    masteryHint: "Masters learn how helpers keep a second rhythm.",
  },
  {
    id: "tempo",
    name: "Tempo",
    vague: "Win the first seconds, then the rest.",
    masteryHint: "Masters learn how close a beat can sit to the floor.",
  },
];

export function masteryBonus(mastery: number): number {
  return Math.min(10, Math.floor(mastery / 3));
}
