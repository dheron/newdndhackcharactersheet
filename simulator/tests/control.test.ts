import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { spells } from "../../src/rules";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { C } from "../src/abilities";
import { afflict } from "../src/conditions";
import { F, IDLE } from "../src/control";
import { HEXES } from "../src/abilities";
import { Fight, slotFor } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { SETTINGS, STYLES } from "../src/settings";
import { SPELLS, spellByName, type Spell } from "../src/spells";
import { Stats } from "../src/stats";

// The dummies here are often left alone for a long time, which would end a real fight.
SETTINGS.stillRounds = Infinity;

const text = new Map<string, string>();
for (const s of readFileSync(new URL("../../sources/spell-compendium.md", import.meta.url), "utf8").split("\n### ").slice(1))
  text.set(/\*\*(.+?)\*\*/.exec(s)![1]!, s.replace(/\*\*|\\/g, ""));
const SAVE = { death: "Death/Paralyze save", petri: "Petrification/Polymorph save", blast: "Blast/Barrage save", spell: "Spell save" };
const CONTROL = SPELLS.filter((s) => s.use === "control" || s.use === "react");
/** A higher slot only makes these last longer or spread wider. */
const LONGER = ["Bestow Curse", "Confusion", "Dominate Beast", "Dominate Person", "Dominate Monster", "Mass Suggestion", "Counterspell", "Dispel Magic"];
const WORDS: Record<string, number> = { three: 3, four: 4, five: 5, six: 6, ten: 10, twelve: 12, "3": 3 };

for (const s of CONTROL)
  test(`${s.name} matches the Spell Compendium`, () => {
    const t = text.get(s.name)!;
    const [body, higher = ""] = t.split("*Higher:") as [string, string?];
    expect(t).toMatch(new RegExp(`\\| ${s.level}(st|nd|rd|th) `));
    for (const c of Object.values(spells)) for (const [l, list] of Object.entries(c!.levels)) if (list.includes(s.name)) expect(Number(l)).toBe(s.level);
    const k = s.control;
    if (!k) return;
    if (s.save) expect(body).toContain(SAVE[s.save as keyof typeof SAVE]);
    else if (s.name !== "Otto's Irresistible Dance" && s.name !== "Silence" && s.name !== "Forcecage") expect(body).not.toMatch(/\((Spell|Death|Blast|Petri)[^)]*save\)/);
    if (s.picks > 1) expect(WORDS[/[Uu]p to (\w+)/.exec(body)![1]!]).toBe(s.picks);
    if (k.pool) {
      expect(body).toContain(`${k.pool.n}d${k.pool.s}`);
      expect(higher).toContain(`+${k.pool.up}d${k.pool.s}`);
    }
    if (k.maxHp) expect(body).toContain(`${k.maxHp} hp or fewer`);
    if (s.minInt === 4) expect(body).toContain("Int 4 or higher");
    if (k.maxInt) expect(body).toContain(`Int ${k.maxInt} or lower`);
    if (k.wary) expect(body).toContain("advantage on the save if you or your allies are fighting it");
    if (k.gold) expect(body).toContain(`${k.gold.toLocaleString("en-US")} gp, consumed`);
    if (s.upPicks > 0) expect(s.upPicks, "how fast it grows").toBe(/per 2 slot levels/.test(higher) ? 0.5 : 1);
    if (HEXES[s.name]?.up) expect(HEXES[s.name]!.up, "for monsters").toBe(s.upPicks || HEXES[s.name]!.up);
    expect(s.upPicks > 0 || !!k.pool, "higher slots").toBe(higher !== "" && !LONGER.includes(s.name));
    // How long: a minute is 10 rounds; an hour or more is longer than any fight.
    const lasts = /\[(?:M, up to )?([^\]]+)\]/.exec(t)![1]!;
    const special = s.stays || s.name === "Telekinesis" || s.name === "Crown of Madness" || s.name === "Pyrotechnics" || k.forGood || s.name === "Scatter" || s.name === "Divine Word" || s.name === "Faerie Fire";
    if (special) return;
    const dice = /^(\d)d(\d) rounds/.exec(lasts);
    const want = dice ? [Number(dice[1]), Number(dice[2])] : /^1 round$/.test(lasts) ? 1 : /^1 min/.test(lasts) ? 10 : /^10 min/.test(lasts) ? 100 : /hr|dispelled/.test(lasts) ? Infinity : /1 round per/.test(lasts) ? 10 : lasts;
    expect(k.rounds, lasts).toEqual(want);
  });

