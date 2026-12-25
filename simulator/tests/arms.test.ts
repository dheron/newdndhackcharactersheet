import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { honedBy } from "../src/arms";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

const text = new Map<string, string>();
for (const s of readFileSync(new URL("../../sources/spell-compendium.md", import.meta.url), "utf8").split("\n### ").slice(1))
  text.set(/\*\*(.+?)\*\*/.exec(s)![1]!, s.replace(/\*\*|\\/g, ""));
const id = (n: string) => spellByName.get(n)!;
const dummy = (over: Partial<Monster> = {}): Monster => ({ ...MONSTERS.find((m) => m.name === "Ogre")!, hp: 1e6, ac: -99, melee: null, ranged: null, takes: {}, magic: {}, ...over });
const fails = { death: 99, petri: 99, blast: 99, spell: 99, item: 99 };
const saves = { death: -99, petri: -99, blast: -99, spell: -99, item: -99 };
const seeded = (n: number) => { const d = new Dice(); d.seed(n); return d; };
function hero(dice: Dice, build: string, over: Partial<Character> = {}): Character {
  const c = newCharacter(dice, BUILDS.findIndex((b) => b.id === build));
  return Object.assign(c, { hp: 1e6, maxHp: 1e6, lucky: false, ready: [], front: true }, over);
}

const LASTS: Record<string, number> = { "1 min": 10, "10 min": 100 };
for (const s of SPELLS.filter((x) => x.use === "weapon"))
  test(`${s.name} matches the Spell Compendium`, () => {
    const t = text.get(s.name)!;
    const a = s.arm!;
    const [body, higher = ""] = t.split("*Higher:");
    expect(t).toMatch(new RegExp(`\\| ${s.level}(st|nd|rd|th) `));
    const time = /\[([^\]]+)\]/.exec(t)![1]!;
    if (a.when === "fight") expect(a.lasts).toBe(LASTS[time] ?? 600);
    else expect(a.lasts).toBe(/day/.test(time) ? 24 : Number(/^\d+/.exec(time)![0]));
    expect(a.strike, "a weapon attack with it").toBe(/(you|its wielder) can make one (weapon )?attack/.test(body!));
    for (const p of [...a.parts, ...(a.burst?.parts ?? [])]) expect(body).toContain(`${p.n}d${p.s}`);
    if (/lightning|fire|radiant|psychic|force/.test(a.parts[0]?.type ?? "")) expect(body).toContain(a.parts[0]!.type);
    if (a.save) expect(body).toMatch({ spell: /Spell save/, blast: /Blast\/Barrage save/, death: /Death/, petri: /Petrification/ }[a.save]);
    const rises = [...a.parts, ...(a.burst?.parts ?? [])].some((p) => p.up > 0) || a.upUses > 0 || a.hone !== null || a.then === "vines";
    expect(rises, "higher slots").toBe(higher !== "" && !higher.startsWith(" Duration"));
    if (/ \+1d(\d+)/.test(higher)) expect([...a.parts, ...(a.burst?.parts ?? [])].every((p) => p.up === 1 || !higher.includes(`d${p.s}`))).toBe(true);
  });

/** Extra damage for each hit, or for the one hit it goes with. */
function added(name: string, slot: number, build: string, over: Partial<Monster>, rounds = 1): { n: number; per: number; stats: Stats } {
  const dice = seeded(4);
  const stats = new Stats();
  let n = 0;
  for (let i = 0; i < 1500; i++) {
    const c = hero(dice, build, { attacks: 1 });
    c.main.hit = 99;
    const f = new Fight(dice, false);
    let r = 0;
    try {
      f.run([c], [dummy(over)], STYLES[0]!, stats, (l) => {
        if (l === "  Round 1") f.arms(c, c, id(name), slot, null, 0);
        if (/^ {2}Round/.test(l) && ++r > rounds) throw new Error("stop");
        if (r > 0 && / hits /.test(l)) n++;
      });
    } catch (e) { if ((e as Error).message !== "stop") throw e; }
  }
  return { n, per: stats.spell.damage[id(name)]! / (rounds > 1 ? 1500 : n), stats };
}
// Averages by hand, with one attack in 20 a critical that doubles the dice.
test.each([
  ["Divine Favor", 1, "fighter-great", {}, 2.5 * 1.05],
  ["Branding Smite", 2, "fighter-great", { takes: { radiant: 2 } }, 14 * 1.05],
  ["Blinding Smite", 3, "fighter-great", { saves }, 13.5 * 1.05],
  ["Holy Weapon", 5, "fighter-great", {}, 9 * 1.05],
  ["Lightning Arrow", 3, "fighter-archer", { saves: fails }, 18 * 1.05],
  ["Hail of Thorns", 2, "fighter-archer", { saves: fails }, 11],
  ["Hail of Thorns", 2, "fighter-archer", { saves }, 5.25],
  ["Banishing Smite", 5, "fighter-great", {}, 27.5 * 1.05],
] as [string, number, string, Partial<Monster>, number][])("%s with a slot of level %i does what the Spell Compendium says", (name, slot, build, over, want) => {
  const { per } = added(name, slot, build, over);
  expect(Math.abs(per - want) / want, `${per} against ${want}`).toBeLessThan(0.05);
});

