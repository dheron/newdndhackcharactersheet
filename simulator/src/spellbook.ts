// Which spells a character has ready. Half the picks follow the build's priority list and half are random
// combat spells from the class list, so every combat spell turns up (David). Nothing is cast yet.
import data from "../data/combat-spells.json";
import { hasSpellbook, spellSlots, spells, spellsPrepared, type ClassName } from "../../src/rules";
import type { Build } from "./builds";
import type { Character } from "./character";
import type { Dice } from "./rng";
import { SETTINGS } from "./settings";
import { SPELLS, spellByName, type Spell } from "./spells";

/** One spellcasting class: its spells and its slots. A character is its own first book. */
export interface Book {
  castAs: ClassName;
  castLevel: number;
  /** Whose spell priorities it follows. */
  castStyle: Build;
  known: string[];
  prepared: string[];
  /** The prepared spells the simulator can cast. Only used for a second class. */
  own: Spell[];
  slots: number[];
  slotsMax: number[];
  spellAttack: number;
  potency: number;
}

export const COMBAT_SPELLS: string[] = Object.values(data.groups).flat();
const combatId = new Map(COMBAT_SPELLS.map((s, i) => [s, i]));
export const combatSpellId = (name: string) => combatId.get(name) ?? -1;

/** Combat spells by class, then by spell level (1 to 9). */
const POOL = Object.fromEntries(
  Object.entries(spells).map(([cls, c]) => [cls, Array.from({ length: 10 }, (_, l) => (l === 0 ? [] : (c!.levels[String(l)] ?? []).filter((s) => combatId.has(s))))]),
) as Record<string, string[][]>;
/** Every class's combat spells of one level, for Magical Secrets. */
const ANY = Array.from({ length: 10 }, (_, l) => [...new Set(Object.values(POOL).flatMap((p) => p[l]!))]);

function randomNew(pool: string[], have: string[], dice: Dice): string | null {
  const left = pool.filter((s) => !have.includes(s));
  return left.length ? dice.pick(left) : null;
}

/** One pick at a spell level: the next on the priority list, or a random combat spell. */
function pick(c: Book, level: number, have: string[], dice: Dice, allowed: string[] | null): string | null {
  const ok = (s: string) => !have.includes(s) && (!allowed || allowed.includes(s));
  const next = c.castStyle.spells?.[level]?.find(ok) ?? null;
  const pool = POOL[c.castAs]![level]!;
  const random = () => randomNew(allowed ? pool.filter((s) => allowed.includes(s)) : pool, have, dice);
  return dice.next() < SETTINGS.randomSpells ? (random() ?? next) : (next ?? random());
}

/** Defence comes first (David): every caster of the class learns and prepares these as soon as it can. */
export const STAPLES: Partial<Record<ClassName, string[]>> = {
  Wizard: ["Shield", "Mage Armor", "Counterspell"], Druid: ["Barkskin"], Ranger: ["Barkskin"], Cleric: ["Shield of Faith"], Paladin: ["Shield of Faith"], Bard: ["Mirror Image"],
};
const staple = (c: Book, have: string[], from: string[] | null, top: number, sneaks: boolean) =>
  // A caster who can Backstab wants to be unseen.
  (sneaks && hasSpellbook(c.castAs) ? [...(STAPLES[c.castAs] ?? []), "Invisibility"] : STAPLES[c.castAs])?.find((s) => !have.includes(s) && (!from || from.includes(s)) && SPELLS[spellByName.get(s)!]!.level <= top);
const slotLevels = (c: Book, level: number) => spellSlots(c.castAs, level).length;