const never = { death: 99, petri: 99, blast: 99, spell: 99, item: 99 };
const always = { death: -99, petri: -99, blast: -99, spell: -99, item: -99 };
const claw = (hit = 99, n = 1) => ({ ranged: false, average: n, attacks: [{ count: 1, name: "claw", hit, ranged: false, dice: [], flat: n }] });
const bow = { ranged: true, average: 1, attacks: [{ count: 1, name: "bow", hit: 0, ranged: true, dice: [], flat: 1 }] };
const dummy = (over: Partial<Monster>): Monster => ({ ...MONSTERS.find((m) => m.name === "Goblin")!, melee: claw(), ranged: null, takes: {}, magic: {}, danger: 1e6, saves: never, hp: 1e6, ac: 99, ...over });
function mage(dice: Dice, name: string, casts = 1000, over: Partial<Character> = {}, build = "wizard-blaster"): Character {
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === build));
  const id = spellByName.get(name)!;
  const slots = new Array<number>(9).fill(0);
  slots[SPELLS[id]!.level - 1] = casts;
  return Object.assign(c, { ready: [id], slots, slotsMax: [...slots], hp: 1e6, maxHp: 1e6, potency: 0, lucky: false, scores: { ...c.scores, CON: 30 } }, over);
}
interface Seen { stats: Stats; fight: Fight; log: string; party: Character[]; outcome: string }
/** Nothing but the spell can hurt the enemy: not even a natural 20 with the crossbow. */
const harmless = { attacks: 0, main: { ...newCharacter(new Dice(), BUILDS.findIndex((b) => b.id === "wizard-blaster")).main, dice: 0, bonus: 0 } };
/** One caster, one spell, these enemies. */
function cast(name: string, monsters: Monster[], o: { casts?: number; seed?: number; over?: Partial<Character>; friends?: Character[]; gold?: number } = {}): Seen {
  const dice = new Dice();
  dice.seed(o.seed ?? 1);
  const party = [mage(dice, name, o.casts ?? 1, o.over), ...(o.friends ?? [])];
  const fight = new Fight(dice, false);
  fight.gold = o.gold ?? 0;
  const stats = new Stats();
  const lines: string[] = [];
  const outcome = fight.run(party, monsters, STYLES[1]!, stats, (l) => lines.length < 3000 && lines.push(l));
  return { stats, fight, log: lines.join("\n"), party, outcome };
}
const of = (r: Seen, name: string, field: "tries" | "landed" | "turns" | "removed" | "casts" | "hindered") => r.stats.spell[field][spellByName.get(name)!]!;

test("Hold Person and Hold Monster take one more for every two slot levels, from the lowest slot that does as much", () => {
  const people = Array.from({ length: 6 }, () => dummy({ type: "Humanoid" }));
  const held = (n: string, slot: number, spare: number[] = []) => {
    const slots = Array.from({ length: 9 }, (_, i) => (i === slot - 1 || spare.includes(i + 1) ? 1 : 0));
    const r = cast(n, people, { over: { slots, slotsMax: [...slots], hp: 300, maxHp: 300 } });
    return [of(r, n, "landed") / of(r, n, "casts"), r.party[0]!.slots.findIndex((x, i) => x < r.party[0]!.slotsMax[i]!) + 1];
  };
  for (const [slot, n] of [[2, 1], [3, 1], [4, 2], [5, 2], [6, 3], [8, 4]]) expect(held("Hold Person", slot!)[0], `slot ${slot}`).toBe(n);
  for (const [slot, n] of [[5, 1], [6, 1], [7, 2], [9, 3]]) expect(held("Hold Monster", slot!)[0], `slot ${slot}`).toBe(n);
  const at = (slots: number[], s = "Hold Person") => slotFor(mage(new Dice(), s, 0, { slots: Array.from({ length: 9 }, (_, i) => +slots.includes(i + 1)) }), SPELLS[spellByName.get(s)!]!, true);
  expect(at([2, 3])).toBe(2);
  expect(at([3])).toBe(3);
  expect(at([2, 3, 4, 5])).toBe(4);
  // Others still grow with every slot.
  expect(at([3, 4, 5], "Hold Animal")).toBe(5);
});

