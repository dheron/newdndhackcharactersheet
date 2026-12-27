// Flying keeps whoever stands back out of reach of monsters on the ground, unless they are engaged in melee (David, 2026-12-27).
import { expect, test } from "vitest";
import { BUILDS, handOut, newCharacter, refresh, type Character } from "../src/character";
import { build, deviceByName } from "../src/devices";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { FLY, aloft, shelter } from "../src/protect";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

const id = (name: string) => spellByName.get(name)!;
const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
const claw = { ranged: false, average: 1, attacks: [{ count: 1, name: "claw", hit: 30, ranged: false, dice: [], flat: 1 }] };
const arrow = { ranged: true, average: 1, attacks: [{ count: 1, name: "arrow", hit: 30, ranged: true, dice: [], flat: 1 }] };
const goblin = (over: Partial<Monster> = {}): Monster => ({ ...MONSTERS.find((m) => m.name === "Goblin")!, melee: claw, ranged: null, hp: 1e6, ac: 99, fly: false, ...over });
function hero(dice: Dice, b: string, over: Partial<Character> = {}): Character {
  let c: Character;
  do c = newCharacter(dice, BUILDS.findIndex((x) => x.id === b)); while (c.race.name !== "Human");
  return Object.assign(c, { hp: 1e6, maxHp: 1e6, ready: [], front: false, attacks: 0 }, over);
}
/** Hit points each lost in this many rounds. */
function lost(party: Character[], foes: Monster[], rounds: number, dice: Dice, start: () => void = () => {}, fight = new Fight(dice, false)): { lost: number[]; log: string[]; stats: Stats } {
  const stats = new Stats();
  const log: string[] = [];
  let n = 0;
  fight.headroom ??= true;
  try {
    fight.run(party, foes, STYLES[0]!, stats, (l) => {
      if (l === "  Round 1") start();
      if (/^ {2}Round/.test(l) && ++n > rounds) throw new Error("stop");
      log.push(l);
    });
  } catch (e) {
    if ((e as Error).message !== "stop") throw e;
  }
  return { lost: party.map((c) => 1e6 - c.hp), log, stats };
}
const fly = (c: Character) => shelter(c, { state: FLY, id: id("Fly"), ends: 0, left: 100 });

test("monsters on the ground cannot reach a flying character who stands back, and turn to someone else", () => {
  const dice = seeded(1);
  const grounded = hero(dice, "wizard-blaster");
  expect(lost([grounded], [goblin()], 20, dice).lost[0]).toBeGreaterThan(10);
  const c = hero(dice, "wizard-blaster");
  const r = lost([c], [goblin(), goblin()], 20, dice, () => fly(c));
  expect(r.lost[0]).toBe(0);
  expect(r.log.some((l) => l.includes("cannot get to anyone"))).toBe(true);
  const [up, down] = [hero(dice, "wizard-blaster"), hero(dice, "wizard-blaster")];
  const two = lost([up, down], [goblin(), goblin(), goblin()], 20, dice, () => fly(up)).lost;
  expect(two[0]).toBe(0);
  expect(two[1]).toBeGreaterThan(10);
});

test("flying monsters, arrows and spells still reach a flying character", () => {
  const dice = seeded(2);
  for (const m of [goblin({ fly: true }), goblin({ ranged: arrow })]) {
    const c = hero(dice, "wizard-blaster");
    expect(lost([c], [m], 20, dice, () => fly(c)).lost[0]).toBeGreaterThan(10);
  }
});

test("whoever is engaged in melee can be reached in the air", () => {
  const dice = seeded(3);
  // Holding the front line.
  const front = hero(dice, "fighter-great", { front: true });
  expect(lost([front], [goblin()], 20, dice, () => fly(front)).lost[0]).toBeGreaterThan(10);
  // Striking from above with a blade: the monster strikes back.
  const diver = hero(dice, "fighter-great", { attacks: 1 });
  expect(lost([diver], [goblin()], 20, dice, () => fly(diver)).lost[0]).toBeGreaterThan(5);
  // Shooting is not melee.
  const archer = hero(dice, "ranger-archer", { attacks: 1 });
  expect(lost([archer], [goblin()], 20, dice, () => fly(archer)).lost[0]).toBe(0);
});

test("a Wizard casts Fly on whoever stands back, on one more for each slot above 3rd, and on nobody who fights hand to hand", () => {
  const dice = seeded(4);
  const flyers = (slot: number, foes: Monster[]) => {
    const slots = Array.from({ length: slot }, (_, i) => (i === slot - 1 ? 1 : 0));
    const w = hero(dice, "wizard-blaster", { level: 9, ready: [id("Fly")], slots, slotsMax: [...slots] });
    const party = [w, hero(dice, "ranger-archer"), hero(dice, "cleric-healer"), hero(dice, "fighter-great", { front: true })];
    const fight = new Fight(dice, false);
    // A party that knows what is coming casts before it goes in, so nobody is in melee yet.
    fight.forewarned = true;
    const r = lost(party, foes, 1, dice, undefined, fight);
    const up = party.filter((x) => x.flying).length;
    expect(party[3]!.flying).toBe(false);
    return [up, r.stats.spell.casts[id("Fly")]!];
  };
  const horde = Array.from({ length: 9 }, () => goblin());
  expect(flyers(3, horde)).toEqual([1, 1]);
  expect(flyers(4, horde)).toEqual([2, 1]);
  expect(flyers(6, horde)).toEqual([3, 1]);
  // No use against what flies too.
  expect(flyers(3, Array.from({ length: 9 }, () => goblin({ fly: true })))).toEqual([0, 0]);
});

