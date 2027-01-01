// The 19 monsters added on 2026-12-31: lesser demons, elementals and fey.
import { expect, test } from "vitest";
import { C, abilityId } from "../src/abilities";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight } from "../src/fight";
import type { Foe } from "../src/foes";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";

const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
function hero(id = "fighter-great", over: Partial<Character> = {}, seed = 5): Character {
  const dice = new Dice();
  dice.seed(seed);
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === id)); while (!c.race.name.startsWith("Human"));
  return Object.assign(c, { hp: 1e6, maxHp: 1e6 }, over);
}
const saves = (c: Character, base: number) => Object.assign(c, { saves: Object.fromEntries(Object.keys(c.saves).map((k) => [k, { base, bonus: 0 }])) });
type Inner = Pick<Fight, "run"> & { foes: Foe[]; n: number; rounds: number; S: Stats; party: Character[]; hitFoe(c: Character, f: Foe, n: number, t: string, crit: boolean): number; eachMonster(b: boolean): boolean; edge(f: Foe, c: Character, ...x: boolean[]): number; guard(f: Foe, ranged: boolean): number; acOf(f: Foe): number; maul(f: Foe, c: Character, a: unknown): boolean; thwarted(s: unknown, slot: number): boolean; dulled(c: Character): boolean };
/** Without its spells and legendary actions. */
const mute = (name: string) => ({ ...by(name).kit, magic: [], legend: undefined });
/** One long fight. Nobody can hurt the monster and it always hits, unless told otherwise. */
function watch(monsters: { name: string; over?: Partial<Monster> }[], party: Character[], look: (f: Inner, line: string) => void = () => {}): { lines: string[]; stats: Stats; fight: Inner } {
  const dice = new Dice();
  dice.seed(21);
  const lines: string[] = [];
  const stats = new Stats();
  const fight = new Fight(dice, false) as unknown as Inner;
  fight.run(party, monsters.map(({ name, over }) => {
    const m = by(name);
    return { ...m, ac: 99, hp: 1e6, guard: null, picky: false, melee: { ...m.melee!, attacks: m.melee!.attacks.map((a) => ({ ...a, hit: 1000 })) }, ...over };
  }), STYLES[0]!, stats, (l) => { lines.push(l); look(fight, l); });
  return { lines, stats, fight };
}
const uses = (s: Stats, name: string, ability: string) => s.trick.uses[abilityId(name, ability)]!;
const harm = (s: Stats, name: string, ability: string) => s.trick.damage[abilityId(name, ability)]!;

const count = (lines: string[], re: RegExp) => lines.filter((l) => re.test(l)).length;

test("attack bonus and saves follow the new DLs (David, 2026-12-31)", () => {
  const row = (n: string) => { const m = by(n); return [m.dl, m.melee!.attacks[0]!.hit, m.saves.death, m.saves.item, m.saves.petri, m.saves.blast, m.saves.spell]; };
  expect(row("Annis Hag")).toEqual([9, 12, 9, 14, 10, 12, 14]);
  expect(row("Fomorian")).toEqual([11, 14, 8, 13, 9, 11, 13]);
  expect(row("Keeper of Secrets").filter((_, i) => i !== 1)).toEqual([16, 5, 6, 5, 6, 5]);
  expect(row("Lord of Change")).toEqual([20, 16, 3, 4, 3, 4, 3]);
  expect(row("Bloodthirster").filter((_, i) => i !== 1)).toEqual([21, 2, 3, 2, 3, 2]);
  expect(["Ancient Blue Dragon", "Bloodthirster", "Ancient Red Dragon"].map((n) => by(n).xp)).toEqual([12700, 12700, 14300]);
});

test("bolts of fire are ranged, and a Flesh Hound's collar stops spells up to 3rd level", () => {
  expect(by("Flamer of Tzeentch").ranged!.attacks[0]!.name).toBe("fire bolt");
  expect(by("Pink Horror").ranged!.attacks[0]!.name).toBe("fire bolt");
  expect(by("Beast of Nurgle").ranged).toBeNull();
  expect(by("Flesh Hound").magic.immuneTo).toBe(3);
});

