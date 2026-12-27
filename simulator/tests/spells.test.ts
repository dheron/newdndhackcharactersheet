import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { spells } from "../../src/rules";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight, slotFor } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { COMBAT_SPELLS } from "../src/spellbook";
import { NOT_MODELLED, NOT_USED, NOT_YET, SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";
import groups from "../data/combat-spells.json";

const text = new Map<string, string>();
for (const s of readFileSync(new URL("../../sources/spell-compendium.md", import.meta.url), "utf8").split("\n### ").slice(1))
  text.set(/\*\*(.+?)\*\*/.exec(s)![1]!, s.replace(/\*\*|\\/g, ""));
const SAVE = { death: "Death/Paralyze save", petri: "Petrification/Polymorph save", blast: "Blast/Barrage save", spell: "Spell save", item: "Spell save" };

test("every damage, healing and control spell is modelled or listed with a reason", () => {
  const all = [...groups.groups.damage, ...groups.groups.healing, ...groups.groups.control];
  for (const s of all) expect(spellByName.has(s) !== s in NOT_MODELLED, s).toBe(true);
  for (const s of groups.groups.protection) expect(spellByName.has(s) !== s in NOT_YET, s).toBe(true);
  for (const s of [...groups.groups.weapon, ...groups.groups.summoning]) expect(spellByName.has(s) !== s in NOT_USED, s).toBe(true);
  expect(SPELLS.filter((s) => !["guard", "weapon", "summon"].includes(s.use) && s.name !== "Absorb Elements").length).toBe(all.length - Object.keys(NOT_MODELLED).length);
  for (const s of SPELLS) expect(COMBAT_SPELLS).toContain(s.name);
});

for (const s of SPELLS.filter((x) => x.use !== "control" && x.use !== "react" && x.use !== "guard" && x.use !== "weapon" && x.use !== "summon"))
  test(`${s.name} matches the Spell Compendium`, () => {
    const t = text.get(s.name)!;
    const [body, higher = ""] = t.split("*Higher:");
    expect(t).toMatch(new RegExp(`\\| ${s.level}(st|nd|rd|th) `));
    for (const c of Object.values(spells)) for (const [l, list] of Object.entries(c!.levels)) if (list.includes(s.name)) expect(Number(l)).toBe(s.level);
    if (s.attack) expect(body).toMatch(s.attack === "ranged" ? /ranged spell attack|throw a pebble/ : /melee spell attack|melee attack with your Attack Bonus|using your spell attack bonus/);
    if (s.save) {
      expect(body).toContain(SAVE[s.save]);
      if (s.special !== "prismatic") expect(/half (on a success|damage)/.test(body!), "half").toBe(s.half);
    }
    if (s.burst) expect(body).toContain(SAVE[s.burst.save]);
    const parts = [...s.parts, ...(s.burst?.parts ?? []), ...(s.after?.parts ?? []), ...(s.lasts?.parts ?? []), ...(s.again?.parts ?? []), ...(s.stays?.parts ?? [])];
    for (const p of parts) {
      if (s.name === "Spike Growth") expect(body).toContain("2d4 piercing for every 5 ft");
      else expect(body).toMatch(new RegExp(`(^|\\D)${p.n}d${p.s}(?!\\d)${p.flat ? ` \\+ ${p.flat}` : ""}`));
      if (p.type !== "best" && !/weapon's type/.test(body!)) expect(body).toContain(p.type);
    }
    const rises = [...parts.map((p) => p.up), s.upRays, s.upPicks, s.heal?.up ?? 0, s.heal?.upFlat ?? 0, s.again?.upUses ?? 0].some((n) => n > 0);
    expect(rises, "higher slots").toBe(higher !== "");
    if (/^ \+(\d+)d(\d+)/.test(higher)) {
      const [, n, d] = /^ \+(\d+)d(\d+)/.exec(higher)!;
      const p = parts.find((x) => x.up > 0);
      expect(s.heal ? s.heal.up : p!.up).toBe(s.name === "Life Transference" ? 2 * Number(n) : Number(n));
      expect(s.heal ? s.heal.s : p!.s).toBe(Number(d));
      expect(p?.per ?? 1).toBe(higher.includes("two slot levels") ? 2 : 1);
    }
    if (s.heal?.n && s.name !== "Life Transference") expect(body).toContain(`${s.heal.n}d${s.heal.s}${s.heal.flat ? ` + ${s.heal.flat}` : ""} hp`);
    if (s.revive) expect(body).toMatch(new RegExp(`worth ${s.revive.gold.toLocaleString("en-US")} gp, consumed`));
  });

const cautious = STYLES[0]!;
const reckless = STYLES[1]!;
const dummy = (over: Partial<Monster>): Monster => ({ ...MONSTERS.find((m) => m.name === "Goblin")!, melee: null, ranged: null, takes: {}, magic: {}, danger: 1, ...over });
const cannotSave = { death: 99, petri: 99, blast: 99, spell: 99, item: 99 };
const alwaysSaves = { death: -99, petri: -99, blast: -99, spell: -99, item: -99 };
/** A Wizard who has only this spell ready, and slots for it alone. */
function mage(dice: Dice, name: string, over: Partial<Character> = {}, build = "wizard-blaster"): Character {
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === build));
  const id = spellByName.get(name)!;
  const slots = new Array<number>(9).fill(0);
  slots[SPELLS[id]!.level - 1] = 1000;
  return Object.assign(c, { ready: [id], slots, slotsMax: [...slots], hp: 1e6, maxHp: 1e6, potency: 0, lucky: false }, over);
}
/** Damage from each cast against these enemies. */
function perCast(name: string, monsters: Monster[], over: Partial<Character> = {}, seed = 1): number {
  const dice = new Dice();
  dice.seed(seed);
  const s = new Stats();
  const f = new Fight(dice);
  const id = spellByName.get(name)!;
  f.run([mage(dice, name, over)], monsters.map((m) => ({ ...m, hp: 1e7 })), reckless, s, null);
  return s.spell.damage[id]! / s.spell.casts[id]!;
}
const near = (a: number, b: number, by = 0.06) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(by);

