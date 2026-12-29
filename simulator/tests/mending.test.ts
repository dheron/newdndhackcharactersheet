// Healing between rooms (David, 2026-12-26): anyone below half hit points gets healing spells first, then
// potions, and each healer keeps half of its own slots for the fight.
import { expect, test } from "vitest";
import { Campaign } from "../src/campaign";
import { BUILDS, newCharacter, type Character } from "../src/character";
import { potion, type Potion } from "../src/devices";
import { MONSTERS } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { CASTS as SPELLS, spellByName } from "../src/spells";
import { Stats } from "../src/stats";

type Inside = { party: Character[]; bag: Potion[]; scrolls: unknown[]; hoard: number; roomsSince: number; recover(): boolean };
const cure = spellByName.get("Cure Wounds")!;
const line = (id: string) => BUILDS.findIndex((b) => b.id === id);
const LINE = ["cleric-war", "fighter-great", "fighter-great", "fighter-great"].map(line);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function party(share: number, ready: number[], style = 0) {
  const stats = new Stats();
  const run = new Campaign(stats, { startLevel: 5, party: LINE });
  run.run(1, STYLES[style]!);
  const x = run as unknown as Inside;
  const dice = new Dice();
  dice.seed(3);
  x.party = LINE.map((i) => {
    const c = newCharacter(dice, i);
    c.things = [];
    c.hp = c.maxHp = 40;
    return c;
  });
  const healer = x.party[0]!;
  healer.ready = ready;
  healer.slots = [8, 0, 0];
  healer.slotsMax = [8, 0, 0];
  x.party[1]!.hp = Math.floor(40 * share);
  x.bag = [];
  x.scrolls = [];
  x.hoard = 0;
  const rests = () => sum([...stats.level.shortRests]) + sum([...stats.level.longRests]);
  const before = rests();
  return { x, healer, hurt: x.party[1]!, rests: () => rests() - before };
}

test("someone below half is healed by spells before the next room, with no rest", () => {
  const { x, healer, hurt, rests } = party(0.4, [cure]);
  expect(x.recover()).toBe(true);
  expect(hurt.hp).toBeGreaterThanOrEqual(20);
  expect(sum(healer.slots)).toBeLessThan(8);
  expect(rests()).toBe(0);
});

test("someone above half waits", () => {
  const { x, healer, hurt } = party(0.6, [cure]);
  x.recover();
  expect(hurt.hp).toBe(24);
  expect(sum(healer.slots)).toBe(8);
});

test("a healer keeps half of its slots, in a reckless party too", () => {
  const { x, healer } = party(0.4, [cure], 1);
  healer.slots = [4, 0, 0];
  const at = x.party[1]!.hp;
  x.recover();
  expect(sum(healer.slots)).toBe(4);
  expect(x.party[1]!.hp).toBe(at);
});

test("potions are drunk between rooms when the healer has nothing to spare", () => {
  const { x, hurt } = party(0.4, [], 1);
  const dice = new Dice();
  dice.seed(1);
  let p = potion(0, dice);
  while (!p || !SPELLS[p.cast]!.heal) p = potion(0, dice);
  x.bag = Array.from({ length: 9 }, () => p!);
  x.recover();
  expect(hurt.hp).toBeGreaterThanOrEqual(20);
  expect(x.bag.length).toBeLessThan(9);
});

test("a Dracolich the party ran from does not stop healing between rooms", () => {
  const { x, healer, hurt } = party(0.4, [cure]);
  const { fight } = x as unknown as { fight: { run(...a: unknown[]): string; foes: { hp: number }[] } };
  const slow = { ...MONSTERS.find((m) => m.name === "Dracolich")!, melee: null, ranged: null, hp: 1e6 };
  fight.run(x.party, [slow], { ...STYLES[0]!, fleeHp: 2, fleeDowns: 0 }, new Stats(), null);
  expect(fight.foes[0]!.hp).toBeGreaterThan(0);
  for (const c of x.party) Object.assign(c, { hp: 40, maxHp: 40, dead: false, dying: false });
  hurt.hp = 16;
  healer.slots = [8, 0, 0];
  healer.ready = [cure];
  x.recover();
  expect(hurt.hp).toBeGreaterThanOrEqual(20);
  expect(sum(healer.slots)).toBeLessThan(8);
});