/** Spells a Wizard or Bard adds to the spellbook on reaching a level. */
export function learn(who: Character, c: Book, level: number, dice: Dice): void {
  if (!hasSpellbook(c.castAs)) return;
  const count = level === 1 ? Math.max(0, who.bonuses.languages) : 1;
  for (let i = 0; i < count; i++) {
    const first = staple(c, c.known, null, slotLevels(c, level), who.backstab > 1);
    if (first) {
      c.known.push(first);
      continue;
    }
    for (let l = slotLevels(c, level); l >= 1; l--) {
      const s = pick(c, l, c.known, dice, null);
      if (s) {
        c.known.push(s);
        break;
      }
    }
  }
  const secret = c.castStyle.secrets ? [4, 8, 12, 16, 19].indexOf(level) : -1;
  if (secret < 0) return;
  const top = slotLevels(c, level);
  const chosen = c.castStyle.secrets![secret]!;
  const random = randomNew(ANY[1 + ((dice.next() * top) | 0)]!, c.known, dice);
  const s = dice.next() < SETTINGS.randomSpells || c.known.includes(chosen) ? random : chosen;
  if (s) c.known.push(s);
}

/** Prepares one spell of each level the character can cast, highest first, then a second of each, up to the limit. */
export function prepare(c: Character, dice: Dice): void {
  fill(c, dice, [], c.backstab > 1);
  if (c.two) fill(c.two, dice, c.prepared, c.backstab > 1);
  c.reads.length = c.copies.length = 0;
  c.usual = null;
  gather(c);
}
/** The spells it has ready: the prepared ones, and any it can read from a scroll. */
function gather(c: Character): void {
  c.ready = [...c.prepared, ...(c.two?.prepared ?? [])].flatMap((s) => spellByName.get(s) ?? []);
  for (const s of c.reads) if (!c.ready.includes(spellByName.get(s.name)!)) c.ready.push(spellByName.get(s.name)!);
  if (c.two) c.two.own = c.two.prepared.flatMap((s) => SPELLS[spellByName.get(s) ?? -1] ?? []);
}
/** The book in which this character can prepare a spell at a long rest. Only Wizards and Bards are limited to a spellbook: everyone else has the whole class list (David). */
export function canPrepare(c: Character, name: string): Book | null {
  const { level } = SPELLS[spellByName.get(name)!]!;
  for (const b of [c, c.two]) if (b && !hasSpellbook(b.castAs) && spellsPrepared(b.castAs, b.castLevel) && level <= slotLevels(b, b.castLevel) && POOL[b.castAs]?.[level]?.includes(name)) return b;
  return null;
}
/** Prepares a spell the party needs today, in place of the last one chosen. The usual ones are back after the next long rest. */
export function prepareToday(c: Character, name: string): boolean {
  const b = canPrepare(c, name);
  if (!b) return false;
  if (b.prepared.includes(name)) return true;
  c.usual ??= [[...c.prepared], [...(c.two?.prepared ?? [])]];
  if (b.prepared.length >= spellsPrepared(b.castAs, b.castLevel)!) b.prepared.pop();
  b.prepared.unshift(name);
  gather(c);
  return true;
}
/** Back to the usual spells. */
export function prepareUsual(c: Character): void {
  if (!c.usual) return;
  c.prepared = c.usual[0];
  if (c.two) c.two.prepared = c.usual[1];
  c.usual = null;
  gather(c);
}
/** not: spells the other class has ready already. */
function fill(c: Book, dice: Dice, not: string[], sneaks: boolean): void {
  c.prepared.length = 0;
  const limit = spellsPrepared(c.castAs, c.castLevel);
  const top = slotLevels(c, c.castLevel);
  if (limit === null || top === 0) return;
  const book = hasSpellbook(c.castAs) ? c.known : null;
  for (let s = staple(c, not, book, top, sneaks); s && c.prepared.length < limit; s = staple(c, [...not, ...c.prepared], book, top, sneaks)) c.prepared.push(s);
  for (let added = true; added && c.prepared.length < limit; ) {
    added = false;
    for (let l = top; l >= 1 && c.prepared.length < limit; l--) {
      const s = pick(c, l, not.length ? [...not, ...c.prepared] : c.prepared, dice, book);
      if (!s) continue;
      c.prepared.push(s);
      added = true;
    }
  }
  // Magical Secrets from other classes' lists fill what is left.
  if (book) for (const s of book) if (c.prepared.length < limit && combatId.has(s) && !c.prepared.includes(s) && !not.includes(s)) c.prepared.push(s);
}
