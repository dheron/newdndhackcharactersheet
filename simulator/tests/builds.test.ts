import { expect, test } from "vitest";
import { STATS, spells, startingOptions, type ClassName } from "../../src/rules";
import { OPTION_SLOTS, WEAPON_FILTERS, classAllowsWeapon, weaponByName } from "../../src/engine/equipment";
import { CLASS_TABLES, levelFor, newCharacter, xpFor } from "../src/character";
import { OPEN_TO, BUILDS, BY_RACE, COMBOS, LINES, follow, order, suits } from "../src/builds";
import { multiclassOptions } from "../../src/engine/multiclass";
import { restrictionsFor } from "../../src/engine/equipment";
import { races } from "../../src/rules";
import { Dice } from "../src/rng";
import { COMBAT_SPELLS, combatSpellId } from "../src/spellbook";
import { levelUp } from "../src/character";
import { spellSlots, spellsPrepared } from "../../src/rules";

const canPick = (options: string[], weapon: string) =>
  options.some((o) => OPTION_SLOTS[o]!.some((s) => (s.kind === "weapon" && s.name === weapon) || (s.kind === "pick" && WEAPON_FILTERS[s.filter].test(weaponByName(weapon)))));

test("two builds for each class, three for the Fighter and one for the Thief", () => {
  const count = new Map<string, number>();
  for (const b of BUILDS) count.set(b.cls, (count.get(b.cls) ?? 0) + 1);
  expect(count.size).toBe(9);
  for (const [cls, n] of count) expect(n, cls).toBe(cls === "Fighter" ? 3 : cls === "Thief" ? 1 : 2);
});

