// Party members: built with the character sheet's own rules, then boiled down to the numbers a fight needs.
import buildData from "../data/builds.json";
import { finalScores, racialModifiers, rollForPick } from "../../src/engine/abilities";
import { armourClass, conHp, hpForClassLevel, level1Hp, saves, statBonuses, type StatBonuses } from "../../src/engine/derive";
import { armourByName, canWear, isRangedWeapon, optionAvailable } from "../../src/engine/equipment";
import { hpStep, type HpStep } from "../../src/engine/levels";
import { CLASS_NAMES, armour, attackBonus, classes, decisions, races, spellSlots, weapons, type ClassName, type RaceRules, type Stat } from "../../src/rules";
import type { Tag } from "./abilities";
import type { Ailment } from "./conditions";
import type { Foe } from "./foes";
import { mayWield, type Found } from "./magic";
import { MONSTERS } from "./monsters";
import type { Dice } from "./rng";
import { learn, prepare } from "./spellbook";
import type { Damage, SaveKind } from "./spells";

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

export type Slot = "main" | "melee" | "off" | "spare" | "dancer" | "opener" | "arrow" | "armour" | "shield";
export type Worn = Record<Slot, Found | null>;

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
  twoHanded = false;
  /** Damage types it can do: 1 bludgeoning, 2 piercing, 4 slashing. */
  types = 0;
  /** Its magic bonus, for monsters that ignore weaker weapons. 0 for an ordinary weapon. */
  plus = 0;
  /** The magic item, if it is one. */
  item: Found | null = null;
  silver = false;
  /** Blood drunk in this fight (Bone Sword). */
  fury = 0;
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
  /** Magic items in use. */
  worn: Worn = { main: null, melee: null, off: null, spare: null, dancer: null, opener: null, arrow: null, armour: null, shield: null };
  /** Ordinary weapons bought to have at hand. */
  bought: { name: string; silver: boolean }[] = [];
  /** Other weapons to turn to when a monster shrugs off the first: those bought, the old one, and a spare magic one. */
  pack: Weapon[] = [];
  dancer: Weapon | null = null;
  opener: Weapon | null = null;
  /** Bonuses from magic armour and shield. */
  armourPlus = 0;
  shieldPlus = 0;
  /** Share of each kind of damage it takes, from magic items, or null. */
  soak: Partial<Record<Damage, number>> | null = null;
  solid = false;
  /** Advantage on saves against spells: from a Spellguard Shield, and in a Holy Avenger's aura. */
  spellguard = false;
  blessed = false;
  /** AC from a Defender this round, and temporary hit points. */
  parry = 0;
  temp = 0;
  /** Its Bone Sword is full, so attacks by it and on it have advantage. */
  frenzy = false;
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
  /** Enemies its attack spells would not finish, with no control spell on them yet. */
  tough: Foe[] = [];
  /** The last round it used its reaction to counter a spell. */
  countered = 0;
  castSlot = 0;
  running: Running[] = [];
  /** The monster that last dropped this character, so a later death counts against it. */
  downedBy = -1;
  /** The monster that cursed or infected it. */
  cursedBy = -1;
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

const TYPE_BITS: Record<string, number> = { B: 1, P: 2, S: 4 };
/** The weapon table, read once. */
const WEAPONS = new Map(weapons.map((x) => [x.name, {
  cost: x.cost!, one: dieOf(x.damage!, false), two: dieOf(x.damage!, true), ranged: isRangedWeapon(x), slashing: x.type === "S",
  types: x.type!.split("/").reduce((t, b) => t + TYPE_BITS[b]!, 0), loading: x.traits.includes("Loading"), heavy: x.traits.includes("Heavy"), twoHanded: x.traits.includes("Two-Handed"),
}]));
/** item: the magic weapon to use in place of the named one. */
function setWeapon(w: Weapon, ordinary: string, c: Character, twoHands: boolean, item: Found | null = null): Weapon {
  const name = item ? item.base : ordinary;
  const gear = item?.gear;
  const rule = WEAPONS.get(name)!;
  const [n, s] = twoHands ? rule.two : rule.one;
  w.name = name;
  w.ranged = rule.ranged;
  w.dice = n;
  w.sides = s;
  w.hit = CLASS_TABLES[c.build.cls].attack[c.level - 1]! + (w.ranged ? c.bonuses.rangedHit : c.bonuses.meleeHit);
  w.bonus = (w.ranged ? 0 : c.bonuses.damage) + (c.build.specialization === (w.ranged ? "ranged" : "melee") ? 2 : 0);
  const plus = !gear ? 0 : gear.dwarf && c.race.name.startsWith("Dwarf") ? gear.dwarf : gear.plus;
  w.hit += plus;
  if (!gear?.hitOnly) w.bonus += plus;
  if (gear?.con) w.bonus += c.conPerDie;
  w.plus = plus;
  w.item = item;
  w.fury = 0;
  w.average = (n * (s + 1)) / 2 + w.bonus;
  w.types = rule.types;
  w.twoHanded = rule.twoHanded;
  w.slashing = rule.slashing;
  w.worn = 0;
  w.loading = rule.loading && !gear?.fast;
  w.heavyPenalty = isSmall(c.race.name) && rule.heavy;
  return w;
}

