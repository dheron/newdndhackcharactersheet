import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, bestArmour, buyWeapon, corrode, equip, gain, newCharacter, nextWeapon, outfit, slotsOf, wear, wearWeapon, type Character, type Slot } from "../src/character";
import { save } from "../src/conditions";
import { Fight } from "../src/fight";
import { EMPTY_TIERS, GEAR, beheads, fromTable, make, mayWield, priceOf, type Found } from "../src/magic";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";
import tables from "../data/tables.json";

const cautious = STYLES[0]!;
const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
function hero(dice: Dice, id: string, over: Partial<Character> = {}): Character {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === id)); while (!c.race.name.startsWith("Human"));
  return Object.assign(c, { hp: 1e6, maxHp: 1e6 }, over);
}
const item = (name: string, dice: Dice, base?: string): Found => {
  const g = GEAR.find((x) => x.name === name);
  if (!g) throw new Error(`No ${name}`);
  return Object.assign(make(g, dice), base ? { base } : {});
};
const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
/** A monster that never fights back and never dies. */
const dummy = (over: Partial<Monster> = {}, name = "Goblin"): Monster => ({ ...by(name), ac: 5, hp: 1e6, melee: null, ranged: null, abilities: [], guard: null, takes: {}, picky: false, ...over });
/** Damage per ordinary hit against a monster over some fights. */
function perHit(c: Character, m: Monster, fights = 40): number {
  const s = new Stats();
  const f = new Fight(seeded(7), false);
  let hits = 0;
  let damage = 0;
  const log = (line: string) => {
    const x = / hits .* for (\d+)(?: and (\d+) more)?/.exec(line);
    if (!x || line.includes("(critical)")) return;
    hits++;
    damage += Number(x[1]) + Number(x[2] ?? 0);
  };
  for (let i = 0; i < fights; i++) f.run([c], [m], cautious, s, log);
  return damage / Math.max(1, hits);
}

test("every line of the loot tables gives an item of that rarity and letter, or is a known gap", () => {
  const dice = seeded(1);
  const gaps = new Set<string>();
  const names = JSON.stringify(tables).match(/(Common|Uncommon|Rare|Very Rare|Legendary|Artifact) (Weapon|Armour) [A-E]/g)!;
  expect(names.length).toBeGreaterThan(20);
  for (const n of new Set(names)) {
    const f = fromTable(n, dice);
    if (!f) gaps.add(n);
    else expect(`${f.gear.tier.slice(0, -2)} ${f.gear.kind} ${f.gear.tier.slice(-1)}`).toBe(n);
  }
  expect([...gaps].sort()).toEqual([...EMPTY_TIERS].sort());
  for (const g of GEAR) {
    expect(priceOf(g), g.name).toBeGreaterThan(0);
    expect(g.bases.length, g.name).toBeGreaterThan(0);
  }
});

test("a magic weapon adds its bonus to hit and damage, once on a critical hit", () => {
  const dice = seeded(2);
  const c = hero(dice, "fighter-great");
  const { hit, bonus, average } = c.main;
  const old = c.main;
  equip(c, item("Martial Weapon +3", dice, c.main.name), "main");
  expect(c.main).toBe(old);
  expect([c.main.hit - hit, c.main.bonus - bonus, c.main.average - average]).toEqual([3, 3, 3]);
  equip(c, item("Crossbow of Accuracy", dice, "Light Crossbow"), "main");
  expect(c.main.hit - c.main.bonus).toBeGreaterThan(2);
});

test("magic armour adds to AC, magic weapons do not corrode, and magic armour keeps its damage", () => {
  const dice = seeded(3);
  const c = hero(dice, "fighter-shield");
  wear(c, "Chain Mail");
  const ac = c.ac;
  const mail = item("Heavy Armour +2 (Ring / Chain / Banded Mail)", dice, "Chain Mail");
  equip(c, mail, "armour");
  expect(c.ac).toBe(ac + 2);
  equip(c, item("Shield +1", dice), "shield");
  expect(c.ac).toBe(ac + 3);
  corrode(c);
  expect(c.ac).toBe(ac + 2);
  expect(wear(c, "Chain Mail")).toBe(mail);
  expect(c.ac).toBe(ac + 1);
  equip(c, mail, "armour");
  expect(c.ac).toBe(ac + 2);
  equip(c, item("Martial Weapon +1", dice, "Long Sword"), "main");
  expect(wearWeapon(c.main)).toBe(false);
});

