import { expect, test } from "vitest";
import { spells } from "../../src/rules";
import { Campaign } from "../src/campaign";
import { BUILDS, fillSlots, newCharacter, refresh, type Character } from "../src/character";
import { check, save } from "../src/conditions";
import { build, deviceByName } from "../src/devices";
import { Fight } from "../src/fight";
import { BEASTS, ELEMENTALS, ELEMENTAL_LEVEL, beastsFor, chooseForm, inspirationDie, inspirations, revert, transform, type Gift } from "../src/gifts";
import { MONSTERS, type Monster } from "../src/monsters";
import { W, lapse, shelter } from "../src/protect";
import { Dice } from "../src/rng";
import { SCROLL_LEVELS, canCopy, canRead, scroll, unroll, type Scroll } from "../src/scrolls";
import { STYLES } from "../src/settings";
import { SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
const dummy = (over: Partial<Monster> = {}): Monster => ({ ...by("Ogre"), hp: 1e6, melee: null, ranged: null, takes: {}, magic: {}, ...over });
/** One attack a round that nearly always hits. */
const puncher = (dmg: number, over: Partial<Monster> = {}): Monster => {
  const o = { attacks: [{ count: 1, name: "fist", hit: 99, ranged: false, dice: [], flat: dmg }], ranged: false, average: dmg };
  return dummy({ melee: o, ...over });
};
function at(dice: Dice, id: string, level: number, over: Partial<Character> = {}): Character {
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === id));
  c.levels = c.levels.map(() => level);
  c.level = level;
  refresh(c);
  fillSlots(c);
  c.ready.length = 0;
  c.lucky = false;
  return Object.assign(c, over);
}
function play(c: Character[], m: Monster[], rounds: number, dice: Dice, o: { without?: Gift[]; scrolls?: Scroll[]; lines?: string[] } = {}): Stats {
  const stats = new Stats();
  const f = new Fight(dice, false);
  f.without = o.without ?? [];
  f.scrolls = o.scrolls ?? [];
  f.tooStrong = [Infinity, 10];
  let n = 0;
  try {
    f.run(c, m, STYLES[0]!, stats, (l) => { o.lines?.push(l); if (/^ {2}Round/.test(l) && ++n > rounds) throw new Error("stop"); });
  } catch (e) {
    if ((e as Error).message !== "stop") throw e;
  }
  return stats;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

test("beasts by level follow David's table", () => {
  const highest = [1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 10, 10, 10];
  for (let level = 1; level <= 20; level++) {
    const list = beastsFor(level);
    expect(list.length, `level ${level}`).toBeGreaterThanOrEqual(3);
    for (const m of list) {
      expect(m.type).toBe("Beast");
      expect(m.dl).toBeLessThanOrEqual(highest[level - 1]!);
      if (level < 8) expect(m.fly).toBe(false);
    }
  }
  const first = (name: string) => highest.findIndex((_, i) => beastsFor(i + 1).some((m) => m.name === name)) + 1;
  // The Black Bear and the Cave Bear can swim, which no longer matters.
  expect(["Black Bear", "Dire Wolf", "Brown Bear", "Cave Bear", "Allosaurus", "Giant Ape", "Tyrannosaurus Rex"].map(first)).toEqual([1, 1, 2, 5, 9, 15, 18]);
  expect(beastsFor(8).some((m) => m.name === "Giant Eagle")).toBe(true);
  expect(beastsFor(7).some((m) => m.name === "Giant Eagle")).toBe(false);
  expect(beastsFor(20)[0]!.dl).toBe(10);
  expect(BEASTS.some((m) => m.name.startsWith("Swarm"))).toBe(false);
  expect(ELEMENTALS.map((m) => m.dl)).toEqual([6, 6, 6, 6]);
});

test("no elementals before 15th level (David), and none after while a beast is stronger", () => {
  const dice = seeded(1);
  expect(ELEMENTAL_LEVEL).toBe(15);
  for (let level = 1; level <= 20; level++) {
    for (let i = 0; i < 50; i++) {
      const x = chooseForm(level, 2, dice);
      expect([x.form.type, x.cost]).toEqual(["Beast", 1]);
    }
  }
});

test("a form has the beast's body and the Druid's mind, and gives everything back", () => {
  const dice = seeded(2);
  const c = at(dice, "druid-shield", 8, { ready: [spellByName.get("Barkskin")!] });
  const before = { hp: c.hp, max: c.maxHp, ac: c.ac, str: c.scores.STR, wis: c.scores.WIS, main: c.main, front: c.front, armour: c.armour };
  const boar = by("Giant Boar");
  transform(c, boar);
  expect([c.hp, c.maxHp, c.ac, c.scores.STR, c.scores.CON]).toEqual([boar.hp, boar.hp, boar.ac, boar.str, boar.con]);
  expect(c.scores.WIS).toBe(before.wis);
  expect([c.ready.length, c.armour, c.saves.death.base]).toEqual([0, null, boar.saves.death]);
  expect(c.main.hit).toBe(boar.melee!.attacks[0]!.hit);
  expect(c.main.average).toBeCloseTo(boar.melee!.average);
  revert(c);
  expect({ hp: c.hp, max: c.maxHp, ac: c.ac, str: c.scores.STR, wis: c.scores.WIS, main: c.main, front: c.front, armour: c.armour }).toEqual(before);
  expect(c.ready.length).toBe(1);
});

test("Aid that ends while a Druid is transformed ends for its own body too, and otherwise goes on", () => {
  for (const ends of [true, false]) {
    const c = at(seeded(5), "druid-shield", 8);
    const max = c.maxHp;
    shelter(c, { state: W.AID, id: spellByName.get("Aid")!, by: c, ends: 8, left: 0 });
    c.aid = 5;
    c.maxHp += 5;
    c.hp = c.maxHp;
    transform(c, by("Giant Boar"));
    if (ends) lapse(c, () => true);
    revert(c);
    expect([c.aid, c.maxHp, c.hp]).toEqual(ends ? [0, max, max] : [5, max + 5, max + 5]);
  }
});

test("damage a beast cannot take carries over to the Druid", () => {
  const dice = seeded(3);
  let seen = 0;
  for (let i = 0; i < 40; i++) {
    const c = at(dice, "druid-shield", 8, { hp: 500, maxHp: 500, wards: 0 });
    const lines: string[] = [];
    const s = play([c], [puncher(100, { dl: 20 })], 4, dice, { lines });
    if (!sum(s.form.broken)) continue;
    seen++;
    const n = sum(s.form.taken);
    expect(n).toBeLessThanOrEqual(2);
    expect(c.shape).toBeNull();
    // Everything that hit is accounted for between the beasts and the Druid.
    const hit = lines.map((l) => / for (\d+)(?: \(critical\))? \(fist\)/.exec(l)).filter(Boolean).reduce((t, m) => t + Number(m![1]), 0);
    expect(500 - c.hp + sum(s.form.soaked)).toBe(hit);
  }
  expect(seen).toBeGreaterThan(20);
});

test("a form lasts from one fight to the next, with the hit points it has left, until its hours are up (David)", () => {
  const dice = seeded(6);
  const c = at(dice, "druid-shield", 8, { hp: 500, maxHp: 500 });
  const fight = new Fight(dice, false);
  const s = new Stats();
  const foe = dummy({ dl: 20, ac: 1, hp: 30 });
  const go = () => fight.run([c], [foe], STYLES[0]!, s, null);
  fight.hour = 0;
  go();
  expect([sum(s.form.taken), c.shifts, c.shape]).toEqual([1, 1, null]);
  expect(c.stowed).toMatchObject({ ends: 4 });
  c.stowed!.hp = 7;
  fight.hour = 3;
  go();
  expect([sum(s.form.taken), c.stowed!.hp]).toEqual([1, 7]);
  // Out of time: the next form costs its second use.
  fight.hour = 4;
  go();
  expect([sum(s.form.taken), c.shifts]).toEqual([2, 0]);
});

test("a beast deals its own damage, and casts nothing", () => {
  const dice = seeded(4);
  const s = new Stats();
  let turns = 0;
  let damage = 0;
  for (let i = 0; i < 300; i++) {
    const c = at(dice, "druid-shield", 5, { hp: 1e5, maxHp: 1e5 });
    c.shifts = 1;
    const x = play([c], [dummy({ dl: 20, ac: 1 })], 12, dice);
    turns += sum(x.form.turns);
    damage += sum(x.form.damage);
    s.spell.casts.forEach((_, k) => (s.spell.casts[k]! += x.spell.casts[k]!));
  }
  expect(sum(s.spell.casts)).toBe(0);
  const best = beastsFor(5).slice(0, 3);
  const mean = best.reduce((t, m) => t + m.melee!.average, 0) / 3;
  // Hits on all but a 1, and a 20 doubles the dice.
  expect(damage / turns).toBeGreaterThan(mean * 0.9);
  expect(damage / turns).toBeLessThan(mean * 1.1);
});

test("fire elementals burn with fire, and only fire", () => {
  const dice = seeded(5);
  const c = at(dice, "druid-shield", 10);
  transform(c, by("Fire Elemental"));
  expect(c.main.more).toEqual([[3, 6, "fire"]]);
  expect(c.soak!.fire).toBe(0);
  expect(c.soak!.slashing).toBeLessThan(1);
  revert(c);
});

test("nobody changes shape without the ability, or with it switched off", () => {
  const dice = seeded(6);
  for (const [id, without] of [["cleric-war", []], ["druid-shield", ["wildshape"]]] as [string, Gift[]][]) {
    const c = at(dice, id, 8, { hp: 1e5, maxHp: 1e5 });
    expect(sum(play([c], [dummy({ dl: 20 })], 5, dice, { without }).form.taken)).toBe(0);
  }
});

test("inspiration dice and uses", () => {
  expect([1, 4, 5, 9, 10, 14, 15, 20].map(inspirationDie)).toEqual([6, 6, 8, 8, 10, 10, 12, 12]);
  expect([0, 1, 9, 10, 20].map(inspirations)).toEqual([0, 3, 3, 6, 6]);
});

test("a die of inspiration goes on one failed roll it can mend", () => {
  const dice = seeded(7);
  const c = at(dice, "fighter-great", 1);
  c.saves.death = { base: 11, bonus: 0 };
  c.ward = {};
  let without = 0;
  let withDie = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    c.inspired = 0;
    if (save(c, "death", 0, {}, dice) >= 0) without++;
    c.inspired = 6;
    if (save(c, "death", 0, {}, dice) >= 0) withDie++;
  }
  // 5 to 10 can be saved by a d6: (1+2+3+4+5+6)/6 of the six rolls, 3.5 in 20.
  expect(without / n).toBeCloseTo(0.5, 1);
  expect(withDie / n - without / n).toBeGreaterThan(0.16);
  expect(withDie / n - without / n).toBeLessThan(0.19);
  c.scores.WIS = 10;
  let ok = 0;
  for (let i = 0; i < n; i++) {
    c.inspired = 6;
    if (check(c, "WIS", dice)) ok++;
  }
  // Under 10 is 9 in 20, and the die mends 10 to 15.
  expect(ok / n).toBeGreaterThan(0.61);
  expect(ok / n).toBeLessThan(0.64);
});

