// Everything the sheet shows that is worked out from the saved character and the rules data.
import { classes, decisions, isWarrior, raceByName, spellSlots, turnUndead, type ClassName, type Stat } from "../rules";
import { finalScores, racialModifiers } from "../engine/abilities";
import { armourClass, deriveSheet, level1Hp, weaponLine, type ClassLevel } from "../engine/derive";
import { totalHp } from "../engine/levels";
import { classesLabel } from "../engine/multiclass";
import { experienceSlotsFor } from "../creation/draft";
import { parseItem, rolledScores, type Character, type WeaponRow } from "../model/character";
import { armour as armourList, weapons as weaponList } from "../rules";
import { cannotWearReason, classesForbidding, isRangedWeapon, offHandProblem, restrictionsFor, weaponWarning, type Restriction } from "../engine/equipment";

export type ItemKind = "armour" | "shield" | "melee" | "ranged";

const lower = (s: string) => s.trim().toLowerCase();

/** What an inventory line is, if it is something the character can equip. */
export function equippable(line: string): { kind: ItemKind; name: string } | null {
  const { name } = parseItem(line);
  const a = armourList.find((x) => lower(x.name) === lower(name) && (x.baseAC !== null || x.group === "Shield"));
  if (a) return { kind: a.group === "Shield" ? "shield" : "armour", name: a.name };
  const w = weaponList.find((x) => lower(x.name) === lower(name));
  if (w) return { kind: isRangedWeapon(w) ? "ranged" : "melee", name: w.name };
  return null;
}

export function isEquipped(c: Character, item: { kind: ItemKind; name: string }): boolean {
  if (item.kind === "armour") return c.play.armour === item.name;
  if (item.kind === "shield") return c.play.shield;
  return (item.kind === "melee" ? c.play.melee : c.play.ranged).some((r) => r.name === item.name);
}

/** Equip or unequip an inventory item. Equipping a weapon uses the first empty row of its kind. */
export function toggleEquip(c: Character, item: { kind: ItemKind; name: string }): Character {
  const play = { ...c.play };
  const on = isEquipped(c, item);
  if (item.kind === "armour") play.armour = on ? null : item.name;
  else if (item.kind === "shield") play.shield = !on;
  else {
    const key = item.kind;
    const rows = play[key].map((r) => ({ ...r }));
    if (on) {
      const i = rows.findIndex((r) => r.name === item.name);
      rows[i] = { name: "", magic: 0, note: "" };
    } else {
      const i = rows.findIndex((r) => !r.name);
      if (i < 0) return c;
      rows[i] = { name: item.name, magic: 0, note: "" };
    }
    play[key] = rows;
  }
  return { ...c, play };
}

/** Why an item cannot be equipped right now, or null. */
export function equipBlocked(c: Character, item: { kind: ItemKind; name: string }): string | null {
  if (isEquipped(c, item)) return null;
  // Armour the classes do not allow can still be equipped; the AC note warns (David).
  if (item.kind === "armour" || item.kind === "shield") return null;
  const rows = item.kind === "melee" ? c.play.melee : c.play.ranged;
  return rows.some((r) => !r.name) ? null : `No free ${item.kind} weapon row`;
}

/** Inventory items of a kind, for the armour and weapon dropdowns (each name once). */
/** How many of a weapon or armour the inventory holds ("2 x Dagger" counts 2). */
export function inventoryCount(c: Character, name: string): number {
  return c.play.inventory.reduce((n, line) => (equippable(line)?.name === name ? n + parseItem(line).count : n), 0);
}

export function inventoryOf(c: Character, kind: ItemKind): string[] {
  const names = c.play.inventory.map(equippable).filter((x): x is { kind: ItemKind; name: string } => x !== null && x.kind === kind).map((x) => x.name);
  return [...new Set(names)];
}

function abilityOff(restrictions: Restriction[], cls: ClassName, text: string): string | null {
  const r = restrictions.find((x) => x.cls === cls && (x.abilities === "all" || x.abilities.some((name) => text.startsWith(name))));
  return r ? r.reason : null;
}

export function characterScores(c: Character): Record<Stat, number> {
  return finalScores(rolledScores(c.rolls), racialModifiers(raceByName(c.race), c.raceChoices));
}

export function alignmentShort(name: string): string {
  return decisions.alignments.list.find((a) => a.name === name)?.short ?? name;
}