test("damage per cast matches the sum done by hand", () => {
  const m = dummy({ ac: 11, saves: cannotSave });
  near(perCast("Fireball", [m]), 28);
  near(perCast("Fireball", [{ ...m, saves: alwaysSaves }]), 13.75); // half, rounded down
  near(perCast("Fireball", [m, m, m]), 28 * 2.5); // the target and one other for sure, half of the third (David)
  near(perCast("Fireball", [m, m]), 28 * 2);
  near(perCast("Chain Lightning", [m, m, m]), 45 * 3);
  near(perCast("Magic Missile", [m]), 10.5);
  // At the front line an enemy is adjacent, so disadvantage: both dice need 11 or more, and both a 20 for double dice.
  near(perCast("Scorching Ray", [m], { spellAttack: 0, front: true }), 3 * 7 * (1 / 4 + 1 / 400), 0.09);
  near(perCast("Vitriolic Sphere", [m]), 25 + 12.5);
  near(perCast("Finger of Death", [m]), 61.5);
  // Areas that stay: a 50% chance to leave each turn, so two helpings on average.
  // One long fight is off by up to 10% by luck alone, so ten of them.
  const often = (name: string) => Array.from({ length: 10 }, (_, i) => perCast(name, [m], {}, i + 1)).reduce((a, b) => a + b) / 10;
  near(often("Cloudkill"), 2 * 22.5); // start of each turn
  near(often("Wall of Fire"), 2 * 22.5); // on appearing, then at the end of each turn it stays
  // Acid Storm: 9, 18, 27, then 36 a round, and the coat burns a clever monster once (9) before it can wash it off.
  // One storm to a fight: a second one while the first lasts only coats a monster that is coated already.
  const acid = spellByName.get("Acid Storm")!;
  const s = new Stats();
  const dice = new Dice();
  dice.seed(1);
  for (let i = 0; i < 4000; i++) {
    const c = mage(dice, "Acid Storm", { attacks: 0 });
    c.slots[6] = 1;
    new Fight(dice).run([c], [{ ...m, int: 12, hp: 1e7 }], reckless, s, null);
  }
  near(s.spell.damage[acid]! / s.spell.casts[acid]!, 9 + 18 / 2 + 27 / 4 + 36 / 4 + 9, 0.04);
});

