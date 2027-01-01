import "./styles.css";
import { DISCIPLINES } from "./data/disciplines";
import { GHOST_POOL, type GhostDef } from "./data/ghosts";
import { GUILDS, distinctDisciplines, guildPerkText } from "./data/guilds";
import { ITEM_BY_ID, ITEMS, PACKS, PERKS } from "./data/items";
import { SYNERGY_BY_ID } from "./data/synergies";
import { canPlace, itemBudgetCost, loadoutBudget } from "./game/budget";
import { loadSave, writeSave } from "./game/persist";
import {
  type AccountSave,
  type ClimbState,
  type JournalEntry,
} from "./game/schema";
import {
  incomeForLevel,
  levelHpGain,
  lifeLossForDay,
  rerollCost,
  rollShop,
  sellValue,
  xpToLevel,
} from "./game/shop";
import { itemName, journalTruth, tooltipFor } from "./game/view";
import { simulateCombat } from "./sim/combat";
import { hashSeed } from "./sim/rng";
import type { CombatResult, Discipline, LoadoutItem, TowerBuild } from "./sim/types";
import { cacheDailyBundle, fetchDailyBundle, utcDateString } from "./sync/bundle";
import { mockSync } from "./sync/mock";
import type { DailyBundle, DailyChallenge } from "./sync/types";
import { runningVersion } from "./ota/update";

type Screen = "home" | "tower" | "daily" | "climb" | "guild" | "journal" | "fight" | "discipline";

interface FightView {
  result: CombatResult;
  enemy: TowerBuild;
  source: "daily" | "ghost" | "climb" | "raid";
  challenge?: DailyChallenge;
  ghost?: GhostDef;
  shown: number;
  speed: 1 | 2;
}

const app = document.querySelector<HTMLDivElement>("#app")!;

let save: AccountSave;
let bundle: DailyBundle;
let screen: Screen = "home";
let selectedUid: string | null = null;
let fight: FightView | null = null;
let timer: number | null = null;
let status = "";

function playerBuild(): TowerBuild {
  const items: LoadoutItem[] = [];
  save.loadout.forEach((uid, slot) => {
    if (!uid) return;
    const v = save.vault.find((x) => x.uid === uid);
    if (v) items.push({ uid, defId: v.defId, stars: v.stars, slot });
  });
  return {
    name: save.displayName,
    discipline: save.discipline ?? "none",
    guildTag: GUILDS.find((g) => g.id === save.guildId)?.tag ?? null,
    mastery: save.discipline ? save.mastery[save.discipline] : 0,
    maxHp: 500 + (save.discipline ? save.mastery[save.discipline] * 8 : 0),
    items,
  };
}

function climbBuild(climb: ClimbState): TowerBuild {
  const items: LoadoutItem[] = [];
  climb.tower.forEach((uid, slot) => {
    if (!uid) return;
    const v = save.vault.find((x) => x.uid === uid);
    if (v) items.push({ uid, defId: v.defId, stars: v.stars, slot });
  });
  return {
    name: save.displayName,
    discipline: save.discipline ?? "none",
    guildTag: GUILDS.find((g) => g.id === save.guildId)?.tag ?? null,
    mastery: save.discipline ? save.mastery[save.discipline] : 0,
    maxHp: climb.maxHp,
    items,
  };
}

async function persist(): Promise<void> {
  await writeSave(save);
}

function queue(kind: AccountSave["uploads"][0]["kind"], payload: unknown): void {
  save.uploads.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    payload,
    createdAt: new Date().toISOString(),
  });
}

function addJournal(id: string, title: string, vague: string, truth: string, source: JournalEntry["source"]): void {
  if (save.journal.some((j) => j.id === id)) return;
  const shown = journalTruth(save, id, truth);
  save.journal.push({
    id,
    title,
    vague,
    truth: shown,
    discoveredAt: new Date().toISOString(),
    source,
  });
  if (save.guildId) {
    save.guildCodex.push({
      id: `${save.guildId}-${id}`,
      title,
      vague,
      truth: shown,
      discoveredAt: new Date().toISOString(),
      source: "guild",
    });
  }
  queue("discovery", { id });
}

function grantMastery(): void {
  if (!save.discipline) return;
  save.mastery[save.discipline] += 1;
  save.obscurityFloor = Math.min(6, 1 + Math.floor(save.mastery[save.discipline] / 4));
}

