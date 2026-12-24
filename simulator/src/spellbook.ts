// Which spells a character has ready. Half the picks follow the build's priority list and half are random
// combat spells from the class list, so every combat spell turns up (David). Nothing is cast yet.
import data from "../data/combat-spells.json";
import { hasSpellbook, spellSlots, spells, spellsPrepared } from "../../src/rules";
import type { Character } from "./character";
import type { Dice } from "./rng";
import { SETTINGS } from "./settings";
import { spellByName } from "./spells";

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
function pick(c: Character, level: number, have: string[], dice: Dice, allowed: string[] | null): string | null {
  const ok = (s: string) => !have.includes(s) && (!allowed || allowed.includes(s));
  const next = c.build.spells?.[level]?.find(ok) ?? null;
  const pool = POOL[c.build.cls]![level]!;
  const random = () => randomNew(allowed ? pool.filter((s) => allowed.includes(s)) : pool, have, dice);
  return dice.next() < SETTINGS.randomSpells ? (random() ?? next) : (next ?? random());
}

const slotLevels = (c: Character, level: number) => spellSlots(c.build.cls, level).length;

/** Spells a Wizard or Bard adds to the spellbook on reaching a level. */
export function learn(c: Character, level: number, dice: Dice): void {
  if (!hasSpellbook(c.build.cls)) return;
  const count = level === 1 ? Math.max(0, c.bonuses.languages) : 1;
  for (let i = 0; i < count; i++)
    for (let l = slotLevels(c, level); l >= 1; l--) {
      const s = pick(c, l, c.known, dice, null);
      if (s) {
        c.known.push(s);
        break;
      }
    }
  const secret = c.build.secrets ? [4, 8, 12, 16, 19].indexOf(level) : -1;
  if (secret < 0) return;
  const top = slotLevels(c, level);
  const chosen = c.build.secrets![secret]!;
  const random = randomNew(ANY[1 + ((dice.next() * top) | 0)]!, c.known, dice);
  const s = dice.next() < SETTINGS.randomSpells || c.known.includes(chosen) ? random : chosen;
  if (s) c.known.push(s);
}

/** Prepares one spell of each level the character can cast, highest first, then a second of each, up to the limit. */
export function prepare(c: Character, dice: Dice): void {
  fill(c, dice);
  c.ready = c.prepared.flatMap((s) => spellByName.get(s) ?? []);
}
function fill(c: Character, dice: Dice): void {
  c.prepared.length = 0;
  const limit = spellsPrepared(c.build.cls, c.level);
  const top = slotLevels(c, c.level);
  if (limit === null || top === 0) return;
  const book = hasSpellbook(c.build.cls) ? c.known : null;
  for (let added = true; added && c.prepared.length < limit; ) {
    added = false;
    for (let l = top; l >= 1 && c.prepared.length < limit; l--) {
      const s = pick(c, l, c.prepared, dice, book);
      if (!s) continue;
      c.prepared.push(s);
      added = true;
    }
  }
  // Magical Secrets from other classes' lists fill what is left.
  if (book) for (const s of book) if (c.prepared.length < limit && combatId.has(s) && !c.prepared.includes(s)) c.prepared.push(s);
}
