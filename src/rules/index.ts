// Typed access to the rules data in ./data. Values come from David's Drive docs;
// each data file names its source. Formulas that combine values (HP, AC, attacks)
// live in the engine and are added in phase 2.
import abilityData from "./data/ability-scores.json";
import classData from "./data/classes.json";
import raceData from "./data/races.json";
import saveData from "./data/saving-throws.json";
import experienceData from "./data/experiences.json";
import expandedExperienceData from "./data/expanded-experiences.json";
import equipmentData from "./data/equipment.json";
import spellData from "./data/spells.json";
import turnUndeadData from "./data/turn-undead.json";
import multiclassData from "./data/multiclass.json";
import spellTextData from "./data/spell-texts.json";
import decisionData from "./data/decisions.json";

export const STATS = ["STR", "DEX", "CON", "INT", "WIS", "CHA"] as const;
export type Stat = (typeof STATS)[number];

export const CLASS_NAMES = ["Fighter", "Barbarian", "Paladin", "Ranger", "Cleric", "Druid", "Bard", "Thief", "Wizard"] as const;
export type ClassName = (typeof CLASS_NAMES)[number];

export const SAVE_KEYS = ["deathParalyze", "magicItem", "petrificationPolymorph", "blastBarrage", "spell"] as const;
export type SaveKey = (typeof SAVE_KEYS)[number];

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 20;

/** Copying spells into and out of a spellbook (Player's Handbook v3, Wizard and Bard). */
export interface SpellCopying {
  docText: string;
  hoursPerLevel: number;
  gpPerLevel: number;
  ownHoursPerLevel: number;
  ownGpPerLevel: number;
}

export interface ClassRules {
  armour: string | null;
  weapons: string | null;
  experiences: { docText: string | null; fixed: string[]; total: number | null };
  /** Classes with a spellbook (Wizard, Bard). */
  knownSpells?: { docText: string; copying: SpellCopying };
  /** Spells prepared: base plus class level, or plus half class level rounded up (Player's Handbook v3). */
  prepared?: { docText: string; base: number; halfLevel: boolean };
  xp: number[];
  attackBonus: number[];
  spellAttack?: number[];
  hp: string[];
  spellSlots?: number[][];
  cantrips?: Record<string, number>;
  abilities: Record<string, string[]>;
  /** What to write beside an ability that asks for a choice, keyed by the ability's name. */
  choiceHints?: Record<string, string>;
  /** Ranger: the non-humanoid monster types Favoured Enemy can name (Player's Handbook v3). */
  favouredEnemyTypes?: string[];
}

export interface RaceRules {
  name: string;
  modifiers: Partial<Record<Stat, number>>;
  /** Movement in feet. */
  move: number;
  chooseTwo?: boolean;
  traits: string[];
  saveBonus: Partial<Record<SaveKey, number>>;
  situational: { save: SaveKey | null; text: string }[];
  bonusExperiences: string[];
  bonusExperienceChoices?: number;
  xpBonusPercent?: number;
}

export interface Weapon {
  name: string;
  category: "Simple" | "Martial";
  cost: number | null;
  type: string | null;
  damage: string | null;
  range: string | null;
  traits: string[];
  typeSource?: string;
}

export interface Armour {
  name: string;
  group: "Shield" | "Light" | "Medium" | "Heavy";
  cost: number | null;
  acText: string;
  baseAC: number | null;
  acBonus: number | null;
  dexCap: number | null;
  strReq: number | null;
  notes: string | null;
}

export const SOURCES = {
  abilityScores: abilityData.source,
  classes: classData.source,
  races: raceData.source,
  savingThrows: saveData.source,
  experiences: experienceData.source,
  expandedExperiences: expandedExperienceData.source,
  equipment: equipmentData.source,
  turnUndead: turnUndeadData.source,
  multiclass: multiclassData.source,
  spellTexts: spellTextData.source,
  decisions: decisionData.source,
};

/** Rules David decided in chat that are not yet in the Drive docs. */
export const decisions = decisionData as typeof decisionData & {
  spellcasting: Partial<Record<ClassName, { spellAttackBase: string; spellAttackStat: Stat | null; potency: "arcane" | "divine" }>>;
};

export const classes = classData.classes as Record<ClassName, ClassRules>;
export const races = raceData.races as RaceRules[];
export const weapons = equipmentData.weapons as Weapon[];
export const armour = equipmentData.armour as Armour[];
export const startingOptions = equipmentData.startingOptions.classes as Record<ClassName, { choiceOne: string[]; choiceTwo: string[] }>;
export const experiences = experienceData;

/** The Expanded Experiences doc: DnD core skills, default examples, and Sections 1 to 4. */
export const expandedExperiences = expandedExperienceData as {
  source: string;
  coreSkills: string[];
  defaultExamples: string[];
  sections: { number: number; title: string; groups: { title: string; items: string[] }[] }[];
};
export const spells = spellData.classes as Partial<Record<ClassName, { source: string; levels: Record<string, string[]> }>>;
export const turnUndead = turnUndeadData;
export const multiclass = multiclassData;