test("monsters that ignore weak weapons ignore them", () => {
  const dice = seeded(4);
  const c = hero(dice, "fighter-great");
  const plain = perHit(c, dummy());
  expect(perHit(c, dummy({ picky: true, guard: { immune: 1 } }))).toBe(0);
  equip(c, item("Martial Weapon +1", dice, c.main.name), "main");
  expect(Math.abs(perHit(c, dummy({ picky: true, guard: { immune: 1 } })) - plain - 1)).toBeLessThan(1);
  expect(perHit(c, dummy({ picky: true, guard: { immune: 2 } }))).toBe(0);
  const half = perHit(c, dummy({ picky: true, guard: { resist: 2 } }));
  expect(Math.abs(half - (plain + 1) / 2)).toBeLessThan(1);
});

test("the party runs from a monster it cannot hurt", () => {
  const dice = seeded(5);
  const party = [hero(dice, "fighter-great")];
  expect(new Fight(dice).run(party, [dummy({ picky: true, guard: { immune: 1 }, speed: 0 } as Partial<Monster>)], cautious, new Stats(), null)).toBe("fled");
});

test("a blunt weapon comes out for a monster that blades hardly hurt", () => {
  const dice = seeded(6);
  const c = hero(dice, "fighter-shield", {});
  const m = dummy({ picky: true, takes: { slashing: 0, piercing: 0 } });
  expect(perHit(c, m)).toBe(0);
  buyWeapon(c, nextWeapon(c, false)!);
  expect(c.pack[0]!.name).toBe("Warhammer");
  expect(nextWeapon(c, false)).toBeNull();
  expect(perHit(c, m)).toBeGreaterThan(0);
});

test("extra dice, thrown weapons and multipliers", () => {
  const dice = seeded(7);
  const c = hero(dice, "fighter-great");
  equip(c, item("Sword of Sharpness +2", dice, "Two-handed Sword"), "main");
  const plus2 = perHit(c, dummy(), 200);
  equip(c, item("Flame Tongue +2", dice, "Two-handed Sword"), "main");
  const flame = perHit(c, dummy(), 200);
  expect(Math.abs(flame - plus2 - 7)).toBeLessThan(1.2);
  expect(Math.abs(perHit(c, dummy({ takes: { fire: 0 } }), 200) - plus2)).toBeLessThan(1);
  c.scores.STR = 18;
  const h = hero(dice, "fighter-shield");
  h.scores.STR = 18;
  equip(h, item("Hammer of Thunderbolts +3 / +5 vs Giants", dice), "main");
  const hammer = perHit(h, dummy(), 200);
  expect(perHit(h, dummy({ type: "Giant" } as Partial<Monster>), 200) / hammer).toBeGreaterThan(2.3);
});

test("resistance, immunity and adamantine", () => {
  const dice = seeded(8);
  const hurt = (setup: (c: Character) => void, crit = false) => {
    const c = hero(dice, "fighter-shield");
    wear(c, "Chain Mail");
    setup(c);
    c.ac = crit ? 99 : 0;
    const m: Monster = { ...by("Ogre"), hp: 1e6, ac: 99 };
    const start = c.hp;
    for (let i = 0; i < 30; i++) new Fight(dice, false).run([c], [m], cautious, new Stats(), null);
    return start - c.hp;
  };
  const plain = hurt(() => {});
  const tough = hurt((c) => { equip(c, item("Stonebreaker's Breastplate", dice), "armour"); });
  expect(plain).toBeGreaterThan(0);
  expect(tough / plain).toBeGreaterThan(0.4);
  expect(tough / plain).toBeLessThan(0.6);
});

test("a Luck Blade helps every save, and a Spellguard Shield only those against spells", () => {
  const dice = seeded(9);
  const c = hero(dice, "fighter-shield");
  const { bonus } = c.saves.death;
  equip(c, item("Luck Blade", dice, "Long Sword"), "main");
  expect(c.saves.death.bonus).toBe(bonus + 1);
  c.saves.spell = { base: 11, bonus: 0 };
  equip(c, item("Spellguard Shield", dice), "shield");
  let ok = 0;
  let not = 0;
  for (let i = 0; i < 20000; i++) {
    if (save(c, "spell", 0, {}, dice) >= 0) ok++;
    c.saves.death = { base: 11, bonus: 0 };
    if (save(c, "death", 0, {}, dice) >= 0) not++;
  }
  expect(ok / 20000).toBeCloseTo(0.75, 1);
  expect(not / 20000).toBeCloseTo(0.5, 1);
});

test("things without heads keep them", () => {
  expect(beheads("Ogre", "Giant")).toBe(true);
  expect(beheads("Gelatinous Cube", "Ooze")).toBe(false);
});