test("resistance, vulnerability, immunity and magic traits change the damage", () => {
  const m = dummy({ saves: cannotSave });
  near(perCast("Fireball", [{ ...m, takes: { fire: 0.5 } }]), 13.75);
  near(perCast("Fireball", [{ ...m, takes: { fire: 2 } }]), 56);
  near(perCast("Chromatic Orb", [{ ...m, ac: -50, takes: { acid: 0, fire: 0.5 } }], { front: true }), 13.5 * (0.95 ** 2 + 1 / 400));
  near(perCast("Fireball", [{ ...m, magic: { avoids: true } }]), 13.75);
  // Nobody casts at something the spell cannot hurt.
  for (const over of [{ takes: { fire: 0 } }, { magic: { immuneTo: 6 } }, { magic: { absorbs: { fire: "all" } } }] as Partial<Monster>[]) expect(perCast("Fireball", [{ ...m, ...over }])).toBeNaN();
});

test("potency and Magic Resistance move the save", () => {
  const share = (potency: number, bonus: number) => {
    const m = dummy({ saves: { ...cannotSave, spell: 11 }, magic: { bonus } });
    return perCast("Mental Prison", [m], { potency }) / 27.5; // no damage on a save
  };
  near(share(0, 0), 0.5, 0.12);
  near(share(-4, 0), 0.7, 0.1);
  near(share(-4, 4), 0.5, 0.12);
});

test("a caster hurt in the round needs a Constitution check, and a failure costs no slot", () => {
  const dice = new Dice();
  dice.seed(3);
  const poke = { ranged: false, average: 1, attacks: [{ count: 1, name: "poke", hit: 99, ranged: false, dice: [[1, 1]], flat: 0 }] };
  const c = mage(dice, "Magic Missile");
  c.scores.CON = 11;
  const s = new Stats();
  new Fight(dice).run([c], [dummy({ hp: 1e7, melee: poke })], reckless, s, null);
  const id = spellByName.get("Magic Missile")!;
  near(s.spell.spoiled[id]! / (s.spell.spoiled[id]! + s.spell.casts[id]!), 0.5, 0.15); // under 11 on a d20
  expect(1000 - c.slots[0]!).toBe(s.spell.casts[id]!);
});

test("spells take effect after everyone else has acted", () => {
  const dice = new Dice();
  dice.seed(4);
  const poke = { ranged: false, average: 1, attacks: [{ count: 1, name: "poke", hit: -99, ranged: false, dice: [[1, 1]], flat: 0 }] };
  const lines: string[] = [];
  new Fight(dice).run([mage(dice, "Magic Missile")], [dummy({ hp: 60, melee: poke })], reckless, new Stats(), (l) => lines.push(l));
  const rounds = lines.join("\n").split("  Round ").slice(2, -1);
  expect(rounds.length).toBeGreaterThan(2);
  for (const r of rounds) expect(r.indexOf("casts Magic Missile")).toBeGreaterThan(r.indexOf("misses Blaster"));
});

test("healing comes first, and the dead are raised if the party can pay", () => {
  const dice = new Dice();
  dice.seed(5);
  const id = spellByName.get("Cure Wounds")!;
  const healer = mage(dice, "Cure Wounds", { ready: [id, spellByName.get("Fireball")!] });
  healer.slots[2] = 5;
  const hurt = Object.assign(newCharacter(dice, 0), { hp: 10, maxHp: 100 });
  const fight = new Fight(dice);
  const lines: string[] = [];
  fight.run([healer, hurt], [dummy({ hp: 40, ac: 40 })], cautious, new Stats(), (l) => lines.push(l));
  expect(lines.find((l) => l.includes("starts casting"))).toContain("Cure Wounds");

  const cleric = mage(dice, "Revivify");
  const dead = Object.assign(newCharacter(dice, 0), { dead: true, hp: 0 });
  fight.gold = 299;
  expect(fight.run([cleric, dead], [dummy({ hp: 200 })], cautious, new Stats(), null)).toBe("fled");
  fight.gold = 300;
  fight.run([cleric, dead], [dummy({ hp: 200, ac: 5 })], cautious, new Stats(), null);
  expect([dead.dead, dead.hp > 0, fight.gold]).toEqual([false, true, 0]);
});