test("holds cost the enemy its turns for as long as the spell says", () => {
  const weak = dummy({ type: "Humanoid", size: 2, str: 1, dex: 1 });
  const rounds = (n: string, m = weak) => { const r = cast(n, [m]); expect(of(r, n, "landed"), n).toBe(1); return of(r, n, "turns"); };
  for (const n of ["Hold Person", "Hold Monster", "Tasha's Hideous Laughter"]) expect(rounds(n), n).toBe(10);
  expect(rounds("Command")).toBe(1);
  expect(rounds("Fear")).toBe(10);
  expect(rounds("Hold Animal", { ...weak, type: "Beast" })).toBe(10);
  expect(rounds("Hold Plant", { ...weak, type: "Plant" })).toBe(10);
  // Nobody with a Strength of 1 gets out of webs, but the spells run out.
  expect(rounds("Entangle")).toBe(10);
  // One action, no check.
  expect(rounds("Transmute Rock")).toBe(1);
  // Wastes 98% of its turns against a save it cannot make.
  expect(rounds("Bestow Curse")).toBe(10);
});

test("a save or an immunity stops them, and nobody casts at the immune", () => {
  for (const s of CONTROL) {
    const k = s.control;
    if (!k) continue;
    const type = k.only?.[0] ?? "Humanoid";
    const m = dummy({ type: type === "Green Slime" ? "Plant" : type, size: 1, hp: 30, int: k.maxInt ? 3 : 10, ...(k.mammals && !k.only ? { name: "Wolf" } : {}) });
    const two = [m, { ...m }];
    const ready = { gold: 1e6, over: { ready: [spellByName.get(s.name)!] } };
    // Silence needs a spellcaster, and Elemental Bane another spell, which may be cast first.
    if (s.name === "Silence" || s.name === "Elemental Bane") continue;
    expect(of(cast(s.name, two, ready), s.name, "casts"), s.name).toBe(1);
    if (s.save) expect(of(cast(s.name, two.map((x) => ({ ...x, saves: always })), ready), s.name, "landed"), s.name).toBe(0);
    for (const t of k.tags.filter((x) => x !== "restrained")) expect(of(cast(s.name, two.map((x) => ({ ...x, immune: [t] })), ready), s.name, "casts"), `${s.name}, ${t}`).toBe(0);
    if (k.shape) expect(of(cast(s.name, two.map((x) => ({ ...x, abilities: ["Immutable Form"] })), ready), s.name, "casts"), s.name).toBe(0);
    if (k.only) expect(of(cast(s.name, two.map((x) => ({ ...x, type: "Dragon", name: "Dragon" })), ready), s.name, "casts"), s.name).toBe(0);
  }
});

test("an enemy sent away for good ends the fight, and one sent away for a minute comes back", () => {
  for (const n of ["Polymorph", "Flesh to Stone", "Suggestion", "True Polymorph", "Mass Polymorph"]) {
    const r = cast(n, [dummy({})]);
    expect([r.outcome, r.fight.rounds < 5, of(r, n, "removed")], n).toEqual(["won", true, 1]);
  }
  const cage = cast("Forcecage", [dummy({})], { gold: 1600 });
  expect([cage.outcome, cage.fight.gold]).toEqual(["won", 100]);
  expect(of(cast("Forcecage", [dummy({})], { gold: 1499 }), "Forcecage", "casts")).toBe(0);
  // A fiend banished for the full minute goes home. A humanoid returns, so nobody bothers when it is the only enemy.
  const fiend = cast("Banishment", [dummy({ type: "Fiend" })]);
  expect(fiend.outcome).toBe("won"); // at once: nobody waits for the minute to pass (David)
  expect(of(cast("Banishment", [dummy({})]), "Banishment", "casts")).toBe(0);
  const two = cast("Banishment", [dummy({}), dummy({ melee: null, danger: 1 })]);
  expect([of(two, "Banishment", "turns"), of(two, "Banishment", "removed")]).toEqual([10, 0]);
  // Hurting the caster gives it another save.
  const back = [1, 2, 3, 4, 5, 6].map((seed) => cast("Banishment", [dummy({ saves: { ...never, spell: 15 } }), dummy({ melee: claw(99, 2), danger: 1 })], { seed }));
  expect(back.filter((r) => r.log.includes("returns")).length).toBeGreaterThan(1);
});

test("Sleep never works on undead or constructs", () => {
  for (const m of MONSTERS) if (m.type === "Undead" || m.type === "Construct") expect(m.immune, m.name).toContain("sleep");
  const zombie = MONSTERS.find((m) => m.name === "Zombie")!;
  expect(of(cast("Sleep", [{ ...zombie, hp: 5 }]), "Sleep", "casts")).toBe(0);
  expect(of(cast("Sleep", [dummy({ hp: 5 })]), "Sleep", "casts")).toBe(1);
});

