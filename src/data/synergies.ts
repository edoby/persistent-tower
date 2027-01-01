export interface SynergyDef {
  id: string;
  items: string[];
  title: string;
  vague: string;
  truth: string;
  discipline?: string;
}

export const SYNERGIES: SynergyDef[] = [
  {
    id: "twin-venom",
    items: ["venom-fang", "spore-ring"],
    title: "Twin Venom",
    vague: "Two sicknesses learned each other's names.",
    truth: "When Venom Fang and Spore Ring share a tower, poison applied by either is increased by 2.",
    discipline: "poison",
  },
  {
    id: "layered-bark",
    items: ["bark-shield", "iron-bulwark"],
    title: "Layered Bark",
    vague: "The walls learned to stand behind each other.",
    truth: "Bark Shield and Iron Bulwark together grant +10 extra shield whenever either triggers.",
    discipline: "shields",
  },
  {
    id: "true-strike",
    items: ["keen-edge", "hawk-charm"],
    title: "True Strike",
    vague: "The hawk and the edge agreed on a moment.",
    truth: "Keen Edge gains +20% crit chance while Hawk Charm is slotted.",
    discipline: "crit",
  },
  {
    id: "drum-and-bow",
    items: ["tempo-drum", "reed-bow"],
    title: "Drum and Bow",
    vague: "The shot left on the beat.",
    truth: "Reed Bow cooldown is reduced by 15% while Tempo Drum is slotted, still floored at 1.0s.",
    discipline: "tempo",
  },
  {
    id: "nest-call",
    items: ["sprite-totem", "sprite-nest"],
    title: "Nest Call",
    vague: "The nest answered the totem without being asked.",
    truth: "Sprite Totem summons deal +6 damage while Sprite Nest is slotted.",
    discipline: "summons",
  },
  {
    id: "glass-fever",
    items: ["night-glass", "ember-wand"],
    title: "Glass Fever",
    vague: "Heat made the glass sickness stranger.",
    truth: "Night Glass burn is doubled while Ember Wand is slotted.",
  },
];

export const SYNERGY_BY_ID = Object.fromEntries(SYNERGIES.map((s) => [s.id, s]));
