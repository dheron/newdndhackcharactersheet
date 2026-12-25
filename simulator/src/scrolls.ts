// Spell scrolls. A scroll holds one spell and is used only by someone who can cast that spell (Loot and Magic Item Economy).
import { spells, type ClassName } from "../../src/rules";
import { levelIn, type Character } from "./character";
import type { Dice } from "./rng";
import type { Book } from "./spellbook";
import { SPELLS, spellByName } from "./spells";

/** Spell levels of a scroll by rarity: the scroll lines of Tables A to F in Loot and Magic Item Economy, with their shares of the d100. */
export const SCROLL_LEVELS: [level: number, share: number][][] = [
  [[1, 14], [2, 12], [3, 8]], [[2, 4], [3, 8], [4, 16], [5, 4]], [[4, 6], [5, 14], [6, 14]], [[6, 10], [7, 22]], [[7, 10], [8, 24], [9, 6]], [[9, 14]],
];
/** cast: its place in SPELLS, or -1 if the spell does nothing in the simulator. */
export interface Scroll { name: string; level: number; cast: number }
/** Every spell of each level, on any class's list. */
const ALL: string[][] = Array.from({ length: 10 }, (_, l) => [...new Set(Object.values(spells).flatMap((c) => (l ? (c!.levels[String(l)] ?? []) : [])))].sort());

export function scroll(rarity: number, dice: Dice): Scroll {
  const rows = SCROLL_LEVELS[rarity]!;
  let n = dice.next() * rows.reduce((t, r) => t + r[1], 0);
  const level = (rows.find((r) => (n -= r[1]) < 0) ?? rows[0]!)[0];
  const name = dice.pick(ALL[level]!);
  return { name, level, cast: spellByName.get(name) ?? -1 };
}
/** The spells on each class's list. */
const LISTS = new Map(Object.entries(spells).map(([cls, c]) => [cls, new Set(Object.values(c!.levels).flat())]));
const listed = (cls: ClassName, x: Scroll) => LISTS.get(cls)?.has(x.name) ?? false;
const reaches = (b: Book, x: Scroll) => b.slotsMax.length >= x.level;
/** On the list of one of its classes, or in its spellbook, and of a level that class can cast. A Thief of 10th level can use any magic item. */
export const canRead = (c: Character, x: Scroll) =>
  levelIn(c, "Thief") >= 10 || (reaches(c, x) && (listed(c.castAs, x) || c.known.includes(x.name))) || (c.two !== null && reaches(c.two, x) && (listed(c.two.castAs, x) || c.two.known.includes(x.name)));
/** Is this a spell the spellbook could take? A scroll has no class, so any list will do. */
export const canCopy = (b: Book, x: Scroll) => (b.castAs === "Wizard" || b.castAs === "Bard") && reaches(b, x) && !b.known.includes(x.name);
/** On the list of the book's own class. */
export const ownList = (b: Book, x: Scroll) => listed(b.castAs, x);

/** Works out which scrolls each character can read. They count as spells it has ready. Reactions are too quick for a scroll. */
export function unroll(party: Character[], scrolls: Scroll[]): void {
  for (const c of party) {
    if (c.shape) continue;
    if (!scrolls.length && !c.reads.length && !c.copies.length) continue;
    if (c.reads.length) c.ready = c.ready.filter((id) => !c.reads.includes(SPELLS[id]!));
    c.reads.length = c.copies.length = 0;
    // Most characters cast nothing.
    if (!c.slotsMax.length && !c.two && levelIn(c, "Thief") < 10) continue;
    for (const x of scrolls) {
      const s = SPELLS[x.cast];
      if (!s || s.use === "react" || !canRead(c, x)) continue;
      if (c.reads.includes(s)) continue;
      if (c.ready.includes(x.cast)) c.copies.push(s);
      else {
        c.reads.push(s);
        c.ready.push(x.cast);
      }
    }
  }
}