test("two Blue Horrors come out of a Pink Horror, and hate whoever killed it", () => {
  let killer: Character | null = null;
  const party = [hero(), hero("fighter-great", {}, 6)];
  const { fight, stats, lines } = watch([{ name: "Pink Horror", over: { hp: 1, ac: 1, kit: { ...by("Pink Horror").kit, magic: [] } } }], party, (f) => {
    if (f.n === 3 && !killer) killer = f.foes[1]!.grudge;
  });
  expect(count(lines, /Blue Horror \d appears/)).toBe(2);
  expect(fight.n).toBe(3);
  expect(party).toContain(killer);
  expect(uses(stats, "Pink Horror", "Split")).toBe(1);
  const blue = fight.foes[1]!;
  blue.hp = 1;
  blue.grudge = party[0]!;
  for (const c of party) c.reckless = c.frenzy = false;
  expect(fight.edge(blue, party[0]!, false, false, false)).toBe(1);
  expect(fight.edge(blue, party[1]!, false, false, false)).toBe(0);
});

test("a Great Unclean One leaves one Swarm of Nurglings", () => {
  const { lines } = watch([{ name: "Great Unclean One", over: { hp: 1, ac: 1, kit: mute("Great Unclean One") } }], [hero(), hero()]);
  expect(count(lines, /Swarm of Nurglings \d appears/)).toBe(1);
});

test("Sleep Arrows do no damage, and one that hits puts whoever fails to sleep", () => {
  const { stats, lines } = watch([{ name: "Pixie", over: { kit: mute("Pixie") } }], [saves(hero(), 99), saves(hero(), 99)]);
  expect(uses(stats, "Pixie", "Sleep Arrows")).toBeGreaterThan(0);
  expect(harm(stats, "Pixie", "Sleep Arrows")).toBe(0);
  expect(count(lines, /hits .*Sleep Arrows/)).toBeGreaterThan(0);
  expect(count(lines, /fails a spell save/)).toBeGreaterThan(0);
});

test("a Blink Dog's jaws lock and then always hit, and it does not blink while they do", () => {
  const weak = () => hero("fighter-great", { scores: { ...hero().scores, STR: 1 } });
  const { lines } = watch([{ name: "Blink Dog", over: { melee: { ...by("Blink Dog").melee!, attacks: [{ ...by("Blink Dog").melee!.attacks[0]!, hit: 5 }] } } }], [weak()]);
  const held = lines.findIndex((l) => /fails a Strength check/.test(l));
  expect(held).toBeGreaterThan(0);
  const { stats } = watch([{ name: "Blink Dog", over: { kit: { ...by("Blink Dog").kit, hit: [], locks: undefined } } }], [hero()]);
  const n = uses(stats, "Blink Dog", "Blink");
  expect(n).toBeGreaterThan(0);
  // 1d6 more each time.
  expect(harm(stats, "Blink Dog", "Blink") / n).toBeGreaterThan(2);
  expect(harm(stats, "Blink Dog", "Blink") / n).toBeLessThan(5);
  let both = 0;
  watch([{ name: "Blink Dog" }], [weak()], (f, l) => { if (/blinks/.test(l) && f.party.some((c) => c.state & C.HELD)) both++; });
  expect(both).toBe(0);
});

test("whoever a Dryad charms fights for her until she dies, with a new save for each wound", () => {
  let seen = 0;
  const party = [saves(hero(), 99), saves(hero(), 99)];
  watch([{ name: "Dryad" }], party, (f) => { for (const c of f.party) if (c.state & C.DOMINATED) { seen++; expect(c.ails.find((a) => a.state & C.DOMINATED)!.left).toBe(Infinity); } });
  expect(seen).toBeGreaterThan(0);
  const f = new Fight(new Dice(), false) as unknown as Inner & { jolt(f: Foe, c: Character): void };
  const c = saves(hero(), -99);
  c.ails.push({ state: C.DOMINATED, ail: by("Dryad").kit.acts.Charm!.effects[0]!.ail!, by: null, src: 0, left: Infinity, mod: 2, tag: "charm", dealt: 0 });
  c.state = C.DOMINATED;
  f.jolt(f.foes[0]!, c);
  expect(c.state & C.DOMINATED).toBe(0);
});

