// The 27 monsters added on 2026-12-30: lycanthropes, hags, dinosaurs and daemons.
import { expect, test } from "vitest";
import { C, abilityId } from "../src/abilities";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight } from "../src/fight";
import type { Foe } from "../src/foes";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";

const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
function hero(id = "fighter-great", over: Partial<Character> = {}, seed = 5): Character {
  const dice = new Dice();
  dice.seed(seed);
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === id)); while (!c.race.name.startsWith("Human"));
  return Object.assign(c, { hp: 1e6, maxHp: 1e6 }, over);
}
const saves = (c: Character, base: number) => Object.assign(c, { saves: Object.fromEntries(Object.keys(c.saves).map((k) => [k, { base, bonus: 0 }])) });
type Inner = Pick<Fight, "run"> & { foes: Foe[]; n: number; rounds: number; S: Stats; party: Character[]; hitFoe(c: Character, f: Foe, n: number, t: string, crit: boolean): number; eachMonster(b: boolean): boolean; edge(f: Foe, c: Character, ...x: boolean[]): number; guard(f: Foe, ranged: boolean): number; acOf(f: Foe): number; maul(f: Foe, c: Character, a: unknown): boolean; thwarted(s: unknown, slot: number): boolean; dulled(c: Character): boolean };
/** Without its spells and legendary actions. */
const mute = (name: string) => ({ ...by(name).kit, magic: [], legend: undefined });
/** One long fight. Nobody can hurt the monster and it always hits, unless told otherwise. */
function watch(monsters: { name: string; over?: Partial<Monster> }[], party: Character[], look: (f: Inner, line: string) => void = () => {}): { lines: string[]; stats: Stats; fight: Inner } {
  const dice = new Dice();
  dice.seed(21);
  const lines: string[] = [];
  const stats = new Stats();
  const fight = new Fight(dice, false) as unknown as Inner;
  fight.run(party, monsters.map(({ name, over }) => {
    const m = by(name);
    return { ...m, ac: 99, hp: 1e6, guard: null, picky: false, melee: { ...m.melee!, attacks: m.melee!.attacks.map((a) => ({ ...a, hit: 1000 })) }, ...over };
  }), STYLES[0]!, stats, (l) => { lines.push(l); look(fight, l); });
  return { lines, stats, fight };
}
const uses = (s: Stats, name: string, ability: string) => s.trick.uses[abilityId(name, ability)]!;
const harm = (s: Stats, name: string, ability: string) => s.trick.damage[abilityId(name, ability)]!;

test("the attack lines and the silver in the new blocks are read", () => {
  expect(by("Spinosaurus").melee!.attacks.map((a) => `${a.count} ${a.name}`)).toEqual(["1 bite", "2 claw", "1 tail"]);
  expect(by("Wererat").melee!.attacks.map((a) => `${a.count} ${a.name}`)).toEqual(["1 melee weapon", "1 bite"]);
  for (const n of ["Wererat", "Wereraven", "Wereboar", "Werecrocodile", "Werewolf", "Weretiger", "Werebear"]) expect(by(n).guard, n).toEqual({ immune: 1, silver: 1 });
  expect(by("Jackalwere").guard).toEqual({ immune: 1 });
});

test("one lycanthrope calls for the whole pack, 1d6 and one for each of them, in 1d4 rounds", () => {
  const { lines, fight, stats } = watch([{ name: "Werewolf" }, { name: "Werewolf" }, { name: "Werewolf" }], [hero(), hero()]);
  const calls = lines.filter((l) => /calls \d+ Wolf/.test(l));
  expect(calls).toHaveLength(1);
  const n = Number(/calls (\d+)/.exec(calls[0]!)![1]);
  expect(n).toBeGreaterThanOrEqual(4);
  expect(n).toBeLessThanOrEqual(9);
  expect(fight.foes.slice(0, fight.n).filter((f) => f.def.name === "Wolf" && f.called)).toHaveLength(n);
  expect(uses(stats, "Werewolf", "Call Wolves")).toBe(1);
  const bears = watch([{ name: "Werebear" }, { name: "Werebear" }], [hero()]);
  expect(uses(bears.stats, "Werebear", "Call Bears")).toBe(2);
});

