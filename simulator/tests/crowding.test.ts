// How many monsters fit around one character, opportunity attacks, and when monsters charge (David, 2026-12-26).
import { expect, test } from "vitest";
import groups from "../data/groups.json";
import { rollEncounter, type FightKind } from "../src/dungeon";
import { abilityId } from "../src/abilities";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";

const by = (n: string) => MONSTERS.find((m) => m.name === n)!;
const names = ["Ann", "Bob", "Cat", "Dan"];
/** Four fighters who last for ever, the first of them in the front line. */
function brawl(monsters: Monster[], seed: number, fronts = 2, over: Partial<Character> = {}, headroom = true): { log: string; stats: Stats } {
  const dice = new Dice();
  dice.seed(seed);
  const party = names.map((name, i) => {
    const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === "fighter-shield"));
    c.build = { ...c.build, name };
    return Object.assign(c, { hp: 1e6, maxHp: 1e6, front: i < fronts }, over);
  });
  const lines: string[] = [];
  const stats = new Stats();
  const fight = new Fight(dice);
  fight.canSurprise = false;
  fight.headroom = headroom;
  fight.run(party, monsters.map((m) => ({ ...m, hp: 1e5 })), STYLES[0]!, stats, (l) => lines.push(l));
  return { log: lines.join("\n"), stats };
}
const rounds = (log: string) => log.split(/ {2}Round \d+\n/).slice(1);
/** The most monsters that attacked one character in one round. */
function most(log: string): number {
  let n = 0;
  for (const r of rounds(log)) for (const name of names) n = Math.max(n, new Set([...r.matchAll(new RegExp(`^ +(.+?) (?:hits|misses) ${name}\\b`, "gm"))].map((m) => m[1])).size);
  return n;
}

test("three Medium monsters fit around a character, two Large or one Huge", () => {
  for (const [name, limit] of [["Bandit", 3], ["Rhinoceros", 2], ["Triceratops", 1]] as const) {
    const seen = [1, 2, 3].map((s) => most(brawl(Array.from({ length: 9 }, () => ({ ...by(name), ranged: null, rangedToo: null })), s).log));
    expect(Math.max(...seen), name).toBe(limit);
  }
});

test("mixed sizes share the room, and whoever finds none waits", () => {
  const crowd = [...Array.from({ length: 4 }, () => by("Triceratops")), ...Array.from({ length: 2 }, () => by("Rhinoceros"))];
  const { log } = brawl(crowd, 4);
  expect(most(log)).toBe(1);
  expect(log).toContain("cannot get to anyone");
});

test("monsters go for the back line only once the front line is full, and half the time someone gets an opportunity attack", () => {
  const few = Array.from({ length: 5 }, () => ({ ...by("Bandit"), ranged: null, rangedToo: null }));
  expect(rounds(brawl(few, 1).log).join("")).not.toMatch(/(hits|misses) (Cat|Dan)/);
  let swipes = 0;
  let past = 0;
  for (let s = 1; s <= 150; s++) {
    // Seven for two fronts: one has to go round.
    const { log } = brawl(Array.from({ length: 7 }, () => ({ ...by("Bandit"), ranged: null, rangedToo: null })), s);
    const first = rounds(log)[0]!;
    if (!/Bandit.*(hits|misses) (Cat|Dan)/.test(first)) continue;
    past++;
    if (first.includes("gets an opportunity attack")) swipes++;
  }
  expect(past).toBeGreaterThan(100);
  expect(Math.abs(swipes / past - 0.5)).toBeLessThan(0.13);
});

test("Flyby: a Peryton dives again, and flyers get past the front line, without opportunity attacks (David: specific beats general)", () => {
  for (const [name, n] of [["Peryton", 4], ["Owl", 9], ["Giant Bat", 9], ["Giant Wasp", 9]] as const) {
    const { log, stats } = brawl(Array.from({ length: n }, () => by(name)), 2);
    expect(stats.trick.uses[abilityId(name, "Flyby")], name).toBeGreaterThan(0);
    expect(log, name).not.toContain("gets an opportunity attack");
  }
});

