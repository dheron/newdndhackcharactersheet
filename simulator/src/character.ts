// Party members: built with the character sheet's own rules, then boiled down to the numbers a fight needs.
import { racePowers, type Device, type Place, type Thing } from "./devices";
import type { Boon } from "./arms";
import type { Pet } from "./summons";
import { renewGifts, type Shape } from "./gifts";
import { turnLevel } from "./turning";
import { clampScore, racialModifiers, rollForPick } from "../../src/engine/abilities";
import { armourClass, conHp, hpForClassLevel, level1Hp, saves, statBonuses, type StatBonuses } from "../../src/engine/derive";
import { armourByName, isRangedWeapon, optionAvailable } from "../../src/engine/equipment";
import { hpStep, type HpStep } from "../../src/engine/levels";
import { CLASS_NAMES, armour, attackBonus, classes, decisions, races, spellSlots, weapons, type ClassName, type RaceRules, type Stat } from "../../src/rules";
import type { Tag } from "./abilities";
import { BUILDS, COMBOS, casts, follow, lineOf, order, suits, type Build } from "./builds";
import type { Ailment } from "./conditions";
import type { Foe } from "./foes";
import { mayWield, type Found, type Gear } from "./magic";
import { MONSTERS } from "./monsters";
import { W, type Ward } from "./protect";
import type { Dice } from "./rng";
import { SETTINGS } from "./settings";
import { learn, prepare, type Book } from "./spellbook";
import { CASTS, onList, type Damage, type SaveKind, type Spell } from "./spells";

export { BUILDS, LINES, type Build } from "./builds";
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
  /** Dice beyond the first pair, for a beast's natural attacks. No type: the blow's own. */
  more: [n: number, sides: number, type: Damage | null][] = [];
  /** Lost to corrosion in this fight. */
  worn = 0;
}

const FAVOURED = classes.Ranger as { favouredEnemyTypes?: string[] };

/** A spell that goes on after the turn it was cast. */
export interface Running { id: number; slot: number; uses: number; target: Foe | null }