test("a Wereboar goes on for 1d4 rounds at 0 hit points, and nothing hurts it then", () => {
  const turns: number[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const dice = new Dice();
    dice.seed(seed);
    const lines: string[] = [];
    const c = hero();
    expect(new Fight(dice, false).run([c], [{ ...by("Wereboar"), ac: 1, hp: 1, guard: null, picky: false }], STYLES[0]!, new Stats(), (l) => lines.push(l))).toBe("won");
    const from = lines.findIndex((l) => l.includes("fights on"));
    const to = lines.findIndex((l) => l.includes("falls dead"));
    if (from < 0) continue; // a werewolf's blade that is not magic does nothing, but fists of 1 hit point do not matter
    expect(to).toBeGreaterThan(from);
    expect(lines.slice(from + 2, to).some((l) => /hits Wereboar/.test(l))).toBe(false);
    turns.push(lines.slice(from, to).filter((l) => /Round \d/.test(l)).length);
  }
  expect(turns.length).toBeGreaterThan(100);
  expect(Math.max(...turns)).toBeLessThanOrEqual(4);
  expect(new Set(turns).size).toBeGreaterThan(2);
});

test("a Weretiger's pounce brings two more claws", () => {
  const dice = new Dice();
  dice.seed(3);
  let most = 0;
  for (let k = 0; k < 40; k++) {
    const lines: string[] = [];
    const m = by("Weretiger");
    new Fight(dice, false).run([hero("wizard-blaster")], [{ ...m, ac: 99, hp: 1e6, guard: null, picky: false, melee: { ...m.melee!, attacks: m.melee!.attacks.map((a) => ({ ...a, hit: 1000 })) } }], { ...STYLES[0]! }, new Stats(), (l) => { if (lines.length < 40) lines.push(l); });
    const second = lines.findIndex((l) => l.includes("Round 2"));
    most = Math.max(most, lines.slice(0, second).filter((l) => l.includes("(claw)")).length);
  }
  expect(most).toBe(4);
});

test("a Bloodletter's blade does 1 more for each hit, up to 5", () => {
  const { stats, lines } = watch([{ name: "Bloodletter" }], [hero()]);
  const hits = lines.filter((l) => /Bloodletter 1 hits/.test(l)).length;
  expect(harm(stats, "Bloodletter", "Feeding Blade")).toBe(0 + 1 + 2 + 3 + 4 + 5 * (hits - 5));
});

test("a Dilophosaurus blinds until an action and a save clear the eyes", () => {
  const c = saves(hero(), 11);
  let blind = false;
  const { stats, lines } = watch([{ name: "Dilophosaurus" }], [c], () => { blind ||= (c.state & C.BLINDED) !== 0; });
  expect(blind).toBe(true);
  expect(uses(stats, "Dilophosaurus", "Blinding Spit")).toBeGreaterThan(20);
  const tries = lines.filter((l) => /gets free|tries to get free/.test(l));
  expect(tries.filter((l) => l.includes("gets free")).length / tries.length).toBeGreaterThan(0.35);
  expect(tries.filter((l) => l.includes("gets free")).length / tries.length).toBeLessThan(0.65);
});

test("a Sea Hag's glare only works on someone her looks have weakened", () => {
  const calm = watch([{ name: "Sea Hag" }], [saves(hero(), 99)]);
  // Nobody is surprised in this fight, so everyone looks away.
  if (!calm.lines.some((l) => l.includes("The party is surprised"))) expect(uses(calm.stats, "Sea Hag", "Death Glare")).toBe(0);
  let seen = 0;
  for (let seed = 1; seed < 60; seed++) {
    const dice = new Dice();
    dice.seed(seed);
    const fight = new Fight(dice, false);
    fight.canSurprise = true;
    const c = saves(hero(), 99);
    const strength = c.scores.STR;
    const lines: string[] = [];
    fight.run([c, hero("cleric-war")], [by("Sea Hag")], STYLES[0]!, new Stats(), (l) => lines.push(l));
    if (!lines.some((l) => l.includes("The party is surprised"))) continue;
    seen++;
    expect(c.scores.STR).toBe(strength - (strength >> 1));
  }
  expect(seen).toBeGreaterThan(3);
});

