// Areas, scouting, and making potions and scrolls in town (David and Player's Handbook v3, 2026-12-26).
import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { CURE, HEAL, MAGE, POTION_COST, SCROLL_COST, canMake, materials, potionHeals, shields } from "../src/crafting";
import type { Potion } from "../src/devices";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { clumsiest, loud, onslaught, scoutOf, stealth } from "../src/scouting";
import type { Scroll } from "../src/scrolls";
import { STYLES } from "../src/settings";
import { CASTS as SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

const line = (id: string) => BUILDS.findIndex((b) => b.id === id);
const by = (n: string) => MONSTERS.find((m) => m.name === n)!;
const id = (n: string) => spellByName.get(n)!;
const seeded = (n: number) => {
  const d = new Dice();
  d.seed(n);
  return d;
};
type Plan = { ready: boolean; sprung: boolean };
type Inside = {
  party: Character[]; bag: Potion[]; scrolls: Scroll[]; gold: number; hours: number; hoard: number; toTown: boolean; townAt: number; potionTrip: number;
  craft(level: number): void; potionsLow(): boolean; recover(): boolean; averageLevel(): number; scout(level: number, e: unknown): Plan | "avoid";
};
const FOUR = ["cleric-war", "fighter-great", "fighter-great", "wizard-blaster"];
function camp(level: number, builds = FOUR, options = {}) {
  const stats = new Stats();
  const run = new Campaign(stats, { startLevel: level, party: builds.map(line), ...options });
  run.run(1, STYLES[0]!);
  // Whatever happened in that run, start again from fresh characters of the level.
  const dice = seeded(5);
  const x = run as unknown as Inside;
  const donor = new Campaign(new Stats(), { party: builds.map(line) }) as unknown as { raise(l: number): void; party: Character[]; stash: unknown[] };
  Object.assign(donor, { party: builds.map((b) => newCharacter(dice, line(b))), stash: [], pile: [] });
  donor.raise(level);
  Object.assign(x, { party: donor.party, bag: [], scrolls: [], hoard: 0, toTown: false, townAt: 0, potionTrip: 0 });
  return { x, stats: (run as unknown as { stats: Stats }).stats };
}

test("an area takes in its target, one other for certain, and each of the rest half the time", () => {
  const sizes = (n: number) => {
    const f = new Fight(seeded(n)) as unknown as { n: number; foes: object[]; caught(m: object, ok: () => boolean): object[] };
    f.foes = Array.from({ length: n }, () => ({}));
    f.n = n;
    return Array.from({ length: 4000 }, () => f.caught(f.foes[0]!, () => true).length);
  };
  expect(new Set(sizes(1))).toEqual(new Set([1]));
  expect(new Set(sizes(2))).toEqual(new Set([2]));
  const six = sizes(6);
  expect(Math.min(...six)).toBe(2);
  expect(Math.max(...six)).toBe(6);
  expect(six.reduce((a, b) => a + b) / six.length).toBeCloseTo(4, 0);
});

test("costs and healing by spell level", () => {
  expect([1, 5, 9].map((l) => [SCROLL_COST[l], POTION_COST[l]])).toEqual([[15, 30], [700, 1400], [40000, 80000]]);
  expect([1, 2, 5].map((level) => potionHeals({ ...CURE, level }))).toEqual([4.5, 9, 22.5]);
  expect(potionHeals(HEAL)).toBe(70);
  expect(materials(SPELLS[id("Revivify")]!)).toBeGreaterThan(0);
});

test("only someone who can cast the spell, with slots of that level, can make it", () => {
  const { x } = camp(5);
  const [cleric, fighter, , wizard] = x.party as [Character, Character, Character, Character];
  expect([3, 4].map((l) => canMake(cleric, "Cure Wounds", l))).toEqual([true, false]);
  expect(canMake(fighter, "Cure Wounds", 1)).toBe(false);
  wizard.known = ["Mage Armor"];
  expect([canMake(wizard, "Mage Armor", 1), canMake(wizard, "Fireball", 3)]).toEqual([true, false]);
});

test("a visit to town: a healing potion each, then protection, then scrolls, within 14 days and half the gold", () => {
  const { x, stats } = camp(9);
  x.gold = 4000;
  const { hours } = x;
  const spent = stats.level.craftSpend[9]!;
  x.craft(9);
  const cost = stats.level.craftSpend[9]! - spent;
  expect(x.gold).toBe(4000 - cost);
  expect(cost).toBeLessThanOrEqual(2000);
  const heals = x.bag.filter((p) => potionHeals(p) > 0);
  expect(heals.length).toBeGreaterThan(0);
  expect(heals.length).toBeLessThanOrEqual(4);
  // From a higher slot than the first: a weak one does nothing for characters of this level.
  expect(Math.min(...heals.map((p) => p.level))).toBeGreaterThan(1);
  // Two casters with 14 days each, 2 a level for a potion and 1 for a scroll.
  const days = x.bag.reduce((n, p) => n + 2 * p.level, 0) + x.scrolls.reduce((n, s) => n + s.level, 0);
  expect(days).toBeLessThanOrEqual(28);
  expect(days).toBeGreaterThan(14);
  expect(x.hours - hours).toBeLessThanOrEqual(14 * 24);
  expect(x.bag.filter(shields).length).toBeLessThanOrEqual(4);
  expect(x.bag.filter((p) => p.id === MAGE.id).length).toBeLessThanOrEqual(x.party.length);
});

test("without gold nothing is made", () => {
  const { x } = camp(3);
  x.gold = 20;
  x.craft(3);
  expect([x.bag.length, x.scrolls.length, x.gold]).toEqual([0, 0, 20]);
});

test("the party goes back for potions once a level", () => {
  const { x, stats } = camp(5);
  for (const c of x.party) c.hp = c.maxHp;
  x.gold = 5000;
  expect(x.potionsLow()).toBe(true);
  const trips = () => stats.level.townPotions.reduce((a, b) => a + b, 0);
  const before = trips();
  expect(x.recover()).toBe(true);
  expect(trips()).toBe(before + 1);
  expect(x.bag.length).toBeGreaterThan(0);
  x.bag = [];
  expect(x.potionsLow()).toBe(false);
  x.potionTrip = 0;
  x.gold = 10;
  expect(x.potionsLow()).toBe(false);
});

test("the Thief scouts, and the lowest Dexterity decides the ambush", () => {
  const { x } = camp(5, ["thief-sniper", "fighter-great", "cleric-war", "wizard-blaster"]);
  x.party.forEach((c, i) => (c.scores = { ...c.scores, DEX: [14, 16, 9, 13][i]! }));
  expect(stealth(x.party[0]!)).toBe(4);
  expect(scoutOf(x.party)).toBe(x.party[0]);
  expect(clumsiest(x.party)).toBe(x.party[2]);
  x.party[0]!.hp = 0;
  x.party[1]!.armour = "Studded Leather";
  expect([loud(x.party[1]!), scoutOf(x.party) === x.party[1]]).toEqual([false, true]);
  // 16 with Disadvantage is worse than 13 without (David: armour matters for the scout).
  x.party[1]!.armour = "Plate";
  x.party[3]!.armour = null;
  expect([loud(x.party[1]!), scoutOf(x.party) === x.party[3]]).toEqual([true, true]);
});

const encounter = (monsters: Monster[]) => ({ monsters, wandering: false, kind: 1, slot: 0, dl: monsters[0]!.dl });
function scoutings(dex: number, monsters: Monster[], hp = 0) {
  const { x } = camp(5, ["thief-sniper", "fighter-great", "cleric-war", "wizard-blaster"]);
  for (const c of x.party) {
    c.scores = { ...c.scores, DEX: dex };
    c.hp = hp || (c.maxHp = 1000);
    c.weak = c.checks = 0;
    c.lucky = false;
    c.armour = null;
  }
  return Array.from({ length: 2000 }, () => x.scout(5, encounter(monsters)));
}
test("what scouting leads to", () => {
  // A blind party of Dexterity 1 never sees the room (a Thief's Expertise makes it 5).
  const rat = MONSTERS.reduce((a, b) => (b.dl < a.dl ? b : a));
  const share = (list: (Plan | "avoid")[], f: (p: Plan | "avoid") => boolean) => list.filter(f).length / list.length;
  // Dexterity 11: seen 14 in 20, then crept up 10 in 20.
  const easy = scoutings(11, [rat]);
  expect(share(easy, (p) => p === "avoid")).toBe(0);
  expect(share(easy, (p) => p !== "avoid" && p.sprung)).toBeCloseTo(0.35, 1);
  expect(share(easy, (p) => p !== "avoid" && p.ready)).toBe(0);
  // Four far above the party: always left alone once seen.
  const giants = scoutings(30, [1, 2, 3, 4].map(() => by("Fire Giant")));
  expect(share(giants, (p) => p === "avoid")).toBe(1);
  // One monster that would take half of what is left: left alone half the time, or else everyone gets ready.
  const weak = by("Owlbear");
  const hurt = scoutings(30, [weak], 4);
  expect(share(hurt, (p) => p === "avoid")).toBeCloseTo(0.5, 1);
  expect(share(hurt, (p) => p === "avoid" || p.ready)).toBe(1);
});

test("the monsters' two rounds grow with their number and shrink with armour", () => {
  const { x } = camp(5);
  const one = onslaught([by("Ogre")], x.party);
  expect(one).toBeGreaterThan(0);
  expect(onslaught([by("Ogre"), by("Ogre")], x.party)).toBeCloseTo(2 * one);
  for (const c of x.party) c.ac += 5;
  expect(onslaught([by("Ogre")], x.party)).toBeLessThan(one);
});

test("an ambush surprises the monsters 5 times in 6, and never the party", () => {
  const dice = seeded(8);
  const fight = new Fight(dice);
  let ours = 0;
  let theirs = 0;
  const rat = MONSTERS.reduce((a, b) => (b.dl < a.dl ? b : a));
  for (let i = 0; i < 3000; i++) {
    fight.sprung = true;
    fight.canSurprise = false;
    fight.run([newCharacter(dice, line("fighter-great"))], [rat], STYLES[0]!, new Stats(), null);
    if (fight.ambush) ours++;
    if (fight.surprised) theirs++;
  }
  expect(ours / 3000).toBeCloseTo(5 / 6, 1);
  expect(theirs).toBe(0);
});

test("before a dangerous room everyone gets one spell or potion ready, the fitting one first", () => {
  const { x } = camp(9);
  const [cleric, fighter] = x.party as [Character, Character, Character, Character];
  cleric.ready = [id("Shield of Faith"), id("Protection from Evil and Good")];
  cleric.hp = cleric.maxHp;
  const lines: string[] = [];
  const fight = new Fight(seeded(4));
  fight.forewarned = true;
  fight.canSurprise = false;
  fight.tooStrong = [Infinity, 0];
  fight.bag = [{ ...CURE }, { ...MAGE }];
  fighter.armour = fighter.armour;
  fight.run([cleric, fighter], [by("Ghoul"), by("Ghoul")], STYLES[0]!, new Stats(), (s: string) => lines.push(s));
  const before = lines.slice(0, lines.findIndex((l) => l.includes("act first")));
  expect(before.some((l) => l.includes("casts Protection from Evil and Good before going in"))).toBe(true);
  expect(before.filter((l) => l.includes("before going in")).length).toBe(1);
  // Someone in armour has no use for Mage Armor.
  expect(before.some((l) => l.includes("Mage Armor"))).toBe(false);
});