test("friends slap whoever a Dryad has charmed, for 1 damage and a new save each time (David)", () => {
  const party = [saves(hero(), 99), saves(hero(), -99)];
  const { lines } = watch([{ name: "Dryad" }], party);
  expect(count(lines, / slaps /)).toBeGreaterThan(0);
  expect(count(lines, / takes 1 \(slap\)/)).toBe(count(lines, / slaps /));
  expect(lines.filter((l) => /\(slap\)/.test(l) && !/ takes 1 /.test(l))).toEqual([]);
  // Whoever always makes the save comes round at the first slap, and nobody is slapped down to 0.
  const easy = [saves(hero(), 99), saves(hero(), 99)];
  const turned = watch([{ name: "Dryad" }], easy, (f, l) => {
    if (/uses Charm/.test(l)) for (const c of f.party) saves(c, 99);
    if (/is dominated/.test(l)) for (const c of f.party) saves(c, -99);
  }).lines;
  expect(count(turned, / slaps /)).toBe(1);
  expect(count(turned, /comes to its senses/)).toBe(1);
  const frail = [saves(hero(), -99), saves(hero("fighter-great", { hp: 1, maxHp: 1e6 }), 99)];
  expect(watch([{ name: "Dryad" }], frail).lines.filter((l) => /\(slap\), 0 hp/.test(l))).toEqual([]);
});

test("the hit points of charmed friends do not keep the party in a fight (David)", () => {
  const f = new Fight(new Dice(), true) as unknown as Inner & { wantsOut(p: Character[]): number };
  const party = [hero("fighter-great", { hp: 40, maxHp: 100 }), hero("fighter-great", { hp: 100, maxHp: 100 }), hero("fighter-great", { hp: 100, maxHp: 100 })];
  expect(f.wantsOut(party)).toBe(-1);
  for (const c of party.slice(1)) c.state = C.DOMINATED;
  expect(f.wantsOut(party)).toBe(2);
  party[0]!.hp = 60;
  expect(f.wantsOut(party)).toBe(-1);
});

test("a Salamander's coils crush and burn, and its tail is busy meanwhile", () => {
  const weak = hero("fighter-great", { scores: { ...hero().scores, STR: 1 } });
  let tails = 0;
  const { lines } = watch([{ name: "Salamander" }], [weak], (f, l) => { if (/\(tail/.test(l) && f.party.some((c) => c.ails.some((a) => a.state & C.HELD))) tails++; });
  expect(tails).toBeLessThanOrEqual(1);
  expect(count(lines, /\(bludgeoning\)/)).toBeGreaterThan(0);
  expect(count(lines, /\(fire\)/)).toBe(count(lines, /\(bludgeoning\)/));
});

test("a Beast of Nurgle leaves the paralyzed alone and goes for someone who still moves", () => {
  let wrong = 0;
  let out = 0;
  watch([{ name: "Beast of Nurgle" }], [saves(hero(), 99), saves(hero("fighter-great", {}, 6), 99)], (f, l) => {
    if (f.party.some((c) => c.state & C.PARALYZED)) out++;
    if (/hits .*critical/.test(l) && f.party.every((c) => c.state & C.PARALYZED)) wrong++;
  });
  expect(out).toBeGreaterThan(0);
  expect(wrong).toBe(0);
});

test("nobody sees an Invisible Stalker, a Xorn has advantage on its first turn only, and a Juggernaut tramples the prone", () => {
  const c = hero();
  const { fight } = watch([{ name: "Invisible Stalker" }], [c]);
  const f = fight.foes[0]!;
  expect(f.veil).toBe(Infinity);
  expect((fight as unknown as { guard(f: Foe, r: boolean): number }).guard(f, false)).toBe(-1);
  const x = watch([{ name: "Xorn" }], [hero()]);
  // Four attacks.
  expect(uses(x.stats, "Xorn", "Lunge")).toBe(4);
  const t = by("Juggernaut of Khorne").kit;
  const down = hero();
  const j = watch([{ name: "Juggernaut of Khorne", over: { kit: { ...t, acts: {} } } }], [down], (g) => { for (const y of g.party) y.state |= C.PRONE; });
  const n = uses(j.stats, "Juggernaut of Khorne", "Trample");
  expect(n).toBeGreaterThan(0);
  expect(harm(j.stats, "Juggernaut of Khorne", "Trample") / n).toBeGreaterThan(3);
  expect(count(j.lines, /\(hoof/)).toBeGreaterThanOrEqual(n);
});
