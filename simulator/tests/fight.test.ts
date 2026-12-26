import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { Stats, add } from "../src/stats";

const cautious = STYLES[0]!;
const dummy = (over: Partial<Monster>): Monster => ({ ...MONSTERS.find((m) => m.name === "Goblin")!, ...over });
function fighter(dice: Dice): Character {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === "fighter-great")); while (c.lucky || c.main.heavyPenalty || c.race.name.startsWith("Gnome"));
  return c;
}

test("weapon damage per round matches the sum done by hand", () => {
  const dice = new Dice();
  dice.seed(6);
  const c = fighter(dice);
  Object.assign(c, { hp: 1e9, maxHp: 1e9 });
  c.main.hit = 3;
  c.main.bonus = 4;
  const stats = new Stats();
  const fight = new Fight(dice);
  let rounds = 0;
  for (let i = 0; i < 40; i++) {
    fight.run([c], [dummy({ ac: 14, hp: 5000, melee: null, ranged: null })], cautious, stats, null);
    rounds += fight.rounds - (fight.surprised ? 1 : 0);
  }
  // 2d6+4 against AC 14 with +3: hits on 11 to 20 (10 faces), and the 20 doubles the dice.
  const expected = (9 / 20) * 11 + (1 / 20) * 18;
  expect(stats.build.damage[c.buildId]! / rounds / expected).toBeGreaterThan(0.96);
  expect(stats.build.damage[c.buildId]! / rounds / expected).toBeLessThan(1.04);
});

test("monster damage per round matches the sum done by hand", () => {
  const dice = new Dice();
  dice.seed(7);
  const c = fighter(dice);
  Object.assign(c, { hp: 1e9, maxHp: 1e9, ac: 16 });
  c.main.hit = -99;
  const stats = new Stats();
  const m = dummy({ hp: 100000, melee: { ranged: false, average: 0, attacks: [{ count: 2, name: "claw", hit: 5, ranged: false, dice: [[1, 6], [1, 4]], flat: 2 }] }, ranged: null });
  const fight = new Fight(dice);
  let turns = 0;
  for (let i = 0; i < 100; i++) {
    fight.run([c], [m], cautious, stats, null);
    turns += 500 - (fight.ambush ? 1 : 0);
  }
  // Two claws, +5 against AC 16: hits on 11 to 20, 1d6+1d4+2 averages 8, 14 on a critical.
  const expected = 2 * ((9 / 20) * 8 + (1 / 20) * 14);
  expect(Math.abs(stats.monster.damage[m.id]! / turns / expected - 1)).toBeLessThan(0.03);
});

test("a dying character is saved about as often as the stabilize rules say", () => {
  const dice = new Dice();
  dice.seed(8);
  const fight = new Fight(dice);
  const stats = new Stats();
  let alive = 0;
  const n = 40000;
  for (let i = 0; i < n; i++) {
    const c = { dying: true, weak: 0, dead: false, hp: 0, successes: 0, failures: 0, downedBy: -1, buildId: 0, state: 0, ails: [] } as unknown as Character;
    while (c.dying) fight.stabilise(c, stats, null);
    if (!c.dead) alive++;
  }
  // Worked out exactly by walking every success and failure count.
  const chance = (s: number, f: number): number => (f >= 3 ? 0 : s >= 3 ? 1 : (1 / 20) + (10 / 20) * chance(s + 1, f) + (8 / 20) * chance(s, f + 1) + (1 / 20) * chance(s, f + 2));
  expect(Math.abs(alive / n - chance(0, 0))).toBeLessThan(0.01);
});

test("the same seed always gives the same campaign, with or without a log", () => {
  const run = (log: boolean) => {
    const s = new Stats();
    const c = new Campaign(s);
    const lines: string[] = [];
    const r = [11, 12, 13, 14].map((seed) => c.run(seed, cautious, log ? (l) => lines.push(l) : null));
    return JSON.stringify([r, s]);
  };
  expect(run(true)).toBe(run(false));
});