function startFight(
  enemy: TowerBuild,
  source: FightView["source"],
  extra: Partial<FightView> = {},
): void {
  const player = source === "climb" && save.climb ? climbBuild(save.climb) : playerBuild();
  if (player.items.length === 0) {
    status = "Slot at least one item in the tower.";
    render();
    return;
  }
  const seed = hashSeed([
    save.accountId,
    enemy.name,
    source,
    bundle.date,
    player.items.map((i) => i.defId).join(","),
    String(save.climb?.day ?? 0),
  ]);
  const modifiers = extra.challenge?.modifiers ?? [];
  const replay = simulateCombat({
    seed,
    player,
    enemy,
    modifiers,
    playerMastery: save.mastery,
  });
  fight = { result: replay, enemy, source, shown: 1, speed: 1, ...extra };
  screen = "fight";
  playFight();
}

function playFight(): void {
  if (timer) window.clearInterval(timer);
  timer = window.setInterval(() => {
    if (!fight) return;
    fight.shown = Math.min(fight.result.log.length, fight.shown + fight.speed);
    if (fight.shown >= fight.result.log.length) {
      if (timer) window.clearInterval(timer);
      timer = null;
      void finishFight();
    }
    render();
  }, 180);
}

async function finishFight(): Promise<void> {
  if (!fight) return;
  const won = fight.result.winner === "player";
  for (const id of fight.result.discoveries) {
    const syn = SYNERGY_BY_ID[id];
    if (syn) addJournal(syn.id, syn.title, syn.vague, syn.truth, "combat");
  }
  grantMastery();
  if (fight.source === "daily" && fight.challenge && won) {
    save.dailyClears[`${bundle.date}:${fight.challenge.id}`] = true;
    save.persistentGold += 8;
  }
  if (fight.source === "ghost") {
    save.persistentGold += won ? 6 : 2;
    const drop = ITEMS[hashSeed([fight.enemy.name, bundle.date]) % ITEMS.length]!;
    if (won && !save.vault.some((v) => v.defId === drop.id)) {
      save.vault.push({ uid: `drop-${Date.now()}`, defId: drop.id, stars: 0 });
    }
  }
  if (fight.source === "climb" && save.climb) {
    const climb = save.climb;
    climb.lastResult = won ? "win" : "loss";
    if (won) climb.trophies += 1;
    else climb.lives -= lifeLossForDay(climb.day);
    const xpGain = won ? 12 : 8;
    climb.xp += xpGain;
    while (climb.xp >= xpToLevel(climb.level)) {
      climb.xp -= xpToLevel(climb.level);
      climb.level += 1;
      climb.income = incomeForLevel(climb.level);
      climb.maxHp += levelHpGain(climb.maxHp);
    }
    if (climb.trophies >= 10 || climb.lives <= 0) {
      climb.active = false;
      status = climb.trophies >= 10 ? "Climb complete. The vault keeps every piece." : "The climb ends. Nothing in the vault is lost.";
    }
  }
  if (fight.source === "raid" && won) {
    save.weeklyRaidClears[bundle.weeklyRaid.id] = true;
    save.persistentGold += 20;
    const rare = ITEMS.find((i) => i.rarity === "epic")!;
    save.vault.push({ uid: `raid-${Date.now()}`, defId: rare.id, stars: 0 });
  }
  queue("result", {
    seed: fight.result.seed,
    winner: fight.result.winner,
    source: fight.source,
    date: bundle.date,
  });
  queue("build", playerBuild());
  await persist();
}

function lossHint(): string {
  if (!fight || fight.result.winner === "player") return "";
  if (fight.challenge) return fight.challenge.recommendedHint;
  const disc = fight.enemy.discipline;
  if (disc === "poison") return "A Shields master's build often outlasts this venom.";
  if (disc === "shields") return "A Poison master's build walks through walls like these.";
  if (disc === "crit") return "A Tempo master's build can deny the opening.";
  if (disc === "summons") return "A Crit master's build can cut the callers down.";
  if (disc === "tempo") return "A Shields master's build can wait out the rush.";
  return "Another craft might read this tower differently.";
}

