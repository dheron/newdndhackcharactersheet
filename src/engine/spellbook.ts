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