test("control is for enemies that would survive the best attack spell, bosses too", () => {
  const first = (hps: number[], control: string) => {
    const ready = [spellByName.get(control)!, spellByName.get("Fireball")!];
    const r = cast(control, hps.map((hp, i) => dummy({ hp, danger: i ? 1 : 1e6, melee: null })), { over: { ready, slots: [0, 9, 9, 9, 9, 0, 0, 0, 0] } });
    return /casts (.+?)( with|$)/m.exec(r.log)![1];
  };
  // Fireball does 28 on average.
  expect(first([20, 20], "Hold Monster")).toBe("Fireball");
  expect(first([200, 10, 10], "Hold Monster")).toBe("Hold Monster");
  expect(first([200, 200], "Slow")).toBe("Slow");
});

test("Sleep and Color Spray work on hit points, lowest first", () => {
  const asleep = (hp: number[], seed: number) => { const r = cast("Sleep", hp.map((n) => dummy({ hp: n, melee: null })), { seed, over: harmless }); return of(r, "Sleep", "landed"); };
  for (let i = 0; i < 40; i++) {
    expect(asleep([41], i)).toBeLessThanOrEqual(0); // above 5d8's maximum, and above the average nobody tries
    expect(asleep([5], i)).toBe(1);
    expect(asleep([20, 20, 20], i)).toBeLessThanOrEqual(2); // 40 at most
  }
});

test("attacks against the helpless have advantage and are critical in melee, and damage wakes sleepers", () => {
  const dice = new Dice();
  const hits = (name: string | null) => {
    dice.seed(9);
    const c = newCharacter(dice, 0);
    Object.assign(c, { hp: 1e6, maxHp: 1e6 });
    const r = cast(name ?? "Counterspell", [dummy({ ac: 11 + c.main.hit, hp: 1e6, melee: null })], { friends: [c], casts: name ? 1e6 : 0, over: { attacks: 0 } });
    const lines = r.log.split("\n").filter((l) => l.includes(c.build.name));
    return { hit: lines.filter((l) => / hits /.test(l)).length / lines.filter((l) => / hits | misses /.test(l)).length, crit: lines.filter((l) => l.includes("(critical)")).length / lines.filter((l) => / hits /.test(l)).length };
  };
  const plain = hits(null);
  const held = hits("Hold Monster");
  expect(plain.hit).toBeLessThan(0.65);
  expect(held.hit).toBeGreaterThan(plain.hit + 0.08);
  expect(held.crit).toBeGreaterThan(0.6);
  const sleeper = cast("Eyebite", [dummy({ ac: -50, hp: 200, melee: null })], { friends: [Object.assign(newCharacter(dice, 0), { hp: 1e6, maxHp: 1e6 })] });
  expect(sleeper.log).toContain("asleep");
  expect(sleeper.outcome).toBe("won");
});

test("the dominated and the confused hurt their own side", () => {
  for (const n of ["Dominate Person", "Crown of Madness", "Confusion"]) {
    const r = cast(n, [dummy({ danger: 2e6 }), dummy({ ac: 0, melee: claw(99, 7) })], { casts: 1000 });
    expect(r.log, n).toContain("turns on");
    expect(r.stats.spell.damage[spellByName.get(n)!], n).toBeGreaterThan(0);
  }
});

test("whoever charms a monster is safe from it, and nobody else is", () => {
  const dice = new Dice();
  dice.seed(2);
  const friend = Object.assign(newCharacter(dice, 0), { hp: 1e6, maxHp: 1e6 });
  const r = cast("Charm Monster", [dummy({})], { friends: [friend] });
  const [before, after] = r.log.split("is charmed") as [string, string];
  expect(before).toBeTruthy();
  expect(after).not.toMatch(/hits Blaster/);
  expect(after).toContain(`hits ${friend.build.name}`);
});

test("slowed, enfeebled and lifted monsters do less", () => {
  const many = dummy({ melee: { ranged: false, average: 30, attacks: [{ count: 3, name: "claw", hit: 99, ranged: false, dice: [], flat: 10 }] } });
  const taken = (n: string, m = many) => { const r = cast(n, [m]); return r.log.split("\n").filter((l) => l.includes("hits Blaster")); };
  expect(taken("Ray of Enfeeblement").filter((l) => l.includes("for 5 ")).length).toBeGreaterThan(24);
  const slow = taken("Slow").length;
  const lifted = cast("Levitate", [many]);
  expect(lifted.log.split("aloft")[1]!.split("Round ").slice(1, 99).join("")).not.toContain("hits Blaster");
  expect(slow).toBeLessThan(cast("Counterspell", [many], { casts: 0 }).log.split("hits Blaster").length);
});