test("a Bard gives one die a turn, three times, in a serious fight", () => {
  const dice = seeded(8);
  const bard = at(dice, "bard-caster", 5, { hp: 1e5, maxHp: 1e5 });
  const pals = [0, 1, 2].map(() => at(dice, "fighter-great", 5, { hp: 1e5, maxHp: 1e5 }));
  const lines: string[] = [];
  const s = play([bard, ...pals], [dummy({ dl: 20, ac: 18 })], 30, dice, { lines });
  expect(s.sung).toBe(3);
  expect(bard.songs).toBe(0);
  expect(lines.filter((l) => l.includes("inspires")).every((l) => l.includes("(d8)"))).toBe(true);
  bard.songs = 3;
  expect(play([bard, ...pals], [dummy({ dl: 0 })], 10, dice).sung).toBe(0);
});

/** Share of blows that land on a Fighter with a Paladin of this level beside it. */
function landed(level: number, over: Partial<Monster>, without: Gift[] = []): number {
  const dice = seeded(9);
  let hits = 0;
  let blows = 0;
  for (let i = 0; i < 40; i++) {
    const p = at(dice, "paladin-shield", level, { hp: 1e7, maxHp: 1e7 });
    p.ac = 30;
    const f = at(dice, "fighter-great", 5, { hp: 1e7, maxHp: 1e7 });
    f.ac = 16;
    p.main.hit = f.main.hit = -99;
    const m = puncher(1, over);
    m.melee!.attacks[0]!.hit = 5;
    const lines: string[] = [];
    play([p, f], [m, m], 100, dice, { without, lines });
    for (const l of lines) if (l.includes(f.build.name)) {
      if (/hits Two-handed.* for 1/.test(l) || /hits .* for \d+ \(fist\)/.test(l) || /\(critical\)/.test(l)) hits++, blows++;
      else if (/ misses /.test(l) && l.includes("fist")) blows++;
    }
  }
  return hits / blows;
}
test("Aura of Protection: -1 to evil attackers from 6th level", () => {
  const plain = landed(5, { evil: true });
  const evil = landed(6, { evil: true });
  expect(plain - evil).toBeGreaterThan(0.03);
  expect(plain - evil).toBeLessThan(0.07);
  expect(landed(6, { evil: false })).toBeGreaterThan(evil + 0.03);
  expect(landed(6, { evil: true }, ["aura"])).toBeGreaterThan(evil + 0.03);
});