function startClimb(mode: "casual" | "ranked"): void {
  const packs = [...PACKS].slice(0, 8);
  const perksChosen = PERKS.slice(0, 4).map((p) => p.id);
  const perkActive = perksChosen[hashSeed([save.accountId, utcDateString()]) % perksChosen.length]!;
  const climb: ClimbState = {
    active: true,
    mode,
    day: 1,
    lives: 10,
    trophies: 0,
    gold: 65 + (perkActive === "flash-sale" ? 5 : 0),
    level: 1,
    xp: 0,
    maxHp: 500 + (perkActive === "thick-bark" ? 100 : 0),
    income: incomeForLevel(1),
    shop: rollShop(hashSeed([save.accountId, "shop", "1"]), 1, packs, perkActive === "wide-stall" ? 8 : 7),
    frozen: false,
    rerollsToday: 0,
    perksChosen,
    perkActive,
    packs,
    tower: [...save.loadout],
    inventory: [],
    lastResult: null,
    encounter: null,
  };
  if (perkActive === "starter-club") {
    const uid = `perk-club-${Date.now()}`;
    save.vault.push({ uid, defId: "oak-club", stars: 0 });
    const empty = climb.tower.findIndex((s) => !s);
    if (empty >= 0) climb.tower[empty] = uid;
  }
  if (perkActive === "starter-shield") {
    const uid = `perk-shield-${Date.now()}`;
    save.vault.push({ uid, defId: "bark-shield", stars: 0 });
    const empty = climb.tower.findIndex((s) => !s);
    if (empty >= 0) climb.tower[empty] = uid;
  }
  save.climb = climb;
  screen = "climb";
}

function nextClimbDay(): void {
  const climb = save.climb;
  if (!climb || !climb.active) return;
  climb.day += 1;
  climb.gold += climb.income;
  climb.rerollsToday = 0;
  if (!climb.frozen) {
    climb.shop = rollShop(
      hashSeed([save.accountId, "shop", String(climb.day)]),
      climb.level,
      climb.packs,
      climb.perkActive === "wide-stall" ? 8 : 7,
    );
  }
  if (climb.day === 3) climb.encounter = "priest";
  screen = "climb";
}

function buyShop(index: number): void {
  const climb = save.climb;
  if (!climb) return;
  const defId = climb.shop[index];
  if (!defId) return;
  const def = ITEM_BY_ID[defId]!;
  if (climb.gold < def.cost) return;
  climb.gold -= def.cost;
  climb.shop[index] = "";
  const uid = `buy-${Date.now()}-${index}`;
  save.vault.push({ uid, defId, stars: 0 });
  climb.inventory.push(uid);
  tryMerge(defId);
}

function tryMerge(defId: string): void {
  const copies = save.vault.filter((v) => v.defId === defId && v.stars === 0);
  const one = save.vault.find((v) => v.defId === defId && v.stars === 1);
  if (!one && copies.length >= 3) {
    const keep = copies[0]!;
    keep.stars = 1;
    const remove = new Set(copies.slice(1, 3).map((c) => c.uid));
    save.vault = save.vault.filter((v) => !remove.has(v.uid));
    save.loadout = save.loadout.map((uid) => (uid && remove.has(uid) ? keep.uid : uid));
    if (save.climb) {
      save.climb.tower = save.climb.tower.map((uid) => (uid && remove.has(uid) ? keep.uid : uid));
      save.climb.inventory = save.climb.inventory.filter((uid) => !remove.has(uid));
    }
  } else if (one && copies.length >= 3) {
    one.stars = 2;
    const remove = new Set(copies.slice(0, 3).map((c) => c.uid));
    save.vault = save.vault.filter((v) => !remove.has(v.uid));
    save.loadout = save.loadout.map((uid) => (uid && remove.has(uid) ? one.uid : uid));
    if (save.climb) {
      save.climb.tower = save.climb.tower.map((uid) => (uid && remove.has(uid) ? one.uid : uid));
      save.climb.inventory = save.climb.inventory.filter((uid) => !remove.has(uid));
    }
  }
}

function render(): void {
  if (!save.discipline && screen !== "discipline") screen = "discipline";
  app.innerHTML = `
    <header class="top">
      <div>
        <div class="brand">Persistent Tower</div>
        <div class="meta">${save.discipline ? DISCIPLINES.find((d) => d.id === save.discipline)?.name : "No craft"} · v${runningVersion()}</div>
      </div>
      <div class="meta">
        ${save.persistentGold} gold<br/>
        ${bundle?.date ?? ""}
      </div>
    </header>
    <main class="screen">${renderScreen()}</main>
    ${save.discipline ? renderNav() : ""}
  `;
  bind();
  const logEl = document.getElementById("combat-log");
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
}

