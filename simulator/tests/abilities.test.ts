import { expect, test } from "vitest";
import { C, HEXES, KITS, NOT_CAST, PLAIN, abilityId, covered, type Loaded } from "../src/abilities";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { afflict, check, clear, save } from "../src/conditions";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { prepareUsual } from "../src/spellbook";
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

test("a Druid prepares Greater Restoration for a statue at the long rest, and otherwise town cures it for 500 gp", () => {
  const go = (id: string, level: number, gold: number) => {
    const dice = new Dice();
    dice.seed(7);
    const run = new Campaign(new Stats(), {});
    run.run(1, cautious);
    const inside = run as unknown as { gold: number; bodies: Character[]; raiseBodies(): void };
    const caster = hero(dice, id, { level, castLevel: level, prepared: ["Barkskin"], ready: [spellByName.get("Barkskin")!], slots: [0, 0, 0, 0, 1] });
    const statue = hero(dice, "fighter-great", { stone: true, hp: 0, maxHp: 30, stoneHp: 12 });
    run.party = [caster];
    inside.gold = gold;
    inside.bodies = [statue];
    inside.raiseBodies();
    return { back: run.party.includes(statue) && !statue.stone && statue.hp === 30, left: inside.gold, caster };
  };
  const druid = go("druid-caster", 9, 499);
  expect([druid.back, druid.left, druid.caster.slots[4], druid.caster.prepared.includes("Greater Restoration")]).toEqual([true, 399, 0, true]);
  prepareUsual(druid.caster);
  expect(druid.caster.prepared).toEqual(["Barkskin"]);
  expect(druid.caster.ready).toEqual([spellByName.get("Barkskin")!]);
  // Clerics and Paladins have it on their lists too. A Wizard has a spellbook, and a Druid of level 5 no slot of that level.
  expect(go("cleric-healer", 9, 499).back).toBe(true);
  for (const id of ["wizard-blaster", "druid-caster"]) {
    const [rich, poor] = [500, 499].map((g) => go(id, id === "druid-caster" ? 5 : 9, g));
    expect([rich!.back, rich!.left, poor!.back, poor!.left]).toEqual([true, 0, false, 499]);
  }
});

test("a friend shakes someone out of a Harpy's song: a new save with advantage and +4, and then the flock's songs do nothing", () => {
  const dice = new Dice();
  dice.seed(3);
  const src = abilityId("Harpy", "Luring Song");
  let free = 0;
  const n = 4000;
  for (let i = 0; i < n; i++) {
    const [a, b] = [hero(dice, "fighter-great"), hero(dice, "fighter-great")];
    b.saves.spell = { base: 15 + b.bonuses.mindSpellSave + (b.ward.charm ?? 0) + (b.charm.charm ?? 0), bonus: 0 };
    const fight = new Fight(dice);
    const inside = fight as unknown as { tendSleepers(p: Character[]): void; shake(c: Character, p: Character[]): boolean };
    afflict(b, { state: C.SONG, urge: "spell" }, null, src, 4, "charm", dice);
    inside.tendSleepers([a, b]);
    expect(inside.shake(a, [a, b])).toBe(true);
    if (b.state & C.SONG) continue;
    free++;
    expect(b.immune).toContain(src);
  }
  // 11 or more on the better of two dice.
  near(free / n, 0.75, 0.03);
});

test("someone a Mummy or a Mummy Lord drops is dying, and the curse is a death save (David)", () => {
  expect(by("Mummy").kit.hit.map((h) => h.effect.save)).toEqual(["death"]);
  expect(by("Mummy Lord").kit.hit.map((h) => h.effect.save)).toEqual(["death"]);
  for (const name of ["Mummy", "Mummy Lord"]) {
    const dice = new Dice();
    dice.seed(4);
    const c = hero(dice, "fighter-great", { hp: 30, maxHp: 1000 });
    const m = by(name);
    const lines: string[] = [];
    new Fight(dice, false).run([c], [{ ...m, ac: 99, hp: 1e6, kit: { ...PLAIN, hit: m.kit.hit, owner: m.kit.owner } as Loaded, melee: { ...m.melee!, attacks: m.melee!.attacks.map((a) => ({ ...a, hit: 1000 })) } }], cautious, new Stats(), (l) => lines.push(l));
    const fell = lines.findIndex((l) => l.endsWith(" falls"));
    expect(fell, name).toBeGreaterThan(0);
    expect(lines[fell + 1]?.endsWith(" DIES") ?? false, name).toBe(false);
  }
});

