// Monsters that think: what they choose, the protection spells they cast, and no waiting for whoever is shut away (David, 2026-12-26).
import { expect, test } from "vitest";
import { BUFFS } from "../src/abilities";
import { Campaign } from "../src/campaign";
import { F } from "../src/control";
import { Fight } from "../src/fight";
import type { Foe } from "../src/foes";
import { MONSTERS } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats } from "../src/stats";

const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
type Inside = {
  foes: Foe[]; n: number; chant: number;
  beaten(): boolean; acOf(f: Foe): number; guard(f: Foe, ranged: boolean): number; duped(f: Foe, total: number, r: number): boolean; wardsOff(f: Foe, total: number): boolean;
  fortify(f: Foe, name: string, slot: number): void;
};

/** A fight, played, then the first monster fresh again. */
function after(names: string[], seed = 1, level = 14, hp = 200) {
  const run = new Campaign(new Stats(), { startLevel: level });
  run.run(seed, STYLES[0]!);
  const dice = new Dice();
  dice.seed(seed);
  const log: string[] = [];
  const fight = new Fight(dice, false);
  for (const c of run.party) {
    c.maxHp = c.hp = hp;
    c.dead = c.stone = c.dying = false;
  }
  const end = fight.run(run.party, names.map(by), STYLES[0]!, new Stats(), (l) => log.push(l));
  const x = fight as unknown as Inside;
  const f = x.foes[0]!;
  f.hp = f.def.hp;
  f.state = f.grips.length = f.slowed = f.shieldUp = f.veil = f.faith = f.bark = f.images = f.globe = 0;
  f.held = null;
  f.reacted = false;
  x.chant = 0;
  return { x, f, log, end };
}

test("the fight is won once every enemy left is shut away, however briefly", () => {
  const { x, f } = after(["Hill Giant"]);
  expect(x.beaten()).toBe(false);
  f.state = F.GONE;
  expect(x.beaten()).toBe(true);
});

// Levitate holds a melee monster off for 100 rounds, so a fight can fairly last a little longer than that.
test("no fight goes on for hundreds of rounds", () => {
  const stats = new Stats();
  const run = new Campaign(stats, { startLevel: 14 });
  let longest = 0;
  run.watch = () => { longest = Math.max(longest, (run as unknown as { fight: Fight }).fight.rounds); };
  for (let seed = 1; seed <= 40; seed++) run.run(seed, STYLES[seed % 2]!);
  expect(longest).toBeGreaterThan(3);
  expect(longest).toBeLessThan(150);
});

test("protection spells do what the Spell Compendium says", () => {
  const { x, f } = after(["Hill Giant"]);
  const ac = f.def.ac;
  x.fortify(f, "Shield of Faith", 1);
  expect(x.acOf(f)).toBe(ac + 2);
  f.faith = 0;
  x.fortify(f, "Greater Invisibility", 4);
  expect(x.guard(f, false)).toBe(-1);
  f.state = F.OUTLINED;
  expect(x.guard(f, false)).toBe(1);
  f.state = 0;
  x.fortify(f, "Mirror Image", 2);
  let fooled = 0;
  for (let i = 0; i < 4000; i++) {
    f.images = 3;
    if (x.duped(f, 5, 5)) fooled++;
    expect(f.images).toBe(3); // a miss leaves the copy
  }
  expect(fooled / 4000).toBeCloseTo(0.75, 1);
  f.images = 3;
  while (f.images) x.duped(f, 30, 15);
  expect(x.duped(f, 30, 15)).toBe(false);
  for (const k of Object.keys(BUFFS)) expect(BUFFS[k]!.rounds).toBeGreaterThanOrEqual(10);
});

test("Shield takes a reaction and a slot, and only when it helps", () => {
  const { x, f } = after(["Lich"]);
  const ac = x.acOf(f);
  f.slots = [[1, 0, 0, 0, 0, 0, 0, 0, 0]];
  expect(x.wardsOff(f, ac + 5)).toBe(false);
  expect(x.wardsOff(f, ac + 4)).toBe(true);
  expect(x.acOf(f)).toBe(ac + 5);
  expect(f.slots[0]![0]).toBe(0);
  f.shieldUp = 0;
  f.reacted = false;
  expect(x.wardsOff(f, ac)).toBe(false);
});

test("clever monsters open with their strongest spells", () => {
  // Priestesses have eleven spells, and these four do the most to a party. Liches do not open with Magic Missile.
  let strong = 0;
  let all = 0;
  let missiles = 0;
  for (let seed = 1; seed <= 25; seed++) {
    for (const l of after(["Drow Priestess", "Drow Priestess", "Drow Priestess"], seed, 8, 50).log.filter((x) => /Priestess . starts casting/.test(x)).slice(0, 3)) {
      all++;
      if (/(Hold Person|Banishment|Insect Plague|Inflict Wounds)$/.test(l)) strong++;
    }
    const first = after(["Lich"], seed).log.find((l) => /Lich 1 starts casting/.test(l));
    if (first?.endsWith("Magic Missile")) missiles++;
  }
  expect(all).toBeGreaterThan(30);
  expect(strong / all).toBeGreaterThan(0.8);
  expect(missiles).toBe(0);
});

test("a monster that is winning gets on with it instead of frightening the party for ever", () => {
  let rounds = 0;
  let swings = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const { log } = after(["Balor"], seed);
    rounds += log.filter((l) => /^ *Round /.test(l)).length;
    swings += log.filter((l) => /Balor 1 (hits|misses) .*(melee weapon|fire whip)/.test(l)).length;
  }
  expect(rounds / 25).toBeLessThan(40);
  expect(swings / rounds).toBeGreaterThan(0.35); // 0.23 when it only cared about living longer
});
