// The things David asked for on 25 December 2026: Backstab from hiding, manuals, wands of one spell, what races, beasts and
// a few magic weapons can do, and the last of the combat spells.
import { expect, test } from "vitest";
import wands from "../data/wands.json";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, refresh, teach, type Character } from "../src/character";
import { F } from "../src/control";
import { BASE_WANDS, build, baseWand, deviceByName, notInWand, racePowers } from "../src/devices";
import { Fight } from "../src/fight";
import { transform } from "../src/gifts";
import { gearByName, make } from "../src/magic";
import { MONSTERS, type Monster } from "../src/monsters";
import { W, shelter } from "../src/protect";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { EVERY, SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";
import { conjure } from "../src/summons";

const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
const id = (name: string) => spellByName.get(name)!;
const cannotSave = { death: 99, petri: 99, blast: 99, spell: 99, item: 99 };
const dummy = (over: Partial<Monster> = {}): Monster => ({ ...by("Ogre"), hp: 1e6, ac: 1, melee: null, ranged: null, takes: {}, magic: {}, ...over });
const hero = (dice: Dice, b: string, over: Partial<Character> = {}, race = "Human"): Character => {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((x) => x.id === b)); while (c.race.name !== race);
  return Object.assign(c, { hp: 1e6, maxHp: 1e6 }, over);
};
/** One fight with a round limit. */
function play(party: Character[], m: Monster[], rounds: number, dice: Dice, before: (f: Fight) => void = () => {}): { stats: Stats; log: string[] } {
  const stats = new Stats();
  const log: string[] = [];
  const f = new Fight(dice, false);
  before(f);
  let n = 0;
  try {
    f.run(party, m, STYLES[0]!, stats, (l) => {
      if (/^ {2}Round/.test(l) && ++n > rounds) throw new Error("stop");
      log.push(l);
    });
  } catch (e) {
    if ((e as Error).message !== "stop") throw e;
  }
  return { stats, log };
}
const often = (f: (i: number) => boolean, n = 60) => Array.from({ length: n }, (_, i) => f(i)).filter(Boolean).length;

test("Backstab works for a Thief nobody can see, and Invisibility ends with the first attack", () => {
  const dice = seeded(1);
  let hidden = 0;
  let cloaked = 0;
  let seen = 0;
  for (let i = 0; i < 60; i++) {
    const a = hero(dice, "thief-sniper");
    shelter(a, { state: W.HIDDEN, id: id("Invisibility"), ends: 99, left: Infinity });
    hidden += play([a], [dummy()], 5, dice).stats.backstabs;
    expect(a.wards & W.HIDDEN).toBe(0);
    const b = hero(dice, "thief-sniper");
    b.things.push(build(deviceByName.get("Cloak of Invisibility")!, dice));
    refresh(b);
    Object.assign(b, { hp: 1e6, maxHp: 1e6 });
    cloaked += play([b], [dummy()], 5, dice).stats.backstabs;
    const c = hero(dice, "thief-sniper");
    shelter(c, { state: W.HIDDEN, id: id("Invisibility"), ends: 99, left: Infinity });
    seen += play([c], [dummy({ sees: true })], 5, dice).stats.backstabs;
  }
  expect(hidden).toBeGreaterThan(45);
  expect(hidden).toBeLessThanOrEqual(75); // some of them on a surprise round as well
  expect(cloaked).toBeGreaterThan(200);
  expect(seen).toBeLessThan(25); // only on surprise
});

test("Backstab works on a blinded enemy", () => {
  const dice = seeded(2);
  let n = 0;
  for (let i = 0; i < 30; i++) {
    const c = hero(dice, "thief-sniper");
    const wizard = hero(dice, "wizard-blaster", { ready: [id("Blindness/Deafness")], slots: [0, 9], slotsMax: [0, 9], spellAttack: 20 });
    n += play([c, wizard], [dummy({ saves: cannotSave, immune: [] })], 6, dice).stats.backstabs;
  }
  expect(n).toBeGreaterThan(50);
  expect(F.BLINDED).toBeGreaterThan(0);
});

test("a manual raises a score for good", () => {
  const c = hero(seeded(3), "fighter-great");
  const before = c.scores.CON;
  teach(c, "CON");
  refresh(c);
  expect(c.scores.CON).toBe(before + 1);
});