test("Daemonettes with the front line full slip past it without opportunity attacks", () => {
  for (const seed of [2, 3, 4, 5]) {
    const { log, stats } = brawl(Array.from({ length: 9 }, () => by("Daemonette")), seed);
    expect(stats.trick.uses[abilityId("Daemonette", "Slips Away")], `${seed}`).toBeGreaterThan(0);
    expect(log, `${seed}`).not.toContain("gets an opportunity attack");
  }
});

test("under a low ceiling flying monsters fight on the ground: no dives, and no Flyby (David)", () => {
  // Nobody can fly off, so nobody gets to strike at whoever does, and the dive's extra damage never comes.
  const perytons = (high: boolean) => brawl(Array.from({ length: 4 }, () => by("Peryton")), 2, 2, {}, high);
  const dive = abilityId("Peryton", "Dive");
  expect(perytons(true).stats.trick.uses[dive]).toBeGreaterThan(10);
  const low = perytons(false);
  expect(low.stats.trick.uses[dive]).toBe(0);
  expect(low.stats.trick.uses[abilityId("Peryton", "Flyby")]).toBe(0);
  expect(low.log).toMatch(/Peryton.* hits /);
  // One of these owls has to get past the front line, and pays for it like any other.
  const owls = brawl(Array.from({ length: 9 }, () => by("Owl")), 2, 2, {}, false);
  expect(owls.stats.trick.uses[abilityId("Owl", "Flyby")]).toBe(0);
});

test("each character makes at most one opportunity attack a round", () => {
  const { log } = brawl(Array.from({ length: 12 }, () => by("Pteranodon")), 2);
  expect(log).toContain("gets an opportunity attack");
  for (const r of rounds(log)) for (const n of names) expect(r.split(`${n} gets an opportunity attack`).length).toBeLessThan(3);
});

test("a charge or pounce only comes in a first turn that the party did not go before", () => {
  const talons = (s: number) => {
    const { log } = brawl([by("Deinonychus"), by("Deinonychus")], s);
    return { first: log.includes("The monsters act first"), rounds: rounds(log).map((r) => /with charge|\(charge/.test(r)) };
  };
  const all = Array.from({ length: 40 }, (_, i) => talons(i + 1));
  expect(all.filter((x) => !x.first).every((x) => x.rounds.every((r) => !r))).toBe(true);
  expect(all.filter((x) => x.first).some((x) => x.rounds[0])).toBe(true);
  expect(all.every((x) => x.rounds.slice(1).every((r) => !r))).toBe(true);
});

test("the talon takes the place of the bite", () => {
  for (let s = 1; s <= 40; s++) for (const r of rounds(brawl([by("Deinonychus")], s).log)) if (/with charge|\(charge/.test(r)) expect(r).not.toMatch(/\(bite/);
});

test("a Triceratops tramples in place of its bite, and only someone who failed the Strength check", () => {
  let falls = 0;
  for (let s = 1; s <= 60; s++) {
    const n = (st: Stats, a: string) => st.trick.uses.reduce((t, x, i) => (i === abilityId("Triceratops", a) ? t + x : t), 0);
    const { stats } = brawl([by("Triceratops")], s);
    falls += n(stats, "Trample");
    expect(n(stats, "Trample")).toBeLessThanOrEqual(1);
  }
  expect(falls).toBeGreaterThan(5);
  expect(by("Triceratops").kit.trample).toMatchObject({ on: "bite", effect: { save: "blast", half: true } });
});

test("bears and monsters that hold or petrify never come in more than twos, and Minotaurs in more than threes", () => {
  const dice = new Dice();
  dice.seed(9);
  const seen = new Map<string, number>();
  for (let level = 1; level <= 19; level++) for (let i = 0; i < 20000; i++) {
    const { monsters } = rollEncounter(level, (1 + (i % 2)) as FightKind, false, false, dice);
    for (const n of Object.keys(groups.atMost)) seen.set(n, Math.max(seen.get(n) ?? 0, monsters.filter((m) => m.name === n).length));
  }
  // DL 5 or more is too high to come in numbers before dungeon level 8, and from there these come alone.
  expect(Object.fromEntries(seen)).toEqual({ ...groups.atMost, Mummy: 1, Basilisk: 1, "War Priest": 1, Gorgon: 1 });
});