export class Character {
  build!: Build;
  /** Its line in the totals: one for each base character, then one for each multiclass combination. */
  buildId = 0;
  classes: ClassName[] = [];
  /** The level in each class. */
  levels: number[] = [];
  race!: RaceRules;
  raceId = 0;
  scores!: Record<Stat, number>;
  bonuses!: StatBonuses;
  /** The highest of its class levels. */
  level = 1;
  xp = 0;
  maxHp = 1;
  hp = 1;
  /** Hit points a spent Hit Die adds, and its size. */
  hitDie = 8;
  conPerDie = 0;
  /** Hit Dice by class: size, Constitution bonus, all and left. */
  pool: { die: number; con: number; max: number; left: number }[] = [];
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
  /** Items with charges or that cast spells. */
  things: Thing[] = [];
  /** Powers of its race, with the uses left. */
  inborn: Thing[] = [];
  /** Rolls it can make again today, from a Luck Blade. */
  luck = 0;
  /** Better for its next attack: an ally's Help. */
  aided = false;
  /** Under the enemies' Prayer: -1 to saves. */
  prayedOn = false;
  /** The spell a Contingency holds, and whether its statuette has been paid for. */
  stored: { id: number; slot: number } | null = null;
  statuette = false;
  /** Dodging until its next turn. */
  dodges = false;
  /** What items add to its scores now. */
  lift: Partial<Record<Stat, number>> = {};
  /** What items without charges do: conditions kept off, a bonus on checks, and the rest of Device by the same names. */
  proof = 0;
  checks = 0;
  missiles = false;
  catches = false;
  regrows = 0;
  displaces = false;
  blinks = false;
  unseen = false;
  /** How many an item of flying carries, 0 without one. */
  flies = 0;
  /** The ceiling of this room is too low to fly under. */
  low = false;
  /** Casting Levitate on one of the party, not on an enemy. */
  lifts = false;
  /** Under a Fly or Levitate spell. */
  flying = false;
  /** Riding along on someone's Carpet of Flying. */
  carried = false;
  /** It has made a melee attack since its last turn began, so monsters on the ground can reach it in the air. */
  closed = false;
  daggers: Weapon | null = null;
  /** Displaced, until a hit this round. */
  veiled = false;
  /** Not a character but a creature called up by a spell. */
  pet: Pet | null = null;
  /** Spells on its weapon attacks, and what they add to an ordinary weapon. */
  boons: Boon[] = [];
  honed = 0;
  honedDamage = 0;
  /** Tasha's Otherworldly Guise. */
  guise: "upper" | "lower" | null = null;
  /** The Paladin who shares its pain (Warding Bond), and hit points from Heroes' Feast. */
  bond: Character | null = null;
  feast = 0;
  /** Vanished until its next turn (Blink). */
  away = false;
  /** The level it turns undead as. */
  turnAs = 0;
  /** A Belt of the Hellhound: +1d6 fire on melee hits. */
  hellfire = false;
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
  /** Protection spells on it, and all of them together as bits of W. */
  on: Ward[] = [];
  wards = 0;
  /** +5 AC from Shield until its next turn. */
  shieldUp = 0;
  /** Copies from Mirror Image, temporary hit points left from False Life, and hit points from Aid. */
  images = 0;
  life = 0;
  aid = 0;
  /** What its player had in mind before rolling. */
  meant!: Build;
  /** Dice of damage from Fire Shield. */
  flames = 0;
  /** Has cast a protection spell in this fight. */
  guarded = false;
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
  /** Spells in ready only because the party has a scroll of them, and prepared spells it also has a scroll of. */
  reads: Spell[] = [];
  copies: Spell[] = [];
  /** Wild Shape: uses left, and the form it is in. */
  shifts = 0;
  shape: Shape | null = null;
  /** The beast it still is between fights, with the hit points that has left. */
  stowed: { form: Shape["form"]; hp: number; ends: number } | null = null;
  /** Bardic Inspiration: uses left, and the size of the die it has been given. */
  songs = 0;
  inspired = 0;
  /** The Paladin whose aura helps its saves. */
  graced: Character | null = null;
  /** Monsters whose aura makes this character's saves worse. */
  gloom: readonly Foe[] = [];
  /** Divine Intervention: tried since the last long rest, and the hour it can be answered again. */
  prayed = false;
  prayAgain = 0;
  /** Slots left and slots a day, 1st level first. */
  slots: number[] = [];
  slotsMax: number[] = [];
  spellAttack = 0;
  potency = 0;
  /** The class those spells and slots belong to, its level, and the priorities it follows. */
  castAs: ClassName = "Fighter";
  castLevel = 1;
  castStyle!: Build;
  /** A second spellcasting class, with its own spells and slots. */
  two: Book | null = null;
  own: Spell[] = [];
  /** Penalty after being raised from the dead: 4, less 1 for each long rest. */
  weak = 0;
  saves!: Record<SaveKind | "item", { base: number; bonus: number }>;
  /** Racial bonuses to saves: against poison, fear and so on. */
  ward: Partial<Record<Tag, number>> = {};
  /** The same from magic items. */
  charm: Partial<Record<Tag, number>> = {};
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
  /** Cannot heal naturally until magic cures it. */
  diseased = false;
  /** What it usually prepares, for each class, while it has something else ready that the party needed. */
  usual: [string[], string[]] | null = null;
  /** Turned to stone, or mindless. Has no hit points left to fight with, but is not dead. */
  stone = false;
  /** Hit points it had then, for when it is restored. */
  stoneHp = 0;
  // During a fight.
  state = 0;
  ails: Ailment[] = [];
  /** Abilities it has already resisted for this fight. */
  immune: number[] = [];
  /** Those of them that last only until the start of its next turn. */
  fleeting: number[] = [];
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
  /** The monster it struck in melee this round, and so stands next to. */
  near: Foe | null = null;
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
/** A magic weapon's bonus in this character's hands: some are better for a Dwarf. */
const plusOf = (c: Character, gear: Gear | undefined) => (!gear ? 0 : gear.dwarf && c.race.name.startsWith("Dwarf") ? gear.dwarf : gear.plus);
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
  w.hit = most(c, "attack") + (w.ranged ? c.bonuses.rangedHit : c.bonuses.meleeHit);
  w.bonus = (w.ranged ? 0 : c.bonuses.damage) + (c.build.specialization === (w.ranged ? "ranged" : "melee") ? 2 : 0);
  const plus = plusOf(c, gear);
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
  c.hellfire = c.missiles = c.catches = c.displaces = c.blinks = c.unseen = false;
  c.proof = c.checks = c.regrows = c.flies = 0;
  c.charm = {};
  for (const { device, gem } of c.things) {
    if (device.resists) add(device.resists, 0.5);
    if (gem && device.gem === "type") add(gem, 0.5);
    if (gem) c.charm[gem as Tag] = (c.charm[gem as Tag] ?? 0) + 2;
    c.proof |= device.proof ?? 0;
    c.checks += device.checks ?? 0;
    c.regrows += device.regrows ?? 0;
    c.missiles ||= !!device.missiles;
    c.catches ||= !!device.catches;
    c.displaces ||= !!device.displaces;
    c.blinks ||= !!device.blinks;
    c.unseen ||= !!device.unseen;
    c.flies = Math.max(c.flies, device.flies ?? 0);
    if (device.hellfire) c.hellfire = true;
    for (const k of ["fire", "poison", "cold"] as const) if (device[k]) c.charm[k] = (c.charm[k] ?? 0) + device[k]!;
  }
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

/** Its level in a class, or 0. */
export function levelIn(c: Character, cls: ClassName): number {
  const i = c.classes.indexOf(cls);
  return i < 0 ? 0 : c.levels[i]!;
}
/** The best of its classes in one column. Extra Attack and Cleave from two classes do not add up. */
export function most(c: Character, column: "attack" | "attacks" | "cleaveDl" | "backstab"): number {
  let top = CLASS_TABLES[c.classes[0]!][column][c.levels[0]! - 1]!;
  for (let i = 1; i < c.classes.length; i++) top = Math.max(top, CLASS_TABLES[c.classes[i]!][column][c.levels[i]! - 1]!);
  return top;
}

/** Weapons and armour. */
function arms(c: Character): void {
  const { worn } = c;
  c.attacks = most(c, "attacks");
  c.cleaveDl = most(c, "cleaveDl");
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
  if (worn.armour?.gear.demonic) {
    // Demon Plate's claws: 1d8 slashing, magical, +1.
    const x = setWeapon(new Weapon(), "Hand Axe", c, false);
    c.pack.push(Object.assign(x, { name: "claws", dice: 1, sides: 8, hit: x.hit + 1, bonus: x.bonus + 1, plus: 1, types: 4, slashing: true, average: 4.5 + x.bonus + 1 }));
  }
  c.armourPlus = worn.armour?.gear.plus ?? 0;
  c.shieldPlus = worn.shield?.gear.plus ?? 0;
  c.ac = armourClass(c.classes, c.armour, c.shield, c.bonuses.ac).total - c.armourWorn + c.armourPlus + c.shieldPlus;
  let daggers = 0;
  for (const { device } of c.things) {
    c.ac += (device.ac ?? 0) + (!c.armour && !c.shield ? (device.bare ?? 0) : 0);
    daggers = Math.max(daggers, device.daggers ?? 0);
    if (device.bows) for (const w of [c.main, c.opener, ...c.pack]) if (w && /Bow$/.test(w.name)) {
      w.bonus += device.bows;
      w.average += device.bows;
    }
  }
  c.daggers = null;
  if (daggers) {
    // Thrown by the bracer, not the arm: the wearer's attack bonus and nothing for Strength.
    c.daggers = Object.assign(setWeapon(new Weapon(), "Dagger", c, false), { ranged: true, hit: most(c, "attack"), bonus: 0, average: 2.5 });
  }
  if (c.guise) c.ac += 2;
  c.metal = c.armour !== null && !/Padded|Leather|Hide/.test(c.armour);
  protect(c);
}
/** A manual or tome: a score goes up by 1 for good. No limit is stated, so only the ability tables' own: 24. */
export function teach(c: Character, stat: Stat): void {
  c.scores[stat]++;
  attune(c, true);
  refresh(c);
}
/** Scores raised by items, and what follows from them. */
function attune(c: Character, changed = false): void {
  if (!changed && !c.things.length && !hasAny(c.lift)) return;
  for (const stat of Object.keys(c.scores) as Stat[]) {
    const own = c.scores[stat] - (c.lift[stat] ?? 0);
    let n = own;
    for (const { device: d } of c.things) if (d.adds?.[stat]) n = Math.max(n, Math.min(20, n + d.adds[stat]!));
    for (const { device: d } of c.things) if (d.sets?.[stat]) n = Math.max(n, d.sets[stat]!);
    if (n === own) delete c.lift[stat];
    else c.lift[stat] = n - own;
    if (n !== c.scores[stat]) {
      c.scores[stat] = n;
      changed = true;
    }
  }
  if (!changed) return;
  c.bonuses = statBonuses({ ...c.scores, STR: Math.max(3, c.scores.STR) }, c.classes);
  c.armourDone = c.classes.some((cls) => cls === "Barbarian" || cls === "Wizard");
  // Constitution counts for every Hit Die, those already rolled too.
  let more = 0;
  c.classes.forEach((cls, i) => {
    const p = c.pool[i]!;
    const con = conHp(cls, c.bonuses);
    more += (con - p.con) * p.max;
    p.con = con;
  });
  c.conPerDie = conHp(c.build.cls, c.bonuses);
  more = Math.trunc(more / c.classes.length);
  c.maxHp = Math.max(1, c.maxHp + more);
  c.hp = Math.min(c.maxHp, c.hp > 0 ? Math.max(1, c.hp + more) : c.hp);
}
const hasAny = (o: object) => { for (const _ in o) return true; return false; };
/** Numbers that change with level or equipment. */
export function refresh(c: Character): void {
  attune(c);
  arms(c);
  const { worn } = c;
  const barbarian = levelIn(c, "Barbarian");
  const s = saves(c.race.name, c.classes.map((cls, i) => ({ cls, level: c.levels[i]! })), c.bonuses);
  // Danger Sense doubles the Dexterity bonus.
  const danger = barbarian >= 3 ? c.bonuses.blastSave : 0;
  c.saves = { death: s.deathParalyze, item: s.magicItem, petri: s.petrificationPolymorph, blast: { base: s.blastBarrage.base, bonus: s.blastBarrage.bonus + danger }, spell: s.spell };
  const luck = Math.max(0, ...HANDS.map((h) => worn[h]?.gear.saves ?? 0)) + c.things.reduce((t, x) => t + (x.device.saves ?? 0), 0);
  c.turnAs = c.things.some((x) => x.device.turns) ? Math.max(c.level, turnLevel(c)) : turnLevel(c);
  if (luck) for (const k in c.saves) {
    const x = c.saves[k as SaveKind];
    c.saves[k as SaveKind] = { base: x.base, bonus: x.bonus + luck };
  }
  const sure = c.things.reduce((t, x) => t + (x.device.itemSaves ?? 0), 0);
  if (sure) c.saves.item = { base: c.saves.item.base, bonus: c.saves.item.bonus + sure };
  c.evasion = levelIn(c, "Thief") >= 7 || c.things.some((x) => x.device.evades);
  c.backstab = most(c, "backstab");
  c.barbarian = barbarian > 0;
  c.explode = barbarian >= 9;
  c.castLevel = levelIn(c, c.castAs);
  power(c, c);
  if (c.two) {
    c.two.castLevel = levelIn(c, c.two.castAs);
    power(c, c.two);
  }
  c.critDice = barbarian >= 17 ? 3 : barbarian >= 13 ? 2 : 0;
  const powers = racePowers(c.race.name, c.level);
  if (powers.length !== c.inborn.length || powers.some((d, i) => c.inborn[i]!.device !== d)) c.inborn = powers.map((d) => c.inborn.find((t) => t.device === d) ?? { device: d, charges: 1 });
}

/** The bonus on an attack with an item that names none: as for a spell for a caster, or else the class's attack bonus. */
export const ownAttack = (c: Character) => Math.max(most(c, "attack"), c.spellAttack, c.two?.spellAttack ?? 0);
/** Slots, spell attack and potency of one spellcasting class. */
function power(c: Character, b: Book): void {
  const cls = b.castAs;
  b.slotsMax = spellSlots(cls, b.castLevel);
  const casting = decisions.spellcasting[cls];
  if (!casting) return;
  b.spellAttack = (cls === "Wizard" ? classes.Wizard.spellAttack![b.castLevel - 1]! : CLASS_TABLES[cls].attack[b.castLevel - 1]!) + (casting.spellAttackStat === "INT" ? c.bonuses.spellAttack : 0);
  b.potency = casting.potency === "arcane" ? c.bonuses.arcanePotency : c.bonuses.divinePotency;
  if ((cls === "Druid" || cls === "Ranger") && HANDS.some((h) => c.worn[h]?.gear.caster)) {
    b.spellAttack += 3;
    b.potency -= 3; // lower is harder to save against
  }
}
/** Whose spell this is, and whose slots it uses. Each class keeps its own. */
export const bookFor = (c: Character, s: Spell): Book => (c.two && c.two.own.includes(s) ? c.two : c);
/** All slots back, and the uses of class abilities. */
export function fillSlots(c: Character): void {
  renewGifts(c);
  for (const t of c.inborn) t.charges = 1;
  c.luck = HANDS.some((h) => c.worn[h]?.gear.rerolls) ? 1 : 0;
  c.slots = [...c.slotsMax];
  if (c.two) c.two.slots = [...c.two.slotsMax];
}
const WARRIORS: ClassName[] = ["Fighter", "Ranger", "Barbarian", "Paladin", "Thief"];

/**
 * Race, then scores, then class, as in the handbook. The player starts with an idea, which sets the order the scores are rolled in,
 * and changes it if the scores turn out to suit something else (David). With a line of the totals given, that is what it will be.
 */
export function newCharacter(dice: Dice, line?: number): Character {
  const c = new Character();
  c.raceId = (dice.next() * RACES.length) | 0;
  c.race = RACES[c.raceId]!;
  // Humans and Half-Elves place their two +1s before rolling: on the second and third scores they will roll.
  let mods = racialModifiers(c.race, c.race.chooseTwo ? ["STR", "DEX"] : []);
  const place = (order: Stat[]) => (mods = racialModifiers(c.race, c.race.chooseTwo ? order.slice(1, 3) : []));
  const roll = (stat: Stat, round: number) => clampScore(rollForPick(stat, round, dice.fn).total + mods[stat]);
  let build: Build;
  if (line === undefined) {
    const r = follow(c.raceId, dice, place, roll);
    build = r.build;
    c.scores = r.scores;
    c.meant = r.meant;
  } else {
    build = c.meant = line < BUILDS.length ? BUILDS[line]! : dice.pick(COMBOS[line - BUILDS.length]!);
    const list = order(build, dice);
    place(list);
    c.scores = Object.fromEntries(list.map((stat, round) => [stat, roll(stat, round)])) as Record<Stat, number>;
  }
  c.build = build;
  c.buildId = lineOf(build);
  c.classes = build.classes;
  c.levels = build.classes.map(() => 1);
  const casters = build.classes.flatMap((cls, i) => (casts(cls) ? [i] : []));
  c.castAs = build.classes[casters[0] ?? 0]!;
  c.castStyle = build.parts[casters[0] ?? 0]!;
  if (casters.length > 1) c.two = { castAs: build.classes[casters[1]!]!, castLevel: 1, castStyle: build.parts[casters[1]!]!, known: [], prepared: [], own: [], slots: [], slotsMax: [], spellAttack: 0, potency: 0 };
  c.bonuses = statBonuses(c.scores, build.classes);
  c.caster = !build.classes.some((cls) => WARRIORS.includes(cls));
  c.lucky = c.race.name.startsWith("Halfling");
  c.front = build.row === "front";
  c.small = isSmall(c.race.name);
  c.elf = c.race.name.startsWith("Elf");
  for (const x of c.race.situational) {
    const m = /^\+(\d+) vs (.+)$/.exec(x.text);
    if (m) for (const w of m[2]!.split(" and ")) c.ward[w as Tag] = Number(m[1]);
  }
  c.pool = build.classes.map((cls) => ({ die: Number(/d(\d+)/.exec(classes[cls].hp[0]!)![1]), con: conHp(cls, c.bonuses), max: 1, left: 1 }));
  c.hitDie = c.pool[0]!.die;
  c.conPerDie = conHp(build.cls, c.bonuses);
  c.hitDice = c.hitDiceMax = c.pool.length;
  c.maxHp = level1Hp([...build.classes], c.bonuses);
  c.hp = c.maxHp;
  const kit = isSmall(c.race.name) && build.small ? build.small : build;
  // Armour from the first starting option the character is strong enough to take.
  const two = kit.choiceTwo.find((o) => optionAvailable(o, c.scores.STR, [build.cls])) ?? "";
  const strong = (a: string) => (armourByName(a).strReq ?? 0) <= c.scores.STR;
  c.armour = build.armour.find((a) => (kit.choiceOne + two).includes(a) && strong(a)) ?? build.armour.find(strong) ?? null;
  c.shield = build.shield;
  c.armourDone = build.classes.some((cls) => cls === "Barbarian" || cls === "Wizard");
  if (build.classes.includes("Ranger")) c.favoured = capital(dice.pick(FAVOURED.favouredEnemyTypes!));
  c.layOnHands = 5 * levelIn(c, "Paladin");
  refresh(c);
  learn(c, c, 1, dice);
  if (c.two) learn(c, c.two, 1, dice);
  prepare(c, dice);
  fillSlots(c);
  return c;
}
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** The XP that gives every one of a character's classes this level. */
export const xpFor = (classes: readonly ClassName[], level: number) => classes.length * Math.max(...classes.map((cls) => CLASS_TABLES[cls].xp[level - 1]!));
/** Would this much more XP raise a class? */
export const nearlyUp = (c: Character, more: number) => c.classes.some((cls, i) => c.levels[i]! < LEVELS && Math.floor((c.xp + more) / c.classes.length) >= CLASS_TABLES[cls].xp[c.levels[i]!]!);

/** Raises the character to the levels its XP allows, each class with an equal share. Returns the levels gained. */
export function levelUp(c: Character, dice: Dice): number {
  const n = c.classes.length;
  let gained = 0;
  c.classes.forEach((cls, i) => {
    for (const target = levelFor(cls, Math.floor(c.xp / n)); c.levels[i]! < target; gained++) {
      const level = ++c.levels[i]!;
      const step = CLASS_TABLES[cls].hp[level - 1]!;
      let gain: number;
      if (step.kind === "flat") gain = n === 1 ? step.amount : Math.max(1, Math.floor(step.amount / n));
      else {
        let r = dice.d(step.die);
        if (r === 1) r = dice.d(step.die);
        gain = hpForClassLevel(cls, r, n, c.bonuses);
        c.pool[i]!.max++;
        c.pool[i]!.left++;
        c.hitDiceMax++;
        c.hitDice++;
      }
      c.maxHp += gain;
      c.hp += gain;
      if (cls === c.castAs) learn(c, c, level, dice);
      else if (cls === c.two?.castAs) learn(c, c.two, level, dice);
    }
  });
  c.level = Math.max(...c.levels);
  if (gained > 0) {
    refresh(c);
    prepare(c, dice);
  }
  return gained;
}

/** The next Hit Die to spend: the largest left. A multiclass character divides what it regains by its number of classes, as it did when it gained the die. */
const nextDie = (c: Character) => c.pool.reduce((a, b) => (b.left > 0 && (a.left <= 0 || b.die + 2 * b.con > a.die + 2 * a.con) ? b : a));
export const dieWorth = (c: Character) => { const d = nextDie(c); return ((d.die + 1) / 2 + d.con) / c.pool.length; };
export function spendDie(c: Character, dice: Dice): number {
  const d = nextDie(c);
  d.left--;
  c.hitDice--;
  return Math.max(0, Math.floor((dice.d(d.die) + d.con) / c.pool.length));
}
/** A Hit Die spent on something other than rest: what it rolls. */
export function burnDie(c: Character, dice: Dice): number {
  const d = nextDie(c);
  d.left--;
  c.hitDice--;
  return dice.d(d.die);
}
/** Half of all Hit Dice back after a long rest. */
export function regainDice(c: Character): void {
  for (let n = Math.min(c.hitDiceMax - c.hitDice, Math.max(1, c.hitDiceMax >> 1)); n > 0; n--) {
    const d = c.pool.reduce((a, b) => (b.max - b.left > a.max - a.left ? b : a));
    d.left++;
    c.hitDice++;
  }
}

const ARMOUR = armour.filter((a) => a.baseAC !== null);

/** A silvered weapon costs 50 gp and twice its ordinary price (David). */
export const silverCost = (name: string) => 50 + 2 * WEAPONS.get(name)!.cost;
/** May use this weapon: whatever any of its classes allows. */
const wields = (c: Character, name: string) => c.classes.some((cls, i) => mayWield(cls, c.elf, c.levels[i]!, name));
/** The next weapon worth buying to have at hand, or null: something blunt for skeletons and the like, then a silvered one. */
export function nextWeapon(c: Character, silver: boolean): { name: string; silver: boolean; cost: number } | null {
  const small = isSmall(c.race.name) && c.build.small;
  const close = c.melee ?? c.main;
  const oneHand = c.shield || !!c.build.offHand;
  if (!silver) {
    if (close.types & 1 || c.bought.some((b) => !b.silver)) return null;
    const name = BLUNT.find((n) => wields(c, n) && !(oneHand && twoHanded(n)) && (n !== "Maul" || (close.twoHanded && !small)));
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
    if (!suits(c.classes, a.name) || (a.strReq !== null && c.scores.STR < a.strReq)) continue;
    const ac = armourClass(c.classes, a.name, c.shield, c.bonuses.ac).total + c.shieldPlus;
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
    // The tables start at 3, so 1 and 2 count as 3. Above 24 is only for a moment: refresh puts a belt's score right.
    c.bonuses = statBonuses({ ...c.scores, STR: Math.min(24, Math.max(3, c.scores.STR)) }, c.classes);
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
  if (g?.strikes) dmg += 3;
  dmg *= (g?.times ?? 1) * (far ? (g?.hurls?.times ?? 1) : 1);
  if (g?.foe) dmg += 0.5;
  let t = p * dmg * swings(c, w);
  if (g?.crit) t += 0.05 * CRIT_WORTH[g.crit]! * swings(c, w);
  if (g?.caster && c.classes.some((cls) => cls === "Druid" || cls === "Ranger")) t += 5;
  if (g?.aura || g?.saves) t += 2;
  return t;
}

const trial = new Weapon();
const canUse = (c: Character, item: Found) => wields(c, item.base) && (!item.gear.only || c.classes.includes(item.gear.only as ClassName) || levelIn(c, "Thief") >= 10) && c.scores.STR >= (item.gear.str ?? 0);
const twoHanded = (name: string) => WEAPONS.get(name)!.twoHanded;

/** How much better off this character would be with the item in this place. 0 or less: no use. */
export function gain(c: Character, item: Found, slot: Slot): number {
  const { gear, base } = item;
  // A multiclass Thief still needs armour that leaves its other abilities alone.
  const thief = c.classes.length === 1 && levelIn(c, "Thief") >= 10;
  if (gear.kind === "Armour") {
    if (gear.shield) {
      if (slot !== "shield" || !(suits(c.classes, "Shield") || thief)) return 0;
      if (!gear.handsFree && (!c.build.shield || c.main.twoHanded || !!c.off?.twoHanded)) return 0;
      const now = c.shield ? 2 + c.shieldPlus : 0;
      return (2 + gear.plus - now + (gear.spellguard ? 1 : 0) - (c.spellguard ? 1 : 0) + (gear.handsFree && !c.shield ? 0.01 : 0)) * (c.front ? 1.5 : 1);
    }
    // Demon Plate cannot be taken off.
    if (slot !== "armour" || c.worn.armour?.gear.demonic) return 0;
    const rule = armourByName(base);
    if (!(suits(c.classes, base) || thief || (gear.elven && c.classes.every((cls) => ["Wizard", "Bard", "Thief"].includes(cls) || suits([cls], base))))) return 0;
    if (!gear.elven && rule.strReq !== null && c.scores.STR < rule.strReq) return 0;
    const ac = armourClass(c.classes, base, c.shield, c.bonuses.ac).total + gear.plus - item.eaten + c.shieldPlus;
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
  return trial.plus > Math.max(best.plus, plusOf(c, c.worn.spare?.gear)) ? 0.01 * trial.plus : 0;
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
/** How many items of a kind one character can use. The docs do not say: one in each place, and two rings. */
const ROOM = (place: Place) => (place === "wand" ? SETTINGS.wands : place === "ring" ? 2 : 1);
/** A wand works for anyone with its spell on their class list, able to cast it yet or not, and for a Thief with Use Magic Device (David). Other items ask nothing. */
export const canPoint = (c: Character, d: Device, cast: number): boolean =>
  d.place !== "wand" || levelIn(c, "Thief") >= 10 || c.classes.some((cls) => onList(cls, CASTS[cast]!.name));
/** How well an item suits this character: 0, not at all. Items that take an action go to whoever's own attack is worth least. */
function suitsThing(c: Character, d: Device): number {
  if (c.dead || c.stone) return 0;
  if (d.place === "wand" && !d.powers.some((p) => canPoint(c, d, p.cast))) return 0;
  if (d.recalls) return c.slotsMax.length || c.two ? 1 + c.level : 0;
  if (d.turns) return c.level > turnLevel(c) ? 100 + c.level - 2 * turnLevel(c) : 0;
  if (d.hellfire && !c.main.ranged) return 200 + c.attacks;
  const near = c.front ? 2 : 1;
  if (d.sets || d.adds) {
    const [stat, n] = Object.entries(d.sets ?? d.adds!)[0] as [Stat, number];
    // A manual's worth of Strength is no use to an archer, nor Intelligence to a Fighter.
    const own = c.scores[stat] - (c.lift[stat] ?? 0);
    const up = d.sets ? n - own : Math.min(n, 20 - own);
    if (up <= 0 || (stat === "STR" && c.main.ranged) || (stat === "INT" && c.castAs !== "Wizard" && c.two?.castAs !== "Wizard")) return 0;
    return (up * (stat === "DEX" ? (c.main.ranged ? 3 : c.metal ? 0.5 : 1) : near)) / (stat === "STR" && c.caster ? 4 : 1);
  }
  if (d.bare) return c.armour || c.shield ? 0 : near;
  if (d.bows) return /Bow$/.test(c.main.name) ? 1 + c.attacks : 0;
  // Out of reach in the air is for whoever stands back and shoots or casts, the weakest first (David).
  if (d.flies) return c.front || !(c.caster || c.main.ranged) ? 0 : 1 + 100 / c.maxHp;
  if (d.camp || d.regrows || d.saves || d.checks || d.ac || d.proof || d.gem || d.cold || d.missiles || d.catches || d.evades || d.displaces || d.blinks || d.unseen || d.cushions)
    return near + (d.evades && c.evasion ? -near : 0) + (d.regrows ? c.maxHp / 100 : 0);
  const s = d.powers.length === 1 ? CASTS[d.powers[0]!.cast]! : null;
  // Hidden, a Thief can Backstab.
  if (s?.shelter?.state === W.HIDDEN && s.shelter.n === 1) return s.shelter.who === "self" ? near + (c.backstab > 1 ? 100 * c.backstab : 0) : c.backstab > 1 ? 0.5 : 1;
  // What works only on whoever holds it goes to the front, and spells on its own weapon to whoever hits hardest.
  if (s?.shelter?.who === "self") return near;
  if (s?.arm?.who === "self") return s.arm.how !== "any" && (s.arm.how === "ranged") !== c.main.ranged ? 0 : worth(c, c.main, c.main.ranged);
  // Nobody can point two at once.
  return 100 / (1 + Math.max(0, worth(c, c.main, c.main.ranged)) * (c.caster ? 0.5 : 1)) / (d.place === "wand" ? 1 + c.things.filter((x) => x.device.place === "wand").length : 1);
}
/** Hands out items. A better one takes the place of a cheaper one, which goes to the next in line or back on the pile. */
export function handOut(party: Character[], pile: Thing[], price: (d: Device) => number, log: ((c: Character, t: Thing) => void) | null = null): void {
  const queue = pile.splice(0).sort((a, b) => price(b.device) - price(a.device));
  while (queue.length) {
    const t = queue.shift()!;
    const d = t.device;
    let best: Character | null = null;
    let top = 0;
    let out: Thing | null = null;
    for (const c of party) {
      const n = suitsThing(c, d);
      if (n <= top || c.things.some((x) => x.device.name === d.name)) continue;
      const same = c.things.filter((x) => x.device.place === d.place);
      let old: Thing | null = null;
      if (same.length >= ROOM(d.place)) {
        old = same.filter((x) => !x.device.cursed && price(x.device) < price(d)).sort((a, b) => price(a.device) - price(b.device))[0] ?? null;
        if (!old) continue;
      }
      [best, top, out] = [c, n, old];
    }
    if (!best) {
      pile.push(t);
      continue;
    }
    if (out) {
      best.things.splice(best.things.indexOf(out), 1);
      queue.push(out);
    }
    best.things.push(t);
    refresh(best);
    if (log) log(best, t);
  }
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