test("every wand of one spell holds a spell that a wand can cast, at the rarity in wands.json", () => {
  expect(BASE_WANDS.length).toBeGreaterThan(120);
  for (const d of BASE_WANDS) {
    const { cast, slot, cost } = d.powers[0]!;
    expect(cost).toBe(1);
    expect(d.tier).toBe(wands.base[String(slot) as keyof typeof wands.base]);
    expect(notInWand(d.name.slice(8)), d.name).toBeNull();
    expect(cast).toBeGreaterThan(0);
  }
  const dice = seeded(4);
  for (let i = 0; i < 200; i++) {
    const w = baseWand("Wand - level 2 spell", dice)!;
    expect(EVERY[2]).toContain(w.name.slice(8));
    if (w.device) expect(build(w.device, dice).charges).toBeGreaterThan(80);
  }
  expect(baseWand("Wand of Fire", dice)).toBeNull();
  for (const s of ["Shield", "Counterspell", "Raise Dead", "Glyph of Warding"]) expect(deviceByName.has(`Wand of ${s}`), s).toBe(false);
});

test("wands heal, protect, summon and strengthen a weapon", () => {
  const dice = seeded(5);
  const uses = (name: string, over: Partial<Character> = {}, b = "wizard-blaster") => {
    let n = 0;
    for (let i = 0; i < 20; i++) {
      const c = hero(dice, b, { ready: [], ...over });
      const t = build(deviceByName.get(name)!, dice);
      c.things.push(t);
      n += play([c, hero(dice, "fighter-great", { hp: 5, maxHp: 1e3 })], [dummy(), dummy()], 4, dice).stats.thing.uses[t.device.id]!;
    }
    return n;
  };
  for (const s of ["Cure Wounds", "Haste", "Conjure Animals"]) expect(uses(`Wand of ${s}`), s).toBeGreaterThan(5);
  expect(uses("Wand of Divine Favor", {}, "fighter-great")).toBeGreaterThan(5);
});

test("races use their powers, with the uses the handbook gives", () => {
  expect(racePowers("Dragonborn", 5)[0]!.name).toContain("2d6");
  expect(racePowers("Dragonborn", 6)[0]!.name).toContain("3d6");
  expect(racePowers("Dragonborn", 16)[0]!.name).toContain("5d6");
  expect(racePowers("Elf (Drow)", 2)).toHaveLength(0);
  expect(racePowers("Elf (Drow)", 3)).toHaveLength(1);
  expect(racePowers("Dwarf (Duergar)", 1)).toHaveLength(1);
  expect(racePowers("Dwarf (Duergar)", 5)).toHaveLength(2);
  expect(racePowers("Human", 20)).toHaveLength(0);
  const dice = seeded(6);
  const breath = racePowers("Dragonborn", 1)[0]!;
  const c = hero(dice, "thief-sniper", {}, "Dragonborn");
  const { stats } = play([c], [dummy({ saves: cannotSave }), dummy({ saves: cannotSave })], 12, dice);
  expect(stats.thing.uses[breath.id]).toBe(1);
});

test("someone who can do nothing else helps an ally, and someone nearly dead dodges", () => {
  const dice = seeded(7);
  let helped = 0;
  let dodged = 0;
  for (let i = 0; i < 20; i++) {
    const weak = hero(dice, "fighter-shield", { attacks: 0, front: true });
    helped += play([weak, hero(dice, "fighter-great", { front: true, reckless: false })], [dummy({ ac: 14 })], 5, dice).stats.helped;
    const hurt = hero(dice, "fighter-shield", { hp: 10, maxHp: 100, front: true });
    dodged += play([hurt, hero(dice, "fighter-great", { front: true, attacks: 9 })], [dummy({ hp: 500 })], 2, dice).stats.dodged;
  }
  expect(helped).toBeGreaterThan(20);
  expect(dodged).toBeGreaterThan(5);
});

test("beasts knock down, charge and hold as the Monster Manual says", () => {
  const dice = seeded(8);
  const says = (form: string, words: RegExp) => often(() => {
    const c = hero(dice, "druid-shield");
    transform(c, by(form));
    c.hp = c.maxHp = 1e6;
    return play([c], [dummy({ str: 1, immune: [], holdable: true })], 4, dice).log.some((l) => words.test(l));
  }, 20);
  expect(says("Cave Bear", /leaves .* prone/)).toBeGreaterThan(15);
  expect(says("Rhinoceros", /leaves .* prone/)).toBeGreaterThan(10);
  expect(says("Giant Constrictor Snake", /leaves .* held/)).toBeGreaterThan(15);
  expect(says("Brown Bear", /leaves .* held/)).toBe(0);
  // The beasts that a spell calls do the same.
  const c = hero(dice, "druid-shield");
  const wolf = conjure(by("Dire Wolf"), { id: id("Conjure Animals"), by: c, ends: 99, wild: false });
  expect(wolf.shape!.form.kit.edge).toContain("pack");
});