test("high slots only when they help, and slots never run below zero", () => {
  const c = { slots: [2, 1, 1], reads: [] as Character["reads"], copies: [] as Character["copies"] } as Character;
  const s = (n: string) => SPELLS[spellByName.get(n)!]!;
  expect(slotFor(c, s("Magic Missile"), true)).toBe(3);
  expect(slotFor(c, s("Magic Missile"), false)).toBe(1);
  expect(slotFor(c, s("Mind Spike"), false)).toBe(2);
  expect(slotFor(c, s("Tidal Wave"), true)).toBe(3);
  expect(slotFor({ ...c, slots: [2, 0, 0] } as Character, s("Mind Spike"), true)).toBe(0);

  // Classes gain levels at different speeds, so casters of the highest spells are rare: many start levels.
  const stats = new Stats();
  for (const startLevel of [5, 11, 13, 15, 17, 19]) {
    const run = new Campaign(stats, { startLevel });
    for (let i = 0; i < 1000; i++) {
      run.run(i, STYLES[i % 2]!);
      for (const x of run.party) for (const n of x.slots) expect(n).toBeGreaterThanOrEqual(0);
    }
  }
  // Bringing back the dead and the petrified at high level, Life Transference, Protection from Normal Missiles, and a Wizard's 9th level Power Word Kill, are too rare to count on here. Each has a test of its own.
  const unused = SPELLS.filter((s, i) => stats.spell.casts[i] === 0 && s.use !== "control" && s.use !== "react" && !["Resurrection", "Raise Dead", "Greater Restoration", "Life Transference", "Power Word Kill", "Foresight", "Protection from Normal Missiles"].includes(s.name)).map((x) => x.name);
  expect(unused).toEqual([]);
}, 1_500_000);

test("a caster who falls loses the announced spell, even if healed in the same round", () => {
  const dice = new Dice();
  dice.seed(6);
  for (let i = 0; i < 200; i++) {
    const c = mage(dice, "Fireball", { hp: 1, maxHp: 2 });
    const cleric = mage(dice, "Cure Wounds");
    const claw = { ranged: false, average: 99, attacks: [{ count: 1, name: "claw", hit: 99, ranged: false, dice: [[1, 1]], flat: 0 }] };
    let fell = false;
    new Fight(dice, false).run([c, cleric], [dummy({ hp: 60, int: 12, melee: claw })], reckless, new Stats(), (l) => {
      if (l.startsWith("  Round")) fell = false;
      if (l.includes("Blaster falls")) fell = true;
      if (l.includes("casts Fireball")) expect(fell).toBe(false);
    });
  }
});

test("bodies are raised after a long rest, with the penalty and the price", () => {
  for (const [name, gold] of [["Raise Dead", 500], ["Resurrection", 1000]] as const) {
    const dice = new Dice();
    dice.seed(7);
    const run = new Campaign(new Stats(), {});
    run.run(1, cautious);
    const inside = run as unknown as { gold: number; bodies: Character[]; raiseBodies(): void };
    const cleric = mage(dice, name);
    const dead = Object.assign(newCharacter(dice, 0), { dead: true, hp: 0, maxHp: 30 });
    run.party = [cleric];
    inside.gold = gold + 1;
    inside.bodies = [dead];
    inside.raiseBodies();
    expect(run.party).toContain(dead);
    expect([dead.dead, dead.weak, dead.hp, inside.gold]).toEqual([false, 4, name === "Resurrection" ? 30 : 1, 1]);
  }
});
