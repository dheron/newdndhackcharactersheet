import { expect, test } from "vitest";
import tables from "../data/tables.json";
import { Campaign } from "../src/campaign";
import { BUILDS, handOut, newCharacter, refresh, type Character } from "../src/character";
import { check, save } from "../src/conditions";
import { BASE_WANDS, DEVICES, EMPTY_MISC, MISC, MISC_TIERS, NOT_BUILT, POTIONS, STAFFS, WANDS, build, deviceByName, miscItem, potion, racePowers, recharge, type Potion } from "../src/devices";
import { Fight } from "../src/fight";
import { gearByName } from "../src/magic";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { CASTS, SPELLS } from "../src/spells";
import { Stats } from "../src/stats";

const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
/** Stands there and takes it. */
const dummy = (over: Partial<Monster> = {}): Monster => ({ ...by("Ogre"), hp: 1e6, melee: null, ranged: null, takes: {}, magic: {}, ...over });
const cannotSave = { death: 99, petri: 99, blast: 99, spell: 99, item: 99 };
const alwaysSaves = { death: -99, petri: -99, blast: -99, spell: -99, item: -99 };
/** Someone with a poor weapon, no spells, and this in hand. */
function holder(dice: Dice, name: string | null, over: Partial<Character> = {}, uses = name): Character {
  // A wand needs someone with its spell on their class list (David).
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === (uses?.startsWith("Wand") ? "wizard-blaster" : "fighter-great")));
  c.ready = [];
  if (name) c.things.push(build(deviceByName.get(name)!, dice));
  refresh(c);
  c.main.hit = -99;
  c.main.bonus = -99;
  c.main.average = -90;
  c.pack.length = 0;
  return Object.assign(c, { hp: 1e6, maxHp: 1e6, lucky: false }, over);
}
/** One fight with a round limit. */
function play(c: Character[], m: Monster[], rounds: number, dice: Dice, bag: Potion[] = []): Stats {
  const stats = new Stats();
  const f = new Fight(dice, false);
  f.bag = bag;
  let n = 0;
  try {
    f.run(c, m, STYLES[0]!, stats, (l) => { if (/^ {2}Round/.test(l) && ++n > rounds) throw new Error("stop"); });
  } catch (e) {
    if ((e as Error).message !== "stop") throw e;
  }
  return stats;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** Average damage of one use against one enemy. */
function perUse(name: string, over: Partial<Monster>, power = 0): number {
  const dice = seeded(5);
  const d = deviceByName.get(name)!;
  let n = 0;
  let uses = 0;
  for (let i = 0; i < 1500; i++) {
    const c = holder(dice, null, {}, name);
    c.things.push({ device: { ...d, powers: [d.powers[power]!] }, charges: 99 });
    const s = play([c], [dummy(over)], 3, dice);
    n += s.spell.damage[d.powers[power]!.cast]!;
    uses += s.thing.uses[d.id]!;
  }
  expect(uses, name).toBeGreaterThan(1000);
  return n / uses;
}

test("every Misc line of the loot tables gives an item of its tier, or is a known gap", () => {
  const dice = seeded(1);
  const lines = Object.values(tables.items as unknown as Record<string, [string, number][]>).flat().filter(([n, share]) => / Misc /.test(n) && share > 0);
  expect(lines.length).toBeGreaterThan(20);
  const gaps: string[] = [];
  for (const [n] of lines) {
    const m = miscItem(n, dice);
    if (!m) gaps.push(n);
    else expect([MISC[m.id], MISC_TIERS[m.id]]).toEqual([m.name, n.replace(" Misc", "")]);
  }
  expect(gaps).toEqual(EMPTY_MISC);
});

test("items built are in the sheet with the same tier, and those left out have a reason", () => {
  const tier = (name: string) => MISC_TIERS[MISC.indexOf(name)] ?? null;
  // A wand of one spell is a line of its own only by its level: "Wand - level 1 spell".
  for (const d of DEVICES) if (!BASE_WANDS.includes(d)) expect(tier(d.name), d.name).toBe(d.tier);
  for (const d of BASE_WANDS) expect(tier(`Wand - level ${CASTS[d.powers[0]!.cast]!.level} spell`), d.name).toBe(d.tier);
  for (const n of STAFFS) expect(gearByName(n)!.tier).toBe(tier(n));
  for (const n of Object.keys(NOT_BUILT)) expect(MISC, n).toContain(n);
  expect(WANDS.length).toBe(7);
  // Fights look the class spells up by the same numbers.
  SPELLS.forEach((s, i) => expect(CASTS[i]).toBe(s));
  for (const s of CASTS.slice(SPELLS.length)) for (const k of [s.save, s.stays?.save, s.burst?.save]) if (s.name !== "Fire breath" && s.name !== "Dragonborn breath" && s !== CASTS[racePowers("Elf (Drow)", 3)[0]!.powers[0]!.cast]) expect([undefined, null, "death", "item"], s.name).toContain(k);
});

const only = (k: string, s: Monster["saves"]) => ({ ...s, [k]: s === cannotSave ? -99 : 99 });
test.each([
  // The Spell Compendium's damage from a 6th level slot: 11d6, half of 11d6, and 9d8. Eight missiles.
  ["Wand of Fire", { saves: cannotSave }, 38.5],
  ["Wand of Lightning", { saves: only("item", cannotSave) }, 19],
  ["Wand of Frost", { saves: only("item", alwaysSaves) }, 40.5],
  ["Wand of Magic Missiles", {}, 28],
  ["Horn of Blasting", { saves: cannotSave }, 17.5],
  ["Hell Hound Cloak", { saves: cannotSave }, 14],
  // A breath is not a spell, so immunity to spells does not stop it.
  ["Hell Hound Cloak", { saves: cannotSave, magic: { immuneTo: 9 } }, 14],
  ["Belt of the Hellhound*", { saves: only("blast", alwaysSaves) }, 21],
  ["Ring of the Ram", { saves: cannotSave }, 11],
  ["Ring of the Ram", { saves: alwaysSaves }, 0],
  ["Robe of Stars", {}, 24.5], // seven darts at 5th level
  // +5 to hit, with an enemy next to the wearer, which gives disadvantage, as for any ranged attack.
  ["Circlet of Blasting", { ac: 16 }, 3 * (0.2475 * 7 + 0.0025 * 14)],
] as [string, Partial<Monster>, number][])("%s does the damage the sheet gives (%#)", (name, over, want) => {
  const got = perUse(name, over);
  expect(Math.abs(got - want), `${got} against ${want}`).toBeLessThanOrEqual(want * 0.06);
});

test("charges run out, and come back at dawn", () => {
  const dice = seeded(6);
  const c = holder(dice, "Hell Hound Cloak");
  const t = c.things[0]!;
  const s = play([c], [dummy()], 12, dice);
  expect(s.thing.uses[t.device.id]).toBe(3);
  expect(t.charges).toBe(0);
  recharge(t, dice);
  expect(t.charges).toBe(3);
  const w = build(deviceByName.get("Wand of Fire")!, dice);
  expect(w.charges).toBeGreaterThan(80);
  expect(w.charges).toBeLessThan(101);
  const before = w.charges;
  recharge(w, dice);
  expect(w.charges).toBe(before);
  const p = build(deviceByName.get("Boreal Pedant")!, dice);
  for (let i = 0; i < 200; i++) {
    p.charges = 1;
    recharge(p, dice);
    expect(p.charges).toBeGreaterThanOrEqual(4);
    expect(p.charges).toBeLessThanOrEqual(8);
  }
});

test("control items take hold of enemies", () => {
  for (const [name, enemy] of [["Wand of Web", "Ogre"], ["Wand of Fear", "Ogre"], ["Cloak of Arachnida", "Ogre"], ["Helm of Telepathy", "Bugbear"], ["Ring of Human Influence", "Bandit"]] as const) {
    const found = MONSTERS.find((m) => m.name === enemy) ?? MONSTERS.find((m) => m.type === "Humanoid" && m.int >= 6)!;
    const dice = seeded(8);
    let landed = 0;
    for (let i = 0; i < 200; i++) {
      const c = holder(dice, name);
      const s = play([c], Array.from({ length: 3 }, () => dummy({ ...found, hp: 1e6, melee: null, ranged: null, saves: cannotSave })), 4, dice);
      landed += sum(c.things[0]!.device.powers.map((p) => s.spell.landed[p.cast]! + s.spell.turns[p.cast]!));
    }
    expect(landed, name).toBeGreaterThan(100);
  }
});

test("potions heal, wake the dying, and protect", () => {
  const dice = seeded(9);
  const get = (n: string) => POTIONS.find((p) => p.name === n)!;
  const bag = [get("Cure Wounds"), get("Heal")];
  const a = holder(dice, null, { hp: 20, maxHp: 100 });
  const s = play([a], [dummy()], 3, dice, bag);
  // The small one would hardly show.
  expect(s.potion.drunk[get("Heal").id]).toBe(1);
  expect(a.hp).toBe(90);
  expect(bag.map((p) => p.name)).toEqual(["Cure Wounds"]);

  let woke = 0;
  for (let i = 0; i < 40; i++) {
    const down = holder(dice, null, { hp: 60, maxHp: 60, ac: -50 });
    const up = holder(dice, null);
    const ogre = dummy({ melee: by("Ogre").melee, danger: 99 });
    const r = play([down, up], [ogre, ogre], 12, dice, [get("Cure Wounds")]);
    woke += r.potion.woke[get("Cure Wounds").id]!;
  }
  expect(woke).toBeGreaterThan(10);

  const c = holder(dice, null, { front: true });
  const g = [get("Stoneskin"), get("Blur")];
  play([c], [dummy({ dl: 30 }), dummy({ dl: 30 })], 4, dice, g);
  expect(g.map((p) => p.name)).toEqual(["Blur"]); // the better one, and one to a fight
  expect(c.on.length).toBe(1);
});

test("potion levels follow the rarity", () => {
  const dice = seeded(10);
  const seen = [0, 1, 2, 3, 4].map((r) => new Set(Array.from({ length: 600 }, () => potion(r, dice)?.level ?? 0)));
  expect(seen.map((s) => [...s].sort((a, b) => a - b))).toEqual([[1, 2], [2, 3, 4], [0, 4], [0, 6, 7], [0, 7]]);
});

test("items are shared out: one in each place, two rings, the dearest first", () => {
  const dice = seeded(11);
  const party = [holder(dice, null), holder(dice, null)];
  const price = (d: { tier: string | null }) => (tables.prices as Record<string, number>)[d.tier!]!;
  const pile = ["Hell Hound Cloak", "Cloak of Arachnida", "Cloak of Arachnida", "Ring of the Ram", "Ring of Shocking Grasp", "Ring of Human Influence", "Robe of Stars", "Amulet Versus Undead"].map((n) => build(deviceByName.get(n)!, dice));
  handOut(party, pile, price);
  for (const c of party) {
    expect(c.things.filter((t) => t.device.place === "back").length).toBe(1);
    expect(c.things.filter((t) => t.device.place === "ring").length).toBeLessThanOrEqual(2);
  }
  expect(pile.map((t) => t.device.name)).toEqual(["Cloak of Arachnida"]);
  const robe = party.find((c) => c.things.some((t) => t.device.name === "Robe of Stars"))!;
  const bonus = robe.saves.spell.bonus;
  robe.things = robe.things.filter((t) => t.device.name !== "Robe of Stars");
  refresh(robe);
  expect(bonus - robe.saves.spell.bonus).toBe(1);
  expect(party.filter((c) => c.turnAs === c.level).length).toBe(1);
});

test("campaigns find and use them, and leave them alone when told to", () => {
  const on = new Stats();
  const off = new Stats();
  const a = new Campaign(on);
  const b = new Campaign(off, { noCharges: true });
  for (let i = 0; i < 500; i++) {
    a.run(i, STYLES[i % 2]!);
    b.run(i, STYLES[i % 2]!);
  }
  expect(sum(on.potion.drunk)).toBeGreaterThan(200);
  expect(sum(on.thing.uses)).toBeGreaterThan(200);
  expect(sum(on.potion.drunk)).toBeLessThanOrEqual(sum(on.potion.found) + sum(on.potion.made));
  expect(sum(off.potion.made)).toBe(0);
  // What a race can do is no item.
  const inborn = new Set(["Dragonborn", "Elf (Drow)", "Dwarf (Duergar)"].flatMap((r) => Array.from({ length: 20 }, (_, l) => racePowers(r, l + 1)).flat()).map((d) => d.id));
  expect(sum(off.potion.drunk) + sum(off.thing.uses.filter((_, i) => !inborn.has(i)))).toBe(0);
  expect(sum(off.thing.uses)).toBeGreaterThan(100);
  const wand = new Stats();
  const w = new Campaign(wand, { give: ["Wand of Fire"] });
  for (let i = 0; i < 20; i++) w.run(i, STYLES[0]!);
  expect(wand.thing.uses[deviceByName.get("Wand of Fire")!.id]).toBeGreaterThan(20);
}, 600_000);

/** The same character with and without an item. */
const wearing = (name: string, over: (c: Character) => void = () => {}): Character => {
  const c = newCharacter(seeded(12), BUILDS.findIndex((b) => b.id === "fighter-great"));
  over(c);
  c.things.push(build(deviceByName.get(name)!, seeded(1)));
  refresh(c);
  return c;
};
const plain = (): Character => { const c = newCharacter(seeded(12), BUILDS.findIndex((b) => b.id === "fighter-great")); refresh(c); return c; };

test("items that set or raise a score change what comes from it, and only while worn", () => {
  const p = plain();
  for (const [name, stat, score] of [["Belt of Hill Giant Strength", "STR", 19], ["Belt of Storm Giant Strength", "STR", 24], ["Gauntlets of Dexterity", "DEX", 19], ["Amulet of Health", "CON", 19]] as const) {
    const c = wearing(name);
    expect(c.scores[stat], name).toBe(score);
    if (stat === "STR") expect(c.main.hit).toBeGreaterThan(p.main.hit);
    if (stat === "DEX") expect(c.ac).toBeGreaterThanOrEqual(p.ac);
    if (stat === "CON") expect(c.maxHp).toBeGreaterThanOrEqual(p.maxHp);
    c.things.length = 0;
    refresh(c);
    expect([c.scores[stat], c.maxHp, c.main.hit], name).toEqual([p.scores[stat], p.maxHp, p.main.hit]);
  }
});

test("a Cloak of Protection helps AC and saves", () => {
  const p = plain();
  const c = wearing("Cloak of Protection");
  expect(c.ac).toBe(p.ac + 1);
  const rate = (x: Character) => { const d = seeded(3); let n = 0; for (let i = 0; i < 20000; i++) if (save(x, "spell", 0, {}, d) >= 0) n++; return n / 20000; };
  p.lucky = c.lucky = false;
  expect(rate(c) - rate(p)).toBeCloseTo(0.05, 1);
  void check;
});

/** Share of a monster's swings that hit in the first rounds. */
function struck(names: string[], monster: Partial<Monster>, rounds = 4): { hits: number; damage: number } {
  const dice = seeded(7);
  const stats = new Stats();
  let hits = 0;
  let swings = 0;
  for (let i = 0; i < 400; i++) {
    const c = holder(dice, null, { front: true });
    for (const n of names) c.things.push(build(deviceByName.get(n)!, dice));
    refresh(c);
    Object.assign(c, { hp: 1e6, maxHp: 1e6, ac: 10, attacks: 0, lucky: false });
    const f = new Fight(dice, false);
    let r = 0;
    try {
      f.run([c], [dummy(monster)], STYLES[0]!, stats, (l) => {
        if (/^ {2}Round/.test(l) && ++r > rounds) throw new Error("stop");
        if (/^ +Ogre .* (hits|misses) /.test(l)) swings++;
        if (/^ +Ogre .* hits /.test(l)) hits++;
      });
    } catch (e) { if ((e as Error).message !== "stop") throw e; }
  }
  return { hits: hits / swings, damage: stats.build.taken.reduce((a, b) => a + b, 0) };
}
const club = (over: object = {}) => ({ ranged: false, average: 10, attacks: [{ count: 1, name: "club", hit: 0, ranged: false, dice: [], flat: 10, ...over }] });

test("cloaks that hide the wearer give attacks disadvantage", () => {
  // AC 10 against +0: 55%, and 30% with disadvantage.
  expect(struck([], { melee: club() }).hits).toBeCloseTo(0.55, 1);
  expect(Math.abs(struck(["Cloak of Invisibility"], { melee: club() }).hits - 0.3025)).toBeLessThan(0.03);
  // Displacement stops once a blow lands, until the wearer's next turn: one attack a round always finds it working.
  expect(Math.abs(struck(["Cloak of Displacement"], { melee: club() }).hits - 0.3025)).toBeLessThan(0.03);
});

test("Gloves of Missile Snaring stop one missile a round", () => {
  const bow = (n: number) => ({ melee: null, ranged: { ranged: true, average: 10 * n, attacks: [{ count: n, name: "longbow", hit: 99, ranged: true, dice: [], flat: 10 }] } });
  const none = struck([], bow(2)).damage;
  expect(Math.abs(struck(["Gloves of Missile Snaring"], bow(2)).damage / none - 0.525)).toBeLessThan(0.05);
});

test("a Ring of Regeneration heals one hit point a round, and a Ring of Blinking takes its wearer away", () => {
  const dice = seeded(2);
  const c = holder(dice, "Ring of Regeneration", { front: true });
  c.hp = 1e6 - 100;
  let r = 0;
  try { new Fight(dice, false).run([c], [dummy()], STYLES[0]!, new Stats(), (l) => { if (/^ {2}Round/.test(l) && ++r > 20) throw new Error("stop"); }); } catch (e) { if ((e as Error).message !== "stop") throw e; }
  expect(c.hp - (1e6 - 100)).toBeGreaterThanOrEqual(19);
  expect(c.hp - (1e6 - 100)).toBeLessThanOrEqual(21);
  const away = struck(["Ring of Blinking"], { melee: club({ hit: 99 }) }, 10).damage / struck([], { melee: club({ hit: 99 }) }, 10).damage;
  expect(Math.abs(away - 0.55)).toBeLessThan(0.08);
});

test("a Ring of Spell Storing holds five levels of spells from slots left at the end of the day", () => {
  const lines: string[] = [];
  const c = new Campaign(new Stats(), { give: ["Ring of Spell Storing"] });
  for (let i = 0; i < 15; i++) c.run(i, STYLES[0]!, (l) => lines.push(l));
  expect(lines.filter((l) => / stores .* ring$/.test(l)).length).toBeGreaterThan(5);
});
