// Who a character is: the base characters, the multiclass ones put together from them, and which of them a set of scores suits.
import buildData from "../data/builds.json";
import { canWear, restrictionsFor } from "../../src/engine/equipment";
import { multiclassOptions } from "../../src/engine/multiclass";
import { CLASS_NAMES, abilityValue, races, spellsPrepared, type ClassName, type Stat } from "../../src/rules";
import type { Dice } from "./rng";
import { SETTINGS } from "./settings";

export interface Build {
  id: string;
  /** The class whose starting equipment it takes. */
  cls: ClassName;
  /** Every class it has. */
  classes: ClassName[];
  /** For each class, the base character whose spell priorities it follows. */
  parts: Build[];
  name: string;
  row: "front" | "back";
  style: string;
  stats: Stat[];
  choiceOne: string;
  /** In order of preference: the first the character is strong enough for. */
  choiceTwo: string[];
  weapon: string;
  meleeWeapon: string | null;
  offHand: string | null;
  armour: string[];
  shield: boolean;
  specialization?: "melee" | "ranged";
  small?: { choiceOne: string; choiceTwo: string[]; weapon: string };
  spells?: Record<string, string[]>;
  secrets?: string[];
  /** The scores it lives by: the one it fights with, and the one behind its spells. */
  keys: Stat[];
}

const CASTING: Partial<Record<ClassName, Stat>> = { Wizard: "INT", Bard: "INT", Cleric: "WIS", Druid: "WIS" };
export const BUILDS = buildData.builds as unknown as Build[];
for (const b of BUILDS) {
  b.classes = [b.cls];
  b.parts = [b];
  const cast = CASTING[b.cls];
  // A back line caster lives by its spells alone. One in front needs its weapon too.
  b.keys = !cast ? [b.stats[0]!] : b.row === "front" ? [b.stats[0]!, ...(b.stats[0] === cast ? [] : [cast])] : [cast];
}
export const casts = (c: ClassName) => spellsPrepared(c, 20) !== null;
const byId = (id: string) => BUILDS.find((b) => b.id === id)!;

// ---- Multiclass characters ----

/** Armour that switches off none of a character's class abilities. A casting class that does not allow a shield cannot cast with one (David). */
export const suits = (classes: readonly ClassName[], name: string): boolean =>
  canWear([...classes], name) && restrictionsFor([...classes], name).length === 0 && !(name === "Shield" && classes.length > 1 && classes.some((c) => casts(c) && !canWear([c], name)));

/** Whose weapons and equipment a multiclass character takes: the best fighter among its classes. */
const FIGHTS: ClassName[] = ["Fighter", "Ranger", "Barbarian", "Thief", "Cleric", "Druid", "Bard"];
/** The base character whose spells a class follows, in the front line and in the back. The Wizard's is picked at random. */
const SPELL_PART: Record<string, [string, string]> = {
  Cleric: ["cleric-war", "cleric-healer"], Druid: ["druid-shield", "druid-caster"], Bard: ["bard-blade", "bard-caster"], Ranger: ["ranger-two", "ranger-archer"], Wizard: ["wizard-blaster", "wizard-control"],
};
const other: Record<string, Stat> = { STR: "DEX", DEX: "STR" };