test("Searing Smite burns on after the hit", () => {
  const { per } = added("Searing Smite", 3, "fighter-great", {});
  // 3d6 at once, and 1d6 at the start of the target's turn if that comes after.
  expect(per).toBeGreaterThan(11.025);
  expect(per).toBeLessThan(11.025 + 3.5);
});

test("a smite is used up by one hit, and a blessing is not", () => {
  const smite = added("Branding Smite", 2, "fighter-great", {}, 4).per;
  const favor = added("Divine Favor", 1, "fighter-great", {}, 4).per;
  // Four turns: a sixth of the first ones are lost to surprise, and one attack in 20 misses.
  expect(Math.abs(smite / (7 * 1.05) - 1)).toBeLessThan(0.05);
  expect(Math.abs(favor / (2.5 * 1.05) - (3 + 5 / 6) * 0.95)).toBeLessThan(0.15);
});

test("Banishing Smite sends away only what is down to 50 hit points", () => {
  const sent = (hp: number) => added("Banishing Smite", 5, "fighter-great", { hp, type: "Fiend" }).stats.spell.landed[id("Banishing Smite")]!;
  expect(sent(1000)).toBe(0);
  expect(sent(70)).toBeGreaterThan(100);
});

test("Magic Weapon lets an ordinary weapon hurt what only magic can, and gets better with the slot", () => {
  const a = SPELLS[id("Magic Weapon")]!.arm!;
  expect([0, 1, 2, 3, 4].map((n) => honedBy(a, n))).toEqual([1, 1, 2, 2, 3]);
  const over = { guard: { immune: 1 }, picky: true };
  const hurt = (with_: boolean) => {
    const dice = seeded(9);
    const stats = new Stats();
    const c = hero(dice, "fighter-great");
    c.main.hit = 99;
    c.pack.length = 0;
    const f = new Fight(dice, false);
    if (with_) f.arms(c, c, id("Magic Weapon"), 2, null, 24);
    let r = 0;
    try { f.run([c], [dummy(over)], STYLES[1]!, stats, (l) => { if (/^ {2}Round/.test(l) && ++r > 20) throw new Error("stop"); }); } catch (e) { if ((e as Error).message !== "stop") throw e; }
    return stats.build.damage[c.buildId]!;
  };
  expect(hurt(false)).toBe(0);
  expect(hurt(true)).toBeGreaterThan(50);
});

test("casters use weapon spells when they beat a plain attack, and only those of an hour outlast the fight", () => {
  const dice = seeded(2);
  const stats = new Stats();
  for (let i = 0; i < 60; i++) {
    const c = hero(dice, "fighter-great", { ready: [id("Holy Weapon")], slots: [0, 0, 0, 0, 1], slotsMax: [0, 0, 0, 0, 1] });
    const f = new Fight(dice, false);
    f.run([c], [dummy({ hp: 120, ac: 10 })], STYLES[1]!, stats, null);
    expect(c.boons.every((b) => b.id === id("Holy Weapon") && b.ends === 1)).toBe(true);
    f.arms(c, c, id("Divine Favor"), 1, null, 0);
    f.run([c], [dummy({ hp: 1 })], STYLES[1]!, new Stats(), null);
    expect(c.boons.some((b) => b.id === id("Divine Favor"))).toBe(false);
  }
  expect(stats.spell.casts[id("Holy Weapon")]).toBeGreaterThan(50);
  expect(stats.spell.damage[id("Holy Weapon")]).toBeGreaterThan(1000);
});

test("Absorb Elements halves a breath and costs a slot", () => {
  const breathed = (ready: number[]) => {
    const dice = seeded(6);
    const stats = new Stats();
    let left = 0;
    for (let i = 0; i < 400; i++) {
      const c = hero(dice, "wizard-blaster", { ready, slots: [1], slotsMax: [1], attacks: 0, maxHp: 80, hp: 80 });
      const f = new Fight(dice, false);
      let r = 0;
      const dragon = { ...MONSTERS.find((m) => m.name === "Young White Dragon")!, hp: 1e6, melee: null, ranged: null };
      try { f.run([c], [dragon], STYLES[1]!, stats, (l) => { if (/^ {2}Round/.test(l) && ++r > 1) throw new Error("stop"); }); } catch (e) { if ((e as Error).message !== "stop") throw e; }
      left += c.slots[0]!;
    }
    return { taken: stats.build.taken.reduce((a, b) => a + b, 0), casts: stats.spell.casts[id("Absorb Elements")]!, left };
  };
  const plain = breathed([]);
  const kept = breathed([id("Absorb Elements")]);
  expect(plain.left).toBe(400);
  expect(kept.casts).toBeGreaterThan(100);
  expect(kept.left).toBe(400 - kept.casts);
  expect(kept.taken).toBeLessThan(plain.taken * 0.75);
  expect(kept.taken).toBeGreaterThan(plain.taken * 0.45);
});