test("wind spoils arrows, and an Antilife Shell keeps the living from the back line", () => {
  const archer = dummy({ melee: null, ranged: bow });
  for (const n of ["Warding Wind", "Wall of Water", "Control Winds"]) expect(of(cast(n, [archer, { ...archer }]), n, "casts"), n).toBeGreaterThan(0);
  const dice = new Dice();
  dice.seed(3);
  const guard = Object.assign(newCharacter(dice, 0), { front: true, hp: 1e6, maxHp: 1e6 });
  const crowd = (type: string) => Array.from({ length: 5 }, () => dummy({ type }));
  const hits = (type: string) => cast("Antilife Shell", crowd(type), { friends: [guard], over: { front: false } }).log.split("casts Antilife Shell")[1];
  expect(hits("Humanoid")).not.toContain("hits Blaster");
  expect(hits("Undead")).toBeUndefined(); // never cast against them
});

test("Counterspell stops spells: always up to its own slot, by an ability check above that", () => {
  const share = (caster: string, slot: number) => {
    const m = MONSTERS.find((x) => x.name === caster)!;
    let tries = 0;
    let ok = 0;
    for (let seed = 1; seed < 40; seed++) {
      const r = cast("Counterspell", [{ ...m, hp: 1e6 }], { casts: 1000, seed, over: { scores: { ...mage(new Dice(), "Counterspell").scores, INT: 16, CON: 30 } } });
      for (const l of r.log.split("\n")) if (/counters |fails to counter /.test(l)) (tries++, l.includes("counters ") && ok++);
    }
    expect(tries, `slot ${slot}`).toBeGreaterThan(10);
    return ok / tries;
  };
  expect(share("Goblin Wizard", 1)).toBe(1);
  expect(share("Legendary Mage", 8)).toBeLessThan(1);
});

test("Counterspell waits for the worst spell announced, and a Wizard keeps a slot for it (David)", () => {
  const dice = new Dice();
  dice.seed(9);
  const stop = (level: number, casting: ({ slot: number } | null)[], wizards = 1) => {
    const party = Array.from({ length: wizards }, () => Object.assign(mage(dice, "Counterspell"), { slots: [1, 0, 1, 0, 0, 0, 0, 0, 1], countered: 0, state: 0 }));
    const fight = new Fight(dice);
    const inside = fight as unknown as { party: Character[]; rounds: number; n: number; foes: { hp: number; state: number; casting: { slot: number } | null; kit: { magic: unknown[] }; uses: Record<string, number>; slots: number[][] }[]; countered(name: string, slot: number): boolean; shields(c: Character): boolean; kept(c: Character, threat: number): [number[], number] | null };
    Object.assign(inside, { S: new Stats(), L: null, party, rounds: 1, n: casting.length, foes: casting.map((c) => ({ hp: 10, state: 0, casting: c, kit: { magic: [] }, uses: {}, slots: [] })) });
    return { inside, party, done: inside.countered("a spell", level) };
  };
  expect(stop(1, [null]).done).toBe(true);
  // Power Word Kill is coming: the Command goes through, unless there is a second Wizard.
  expect(stop(1, [{ slot: 9 }]).done).toBe(false);
  expect(stop(1, [{ slot: 9 }], 2).done).toBe(true);
  const r = stop(9, [null, { slot: 3 }]);
  expect([r.done, r.party[0]!.slots[8]]).toEqual([true, 0]);
  // Shield would take the reaction it needs.
  const held = stop(1, [{ slot: 9 }]);
  const known = Object.assign(held.party[0]!, { ready: [...held.party[0]!.ready, spellByName.get("Shield")!] });
  expect(held.inside.shields(known)).toBe(false);
  held.inside.foes[0]!.casting = null;
  expect(held.inside.shields(known)).toBe(true);
  // A 9th level slot for a 9th level spell, a 3rd level one for a 3rd, and nothing against lesser casters.
  expect([9, 3, 2].map((l) => held.inside.kept(Object.assign(known, { slots: [1, 0, 1, 0, 0, 0, 0, 0, 1] }), l)?.[1])).toEqual([8, 2, undefined]);
  // With nothing high enough it keeps any it could use.
  expect(held.inside.kept(Object.assign(known, { slots: [1, 0, 1, 1] }), 9)?.[1]).toBe(2);
});

