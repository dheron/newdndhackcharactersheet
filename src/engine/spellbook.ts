// Copying spells for classes with a spellbook (Wizard, Bard), Player's Handbook v3: from another
// spellbook of the same class or from a scroll into the character's spellbook, or from the
// character's spellbook into another book. Costs are per spell level, in classes.json.
import { classes, spells, spellTexts, type ClassName } from "../rules";
import { gpToCopper, pay } from "./coins";
import type { Character } from "../model/character";

/** "book": another spellbook of the class. "scroll": a scroll. "own": the character's spell into another book. */
export type CopySource = "book" | "scroll" | "own";

/** A spell's level on the class's list, else its level in the Spell Compendium (a scroll spell from another list). */
export function spellLevelOf(name: string, cls: ClassName): number | null {
  for (const [lvl, list] of Object.entries(spells[cls]?.levels ?? {})) if (list.includes(name)) return Number(lvl);
  const m = /^(\d+)/.exec(spellTexts[name]?.level ?? "");
  return m ? Number(m[1]) : null;
}

/** Highest spell level the class has slots for. */
const maxSpellLevel = (cls: ClassName) => Math.max(0, ...(classes[cls].spellSlots ?? []).map((row) => row.length));

/** Whether a spellbook class can hold the spell: its level is one the class has slots for. */
export function fitsSpellbook(name: string, cls: ClassName): boolean {
  const level = spellLevelOf(name, cls);
  return level !== null && level <= maxSpellLevel(cls);
}

/**
 * Removes spellbook spells that none of the character's spellbook classes can hold. A spell
 * that moved above a class's highest slot level (Feeblemind left the Bard list for 8th level,
 * spellbooks of 24 December 2026) leaves a saved character's spellbook and prepared lists.
 */
export function dropUnfitSpells(c: Character): Character {
  const bookClasses = c.classes.filter((cls) => classes[cls].knownSpells);
  if (bookClasses.length === 0) return c;
  const fits = (s: string) => bookClasses.some((cls) => fitsSpellbook(s, cls));
  if (c.knownSpells.every(fits)) return c;
  const casting = { ...c.play.casting };
  for (const cls of bookClasses) {
    const cp = casting[cls];
    if (cp) casting[cls] = { ...cp, prepared: cp.prepared.filter((s) => !c.knownSpells.includes(s) || fitsSpellbook(s, cls)) };
  }
  return {
    ...c,
    knownSpells: c.knownSpells.filter(fits),
    levelUps: c.levelUps.map((u) => ({ ...u, knownSpells: u.knownSpells.filter(fits) })),
    play: { ...c.play, casting },
  };
}

/** Hours and gp for copying one spell of the given level. */
export function copyCost(cls: ClassName, source: CopySource, spellLevel: number): { hours: number; gp: number } {
  const rules = classes[cls].knownSpells?.copying;
  if (!rules) throw new Error(`${cls} has no spellbook`);
  return source === "own"
    ? { hours: rules.ownHoursPerLevel * spellLevel, gp: rules.ownGpPerLevel * spellLevel }
    : { hours: rules.hoursPerLevel * spellLevel, gp: rules.gpPerLevel * spellLevel };
}

/**
 * Records a copy: pays the gp from the coins on hand and, unless the spell went into another book,
 * adds it to the spellbook. Returns null when the coins on hand are not enough.
 */
export function recordCopy(c: Character, cls: ClassName, spell: string, level: number, source: CopySource): Character | null {
  const coins = pay(c.play.coins, gpToCopper(copyCost(cls, source, level).gp));
  if (!coins) return null;
  const knownSpells = source === "own" || c.knownSpells.includes(spell) ? c.knownSpells : [...c.knownSpells, spell];
  return { ...c, knownSpells, play: { ...c.play, coins } };
}