test("the party shares items out, loses none, and only to those who may use them", () => {
  for (let seed = 0; seed < 60; seed++) {
    const dice = seeded(seed);
    const party = Array.from({ length: 4 }, () => { const c = newCharacter(dice); wear(c, bestArmour(c, 500)?.name ?? c.armour ?? "Leather"); return c; });
    const items = Array.from({ length: 14 }, () => make(GEAR[Math.floor(dice.next() * GEAR.length)]!, dice));
    const pile: Found[] = [];
    outfit(party, [...items], pile);
    const held = party.flatMap((c) => Object.values(c.worn).filter((x): x is Found => x !== null));
    expect(new Set([...held, ...pile])).toEqual(new Set(items));
    expect(held.length + pile.length).toBe(items.length);
    for (const c of party) {
      if (c.build.cls === "Wizard") expect(c.worn.armour?.gear.elven ?? true).toBe(true);
      if (c.shield && !c.worn.shield?.gear.handsFree) expect(c.main.twoHanded).toBe(false);
      for (const f of pile) for (const s of slotsOf(f)) if (s !== "spare") expect(gain(c, f, s as Slot), `${c.build.name}: ${f.gear.name}`).toBeLessThanOrEqual(0.005);
    }
  }
});

test("a party started at a high level carries the items David's economy expects", () => {
  const stats = new Stats();
  const plus = (noItems: boolean) => {
    const c = new Campaign(stats, { noItems } as never) as unknown as { dice: Dice; party: Character[]; join(): void; raise(l: number): void; stash: Found[] };
    let total = 0;
    for (let i = 0; i < 50; i++) {
      c.dice = c.dice ?? new Dice();
      c.dice.seed(i);
      c.party = [];
      c.stash = [];
      for (let k = 0; k < 4; k++) c.join();
      c.raise(16);
      total += c.party.reduce((t, x) => t + x.main.plus + x.armourPlus + x.shieldPlus, 0) / 200;
    }
    return total;
  };
  expect(plus(true)).toBe(0);
  const p = plus(false);
  expect(p).toBeGreaterThan(2);
});

test("a silvered weapon costs 50 gp and twice the price, and does its share", () => {
  const dice = seeded(12);
  const c = hero(dice, "fighter-shield");
  const w = nextWeapon(c, true)!;
  expect(w).toEqual({ name: "Long Sword", silver: true, cost: 80 });
  const plain = perHit(c, dummy());
  const devil = dummy({ picky: true, guard: { immune: 1, silver: 0.5 } });
  expect(perHit(c, devil)).toBe(0);
  buyWeapon(c, w);
  expect(Math.abs(perHit(c, devil) - plain / 2)).toBeLessThan(1);
  expect(Math.abs(perHit(c, dummy({ picky: true, guard: { resist: 1, silver: 1 } })) - plain)).toBeLessThan(1);
  expect(nextWeapon(c, true)).toBeNull();
  expect(by("Pit Fiend").guard).toEqual({ immune: 3, silver: 0.5 });
  expect(by("Wight").guard).toEqual({ resist: 1, silver: 1 });
});

test("everyone can use the weapons they buy", () => {
  const dice = seeded(13);
  for (let i = 0; i < 400; i++) {
    const c = newCharacter(dice);
    for (const silver of [false, true]) {
      const w = nextWeapon(c, silver);
      if (!w) continue;
      expect(c.classes.some((cls) => mayWield(cls, c.elf, c.level, w.name)), `${c.build.id}: ${w.name}`).toBe(true);
      buyWeapon(c, w);
      if (c.shield || c.build.offHand) expect(c.pack.at(-1)!.twoHanded, `${c.build.id}: ${w.name}`).toBe(false);
    }
  }
});

test("one enemy nobody can hurt is enough to run, even beside others", () => {
  const dice = seeded(14);
  const party = [hero(dice, "fighter-great")];
  expect(new Fight(dice).run(party, [dummy(), dummy({ picky: true, guard: { immune: 1 } })], cautious, new Stats(), null)).toBe("fled");
});

test("a party that runs keeps the magic items of those it leaves, unless they were swallowed or sent away", () => {
  const stats = new Stats();
  const run = new Campaign(stats);
  const inside = run as unknown as { party: Character[]; stash: Found[]; haul: number[]; fled: boolean; bury(): void };
  const bury = inside.bury.bind(run);
  const worn = (party: Character[]) => party.flatMap((c) => Object.values(c.worn).filter(Boolean)).length;
  let ran = 0;
  inside.bury = () => {
    const before = worn(inside.party) + inside.stash.length;
    const lost = stats.gearLost;
    const dead = inside.party.filter((c) => c.dead).length;
    const bodies = (inside as unknown as { bodies: Character[] }).bodies;
    const kept = worn(bodies);
    bury();
    if (!inside.party.length) return;
    // Nothing magic disappears or is copied.
    expect(worn(inside.party) + inside.stash.length + worn((inside as unknown as { bodies: Character[] }).bodies) + stats.gearLost - lost).toBe(before + kept);
    if (inside.fled && dead) ran++;
  };
  for (let i = 0; i < 300; i++) run.run(i, STYLES[i % 2]!);
  expect(ran).toBeGreaterThan(100);
  expect(stats.gearKept).toBeGreaterThan(stats.gearLost);
}, 300_000);
