import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { adjust } from "../src/changes";
import { KITS } from "../src/abilities";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { describe, merge, note, tables } from "../src/outliers";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";
import suggestions from "../changes/suggestions.json";
import manual from "../data/monsters.json";
import { OBJECTS, SUMMONS, conjure } from "../src/summons";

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
  for (let i = 0; i < 40; i++) {
    const party = [caster(dice, "Animate Objects", 5), caster(dice, "Mage Armor", 1)];
    const f = new Fight(dice, false);
    f.run(party, [ogre(), ogre()], STYLES[1]!, stats, null);
    expect(party).toHaveLength(2);
    kept += f.pets.length;
  }
  const i = id("Animate Objects");
  expect(stats.spell.casts[i]).toBeGreaterThan(35);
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