export interface SpellText {
  /** "Cantrip", "1st" ... "9th", as the Spell Compendium writes it. */
  level: string;
  school: string;
  duration: string | null;
  /** Class tags from the compendium, e.g. "Wi 3, Dr 3". */
  classes: string;
  /** The spell's text, with the doc's **bold** and *italic* marks. */
  text: string;
}

export const spellTexts = spellTextData.spells as Record<string, SpellText>;

const abilityTables = abilityData as unknown as Record<Stat, Record<string, number[]>> & { minScore: number; maxScore: number };

function checkLevel(level: number): number {
  if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
    throw new RangeError(`Level must be a whole number from ${MIN_LEVEL} to ${MAX_LEVEL}, got ${level}`);
  }
  return level - 1;
}

/** Look up one column of the Ability Score Tables. Scores outside 3 to 24 are an error. */
export function abilityValue(stat: Stat, column: string, score: number): number {
  const table = abilityTables[stat]?.[column];
  if (!Array.isArray(table)) throw new Error(`No ${column} column for ${stat}`);
  if (!Number.isInteger(score) || score < abilityTables.minScore || score > abilityTables.maxScore) {
    throw new RangeError(`Score must be a whole number from ${abilityTables.minScore} to ${abilityTables.maxScore}, got ${score}`);
  }
  const value = table[score - abilityTables.minScore];
  if (value === undefined) throw new Error(`Missing ${stat} ${column} value for score ${score}`);
  return value;
}

export function isWarrior(cls: ClassName): boolean {
  return (abilityData.CON.warriorClasses as string[]).includes(cls);
}

export function saveTargets(cls: ClassName, level: number): Record<SaveKey, number> {
  const row = (saveData.classes as Record<ClassName, number[][]>)[cls][checkLevel(level)];
  if (!row) throw new Error(`No saves for ${cls} level ${level}`);
  return Object.fromEntries(SAVE_KEYS.map((key, i) => [key, row[i]])) as Record<SaveKey, number>;
}

export function attackBonus(cls: ClassName, level: number): number {
  return classes[cls].attackBonus[checkLevel(level)]!;
}

export function spellSlots(cls: ClassName, level: number): number[] {
  return classes[cls].spellSlots?.[checkLevel(level)] ?? [];
}

/** Cantrips known at a level: the last entry at or below that level, or 0. */
export function cantripsKnown(cls: ClassName, level: number): number {
  checkLevel(level);
  let count = 0;
  for (const [from, n] of Object.entries(classes[cls].cantrips ?? {})) {
    if (Number(from) <= level) count = Math.max(count, n);
  }
  return count;
}

/** Class abilities gained at or below a level, in level order. */
export function abilitiesUpTo(cls: ClassName, level: number): { level: number; text: string }[] {
  checkLevel(level);
  return Object.entries(classes[cls].abilities)
    .map(([lvl, list]) => ({ lvl: Number(lvl), list }))
    .filter(({ lvl }) => lvl <= level)
    .sort((a, b) => a.lvl - b.lvl)
    .flatMap(({ lvl, list }) => list.map((text) => ({ level: lvl, text })));
}

/** Classes that keep a spellbook: Wizard and Bard (Player's Handbook v3). */
export const hasSpellbook = (cls: ClassName) => Boolean(classes[cls].knownSpells);

/**
 * Spells in a Wizard's or Bard's spellbook from levelling: the languages known at 1st level, plus
 * one spell with each level (Player's Handbook v3; Classes v4 for the Wizard). Known languages is
 * the INT Languages column of Ability Score Tables v4, plus any class language (Thieves' Cant). Spells copied later, and a Bard's Magical
 * Secrets, come on top.
 */
export function spellbookSize(level: number, intScore: number, classLanguageCount = 0): number {
  checkLevel(level);
  return abilityValue("INT", "languages", intScore) + classLanguageCount + (level - 1);
}

/**
 * Languages a class gives on top of the INT count (David: Thieves' Cant comes on top). A Wizard/Thief
 * knows one more language, so starts with one more spell in the spellbook.
 */
export function classLanguages(classNames: ClassName[]): string[] {
  const languages = new Set<string>(decisions.notOnAbilityList.languages);
  return classNames.flatMap((cls) => abilitiesUpTo(cls, 1).map((a) => a.text)).filter((t) => languages.has(t));
}

/** How many spells a caster can prepare at a class level, or null for a class that casts no spells. */
export function spellsPrepared(cls: ClassName, level: number): number | null {
  checkLevel(level);
  const p = classes[cls].prepared;
  if (!p) return null;
  return p.base + (p.halfLevel ? Math.ceil(level / 2) : level);
}

/** Hit die size from the level 1 HP column ("1d10" gives 10). */
export function hitDie(cls: ClassName): number {
  const match = /^1d(\d+)$/.exec(classes[cls].hp[0] ?? "");
  if (!match) throw new Error(`Unexpected level 1 HP for ${cls}: ${classes[cls].hp[0]}`);
  return Number(match[1]);
}

export function raceByName(name: string): RaceRules {
  const race = races.find((r) => r.name === name);
  if (!race) throw new Error(`Unknown race ${name}`);
  return race;
}