test("the aura adds 1 to saves at 10th level", () => {
  const dice = seeded(10);
  const f = at(dice, "fighter-great", 5);
  const p = at(dice, "paladin-shield", 10, { hp: 50, maxHp: 50 });
  for (const [level, on] of [[9, false], [10, true]] as const) {
    p.levels = [level];
    play([p, f], [dummy()], 1, dice);
    expect([f.graced === p, p.graced === p]).toEqual([on, on]);
  }
  f.saves.petri = { base: 11, bonus: 0 };
  let n = 0;
  for (let i = 0; i < 20000; i++) if (save(f, "petri", 0, {}, dice) >= 0) n++;
  expect(n / 20000).toBeGreaterThan(0.535);
  p.hp = 0;
  n = 0;
  for (let i = 0; i < 20000; i++) if (save(f, "petri", 0, {}, dice) >= 0) n++;
  expect(n / 20000).toBeLessThan(0.515);
});

test("Divine Intervention: a chance equal to the level, once a long rest, then not for a week", () => {
  const stats = new Stats();
  const run = new Campaign(stats) as unknown as { party: Character[]; hours: number; dice: Dice; pray(d: Character[]): void };
  run.dice.seed(11);
  const c = at(run.dice, "cleric-war", 10);
  const friend = at(run.dice, "fighter-great", 10);
  run.party = [c];
  const pray = () => { friend.dead = true; friend.hp = 0; run.pray([friend]); };
  pray();
  pray();
  expect(stats.prayers).toBe(1); // not again before a long rest
  for (let i = 0; i < 20000; i++) {
    c.prayed = false;
    c.prayAgain = 0;
    pray();
  }
  expect(stats.answered[0]! / stats.prayers).toBeGreaterThan(0.09);
  expect(stats.answered[0]! / stats.prayers).toBeLessThan(0.11);
  c.levels = [20];
  c.prayed = false;
  c.prayAgain = 0;
  pray();
  expect([friend.dead, friend.hp]).toEqual([false, friend.maxHp]); // always, at 20th
  const n = stats.prayers;
  c.prayed = false;
  pray();
  expect(stats.prayers).toBe(n);
  run.hours += 168;
  pray();
  expect(stats.prayers).toBe(n + 1);
  c.levels = [9];
  c.prayed = false;
  run.hours += 500;
  pray();
  expect(stats.prayers).toBe(n + 1);
});