test("a monster that saw its spell countered attacks instead while someone is ready to counter again (David)", () => {
  const devil = MONSTERS.find((x) => x.name === "Horned Devil")!;
  const r = (spell: string) => {
    let later = 0;
    let first = 0;
    for (let seed = 1; seed < 20; seed++) {
      const lines = cast(spell, [{ ...devil, hp: 1e6 }], { casts: 1000, seed, over: { scores: { ...mage(new Dice(), spell).scores, CON: 30 } } }).log.split("\n");
      const at = lines.findIndex((l) => /counters /.test(l));
      const n = lines.filter((l, i) => /Horned Devil 1 starts casting/.test(l) && (spell !== "Counterspell" || (at >= 0 && i > at))).length;
      later += n;
      if (at >= 0) first++;
    }
    return { later, first };
  };
  const seen = r("Counterspell");
  expect(seen.first).toBeGreaterThan(10);
  expect(seen.later).toBe(0);
  // Nobody to counter: it goes on casting.
  expect(r("Magic Missile").later).toBeGreaterThan(20);
});

test("Dispel Magic and Calm Emotions free allies", () => {
  for (const [n, state] of [["Dispel Magic", C.PARALYZED], ["Calm Emotions", C.FRIGHTENED]] as const) {
    const dice = new Dice();
    dice.seed(4);
    const friend = Object.assign(newCharacter(dice, 0), { hp: 1e6, maxHp: 1e6 });
    const party = [mage(dice, n), friend];
    const fight = new Fight(dice, false);
    let done = false;
    const lines: string[] = [];
    fight.run(party, [dummy({ melee: null })], STYLES[0]!, new Stats(), (l) => {
      lines.push(l);
      if (!done && l.includes("Round 2")) {
        afflict(friend, { state, rounds: 99 }, null, new Stats().trick.uses.length - 1, 0, undefined, dice);
        done = true;
      }
    });
    expect(lines.join("\n"), n).toMatch(/dispels the magic|calms the party/);
    expect(friend.state & state).toBe(0);
  }
});

test("Divine Word kills, stuns, blinds or banishes", () => {
  const state = (hp: number, type = "Humanoid") => {
    const r = cast("Divine Word", [dummy({ hp, type, melee: null }), dummy({ hp: 1e6, danger: 1, melee: null })], { over: harmless });
    return r;
  };
  expect(state(20).stats.spell.kills[spellByName.get("Divine Word")!]).toBe(1);
  expect(state(30).fight.foes[0]!.state).toBe(0); // the fight outlasts 10 minutes
  expect(of(state(30), "Divine Word", "turns")).toBe(99 + 1);
  expect(of(state(40), "Divine Word", "hindered")).toBe(100);
  expect(of(state(5000, "Fiend"), "Divine Word", "removed")).toBe(1);
  expect(F.STUNNED & IDLE).toBeTruthy();
});

test("casters use every control spell in ordinary play", () => {
  const stats = new Stats();
  for (const startLevel of [3, 7, 11, 16, 18]) {
    const run = new Campaign(stats, { startLevel });
    for (let i = 0; i < 500; i++) run.run(i, STYLES[i % 2]!);
  }
  // In the approved casting order these wait until no area spell fits, or need the right enemy. The tests above cast each of them directly.
  const rare = ["Wall of Water", "Otiluke's Resilient Sphere", "Control Winds", "Maze", "Eyebite", "Hold Plant", "Crown of Madness", "Dominate Person", "True Polymorph", "Power Word Pain"];
  const unused = CONTROL.filter((s: Spell) => stats.spell.casts[spellByName.get(s.name)!] === 0 && !rare.includes(s.name)).map((s) => s.name);
  expect(unused).toEqual([]);
}, 900_000);

test("Power Word Kill kills at 100 hit points or fewer, and is not wasted on more", () => {
  const id = spellByName.get("Power Word Kill")!;
  expect(cast("Power Word Kill", [dummy({ hp: 100, melee: null })], { over: { attacks: 0 } }).stats.spell.kills[id]).toBe(1);
  expect(cast("Power Word Kill", [dummy({ hp: 1e6, melee: null })], { over: { attacks: 0 } }).stats.spell.casts[id]).toBe(0);
});