test("Fly ends with the fight, after ten minutes, or with whatever ends spells", () => {
  const dice = seeded(5);
  const c = hero(dice, "wizard-blaster");
  lost([c], [goblin()], 5, dice, () => shelter(c, { state: FLY, id: id("Fly"), ends: 0, left: 3 }));
  expect(c.flying).toBe(false);
  fly(c);
  expect(c.flying).toBe(true);
  lost([c], [goblin()], 1, dice);
  expect(c.flying).toBe(false);
  expect(SPELLS[id("Fly")]!.shelter!.lasts).toBe(100);
});

test("items of flying go to someone who shoots or casts from the back line, and a carpet carries three", () => {
  const dice = seeded(6);
  for (const name of ["Boots of Levitation", "Winged Boots", "Broom of Flying", "Wings of Flying", "Carpet of Flying"]) {
    const party = [hero(dice, "fighter-great", { front: true }), hero(dice, "wizard-blaster", { hp: 1e5, maxHp: 1e5 }), hero(dice, "ranger-archer"), hero(dice, "cleric-healer")];
    handOut(party, [build(deviceByName.get(name)!, dice)], () => 1);
    party.forEach((c) => { refresh(c); });
    expect(party.map((c) => c.things.length), name).toEqual([0, 1, 0, 0]);
    party.forEach((c) => { c.hp = c.maxHp = 1e6; });
    lost(party, [goblin()], 2, dice);
    expect(party.map(aloft), name).toEqual(name === "Carpet of Flying" ? [false, true, true, true] : [false, true, false, false]);
  }
});

test("three rooms in four have the height to fly, and under a low ceiling nobody does or wastes a spell on it", () => {
  const dice = seeded(7);
  let high = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) {
    const c = hero(dice, "wizard-blaster");
    const fight = new Fight(dice, false);
    try {
      fight.run([c], [goblin()], STYLES[0]!, new Stats(), (l) => { if (l === "  Round 1") { high += +!c.low; throw new Error("stop"); } });
    } catch (e) {
      if ((e as Error).message !== "stop") throw e;
    }
  }
  expect(high / n).toBeGreaterThan(0.72);
  expect(high / n).toBeLessThan(0.78);
  const low = () => { const f = new Fight(dice, false); f.headroom = false; return f; };
  const c = hero(dice, "wizard-blaster", { flies: 1 });
  expect(lost([c], [goblin()], 20, dice, undefined, low()).lost[0]).toBeGreaterThan(10);
  expect(aloft(c)).toBe(false);
  for (const s of ["Fly", "Levitate"]) {
    const fight = low();
    fight.forewarned = true;
    const w = hero(dice, "wizard-blaster", { ready: [id(s)], slots: [0, 1, 1], slotsMax: [0, 1, 1] });
    lost([w], [goblin(), goblin()], 1, dice, undefined, fight);
    expect(w.flying, s).toBe(false);
  }
});

test("Levitate lifts one of the party out of reach when it cannot lift the enemy, by spell or by wand", () => {
  const dice = seeded(8);
  // Too large to levitate.
  const horde = Array.from({ length: 2 }, () => goblin({ size: 4, dl: 30 }));
  // Dangerous enough to spend a turn on protection.
  const fight = () => { const f = new Fight(dice, false); f.tooStrong = [30, 30]; return f; };
  const front = () => Array.from({ length: 3 }, () => hero(dice, "fighter-great", { front: true }));
  let cast = 0;
  let wand = 0;
  for (let i = 0; i < 20; i++) {
    const w = hero(dice, "wizard-blaster", { ready: [id("Levitate")], slots: [0, 2], slotsMax: [0, 2] });
    cast += +lost([w, ...front()], horde, 4, dice, undefined, fight()).log.some((l) => l.includes("Levitate on "));
    const x = hero(dice, "wizard-blaster");
    x.things.push(build(deviceByName.get("Wand of Levitate")!, dice));
    wand += +lost([x, ...front()], horde, 4, dice, undefined, fight()).log.some((l) => l.includes("Levitate on "));
  }
  expect(cast).toBeGreaterThan(15);
  expect(wand).toBeGreaterThan(15);
  const c = hero(dice, "wizard-blaster");
  const up = () => shelter(c, { state: FLY, id: id("Levitate"), ends: 0, left: 100 });
  expect(lost([c], [goblin()], 20, dice, up).lost[0]).toBe(0);
});

test("holding a wand of Levitate does not change what a healing spell does", () => {
  const dice = seeded(9);
  const slots = [9];
  const bard = hero(dice, "bard-caster", { ready: [id("Cure Wounds")], slots, slotsMax: [...slots] });
  bard.things.push(build(deviceByName.get("Wand of Levitate")!, dice));
  const fighter = hero(dice, "fighter-great", { front: true, hp: 1000, maxHp: 1e6 });
  const fight = new Fight(dice, false);
  fight.tooStrong = [30, 30];
  const r = lost([bard, fighter], [goblin({ size: 4, dl: 30 }), goblin({ size: 4, dl: 30 })], 4, dice, undefined, fight);
  expect(r.stats.spell.casts[id("Cure Wounds")]).toBeGreaterThan(0);
});
