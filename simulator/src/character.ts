// Party members: built with the character sheet's own rules, then boiled down to the numbers a fight needs.
import buildData from "../data/builds.json";
import { finalScores, racialModifiers, rollForPick } from "../../src/engine/abilities";
import { armourClass, conHp, hpForClassLevel, level1Hp, saves, statBonuses, type StatBonuses } from "../../src/engine/derive";
import { armourByName, canWear, isRangedWeapon, optionAvailable, weaponByName } from "../../src/engine/equipment";
import { hpStep, type HpStep } from "../../src/engine/levels";
import { CLASS_NAMES, armour, attackBonus, classes, decisions, races, spellSlots, type ClassName, type RaceRules, type Stat } from "../../src/rules";
import type { Tag } from "./abilities";
import type { Ailment } from "./conditions";
import type { Foe } from "./foes";
import type { Dice } from "./rng";
import { learn, prepare } from "./spellbook";
import type { SaveKind } from "./spells";

export interface Build {
  id: string;
  cls: ClassName;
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
}
export const BUILDS = buildData.builds as unknown as Build[];
export const RACES: RaceRules[] = races;
/** Gnomes and Halflings: disadvantage with Heavy weapons (Player's Handbook v3). */
export const isSmall = (race: string) => /^(Gnome|Halfling)/.test(race);