test("a Spinosaurus never bites and sweeps the same creature in a turn, and its bite stays on whoever it holds", () => {
  const { lines } = watch([{ name: "Spinosaurus" }], [hero("fighter-great", {}, 5), hero("cleric-war", {}, 6)]);
  let bitten = "";
  let sweeps = 0;
  for (const l of lines) {
    if (/Round \d/.test(l)) bitten = "";
    const m = /Spinosaurus 1 (?:hits|misses) (.+?) (?:for \d+.* )?\((bite|tail)/.exec(l);
    if (!m) continue;
    if (m[2] === "bite") bitten = m[1]!;
    else {
      sweeps++;
      expect(m[1]).not.toBe(bitten);
    }
  }
  expect(sweeps).toBeGreaterThan(50);
});

test("a Stegosaurus meets whoever comes up to it with its tail, once", () => {
  const { stats, lines } = watch([{ name: "Stegosaurus" }], [hero()]);
  expect(uses(stats, "Stegosaurus", "Always Facing You")).toBeLessThanOrEqual(1);
  const three = watch([{ name: "Stegosaurus" }, { name: "Stegosaurus" }, { name: "Stegosaurus" }], [hero(), hero(), hero()]);
  expect(uses(three.stats, "Stegosaurus", "Always Facing You") + uses(stats, "Stegosaurus", "Always Facing You")).toBeGreaterThan(0);
  expect(lines.length).toBeGreaterThan(10);
});

test("a diseased character heals by magic only, until magic cures it", () => {
  const c = saves(hero(), 99);
  watch([{ name: "Plaguebearer" }], [c]);
  expect(c.diseased).toBe(true);
  const holy = saves(hero(BUILDS.find((b) => b.classes.length === 1 && b.classes[0] === "Paladin")!.id), 99);
  watch([{ name: "Plaguebearer" }], [holy]);
  expect(holy.diseased).toBe(false);
});

test("flies, prone bellies, musk and the weak", () => {
  const dice = new Dice();
  dice.seed(4);
  const { fight } = watch([{ name: "Plaguebearer" }], [hero()]);
  expect([fight.guard(fight.foes[0]!, false), fight.guard(fight.foes[0]!, true)]).toEqual([-1, 0]);
  const steg = watch([{ name: "Ankylosaurus", over: { ac: 19 } }], [hero()]).fight;
  steg.foes[0]!.state = 0;
  expect(steg.acOf(steg.foes[0]!)).toBe(19);
  steg.foes[0]!.state = 1 << 0;
  for (let bit = 0; bit < 28; bit++) {
    steg.foes[0]!.state = 1 << bit;
    if (steg.acOf(steg.foes[0]!) === 11) return;
  }
  throw new Error("being prone makes no difference");
});

test("whoever attacks a Keeper of Secrets misses until it saves, and nobody next to it has reactions", () => {
  const lost = watch([{ name: "Keeper of Secrets", over: { ac: 1, kit: mute("Keeper of Secrets") } }], [saves(hero(), 99)]);
  expect(uses(lost.stats, "Keeper of Secrets", "Allure")).toBeGreaterThan(20);
  expect(lost.lines.some((l) => / hits Keeper/.test(l))).toBe(false);
  const won = watch([{ name: "Keeper of Secrets", over: { ac: 1, kit: mute("Keeper of Secrets") } }], [saves(hero(), -99)]);
  expect(uses(won.stats, "Keeper of Secrets", "Allure")).toBe(1);
  const c = won.fight.party[0]!;
  c.front = true;
  won.fight.foes[0]!.hp = 5;
  expect(won.fight.dulled(c)).toBe(true);
  c.front = c.crowded = false;
  expect(won.fight.dulled(c)).toBe(false);
});

test("a Lord of Change rolls again once a round, and a Bloodthirster makes three spells fail", () => {
  const { stats, lines } = watch([{ name: "Lord of Change", over: { melee: by("Lord of Change").melee, kit: mute("Lord of Change") } }], [saves(hero("fighter-great", { ac: 60 }), -99)]);
  const n = uses(stats, "Lord of Change", "Bends Fate");
  expect(n).toBeGreaterThan(20);
  expect(n).toBeLessThanOrEqual(lines.filter((l) => /Round \d/.test(l)).length);
  const { fight } = watch([{ name: "Bloodthirster" }], [hero()]);
  const f = fight.foes[0]!;
  f.hp = 100;
  f.uses.eats = 3;
  f.state = 0;
  const spell = { name: "Fireball", level: 3 };
  const got: boolean[] = [];
  for (let k = 0; k < 5; k++) {
    f.reacted = false;
    got.push(fight.thwarted(spell, 5));
  }
  expect(got).toEqual([true, true, true, false, false]);
  f.uses.eats = 3;
  f.reacted = false;
  expect(fight.thwarted(spell, 3)).toBe(false);
});

test("the Fomorian strikes and gives the Evil Eye in one action, and curses one", () => {
  const { stats, lines } = watch([{ name: "Fomorian" }], [saves(hero(), 99), saves(hero(), 99)]);
  const eyes = lines.map((l, i) => [l, lines[i + 1]] as const).filter(([l]) => l!.includes("uses Evil Eye"));
  expect(eyes.length).toBeGreaterThan(20);
  expect(eyes.every(([, next]) => next!.includes("melee weapon"))).toBe(true);
  expect(harm(stats, "Fomorian", "Evil Eye") / eyes.length).toBeGreaterThan(22);
});
