// Spell scrolls. A scroll holds one spell and is used only by someone with a level in a class that has it on its list. The spell level does not matter (Player's Handbook v3).
import type { ClassName } from "../../src/rules";
import { levelIn, type Character } from "./character";
import type { Dice } from "./rng";
import type { Book } from "./spellbook";
import { EVERY, SPELLS, onList, spellByName } from "./spells";

/** Spell levels of a scroll by rarity: the scroll lines of Tables A to F in Loot and Magic Item Economy, with their shares of the d100. */
export const SCROLL_LEVELS: [level: number, share: number][][] = [
  [[1, 14], [2, 12], [3, 8]], [[2, 4], [3, 8], [4, 16], [5, 4]], [[4, 6], [5, 14], [6, 14]], [[6, 10], [7, 22]], [[7, 10], [8, 24], [9, 6]], [[9, 14]],
];
/** cast: its place in SPELLS, or -1 if the spell does nothing in the simulator. */
export interface Scroll { name: string; level: number; cast: number; /** Written by the party, so not for copying into a spellbook. */ made?: boolean }

export function scroll(rarity: number, dice: Dice): Scroll {
  const rows = SCROLL_LEVELS[rarity]!;
  let n = dice.next() * rows.reduce((t, r) => t + r[1], 0);
  const level = (rows.find((r) => (n -= r[1]) < 0) ?? rows[0]!)[0];
  const name = dice.pick(EVERY[level]!);
  return { name, level, cast: spellByName.get(name) ?? -1 };
}
const listed = (cls: ClassName, x: Scroll) => onList(cls, x.name);
const reaches = (b: Book, x: Scroll) => b.slotsMax.length >= x.level;
/** On the list of one of its classes, of any level, or in its spellbook. A Thief of 10th level can use any magic item. */
export const canRead = (c: Character, x: Scroll) =>
  levelIn(c, "Thief") >= 10 || c.classes.some((cls) => listed(cls, x)) || c.known.includes(x.name) || (c.two !== null && c.two.known.includes(x.name));
/** Is this a spell the spellbook could take? A scroll has no class, so any list will do. */
export const canCopy = (b: Book, x: Scroll) => (b.castAs === "Wizard" || b.castAs === "Bard") && reaches(b, x) && !b.known.includes(x.name);
/** On the list of the book's own class. */
export const ownList = (b: Book, x: Scroll) => listed(b.castAs, x);

/** The spells on each class's list, by their place in SPELLS: looking a name up for every scroll in every fight is slow. */
const LISTED = new Map<ClassName, boolean[]>();
function listOf(cls: ClassName): boolean[] {
  let list = LISTED.get(cls);
  if (!list) LISTED.set(cls, (list = SPELLS.map((s) => onList(cls, s.name))));
  return list;
}

/** Works out which scrolls each character can read. They count as spells it has ready. Reactions are too quick for a scroll. */
export function unroll(party: Character[], scrolls: Scroll[]): void {
  // A second scroll of the same spell changes nothing about who can read it.
  const kinds: Scroll[] = [];
  const met = new Set<number>();
  for (const x of scrolls) {
    if (met.has(x.cast) || !SPELLS[x.cast] || SPELLS[x.cast]!.use === "react") continue;
    met.add(x.cast);
    kinds.push(x);
  }
  for (const c of party) {
    if (c.shape) continue;
    if (!scrolls.length && !c.reads.length && !c.copies.length) continue;
    if (c.reads.length) c.ready = c.ready.filter((id) => !c.reads.includes(SPELLS[id]!));
    c.reads.length = c.copies.length = 0;
    const lists = c.classes.map(listOf);
    for (const x of kinds) {
      if (!lists.some((l) => l[x.cast]) && !canRead(c, x)) continue;
      const s = SPELLS[x.cast]!;
      if (c.ready.includes(x.cast)) c.copies.push(s);
      else {
        c.reads.push(s);
        c.ready.push(x.cast);
      }
    }
  }
}