test("totals agree with each other", () => {
  const a = new Stats();
  const c = new Campaign(a);
  for (let i = 0; i < 1500; i++) c.run(i, STYLES[i % 2]!);
  const sum = (x: number[]) => x.reduce((t, n) => t + n, 0);
  expect(sum(a.level.wipes) + a.finished + a.stalled).toBe(a.campaigns);
  expect(sum(a.level.deaths)).toBe(sum(a.build.deaths));
  expect(sum(a.level.downs)).toBe(sum(a.monster.downs));
  expect(sum(a.level.roomFights) + sum(a.level.wanderFights)).toBe(sum(a.cellFights));
  expect(sum(a.monster.deaths)).toBe(sum(a.level.deaths));
  const both = add(add(new Stats(), a), a);
  expect(both.campaigns).toBe(3000);
}, 900_000);

const four = (dice: Dice) => [fighter(dice), fighter(dice), fighter(dice), fighter(dice)];
const statue = dummy({ ac: 14, hp: 5000, melee: null, ranged: null });

test("a hurt party runs, but someone down is not enough against fewer enemies", () => {
  const dice = new Dice();
  dice.seed(9);
  const fight = new Fight(dice);
  const party = four(dice);
  for (const c of party) Object.assign(c, { maxHp: 100, hp: 49 });
  expect(fight.run(party, [statue], cautious, new Stats(), null)).toBe("fled");
  expect(fight.rounds).toBeLessThanOrEqual(2);
  // One down and three at full strength: the party fights on.
  for (const c of party) c.hp = 100;
  party[0]!.hp = 0;
  expect(fight.run(party, [dummy({ ac: 5, hp: 60, melee: null, ranged: null })], cautious, new Stats(), null)).toBe("won");
});

test("a party runs when a character is dead, or someone is down and the enemy has the numbers", () => {
  const dice = new Dice();
  dice.seed(10);
  const party = four(dice);
  for (const c of party) Object.assign(c, { maxHp: 100, hp: 100 });
  party[0]!.dead = true;
  party[0]!.hp = 0;
  expect(new Fight(dice).run(party, [statue], cautious, new Stats(), null)).toBe("fled");
  party[0]!.dead = false;
  const slow = { ...statue };
  const stats = new Stats();
  expect(new Fight(dice).run(party, [slow, slow, slow], cautious, stats, null)).toBe("fled");
  expect(stats.ran).toEqual([0, 0, 0, 1, 0]);
});

test("each character who can walk carries one who cannot, the most experienced first, and the rest are left", () => {
  const dice = new Dice();
  dice.seed(10);
  const party = four(dice);
  for (const c of party) Object.assign(c, { maxHp: 100, hp: 0 });
  party[0]!.hp = 100;
  party[2]!.xp = 1000;
  const stats = new Stats();
  expect(new Fight(dice).run(party, [statue], cautious, stats, null)).toBe("fled");
  expect(party.map((c) => c.dead)).toEqual([false, true, false, true]);
  expect(stats.leftBehind).toBe(2);
});

test("a party runs on sight from strong monsters in number, but not from fewer or weaker ones", () => {
  const dice = new Dice();
  dice.seed(12);
  const weak = (dl: number) => dummy({ dl, ac: 5, hp: 1, melee: null, ranged: null });
  const meet = (...dls: number[]) => {
    const party = four(dice);
    for (const c of party) Object.assign(c, { maxHp: 100, hp: 100 });
    const fight = new Fight(dice);
    // Dungeon level 5: its Primary DL is 4.
    fight.tooStrong = [5, 4];
    return fight.run(party, dls.map(weak), cautious, new Stats(), null);
  };
  expect(meet(5, 5, 5)).toBe("fled");
  expect(meet(4, 4, 4, 4)).toBe("fled");
  expect(meet(5, 5)).toBe("won");
  expect(meet(4, 4, 4)).toBe("won");
  expect(meet(3, 3, 3, 3, 3)).toBe("won");
  expect(meet(6, 2, 2, 2)).toBe("won");
});