function renderNav(): string {
  const tabs: Array<[Screen, string]> = [
    ["home", "Yard"],
    ["tower", "Tower"],
    ["daily", "Daily"],
    ["climb", "Climb"],
    ["guild", "Guild"],
  ];
  return `<nav class="nav">${tabs
    .map(([id, label]) => `<button data-screen="${id}" class="${screen === id || (id === "guild" && screen === "journal") ? "active" : ""}">${label}</button>`)
    .join("")}</nav>`;
}

function renderScreen(): string {
  if (status) {
    const s = `<p class="hint">${status}</p>`;
    status = "";
    return s + innerScreen();
  }
  return innerScreen();
}

function innerScreen(): string {
  switch (screen) {
    case "discipline":
      return renderDiscipline();
    case "home":
      return renderHome();
    case "tower":
      return renderTower();
    case "daily":
      return renderDaily();
    case "climb":
      return renderClimb();
    case "guild":
      return renderGuild();
    case "journal":
      return renderJournal();
    case "fight":
      return renderFight();
    default:
      return renderHome();
  }
}

function renderDiscipline(): string {
  return `
    <h1>Choose a craft</h1>
    <p>The tower remembers one discipline. Changing it later wipes mastery.</p>
    ${DISCIPLINES.map(
      (d) => `<button class="discipline" data-pick="${d.id}"><strong>${d.name}</strong><br/><span>${d.vague}</span></button>`,
    ).join("")}
  `;
}

function renderHome(): string {
  const budget = loadoutBudget(save);
  return `
    <h1>The yard</h1>
    <p>Builds persist. Combat HP resets each fight. The vault keeps every item.</p>
    <div class="card">
      <div>Loadout ${budget.used}/${budget.cap} points</div>
      <div>Mastery ${save.discipline ? save.mastery[save.discipline] : 0}</div>
      <div>Elo ${save.elo} · Guild ${GUILDS.find((g) => g.id === save.guildId)?.name ?? "none nearby"}</div>
    </div>
    <div class="card">
      <h3>Guild notices</h3>
      ${(bundle.guildNews ?? []).slice(0, 3).map((n) => `<p><span class="pill">${n.guildTag}</span>${n.text}</p>`).join("")}
    </div>
    <div class="row">
      <button class="primary" data-screen="daily">Today's challenges</button>
      <button data-screen="tower">Edit tower</button>
      <button data-screen="journal">Journal</button>
    </div>
    <p class="meta">Queued uploads: ${save.uploads.length}. Sync is mocked locally until a small server exists.</p>
    <button data-sync="1">Sync now</button>
  `;
}

function renderTower(): string {
  const budget = loadoutBudget(save);
  return `
    <h1>Tower</h1>
    <p>Six slots, 3×2. Budget ${budget.used}/${budget.cap}. Veterans gain options, not a higher ceiling.</p>
    <div class="tower">
      ${save.loadout
        .map((uid, slot) => {
          const item = save.vault.find((v) => v.uid === uid);
          const def = item ? ITEM_BY_ID[item.defId] : null;
          return `<button class="slot" data-slot="${slot}"><strong>Slot ${slot + 1}</strong>${
            def && item ? `${def.name} ${"★".repeat(item.stars)}<br/><small>${tooltipFor(def, save, save.obscurityFloor)}</small>` : "<small>Empty</small>"
          }</button>`;
        })
        .join("")}
    </div>
    <h3>Vault</h3>
    ${save.vault
      .map((v) => {
        const def = ITEM_BY_ID[v.defId]!;
        return `<button class="item ${selectedUid === v.uid ? "selected" : ""}" data-uid="${v.uid}">
          <strong>${def.name}</strong> ${"★".repeat(v.stars)} · ${itemBudgetCost(v)} pts
          <div><small>${tooltipFor(def, save, save.obscurityFloor)}</small></div>
        </button>`;
      })
      .join("")}
    <p>Tap a vault item, then a slot. Tap a filled slot to clear it.</p>
    <button data-respec="1">Change craft (wipes mastery)</button>
  `;
}

