import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { save } from "../src/conditions";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { W, defence, lapse, shelter } from "../src/protect";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

const text = new Map<string, string>();
for (const s of readFileSync(new URL("../../sources/spell-compendium.md", import.meta.url), "utf8").split("\n### ").slice(1))
  text.set(/\*\*(.+?)\*\*/.exec(s)![1]!, s.replace(/\*\*|\\/g, ""));
const id = (name: string) => spellByName.get(name)!;
const claw = (hit: number, dmg = 1) => ({ ranged: false, average: dmg, attacks: [{ count: 1, name: "claw", hit, ranged: false, dice: [], flat: dmg }] });
const dummy = (over: Partial<Monster> = {}): Monster => ({ ...MONSTERS.find((m) => m.name === "Goblin")!, melee: claw(0), ranged: null, danger: 1, hp: 1e6, ac: 99, ...over });
function hero(dice: Dice, build: string, over: Partial<Character> = {}): Character {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === build)); while (c.race.name !== "Human");
  return Object.assign(c, { hp: 1e6, maxHp: 1e6, front: true, ready: [], bonuses: { ...c.bonuses, ac: 0 } }, over);
}

const LASTS: Record<string, number> = { "8 hrs": 8, "1 hr": 1, "24 hrs": 24, "1 day": 24, "10 days": 240, "1 min": 10, "10 min": 100, "1 round": 1 };
/** Spells cast in a fight count rounds, and the others hours. */
const lasts = (s: (typeof SPELLS)[number], text: string) => (s.shelter!.when === "fight" && /hr|day/.test(text) ? 600 : 1) * LASTS[text]!;
for (const s of SPELLS.filter((x) => x.use === "guard"))
  test(`${s.name} matches the Spell Compendium`, () => {
    const t = text.get(s.name)!;
    expect(t).toMatch(new RegExp(`\\| ${s.level}(st|nd|rd|th) `));
    if (s.name === "Time Stop") return expect(t).toContain("You take 1d4 + 1 turns in a row"); // no duration
    expect(s.shelter!.lasts).toBe(s.name === "Heroes' Feast" ? 24 : lasts(s, /\[([^\]]+)\]/.exec(t)![1]!));
    if (s.name === "Heroes' Feast") expect(t).toMatch(/up to twelve creatures(.|\n)*for 24 hours/);
    expect(s.shelter!.who === "self").toBe(/Range: Self (?!\()/.test(t) || /Range: Self \((10|30) ft radius\)/.test(t));
    if (s.shelter!.n > 1 && s.shelter!.n < 99 && s.name !== "Heroes' Feast") expect(t).toContain(`Up to ${s.shelter!.n} creatures`);
    if (s.shelter!.gold) expect(t).toContain(`worth ${s.shelter!.gold.toLocaleString("en-US")} gp${s.name === "Contingency" ? "" : ", consumed"}`);
    if (s.name === "Bless" || s.name === "Heroism") expect(t).toContain("+1 creature per slot above 1st");
  });

/** Hits on one character in this many rounds, with these spells on. */
function hits(wards: string[], hit: number, over: Partial<Character> = {}, monster: Partial<Monster> = {}, ready: string[] = []): number {
  const dice = new Dice();
  dice.seed(3);
  let n = 0;
  let swings = 0;
  for (let i = 0; i < 40; i++) {
    const c = hero(dice, "wizard-blaster", { ac: 10, ready: ready.map(id), slots: [1000], slotsMax: [1000], attacks: 0, ...over });
    const fight = new Fight(dice, false);
    const stats = new Stats();
    // The wards go on once the fight has begun: fights clear those left from the last one.
    fight.run([c], [dummy({ melee: claw(hit), ...monster })], STYLES[1]!, stats, (l) => {
      if (l === "  Round 1") for (const w of wards) { shelter(c, { state: SPELLS[id(w)]!.shelter!.state, id: id(w), ends: 0, left: 1e9 }); if (w === "Mirror Image") c.images = 3; }
      if (!/^ +Goblin /.test(l)) return;
      if (/ hits /.test(l)) n++;
      if (/ (hits|misses) /.test(l)) swings++;
    });
  }
  return n / swings;
}

test("each protection spell changes attacks as it should", () => {
  const near = (a: number, b: number) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThan(0.015);
  near(hits([], 5), 0.8); // 5 or more against AC 10
  near(hits(["Mage Armor"], 5), 0.65);
  near(hits(["Barkskin"], 5), 0.5);
  near(hits(["Mage Armor", "Barkskin"], 5), 0.5); // a floor, so they do not add up
  near(hits(["Mage Armor", "Shield of Faith", "Haste"], 5), 0.45);
  near(hits(["Blur"], 5), 0.64);
  near(hits(["Protection from Evil and Good"], 5), 0.8); // a goblin
  near(hits(["Protection from Evil and Good"], 5, {}, { type: "Undead" }), 0.64);
  near(hits([], 5, {}, {}, ["Shield"]), 0.55); // +5 AC whenever it helps
});