test("saving a dying ally comes before attacking", () => {
  const dice = new Dice();
  dice.seed(11);
  let died = 0;
  for (let i = 0; i < 400; i++) {
    const party = four(dice);
    for (const c of party) Object.assign(c, { maxHp: 1000, hp: 1000 });
    party[3]!.scores.WIS = 18;
    const fight = new Fight(dice);
    const m = dummy({ ac: 5, hp: 300, melee: null, ranged: null });
    const run = fight.run.bind(fight);
    party[0]!.hp = 0;
    // run() clears old wounds, so set the character dying on the first log line.
    run(party, [m], cautious, new Stats(), () => { if (fight.rounds === 0) Object.assign(party[0]!, { dying: true, successes: 0, failures: 0 }); });
    if (party[0]!.dead) died++;
  }
  // Alone, about 40% die. With a Wisdom 18 helper trying every round, far fewer do.
  expect(died / 400).toBeLessThan(0.08);
});

const named = (id: string, dice: Dice, over: Partial<Character>) => Object.assign(newCharacter(dice, BUILDS.findIndex((b) => b.id === id)), { hp: 1000, maxHp: 1000, ...over });
/** Runs fights and counts how often each character is attacked in the monsters' first round of attacks. */
function attacked(party: Character[], monsters: Monster[], dice: Dice): number[] {
  const count = party.map(() => 0);
  const fight = new Fight(dice);
  for (let i = 0; i < 400; i++) {
    for (const c of party) Object.assign(c, { hp: c.maxHp, dead: false });
    let lines = 0;
    fight.run(party, monsters.map((m) => ({ ...m, hp: 60, ac: 5 })), cautious, new Stats(), (l) => {
      const m = /^    \S.* \d (?:hits|misses) (.+?) (?:for|\()/.exec(l);
      const at = m ? party.findIndex((c) => c.build.name === m[1]) : -1;
      if (at >= 0 && lines++ < monsters.length) count[at]!++;
    });
  }
  return count;
}
const bite = (ranged = false) => ({ ranged, average: 1, attacks: [{ count: 1, name: "bite", hit: 5, ranged, dice: [[1, 1]], flat: 0 }] });

test("each side is surprised in 1 fight in 6, never both", () => {
  const dice = new Dice();
  dice.seed(12);
  const fight = new Fight(dice);
  const stats = new Stats();
  let party = 0;
  let monsters = 0;
  for (let i = 0; i < 12000; i++) {
    const c = named("fighter-great", dice, {});
    fight.run([c], [dummy({ hp: 1 })], cautious, stats, null);
    if (fight.surprised) party++;
    if (fight.ambush) monsters++;
    expect(fight.surprised && fight.ambush).toBe(false);
  }
  expect(Math.abs(party / 12000 - 1 / 6)).toBeLessThan(0.012);
  expect(Math.abs(monsters / 12000 - 1 / 6)).toBeLessThan(0.012);
});

test("Backstab only on the party's first turn against surprised monsters", () => {
  const dice = new Dice();
  dice.seed(13);
  const fight = new Fight(dice);
  for (let i = 0; i < 300; i++) {
    const c = named("thief-sniper", dice, {});
    const s = new Stats();
    let round = 0;
    fight.run([c], [dummy({ ac: 5, hp: 150, melee: null, ranged: null })], cautious, s, (l) => {
      if (l.startsWith("  Round")) round++;
      if (l.includes("(backstab x2)")) expect(fight.ambush && round === 1).toBe(true);
    });
    if (!fight.ambush) expect(s.backstabs).toBe(0);
  }
});

test("a party that runs is not attacked on the way out", () => {
  const dice = new Dice();
  dice.seed(14);
  const party = four(dice);
  for (const c of party) Object.assign(c, { maxHp: 100, hp: 40 });
  const after: string[] = [];
  let left = false;
  expect(new Fight(dice).run(party, [statue], cautious, new Stats(), (l) => (left ? after.push(l) : (left = l.includes("disengages"))))).toBe("fled");
  expect(after).toEqual([]);
});

test("monsters choose targets by Intelligence", () => {
  const dice = new Dice();
  dice.seed(15);
  // Two in front and two behind, against five shooters, so the party does not outnumber them and anyone can be reached.
  const party = [named("fighter-great", dice, { ac: 16 }), named("paladin-shield", dice, { ac: 18 }), named("wizard-blaster", dice, { ac: 12 }), named("fighter-archer", dice, { ac: 11 })];
  const pack = (int: number) => Array.from({ length: 5 }, () => dummy({ int, finishes: false, melee: null, ranged: bite(true) }));
  const [f1, p1, w1, a1] = attacked(party, pack(1), dice);
  expect(w1! + a1!).toBe(0); // nearest: the front line
  expect(f1! > 0 && p1! > 0).toBe(true);
  expect(attacked(party, pack(7), dice)).toEqual([0, 0, 0, 2000]); // lowest AC
  expect(attacked(party, pack(12), dice)[2]).toBeGreaterThan(1900); // the caster
});

test("a party that outnumbers the monsters picks who takes the melee attacks", () => {
  const dice = new Dice();
  dice.seed(16);
  const party = [named("fighter-great", dice, { ac: 13 }), named("paladin-shield", dice, { ac: 19 }), named("wizard-blaster", dice, {}), named("fighter-archer", dice, {})];
  const m = dummy({ int: 12, finishes: false, melee: bite(), ranged: null });
  expect(attacked(party, [m, m, m], dice)).toEqual([0, 1200, 0, 0]);
  const five = attacked(party, [m, m, m, m, m], dice);
  expect(five[2]! + five[3]!).toBe(0); // outnumbered, but there is room for six at the front line (David)
  const eight = attacked(party, Array.from({ length: 8 }, () => m), dice);
  expect(eight[2]! + eight[3]!).toBeGreaterThan(0); // the rest get past it
});

test("only the monsters described that way finish off the fallen", () => {
  expect(MONSTERS.filter((m) => m.finishes)).toHaveLength(24);
  const dice = new Dice();
  dice.seed(17);
  const run = (finishes: boolean) => {
    const s = new Stats();
    const fight = new Fight(dice, false);
    const claws = { ranged: false, average: 8, attacks: [{ count: 2, name: "claw", hit: 9, ranged: false, dice: [[1, 1]], flat: 0 }] };
    for (let i = 0; i < 300; i++) {
      const party = four(dice);
      for (const c of party) Object.assign(c, { maxHp: 20, hp: 5 });
      fight.run(party, Array.from({ length: 5 }, () => dummy({ ac: 14, hp: 30, finishes, melee: claws, ranged: null })), cautious, s, null);
    }
    return s.finishedOff;
  };
  expect(run(false)).toBe(0);
  expect(run(true)).toBeGreaterThan(50);
});

test("surprise gives one bonus round, then initiative counts as usual", () => {
  const dice = new Dice();
  dice.seed(18);
  const fight = new Fight(dice);
  const m = dummy({ ac: 5, hp: 900, melee: bite(), ranged: null });
  const seen = new Set<string>();
  for (let i = 0; i < 600; i++) {
    const c = named("fighter-great", dice, {});
    let first = "";
    let order = "";
    fight.run([c], [m], cautious, new Stats(), (l) => {
      const act = /^  The (party|monsters) .*?then the (party|monsters) act first/.exec(l);
      if (act) first = act[2]![0]!;
      if (/^    Great Weapon Fighter (hits|misses)/.test(l)) order += "p";
      else if (/^    Goblin 1 (hits|misses)/.test(l)) order += "m";
    });
    if (!first) continue;
    const bonus = fight.ambush ? "p" : "m";
    const other = first === "p" ? "m" : "p";
    expect(order.slice(0, 5)).toBe(bonus + first + other + first + other);
    seen.add(bonus + first);
  }
  expect(seen.size).toBe(4);
});