function renderDaily(): string {
  return `
    <h1>Daily board</h1>
    <p>Fetched once, then played offline. Some boards punish a single craft.</p>
    ${bundle.challenges
      .map((c) => {
        const cleared = save.dailyClears[`${bundle.date}:${c.id}`];
        return `<div class="card">
          <h3>${c.title} ${cleared ? "· cleared" : ""}</h3>
          <p>${c.vague}</p>
          <p class="meta">Floor ${c.floor}</p>
          <button class="primary" data-daily="${c.id}">Fight</button>
        </div>`;
      })
      .join("")}
    <h2>Ghost towers</h2>
    ${bundle.ghosts
      .map(
        (g) => `<div class="card">
          <strong>${g.owner}</strong> <span class="pill">${g.discipline}</span> ${g.guildTag ? `<span class="pill">${g.guildTag}</span>` : "<span class='pill'>solo</span>"}
          <div class="row"><button data-ghost="${g.id}">Fight ghost</button></div>
        </div>`,
      )
      .join("")}
    <div class="card">
      <h3>${bundle.weeklyRaid.title}</h3>
      <p>${bundle.weeklyRaid.vague}</p>
      <button data-raid="1">Attempt raid</button>
    </div>
  `;
}

function renderClimb(): string {
  const climb = save.climb;
  if (!climb || !climb.active) {
    return `
      <h1>Climb</h1>
      <p>Oaken-style run: 10 lives, 10 trophies, shop, gold, levels, perks. Your vault and tower persist when the climb ends.</p>
      <div class="row">
        <button class="primary" data-climb="casual">Casual climb</button>
        <button data-climb="ranked">Ranked climb</button>
      </div>
    `;
  }
  const perk = PERKS.find((p) => p.id === climb.perkActive);
  return `
    <h1>Day ${climb.day}</h1>
    <p>Lives ${climb.lives} · Trophies ${climb.trophies} · Gold ${climb.gold} · Lv ${climb.level} · HP ${climb.maxHp} · Income ${climb.income}</p>
    <p>Perk: ${perk?.vague ?? "none"} · XP ${climb.xp}/${xpToLevel(climb.level)}</p>
    ${climb.encounter === "priest" ? `<div class="card"><p>A priest offers a choice.</p><button data-enc="hp">Healing: the tower swells</button> <button data-enc="income">Blessing: later days pay more</button></div>` : ""}
    <div class="card">
      <h3>Shop</h3>
      ${climb.shop
        .map((id, i) => {
          if (!id) return "";
          const def = ITEM_BY_ID[id]!;
          return `<div class="item"><strong>${def.name}</strong> · ${def.cost}g <button data-buy="${i}">Buy</button><div><small>${tooltipFor(def, save, Math.min(save.obscurityFloor, climb.day))}</small></div></div>`;
        })
        .join("")}
      <div class="row">
        <button data-reroll="1">Reroll (${climb.perkActive === "lucky-roll" && climb.rerollsToday === 0 ? 0 : rerollCost(climb.rerollsToday)}g)</button>
        <button data-freeze="1">${climb.frozen ? "Unfreeze" : "Freeze"}</button>
        <button data-level="1">Buy XP (4g)</button>
      </div>
    </div>
    <div class="card">
      <h3>Climb tower</h3>
      <div class="tower">
        ${climb.tower
          .map((uid, slot) => {
            const item = save.vault.find((v) => v.uid === uid);
            return `<button class="slot" data-climbslot="${slot}"><strong>Slot ${slot + 1}</strong>${item ? itemName(item.defId) : "<small>Empty</small>"}</button>`;
          })
          .join("")}
      </div>
    </div>
    <div class="card">
      <h3>Inventory</h3>
      ${climb.inventory
        .map((uid) => {
          const v = save.vault.find((x) => x.uid === uid);
          if (!v) return "";
          return `<div class="item">${itemName(v.defId)} <button data-slotinv="${uid}">Slot</button> <button data-sell="${uid}">Sell ${sellValue(v.defId)}g</button></div>`;
        })
        .join("") || "<p>Empty</p>"}
    </div>
    <button class="primary" data-climbfight="1">Fight today's ghost</button>
    ${climb.lastResult ? `<button data-nextday="1">Next day</button>` : ""}
  `;
}

