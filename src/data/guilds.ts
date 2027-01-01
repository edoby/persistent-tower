import type { Discipline } from "../sim/types";

export interface GuildMember {
  name: string;
  discipline: Discipline;
  mastery: number;
}

export interface GuildDef {
  id: string;
  tag: string;
  name: string;
  members: GuildMember[];
  news: string[];
}

export const GUILDS: GuildDef[] = [
  {
    id: "oak",
    tag: "OAK",
    name: "Oak Circle",
    members: [
      { name: "Mira", discipline: "poison", mastery: 4 },
      { name: "Rook", discipline: "crit", mastery: 8 },
      { name: "Wynn", discipline: "tempo", mastery: 5 },
    ],
    news: ["Oak Circle posted a weekly raid window.", "A Shields seat is still empty."],
  },
  {
    id: "sap",
    tag: "SAP",
    name: "Night Sap",
    members: [
      { name: "Bram", discipline: "shields", mastery: 6 },
      { name: "Ivo", discipline: "poison", mastery: 9 },
      { name: "Hearth", discipline: "summons", mastery: 4 },
    ],
    news: ["Night Sap cleared a modifier solo players bounced off.", "Codex gained a burn note."],
  },
  {
    id: "nest",
    tag: "NEST",
    name: "High Nest",
    members: [
      { name: "Pell", discipline: "summons", mastery: 5 },
      { name: "Calder", discipline: "crit", mastery: 7 },
    ],
    news: ["High Nest is recruiting a Tempo player without saying so.", "Raid loot posted."],
  },
];

export function distinctDisciplines(guild: GuildDef): number {
  return new Set(guild.members.map((m) => m.discipline)).size;
}

export function guildPerkText(guild: GuildDef): string {
  const n = distinctDisciplines(guild);
  if (n >= 4) return "Four crafts sit at one table. Weekly caches open wider.";
  if (n >= 3) return "Three crafts share notes. Raid doors feel less sealed.";
  if (n >= 2) return "Two crafts compare scars. The codex is no longer a single handwriting.";
  return "One craft talking to itself. The harder pages stay blank.";
}