/** Best first. */
const BLUNT = ["Maul", "Warhammer", "Quarterstaff", "Mace", "Club"];
const HANDS = ["main", "melee", "off", "spare"] as const;
/** What magic items do about damage. */
function protect(c: Character): void {
  c.solid = c.spellguard = false;
  c.soak = null;
  const add = (type: Damage, share: number) => {
    c.soak ??= {};
    c.soak[type] = Math.min(c.soak[type] ?? 1, share);
  };
  for (const s of ["armour", "shield", "main", "melee", "off"] as const) {
    const item = c.worn[s];
    if (!item) continue;
    const { gear } = item;
    if (gear.solid) c.solid = true;
    if (gear.spellguard) c.spellguard = true;
    if (gear.resistsOne) add(item.foe as Damage, 0.5);
    if (gear.resists) add(gear.resists, 0.5);
    if (gear.immune) add(gear.immune, 0);
    if (gear.tough) for (const t of ["bludgeoning", "piercing", "slashing"] as const) add(t, 0.5);
  }
}

/** Weapons and armour. */
function arms(c: Character): void {
  const { worn } = c;
  const cls = c.build.cls;
  const t = CLASS_TABLES[cls];
  c.attacks = t.attacks[c.level - 1]!;
  c.cleaveDl = t.cleaveDl[c.level - 1]!;
  const small = isSmall(c.race.name) && c.build.small;
  const twoHands = !(c.shield && !worn.shield?.gear.handsFree) && !c.build.offHand;
  setWeapon(c.main, small ? small.weapon : c.build.weapon, c, twoHands, worn.main);
  c.melee = c.build.meleeWeapon ? setWeapon(c.melee ?? new Weapon(), c.build.meleeWeapon, c, twoHands, worn.melee) : null;
  c.off = c.build.offHand ? setWeapon(c.off ?? new Weapon(), c.build.offHand, c, false, worn.off) : null;
  c.dancer = worn.dancer ? setWeapon(c.dancer ?? new Weapon(), "", c, false, worn.dancer) : null;
  c.opener = worn.opener ? setWeapon(c.opener ?? new Weapon(), "", c, false, worn.opener) : null;
  c.pack.length = 0;
  for (const b of c.bought) {
    const x = setWeapon(new Weapon(), b.name, c, twoHands);
    x.silver = b.silver;
    c.pack.push(x);
  }
  if (worn.spare) c.pack.push(setWeapon(new Weapon(), "", c, twoHands, worn.spare));
  // A magic weapon may be a poor choice against one monster, so the old one stays in the pack.
  if (worn.main) c.pack.push(setWeapon(new Weapon(), small ? small.weapon : c.build.weapon, c, twoHands));
  c.armourPlus = worn.armour?.gear.plus ?? 0;
  c.shieldPlus = worn.shield?.gear.plus ?? 0;
  c.ac = armourClass([cls], c.armour, c.shield, c.bonuses.ac).total - c.armourWorn + c.armourPlus + c.shieldPlus;
  c.metal = c.armour !== null && !/Padded|Leather|Hide/.test(c.armour);
  protect(c);
}
/** Numbers that change with level or equipment. */
export function refresh(c: Character): void {
  arms(c);
  const { worn } = c;
  const cls = c.build.cls;
  const t = CLASS_TABLES[cls];
  const s = saves(c.race.name, [{ cls, level: c.level }], c.bonuses);
  // Danger Sense doubles the Dexterity bonus.
  const danger = cls === "Barbarian" && c.level >= 3 ? c.bonuses.blastSave : 0;
  c.saves = { death: s.deathParalyze, item: s.magicItem, petri: s.petrificationPolymorph, blast: { base: s.blastBarrage.base, bonus: s.blastBarrage.bonus + danger }, spell: s.spell };
  const luck = Math.max(0, ...HANDS.map((h) => worn[h]?.gear.saves ?? 0));
  if (luck) for (const k in c.saves) {
    const x = c.saves[k as SaveKind];
    c.saves[k as SaveKind] = { base: x.base, bonus: x.bonus + luck };
  }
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
  if (HANDS.some((h) => worn[h]?.gear.caster) && (cls === "Druid" || cls === "Ranger")) {
    c.spellAttack += 3;
    c.potency -= 3; // lower is harder to save against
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

/** A silvered weapon costs 50 gp and twice its ordinary price (David). */
export const silverCost = (name: string) => 50 + 2 * WEAPONS.get(name)!.cost;
/** The next weapon worth buying to have at hand, or null: something blunt for skeletons and the like, then a silvered one. */
export function nextWeapon(c: Character, silver: boolean): { name: string; silver: boolean; cost: number } | null {
  const cls = c.build.cls;
  const small = isSmall(c.race.name) && c.build.small;
  const close = c.melee ?? c.main;
  const oneHand = c.shield || !!c.build.offHand;
  if (!silver) {
    if (close.types & 1 || c.bought.some((b) => !b.silver)) return null;
    const name = BLUNT.find((n) => mayWield(cls, c.elf, c.level, n) && !(oneHand && twoHanded(n)) && (n !== "Maul" || (close.twoHanded && !small)));
    return name ? { name, silver, cost: WEAPONS.get(name)!.cost } : null;
  }
  // Casters stay with their spells.
  if ((c.caster && !c.front) || c.bought.some((b) => b.silver)) return null;
  const name = c.build.meleeWeapon ?? (small ? small.weapon : c.build.weapon);
  return { name, silver, cost: silverCost(name) };
}
export function buyWeapon(c: Character, w: { name: string; silver: boolean }): void {
  c.bought.push({ name: w.name, silver: w.silver });
  arms(c);
}

/** The best AC this character can buy with the gold available, or null. */
export function bestArmour(c: Character, gold: number): { name: string; cost: number; ac: number } | null {
  let best: { name: string; cost: number; ac: number } | null = null;
  let top = 0;
  for (const a of ARMOUR) {
    if (!canWear([c.build.cls], a.name) || (a.strReq !== null && c.scores.STR < a.strReq)) continue;
    const ac = armourClass([c.build.cls], a.name, c.shield, c.bonuses.ac).total + c.shieldPlus;
    if (ac > top) top = ac;
    if (ac > c.ac && a.cost! <= gold && (!best || ac > best.ac || (ac === best.ac && a.cost! < best.cost))) best = { name: a.name, cost: a.cost!, ac };
  }
  if (c.ac >= top) c.armourDone = true;
  return best;
}

/** Puts on new or other armour. Returns the magic armour it replaces, if any. */
export function wear(c: Character, name: string, item: Found | null = null): Found | null {
  const old = c.worn.armour;
  if (old) old.eaten = c.armourWorn;
  c.worn.armour = item;
  c.armour = name;
  c.armourWorn = item?.eaten ?? 0;
  c.armourDone = false;
  refresh(c);
  return old;
}
/** Acid takes 1 AC off worn armour. Armour whose own AC falls to 10 is destroyed. */
export function corrode(c: Character): boolean {
  if (!c.armour) return false;
  c.armourWorn++;
  c.armourDone = false;
  if (armourByName(c.armour).baseAC! + c.armourPlus - c.armourWorn <= 10) {
    c.armour = c.worn.armour = null;
    c.armourWorn = 0;
  }
  refresh(c);
  return true;
}
/** Rust: metal armour, or else the weapon in hand. Destroyed at -5. */
export function rust(c: Character): boolean {
  if (c.metal && !c.worn.armour) {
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
  if (w.worn >= 5 || w.plus) return false; // only nonmagical weapons (Monster Manual)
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

// ---- Sharing out magic items ----

/** The typical AC at each character level: the average of monsters of that DL. */
const TYPICAL_AC = Array.from({ length: LEVELS + 1 }, (_, l) => {
  const m = MONSTERS.filter((x) => Math.abs(x.dl - l) <= 1);
  return m.reduce((t, x) => t + x.ac, 0) / m.length;
});
/** What a critical hit adds on average, roughly, to compare items when the party shares them out. */
const CRIT_WORTH: Record<string, number> = { smite: 7, slay: 40, behead: 80, leech: 20, wither: 30 };
const swings = (c: Character, w: Weapon) => (w.loading ? 1 : c.attacks) + (w.item?.gear.attacks ?? 0);
/** Roughly the damage a turn with this weapon against a typical enemy of the character's level. */
export function worth(c: Character, w: Weapon, far: boolean): number {
  let p = Math.min(0.95, Math.max(0.05, (21 + w.hit - TYPICAL_AC[c.level]!) / 20));
  if (w.heavyPenalty) p *= p;
  const g = w.item?.gear;
  let dmg = w.average;
  if (g?.extra) {
    const [n, s] = g.extra.dmg;
    dmg += ((n * (s + 1)) / 2) * (g.extra.only ? 0.15 : 1);
  }
  if (g?.builds) dmg += 2;
  dmg *= (g?.times ?? 1) * (far ? (g?.hurls?.times ?? 1) : 1);
  if (g?.foe) dmg += 0.5;
  let t = p * dmg * swings(c, w);
  if (g?.crit) t += 0.05 * CRIT_WORTH[g.crit]! * swings(c, w);
  if (g?.caster && (c.build.cls === "Druid" || c.build.cls === "Ranger")) t += 5;
  if (g?.aura || g?.saves) t += 2;
  return t;
}

const trial = new Weapon();
const canUse = (c: Character, item: Found) => mayWield(c.build.cls, c.elf, c.level, item.base) && (!item.gear.only || item.gear.only === c.build.cls || (c.build.cls === "Thief" && c.level >= 10)) && c.scores.STR >= (item.gear.str ?? 0);
const twoHanded = (name: string) => WEAPONS.get(name)!.twoHanded;

/** How much better off this character would be with the item in this place. 0 or less: no use. */
export function gain(c: Character, item: Found, slot: Slot): number {
  const { gear, base } = item;
  const thief = c.build.cls === "Thief" && c.level >= 10;
  if (gear.kind === "Armour") {
    if (gear.shield) {
      if (slot !== "shield" || !(canWear([c.build.cls], "Shield") || thief)) return 0;
      if (!gear.handsFree && (!c.build.shield || c.main.twoHanded || !!c.off?.twoHanded)) return 0;
      const now = c.shield ? 2 + c.shieldPlus : 0;
      return (2 + gear.plus - now + (gear.spellguard ? 1 : 0) - (c.spellguard ? 1 : 0) + (gear.handsFree && !c.shield ? 0.01 : 0)) * (c.front ? 1.5 : 1);
    }
    if (slot !== "armour") return 0;
    const rule = armourByName(base);
    if (!(canWear([c.build.cls], base) || thief || (gear.elven && ["Wizard", "Bard", "Thief"].includes(c.build.cls)))) return 0;
    if (!gear.elven && rule.strReq !== null && c.scores.STR < rule.strReq) return 0;
    const ac = armourClass([c.build.cls], base, c.shield, c.bonuses.ac).total + gear.plus - item.eaten + c.shieldPlus;
    const good = (g: Found["gear"] | undefined) => (!g ? 0 : g.tough ? 6 : (g.solid ? 0.5 : 0) + (g.resistsOne ? 0.5 : 0) + (g.immune ? 1 : 0) + (g.coat ? 0.5 : 0));
    return (ac + good(gear) - c.ac - good(c.worn.armour?.gear)) * (c.front ? 1.5 : 1);
  }
  if (gear.shield || !canUse(c, item)) return 0;
  const bow = /Bow$/.test(base);
  if (gear.slays) return slot === "arrow" && !c.worn.arrow && /Bow$/.test(c.main.name) ? 1 : 0;
  const share = c.caster ? 0.5 : 1; // casters seldom swing
  if (gear.dances) {
    if (slot !== "dancer" || c.worn.dancer) return 0;
    setWeapon(trial, "", c, false, item);
    return (worth(c, trial, false) / c.attacks) * share;
  }
  if (gear.opener) return slot === "opener" && !c.worn.opener ? 0.5 * share : 0;
  if (slot === "dancer" || slot === "opener" || slot === "arrow" || slot === "armour" || slot === "shield") return 0;
  const hands = c.shield && !c.worn.shield?.gear.handsFree;
  if (twoHanded(base) && (hands || c.build.offHand)) return 0;
  setWeapon(trial, "", c, !hands && !c.build.offHand, item);
  const shoots = c.main.ranged || (c.melee !== null && c.build.meleeWeapon !== null);
  if (slot === "main") {
    if (shoots ? !trial.ranged && !gear.hurls : trial.ranged) return 0;
    return (worth(c, trial, shoots) - worth(c, c.main, shoots)) * share;
  }
  if (trial.ranged || bow) return 0;
  if (slot === "melee") return c.melee ? (worth(c, trial, false) - worth(c, c.melee, false)) * 0.25 * share : 0;
  if (slot === "off") return c.off ? (worth(c, trial, false) - worth(c, c.off, false)) / c.attacks : 0;
  // A spare for monsters that ordinary weapons do not hurt.
  const best = c.melee ?? c.main;
  return trial.plus > Math.max(best.plus, c.worn.spare?.gear.plus ?? 0) ? 0.01 * trial.plus : 0;
}

/** Puts a magic item in its place. Returns what it replaces. */
export function equip(c: Character, item: Found, slot: Slot): Found | null {
  if (slot === "armour") return wear(c, item.base, item);
  const old = c.worn[slot];
  c.worn[slot] = item;
  if (slot === "shield") c.shield = true;
  if ([old, item].some((x) => x?.gear.saves || x?.gear.caster)) refresh(c);
  else arms(c);
  return old;
}
const WEAPON_SLOTS: Slot[] = ["main", "off", "melee", "dancer", "opener", "arrow", "spare"];
export const slotsOf = (item: Found): Slot[] => (item.gear.kind === "Weapon" ? WEAPON_SLOTS : [item.gear.shield ? "shield" : "armour"]);

interface Offer { n: number; slot: Slot | null }
/**
 * Shares out magic items: each goes to whoever gains most, until nobody would gain from a change.
 * What nobody wants goes on the pile. The pile itself is looked through only when it is passed as `stash`.
 */
export function outfit(party: Character[], stash: Found[], pile: Found[], log: ((c: Character, item: Found) => void) | null = null): void {
  // The best place for each item with each character. Only the character that changed is looked at again.
  const best = (c: Character, item: Found): Offer => {
    const o: Offer = { n: 0.005, slot: null };
    if (!c.dead && !c.stone) for (const slot of slotsOf(item)) {
      const n = gain(c, item, slot);
      if (n > o.n) [o.n, o.slot] = [n, slot];
    }
    return o;
  };
  const offers = stash.map((item) => party.map((c) => best(c, item)));
  for (;;) {
    let top: Offer | null = null;
    let at = 0;
    let who = 0;
    offers.forEach((row, i) => row.forEach((o, k) => {
      if (o.slot && (!top || o.n > top.n)) [top, at, who] = [o, i, k];
    }));
    if (!top) break;
    const c = party[who]!;
    const { slot } = top as Offer;
    const [item] = stash.splice(at, 1);
    offers.splice(at, 1);
    const old = equip(c, item!, slot!);
    if (old) {
      stash.push(old);
      offers.push(party.map((x) => best(x, old)));
    }
    stash.forEach((x, i) => (offers[i]![who] = best(c, x)));
    if (log && slot !== "spare") log(c, item!);
  }
  pile.push(...stash);
}
/** Everything magic a character has on, for the party to keep. */
export function strip(c: Character): Found[] {
  const out: Found[] = [];
  for (const k in c.worn) {
    const item = c.worn[k as Slot];
    if (!item) continue;
    if (k === "armour") item.eaten = c.armourWorn;
    out.push(item);
    c.worn[k as Slot] = null;
  }
  return out;
}
