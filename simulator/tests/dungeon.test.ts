import { expect, test } from "vitest";
import groups from "../data/groups.json";
import tables from "../data/tables.json";
import { HORDE, ITEMS, ROOM_KINDS, emptyRoomDl, primaryDl, rollCoins, rollEncounter, rollItems, rollRoom, type FightKind, type Item } from "../src/dungeon";
import { BY_DL, MONSTERS } from "../src/monsters";
import { Dice } from "../src/rng";

const dice = new Dice();

test("every monster is imported, and every DL the dungeon needs has one", () => {
  expect(MONSTERS).toHaveLength(263);
  for (let level = 1; level <= 19; level++) for (const dl of (tables.dlByDungeonLevel as Record<string, number[]>)[level]!) expect(BY_DL.get(dl)?.length, `DL ${dl}`).toBeGreaterThan(0);
});

test("rooms come up as often as the worksheet says", () => {
  dice.seed(1);
  const n = 200000;
  const seen: Record<string, number> = {};
  for (let i = 0; i < n; i++) { const k = rollRoom(dice); seen[k] = (seen[k] ?? 0) + 1; }
  for (const k of ROOM_KINDS) expect(Math.abs((seen[k] ?? 0) / n - tables.rooms[k])).toBeLessThan(0.004);
});

test("a single monster is 1, and a boss brings 1d3+1", () => {
  dice.seed(2);
  const sizes = [new Set<number>(), new Set<number>()];
  for (let i = 0; i < 3000; i++) for (const k of [0, 2] as FightKind[]) sizes[k / 2]!.add(rollEncounter(5, k, false, false, dice).monsters.length);
  expect(sizes.map((s) => [...s].sort())).toEqual([[1], [3, 4, 5]]);
});

test("groups are 1d3+2 below the Primary DL, 1d3+1 at it and 1d2+1 above it", () => {
  dice.seed(2);
  const count = new Map<number, number[]>();
  const n = 60000;
  for (let i = 0; i < n; i++) {
    const e = rollEncounter(5, 1, false, false, dice);
    if (e.monsters[0]!.name in groups.atMost) continue; // these have a test of their own
    if (!count.has(e.dl)) count.set(e.dl, [0, 0, 0, 0, 0, 0]);
    count.get(e.dl)![e.monsters.length]!++;
    expect(e.monsters.every((m) => m.dl === e.dl)).toBe(true);
  }
  // At dungeon level 5 the Primary DL is 4.
  const odds: Record<number, number[]> = { 1: [3, 4, 5], 2: [3, 4, 5], 3: [3, 4, 5], 4: [2, 3, 4], 5: [2, 3] };
  expect([...count.keys()].sort()).toEqual([1, 2, 3, 4, 5]);
  for (const [dl, sizes] of Object.entries(odds)) {
    const row = count.get(+dl)!;
    const total = row.reduce((a, b) => a + b, 0);
    row.forEach((x, size) => expect(Math.abs(x / total - (sizes.includes(size) ? 1 / sizes.length : 0)), `DL ${dl}, ${size}`).toBeLessThan(0.03));
  }
});

test("solo monsters never come in numbers, and a DL without a group monster sends a boss with followers (David)", () => {
  dice.seed(5);
  for (const n of groups.solo) expect(MONSTERS.some((m) => m.name === n), n).toBe(true);
  expect(groups.solo.filter((n) => groups.rare.includes(n))).toEqual([]);
  const seen = new Set<string>();
  let turned = 0;
  for (let level = 1; level <= 19; level++) for (let i = 0; i < 6000; i++) {
    const kind = (i % 3) as FightKind;
    const e = rollEncounter(level, kind, false, false, dice);
    for (const m of new Set(e.monsters)) if (groups.solo.includes(m.name)) {
      seen.add(m.name);
      expect(e.monsters.filter((x) => x === m), `${m.name} at level ${level}`).toHaveLength(1);
    }
    if (e.slot === HORDE) continue;
    expect(e.monsters[0]!.dl).toBe(e.dl);
    if (kind === 1) {
      expect(e.monsters.length).toBeGreaterThan(1);
      const some = BY_DL.get(e.dl)!.some((m) => !groups.solo.includes(m.name));
      if (!some) turned++;
      expect(e.kind, `DL ${e.dl}`).toBe(some ? 1 : 2);
    } else expect(e.kind).toBe(kind);
  }
  // 534 since the high-level group monsters of 2026-12-25; it was above 1,000 before.
  expect(turned).toBeGreaterThan(300);
  expect(seen.size).toBeGreaterThan(groups.solo.length * 0.9);
});

