import { expect, test } from "vitest";
import { C, HEXES, KITS, NOT_CAST, PLAIN, abilityId, counted, covered, type Loaded } from "../src/abilities";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { afflict, check, clear, save } from "../src/conditions";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

const cautious = STYLES[0]!;
const by = (name: string) => MONSTERS.find((m) => m.name === name)!;
/** A Human with the given build, tough enough to watch for a long time. */
function hero(dice: Dice, id: string, over: Partial<Character> = {}): Character {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((b) => b.id === id)); while (!c.race.name.startsWith("Human"));
  return Object.assign(c, { hp: 1e6, maxHp: 1e6 }, over);
}
const near = (got: number, want: number, off = 0.015) => expect(Math.abs(got - want), `${got} against ${want}`).toBeLessThan(off);
const idle = (over: Partial<Monster>): Monster => ({ ...by("Goblin"), ac: 99, hp: 1e6, melee: null, ranged: null, ...over });

test("every monster ability is modelled or has a reason", () => {
  for (const m of MONSTERS) for (const a of m.abilities) expect(covered(m.name, a), `${m.name}: ${a}`).not.toBeNull();
  for (const [name, kit] of Object.entries(KITS)) {
    const names = new Set(by(name).abilities.map((a) => a.replace(/ \(.*/, "")));
    // The Legendary Knight's is in its attack line.
    for (const k of Object.keys(kit)) if (k !== "Above half HP") expect(names, `${name}: ${k}`).toContain(k);
  }
});

test("every spell on a monster's list is known, and every rider names one of its attacks", () => {
  const unused: string[] = [];
  for (const m of MONSTERS) {
    for (const g of m.kit.magic) for (const s of g.spells) expect(s in HEXES || spellByName.has(s) || s in NOT_CAST, `${m.name}: ${s}`).toBe(true);
    const attacks = new Set([m.melee, m.ranged, m.meleeToo, m.rangedToo].flatMap((o) => o?.attacks.map((a) => a.name) ?? []));
    for (const r of m.kit.hit) if (!attacks.has(r.on.replace("#1", ""))) unused.push(`${m.name}: ${r.on}`);
  }
  // It bites or slams; the bite does more.
  expect(unused).toEqual(["Mimic: pseudopod"]);
});

test("saves use the class target, the bonus and the penalty", () => {
  const dice = new Dice();
  dice.seed(1);
  const c = hero(dice, "fighter-great");
  c.saves.death = { base: 14, bonus: 2 };
  const n = 40000;
  const rate = (mod: number, x = {}) => { let ok = 0; for (let i = 0; i < n; i++) if (save(c, "death", mod, x, dice) >= 0) ok++; return ok / n; };
  near(rate(0), 9 / 20);
  near(rate(-3), 6 / 20);
  near(rate(0, { edge: "all" }), 1 - (11 / 20) ** 2);
  c.ward = { poison: 2 };
  near(rate(0, { tag: "poison" }), 11 / 20);
});

test("Strength checks roll under the score, and the helpless fail them", () => {
  const dice = new Dice();
  dice.seed(2);
  const c = hero(dice, "fighter-great");
  c.scores.STR = 16;
  const n = 40000;
  const rate = () => { let ok = 0; for (let i = 0; i < n; i++) if (check(c, "STR", dice)) ok++; return ok / n; };
  near(rate(), 15 / 20);
  afflict(c, { state: C.POISONED }, null, 0, 0, undefined, dice);
  near(rate(), (15 / 20) ** 2);
  clear(c);
  afflict(c, { state: C.PARALYZED }, null, 0, 0, undefined, dice);
  expect(rate()).toBe(0);
});

test("a ghoul's paralysis lasts as long as the saves say, and never takes an elf", () => {
  const dice = new Dice();
  dice.seed(3);
  const c = hero(dice, "fighter-great");
  c.saves.death = { base: 11, bonus: 0 };
  const stats = new Stats();
  const kit: Loaded = by("Ghoul").kit;
  const claw = { count: 1, name: "claw", hit: 1000, ranged: false, dice: [], flat: 1 };
  const ghoul = idle({ kit, melee: { ranged: false, average: 1, attacks: [claw] } });
  const id = abilityId("Ghoul", "Paralyzing Claw");
  const fight = new Fight(dice, false);
  for (let i = 0; i < 40; i++) fight.run([c], [ghoul], cautious, stats, null);
  near(stats.trick.failed[id]! / stats.trick.tries[id]!, 0.5, 0.02);
  // Hit every round while free. A failed save costs the next turns until one is made at the end of a turn:
  // lost turns follow a coin toss, two on average, so half to two thirds of all turns are lost.
  expect(stats.trick.turns[id]!).toBeGreaterThan(stats.trick.failed[id]! * 0.8);
  const elf = hero(dice, "fighter-great", { elf: true });
  const other = new Stats();
  fight.run([elf], [ghoul], cautious, other, null);
  expect([other.trick.tries[id], other.trick.turns[id]]).toEqual([0, 0]);
});

test("a hit against someone paralyzed is a critical", () => {
  const dice = new Dice();
  dice.seed(4);
  const c = hero(dice, "fighter-great");
  c.saves.death = { base: 99, bonus: 0 };
  c.ac = 1;
  const stats = new Stats();
  const m = idle({ kit: by("Ghoul").kit, melee: { ranged: false, average: 1, attacks: [{ count: 1, name: "claw", hit: 0, ranged: false, dice: [[1, 1]], flat: 0 }] } });
  const fight = new Fight(dice, false);
  fight.run([c], [m], cautious, stats, null);
  // One hit to paralyze for ten turns, then two points a hit, unless both dice of the advantage show 1.
  const id = m.id;
  near(stats.monster.damage[id]! / 499, 2 - 1 / 11, 0.05);
});

test("a gaze or a cockatrice's bite turns a character to stone, and only Greater Restoration brings it back", () => {
  const dice = new Dice();
  dice.seed(5);
  const c = hero(dice, "fighter-great", { hp: 30, maxHp: 30 });
  c.saves.petri = { base: 99, bonus: 0 };
  const stats = new Stats();
  const fight = new Fight(dice);
  const m = idle({ kit: by("Cockatrice").kit, melee: { ranged: false, average: 1, attacks: [{ count: 1, name: "bite", hit: 1000, ranged: false, dice: [], flat: 1 }] } });
  expect(fight.run([c], [m], cautious, stats, null)).toBe("lost");
  expect([c.stone, c.dead, c.dying, stats.stoned]).toEqual([true, false, false, 1]);
  const druid = hero(dice, "druid-caster", { level: 9, ready: [spellByName.get("Greater Restoration")!], slots: [0, 0, 0, 0, 1] });
  fight.gold = 100;
  fight.run([druid, c], [idle({ kit: PLAIN, hp: 100000 })], cautious, stats, null);
  expect([c.stone, c.hp, fight.gold, druid.slots[4]]).toEqual([false, 29, 0, 0]);
});

test("someone swallowed cannot be attacked or left behind, and gets out by hurting it enough", () => {
  const dice = new Dice();
  dice.seed(6);
  const c = hero(dice, "fighter-great");
  c.main.hit = 1000;
  c.main.bonus = 28;
  const stats = new Stats();
  const log: string[] = [];
  const fight = new Fight(dice);
  fight.run([c], [idle({ kit: by("Remorhaz").kit, ac: 10, hp: 1500, melee: { ranged: false, average: 1, attacks: [{ count: 1, name: "bite", hit: 1000, ranged: false, dice: [], flat: 1 }] } })], cautious, stats, (l) => log.push(l));
  expect(log.some((l) => l.includes("is spat out"))).toBe(true);
  const id = abilityId("Remorhaz", "Swallow");
  expect(stats.trick.damage[id]!).toBeGreaterThan(0);
});

test("legendary actions come after the party's turn, as many as the monster has", () => {
  const dice = new Dice();
  dice.seed(7);
  const c = hero(dice, "fighter-great");
  c.main.hit = -99;
  const stats = new Stats();
  const m = { ...by("Fire Giant Warmaster"), hp: 1e6 };
  const fight = new Fight(dice, false);
  fight.run([c], [m], cautious, stats, null);
  const used = stats.trick.uses[abilityId(m.name, "Legendary Actions")]!;
  // Two a round for 500 rounds, less a round if the party was surprised.
  expect(used).toBeGreaterThanOrEqual(998);
  expect(used).toBeLessThanOrEqual(1000);
});

test("a troll gets up again unless it was burnt, and a hydra dies with its last head", () => {
  const dice = new Dice();
  dice.seed(8);
  const stats = new Stats();
  const fight = new Fight(dice, false);
  const c = hero(dice, "fighter-great");
  c.main.hit = 1000;
  c.main.bonus = 5;
  const log: string[] = [];
  fight.run([c], [{ ...by("Troll"), ac: 1 }, idle({ hp: 60, ac: 1 })], cautious, stats, (l) => log.push(l));
  expect(stats.trick.uses[abilityId("Troll", "Regeneration")]!).toBeGreaterThan(0);
  c.main.bonus = 60;
  c.attacks = 1;
  log.length = 0;
  fight.run([c], [{ ...by("Hydra"), ac: 1, hp: 1e5 }], cautious, stats, (l) => log.push(l));
  expect(log.some((l) => l.includes("loses a head: 8 left"))).toBe(true);
  expect(log.some((l) => l.includes("grows 1 head:"))).toBe(true);
});

test("Strength drained by a shadow comes back with a rest, and at 0 it kills and makes another", () => {
  const dice = new Dice();
  dice.seed(9);
  const c = hero(dice, "fighter-great");
  const stats = new Stats();
  const log: string[] = [];
  const m = idle({ name: "Shadow", kit: by("Shadow").kit, melee: { ranged: false, average: 1, attacks: [{ count: 1, name: "touch", hit: 1000, ranged: false, dice: [], flat: 1 }] } });
  expect(new Fight(dice).run([c], [m], cautious, stats, (l) => log.push(l))).toBe("lost");
  expect([c.dead, c.scores.STR <= 0]).toEqual([true, true]);
  expect(log.some((l) => l.includes("Shadow 2 appears"))).toBe(true);
});

test("a death knight turns a spell back when it saves by 5 or more", () => {
  const dice = new Dice();
  dice.seed(12);
  const stats = new Stats();
  const m = idle({ name: "Death Knight", kit: { ...PLAIN, reflects: true, owner: by("Death Knight").kit.owner }, saves: { death: 6, petri: 6, blast: 6, spell: 6, item: 6 }, magic: {} });
  const id = spellByName.get("Blight")!;
  const s = SPELLS[id]!;
  expect([s.area, s.picks <= 1, s.save !== null]).toEqual([false, true, true]);
  let cast = 0;
  for (let i = 0; i < 400; i++) {
    const c = hero(dice, "druid-caster", { level: 9, ready: [id], slots: [0, 0, 0, 1], potency: 0 });
    new Fight(dice, false).run([c], [m], cautious, stats, null);
    cast += 1 - c.slots[3]!;
  }
  // Saves on 6 or more, turns the spell back on 11 or more.
  near(stats.trick.uses[abilityId("Death Knight", "Reflect Spell")]! / cast, 0.5, 0.08);
});

test("monsters cast from their slots until they run out", () => {
  const dice = new Dice();
  dice.seed(10);
  const party = [hero(dice, "fighter-great"), hero(dice, "fighter-great")];
  for (const c of party) c.main.hit = -99;
  const stats = new Stats();
  const m = { ...by("Archmage"), hp: 1e6, ac: 99 };
  new Fight(dice, false).run(party, [m], cautious, stats, null);
  const at = (n: string) => stats.trick.uses[abilityId("Archmage", "Spells")]! && n;
  expect(at("x")).toBe("x");
  // Cone of Cold and Chain Lightning only: two 5th level slots and one 6th.
  expect(stats.trick.uses[abilityId("Archmage", "Spells")]).toBe(3);
});

test("an Assassin backstabs when the party is surprised", () => {
  const dice = new Dice();
  dice.seed(1);
  const run = new Campaign(new Stats(), { startLevel: 12 });
  let surprised = 0;
  const stats = new Stats();
  for (let i = 0; i < 200; i++) {
    run.run(i, STYLES[i % 2]!);
    if (run.party.length < 4) continue;
    // Three fights for each party, so that enough of them begin with a surprise.
    for (let again = 0; again < 3; again++) {
      for (const c of run.party) {
        c.hp = c.maxHp = 300;
        c.dead = c.stone = c.dying = false;
        c.ac = 10;
      }
      const fight = new Fight(dice, true);
      fight.run(run.party, [by("Assassin")], STYLES[1]!, stats, null);
      if (fight.surprised && String(fight.surprised) !== "none") surprised++;
    }
  }
  expect(surprised).toBeGreaterThan(15);
  expect(stats.trick.uses[abilityId("Assassin", "Backstab")]).toBeGreaterThan(15);
});

test("every ability that is modelled comes up, and long campaigns leave nobody in an impossible state", () => {
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(11);
  // Rust and acid need ordinary gear, and hurting some monsters needs magic weapons: half the rounds each.
  const plain = new Campaign(new Stats(), { startLevel: 12, noItems: true });
  const magic = new Campaign(new Stats(), { startLevel: 12 });
  const rounds = (from: number, to: number, monsters: Monster[]) => {
  for (let round = from; round < to; round++)
    for (const m of monsters) {
      const level = round % 4 < 2 ? plain : magic;
      level.run(round * 1000 + m.id, STYLES[round % 2]!);
      if (level.party.length < 4) continue;
      for (const c of level.party) {
        c.maxHp = 300;
        // Some fights begin with everyone nearly down, for what monsters do to the fallen.
        c.hp = round % 5 === 0 ? 20 : 300;
        c.dead = c.stone = c.dying = false;
        c.ac = 10;
        c.main.hit = 0;
      }
      const fight = new Fight(dice, round % 3 > 0);
      const end = fight.run(level.party, round % 2 ? [round % 4 === 1 ? m : { ...m, hp: Math.min(m.hp, 40) }] : [m, { ...m }, by("Bandit"), by("Goblin"), by("Hill Giant")], STYLES[round % 2]!, stats, null);
      if (end !== "lost") fight.aftermath(level.party, stats, null);
      if (end !== "lost") for (const c of level.party) {
        expect(c.state === 0 && c.ails.length === 0, `${m.name}: ${c.state}`).toBe(true);
        expect(Number.isFinite(c.hp) && c.hp <= c.maxHp, m.name).toBe(true);
        expect(c.stone && c.dead).toBe(false);
      }
    }
  };
  rounds(0, 32, MONSTERS);
  const unused = () => MONSTERS.flatMap((m) => Object.entries(KITS[m.name] ?? {}).filter(([k]) => counted(m.name, k) && stats.trick.uses[abilityId(m.name, k)] === 0).map(([k]) => `${m.name}: ${k}`));
  // Too rare to count on here. The Balor's Sword needs a critical hit, and Create Specter needs a wraith to kill someone while the others fight on: both have a test below, as does the Thief's Backstab, which needs surprise, and the Goblin Boss's Opportunist, which needs advantage and comes up in about 1 fight in 16. The Barbed Devil throws flame only when a control spell keeps it from reaching anyone: its claws and tail are better.
  const rare = ["Death Knight: Reflect Spell", "Carrion Ghast: Feast", "Goblin Boss: Redirect Attack", "Goblin Boss: Opportunist", "Spirit Naga: Poison", "Drow House Captain: Sleep Dart", "Drow Priestess: Sleep Dart", "Will-o'-Wisp: Consume Life", "Stirge: Blood Drain", "Gnoll: Rampage", "Assassin: Backstab", "Barbed Devil: Hurl Flame", "Balor: Balor's Sword", "Wraith: Create Specter", "Thief: Backstab"];
  // Only slashing weapons split them, which do them no damage, so characters switch to something blunt.
  rare.push("Ochre Jelly: Split", "Black Pudding: Split");
  const quiet = () => unused().filter((x) => !rare.includes(x));
  // Some abilities come up in only one fight in twenty or so: those monsters fight on, so that luck does not decide.
  for (let from = 32; from < 232 && quiet().length; from += 40) rounds(from, from + 40, MONSTERS.filter((m) => quiet().some((x) => x.startsWith(`${m.name}: `))));
  expect(quiet()).toEqual([]);
  expect(SPELLS.length).toBeGreaterThan(0);
}, 240_000);

test("a goblin boss makes the most of advantage", () => {
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(14);
  const level = new Campaign(new Stats(), { startLevel: 12, noItems: true });
  let fights = 0;
  for (let i = 0; fights < 200; i++) {
    level.run(i * 7, STYLES[i % 2]!);
    if (level.party.length < 4) continue;
    fights++;
    for (const c of level.party) {
      c.maxHp = c.hp = 300;
      c.dead = c.stone = c.dying = false;
      c.ac = 10;
      c.main.hit = 0;
    }
    new Fight(dice, i % 3 > 0).run(level.party, [by("Goblin Boss"), { ...by("Goblin Boss") }], STYLES[i % 2]!, stats, null);
  }
  expect(stats.trick.uses[abilityId("Goblin Boss", "Opportunist")]).toBeGreaterThan(5);
}, 60_000);

test("a thief backstabs a surprised party", () => {
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(5);
  const c = hero(dice, "fighter-great", { ac: 10, attacks: 0 });
  for (let i = 0; i < 40; i++) new Fight(dice, false).run([c], [{ ...by("Thief"), hp: 1e6 }], cautious, stats, null);
  expect(stats.trick.uses[abilityId("Thief", "Backstab")]).toBeGreaterThan(0);
});

test("the Balor's sword can kill outright on a critical hit", () => {
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(3);
  const run = new Campaign(new Stats(), { startLevel: 12, noItems: true });
  for (let i = 0; run.party.length < 4; i++) run.run(i, cautious);
  for (let i = 0; i < 400; i++) {
    for (const c of run.party) Object.assign(c, { maxHp: 300, hp: 300, dead: false, stone: false, dying: false });
    new Fight(dice, false).run(run.party, [by("Balor")], cautious, stats, null);
    for (const c of run.party) Object.assign(c, { state: 0, ails: [] });
  }
  expect(stats.trick.uses[abilityId("Balor", "Balor's Sword")]).toBeGreaterThan(0);
});

test("a wraith makes a specter of someone it kills", () => {
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(4);
  const run = new Campaign(new Stats(), { startLevel: 12, noItems: true });
  const made = () => stats.trick.uses[abilityId("Wraith", "Create Specter")]!;
  // When a party runs away, the next one takes over.
  for (let seed = 0; seed < 40 && !made(); seed++) {
    run.run(seed, cautious);
    if (run.party.length < 4) continue;
    for (let i = 0; i < 400; i++) {
      for (const c of run.party) Object.assign(c, { maxHp: 20, hp: 20, dead: false, stone: false, dying: false });
      if (new Fight(dice, false).run(run.party, [by("Wraith")], cautious, stats, null) === "fled") break;
      for (const c of run.party) Object.assign(c, { state: 0, ails: [] });
    }
  }
  expect(made()).toBeGreaterThan(0);
});

test("curses are lifted by any class that has Remove Curse", () => {
  const stats = new Stats();
  for (const [id, lifts] of [["wizard-blaster", true], ["bard-caster", true], ["cleric-war", true], ["druid-caster", false], ["fighter-great", false]] as const) {
    const run = new Campaign(stats, { startLevel: 5, party: [id, id, id, id].map((x) => BUILDS.findIndex((b) => b.id === x)) });
    run.run(1, cautious);
    const dice = new Dice();
    dice.seed(13);
    const c = hero(dice, id, { hp: 1000, maxHp: 1000, cursed: true, slots: [0, 0, 1] });
    run.party = [c];
    (run as unknown as { sicken(): void }).sicken();
    expect([id, c.cursed, c.maxHp === 1000]).toEqual([id, !lifts, lifts]);
  }
});

test("the party stays until whoever is held is free, and carries out the petrified (David)", () => {
  const dice = new Dice();
  dice.seed(21);
  const run = (down: boolean, STR: number) => {
    const stats = new Stats();
    const fight = new Fight(dice);
    let ran = 0;
    let waited = 0;
    let rounds = 0;
    for (let i = 0; i < 60; i++) {
      // Half the party's hit points are gone, so it wants to run at once, and an owlbear is about to catch someone.
      const party = Array.from({ length: 4 }, () => hero(dice, "fighter-great", { hp: 4000, maxHp: 1e4 }));
      for (const c of party) { c.main.hit = -99; c.scores.STR = STR; }
      party[3]!.stone = true;
      party[3]!.hp = 0;
      if (down) Object.assign(party[2]!, { hp: 0, dying: false, stable: true });
      const lines: string[] = [];
      if (fight.run(party, [{ ...by("Owlbear"), hp: 1e6 }], cautious, stats, (l) => lines.push(l)) === "fled") ran++;
      if (lines.some((l) => l.includes("The party stays with"))) waited++;
      rounds += fight.rounds;
      expect(party[3]!.dead).toBe(false);
      for (const c of fight.left) expect(c.dead).toBe(true);
    }
    return { ran, waited, rounds, left: stats.leftBehind };
  };
  const weak = run(false, 6);
  expect(weak).toMatchObject({ ran: 60, left: 0 });
  expect(weak.waited).toBeGreaterThan(5);
  // The strong get free sooner.
  expect(run(false, 18).rounds).toBeLessThan(weak.rounds);
  // With someone down as well, the party goes, and whoever is still held is lost.
  expect(run(true, 3).left).toBeGreaterThan(0);
});

test("a Giant Spider's web is cut by whoever is in it, or by an ally, and nobody is lost to it", () => {
  const dice = new Dice();
  dice.seed(23);
  const spider = by("Giant Spider");
  const fight = new Fight(dice);
  const stats = new Stats();
  let webbed = 0;
  let allies = 0;
  for (let i = 0; i < 200; i++) {
    // The party wants to run from the first round.
    const party = Array.from({ length: 4 }, () => hero(dice, "fighter-great", { hp: 4000, maxHp: 1e4 }));
    party.forEach((c) => c.saves.blast = { base: 20, bonus: -20 });
    const lines: string[] = [];
    fight.run(party, [{ ...spider, hp: 1e6 }], cautious, stats, (l) => lines.push(l));
    if (lines.some((l) => /restrained/.test(l))) webbed++;
    if (lines.some((l) => / gets .* out$/.test(l))) allies++;
  }
  expect(webbed).toBeGreaterThan(20);
  expect(allies).toBeGreaterThan(0);
  expect(stats.leftBehind).toBe(0);
});

test("an ally pulls someone out of a Gelatinous Cube and takes the acid", () => {
  const dice = new Dice();
  dice.seed(24);
  const fight = new Fight(dice);
  let out = 0;
  for (let i = 0; i < 100; i++) {
    const party = Array.from({ length: 4 }, () => hero(dice, "fighter-great", { hp: 4000, maxHp: 1e4 }));
    party.forEach((c) => { c.scores.STR = 5; c.saves.death = { base: 20, bonus: -20 }; });
    party[0]!.scores.STR = 19;
    fight.run(party, [{ ...by("Gelatinous Cube"), hp: 1e6 }], cautious, new Stats(), (l) => { if (l.includes(`${party[0]!.build.name} gets`)) out++; });
  }
  expect(out).toBeGreaterThan(10);
});

test("getting out of a harmful hold costs the action (David)", () => {
  const dice = new Dice();
  dice.seed(22);
  const c = hero(dice, "fighter-great");
  c.scores.STR = 3;
  const stats = new Stats();
  const holder = { ...by("Owlbear"), ac: 1, hp: 1e6 };
  const fight = new Fight(dice, false);
  fight.run([c], [holder], cautious, stats, null);
  // Strength 3 rarely breaks the hug, so nearly every action goes on trying.
  const free = stats.build.damage[c.buildId]!;
  const plain = new Stats();
  fight.run([c], [{ ...holder, kit: PLAIN }], cautious, plain, null);
  expect(free).toBeLessThan(plain.build.damage[c.buildId]! / 2);
});

test("a blade splits an Ochre Jelly when there is nothing better to hand", () => {
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(21);
  const c = hero(dice, "fighter-great");
  expect(c.main.slashing).toBe(true);
  const jelly = by("Ochre Jelly");
  // With its immunity to slashing put aside, the blade is as good as a maul.
  for (let i = 0; i < 20; i++) new Fight(dice, false).run([c], [{ ...jelly, picky: false }], cautious, stats, null);
  expect(stats.trick.uses[abilityId("Ochre Jelly", "Split")]).toBeGreaterThan(0);
});

test("the same aura never stacks (David)", () => {
  const { kit } = by("Bodak");
  const only = { ...kit, auras: { "Aura of Annihilation": kit.auras["Aura of Annihilation"]! } };
  const id = abilityId("Bodak", "Aura of Annihilation");
  const felt = (n: number) => {
    const dice = new Dice();
    dice.seed(21);
    const stats = new Stats();
    new Fight(dice, false).run([hero(dice, "fighter-great")], Array.from({ length: n }, () => idle({ kit: only })), cautious, stats, null);
    return stats.trick.uses[id]!;
  };
  expect(felt(1)).toBeGreaterThan(400);
  expect(Math.abs(felt(3) - felt(1))).toBeLessThanOrEqual(1);

  // Three warlords: each has one 1d6 from the others, and none from itself alone.
  const bonus = (n: number) => {
    const dice = new Dice();
    dice.seed(22);
    const fight = new Fight(dice, false);
    fight.run([hero(dice, "fighter-great")], Array.from({ length: n }, () => ({ ...by("Hobgoblin Warlord"), ac: 99, hp: 1e6 })), cautious, new Stats(), null);
    const inside = fight as unknown as { foes: object[]; boost(f: object): number };
    return [...new Set(Array.from({ length: 300 * n }, (_, i) => inside.boost(inside.foes[i % n]!)))].sort();
  };
  expect(bonus(1)).toEqual([0]);
  expect(bonus(3)).toEqual([1, 2, 3, 4, 5, 6]);
});

test("the monsters David added on 2026-12-25", () => {
  const dice = new Dice();
  dice.seed(77);
  const fight = new Fight(dice, false);
  const make = (monsters: Monster[], over: Partial<Character> = {}, rounds = 1, id = "fighter-great") => {
    const stats = new Stats();
    const log: string[] = [];
    for (let i = 0; i < rounds; i++) fight.run([hero(dice, id, over)], monsters, cautious, stats, (x: string) => void log.push(x));
    return { stats, log };
  };
  const blow = (name: string, n = 1) => ({ ranged: false, average: 1, attacks: [{ count: n, name, hit: 1000, ranged: false, dice: [], flat: 1 }] });
  const used = (stats: Stats, m: string, a: string) => stats.trick.uses[abilityId(m, a)]!;

  // Three smites a fight, one a turn, 6d8 each.
  for (const [m, a] of [["Blackguard", "Unholy Smite"], ["Grand Templar", "Holy Smite"]] as const) {
    const { stats } = make([idle({ kit: { ...by(m).kit, magic: [], touch: undefined, hit: [] }, melee: blow("melee weapon", 3) })], { ac: 1 }, 200);
    expect(used(stats, m, a)).toBe(600);
    near(stats.trick.damage[abilityId(m, a)]! / 600, 27 * 1.05, 1.2);
  }
  // The aura takes one from every save, once, and only in the fight.
  const c = hero(dice, "fighter-great");
  c.saves.death = { base: 11, bonus: 0 };
  const rate = () => { let ok = 0; for (let i = 0; i < 40000; i++) if (save(c, "death", 0, {}, dice) >= 0) ok++; return ok / 40000; };
  const f = { hp: 1, held: null, state: 0, kit: by("Blackguard").kit } as never;
  c.gloom = [f, f];
  near(rate(), 9 / 20);
  fight.run([c], [by("Blackguard"), by("Blackguard")], cautious, new Stats(), null);
  expect(c.gloom).toEqual([]);

  // Each skriaxit in the storm hurts everyone for 2d8 a turn, but the storm strips magic once.
  const still = idle({ kit: by("Skriaxit").kit });
  const [one, two] = [1, 2].map((n) => make(Array.from({ length: n }, () => still), {}, 4).stats);
  near(two!.trick.damage[abilityId("Skriaxit", "Sandstorm")]! / one!.trick.damage[abilityId("Skriaxit", "Sandstorm")]!, 2, 0.1);
  near(used(two!, "Skriaxit", "Strips Magic") / used(one!, "Skriaxit", "Strips Magic"), 1, 0.05);

  // Reactions: the captain hides behind an ally, the champion steps in front of one, each once a round.
  const captain = make([idle({ name: "Captain", ac: 1, kit: by("Drow House Captain").kit }), idle({ name: "Slave" })], {}, 3);
  // After that the fighter goes on hitting whoever is hurt already, so it comes up once a fight here.
  expect(used(captain.stats, "Drow House Captain", "Living Shield")).toBeGreaterThanOrEqual(3);
  for (const round of captain.log.join("\n").split("  Round ")) expect(round.split("in the way").length).toBeLessThanOrEqual(2);
  expect(captain.log.some((x) => x.includes("Captain 1 puts Slave 2 in the way"))).toBe(true);
  const lord = idle({ name: "Lord", ac: 1, danger: 1000, melee: blow("fist", 9) });
  const champion = make([idle({ name: "Champion", kit: by("Champion").kit }), lord], {}, 3);
  expect(champion.log.some((x) => x.includes("Champion 1 steps in front of Lord 2"))).toBe(true);
  expect(champion.log.some((x) => x.includes("steps in front of Champion"))).toBe(false);

  // A shield wall is +2 for others beside it, once.
  const [wall, giant] = [by("Fire Giant Dreadnought"), by("Fire Giant")];
  const probe = new Fight(dice, false) as unknown as { n: number; foes: never[]; enter(f: never, m: Monster, i: number): void; acOf(f: never): number };
  [wall, wall, giant].forEach((m, i) => probe.enter(probe.foes[i]!, m, i));
  probe.n = 3;
  expect([probe.acOf(probe.foes[0]!), probe.acOf(probe.foes[2]!)]).toEqual([wall.ac, giant.ac + 2]);

  // An enslaved character stands by until the aboleth is dead.
  const slave = make([idle({ kit: by("Aboleth").kit, melee: blow("tentacle") })], { saves: { ...c.saves, spell: { base: 99, bonus: 0 } } } as never);
  expect(used(slave.stats, "Aboleth", "Enslave")).toBe(1);
  expect(used(slave.stats, "Aboleth", "Legendary Actions")).toBeGreaterThan(300);
  expect(slave.stats.trick.turns[abilityId("Aboleth", "Enslave")]!).toBeGreaterThan(400);
  // The Champion's extra 2d8 is not in its attack line twice.
  expect(by("Champion").melee!.attacks[0]!.dice).toEqual([[2, 8]]);
});