/** Every way to equip one combination of classes. */
function ways(classes: ClassName[]): Build[] {
  const lead = FIGHTS.find((c) => classes.includes(c))!;
  return BUILDS.filter((b) => b.cls === lead && !(b.shield && !suits(classes, "Shield"))).map((b) => {
    const fights = b.stats.find((s) => s === "STR" || s === "DEX")!;
    const cast = [...new Set(classes.flatMap((c) => CASTING[c] ?? []))];
    // As with one class: casters in the back line live by their spells, and everyone else needs the weapon too.
    const keys = b.row === "back" && classes.every((c) => CASTING[c]) ? cast : [...new Set([fights, ...cast])];
    const rest = ([...(keys.includes(fights) ? [] : [fights]), "CON", other[fights]!, "WIS", "INT", "CHA"] as Stat[]).filter((s) => !keys.includes(s));
    const parts = classes.map((c) => (c === lead ? b : byId(SPELL_PART[c]?.[b.row === "front" ? 0 : 1] ?? BUILDS.find((x) => x.cls === c)!.id)));
    return { ...b, id: classes.join("-").toLowerCase(), name: classes.join("/"), style: b.style, classes, parts, keys, stats: [...keys, ...rest], armour: b.armour.filter((a) => suits(classes, a)) };
  });
}
/** The combinations each race may take, as places in COMBOS. */
export const COMBOS: Build[][] = [];
export const BY_RACE: number[][] = races.map((r) =>
  multiclassOptions(r.name).map((classes) => {
    const id = classes.join("-").toLowerCase();
    const at = COMBOS.findIndex((c) => c[0]!.id === id);
    return at >= 0 ? at : COMBOS.push(ways(classes)) - 1;
  }),
);
/** One line in the totals for each base character, then one for each combination. */
export const LINES: { id: string; name: string; classes: ClassName[] }[] = [...BUILDS, ...COMBOS.map((c) => c[0]!)];

// ---- Which build a set of scores suits ----

type Scores = Record<Stat, number>;
const MIND: Stat[] = ["STR", "DEX", "INT", "WIS"];
/** How far the scores a build lives by fall below the best of Strength, Dexterity, Intelligence and Wisdom. */
export const shortfall = (b: Build, s: Scores) => Math.max(...MIND.map((k) => s[k])) - Math.min(...b.keys.map((k) => s[k]));
export const fits = (b: Build, s: Scores) => shortfall(b, s) <= (b.keys.length > 1 ? SETTINGS.keyScoreGapTwo : SETTINGS.keyScoreGap);
/** What the scores give its attacks: to hit, and damage in melee. */
const arm = (b: Build, s: Scores) => (b.row === "back" ? abilityValue("DEX", "rangedHit", s.DEX) : abilityValue("STR", "meleeHit", s.STR) + abilityValue("STR", "damage", s.STR));
/** Among the ways to play one class or combination, those whose weapons suit the scores best. The one first in mind wins a tie. */
function best(from: Build[], s: Scores, meant: Build | null, dice: Dice): Build {
  const ok = from.filter((b) => fits(b, s));
  const list = ok.length ? ok : from;
  const top = Math.max(...list.map((b) => arm(b, s)));
  const good = list.filter((b) => arm(b, s) === top);
  return meant && good.includes(meant) ? meant : dice.pick(good);
}

const BY_CLASS = CLASS_NAMES.map((cls) => BUILDS.filter((b) => b.cls === cls));
/** What a player has in mind before rolling, which sets the order the scores are rolled in: a quarter multiclass (David). */
export function idea(raceId: number, dice: Dice): Build {
  const options = BY_RACE[raceId]!;
  if (options.length && dice.next() < SETTINGS.multiclass) return dice.pick(COMBOS[dice.pick(options)]!);
  return dice.pick(dice.pick(BY_CLASS));
}
/** After rolling: the idea if the scores support it, or else something of the same sort that they do (David). */
export function settle(meant: Build, raceId: number, scores: Scores, dice: Dice): Build {
  const groups = meant.classes.length > 1 ? BY_RACE[raceId]!.map((i) => COMBOS[i]!) : BY_CLASS;
  const own = groups.find((g) => g[0]!.classes.join() === meant.classes.join())!;
  if (own.some((b) => fits(b, scores))) return best(own, scores, meant, dice);
  const good = groups.filter((g) => g.some((b) => fits(b, scores)));
  if (good.length) return best(dice.pick(good), scores, null, dice);
  const least = Math.min(...groups.flat().map((b) => shortfall(b, scores)));
  return best(dice.pick(groups.filter((g) => g.some((b) => shortfall(b, scores) === least))), scores, null, dice);
}
export const lineOf = (b: Build) => LINES.findIndex((x) => x.id === b.id);
