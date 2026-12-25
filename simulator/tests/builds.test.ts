import { expect, test } from "vitest";
import { STATS, spells, startingOptions, type ClassName } from "../../src/rules";
import { OPTION_SLOTS, WEAPON_FILTERS, classAllowsWeapon, weaponByName } from "../../src/engine/equipment";
import { CLASS_TABLES, levelFor, newCharacter, xpFor } from "../src/character";
import { BUILDS, BY_RACE, COMBOS, LINES, order, suits } from "../src/builds";
import { multiclassOptions } from "../../src/engine/multiclass";
import { restrictionsFor } from "../../src/engine/equipment";
import { races } from "../../src/rules";
import { Dice } from "../src/rng";
import { COMBAT_SPELLS, combatSpellId } from "../src/spellbook";
import { levelUp } from "../src/character";
import { spellSlots, spellsPrepared } from "../../src/rules";

const canPick = (options: string[], weapon: string) =>
  options.some((o) => OPTION_SLOTS[o]!.some((s) => (s.kind === "weapon" && s.name === weapon) || (s.kind === "pick" && WEAPON_FILTERS[s.filter].test(weaponByName(weapon)))));

test("two builds for each class, three for the Fighter", () => {
  const count = new Map<string, number>();
  for (const b of BUILDS) count.set(b.cls, (count.get(b.cls) ?? 0) + 1);
  expect(count.size).toBe(9);
  for (const [cls, n] of count) expect(n, cls).toBe(cls === "Fighter" ? 3 : 2);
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

test("every combat spell is on a class list, once", () => {
  const every = new Set(Object.values(spells).flatMap((c) => Object.values(c!.levels).flat()));
  for (const s of COMBAT_SPELLS) expect(every, s).toContain(s);
  expect(new Set(COMBAT_SPELLS).size).toBe(COMBAT_SPELLS.length);
});

test("prepared spells keep to the limit, the slots and the list, and every combat spell turns up", () => {
  const dice = new Dice();
  dice.seed(6);
  const seen = new Set<string>();
  for (let i = 0; i < 6000; i++) {
    const c = newCharacter(dice);
    c.xp = xpFor(c.classes, 1 + (i % 20));
    levelUp(c, dice);
    if (c.two) for (const s of c.two.prepared) expect(c.prepared).not.toContain(s);
    for (const b of c.two ? [c, c.two] : [c]) {
      const cls = b.castAs;
      const limit = spellsPrepared(cls, b.castLevel);
      if (limit === null) {
        expect(b.prepared).toEqual([]);
        continue;
      }
      expect(b.prepared.length).toBeLessThanOrEqual(limit);
      expect(new Set(b.prepared).size).toBe(b.prepared.length);
      const top = spellSlots(cls, b.castLevel).length;
      const lists = spells[cls]!.levels;
      const castable = Array.from({ length: top }, (_, l) => lists[String(l + 1)]!).flat();
      if (cls === "Bard" || cls === "Wizard") for (const s of b.prepared) expect(b.known).toContain(s);
      if (cls !== "Bard") for (const s of b.prepared) expect(castable, `${cls} ${b.castLevel}`).toContain(s);
      if (cls === "Wizard" && b.known.length > 1) for (const s of ["Shield", "Mage Armor", ...(b.castLevel >= 5 ? ["Counterspell"] : [])]) expect(b.prepared, `Wizard ${b.castLevel}`).toContain(s);
      if (cls === "Druid" && b.castLevel >= 3) expect([...c.prepared, ...(c.two?.prepared ?? [])]).toContain("Barkskin");
      for (const s of b.prepared) if (combatSpellId(s) >= 0) seen.add(s);
    }
  }
  expect(COMBAT_SPELLS.filter((s) => !seen.has(s))).toEqual([]);
});

test("about a quarter of characters are multiclass, in combinations their race allows (David)", () => {
  const dice = new Dice();
  dice.seed(8);
  const n = 60000;
  const seen = new Set<string>();
  let multi = 0;
  for (let i = 0; i < n; i++) {
    const c = newCharacter(dice);
    if (c.classes.length === 1) continue;
    multi++;
    const label = c.classes.join("/");
    seen.add(label);
    expect(multiclassOptions(c.race.name).map((o) => o.join("/")), c.race.name).toContain(label);
    if (c.armour) expect(restrictionsFor([...c.classes], c.armour)).toEqual([]);
    if (c.classes.includes("Wizard")) expect([c.armour, c.shield]).toEqual([null, false]);
  }
  expect(multi / n).toBeGreaterThan(0.17);
  expect(multi / n).toBeLessThan(0.3);
  expect(COMBOS.length).toBe(20);
  expect(seen.size).toBe(20);
  expect(BY_RACE.map((o) => o.length)).toEqual(races.map((r) => multiclassOptions(r.name).length));
});

test("multiclass characters follow the handbook: split XP, divided hit points, the best attack bonus and saves", () => {
  const dice = new Dice();
  dice.seed(9);
  const line = LINES.findIndex((l) => l.id === "fighter-wizard");
  for (let i = 0; i < 200; i++) {
    const c = newCharacter(dice, line);
    expect(c.pool.map((p) => p.die)).toEqual([10, 4]);
    expect(c.maxHp).toBe(Math.max(2, Math.floor((14 + c.pool[0]!.con + c.pool[1]!.con) / 2)));
    c.xp = 40000;
    levelUp(c, dice);
    expect(c.levels).toEqual([levelFor("Fighter", 20000), levelFor("Wizard", 20000)]);
    expect(c.main.hit).toBe(CLASS_TABLES.Fighter.attack[c.levels[0]! - 1]! + (c.main.ranged ? c.bonuses.rangedHit : c.bonuses.meleeHit));
    expect(c.slotsMax).toEqual(spellSlots("Wizard", c.levels[1]!));
    expect(c.hitDiceMax).toBe(c.levels[0]! + c.levels[1]!);
  }
  const two = newCharacter(dice, LINES.findIndex((l) => l.id === "druid-wizard"));
  expect([two.castAs, two.two!.castAs]).toEqual(["Druid", "Wizard"]);
  expect(suits(["Fighter", "Thief"], "Plate")).toBe(false);
  expect(suits(["Fighter", "Cleric"], "Plate")).toBe(true);
  expect(suits(["Fighter", "Wizard"], "Shield")).toBe(false);
});

test("the class follows the best score, and every score it lives by is high if any choice allows it (David)", () => {
  const dice = new Dice();
  dice.seed(10);
  const lives: Record<string, string[]> = { Wizard: ["INT"], Bard: ["INT"], Cleric: ["WIS"], Druid: ["WIS"], Paladin: ["STR"], Barbarian: ["STR"], Ranger: ["STR", "DEX"], Fighter: ["STR", "DEX"], Thief: ["STR", "DEX"] };
  let kept = 0;
  for (let i = 0; i < 40000; i++) {
    const c = newCharacter(dice);
    const s = c.scores;
    const why = `${c.classes.join("/")} ${JSON.stringify(s)}`;
    const peak = Math.max(s.STR, s.DEX, s.INT, s.WIS);
    expect(c.build.keys.some((k) => s[k] === peak), why).toBe(true);
    if (peak >= 15) for (const cls of c.classes) expect(Math.max(...lives[cls]!.map((k) => s[k as "STR"])), why).toBeGreaterThanOrEqual(15);
    if (c.classes.length === 1 && ["Paladin", "Ranger"].includes(c.build.cls)) expect(s.WIS, why).toBeGreaterThanOrEqual(15);
    if (c.classes.length === 1 && c.build.cls === "Barbarian") expect(Math.max(s.DEX, s.CON), why).toBeGreaterThanOrEqual(15);
    // Nobody hides behind a crossbow with a stronger arm for the front.
    if (["Cleric", "Druid"].includes(c.build.cls) && c.classes.length === 1) expect(c.build.row === "back" ? c.bonuses.meleeHit + c.bonuses.damage <= c.bonuses.rangedHit : c.bonuses.meleeHit + c.bonuses.damage >= c.bonuses.rangedHit, why).toBe(true);
    if (c.meant.classes.join() === c.classes.join()) kept++;
  }
  expect(kept / 40000).toBeGreaterThan(0.3);
});

test("the first roll goes to a score without a racial bonus (David)", () => {
  const great = BUILDS.find((b) => b.id === "fighter-great")!;
  expect(order(great, {})[0]).toBe("STR");
  expect(order(great, { STR: 1, CON: 1 }).slice(0, 3)).toEqual(["DEX", "STR", "CON"]);
  expect(order(BUILDS.find((b) => b.id === "wizard-blaster")!, { INT: 1, CHA: 1, WIS: -1 }).slice(0, 2)).toEqual(["CON", "INT"]);
  for (const b of BUILDS) expect(new Set(order(b, { DEX: 1, WIS: 1 })).size).toBe(6);
});