test("scrolls hold spells of the levels in Loot and Magic Item Economy", () => {
  const dice = seeded(12);
  SCROLL_LEVELS.forEach((rows, r) => {
    const all = sum(rows.map((x) => x[1]));
    const got = new Map<number, number>();
    for (let i = 0; i < 6000; i++) {
      const x = scroll(r, dice);
      got.set(x.level, (got.get(x.level) ?? 0) + 1);
      expect(Object.values(spells).some((c) => c!.levels[String(x.level)]?.includes(x.name)), x.name).toBe(true);
      if (x.cast >= 0) expect([SPELLS[x.cast]!.name, SPELLS[x.cast]!.level]).toEqual([x.name, x.level]);
    }
    for (const [level, share] of rows) expect(got.get(level)! / 6000).toBeCloseTo(share / all, 1);
  });
});

const paper = (name: string): Scroll => ({ name, level: SPELLS[spellByName.get(name)!]!.level, cast: spellByName.get(name)! });
test("only a class with the spell on its list reads the scroll, whatever its level, or a Thief of 10th level", () => {
  const dice = seeded(13);
  const fire = paper("Fireball");
  expect(canRead(at(dice, "wizard-blaster", 5), fire)).toBe(true);
  expect(canRead(at(dice, "wizard-blaster", 1), fire)).toBe(true); // the spell level does not matter (Player's Handbook v3)
  expect(canRead(at(dice, "cleric-war", 9), fire)).toBe(false);
  expect(canRead(at(dice, "fighter-great", 20), fire)).toBe(false);
  expect(canRead(at(dice, "thief-sniper", 9), fire)).toBe(false);
  expect(canRead(at(dice, "thief-sniper", 10), fire)).toBe(true);
  const w = at(dice, "wizard-blaster", 5);
  w.known = [];
  expect([canCopy(w, fire), canCopy(w, paper("Cure Wounds")), canCopy(at(dice, "cleric-war", 9), fire)]).toEqual([true, true, false]);
});

