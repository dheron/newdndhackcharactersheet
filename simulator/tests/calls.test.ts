import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { adjust } from "../src/changes";
import { C, KITS } from "../src/abilities";
import { sourceOf } from "../src/foes";
import { W, shelter } from "../src/protect";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { crowds, describe, merge, note, tables } from "../src/outliers";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { OUTLASTS, SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";
import suggestions from "../changes/suggestions.json";
import rulings from "../data/rulings.json";
import manual from "../data/monsters.json";
import { OBJECTS, SUMMONS, conjure } from "../src/summons";

const compendium = readFileSync(new URL("../../sources/spell-compendium.md", import.meta.url), "utf8");
const text = new Map<string, string>();
for (const s of readFileSync(new URL("../../sources/spell-compendium.md", import.meta.url), "utf8").split("\n### ").slice(1))
  text.set(/\*\*(.+?)\*\*/.exec(s)![1]!, s.replace(/\*\*|\\/g, ""));
const id = (n: string) => spellByName.get(n)!;
const by = (n: string) => MONSTERS.find((m) => m.name === n)!;
const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
function caster(dice: Dice, spell: string, level: number, over: Partial<Character> = {}): Character {
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === "wizard-blaster"));
  const slots = Array.from({ length: 9 }, (_, i) => (i === level - 1 ? 1 : 0));
  return Object.assign(c, { hp: 1e4, maxHp: 1e4, ready: [id(spell)], slots, slotsMax: [...slots], attacks: 0 }, over);
}
const ogre = (over: Partial<Monster> = {}): Monster => ({ ...by("Ogre"), hp: 300, ...over });