export interface WeaponRowView {
  row: WeaponRow;
  /** Null for an empty row. */
  line: ReturnType<typeof weaponLine> | null;
  /** Set when none of the character's classes may use this weapon. */
  warning: string | null;
}

export function classLevels(c: Character): ClassLevel[] {
  return c.classes.map((cls, i) => ({ cls, level: c.levels[i] ?? 1 }));
}

/** "Fighter 1" or "Fighter 1 / Thief 1". */
export function classAndLevel(c: Character): string {
  return classLevels(c)
    .map((x) => `${x.cls} ${x.level}`)
    .join(" / ");
}

const RULES = new Set<string>(decisions.notOnAbilityList.rules);
const LANGUAGES = new Set<string>(decisions.notOnAbilityList.languages);

/** Class abilities and race traits that are rules or languages are left off the Abilities list (David). */
export function isAbility(text: string): boolean {
  return !RULES.has(text) && !LANGUAGES.has(text);
}

/** Every Experience the character has: from class and race, chosen at creation, and written in since. */
export function allExperiences(c: Character): string[] {
  return [...experienceSlotsFor(c.classes, c.race).fixed, ...c.experiences, ...c.play.extraExperiences.filter((e) => e.trim() !== "")];
}

const UPGRADES = decisions.abilityUpgrades;
/** The upgrade group an ability belongs to: a prefix, or a pattern when the entry starts with "^". */
const groupOf = (text: string, prefixes: string[]) => prefixes.find((p) => (p.startsWith("^") ? new RegExp(p).test(text) : text.startsWith(p))) ?? null;

/**
 * A class's abilities as they stand now: an improved ability replaces its older line, a repeated
 * one is counted ("Extra Attack (x2)"), and some are shown once (decisions.json, abilityUpgrades).
 */
export function currentAbilities(list: { cls: ClassName; text: string }[]): { cls: ClassName; text: string }[] {
  const out: { cls: ClassName; text: string; key: string | null; count: number }[] = [];
  for (const a of list) {
    const replace = groupOf(a.text, UPGRADES.replace);
    const count = groupOf(a.text, UPGRADES.count);
    const once = groupOf(a.text, UPGRADES.once);
    const key = replace ?? count ?? once;
    const existing = key ? out.find((o) => o.cls === a.cls && o.key === key) : undefined;
    if (!existing) out.push({ ...a, key, count: 1 });
    else if (replace) existing.text = a.text;
    else if (count) existing.count += 1;
  }
  return out.map((o) => ({ cls: o.cls, text: o.count > 1 ? `${o.text} (x${o.count})` : o.text }));
}

/**
 * What the sheet writes for an ability (David: names only on the sheet and in print, the full text
 * on hover, like spells). "Name - description" shows the name; so does "Name: description" when
 * the part before the colon is a short name (three words at most, starting with a capital).
 * Anything else shows whole. `card` is what the hover card shows, or null when the name is the text.
 */
export function abilityParts(text: string): { name: string; card: string | null } {
  const dash = text.indexOf(" - ");
  if (dash > 0) return { name: text.slice(0, dash), card: text.slice(dash + 3) };
  const colon = text.indexOf(": ");
  const head = colon > 0 ? text.slice(0, colon) : "";
  if (head && /^[A-Z]/.test(head) && head.split(" ").length <= 3) return { name: head, card: text };
  return { name: text, card: null };
}

export const abilityName = (text: string) => abilityParts(text).name;

type AbilityLine = { raw: string; text: string; name: string; card: string | null; off: string | null };

/** Lines with the same name (Savage Blows at 9th and 13th, Wild Shape and its Swim line) become one, their cards joined. */
function mergeByName(lines: AbilityLine[]): AbilityLine[] {
  const out: AbilityLine[] = [];
  for (const l of lines) {
    const same = out.find((o) => o.name === l.name);
    if (!same) out.push({ ...l });
    else {
      same.card = [same.card ?? same.text, l.card ?? l.text].join("\n");
      same.off = same.off ?? l.off;
    }
  }
  return out;
}

/** Abilities that ask the player to write a choice next to them, with the box's label (Player's Handbook v3). */
export function takesNote(abilityText: string): string | null {
  if (abilityText.startsWith("Natural Explorer")) return "Terrain";
  if (abilityText.startsWith("Favoured Enemy")) return "Enemy";
  return null;
}