test("a scroll is read once, without a slot, in a serious fight", () => {
  const dice = seeded(14);
  const w = at(dice, "wizard-blaster", 5, { hp: 1e5, maxHp: 1e5 });
  w.slots = [0, 0, 0];
  const id = spellByName.get("Lightning Bolt")!;
  const scrolls = [paper("Lightning Bolt")];
  expect(sum(play([w], [dummy({ dl: 0 })], 6, dice, { scrolls }).scrollsRead)).toBe(1); // alone, so any enemy is as many as the party
  expect(scrolls.length).toBe(0);
  const more = [paper("Lightning Bolt"), paper("Lightning Bolt")];
  const s = play([w], [dummy({ dl: 20 })], 12, dice, { scrolls: more });
  expect([s.scrollsRead[id], s.spell.casts[id], more.length]).toEqual([2, 2, 0]);
  expect(w.slots).toEqual([0, 0, 0]);
  expect(w.ready).toEqual([]);
  // Two characters and one small enemy: keep it.
  const pal = at(dice, "fighter-great", 5, { hp: 1e5, maxHp: 1e5 });
  const kept = [paper("Lightning Bolt")];
  play([w, pal], [dummy({ dl: 0 })], 6, dice, { scrolls: kept });
  expect(kept.length).toBe(1);
});

test("two characters cannot read the same scroll", () => {
  const dice = seeded(18);
  const id = spellByName.get("Lightning Bolt")!;
  const pair = [0, 1].map(() => at(dice, "wizard-blaster", 5, { hp: 1e5, maxHp: 1e5 }));
  for (const w of pair) w.slots = [0, 0, 0];
  const s = play(pair, [dummy({ dl: 20 })], 8, dice, { scrolls: [paper("Lightning Bolt")] });
  expect([s.spell.casts[id], s.scrollsRead[id]]).toEqual([1, 1]);
  expect(pair.map((w) => w.slots)).toEqual([[0, 0, 0], [0, 0, 0]]);
});

test("a prepared spell uses slots first, and a scroll when they are gone", () => {
  const dice = seeded(15);
  const id = spellByName.get("Lightning Bolt")!;
  const w = at(dice, "wizard-blaster", 5, { hp: 1e5, maxHp: 1e5, ready: [id] });
  w.slots = [0, 0, 1];
  const scrolls = [paper("Lightning Bolt")];
  unroll([w], scrolls);
  expect([w.ready.length, w.reads.length, w.copies.length]).toEqual([1, 0, 1]);
  const s = play([w], [dummy({ dl: 20 })], 10, dice, { scrolls });
  expect([s.spell.casts[id], s.scrollsRead[id], w.slots[2]]).toEqual([2, 1, 0]);
});