test("from dungeon level 8 most groups are many weaker monsters, and bosses have weaker followers (David)", () => {
  dice.seed(8);
  const steps = [...new Set(MONSTERS.map((m) => m.dl))].sort((a, b) => a - b);
  const sizes = { group: [[4, 5, 6], [6, 7, 8], [8, 9, 10]], followers: [[2, 3, 4], [4, 5, 6], [6, 7, 8]] };
  for (let level = 6; level <= 19; level++) {
    const seen = { group: new Set<string>(), followers: new Set<string>() };
    let weak = 0;
    const n = 4000;
    const at = steps.indexOf(primaryDl(level));
    const some = (dl: number) => BY_DL.get(dl)!.some((m) => !groups.solo.includes(m.name));
    const expected = { group: new Set<string>(), followers: new Set<string>() };
    if (level >= 8) for (const k of [5, 6, 7]) {
      let i = at - k;
      while (!some(steps[i]!)) i--;
      for (const as of ["group", "followers"] as const) for (const x of sizes[as][k - 5]!) expected[as].add(`${steps[i]} x${x}`);
    }
    for (let i = 0; i < n; i++) {
      const g = rollEncounter(level, 1, true, false, dice);
      if (g.slot === HORDE) {
        weak++;
        expect(new Set(g.monsters).size).toBe(1);
        // Treasure goes by what the worksheet rolled.
        expect(steps.indexOf(g.dl)).toBeGreaterThanOrEqual(at - 3);
        seen.group.add(`${g.monsters[0]!.dl} x${g.monsters.length}`);
      }
      const b = rollEncounter(level, 2, true, false, dice);
      expect(b.monsters[0]!.dl).toBe(b.dl);
      seen.followers.add(`${b.monsters[1]!.dl} x${b.monsters.length - 1}`);
    }
    if (level < 8) expect(weak).toBe(0);
    else {
      expect(Math.abs(weak / n - 0.8), `level ${level}`).toBeLessThan(0.03);
      expect([...seen.group].sort()).toEqual([...expected.group].sort());
      expect([...seen.followers].sort()).toEqual([...expected.followers].sort());
    }
  }
});

test("monsters that hold or petrify come in numbers only two steps below the Primary DL, and never from dungeon level 8", () => {
  dice.seed(4);
  const steps = [...new Set(MONSTERS.map((m) => m.dl))].sort((a, b) => a - b);
  for (const n of groups.rare) expect(MONSTERS.some((m) => m.name === n), n).toBe(true);
  const near = { alone: 0, many: 0 };
  let far = 0;
  let deep = 0;
  for (let level = 1; level <= 12; level++) for (let i = 0; i < 6000; i++) {
    const e = rollEncounter(level, (i % 3) as FightKind, false, false, dice);
    const count = new Map<string, number>();
    for (const m of e.monsters) count.set(m.name, (count.get(m.name) ?? 0) + 1);
    for (const m of new Set(e.monsters)) if (groups.rare.includes(m.name)) {
      const below = steps.indexOf(primaryDl(level)) - steps.indexOf(m.dl);
      if (level >= 8) {
        // Alone, or the boss.
        expect(count.get(m.name), `${m.name} at ${level}`).toBe(1);
        deep++;
      } else if (count.get(m.name) === 1) near.alone += below < 2 ? 1 : 0;
      else if (below < 2) near.many++;
      else far++;
    }
  }
  expect(near.many).toBe(0);
  expect(deep).toBeGreaterThan(100);
  expect(near.alone).toBeGreaterThan(500);
  expect(far).toBeGreaterThan(500);
});

test("coins, gems and art average what the sheet says", () => {
  // Coin Tables v3, "Tables total avg".
  const sheet: [number, number][] = [[0.25, 49.9], [0.5, 46.9], [1, 44.3], [5, 801.4], [10, 1916.4], [15, 15716.3], [20, 40507.5]];
  dice.seed(3);
  for (const [dl, average] of sheet) {
    let t = 0;
    const n = 150000;
    for (let i = 0; i < n; i++) t += rollCoins(dl, 1, dice);
    expect(Math.abs(t / n / average - 1), `DL ${dl}`).toBeLessThan(0.03);
  }
});