function renderGuild(): string {
  const guild = GUILDS.find((g) => g.id === save.guildId);
  return `
    <h1>Guild hall</h1>
    ${
      guild
        ? `<div class="card">
            <h3>${guild.name} [${guild.tag}]</h3>
            <p>${guildPerkText(guild)}</p>
            <p>Distinct crafts: ${distinctDisciplines(guild)}</p>
            ${guild.members.map((m) => `<div>${m.name} · ${m.discipline} · mastery ${m.mastery}</div>`).join("")}
          </div>
          <div class="card">
            <h3>Guild codex</h3>
            ${save.guildCodex.map((e) => `<p><strong>${e.title}</strong> — ${e.truth ?? e.vague}</p>`).join("") || "<p>Pages fill as members notice things.</p>"}
          </div>
          <p>Season rank resets later. Mock standing: ${40 + distinctDisciplines(guild) * 12}</p>`
        : `<p>The yard is quieter than it should be. Notices mention circles of players who already compare notes.</p>
           ${GUILDS.map((g) => `<div class="card"><strong>${g.name}</strong> [${g.tag}]<p>${g.news[0]}</p><button data-joinguild="${g.id}">Sit with them</button></div>`).join("")}`
    }
    <h3>Queued invites</h3>
    ${save.pendingInvites.map((i) => `<p>${i.guildTag} · ${i.ghostId}</p>`).join("") || "<p>None queued.</p>"}
    <button data-screen="journal">Open journal</button>
  `;
}

function renderJournal(): string {
  return `
    <h1>Discovery Journal</h1>
    <p>Use reveals secrets. True math appears for your own craft.</p>
    ${save.journal.map((e) => `<div class="card"><strong>${e.title}</strong><p>${e.vague}</p>${e.truth ? `<p class="hint">${e.truth}</p>` : "<p class='meta'>The numbers stay out of reach.</p>"}</div>`).join("") || "<p>Nothing written yet. Fight with paired pieces.</p>"}
    <button data-screen="home">Back</button>
  `;
}

function renderFight(): string {
  if (!fight) return "";
  const log = fight.result.log.slice(0, fight.shown);
  const last = log[log.length - 1];
  const done = fight.shown >= fight.result.log.length;
  const pMax = playerBuild().maxHp;
  const eMax = fight.enemy.maxHp;
  return `
    <h1>${fight.enemy.name}</h1>
    <p>${fight.enemy.discipline} ${fight.enemy.guildTag ? `[${fight.enemy.guildTag}]` : ""}</p>
    <div class="grid-2">
      <div class="card">
        <div>You ${last?.playerHp ?? pMax}</div>
        <div class="hp"><span style="width:${Math.max(0, ((last?.playerHp ?? pMax) / pMax) * 100)}%"></span></div>
        <div>Shield ${last?.playerShield ?? 0}</div>
      </div>
      <div class="card">
        <div>Foe ${last?.enemyHp ?? eMax}</div>
        <div class="hp enemy"><span style="width:${Math.max(0, ((last?.enemyHp ?? eMax) / eMax) * 100)}%"></span></div>
        <div>Shield ${last?.enemyShield ?? 0}</div>
      </div>
    </div>
    <div class="row">
      <button data-speed="1">1×</button>
      <button data-speed="2">2×</button>
      <button data-skip="1">Skip</button>
    </div>
    <div class="log" id="combat-log">${log.map((e) => `<div>[${e.t.toFixed(1)}] ${e.text}</div>`).join("")}</div>
    ${
      done
        ? `<div class="card">
            <h3>${fight.result.winner === "player" ? "Victory" : "Defeat"}</h3>
            ${fight.result.winner !== "player" ? `<p class="hint">${lossHint()}</p>` : ""}
            ${
              fight.ghost?.guildTag && !save.guildId
                ? `<button data-invite="${fight.ghost.id}">Ask ${fight.ghost.owner} about ${fight.ghost.guildTag}</button>`
                : ""
            }
            <button class="primary" data-afterfight="1">Continue</button>
          </div>`
        : ""
    }
  `;
}

