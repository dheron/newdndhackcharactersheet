import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats, add } from "../src/stats";

const cautious = STYLES[0]!;
const dummy = (over: Partial<Monster>): Monster => ({ ...MONSTERS.find((m) => m.name === "Goblin")!, ...over });
function fighter(dice: Dice): Character {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === "fighter-great")); while (c.lucky || c.main.heavyPenalty || c.race.name.startsWith("Gnome"));
  return c;
}

test("weapon damage per round matches the sum done by hand", () => {
  const dice = new Dice();
  dice.seed(6);
  const c = fighter(dice);
  Object.assign(c, { hp: 1e9, maxHp: 1e9 });
  c.main.hit = 3;
  c.main.bonus = 4;
  const stats = new Stats();
  const fight = new Fight(dice);
  let rounds = 0;
  for (let i = 0; i < 40; i++) {
    fight.run([c], [dummy({ ac: 14, hp: 5000, melee: null, ranged: null })], cautious, stats, null);
    rounds += fight.rounds;
  }
  // 2d6+4 against AC 14 with +3: hits on 11 to 20 (10 faces), and the 20 doubles the dice.
  const expected = (9 / 20) * 11 + (1 / 20) * 18;
  expect(stats.build.damage[c.buildId]! / rounds / expected).toBeGreaterThan(0.96);
  expect(stats.build.damage[c.buildId]! / rounds / expected).toBeLessThan(1.04);
});

test("monster damage per round matches the sum done by hand", () => {
  const dice = new Dice();
  dice.seed(7);
  const c = fighter(dice);
  Object.assign(c, { hp: 1e9, maxHp: 1e9, ac: 16 });
  c.main.hit = -99;
  const stats = new Stats();
  const m = dummy({ hp: 100000, melee: { ranged: false, average: 0, attacks: [{ count: 2, name: "claw", hit: 5, ranged: false, dice: [[1, 6], [1, 4]], flat: 2 }] }, ranged: null });
  const fight = new Fight(dice);
  for (let i = 0; i < 100; i++) fight.run([c], [m], cautious, stats, null);
  // Two claws, +5 against AC 16: hits on 11 to 20, 1d6+1d4+2 averages 8, 14 on a critical.
  const expected = 2 * ((9 / 20) * 8 + (1 / 20) * 14);
  expect(Math.abs(stats.monster.damage[m.id]! / (100 * 500) / expected - 1)).toBeLessThan(0.03);
});

test("a dying character is saved about as often as the stabilize rules say", () => {
  const dice = new Dice();
  dice.seed(8);
  const fight = new Fight(dice);
  const stats = new Stats();
  let alive = 0;
  const n = 40000;
  for (let i = 0; i < n; i++) {
    const c = { dying: true, dead: false, hp: 0, successes: 0, failures: 0, downedBy: -1, buildId: 0 } as unknown as Character;
    while (c.dying) fight.stabilise(c, stats, null);
    if (!c.dead) alive++;
  }
  // Worked out exactly by walking every success and failure count.
  const chance = (s: number, f: number): number => (f >= 3 ? 0 : s >= 3 ? 1 : (1 / 20) + (10 / 20) * chance(s + 1, f) + (8 / 20) * chance(s, f + 1) + (1 / 20) * chance(s, f + 2));
  expect(Math.abs(alive / n - chance(0, 0))).toBeLessThan(0.01);
});

test("the same seed always gives the same campaign, with or without a log", () => {
  const run = (log: boolean) => {
    const s = new Stats();
    const c = new Campaign(s);
    const lines: string[] = [];
    const r = [11, 12, 13, 14].map((seed) => c.run(seed, cautious, log ? (l) => lines.push(l) : null));
    return JSON.stringify([r, s]);
  };
  expect(run(true)).toBe(run(false));
});

test("totals agree with each other", () => {
  const a = new Stats();
  const c = new Campaign(a);
  for (let i = 0; i < 1500; i++) c.run(i, STYLES[i % 2]!);
  const sum = (x: number[]) => x.reduce((t, n) => t + n, 0);
  expect(sum(a.level.wipes) + a.finished + a.stalled).toBe(a.campaigns);
  expect(sum(a.level.deaths)).toBe(sum(a.build.deaths));
  expect(sum(a.level.downs)).toBe(sum(a.monster.downs));
  expect(sum(a.level.roomFights) + sum(a.level.wanderFights)).toBe(sum(a.cellFights));
  expect(sum(a.monster.deaths)).toBe(sum(a.level.deaths));
  const both = add(add(new Stats(), a), a);
  expect(both.campaigns).toBe(3000);
});