test("copying a scroll costs 50 gp a level and uses it up", () => {
  const stats = new Stats();
  const run = new Campaign(stats) as unknown as { party: Character[]; scrolls: Scroll[]; gold: number; dice: Dice; copyScrolls(): void };
  run.dice.seed(16);
  const w = at(run.dice, "wizard-blaster", 5);
  run.party = [w];
  run.gold = 100;
  run.scrolls = [paper("Fireball")];
  w.known = [];
  run.copyScrolls();
  expect([run.scrolls.length, run.gold]).toEqual([1, 100]); // 150 gp
  run.gold = 200;
  run.copyScrolls();
  expect([run.scrolls.length, run.gold, stats.scrollsCopied + stats.copyFailed]).toEqual([0, 50, 1]);
  expect(w.known.includes("Fireball")).toBe(stats.scrollsCopied === 1);
});

test("a Horn of Blasting is destroyed one time in five", () => {
  const dice = seeded(17);
  const horn = deviceByName.get("Horn of Blasting")!;
  expect(horn.breaks).toBe(0.2);
  let uses = 0;
  let gone = 0;
  for (let i = 0; i < 600; i++) {
    const c = at(dice, "fighter-great", 1, { hp: 1e5, maxHp: 1e5 });
    c.main.hit = c.main.bonus = -99;
    c.main.average = -90;
    c.pack.length = 0;
    c.things = [build(horn, dice)];
    const s = play([c], [dummy()], 5, dice);
    uses += s.thing.uses[horn.id]!;
    gone += s.thing.gone[horn.id]!;
    expect(c.things.length).toBe(1 - s.thing.gone[horn.id]!);
  }
  expect(gone / uses).toBeGreaterThan(0.17);
  expect(gone / uses).toBeLessThan(0.23);
});

test("changing shape takes no action: the beast attacks in the same turn (David)", () => {
  const dice = seeded(19);
  for (let i = 0; i < 20; i++) {
    const c = at(dice, "druid-shield", 5, { hp: 1e5, maxHp: 1e5 });
    const lines: string[] = [];
    play([c], [dummy({ dl: 20, ac: 1 })], 2, dice, { lines });
    const k = lines.findIndex((l) => l.includes(" becomes a "));
    expect(k).toBeGreaterThan(0);
    // Or it throws a web, once a day: Giant Spider.
    expect(lines[k + 1]).toMatch(/ (hits|misses|uses) /);
  }
});

test("a scroll needs no materials and cannot be spoiled by damage (David)", () => {
  const dice = seeded(20);
  const bolt = spellByName.get("Lightning Bolt")!;
  for (let i = 0; i < 20; i++) {
    const w = at(dice, "wizard-blaster", 5, { hp: 1e5, maxHp: 1e5 });
    w.slots = [0, 0, 0];
    w.scores.CON = 1; // would always fail the check
    const s = play([w], [puncher(1, { dl: 20 })], 3, dice, { scrolls: [paper("Lightning Bolt")] });
    expect([s.scrollsRead[bolt], s.spell.spoiled[bolt]]).toEqual([1, 0]);
  }
  // Raise Dead uses up a 500 gp diamond, unless it is read.
  const run = new Campaign(new Stats()) as unknown as { party: Character[]; scrolls: Scroll[]; gold: number; dice: Dice; sortScrolls(): void; revive(n: string, g: Character[]): void };
  run.dice.seed(21);
  const c = at(run.dice, "cleric-war", 9);
  const friend = at(run.dice, "fighter-great", 9, { dead: true, hp: 0 });
  run.party = [c];
  run.scrolls = [paper("Raise Dead")];
  run.gold = 10;
  c.slots = c.slots.map(() => 0);
  run.sortScrolls();
  run.revive("Raise Dead", [friend]);
  expect([friend.dead, run.gold, run.scrolls.length]).toEqual([false, 10, 0]);
});
