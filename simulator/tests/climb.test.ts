import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { fillSlots, levelUp, newCharacter, xpFor, type Character } from "../src/character";
import { primaryDl, rollWandering, topDl, type Encounter } from "../src/dungeon";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";

const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
interface Inside { climb(n: number): void; averageLevel(): number; party: Character[]; haul: number[]; stash: unknown[]; gold: number; rooms: number }

test("a party for a high level plays up from level 1 and keeps only what it found", () => {
  const stats = new Stats();
  const run = new Campaign(stats, { startLevel: 10 });
  const inside = run as unknown as Inside;
  const climb = inside.climb.bind(run);
  let seen = 0;
  inside.climb = (n) => {
    climb(n);
    seen++;
    expect(inside.averageLevel()).toBeGreaterThanOrEqual(10);
    expect(inside.party.length).toBe(4);
    for (const c of inside.party) expect(!c.dead && !c.stone && c.hp === c.maxHp).toBe(true);
    // Nothing it wears was handed out: every bonus item in use or in the bag was found.
    const worn = sum(inside.party.map((c) => Object.values(c.worn).filter((x) => x && x.gear.plus > 0).length));
    expect(worn).toBeLessThanOrEqual(sum(inside.haul));
    // The way up is not counted.
    expect(sum(stats.level.roomFights) + sum(stats.level.rooms)).toBe(before);
  };
  let before = 0;
  for (let i = 0; i < 40; i++) {
    before = sum(stats.level.roomFights) + sum(stats.level.rooms);
    run.run(i, STYLES[i % 2]!);
  }
  expect(seen).toBe(40);
  expect(sum(stats.level.reached.slice(1, 10))).toBe(0);
  expect(stats.campaigns).toBe(40);
  expect(sum(stats.level.roomFights)).toBeGreaterThan(0);
});

test("a party with magic items turned off climbs without any", () => {
  const run = new Campaign(new Stats(), { startLevel: 8, noItems: true });
  run.run(1, STYLES[0]!);
  expect(sum((run as unknown as Inside).haul)).toBe(0);
});

interface Depth { party: Character[]; wary: boolean; dungeonLevel(): number; ranAgain(): void; longRest(): boolean; wander(n: number): boolean; battle(level: number, e: Encounter): boolean; fight: { tooStrong: [number, number] } }
/** A party partway through a campaign, with wandering monsters turned off. */
const midway = (levels: number[]): Depth => {
  const run = new Campaign(new Stats(), {});
  run.run(3, STYLES[0]!);
  const x = run as unknown as Depth;
  const dice = new Dice();
  dice.seed(7);
  x.party = levels.map((l) => {
    // One class each: the classes of a combination can stand a level apart on the same XP.
    let c = newCharacter(dice);
    while (c.classes.length > 1) c = newCharacter(dice);
    c.xp = xpFor(c.classes, l);
    levelUp(c, dice);
    c.hp = c.maxHp;
    fillSlots(c);
    return c;
  });
  Object.assign(x, { missing: 0, bodies: [], hoard: 0, flights: 0 });
  x.wary = false;
  x.wander = () => true;
  return x;
};

test("the dungeon level is the lowest character's, not the average", () => {
  expect(midway([8, 8, 8, 5]).dungeonLevel()).toBe(5);
  expect(midway([20, 20, 20, 20]).dungeonLevel()).toBe(19);
});

test("a party that runs twice between long rests drops back one level, and returns after a long rest if it has not run again", () => {
  const x = midway([6, 6, 7, 6]);
  expect(x.longRest()).toBe(true);
  const level = Math.min(...x.party.map((c) => c.level));
  x.ranAgain();
  expect(x.dungeonLevel()).toBe(level);
  x.ranAgain();
  expect(x.dungeonLevel()).toBe(level - 1);
  for (let i = 0; i < 5; i++) x.ranAgain();
  expect(x.dungeonLevel()).toBe(level - 1);
  // It ran since the last long rest, so it stays back until the one after.
  x.longRest();
  expect(x.wary).toBe(true);
  x.longRest();
  expect(x.wary).toBe(false);
  // Without another run, one long rest is enough.
  x.ranAgain();
  x.ranAgain();
  expect(x.wary).toBe(true);
  x.longRest();
  expect(x.wary).toBe(false);
  // One run, a long rest, and another run do not add up.
  x.ranAgain();
  x.longRest();
  x.ranAgain();
  expect(x.wary).toBe(false);
});

test("nobody goes below dungeon level 1", () => {
  const x = midway([1, 1, 1, 1]);
  x.ranAgain();
  x.ranAgain();
  expect(x.dungeonLevel()).toBe(1);
});

test("a party that has dropped back judges monsters by its own level", () => {
  const x = midway([9, 9, 9, 9]);
  x.battle(8, rollWandering(8, new Dice()));
  expect(x.fight.tooStrong).toEqual([topDl(9), primaryDl(9)]);
});

test("a party that runs and has someone to replace goes to town: no monsters, all restored, someone new (David)", () => {
  const stats = new Stats();
  const run = new Campaign(stats, {});
  let trips = 0;
  let fights = 0;
  let inTown = false;
  const x = run as unknown as { party: Character[]; toTown: boolean; longRest(): boolean };
  const rest = x.longRest.bind(run);
  run.watch = () => { fights++; expect(inTown).toBe(false); expect(x.toTown).toBe(false); };
  x.longRest = () => {
    if (!x.toTown) return rest();
    inTown = true;
    const ok = rest();
    inTown = false;
    trips++;
    expect(ok).toBe(true);
    expect(x.toTown).toBe(false);
    expect(x.party).toHaveLength(4);
    for (const c of x.party) {
      expect(c.hitDice).toBe(c.hitDiceMax);
      if (!c.cursed && !c.rot) expect(c.hp).toBe(c.maxHp);
    }
    return ok;
  };
  for (let i = 0; i < 150; i++) run.run(i, STYLES[i % 2]!);
  expect(trips).toBeGreaterThan(50);
  // After running, when someone levels up, and for potions.
  expect(stats.towns).toBeGreaterThan(50);
  const planned = [...stats.level.townLevel, ...stats.level.townPotions].reduce((a, b) => a + b, 0);
  expect(stats.towns + planned).toBeGreaterThanOrEqual(trips);
  expect(fights).toBeGreaterThan(1000);
});