test("an Owlbear that hugs someone only uses its beak", () => {
  const dice = new Dice();
  dice.seed(11);
  const c = hero(dice, "fighter-great");
  c.scores.STR = 1;
  const lines: string[] = [];
  const bear = by("Owlbear");
  new Fight(dice).run([c], [{ ...bear, ac: 99, hp: 1e6, melee: { ...bear.melee!, attacks: bear.melee!.attacks.map((a) => ({ ...a, hit: 1000 })) } }], cautious, new Stats(), (l) => lines.push(l));
  const at = lines.findIndex((l) => /held/.test(l));
  expect(at).toBeGreaterThan(0);
  const after = lines.slice(at + 1).filter((l) => l.includes("Owlbear"));
  expect(after.some((l) => l.includes("beak"))).toBe(true);
  expect(after.filter((l) => l.includes("claw"))).toEqual([]);
});

test("whoever saves against a stun dart is safe from the others only until its next turn", () => {
  const dice = new Dice();
  dice.seed(2);
  const m = idle({ name: "Svirfneblin", kit: by("Svirfneblin").kit, abilities: by("Svirfneblin").abilities });
  let again = 0;
  for (let i = 0; i < 300; i++) {
    const c = hero(dice, "fighter-great");
    c.saves.death = { base: 15, bonus: 0 };
    let safe = false;
    let saved = false;
    new Fight(dice).run([c], [m, m, m, m], cautious, new Stats(), (l) => {
      if (/^ *Round|^ *-+ *Round/i.test(l)) safe = false;
      if (!l.includes("a death save")) return;
      expect(safe, l).toBe(false);
      if (saved) again++;
      if (l.includes("makes")) safe = saved = true;
    });
  }
  expect(again).toBeGreaterThan(0);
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

  // Each skriaxit in the storm hurts everyone for 1d8 a turn (David, 2026-12-26: it was 2d8), with one save for half, but the storm strips magic once.
  const still = idle({ kit: by("Skriaxit").kit });
  const [one, two] = [1, 2].map((n) => make(Array.from({ length: n }, () => still), {}, 4).stats);
  near(two!.trick.damage[abilityId("Skriaxit", "Sandstorm")]! / one!.trick.damage[abilityId("Skriaxit", "Sandstorm")]!, 2, 0.1);
  expect(by("Skriaxit").kit.auras.Sandstorm!.effect.dmg?.slice(0, 2)).toEqual([1, 8]);
  expect([by("Skriaxit").hp, by("Skriaxit").kit.auras.Sandstorm!.effect.save, by("Skriaxit").kit.auras.Sandstorm!.effect.half]).toEqual([256, "spell", true]);
  // Storms that touch are one storm: as many saves for two as for one.
  near(used(two!, "Skriaxit", "Sandstorm") / used(one!, "Skriaxit", "Sandstorm"), 1, 0.05);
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

  expect(by("Fire Giant Dreadnought").kit.charge!.dmg!.slice(0, 2)).toEqual([2, 8]); // It was 4d8 (David, 2026-12-26).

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
  // The Champion's extra 2d6 is not in its attack line too (3d6 and 2d6 are David's, 2026-12-26).
  expect(by("Champion").melee!.attacks[0]!.dice).toEqual([[3, 6]]);
});

// The monsters added on 2026-12-28.
/** One long fight against a monster that nobody can hurt and that always hits, unless told otherwise. */
function watch(name: string, party: Character[], over: Partial<Monster> = {}, seed = 21, look: () => void = () => {}): { lines: string[]; stats: Stats } {
  const dice = new Dice();
  dice.seed(seed);
  const m = by(name);
  const lines: string[] = [];
  const stats = new Stats();
  new Fight(dice, false).run(party, [{ ...m, ac: 99, hp: 1e6, melee: { ...m.melee!, attacks: m.melee!.attacks.map((a) => ({ ...a, hit: 1000 })) }, ...over }], cautious, stats, (l) => { lines.push(l); look(); });
  return { lines, stats };
}
const uses = (s: Stats, name: string, ability: string) => s.trick.uses[abilityId(name, ability)]!;
const harm = (s: Stats, name: string, ability: string) => s.trick.damage[abilityId(name, ability)]!;
const weakling = (over: Partial<Character> = {}, id = "fighter-great") => {
  const dice = new Dice();
  dice.seed(5);
  const c = hero(dice, id, over);
  c.scores.STR = 1;
  return c;
};

