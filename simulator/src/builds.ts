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
/** Classes that need two high scores, by the handbook: Paladins, Rangers and Bards fight and cast, and Barbarians double their Dexterity and Constitution bonuses. */
const GREEDY: ClassName[] = ["Barbarian", "Paladin", "Ranger", "Bard"];
const weaponStat = (b: { row: string }): Stat => (b.row === "front" ? "STR" : "DEX");
for (const b of BUILDS) {
  b.classes = [b.cls];
  b.parts = [b];
  const cast = b.cls === "Paladin" || b.cls === "Ranger" ? "WIS" : CASTING[b.cls];
  b.keys = b.cls === "Barbarian" ? ["STR", "DEX"] : GREEDY.includes(b.cls) ? [weaponStat(b), cast!] : [cast ?? weaponStat(b)];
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
    const fights = weaponStat(b);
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

// ---- Rolling a character: a player who wants a class, but goes where the dice point (David) ----

type Scores = Record<Stat, number>;
type Known = Partial<Scores>;
const DRIVES: Stat[] = ["STR", "DEX", "INT", "WIS"];
const high = (n: number | undefined) => n !== undefined && n >= SETTINGS.highScore;
/** What a player can be: one class or one combination, with every way to play it. */
interface Path { ways: Build[]; kind: "simple" | "greedy" | "multi" }
const SINGLES: Path[] = CLASS_NAMES.map((cls) => ({ ways: BUILDS.filter((b) => b.cls === cls), kind: GREEDY.includes(cls) ? "greedy" : "simple" }));
const PATHS: Path[][] = BY_RACE.map((o) => [...SINGLES, ...o.map((i) => ({ ways: COMBOS[i]!, kind: "multi" as const }))]);
const barbarian = (b: Build) => b.classes.length === 1 && b.cls === "Barbarian";
/** Every score the build lives by is high, or still to be rolled in one of the first four rounds. A Barbarian does as well with Constitution as with Dexterity. */
function open(b: Build, s: Known): boolean {
  let left = Object.keys(s).length;
  const ok = (k: Stat) => (s[k] === undefined ? ++left <= 4 : high(s[k]));
  return barbarian(b) ? ok("STR") && (high(s.DEX) || high(s.CON) || (s.DEX === undefined && ok("DEX")) || (s.CON === undefined && ok("CON"))) : b.keys.every(ok);
}
/** Combinations like Fighter/Thief live by one score. A player may want one, but the dice alone never lead there. */
const shared = (p: Path) => p.kind === "multi" && p.ways[0]!.keys.length === 1;
const top = (s: Known) => Math.max(...DRIVES.map((k) => s[k] ?? 0));
/** The scores support it: all it lives by are high, and the best of Strength, Dexterity, Intelligence and Wisdom is one of them. */
export const fits = (b: Build, s: Scores) => open(b, s) && b.keys.some((k) => s[k] === top(s));
/** What the scores give its attacks: to hit, and damage in melee. */
const arm = (b: Build, s: Scores) => (b.row === "back" ? abilityValue("DEX", "rangedHit", s.DEX) : abilityValue("STR", "meleeHit", s.STR) + abilityValue("STR", "damage", s.STR));
/** Among the ways to play one class or combination, those whose weapons suit the scores best. The one first in mind wins a tie. */
function best(from: Build[], s: Scores, meant: Build | null, dice: Dice): Build {
  const ok = from.filter((b) => fits(b, s));
  const most = Math.max(...(ok.length ? ok : from).map((b) => arm(b, s)));
  const good = (ok.length ? ok : from).filter((b) => arm(b, s) === most);
  return meant && good.includes(meant) ? meant : dice.pick(good);
}

/** How many races allow each combination. */
const allowed = new Map(COMBOS.map((c, i) => [c, BY_RACE.filter((r) => r.includes(i)).length]));
const pickPath = (list: Path[], multi: number, dice: Dice): Path => {
  const many = list.filter((p) => p.kind === "multi");
  const one = list.filter((p) => p.kind !== "multi");
  if (one.length && !(many.length && dice.next() < multi)) return dice.pick(one);
  // The fewer races allow a combination, the likelier it is for those that do, which evens out the totals.
  let left = dice.next() * many.reduce((n, p) => n + 1 / allowed.get(p.ways)!, 0);
  return many.find((p) => (left -= 1 / allowed.get(p.ways)!) < 0) ?? many.at(-1)!;
};
/** The order to roll in: what the build lives by, then the rest. */
export const order = (b: Build): Stat[] => [...new Set([...b.keys, ...b.stats])];

/** Rolls six scores one at a time. roll gives a score with its racial modifier. */
export function follow(raceId: number, dice: Dice, place: (order: Stat[]) => void, roll: (s: Stat, round: number) => number): { build: Build; scores: Scores; meant: Build } {
  const paths = PATHS[raceId]!;
  let path = pickPath(paths, SETTINGS.multiclass, dice);
  let way = dice.pick(path.ways);
  const meant = way;
  let queue = order(way);
  place(queue);
  const known: Known = {};
  const turn = (to: Path[], multi: number): void => {
    path = pickPath(to, multi, dice);
    way = dice.pick(path.ways.filter((b) => open(b, known)));
    queue = order(way).filter((s) => known[s] === undefined);
  };
  for (let round = 0; round < 6; round++) {
    const s = queue.shift()!;
    known[s] = roll(s, round);
    if (round === 5) break;
    const highs = DRIVES.filter((k) => high(known[k]));
    /** Still possible, and living by every high score so far, or by as many as two of them. */
    const uses = (p: Path) => p.ways.some((b) => open(b, known) && highs.filter((k) => b.keys.includes(k)).length >= Math.min(2, highs.length));
    if (!path.ways.some((b) => open(b, known))) {
      const to = paths.filter((p) => !shared(p) && uses(p));
      if (to.length) turn(to, SETTINGS.multiclassTurn);
    } else if (path.kind === "simple" && highs.length >= 2 && highs.includes(s) && !uses(path) && dice.next() < SETTINGS.pivot) {
      const to = paths.filter((p) => p.kind !== "simple" && !shared(p) && uses(p));
      if (to.length) turn(to, SETTINGS.multiclassTurn);
    }
  }
  const scores = known as Scores;
  return { build: settle(path, way, paths, scores, dice), scores, meant };
}
/** All rolled: what was in mind if the scores support it, then a class or combination that uses several high scores, then the class of the best score. */
function settle(path: Path, way: Build, paths: Path[], scores: Scores, dice: Dice): Build {
  const good = (p: Path) => p.ways.some((b) => fits(b, scores));
  if (good(path)) return best(path.ways, scores, way, dice);
  const rich = paths.filter((p) => p.kind !== "simple" && !shared(p) && good(p));
  if (rich.length) return best(pickPath(rich, SETTINGS.multiclassTurn, dice).ways, scores, null, dice);
  const peak = top(scores);
  let list = paths.filter((p) => (p.kind === "simple" || p === path) && p.ways.some((b) => b.keys.length === 1 && scores[b.keys[0]!] === peak));
  // Good Strength or Constitution makes a Cleric rather than a Druid (David).
  if (!list.includes(path) && (high(scores.STR) || high(scores.CON)) && list.some((p) => p.ways[0]!.cls === "Cleric")) list = list.filter((p) => p.ways[0]!.cls !== "Druid");
  const chosen = list.includes(path) ? path : dice.pick(list);
  return best(chosen.ways.filter((b) => scores[b.keys[0]!] === peak), scores, way, dice);
}
export const lineOf = (b: Build) => LINES.findIndex((x) => x.id === b.id);