function bind(): void {
  app.querySelectorAll<HTMLElement>("[data-screen]").forEach((el) => {
    el.addEventListener("click", () => {
      screen = el.dataset.screen as Screen;
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-pick]").forEach((el) => {
    el.addEventListener("click", async () => {
      save.discipline = el.dataset.pick as Discipline;
      screen = "home";
      await persist();
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-uid]").forEach((el) => {
    el.addEventListener("click", () => {
      selectedUid = el.dataset.uid ?? null;
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-slot]").forEach((el) => {
    el.addEventListener("click", async () => {
      const slot = Number(el.dataset.slot);
      if (selectedUid) {
        if (!canPlace(save, selectedUid, slot)) {
          status = "That piece would break the point budget.";
        } else {
          save.loadout = save.loadout.map((uid) => (uid === selectedUid ? null : uid));
          save.loadout[slot] = selectedUid;
          selectedUid = null;
        }
      } else {
        save.loadout[slot] = null;
      }
      await persist();
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-daily]").forEach((el) => {
    el.addEventListener("click", () => {
      const challenge = bundle.challenges.find((c) => c.id === el.dataset.daily);
      if (!challenge) return;
      const ghost =
        challenge.id === "open-yard"
          ? (bundle.ghosts.find((g) => g.id === "gh-3") ?? bundle.ghosts[0] ?? GHOST_POOL[2]!)
          : (bundle.ghosts[0] ?? GHOST_POOL[0]!);
      startFight(ghost, "daily", { challenge, ghost });
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-ghost]").forEach((el) => {
    el.addEventListener("click", () => {
      const ghost = bundle.ghosts.find((g) => g.id === el.dataset.ghost) ?? GHOST_POOL.find((g) => g.id === el.dataset.ghost);
      if (!ghost) return;
      startFight(ghost, "ghost", { ghost });
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-raid]").forEach((el) => {
    el.addEventListener("click", () => {
      const guild = GUILDS.find((g) => g.id === save.guildId);
      const distinct = guild ? distinctDisciplines(guild) : 1;
      if (distinct < bundle.weeklyRaid.needsDistinctDisciplines) {
        status = "The raid board stays shut. Other crafts' towers are missing from the line.";
        render();
        return;
      }
      const helper = bundle.ghosts.find((g) => g.guildTag === guild?.tag) ?? bundle.ghosts[0]!;
      startFight(
        {
          ...helper,
          name: "Raid Root",
          maxHp: helper.maxHp + 200,
        },
        "raid",
        { challenge: { id: bundle.weeklyRaid.id, title: bundle.weeklyRaid.title, vague: bundle.weeklyRaid.vague, modifiers: bundle.weeklyRaid.modifiers, recommendedHint: "Several crafts standing together clear this.", floor: 6 } },
      );
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-climb]").forEach((el) => {
    el.addEventListener("click", async () => {
      startClimb(el.dataset.climb as "casual" | "ranked");
      await persist();
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-buy]").forEach((el) => {
    el.addEventListener("click", async () => {
      buyShop(Number(el.dataset.buy));
      await persist();
      render();
    });
  });
  app.querySelector("[data-reroll]")?.addEventListener("click", async () => {
    const climb = save.climb;
    if (!climb) return;
    const free = climb.perkActive === "lucky-roll" && climb.rerollsToday === 0;
    const cost = free ? 0 : rerollCost(climb.rerollsToday);
    if (climb.gold < cost) return;
    climb.gold -= cost;
    climb.rerollsToday += 1;
    climb.frozen = false;
    climb.shop = rollShop(hashSeed([save.accountId, "reroll", String(climb.day), String(climb.rerollsToday)]), climb.level, climb.packs, climb.perkActive === "wide-stall" ? 8 : 7);
    await persist();
    render();
  });
  app.querySelector("[data-freeze]")?.addEventListener("click", async () => {
    if (!save.climb) return;
    save.climb.frozen = !save.climb.frozen;
    await persist();
    render();
  });
  app.querySelector("[data-level]")?.addEventListener("click", async () => {
    const climb = save.climb;
    if (!climb || climb.gold < 4) return;
    climb.gold -= 4;
    climb.xp += 4;
    while (climb.xp >= xpToLevel(climb.level)) {
      climb.xp -= xpToLevel(climb.level);
      climb.level += 1;
      climb.income = incomeForLevel(climb.level);
      climb.maxHp += levelHpGain(climb.maxHp);
    }
    await persist();
    render();
  });
  app.querySelectorAll<HTMLElement>("[data-sell]").forEach((el) => {
    el.addEventListener("click", async () => {
      const climb = save.climb;
      const uid = el.dataset.sell!;
      const item = save.vault.find((v) => v.uid === uid);
      if (!climb || !item) return;
      climb.gold += sellValue(item.defId);
      climb.inventory = climb.inventory.filter((id) => id !== uid);
      await persist();
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-climbslot]").forEach((el) => {
    el.addEventListener("click", async () => {
      const climb = save.climb;
      if (!climb) return;
      const slot = Number(el.dataset.climbslot);
      const uid = climb.tower[slot];
      if (uid) {
        climb.tower[slot] = null;
        climb.inventory.push(uid);
        save.loadout = [...climb.tower];
      }
      await persist();
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-slotinv]").forEach((el) => {
    el.addEventListener("click", async () => {
      const climb = save.climb;
      const uid = el.dataset.slotinv!;
      if (!climb) return;
      const empty = climb.tower.findIndex((s) => !s);
      const slot = empty >= 0 ? empty : 5;
      const displaced = climb.tower[slot];
      climb.tower[slot] = uid;
      climb.inventory = climb.inventory.filter((id) => id !== uid);
      if (displaced) climb.inventory.push(displaced);
      save.loadout = [...climb.tower];
      await persist();
      render();
    });
  });
  app.querySelector("[data-climbfight]")?.addEventListener("click", () => {
    if (!save.climb) return;
    save.loadout = [...save.climb.tower];
    const ghost = bundle.ghosts[(save.climb.day - 1) % bundle.ghosts.length] ?? GHOST_POOL[0]!;
    startFight({ ...ghost, maxHp: 500 + save.climb.day * 40 }, "climb", { ghost });
    render();
  });
  app.querySelector("[data-nextday]")?.addEventListener("click", async () => {
    nextClimbDay();
    await persist();
    render();
  });
  app.querySelectorAll<HTMLElement>("[data-enc]").forEach((el) => {
    el.addEventListener("click", async () => {
      if (!save.climb) return;
      if (el.dataset.enc === "hp") save.climb.maxHp *= 2;
      else save.climb.income += 10;
      save.climb.encounter = null;
      await persist();
      render();
    });
  });
  app.querySelector("[data-speed='1']")?.addEventListener("click", () => {
    if (fight) fight.speed = 1;
  });
  app.querySelector("[data-speed='2']")?.addEventListener("click", () => {
    if (fight) fight.speed = 2;
  });
  app.querySelector("[data-skip]")?.addEventListener("click", () => {
    if (!fight) return;
    fight.shown = fight.result.log.length;
    if (timer) window.clearInterval(timer);
    timer = null;
    void finishFight().then(render);
  });
  app.querySelector("[data-afterfight]")?.addEventListener("click", async () => {
    const src = fight?.source;
    fight = null;
    if (src === "climb" && save.climb?.active && save.climb.lastResult) screen = "climb";
    else if (src === "climb") screen = "climb";
    else screen = "daily";
    await persist();
    render();
  });
  app.querySelectorAll<HTMLElement>("[data-invite]").forEach((el) => {
    el.addEventListener("click", async () => {
      const ghost = fight?.ghost;
      if (!ghost?.guildTag) return;
      save.pendingInvites.push({ ghostId: ghost.id, guildTag: ghost.guildTag, queuedAt: new Date().toISOString() });
      queue("invite", { ghostId: ghost.id, guildTag: ghost.guildTag });
      status = "The ask is queued for the next sync.";
      await persist();
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-joinguild]").forEach((el) => {
    el.addEventListener("click", async () => {
      save.guildId = el.dataset.joinguild ?? null;
      await persist();
      render();
    });
  });
  app.querySelector("[data-respec]")?.addEventListener("click", async () => {
    save.discipline = null;
    save.mastery = { poison: 0, shields: 0, crit: 0, summons: 0, tempo: 0 };
    screen = "discipline";
    await persist();
    render();
  });
  app.querySelector("[data-sync]")?.addEventListener("click", async () => {
    const res = await mockSync.uploadQueue(save.uploads);
    save.uploads = [];
    status = `Synced ${res.accepted} queued records to the local mock.`;
    await persist();
    render();
  });
}

async function main(): Promise<void> {
  save = await loadSave();
  const date = utcDateString();
  bundle = await fetchDailyBundle(date);
  cacheDailyBundle(bundle);
  save.lastBundleDate = date;
  await persist();
  if (!save.loadout.some(Boolean)) {
    const prefer = ["quick-knife", "bone-knife", "oak-club", "reed-bow", "venom-fang", "bark-shield"];
    prefer.forEach((defId, i) => {
      const item = save.vault.find((v) => v.defId === defId);
      if (item) save.loadout[i] = item.uid;
    });
    await persist();
  }
  render();
}

void main();
