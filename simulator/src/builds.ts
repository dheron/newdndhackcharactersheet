// Who a character is: the base characters, the multiclass ones put together from them, and which of them a set of scores suits.
import buildData from "../data/builds.json";
import { canWear, restrictionsFor } from "../../src/engine/equipment";
import { multiclassOptions } from "../../src/engine/multiclass";
import { strDamage } from "../../src/engine/derive";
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
  /** The order its player rolls in (David). A list within the list is rolled in random order. */
  stats: (Stat | Stat[])[];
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
  /** The scores it cannot do without, and how high they must be. They are rolled first. */
  needs: [Stat, number][];
  /** The best of Strength, Dexterity, Intelligence and Wisdom must be one of these. */
  homes: Stat[];
}

export const BUILDS = buildData.builds as unknown as Build[];
/** Classes of opportunity (David): they need two or three good scores, so a player takes the chance when the dice give it. */
const GREEDY: ClassName[] = ["Barbarian", "Paladin", "Ranger", "Bard"];
const weaponStat = (b: { row: string }): Stat => (b.row === "front" ? "STR" : "DEX");
/** What one class needs, given the score its weapon uses, and which best score leads to it (David). */
function want(cls: ClassName, weapon: Stat): { needs: [Stat, number][]; homes: Stat[] } {
  const good = SETTINGS.highScore;
  switch (cls) {
    case "Wizard": return { needs: [["INT", good]], homes: ["INT"] };
    case "Cleric": case "Druid": return { needs: [["WIS", good]], homes: ["WIS"] };
    case "Thief": return { needs: [["DEX", good]], homes: ["DEX"] };
    case "Barbarian": return { needs: [["STR", good], ["DEX", SETTINGS.barbarianDex], ["CON", good]], homes: ["STR", "DEX"] };
    case "Paladin": return { needs: [["STR", good], ["WIS", good], ["CHA", SETTINGS.paladinCha]], homes: ["STR", "WIS"] };
    case "Ranger": return { needs: [[weapon, good], ["WIS", good]], homes: [weapon] };
    case "Bard": return { needs: [[weapon, good], ["INT", good]], homes: [weapon] };
    default: return { needs: [[weapon, good]], homes: [weapon] };
  }
}
/** A combination needs what each of its classes needs, and any of them may answer to the best score. */
function wants(classes: ClassName[], weapon: Stat): { needs: [Stat, number][]; homes: Stat[] } {
  const all = classes.map((c) => want(c, weapon));
  const needs = new Map<Stat, number>();
  for (const [s, n] of all.flatMap((x) => x.needs)) needs.set(s, Math.max(n, needs.get(s) ?? 0));
  return { needs: [...needs], homes: [...new Set(all.flatMap((x) => x.homes))] };
}
for (const b of BUILDS) {
  b.classes = [b.cls];
  b.parts = [b];
  Object.assign(b, wants(b.classes, weaponStat(b)));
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
  // A Wizard wears no armour, so it stands in the back (David).
  return BUILDS.filter((b) => b.cls === lead && !(b.shield && !suits(classes, "Shield")) && !(b.row === "front" && classes.includes("Wizard"))).flatMap((b) => {
    // In the back it shoots with Dexterity, or keeps a sword for whoever gets through: a strong Fighter/Wizard is as good (David).
    const stats: Stat[] = classes.includes("Wizard") && classes.some((c) => c === "Fighter" || c === "Ranger") && !classes.includes("Thief") ? ["DEX", "STR"] : [weaponStat(b)];
    return stats.map((fights) => {
    const parts = classes.map((c) => (c === lead ? b : byId(SPELL_PART[c]?.[b.row === "front" ? 0 : 1] ?? BUILDS.find((x) => x.cls === c)!.id)));
    return { ...b, id: classes.join("-").toLowerCase(), name: classes.join("/"), style: b.style, classes, parts, ...wants(classes, fights), stats: ["CON", fights, other[fights]!, "WIS", "INT", "CHA"], armour: b.armour.filter((a) => suits(classes, a)) };
    });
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
const PATHS: Path[][] = BY_RACE.map((o) => {
  const multi: Path[] = o.map((i) => ({ ways: COMBOS[i]!, kind: "multi" }));
  // Strength and Wisdom make a Fighter/Cleric where the race allows it, rather than a Ranger who fights in melee (David).
  const cleric = multi.some((p) => p.ways[0]!.id === "fighter-cleric");
  return [...SINGLES.map((p) => (cleric && p.ways[0]!.cls === "Ranger" ? { ...p, ways: p.ways.filter((b) => b.row === "back") } : p)), ...multi];
});
/** Whose players a class of opportunity is open to, alone or in a combination (David): those who wanted one of these. */
const FIGHTING: ClassName[] = ["Fighter", "Ranger", "Paladin", "Barbarian"];
export const OPEN_TO: Partial<Record<ClassName, ClassName[]>> = { Ranger: FIGHTING, Paladin: FIGHTING, Barbarian: FIGHTING, Bard: ["Thief", "Bard"] };
const offered = (all: Path[], first: Path) =>
  all.filter((p) => p === first || p.ways[0]!.classes.every((c) => !OPEN_TO[c] || OPEN_TO[c]!.some((x) => first.ways[0]!.classes.includes(x))));
const top = (s: Known) => Math.max(...DRIVES.map((k) => s[k] ?? 0));
/** Every score the build needs is good enough, or still to be rolled in one of the first four rounds, and the best score can still be one that leads to it. */
function open(b: Build, s: Known): boolean {
  let left = Object.keys(s).length;
  const best = top(s);
  return b.homes.some((k) => s[k] === undefined || s[k]! >= best) && b.needs.every(([k, n]) => (s[k] === undefined ? ++left <= 4 : s[k]! >= n));
}
/** The scores support it: all it needs are good enough, and the best of Strength, Dexterity, Intelligence and Wisdom leads to it. */
export const fits = (b: Build, s: Scores) => open(b, s);
/** A combination like an archer Fighter/Thief needs one score. A player may want one, but the dice alone never lead there. */
const lone = (b: Build) => b.needs.length === 1;
/** The ways to play it that use more than one good score. */
const chances = (p: Path) => (p.kind === "simple" ? [] : p.ways.filter((b) => !lone(b)));
/** What tempts a player who set out for something else: any class of opportunity, but a combination only for scores that are great and not just good (David). */
const tempting = (p: Path, first: Path, s: Known) =>
  chances(p).filter((b) => p.kind !== "multi" || first.kind === "multi" || b.needs.every(([k]) => s[k] === undefined || !DRIVES.includes(k) || s[k]! >= SETTINGS.greatScore));
/** What the scores give its attacks: to hit, and damage in melee. */
const arm = (b: Build, s: Scores) => (b.row === "back" ? abilityValue("DEX", "rangedHit", s.DEX) : abilityValue("STR", "meleeHit", s.STR) + strDamage(b.classes, s.STR));
/** Among the ways to play one class or combination, those whose weapons suit the scores best. The one first in mind wins a tie. */
function best(from: Build[], s: Scores, meant: Build | null, dice: Dice): Build {
  const ok = from.filter((b) => fits(b, s));
  const most = Math.max(...(ok.length ? ok : from).map((b) => arm(b, s)));
  const even = (ok.length ? ok : from).filter((b) => arm(b, s) === most);
  // With no bonus either way, the higher score decides between the front and the back.
  const higher = even.filter((b) => (b.row === "front" ? s.STR >= s.DEX : s.DEX >= s.STR));
  const good = higher.length ? higher : even;
  return meant && good.includes(meant) ? meant : dice.pick(good);
}

/** How many races allow each combination. */
const allowed = new Map(COMBOS.map((c, i) => [c[0]!.id, BY_RACE.filter((r) => r.includes(i)).length]));
const share = (p: Path) => 1 / allowed.get(p.ways[0]!.id)!;
/** How a race's modifiers suit the scores a build needs: their sum. Humans and Half-Elves add the +1s they put on the second and third scores they roll. */
const suited = (b: Build, raceId: number): number => {
  const race = races[raceId]!;
  const own = race.chooseTwo ? b.stats.slice(1, 3) : [];
  return b.needs.reduce((n, [k]) => n + (race.modifiers[k] ?? 0) + (own.includes(k) ? 1 : 0), 0);
};
/** The idea a player starts with, and the way to play it: each single class as often as the settings say, or a combination. */
function wish(raceId: number, dice: Dice): { first: Path; way: Build } {
  const list = PATHS[raceId]!;
  const idea = pickPath(list, SETTINGS.multiclass, dice);
  if (idea.kind === "multi") return { first: idea, way: dice.pick(idea.ways) };
  const all = list.filter((p) => p.kind !== "multi").flatMap((first) => first.ways.map((way) => ({
    first, way,
    // Players of some races are keener on a Barbarian or a Ranger than others (David).
    weight: ((SETTINGS.wanted[way.cls] ?? 1) / first.ways.length) * (SETTINGS.raceMatters.includes(way.cls) ? SETTINGS.racePull ** suited(way, raceId) : 1),
  })));
  let left = dice.next() * all.reduce((n, x) => n + x.weight, 0);
  return all.find((x) => (left -= x.weight) < 0) ?? all.at(-1)!;
}
/** Where the scores lead: a Paladin whenever they allow it and the player is open to one (David). */
const turn = (list: Path[], dice: Dice): Path => list.find((p) => p.ways[0]!.cls === "Paladin") ?? pickPath(list, SETTINGS.multiclassTurn, dice);
/** One of several classes that suit the scores as well, a Fighter less often than the rest. */
function even(list: Path[], dice: Dice): Path {
  const weight = (p: Path) => (p.ways[0]!.cls === "Fighter" ? SETTINGS.turnFighter : 1);
  let left = dice.next() * list.reduce((n, p) => n + weight(p), 0);
  return list.find((p) => (left -= weight(p)) < 0) ?? list.at(-1)!;
}
const pickPath = (list: Path[], multi: number, dice: Dice): Path => {
  const many = list.filter((p) => p.kind === "multi");
  const one = list.filter((p) => p.kind !== "multi");
  if (one.length && !(many.length && dice.next() < multi)) return even(one, dice);
  // The fewer races allow a combination, the likelier it is for those that do, which evens out the totals.
  let left = dice.next() * many.reduce((n, p) => n + share(p), 0);
  return many.find((p) => (left -= share(p)) < 0) ?? many.at(-1)!;
};
/** The order to roll in: David's for one class, and what it needs and then the rest for a combination. */
export function order(b: Build, dice: Dice): Stat[] {
  const mixed = b.stats.flatMap((s) => {
    if (!Array.isArray(s)) return [s];
    const left = [...s];
    return s.map(() => left.splice((dice.next() * left.length) | 0, 1)[0]!);
  });
  return b.classes.length > 1 ? [...new Set([...b.needs.map(([k]) => k), ...mixed])] : mixed;
}

/** Rolls six scores one at a time. roll gives a score with its racial modifier. */
export function follow(raceId: number, dice: Dice, place: (order: Stat[]) => void, roll: (s: Stat, round: number) => number): { build: Build; scores: Scores; meant: Build } {
  const { first, way } = wish(raceId, dice);
  const paths = offered(PATHS[raceId]!, first);
  let path = first;
  const meant = way;
  let queue = order(way, dice);
  place(queue);
  const known: Known = {};
  for (let round = 0; round < 6; round++) {
    const s = queue.shift()!;
    known[s] = roll(s, round);
    if (round === 5) break;
    const highs = DRIVES.filter((k) => high(known[k]));
    /** Still possible, and using every high score so far, or as many as two of them. */
    const used = (b: Build) => highs.filter((k) => b.needs.some(([x]) => x === k)).length;
    const uses = (b: Build) => open(b, known) && used(b) >= Math.min(2, highs.length);
    const lost = !path.ways.some((b) => open(b, known));
    // Those who did not set out for a combination do not roll for one. They take it when a second high score turns up (David).
    const tempted = path.kind === "simple" && highs.includes(s) && highs.length > 1;
    if (!lost && !tempted) continue;
    const to = paths.filter((p) => tempting(p, first, known).some(uses) || (lost && highs.length < 2 && p.kind === "simple" && p.ways.some(uses)));
    if (!to.length) continue;
    path = highs.length > 1 ? turn(to, dice) : (to.find((p) => p.ways[0]!.cls === "Paladin") ?? pickPath(to, SETTINGS.multiclass, dice));
    const ok = path.kind === "simple" ? path.ways.filter(uses) : tempting(path, first, known).filter(uses);
    queue = order(dice.pick(ok), dice).filter((k) => known[k] === undefined);
  }
  const scores = known as Scores;
  return { build: settle(path, first, way, paths, scores, dice), scores, meant };
}
/** All rolled: a class or combination that uses several good scores, then what was in mind if the scores support it, then the class of the best score. */
function settle(path: Path, first: Path, way: Build, paths: Path[], scores: Scores, dice: Dice): Build {
  const ways = (p: Path) => p.ways.filter((b) => fits(b, scores));
  // Strength and Wisdom as the two best scores make a Fighter/Cleric, or another combination with a Cleric, or a Paladin (David). What was in mind stands if it uses both.
  const both = (b: Build) => (["STR", "WIS"] as Stat[]).every((k) => b.needs.some(([x]) => x === k));
  if (high(scores.STR) && high(scores.WIS) && Math.min(scores.STR, scores.WIS) >= Math.max(scores.DEX, scores.INT)) {
    if (first.kind !== "simple" && first.ways.some((b) => both(b) && fits(b, scores))) return best(first.ways.filter(both), scores, way, dice);
    const holy = paths.map((p) => ({ ...p, ways: p.ways.filter((b) => both(b) && (b.classes.includes("Cleric") || b.cls === "Paladin")) })).filter((p) => ways(p).length);
    if (holy.length) return best(turn(holy, dice).ways, scores, null, dice);
  }
  const kept = path === first ? path.ways : tempting(path, first, scores);
  if (path.kind !== "simple" && kept.some((b) => fits(b, scores))) return best(kept, scores, way, dice);
  const rich = paths.filter((p) => tempting(p, first, scores).some((b) => fits(b, scores)));
  if (rich.length) return best(tempting(turn(rich, dice), first, scores), scores, null, dice);
  if (ways(first).length) return best(first.ways, scores, way, dice);
  const peak = top(scores);
  let list = paths.filter((p) => p.ways.some((b) => lone(b) && scores[b.needs[0]![0]] === peak) && (p.kind === "simple" || p === first));
  // Good Strength or Constitution makes a Cleric rather than a Druid (David).
  if (!list.includes(first) && (high(scores.STR) || high(scores.CON)) && list.some((p) => p.ways[0]!.cls === "Cleric")) list = list.filter((p) => p.ways[0]!.cls !== "Druid");
  const chosen = list.includes(first) ? first : even(list, dice);
  return best(chosen.ways.filter((b) => lone(b) && scores[b.needs[0]![0]] === peak), scores, way, dice);
}
export const lineOf = (b: Build) => LINES.findIndex((x) => x.id === b.id);