test("Glyph of Warding goes off under whoever attacks the camp", () => {
  const dice = seeded(9);
  const c = hero(dice, "wizard-blaster", { ready: [] });
  const { stats, log } = play([c], [dummy({ saves: cannotSave })], 1, dice, (f) => f.traps.push({ by: c, id: id("Glyph of Warding"), slot: 3 }));
  expect(log.some((l) => l.includes("Glyph of Warding goes off"))).toBe(true);
  expect(stats.spell.damage[id("Glyph of Warding")]).toBeGreaterThanOrEqual(5);
});

test("a Contingency goes up before anyone acts, once", () => {
  const dice = seeded(10);
  const c = hero(dice, "wizard-blaster", { ready: [], stored: { id: id("Mirror Image"), slot: 2 } });
  const { log } = play([c], [dummy({ dl: 20 }), dummy({ dl: 20 })], 1, dice);
  expect(log.findIndex((l) => l.includes("Mirror Image on"))).toBeLessThan(log.findIndex((l) => l.includes("Round 1")));
  expect(c.stored).toBeNull();
});

test("Time Stop puts up several protection spells at once", () => {
  const dice = seeded(11);
  let most = 0;
  for (let i = 0; i < 30; i++) {
    const c = hero(dice, "wizard-blaster", { ready: ["Time Stop", "Blur", "Mirror Image", "Haste"].map(id), slots: [0, 5, 5, 0, 0, 0, 0, 0, 1], slotsMax: [0, 5, 5, 0, 0, 0, 0, 0, 1] });
    const { log } = play([c], [dummy({ dl: 20, hp: 1e6 }), dummy({ dl: 20 })], 6, dice);
    most = Math.max(most, log.filter((l) => l.includes("while time stands still")).length);
  }
  expect(most).toBe(3);
});

test("a Paladin has one steed, and it stays until it falls", () => {
  const s = new Stats();
  const paladin = BUILDS.findIndex((b) => b.cls === "Paladin");
  const c = new Campaign(s, { party: [paladin, paladin, paladin, paladin], startLevel: 8 });
  for (let i = 0; i < 6; i++) {
    c.run(i, STYLES[0]!);
    const steeds = c.fight.pets.filter((p) => p.pet!.ends === Infinity);
    for (const p of steeds) expect(steeds.filter((q) => q.pet!.by === p.pet!.by)).toHaveLength(1);
  }
  expect(s.spell.casts[id("Find Steed")]! + s.spell.casts[id("Find Greater Steed")]!).toBeGreaterThan(5);
});

test("the Giant Slayer knocks giants down, and the Staff of Thunder & Lightning stuns", () => {
  const dice = seeded(12);
  const wield = (name: string, target: Partial<Monster>, words: RegExp) => often(() => {
    const c = hero(dice, "fighter-great");
    c.worn.main = make(gearByName(name)!, dice);
    refresh(c);
    Object.assign(c, { hp: 1e6, maxHp: 1e6 });
    return play([c], [dummy({ saves: cannotSave, immune: [], ...target })], 4, dice).log.some((l) => words.test(l));
  }, 20);
  expect(wield("Giant Slayer +1 / +3 vs Giants", { type: "Giant" }, /knocked prone/)).toBeGreaterThan(10);
  expect(wield("Giant Slayer +1 / +3 vs Giants", { type: "Beast" }, /knocked prone/)).toBe(0);
  expect(wield("Staff of Thunder & Lightning", {}, /is stunned/)).toBeGreaterThan(10);
});

test("Cordon of Arrows and Enhance Ability have the numbers of the Spell Compendium", () => {
  const cordon = SPELLS[id("Cordon of Arrows")]!;
  expect([cordon.rays, cordon.upRays, cordon.save, cordon.half]).toEqual([4, 2, "blast", false]);
  expect(SPELLS[id("Enhance Ability")]!.shelter!.lasts).toBe(1);
});

test("a summoned creature that wins alone does not save a party of the dead and petrified", () => {
  // In this campaign an Air Elemental beats the last Basilisks after everyone else has fallen or turned to stone.
  const s = new Stats();
  const c = new Campaign(s);
  for (let i = 230; i < 240; i++) c.run(i, STYLES[i % 2]!);
  expect(s.level.wipes.reduce((a, b) => a + b, 0) + s.finished + s.stalled).toBe(10);
});