const LEVELS = 20;
/** Everything that depends only on class and level, worked out once. */
interface ClassTable { xp: number[]; attack: number[]; hp: (HpStep | null)[]; attacks: number[]; cleaveDl: number[]; backstab: number[] }
export const CLASS_TABLES = Object.fromEntries(
  CLASS_NAMES.map((cls) => {
    const count = (level: number, start: string) =>
      Object.entries(classes[cls].abilities).reduce((n, [l, list]) => n + (Number(l) <= level ? list.filter((t) => t.startsWith(start)).length : 0), 0);
    const cleave = (level: number) =>
      Object.entries(classes[cls].abilities).reduce((dl, [l, list]) => {
        const m = Number(l) <= level ? list.map((t) => /^Cleave:.*DL (\d+) or less/.exec(t)).find(Boolean) : null;
        return m ? Number(m[1]) : dl;
      }, -1);
    const lv = Array.from({ length: LEVELS }, (_, i) => i + 1);
    const t: ClassTable = {
      xp: classes[cls].xp,
      attack: lv.map((l) => attackBonus(cls, l)),
      hp: lv.map((l) => (l === 1 ? null : hpStep(cls, l))),
      attacks: lv.map((l) => 1 + count(l, "Extra Attack")),
      cleaveDl: lv.map(cleave),
      backstab: lv.map((l) => Object.entries(classes[cls].abilities).reduce((x, [at, list]) => {
        const m = Number(at) <= l ? list.map((s) => /^Backstab \(x(\d+)/.exec(s)).find(Boolean) : null;
        return m ? Math.max(x, Number(m[1])) : x;
      }, 1)),
    };
    return [cls, t];
  }),
) as Record<ClassName, ClassTable>;

export function levelFor(cls: ClassName, xp: number): number {
  const t = CLASS_TABLES[cls].xp;
  let l = 1;
  while (l < LEVELS && xp >= t[l]!) l++;
  return l;
}

export class Weapon {
  name = "";
  ranged = false;
  dice = 1;
  sides = 4;
  /** Average damage of a hit. */
  average = 0;
  hit = 0;
  bonus = 0;
  loading = false;
  heavyPenalty = false;
  slashing = false;
  /** Lost to corrosion in this fight. */
  worn = 0;
}

const FAVOURED = classes.Ranger as { favouredEnemyTypes?: string[] };

/** A spell that goes on after the turn it was cast. */
export interface Running { id: number; slot: number; uses: number; target: Foe | null }

export class Character {
  build!: Build;
  buildId = 0;
  classId = 0;
  race!: RaceRules;
  raceId = 0;
  scores!: Record<Stat, number>;
  bonuses!: StatBonuses;
  level = 1;
  xp = 0;
  maxHp = 1;
  hp = 1;
  /** Hit points a spent Hit Die adds, and its size. */
  hitDie = 8;
  conPerDie = 0;
  hitDiceMax = 1;
  hitDice = 1;
  armour: string | null = null;
  shield = false;
  ac = 10;
  armourDone = false;
  front = false;
  main = new Weapon();
  melee: Weapon | null = null;
  off: Weapon | null = null;
  attacks = 1;
  cleaveDl = -1;
  favoured = "";
  lucky = false;
  barbarian = false;
  explode = false;
  critDice = 0;
  layOnHands = 0;
  /** Backstab's damage multiplier; 1 for everyone but the Thief. */
  backstab = 1;
  caster = false;
  /** A Wizard's or Bard's spellbook. */
  known: string[] = [];
  prepared: string[] = [];
  /** The prepared spells the simulator can cast, as numbers into SPELLS. */
  ready: number[] = [];
  /** Slots left and slots a day, 1st level first. */
  slots: number[] = [];
  slotsMax: number[] = [];
  spellAttack = 0;
  potency = 0;
  /** Penalty after being raised from the dead: 4, less 1 for each long rest. */
  weak = 0;
  saves!: Record<SaveKind | "item", { base: number; bonus: number }>;
  /** Racial bonuses to saves: against poison, fear and so on. */
  ward: Partial<Record<Tag, number>> = {};
  small = false;
  elf = false;
  evasion = false;
  /** Wears metal armour. */
  metal = false;
  /** AC the armour has lost to acid. */
  armourWorn = 0;
  /** Hit point maximum and Strength lost until a rest. */
  maxLost = 0;
  strLost = 0;
  /** A mummy's curse, and an otyugh's disease. */
  cursed = false;
  rot = false;
  /** Turned to stone, or mindless. Has no hit points left to fight with, but is not dead. */
  stone = false;
  /** Hit points it had then, for when it is restored. */
  stoneHp = 0;
  // During a fight.
  state = 0;
  ails: Ailment[] = [];
  /** Abilities it has already resisted for this fight. */
  immune: number[] = [];
  /** What this turn is lost to: 0 nothing, 1 the whole action, 2 a wild attack, 3 attacks on allies. */
  lost = 0;
  dying = false;
  dead = false;
  successes = 0;
  failures = 0;
  reckless = false;
  startHp = 0;
  /** Took damage this round, so casting needs a Constitution check. */
  hurt = false;
  /** An enemy stands next to this character, so ranged spell attacks have disadvantage. */
  crowded = false;
  /** The spell announced this turn, or -1. */
  casting = -1;
  castSlot = 0;
  running: Running[] = [];
  /** The monster that last dropped this character, so a later death counts against it. */
  downedBy = -1;
  /** The ally trying to stabilise this character this turn. */
  helper: Character | null = null;
  /** The ally shaking this character awake. */
  waker: Character | null = null;
}

function dieOf(text: string, twoHands: boolean): [number, number] {
  const parts = text.split("/");
  const m = /^(\d+)d(\d+)$/.exec(parts[twoHands && parts[1] ? 1 : 0]!)!;
  return [Number(m[1]), Number(m[2])];
}

function setWeapon(w: Weapon, name: string, c: Character, twoHands: boolean): Weapon {
  const rule = weaponByName(name);
  const [n, s] = dieOf(rule.damage!, twoHands);
  w.name = name;
  w.ranged = isRangedWeapon(rule);
  w.dice = n;
  w.sides = s;
  w.hit = CLASS_TABLES[c.build.cls].attack[c.level - 1]! + (w.ranged ? c.bonuses.rangedHit : c.bonuses.meleeHit);
  w.bonus = (w.ranged ? 0 : c.bonuses.damage) + (c.build.specialization === (w.ranged ? "ranged" : "melee") ? 2 : 0);
  w.average = (n * (s + 1)) / 2 + w.bonus;
  w.slashing = rule.type === "S";
  w.worn = 0;
  w.loading = rule.traits.includes("Loading");
  w.heavyPenalty = isSmall(c.race.name) && rule.traits.includes("Heavy");
  return w;
}

/** Numbers that change with level or equipment. */
export function refresh(c: Character): void {
  const t = CLASS_TABLES[c.build.cls];
  const cls = c.build.cls;
  c.attacks = t.attacks[c.level - 1]!;
  c.cleaveDl = t.cleaveDl[c.level - 1]!;
  const small = isSmall(c.race.name) && c.build.small;
  setWeapon(c.main, small ? small.weapon : c.build.weapon, c, !c.shield && !c.build.offHand);
  c.melee = c.build.meleeWeapon ? setWeapon(c.melee ?? new Weapon(), c.build.meleeWeapon, c, true) : null;
  c.off = c.build.offHand ? setWeapon(c.off ?? new Weapon(), c.build.offHand, c, false) : null;
  c.ac = armourClass([cls], c.armour, c.shield, c.bonuses.ac).total - c.armourWorn;
  c.metal = c.armour !== null && !/Padded|Leather|Hide/.test(c.armour);
  const s = saves(c.race.name, [{ cls, level: c.level }], c.bonuses);
  // Danger Sense doubles the Dexterity bonus.
  const danger = cls === "Barbarian" && c.level >= 3 ? c.bonuses.blastSave : 0;
  c.saves = { death: s.deathParalyze, item: s.magicItem, petri: s.petrificationPolymorph, blast: { base: s.blastBarrage.base, bonus: s.blastBarrage.bonus + danger }, spell: s.spell };
  c.evasion = cls === "Thief" && c.level >= 7;
  c.backstab = cls === "Thief" ? t.backstab[c.level - 1]! : 1;
  c.barbarian = cls === "Barbarian";
  c.explode = c.barbarian && c.level >= 9;
  c.slotsMax = spellSlots(cls, c.level);
  const casting = decisions.spellcasting[cls];
  if (casting) {
    c.spellAttack = (cls === "Wizard" ? classes.Wizard.spellAttack![c.level - 1]! : t.attack[c.level - 1]!) + (casting.spellAttackStat === "INT" ? c.bonuses.spellAttack : 0);
    c.potency = casting.potency === "arcane" ? c.bonuses.arcanePotency : c.bonuses.divinePotency;
  }
  c.critDice = c.barbarian ? (c.level >= 17 ? 3 : c.level >= 13 ? 2 : 0) : 0;
}

const BY_CLASS = CLASS_NAMES.map((cls) => BUILDS.flatMap((b, i) => (b.cls === cls ? [i] : [])));

/** A random class, then a random build of that class. */
export function newCharacter(dice: Dice, buildId = dice.pick(dice.pick(BY_CLASS))): Character {
  const c = new Character();
  const build = BUILDS[buildId]!;
  c.build = build;
  c.buildId = buildId;
  c.classId = CLASS_NAMES.indexOf(build.cls);
  c.raceId = (dice.next() * RACES.length) | 0;
  c.race = RACES[c.raceId]!;
  const rolled = {} as Record<Stat, number>;
  build.stats.forEach((stat, pick) => (rolled[stat] = rollForPick(stat, pick, dice.fn).total));
  c.scores = finalScores(rolled, racialModifiers(c.race, c.race.chooseTwo ? build.stats.slice(0, 2) : []));
  c.bonuses = statBonuses(c.scores);
  c.caster = ["Wizard", "Cleric", "Druid", "Bard"].includes(build.cls);
  c.lucky = c.race.name.startsWith("Halfling");
  c.front = build.row === "front";
  c.small = isSmall(c.race.name);
  c.elf = c.race.name.startsWith("Elf");
  for (const x of c.race.situational) {
    const m = /^\+(\d+) vs (.+)$/.exec(x.text);
    if (m) for (const w of m[2]!.split(" and ")) c.ward[w as Tag] = Number(m[1]);
  }
  c.hitDie = Number(/d(\d+)/.exec(classes[build.cls].hp[0]!)![1]);
  c.conPerDie = conHp(build.cls, c.bonuses);
  c.maxHp = level1Hp([build.cls], c.bonuses);
  c.hp = c.maxHp;
  const kit = isSmall(c.race.name) && build.small ? build.small : build;
  // Armour from the first starting option the character is strong enough to take.
  const two = kit.choiceTwo.find((o) => optionAvailable(o, c.scores.STR, [build.cls])) ?? "";
  const strong = (a: string) => (armourByName(a).strReq ?? 0) <= c.scores.STR;
  c.armour = build.armour.find((a) => (kit.choiceOne + two).includes(a) && strong(a)) ?? build.armour.find(strong) ?? null;
  c.shield = build.shield;
  c.armourDone = build.cls === "Barbarian" || build.cls === "Wizard";
  if (build.cls === "Ranger") c.favoured = capital(dice.pick(FAVOURED.favouredEnemyTypes!));
  if (build.cls === "Paladin") c.layOnHands = 5;
  refresh(c);
  learn(c, 1, dice);
  prepare(c, dice);
  c.slots = [...c.slotsMax];
  return c;
}
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Raises the character to the level its XP allows. Returns the levels gained. */
export function levelUp(c: Character, dice: Dice): number {
  const target = levelFor(c.build.cls, c.xp);
  const gained = target - c.level;
  while (c.level < target) {
    c.level++;
    const step = CLASS_TABLES[c.build.cls].hp[c.level - 1]!;
    let gain: number;
    if (step.kind === "flat") gain = step.amount;
    else {
      let r = dice.d(step.die);
      if (r === 1) r = dice.d(step.die);
      gain = hpForClassLevel(c.build.cls, r, 1, c.bonuses);
      c.hitDiceMax++;
      c.hitDice++;
    }
    c.maxHp += gain;
    c.hp += gain;
    learn(c, c.level, dice);
  }
  if (gained > 0) {
    refresh(c);
    prepare(c, dice);
  }
  return gained;
}

const ARMOUR = armour.filter((a) => a.baseAC !== null);

/** The best AC this character can buy with the gold available, or null. */
export function bestArmour(c: Character, gold: number): { name: string; cost: number; ac: number } | null {
  let best: { name: string; cost: number; ac: number } | null = null;
  let top = 0;
  for (const a of ARMOUR) {
    if (!canWear([c.build.cls], a.name) || (a.strReq !== null && c.scores.STR < a.strReq)) continue;
    const ac = armourClass([c.build.cls], a.name, c.shield, c.bonuses.ac).total;
    if (ac > top) top = ac;
    if (ac > c.ac && a.cost! <= gold && (!best || ac > best.ac || (ac === best.ac && a.cost! < best.cost))) best = { name: a.name, cost: a.cost!, ac };
  }
  if (c.ac >= top) c.armourDone = true;
  return best;
}

/** Puts on new or other armour. */
export function wear(c: Character, name: string): void {
  c.armour = name;
  c.armourWorn = 0;
  refresh(c);
}
/** Acid takes 1 AC off worn armour. Armour whose own AC falls to 10 is destroyed. */
export function corrode(c: Character): boolean {
  if (!c.armour) return false;
  c.armourWorn++;
  c.armourDone = false;
  if (armourByName(c.armour).baseAC! - c.armourWorn <= 10) {
    c.armour = null;
    c.armourWorn = 0;
  }
  refresh(c);
  return true;
}
/** Rust: metal armour, or else the weapon in hand. Destroyed at -5. */
export function rust(c: Character): boolean {
  if (c.metal) {
    c.armourWorn++;
    c.armourDone = false;
    if (c.armourWorn >= 5) {
      c.armour = null;
      c.armourWorn = 0;
    }
    refresh(c);
    return true;
  }
  return wearWeapon(c.main);
}
/** A point of damage off a corroded weapon, for the rest of this fight. */
export function wearWeapon(w: Weapon): boolean {
  if (w.worn >= 5) return false;
  w.worn++;
  w.bonus--;
  w.average--;
  return true;
}
/** Strength lost or regained. */
export function drainStrength(c: Character, n: number): void {
  c.strLost += n;
  c.scores.STR -= n;
  if (c.scores.STR > 0) {
    // The tables start at 3, so 1 and 2 count as 3.
    c.bonuses = statBonuses({ ...c.scores, STR: Math.max(3, c.scores.STR) });
    refresh(c);
  }
}