/** The handbook's description of what may be chosen for an ability, if the class data has one. */
export function choiceHint(abilityText: string): string | undefined {
  for (const cls of Object.values(classes)) for (const [name, hint] of Object.entries(cls.choiceHints ?? {})) if (abilityText.startsWith(name)) return hint;
  return undefined;
}

export function sheetFor(c: Character) {
  const scores = characterScores(c);
  const fighter = c.classes.includes("Fighter");
  const sheet = deriveSheet({ race: c.race, classes: classLevels(c), scores, armour: c.play.armour, shield: c.play.shield, weapons: [], specialization: c.specialization });
  const ac = armourClass(c.classes, c.play.armour, c.play.shield, sheet.bonuses.ac);
  // Two-weapon fighting (Player's Handbook v3): the off-hand attack adds no STR damage bonus unless it is
  // negative. A Ranger's Two-Handed Fighting replaces that rule (STR applies, no Light limit) unless armour
  // switches the ability off. The off-hand hit bonus is the same as any weapon's (David).
  const restrictionsNow = restrictionsFor(c.classes, c.play.armour);
  const twoHandedFighting = c.classes.includes("Ranger") && !restrictionsNow.some((r) => r.cls === "Ranger" && (r.abilities === "all" || r.abilities.includes("Two-Handed Fighting")));
  const mainHands = c.play.melee.filter((r) => r.name && !r.offHand).map((r) => r.name);
  const rows = (list: WeaponRow[], melee: boolean): WeaponRowView[] =>
    list.map((row) => {
      if (!row.name) return { row, line: null, warning: null };
      const offHand = melee && Boolean(row.offHand);
      // A weapon the classes do not allow gets no class Attack Bonus, only the ability score bonus (Player's Handbook v3).
      const notAllowed = weaponWarning(c.classes, c.race, row.name);
      const bonuses = offHand && !twoHandedFighting ? { ...sheet.bonuses, damage: Math.min(0, sheet.bonuses.damage) } : sheet.bonuses;
      const line = weaponLine(row.name, notAllowed ? 0 : sheet.attackBonus, bonuses, fighter ? c.specialization : null, row.magic);
      const pairProblem = offHand ? offHandProblem(row.name, mainHands, twoHandedFighting) : null;
      const warnings = [notAllowed && `${notAllowed}: no class Attack Bonus`, pairProblem && `Off-hand: ${pairProblem}`].filter(Boolean);
      return { row, line, warning: warnings.length ? warnings.join("; ") : null };
    });
  const { fixed } = experienceSlotsFor(c.classes, c.race);
  // The CON column(s) the character's classes use, for the HP per hit die box.
  const conColumns = [...new Set(c.classes.map((cls) => (isWarrior(cls) ? sheet.bonuses.hpPerHitDieWarrior : sheet.bonuses.hpPerHitDie)))];
  const multi = c.classes.length > 1;
  const restrictions = restrictionsFor(c.classes, c.play.armour);
  const gear = gearRules(c, sheet.casters.map((x) => x.cls), restrictions);
  // Barbarian Danger Sense from 3rd level (Player's Handbook v3): double DEX bonus on Blast/Barrage
  // saves, so the DEX bonus is added a second time; switched off with the Barbarian's other abilities by armour.
  const barbarian = classLevels(c).find((x) => x.cls === "Barbarian");
  const dangerSense = barbarian && barbarian.level >= 3 && !abilityOff(restrictions, "Barbarian", "Danger Sense") ? sheet.bonuses.blastSave : 0;
  const blast = { ...sheet.saves.blastBarrage, bonus: sheet.saves.blastBarrage.bonus + dangerSense };
  const saves = { ...sheet.saves, blastBarrage: gear.disadvantage ? { ...blast, notes: ["Disadvantage (armour)", ...blast.notes] } : blast };
  return {
    scores,
    ...sheet,
    saves,
    hpMax: totalHp(level1Hp(c.classes, sheet.bonuses), c),
    classLabel: classesLabel(c.classes),
    conColumns,
    ac: { ...ac, misc: c.play.acMisc, total: ac.total + c.play.acMisc },
    melee: rows(c.play.melee, true),
    ranged: rows(c.play.ranged, false),
    experiences: [...fixed, ...c.experiences],
    abilities: mergeByName([
      ...currentAbilities(sheet.classAbilities)
        .filter((a) => isAbility(a.text))
        .map((a) => {
          const { name, card } = abilityParts(a.text);
          return { raw: a.text, text: multi ? `${a.cls}: ${a.text}` : a.text, name: multi ? `${a.cls}: ${name}` : name, card, off: abilityOff(restrictions, a.cls, a.text) };
        }),
      ...sheet.raceTraits.filter(isAbility).map((text) => ({ raw: text, text, ...abilityParts(text), off: null as string | null })),
    ]),
    /** Short warnings for the AC row's Note box: what the worn armour switches off (multiclass restrictions). */
    armourWarnings: [
      ...gear.warnings,
      ...restrictions.map((r) => `${r.cls}: no ${r.abilities === "all" ? "class abilities" : [...r.abilities, ...(r.spellcasting ? ["spellcasting"] : [])].join(", ")}`),
    ],
    /** Spellcasting switched off by armour, per class, with the reason. */
    castingOff: gear.castingOff,
    /** Languages that come from class abilities (Thieves' Cant). */
    languages: sheet.classAbilities.map((a) => a.text).filter((t) => LANGUAGES.has(t)),
  };
}