test("a Wretched Sorrowsworn latches on, drinks 1d4 a round and stops biting", () => {
  const { stats } = watch("Wretched Sorrowsworn", [weakling()]);
  const n = uses(stats, "Wretched Sorrowsworn", "Latch");
  expect(n).toBeGreaterThan(300);
  near(harm(stats, "Wretched Sorrowsworn", "Latch") / n, 2.5, 0.25);
});

test("a Lost Sorrowsworn holds one creature, and hurting it hurts them", () => {
  const c = weakling();
  let scared = 0;
  let held = 0;
  const { stats } = watch("Lost Sorrowsworn", [c], {}, 21, () => {
    if (c.state & C.HELD) held++;
    if (c.state & C.HELD && c.state & C.FRIGHTENED) scared++;
  });
  expect(uses(stats, "Lost Sorrowsworn", "Embrace")).toBeGreaterThan(0);
  expect(held).toBeGreaterThan(100);
  // It lapses as their turn ends and is back as its turn starts.
  expect(scared / held).toBeGreaterThan(0.7);
  const hurt = watch("Lost Sorrowsworn", [weakling(), weakling()], { ac: 1 });
  expect(harm(hurt.stats, "Lost Sorrowsworn", "Tightening Embrace")).toBeGreaterThan(0);
});

test("a Lonely Sorrowsworn drains whoever it stands next to", () => {
  const { stats } = watch("Lonely Sorrowsworn", [weakling()]);
  expect(uses(stats, "Lonely Sorrowsworn", "Will Drain")).toBeGreaterThan(100);
  expect(stats.trick.tries[abilityId("Lonely Sorrowsworn", "Harpoon")]!).toBeGreaterThan(0);
});

test("a Hungry Sorrowsworn's claws are busy with whoever it holds, and it bites each of them", () => {
  const name = "Hungry Sorrowsworn";
  // Nobody hits hard enough to matter, so count its attacks in a turn once both are held.
  const { lines, stats } = watch(name, [weakling(), weakling()]);
  expect(uses(stats, name, "Feed")).toBeGreaterThan(300);
  const last = lines.slice(Math.floor(lines.length / 2));
  const bites = last.filter((l) => l.includes(name) && l.includes("bite")).length;
  const claws = last.filter((l) => l.includes(name) && l.includes("claw")).length;
  expect(bites).toBeGreaterThan(claws * 3);
  // Nobody regained hit points but itself.
  expect(harm(stats, name, "Life Hunger")).toBe(0);
});

test("an Angry Sorrowsworn is only angry when it has been hurt, and strikes back once a round", () => {
  const name = "Angry Sorrowsworn";
  const calm = watch(name, [weakling()]);
  // Only a 20 hits it here.
  expect(uses(calm.stats, name, "Strike Back")).toBeLessThan(50);
  const cross = watch(name, [weakling(), weakling()], { ac: 1 });
  const rounds = cross.lines.filter((l) => /round \d+/i.test(l)).length;
  expect(uses(cross.stats, name, "Strike Back")).toBeGreaterThan(rounds * 0.8);
  expect(uses(cross.stats, name, "Strike Back")).toBeLessThanOrEqual(rounds + 1);
  expect(harm(cross.stats, name, "Rising Anger")).toBeGreaterThan(rounds * 15);
  expect(harm(calm.stats, name, "Rising Anger")).toBeLessThan(harm(cross.stats, name, "Rising Anger") / 5);
  expect(by(name).steady).toContain("fear");
});

test("only a single blow of 10 or more fire or acid damage keeps a Dire Troll down", () => {
  const dice = new Dice();
  dice.seed(6);
  const c = hero(dice, "fighter-great");
  const fight = new Fight(dice, false);
  const m = by("Dire Troll");
  fight.run([c], [m], cautious, new Stats(), null);
  const f = fight.foes[0]! as never as { hp: number; ashes: boolean; seared: boolean };
  const hit = (hp: number, dmg: number, type: string) => {
    Object.assign(f, { hp, ashes: false, seared: false });
    (fight as never as { hitFoe(c: Character, f: unknown, n: number, t: string, crit: boolean): number }).hitFoe(c, f, dmg, type, false);
    return [f.hp, f.ashes];
  };
  expect([hit(5, 9, "fire"), hit(5, 10, "fire"), hit(5, 12, "acid"), hit(5, 40, "weapon"), hit(5, 40, "cold"), hit(30, 12, "fire")]).toEqual([[0, false], [0, true], [0, true], [0, false], [0, false], [18, false]]);
  expect(by("Two-headed Troll").kit.regen).toMatchObject({ n: 15, rises: true });
  expect(by("Two-headed Troll").kit.regen!.burn).toBeUndefined();
});
