// Creatures that fight for the party: conjured beasts, animated objects, undead and elementals. Each is a character with a
// monster's statistics, like a Druid in a beast's form. Numbers are from the Spell Compendium and the Monster Manual.
import { statBonuses } from "../../src/engine/derive";
import { Character } from "./character";
import { transform } from "./gifts";
import { MONSTERS, type Monster } from "./monsters";
import type { Dice } from "./rng";

/** id: the spell. by: who cast it. ends: the campaign's hour. wild: it may break free when its caster is hurt. */
export interface Pet { id: number; by: Character; ends: number; wild: boolean }
export interface Summons {
  /** Cast in a fight, between fights, or after a fight over the bodies. */
  when: "fight" | "before" | "after";
  /** Hours, or rounds below that. */
  hours: number;
  rounds: number;
  /** Needs the bodies of Small or Medium humanoids. */
  corpses: boolean;
  wild: boolean;
  gold: number;
  /** What appears. above: slot levels above the spell's own. bodies: how many there are. */
  calls: (dice: Dice, above: number, bodies: number) => Monster[];
}

const named = (n: string) => MONSTERS.find((m) => m.name === n)!;
const many = (m: Monster, n: number): Monster[] => new Array<Monster>(n).fill(m);
/** Beasts of a DL that can fight on land. */
const beasts = (dl: number) => MONSTERS.filter((m) => m.type === "Beast" && m.dl === dl && m.melee && (m.walk >= 20 || m.fly));
const BEASTS: [Monster[], number][] = [[beasts(2), 1], [beasts(1), 2], [beasts(0.5), 4], [beasts(0.25), 8]];

/** Animate Objects has a table of its own. The attack is a slam: the compendium gives it no name. */
const object = (size: string, hp: number, ac: number, hit: number, dice: [number, number], flat: number): Monster => ({
  ...named("Animated Sword"), name: `${size} object`, hp, ac, guard: null, takes: {}, picky: false, danger: (dice[0] * (dice[1] + 1)) / 2 + flat, size: ["Tiny", "Small", "Medium", "Large", "Huge"].indexOf(size),
  melee: { ranged: false, average: (dice[0] * (dice[1] + 1)) / 2 + flat, attacks: [{ count: 1, name: "slam", hit, ranged: false, dice: [dice], flat }] },
});
/** Each with how many of the ten it counts as. */
export const OBJECTS: [Monster, number][] = [
  [object("Tiny", 20, 18, 8, [1, 4], 4), 1], [object("Small", 25, 16, 6, [1, 8], 2), 1], [object("Medium", 40, 13, 5, [2, 6], 1), 2],
  [object("Large", 50, 10, 6, [2, 10], 2), 4], [object("Huge", 80, 10, 8, [2, 12], 4), 8],
];
const DEAD = [named("Skeleton"), named("Zombie")];
const STEEDS = ["Griffon", "Peryton", "Dire Wolf", "Rhinoceros"].map(named).sort((a, b) => b.hp * b.melee!.average - a.hp * a.melee!.average);
const each = <T>(n: number, f: () => T): T[] => Array.from({ length: n }, f);

const base = { rounds: 0, hours: 1, corpses: false, wild: false, gold: 0 };
export const SUMMONS: Record<string, Summons> = {
  "Conjure Animals": { ...base, when: "fight", calls: (dice, above) => {
    const [list, n] = dice.pick(BEASTS);
    return many(dice.pick(list), n * (1 + Math.min(3, above >> 1)));
  } },
  "Giant Insect": { ...base, when: "fight", hours: 0, rounds: 100, calls: (dice) => {
    const [name, n] = dice.pick([["Giant Centipede", 10], ["Giant Spider", 3], ["Giant Wasp", 5], ["Giant Scorpion", 1]] as [string, number][]);
    return many(named(name), n);
  } },
  "Animate Objects": { ...base, when: "fight", hours: 0, rounds: 10, calls: (dice, above) => {
    const [m, cost] = dice.pick(OBJECTS);
    return many(m, Math.floor((10 + 2 * above) / cost));
  } },
  "Danse Macabre": { ...base, when: "fight", corpses: true, calls: (dice, above, bodies) => each(Math.min(bodies, 5 + 2 * above), () => dice.pick(DEAD)) },
  "Animate Dead": { ...base, when: "after", hours: 24, corpses: true, calls: (dice, above, bodies) => each(Math.min(bodies, 1 + 2 * above), () => dice.pick(DEAD)) },
  "Create Undead": { ...base, when: "after", hours: 24, corpses: true, gold: 150, calls: (dice, above, bodies) => {
    const sets: [string, number][] = above < 1 ? [["Ghoul", 3]] : above < 2 ? [["Ghoul", 4]] : above < 3 ? [["Ghoul", 5], ["Ghast", 2], ["Wight", 2]] : [["Ghoul", 6], ["Ghast", 3], ["Wight", 3], ["Mummy", 2]];
    const [name, n] = dice.pick(sets);
    return many(named(name), Math.min(n, bodies));
  } },
  // A steed stays until it falls. The Paladin takes the most dangerous one on the list that the Monster Manual has.
  "Find Steed": { ...base, when: "before", hours: Infinity, calls: () => [named("Warhorse")] },
  "Find Greater Steed": { ...base, when: "before", hours: Infinity, calls: () => [STEEDS[0]!] },
  // The four elementals are DL 6, so it takes a 6th level slot.
  "Conjure Elemental": { ...base, when: "before", wild: true, calls: (dice, above) => {
    const list = MONSTERS.filter((m) => m.type === "Elemental" && /^(Air|Earth|Fire|Water) /.test(m.name) && m.dl <= 5 + above);
    return list.length ? [dice.pick(list)] : [];
  } },
};

const ORDINARY = statBonuses({ STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 }, []);
/** The creature, ready to fight beside its caster, who gets the credit for what it does. */
export function conjure(form: Monster, pet: Pet): Character {
  const c = new Character();
  c.build = { ...pet.by.build, name: form.name, cls: "Fighter" };
  c.buildId = pet.by.buildId;
  c.race = pet.by.race;
  c.level = 1;
  c.scores = { STR: form.str, DEX: form.dex, CON: form.con, INT: form.int, WIS: form.wis, CHA: 10 };
  c.bonuses = ORDINARY;
  c.saves = pet.by.saves;
  transform(c, form);
  c.pet = pet;
  return c;
}
/** Small and Medium humanoids leave bodies that can be raised. */
export const leavesBody = (m: Monster) => m.type === "Humanoid" && (m.size === 1 || m.size === 2);