export type SheetView = ReturnType<typeof sheetFor>;

/**
 * Worn armour (and Shield) the classes do not allow (Player's Handbook v3). Armour that none of
 * the classes allow gives disadvantage on STR and DEX checks, attack rolls and Blast/Barrage
 * saves. A casting class that does not allow it cannot cast spells; for a multiclass character
 * this is the "a casting class cannot cast spells" rule. Multiclass restrictions are added too.
 * A Shield counts as armour here (David). Only for the Barbarian is a shield not armour, and every
 * Barbarian may carry one, so a Barbarian never gets this warning for a shield.
 */
function gearRules(c: Character, casters: ClassName[], restrictions: Restriction[]) {
  const castingOff: Partial<Record<ClassName, string>> = Object.fromEntries(restrictions.filter((r) => r.spellcasting).map((r) => [r.cls, r.reason]));
  const warnings: string[] = [];
  let disadvantage = false;
  for (const name of [c.play.armour, c.play.shield ? "Shield" : null]) {
    if (!name) continue;
    const forbidding = classesForbidding(c.classes, name);
    if (forbidding.length === 0) continue;
    const silenced = forbidding.filter((cls) => casters.includes(cls) && !castingOff[cls]);
    for (const cls of silenced) castingOff[cls] = `not while wearing ${name} (not allowed for ${cls})`;
    if (forbidding.length === c.classes.length) {
      // Short enough for the AC Note box.
      if (!disadvantage) warnings.push(`${name === "Shield" ? "Shield not" : "Not"} allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves${casters.length > 0 ? "; no spells" : ""}`);
      disadvantage = true;
    } else {
      const why = cannotWearReason(c.classes, name);
      if (why) warnings.push(`${name}: ${why}`);
      if (silenced.length > 0) warnings.push(`${silenced.join(", ")}: no spellcasting`);
    }
  }
  return { warnings, castingOff, disadvantage };
}

/** Most slots the class ever has at each spell level (the printed slot boxes), and how many it has now. */
export function slotTable(cls: ClassName, level: number): { spellLevel: number; max: number; now: number }[] {
  const all = classes[cls].spellSlots ?? [];
  const width = Math.max(0, ...all.map((r) => r.length));
  const now = spellSlots(cls, level);
  return Array.from({ length: width }, (_, i) => ({ spellLevel: i + 1, max: Math.max(0, ...all.map((r) => r[i] ?? 0)), now: now[i] ?? 0 }));
}

/** The Turn Undead column for a character, or null if they cannot turn yet. Paladins use the column two levels lower. */
export function turnUndeadColumn(cls: ClassName, level: number): number | null {
  if (cls !== "Cleric" && cls !== "Paladin") return null;
  const effective = cls === "Paladin" ? level - 2 : level;
  if (effective < 1) return null;
  const i = turnUndead.columns.findIndex((col) => {
    if (col.endsWith("+")) return effective >= Number(col.slice(0, -1));
    const [lo, hi] = col.split("-").map(Number);
    return effective >= lo! && effective <= (hi ?? lo!);
  });
  return i >= 0 ? i : null;
}