test("each summoning spell has the level, time and material of the Spell Compendium", () => {
  const all = SPELLS.filter((s) => s.use === "summon");
  expect(all.map((s) => s.name).sort()).toEqual(Object.keys(SUMMONS).sort());
  for (const s of all) {
    const t = text.get(s.name)!;
    const k = SUMMONS[s.name]!;
    expect(t).toMatch(new RegExp(`\\| ${s.level}(st|nd|rd|th) `));
    if (k.hours === Infinity) {
      // No duration: a steed stays until it falls.
      expect((/^.*$/m.exec(t)![0].match(/\[/g) ?? []).length, s.name).toBe(1);
      expect(t).toContain("It disappears at 0 hp");
      expect(k.when).toBe("before");
      continue;
    }
    const [, n, unit] = /\[(\d+) (hrs?|min|days?)\]/.exec(t) ?? [null, "24", "hr"];
    const rounds = unit!.startsWith("min") ? Number(n) * 10 : unit!.startsWith("day") ? 24 * 600 : Number(n) * 600;
    expect(k.hours * 600 + k.rounds, s.name).toBe(rounds);
    expect(k.when === "fight", s.name).toBe(/Cast: 1 action/.test(t));
  }
});

test("Conjure Animals brings one, two, four or eight beasts, and more from higher slots", () => {
  const dice = seeded(3);
  const seen = new Map<number, Set<number>>();
  for (let i = 0; i < 400; i++) for (const above of [0, 1, 2, 4, 6]) {
    const list = SUMMONS["Conjure Animals"]!.calls(dice, above, 0);
    const base = { 2: 1, 1: 2, 0.5: 4, 0.25: 8 }[list[0]!.dl]!;
    expect(list.every((m) => m.type === "Beast" && m === list[0])).toBe(true);
    seen.set(above, (seen.get(above) ?? new Set()).add(list.length / base));
  }
  expect([...seen].map(([a, s]) => [a, ...s])).toEqual([[0, 1], [1, 1], [2, 2], [4, 3], [6, 4]]);
});

test("ten objects at most, counted by size, and undead only from bodies", () => {
  const dice = seeded(3);
  for (let i = 0; i < 200; i++) {
    const list = SUMMONS["Animate Objects"]!.calls(dice, 0, 0);
    expect(list.length * OBJECTS.find(([m]) => m === list[0])![1]).toBeLessThanOrEqual(10);
    expect(SUMMONS["Animate Dead"]!.calls(dice, 0, 3)).toHaveLength(1);
    expect(SUMMONS["Animate Dead"]!.calls(dice, 1, 9)).toHaveLength(3);
    expect(SUMMONS["Animate Dead"]!.calls(dice, 1, 2)).toHaveLength(2);
    expect(SUMMONS["Conjure Elemental"]!.calls(dice, 0, 0)).toHaveLength(0);
    expect(SUMMONS["Conjure Elemental"]!.calls(dice, 1, 0)[0]!.type).toBe("Elemental");
  }
});

test("a summoned creature has the monster's numbers", () => {
  const c = caster(seeded(1), "Conjure Animals", 3);
  const m = by("Brown Bear");
  const p = conjure(m, { id: id("Conjure Animals"), by: c, ends: 1, wild: false });
  expect([p.hp, p.maxHp, p.ac, p.shape!.form.name]).toEqual([m.hp, m.hp, m.ac, "Brown Bear"]);
});

test("creatures fight, draw blows and leave, and the party is the same afterwards", () => {
  const dice = seeded(5);
  const stats = new Stats();
  let kept = 0;
  for (let i = 0; i < 400; i++) {
    const party = [caster(dice, "Animate Objects", 5), caster(dice, "Mage Armor", 1)];
    const f = new Fight(dice, false);
    f.run(party, [ogre(), ogre()], STYLES[1]!, stats, null);
    expect(party).toHaveLength(2);
    kept += f.pets.length;
  }
  const i = id("Animate Objects");
  expect(stats.spell.casts[i]).toBeGreaterThan(350);
  expect(stats.spell.damage[i]! / stats.spell.casts[i]!).toBeGreaterThan(40);
  expect(stats.spell.landed[i]).toBeGreaterThan(0);
  // A minute is not enough for another fight.
  expect(kept).toBe(0);
});

test("those that last an hour are there for the next fight, until the hour is up", () => {
  const dice = seeded(5);
  const f = new Fight(dice, false);
  const c = caster(dice, "Conjure Animals", 3);
  for (let i = 0; i < 20 && !f.pets.length; i++) {
    c.slots[2] = 1;
    f.run([c], [ogre({ hp: 30, melee: null, ranged: null })], STYLES[1]!, new Stats(), null);
  }
  expect(f.pets.length).toBeGreaterThan(0);
  const { stats, lines } = again(f, c, 0.5);
  expect(stats.spell.damage[id("Conjure Animals")]).toBeGreaterThan(0);
  expect(lines.length).toBeGreaterThan(0);
  expect(again(f, c, 1.5).stats.spell.damage[id("Conjure Animals")]).toBe(0);
  expect(f.pets).toHaveLength(0);
});
function again(f: Fight, c: Character, hour: number) {
  const stats = new Stats();
  const lines: string[] = [];
  f.hour = hour;
  f.run([c], [ogre({ hp: 60, melee: null, ranged: null })], STYLES[1]!, stats, (l) => { if (/ hits /.test(l)) lines.push(l); });
  return { stats, lines };
}

test("a conjured elemental breaks free when its caster is hurt and saves", () => {
  const dice = seeded(8);
  const f = new Fight(dice, false);
  let free = 0;
  for (let i = 0; i < 40; i++) {
    const c = caster(dice, "Mage Armor", 1, { ac: -50, front: true });
    f.pets = f.conjures(Object.assign(c, {}), id("Conjure Elemental"), 6, 0, new Stats(), null) as Character[];
    expect(f.pets).toHaveLength(1);
    let n = 0;
    try { f.run([c], [ogre({ hp: 1e5 })], STYLES[1]!, new Stats(), (l) => { if (/Elemental is gone/.test(l)) free++; if (/^ {2}Round/.test(l) && ++n > 25) throw new Error("stop"); }); } catch (e) { if ((e as Error).message !== "stop") throw e; }
  }
  expect(free).toBeGreaterThan(10);
});

test("a killed caster's ongoing spells end, and what they left behind stays (David)", () => {
  // Every spell that puts something on an enemy or an ally: OUTLASTS holds just those with no duration in the Compendium.
  for (const s of SPELLS) {
    const head = new RegExp(`^### \\*\\*${s.name.replace(/[/'()]/g, ".")}\\*\\* .*$`, "m").exec(compendium)?.[0];
    if (!head || !(s.control || s.shelter || s.use === "summon" || s.lasts || s.after || s.stays)) continue;
    if (!s.control?.forGood) expect(OUTLASTS.has(s.name), head).toBe((head.match(/\\\[/g) ?? []).length < 2);
  }
  const dice = seeded(40);
  const f = new Fight(dice, false);
  const inner = f as unknown as { suffer(f: object, c: Character, x: object, src: number): boolean; slain(f: object, c: null): void; seize(c: Character, f: object, id: number, again: boolean): void };
  const who = () => {
    const [a, b] = [caster(dice, "Mage Armor", 1), caster(dice, "Mage Armor", 1)];
    f.run([a, b], [ogre({ melee: null, ranged: null, hp: 1 }), ogre({ melee: null, ranged: null, hp: 1 })], STYLES[1]!, new Stats(), null);
    for (const x of [0, 1]) Object.assign(f.foes[x]!, { hp: 50 });
    return [a, b] as const;
  };
  // Monsters: Hold Person from the first ogre ends with it, but not the second's, nor paralysis that is not a spell.
  for (const [first, src, stays] of [[true, sourceOf("Hold Person"), false], [false, sourceOf("Hold Person"), true], [true, 0, true], [true, sourceOf("Banishment"), false], [true, sourceOf("Divine Word"), true]] as const) {
    const [a] = who();
    inner.suffer(f.foes[0]!, a, { ail: { state: C.PARALYZED, rounds: 10 } }, src);
    expect(a.state & C.PARALYZED).toBeTruthy();
    inner.slain(f.foes[first ? 0 : 1]!, null);
    expect(!!(a.state & C.PARALYZED), `${first} ${src}`).toBe(stays);
  }
  // Characters: the same, with protection and conjured creatures.
  const [a, b] = who();
  inner.seize(a, f.foes[0]!, id("Hold Person"), false);
  inner.seize(b, f.foes[1]!, id("Hold Person"), false);
  shelter(b, { state: W.HASTE, id: id("Haste"), by: a, ends: 0, left: 10 });
  shelter(b, { state: W.MAGE, id: id("Mage Armor"), by: b, ends: 9, left: 10 });
  expect([f.foes[0]!.grips.length, f.foes[1]!.grips.length]).toEqual([1, 1]);
  f.die(a, new Stats(), null, null);
  expect([f.foes[0]!.grips.length, f.foes[0]!.state, f.foes[1]!.grips.length]).toEqual([0, 0, 1]);
  expect([b.wards & W.HASTE, b.wards & W.MAGE]).toEqual([0, W.MAGE]);
});

test("the Monster Manual of 2026-12-26 has David's decisions from the simulator", () => {
  const dls = { Ankheg: 4, Banshee: 5, "Gelatinous Cube": 6, Templar: 6, "War Priest": 7, Archmage: 9, Archpriest: 14, Treant: 14, Skriaxit: 15 };
  for (const [name, dl] of Object.entries(dls)) expect(by(name).dl, name).toBe(dl);
  expect(["Pteranodon", "Deinonychus", "Rhinoceros", "Battle Horror", "Skriaxit"].map((n) => by(n).hp)).toEqual([16, 28, 50, 210, 256]);
  // Attack bonuses go up with the DL.
  expect(["Banshee", "Gelatinous Cube", "Templar", "Archmage", "Archpriest"].map((n) => by(n).melee!.attacks[0]!.hit)).toEqual([5, 6, 7, 8, 10]);
  for (const n of ["Fire Giant Warmaster", "Fire Giant Dreadnought"]) expect(by(n).kit.charge!.dmg, n).toEqual([2, 8, 0, "bludgeoning"]);
});

test("David's rulings on monsters are used until the Monster Manual has them", () => {
  for (const [name, r] of Object.entries(rulings as Record<string, { dl?: number }>)) {
    const m = by(name);
    if (r.dl === undefined) continue;
    expect(m.dl, name).toBe(r.dl);
    expect(MONSTERS.filter((x) => x.dl === r.dl).every((x) => x.xp === m.xp), name).toBe(true);
  }
  expect(["Orc Shaman", "Mind Flayer", "Storm Giant", "Archpriest", "Drow Matron Mother", "Lich"].map((n) => by(n).dl)).toEqual([3, 10, 12, 14, 15, 18]);
  // A +4 modifier on the save (David).
  expect(["Grell", "Carrion Crawler"].map((n) => by(n).kit.hit.map((h) => h.effect.mod))).toEqual([[4], [4]]);
  for (const [n, a] of [["Harpy", "Luring Song"], ["Intellect Devourer", "Devour Intellect"], ["Svirfneblin", "Stun Dart"]] as const) expect(by(n).kit.acts[a]!.effects[0]!.mod, n).toBe(4);
  expect(["Mummy", "Cockatrice"].flatMap((n) => by(n).kit.hit.map((h) => h.effect.mod ?? 0)).every((x) => x === 0)).toBe(true);
  const golem = by("Mud Golem");
  expect([golem.melee!.attacks[0]!.dice, golem.kit.hit[0]!.effect.ail!.dot!.dmg]).toEqual([[[2, 8]], [1, 8, 0, "bludgeoning"]]);
});

test("--changes sets what it names and leaves the rest", () => {
  const song = adjust(KITS.Harpy!["Luring Song"] as never, { repeat: "spell", mod: 2, uses: 1, reach: "two" }) as { acts: Record<string, { uses: number; reach: string; effects: { mod: number; save: string; ail: { repeat: string; state: number } }[] }> };
  const a = song.acts["Luring Song"]!;
  expect([a.uses, a.reach, a.effects[0]!.mod, a.effects[0]!.ail.repeat, a.effects[0]!.save]).toEqual([1, "two", 2, "spell", "spell"]);
  expect(KITS.Harpy!["Luring Song"]!.acts!["Luring Song"]!.uses).toBeUndefined();
  const spells = adjust(KITS.Priest!.Spells as never, { spells: "Command, Cure Wounds", slots: "3,1" }) as { magic: { spells: string[]; slots: number[] }[] };
  expect(spells.magic[0]).toMatchObject({ spells: ["Command", "Cure Wounds"], slots: [3, 1] });
});

test("the suggested changes only move a monster's Dungeon Level or its damage (David)", () => {
  const plain = (o: { name: string; count: number; hit: number }[][]) => o.map((l) => l.map(({ name, count, hit }) => [name, count, hit]));
  for (const [name, change] of Object.entries(suggestions as unknown as Record<string, { dl?: number; options?: typeof manual.monsters[0]["options"] }>)) {
    const now = manual.monsters.find((m) => m.name === name)!;
    expect(now, name).toBeTruthy();
    expect(Object.keys(change).filter((k) => k !== "dl" && k !== "options"), name).toEqual([]);
    if (change.dl !== undefined) expect(change.dl, name).not.toBe(now.dl);
    // The same attacks, to hit as before.
    if (change.options) expect(plain(change.options), name).toEqual(plain(now.options));
  }
});

test("monsters that stand out only in groups are told from those that do alone too", () => {
  const t = tables().monster;
  // Wiped, ran and dead in 1,000 fights, alone (0) and in groups (1).
  const add = (name: string, alone: number, group: number) => { t.set(`3|0|3|2|4|${name}`, [1000, alone, 100, 10]); t.set(`3|1|3|2|4|${name}`, [1000, group, 100, 10]); };
  for (let i = 0; i < 20; i++) add(`Plain ${i}`, 10, 20);
  add("Pack", 10, 100);
  add("Terror", 80, 100);
  add("Loner", 80, 20);
  const found = crowds(t);
  expect(found.map((f) => [f.name, f.both, f.by])).toEqual(expect.arrayContaining([["Pack", false, [1]], ["Terror", true, [1]]]));
  expect(found).toHaveLength(2);
});

test("the outlier check counts every fight, and its groups add up", () => {
  const parts = [0, 1].map((n) => {
    const t = tables();
    const stats = new Stats();
    const c = new Campaign(stats, {});
    c.watch = (s) => note(t, s);
    for (let i = 0; i < 6; i++) c.run(100 * n + i, STYLES[0]!);
    return { t, fights: stats.mainFights.reduce((a, b) => a + b, 0), wipes: stats.mainWipes.reduce((a, b) => a + b, 0) };
  });
  const all = parts.map((p) => p.t).reduce(merge, tables());
  let fights = 0;
  let wipes = 0;
  for (const v of all.monster.values()) { fights += v[0]; wipes += v[1]; }
  expect(fights).toBe(parts[0]!.fights + parts[1]!.fights);
  expect(wipes).toBe(parts[0]!.wipes + parts[1]!.wipes);
  expect(describe(all, 12)).toContain(`${fights} fights`);
});