test("treasure per room matches the sheet's own check, dungeon levels 1 to 19", () => {
  // Coin Tables v3 "Tables give per room". Loot Tables v12 gives no figures of its own, but Coin Tables v3 says that
  // coins and items together still come to the implied total: implied gold (which Coin Tables v2 matched) plus implied magic.
  // So items per room are v2's coins plus the implied magic, less v3's "Needed coin/gem/art gold per room".
  const coins = [30.3, 42.7, 94.6, 173.7, 295.7, 457.3, 599.1, 712.5, 808.4, 919.8, 1173.6, 1663.4, 2694.5, 4938.7, 7185.6, 9342.6, 12211.7, 14856.1, 17775.6];
  const needed = [30.5, 41.9, 97.2, 171, 296, 459.6, 597.9, 713.2, 810.1, 915, 1183.2, 1663.1, 2682.3, 5071.3, 7083.3, 9329.2, 12189.7, 14721.6, 17357.6];
  const before = [41.4, 55.7, 112.6, 220.8, 370.2, 564.3, 760.8, 943.6, 1140.4, 1381.2, 1751.9, 2453.5, 3421.6, 5125.7, 7343.2, 9655.4, 12573.7, 15226.3, 17863.8];
  const implied = [43.95, 50.48, 61.54, 80.54, 120.04, 180.04, 267.25, 382.18, 535.9, 757.87, 1226.71, 2537.16, 4611.94, 8030.32, 12753.23, 17485.61, 22743.81, 27737.64, 32548.63];
  const magic = implied.map((x, i) => x + before[i]! - needed[i]!);
  // David's artifact limits take this share off the item value, worked out from the tables by hand: most at levels 9 to 11.
  const lost: Record<number, number> = { 1: 0.03, 3: 0.028, 6: 0.03, 10: 0.124, 14: 0.01, 19: 0.001 };
  dice.seed(4);
  const out: Item[] = [];
  for (const level of [1, 3, 6, 10, 14, 19]) {
    let c = 0;
    let m = 0;
    const n = 400000;
    for (let i = 0; i < n; i++) {
      const k = rollRoom(dice);
      if (!k.endsWith("Treasure")) continue;
      const row = ["single", "group", "boss", "empty"].findIndex((x) => k.startsWith(x));
      const dl = row === 3 ? emptyRoomDl(level) : rollEncounter(level, row as FightKind, true, false, dice).dl;
      c += rollCoins(dl, tables.rollSets[(["single", "group", "boss", "emptyTreasure"] as const)[row]!], dice);
      out.length = 0;
      rollItems(row, row === 3 ? level : dl, dice, out);
      for (const x of out) m += x.value;
    }
    expect(Math.abs(c / n / coins[level - 1]! - 1), `coins at level ${level}`).toBeLessThan(0.04);
    expect(Math.abs(m / n / (magic[level - 1]! * 1.02 * (1 - lost[level]!)) - 1), `magic at level ${level}`).toBeLessThan(0.07);
  }
  expect(ITEMS.filter((i) => /Scroll|Potion/.test(i.name)).every((i) => i.value === 0)).toBe(true);
}, 60000);

test("no artifact below row 13, and a roll climbs one rarity at most (David)", () => {
  dice.seed(6);
  const out: Item[] = [];
  const rows: [number, number][] = [[0, 12], [1, 11], [2, 12], [3, 9], [3, 12], [1, 4]];
  for (const [row, dl] of rows) for (let i = 0; i < 150000; i++) rollItems(row, dl, dice, out);
  expect(out.some((i) => i.name.startsWith("Artifact"))).toBe(false);
  // Row 1/2 of single monsters gives Rare at best, so one step up is Very Rare.
  out.length = 0;
  for (let i = 0; i < 1500000; i++) rollItems(0, 0.5, dice, out);
  expect(out.some((i) => /^(Legendary|Artifact)/.test(i.name))).toBe(false);
  out.length = 0;
  for (let i = 0; i < 20000; i++) rollItems(1, 16, dice, out);
  expect(out.some((i) => i.name.startsWith("Artifact"))).toBe(true);
}, 30000);