test("Barkskin does nothing for good armour, and Mage Armor nothing over armour", () => {
  const dice = new Dice();
  const c = hero(dice, "fighter-shield", { ac: 18 });
  shelter(c, { state: W.BARK, id: 0, ends: 1, left: 0 });
  shelter(c, { state: W.MAGE, id: 0, ends: 1, left: 0 });
  expect(defence(c)).toBe(18);
  shelter(c, { state: W.FAITH, id: 0, ends: 1, left: 0 });
  expect(defence(c)).toBe(20);
  lapse(c, () => true);
  expect([c.wards, defence(c)]).toEqual([0, 18]);
});

test("Mirror Image takes blows until the copies are gone, and Death Ward saves once", () => {
  const dice = new Dice();
  dice.seed(4);
  for (let i = 0; i < 50; i++) {
    const c = hero(dice, "wizard-blaster", { ac: 10, hp: 1, maxHp: 10, attacks: 0 });
    shelter(c, { state: W.DEATH, id: id("Death Ward"), ends: 9, left: 0 });
    const stats = new Stats();
    new Fight(dice, false).run([c], [dummy({ melee: claw(99, 5) })], STYLES[1]!, stats, null);
    expect(stats.spell.landed[id("Death Ward")]).toBe(1);
    expect(c.wards).toBe(0);
  }
  expect(hits(["Mirror Image"], 99)).toBeGreaterThan(0.9); // three copies against 500 rounds
});

test("Bless and Prayer add to saves, Stoneskin halves blows, and Shield stops Magic Missile", () => {
  const dice = new Dice();
  dice.seed(5);
  const c = hero(dice, "cleric-war", { lucky: false });
  const rate = () => { let n = 0; for (let i = 0; i < 20000; i++) if (save(c, "spell", 0, {}, dice) >= 0) n++; return n / 20000; };
  const plain = rate();
  shelter(c, { state: W.BLESS, id: 0, ends: 1, left: 0 });
  shelter(c, { state: W.PRAYER, id: 0, ends: 1, left: 0 });
  expect(rate() - plain).toBeGreaterThan(0.14);
  expect(rate() - plain).toBeLessThan(0.21);
  const t = hero(dice, "fighter-great", { attacks: 0, ac: 0, hp: 1e6 });
  shelter(t, { state: W.STONE, id: id("Stoneskin"), ends: 9, left: 0 });
  const stats = new Stats();
  new Fight(dice, false).run([t], [dummy({ melee: claw(99, 10) })], STYLES[1]!, stats, null);
  expect(stats.monster.damage[dummy().id]! / stats.spell.landed[id("Stoneskin")]!).toBe(5);
});

test("casters keep up Mage Armor, Barkskin and Aid between fights, and it all runs out", () => {
  const stats = new Stats();
  const line = (x: string) => BUILDS.findIndex((b) => b.id === x);
  const run = new Campaign(stats, { startLevel: 5, party: ["wizard-blaster", "druid-caster", "ranger-archer", "fighter-great"].map(line) });
  for (let i = 0; i < 30; i++) {
    run.run(i, STYLES[0]!);
    for (const c of run.party) {
      lapse(c, () => true);
      expect([c.wards, c.on.length, c.aid, c.life]).toEqual([0, 0, 0, 0]);
    }
  }
  for (const s of ["Mage Armor", "Shield", "Barkskin", "Counterspell"]) expect(stats.spell.casts[id(s)], s).toBeGreaterThan(0);
  const off = new Stats();
  const bare = new Campaign(off, { startLevel: 5, noProtection: true });
  for (let i = 0; i < 30; i++) bare.run(i, STYLES[0]!);
  SPELLS.forEach((s, i) => { if (s.use === "guard") expect(off.spell.casts[i], s.name).toBe(0); });
});

test("Protection from Normal Missiles is cast against archers, and their arrows do nothing after that", () => {
  const dice = new Dice();
  dice.seed(31);
  const spell = id("Protection from Normal Missiles");
  const bow = { ranged: true, average: 5, attacks: [{ count: 1, name: "shortbow", hit: 99, ranged: true, dice: [], flat: 5 }] };
  const run = (melee: Monster["melee"], ranged: Monster["ranged"]) => {
    const stats = new Stats();
    let after = 0;
    for (let i = 0; i < 40; i++) {
      // It lasts 10 minutes, which is 100 rounds.
      let on = 0;
      const c = hero(dice, "wizard-blaster", { ready: [spell], slots: [0, 0, 9], slotsMax: [0, 0, 9], attacks: 0, hp: 500, maxHp: 500 });
      new Fight(dice, false).run([c], [dummy({ melee, ranged, danger: 1e4 })], STYLES[1]!, stats, (l) => {
        if (/Protection from Normal Missiles on/.test(l)) on = 100;
        else if (/^ {2}Round/.test(l)) on--;
        else if (on > 0 && /^ +Goblin .* hits /.test(l)) after++;
      });
    }
    return { casts: stats.spell.casts[spell]!, stopped: stats.spell.landed[spell]!, after };
  };
  const archers = run(null, bow);
  expect(archers.casts).toBeGreaterThan(20);
  expect(archers.stopped).toBeGreaterThan(100);
  expect(archers.after).toBe(0);
  expect(run(claw(99, 5), null).casts).toBe(0);
});
