import { expect, test } from "vitest";
import { BUILDS, newCharacter, refresh, type Character } from "../src/character";
import { Fight } from "../src/fight";
import { MONSTERS } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";
import { turnLevel, turnOdds, turnResult } from "../src/turning";

const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
const at = (level: number, name: string, led = false) => turnResult(level, by(name), led);

/** A character of this class and level who is hard to hurt and hits nothing. */
function priest(dice: Dice, id: string, level: number): Character {
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === id));
  c.levels = c.levels.map(() => level);
  c.level = level;
  refresh(c);
  c.ready.length = 0;
  c.pack.length = 0;
  c.main.hit = -99;
  c.main.bonus = -99;
  return Object.assign(c, { hp: 1e5, maxHp: 1e5, lucky: false });
}
function fight(level: number, id: string, names: string[], n: number, each: (s: Stats, f: Fight) => void): Stats {
  const all = new Stats();
  const dice = new Dice();
  dice.seed(7);
  for (let i = 0; i < n; i++) {
    const stats = new Stats();
    const f = new Fight(dice, false);
    const c = priest(dice, id, level);
    let round = 0;
    // One try to a fight: nothing more happens after the first round, so end it there.
    try {
      f.run([c], names.map(by), STYLES[0]!, stats, (l) => { if (/^ {2}Round/.test(l) && ++round > 3) throw new Error("stop"); });
    } catch (e) {
      if ((e as Error).message !== "stop") throw e;
    }
    each(stats, f);
    all.turnTries[0]! += stats.turnTries[0]!;
    all.turnTries[1]! += stats.turnTries[1]!;
    all.turnWorked[0]! += stats.turnWorked[0]!;
    all.turnWorked[1]! += stats.turnWorked[1]!;
  }
  return all;
}

test("the table is read by DL and level", () => {
  expect(at(1, "Skeleton")).toBe("10");
  expect(at(4, "Zombie")).toBe("T");
  expect(at(6, "Skeleton")).toBe("D");
  expect(at(8, "Shadow")).toBe("D*");
  expect(at(1, "Mummy")).toBe("-");
  expect(at(11, "Mummy")).toBe("T");
  expect(at(13, "Mummy")).toBe("D");
  expect(at(7, "Vampire")).toBe("-");
  expect(at(8, "Vampire")).toBe("20");
  expect(at(20, "Dracolich")).toBe("10");
  expect(at(20, "Death Knight")).toBe("-"); // cannot be turned
  expect(at(20, "Goblin")).toBe("-");
  expect(at(5, "Ghoul")).toBe("4");
  expect(at(5, "Ghoul", true)).toBe("13"); // with its king there, as DL 5
  expect(at(5, "Ghast", true)).toBe(at(5, "Ghast"));
  expect(turnOdds("16")).toBeCloseTo(0.25);
  expect([turnOdds("-"), turnOdds("T"), turnOdds("D*")]).toEqual([0, 1, 1]);
});

test("Clerics turn at their level, Paladins from 3rd as two lower", () => {
  expect(turnLevel({ classes: ["Cleric"], levels: [5] })).toBe(5);
  expect(turnLevel({ classes: ["Paladin"], levels: [2] })).toBe(0);
  expect(turnLevel({ classes: ["Paladin"], levels: [3] })).toBe(1);
  expect(turnLevel({ classes: ["Fighter", "Cleric"], levels: [6, 4] })).toBe(4);
  expect(turnLevel({ classes: ["Wizard"], levels: [20] })).toBe(0);
});

test("one try a fight, at the odds in the table", () => {
  const n = 4000;
  const s = fight(1, "cleric-healer", ["Skeleton"], n, (x) => expect(x.turnTries[0]).toBeLessThanOrEqual(1));
  expect(s.turnTries[0]).toBeGreaterThan(n * 0.95);
  expect(Math.abs(s.turnWorked[0]! / s.turnTries[0]! - 0.55)).toBeLessThan(0.03);
  const p = fight(5, "paladin-shield", ["Skeleton"], n, () => {});
  expect(Math.abs(p.turnWorked[1]! / p.turnTries[1]! - 0.85)).toBeLessThan(0.03);
});

test("the lowest DL goes first, 2d6 in all, and D destroys", () => {
  let turned = 0;
  let destroyed = 0;
  fight(6, "cleric-healer", ["Ghoul", "Skeleton", "Ghoul", "Skeleton"], 400, (s) => {
    const [sk, gh] = [by("Skeleton").id, by("Ghoul").id];
    expect(s.monster.turned[sk]).toBe(0);
    expect(s.monster.destroyed[gh]).toBe(0);
    if (s.monster.turned[gh]! > 0) expect(s.monster.destroyed[sk]).toBe(2);
    turned += s.monster.turned[gh]!;
    destroyed += s.monster.destroyed[sk]!;
  });
  expect(destroyed).toBeGreaterThan(turned);
  expect(turned).toBeGreaterThan(400);
});

test("nobody tries it on the living, or on a Death Knight", () => {
  const s = fight(20, "cleric-healer", ["Death Knight", "Ogre"], 20, () => {});
  expect(s.turnTries).toEqual([0, 0, 0]);
});
