import { expect, test } from "vitest";
import { STATS, spells, startingOptions, type ClassName } from "../../src/rules";
import { OPTION_SLOTS, WEAPON_FILTERS, classAllowsWeapon, weaponByName } from "../../src/engine/equipment";
import { BUILDS, CLASS_TABLES, levelFor, newCharacter } from "../src/character";
import { Dice } from "../src/rng";

const canPick = (options: string[], weapon: string) =>
  options.some((o) => OPTION_SLOTS[o]!.some((s) => (s.kind === "weapon" && s.name === weapon) || (s.kind === "pick" && WEAPON_FILTERS[s.filter].test(weaponByName(weapon)))));

test("two builds for each class", () => {
  const count = new Map<string, number>();
  for (const b of BUILDS) count.set(b.cls, (count.get(b.cls) ?? 0) + 1);
  expect([...count.values()]).toEqual(new Array(9).fill(2));
});

for (const b of BUILDS)
  test(`${b.name}: stats, equipment and spells are all in the handbook`, () => {
    expect([...b.stats].sort()).toEqual([...STATS].sort());
    for (const kit of [b, ...(b.small ? [b.small] : [])]) {
      expect(startingOptions[b.cls].choiceOne).toContain(kit.choiceOne);
      for (const o of kit.choiceTwo) expect(startingOptions[b.cls].choiceTwo).toContain(o);
      expect(canPick([kit.choiceOne, ...kit.choiceTwo], kit.weapon), kit.weapon).toBe(true);
      expect(classAllowsWeapon(b.cls, weaponByName(kit.weapon))).toBe(true);
    }
    for (const w of [b.meleeWeapon, b.offHand]) if (w) expect(canPick([b.choiceOne, ...b.choiceTwo], w), w).toBe(true);
    expect([b.weapon, b.meleeWeapon, b.offHand, b.small?.weapon]).not.toContain("Lance"); // mounted only (David)
    const lists = spells[b.cls as ClassName]?.levels;
    if (!lists) expect(b.spells).toBeUndefined();
    else {
      for (const [level, list] of Object.entries(lists)) {
        if (level === "0") continue;
        expect(b.spells![level]?.length, `level ${level}`).toBeGreaterThan(0);
        for (const s of b.spells![level]!) expect(list, `${s} is not a level ${level} ${b.cls} spell`).toContain(s);
        expect(new Set(b.spells![level]).size).toBe(b.spells![level]!.length);
      }
    }
    const every = new Set(Object.values(spells).flatMap((c) => Object.values(c!.levels).flat()));
    for (const s of b.secrets ?? []) expect(every, s).toContain(s);
  });

test("levels follow each class's XP column, and Extra Attack and Cleave arrive on time", () => {
  expect(levelFor("Fighter", 399)).toBe(1);
  expect(levelFor("Fighter", 400)).toBe(2);
  expect(levelFor("Fighter", 1_000_000)).toBe(20);
  expect(CLASS_TABLES.Fighter.attacks).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
  expect([1, 3, 9, 16].map((l) => CLASS_TABLES.Fighter.cleaveDl[l - 1])).toEqual([-1, 1, 2, 4]);
  expect(CLASS_TABLES.Bard.attacks[9]).toBe(2);
  expect(CLASS_TABLES.Thief.attacks[19]).toBe(1);
});

test("new characters have sound numbers", () => {
  const dice = new Dice();
  dice.seed(5);
  for (let i = 0; i < 3000; i++) {
    const c = newCharacter(dice);
    expect(c.maxHp).toBeGreaterThan(0);
    expect(c.ac).toBeGreaterThan(5);
    expect(c.ac).toBeLessThan(23);
    if (c.build.armour.length) expect(c.armour, c.build.name).not.toBeNull();
  }
});
