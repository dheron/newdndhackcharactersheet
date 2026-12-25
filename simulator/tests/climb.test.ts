import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import type { Character } from "../src/character";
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