for (const b of BUILDS)
  test(`${b.name}: stats, equipment and spells are all in the handbook`, () => {
    expect(b.stats.flat().sort()).toEqual([...STATS].sort());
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
    // Half as the dice fall, and half one of each kind in turn, since some are rare.
    const c = newCharacter(dice, i % 2 ? (i >> 1) % LINES.length : undefined);
    c.xp = xpFor(c.classes, dice.d(20));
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
  const seen = new Map<string, number>();
  let multi = 0;
  for (let i = 0; i < n; i++) {
    const c = newCharacter(dice);
    if (c.classes.length === 1) continue;
    multi++;
    const label = c.classes.join("/");
    seen.set(label, (seen.get(label) ?? 0) + 1);
    expect(multiclassOptions(c.race.name).map((o) => o.join("/")), c.race.name).toContain(label);
    if (c.armour) expect(restrictionsFor([...c.classes], c.armour)).toEqual([]);
    if (c.classes.includes("Wizard")) expect([c.armour, c.shield]).toEqual([null, false]);
  }
  expect(multi / n).toBeGreaterThan(0.19);
  expect(multi / n).toBeLessThan(0.28);
  expect(COMBOS.length).toBe(20);
  expect(seen.size).toBe(20);
  // No combination crowds out the rest (David).
  expect(Math.max(...seen.values()) / multi).toBeLessThan(0.4); // Fighter/Cleric leads at about 36%, by the rule for Strength and Wisdom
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

test("the class follows the best score, and has every score it needs (David)", () => {
  const dice = new Dice();
  dice.seed(10);
  let kept = 0;
  let good = 0;
  for (let i = 0; i < 40000; i++) {
    const c = newCharacter(dice);
    const s = c.scores;
    const { classes, build } = c;
    const why = `${classes.join("/")} (${build.name}) ${JSON.stringify(s)}`;
    const peak = Math.max(s.STR, s.DEX, s.INT, s.WIS);
    const weapon = build.row === "front" ? s.STR : s.DEX;
    const has = (x: ClassName) => classes.includes(x);
    const leads = [(weapon === peak || (has("Wizard") && s.STR === peak)) && classes.some((x) => ["Fighter", "Paladin", "Ranger", "Bard"].includes(x)), has("Barbarian") && (s.STR === peak || s.DEX === peak), has("Thief") && s.DEX === peak, has("Wizard") && s.INT === peak, (has("Cleric") || has("Druid") || has("Paladin")) && s.WIS === peak];
    expect(leads.some(Boolean), why).toBe(true);
    if (has("Wizard") || classes.join() === "Thief") expect(build.row, why).toBe("back");
    if (peak < 15) { expect(classes.length === 1 || classes.join() === "Fighter,Thief", why).toBe(true); continue; }
    good++;
    if (has("Thief")) expect(s.DEX, why).toBeGreaterThanOrEqual(15);
    if (has("Wizard") || has("Bard")) expect(s.INT, why).toBeGreaterThanOrEqual(15);
    if (has("Cleric") || has("Druid") || has("Ranger") || has("Paladin")) expect(s.WIS, why).toBeGreaterThanOrEqual(15);
    // A Fighter/Wizard in the back may live by its sword arm.
    if (has("Fighter") || has("Ranger") || has("Bard") || has("Paladin")) expect(has("Wizard") ? Math.max(s.STR, s.DEX) : weapon, why).toBeGreaterThanOrEqual(15);
    if (has("Paladin")) expect(s.CHA, why).toBeGreaterThanOrEqual(13);
    if (has("Barbarian")) expect(s.STR >= 15 && s.DEX >= 14 && s.CON >= 15, why).toBe(true);
    // Strength and Wisdom make a Fighter/Cleric where the race allows it, unless the idea already used both.
    if (Math.min(s.STR, s.WIS) >= Math.max(15, s.DEX, s.INT) && multiclassOptions(c.race.name).some((o) => o.join() === "Fighter,Cleric"))
      expect(has("Cleric") ? classes.length > 1 : has("Paladin") || c.meant.classes.join() === classes.join(), why).toBe(true);
    // Nobody hides behind a crossbow with a stronger arm for the front.
    if (["Cleric", "Druid"].includes(build.cls) && classes.length === 1) expect(build.row === "back" ? c.bonuses.meleeHit + c.bonuses.damage <= c.bonuses.rangedHit : c.bonuses.meleeHit + c.bonuses.damage >= c.bonuses.rangedHit, why).toBe(true);
    // Rangers, Paladins and Barbarians only for those who wanted one, or a Fighter. Bards only for those who wanted one, or a Thief (David).
    for (const x of classes) if (OPEN_TO[x]) expect(c.meant.classes.some((y) => OPEN_TO[x]!.includes(y)), `${why} wanted ${c.meant.classes.join("/")}`).toBe(true);
    if (c.meant.classes.join() === classes.join()) kept++;
  }
  expect(kept / good).toBeGreaterThan(0.2);
});

test("Paladins, Rangers and Barbarians are 4 to 5% each, and Fighters, Paladins, Rangers and Barbarians no more than half (David)", () => {
  const dice = new Dice();
  dice.seed(13);
  const n = 60000;
  const alone: Record<string, number> = {};
  const keen: Record<string, number> = {};
  const born: Record<string, number> = {};
  let four = 0;
  for (let i = 0; i < n; i++) {
    const c = newCharacter(dice);
    if (c.classes.length === 1) alone[c.classes[0]!] = (alone[c.classes[0]!] ?? 0) + 1;
    born[c.race.name] = (born[c.race.name] ?? 0) + 1;
    const wish = `${c.race.name} ${c.meant.classes.join("/")}`;
    keen[wish] = (keen[wish] ?? 0) + 1;
    if (c.classes.some((x) => ["Fighter", "Paladin", "Ranger", "Barbarian"].includes(x))) four++;
  }
  for (const x of ["Paladin", "Ranger", "Barbarian"]) {
    expect(alone[x]! / n, x).toBeGreaterThan(0.04);
    expect(alone[x]! / n, x).toBeLessThan(0.05);
  }
  // Races with bonuses to what the class needs want it more, and those with penalties less.
  const wants = (race: string, cls: string) => keen[`${race} ${cls}`]! / born[race]!;
  expect(wants("Goliath", "Barbarian")).toBeGreaterThan(2 * wants("Gnome (Forest)", "Barbarian"));
  expect(wants("Elf (Wood)", "Ranger")).toBeGreaterThan(2 * wants("Tiefling", "Ranger"));
  // Half, give or take the luck of the dice.
  expect(four / n).toBeLessThan(0.505);
});

/** What a player of this race makes of these scores, whatever the idea was. */
const becomes = (race: string, scores: Record<string, number>): Set<string> => {
  const dice = new Dice();
  dice.seed(11);
  const out = new Set<string>();
  for (let i = 0; i < 400; i++) out.add(follow(races.findIndex((r) => r.name === race), dice, () => {}, (s) => scores[s]!).build.classes.join("/"));
  return out;
};
const six = (STR: number, DEX: number, CON: number, INT: number, WIS: number, CHA: number) => ({ STR, DEX, CON, INT, WIS, CHA });

test("David's own examples come out as he said", () => {
  expect([...becomes("Goliath", six(18, 12, 6, 12, 12, 6))]).toEqual(["Fighter"]);
  // A Druid only if that was the idea.
  const gnome = [...becomes("Gnome (Deep)", six(14, 15, 15, 6, 17, 7))];
  expect(gnome).toContain("Cleric");
  expect(gnome.every((x) => x === "Cleric" || x === "Druid")).toBe(true);
  expect([...becomes("Dragonborn", six(17, 15, 16, 13, 17, 7))]).toEqual(["Fighter/Cleric"]);
  expect([...becomes("Dragonborn", six(15, 12, 16, 7, 18, 10))]).toEqual(["Fighter/Cleric"]);
  // Intelligence is best, so a Wizard, alone or with a class that uses the Dexterity. Never a Bard.
  for (const x of becomes("Elf (High)", six(6, 16, 11, 17, 7, 9))) expect(x).toContain("Wizard");
  // Two great scores make a combination, whatever the idea was. Merely good ones do so only for those who set out for it.
  const both = becomes("Dragonborn", six(17, 12, 12, 17, 10, 10));
  expect(both).toContain("Fighter/Wizard");
  // The Bard lives by the same two scores.
  expect([...both].every((x) => x === "Fighter/Wizard" || x === "Bard")).toBe(true);
  expect([...becomes("Human", six(10, 12, 12, 17, 17, 10))].every((x) => x === "Cleric/Wizard" || x === "Druid/Wizard")).toBe(true);
  expect(becomes("Dragonborn", six(15, 12, 12, 16, 10, 10))).toContain("Wizard");
  // Good enough for a Paladin, with Wisdom best: whoever is open to one takes it, and the rest are Clerics.
  const holy = becomes("Dragonborn", six(15, 10, 12, 8, 17, 13));
  expect(holy).toContain("Paladin");
  expect([...holy].every((x) => x === "Paladin" || x.includes("Cleric"))).toBe(true);
  expect(becomes("Dragonborn", six(15, 10, 12, 8, 17, 12))).not.toContain("Paladin");
  // An archer, not a Cleric: Dexterity is best.
  for (const x of becomes("Elf (Drow)", six(12, 18, 10, 11, 15, 7))) expect(x).toMatch(/Ranger|Thief|Fighter/);
});

test("scores are rolled in David's order", () => {
  const dice = new Dice();
  dice.seed(12);
  const says: Record<string, string> = {
    "fighter-great": "STR CON DEX ?", "fighter-shield": "STR CON DEX ?", "fighter-archer": "DEX CON STR ?", "thief-sniper": "DEX INT WIS STR ?", "wizard-blaster": "INT CON DEX WIS STR CHA", "wizard-control": "INT DEX CON WIS STR CHA",
    "cleric-healer": "WIS ? CHA", "cleric-war": "WIS STR CON ?", "druid-caster": "WIS CON DEX ?", "druid-shield": "WIS STR CON ?", "barbarian-great": "CON STR DEX ?", "barbarian-shield": "CON STR DEX ?",
    "paladin-shield": "STR WIS CHA CON ?", "paladin-great": "STR WIS CHA CON ?", "ranger-two": "STR CON WIS DEX ?", "ranger-archer": "DEX WIS CON STR ?", "bard-blade": "STR INT CHA ?", "bard-caster": "DEX INT CHA ?",
  };
  for (const b of BUILDS) {
    const [start, end] = says[b.id]!.split("?").map((x) => x.trim());
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const o = order(b, dice).join(" ");
      expect(o.startsWith(start!) && o.endsWith(end ?? ""), `${b.id} ${o}`).toBe(true);
      seen.add(o);
    }
    // Every order of the scores left to chance turns up.
    const loose = says[b.id]!.includes("?") ? 7 - says[b.id]!.split(" ").length : 1;
    expect(seen.size, b.id).toBe([1, 1, 2, 6, 24][loose]);
  }
  for (const b of [...BUILDS, ...COMBOS.flat()]) expect(new Set(order(b, dice)).size).toBe(6);
  // A combination starts with every score it needs.
  for (const b of COMBOS.flat()) expect(new Set(order(b, dice).slice(0, b.needs.length))).toEqual(new Set(b.needs.map(([k]) => k)));
});
