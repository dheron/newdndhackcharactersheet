// Running totals. Everything is a plain array of numbers so results from several cores can be added together.
import { ABILITIES, HEX_NAMES } from "./abilities";
import { LINES } from "./builds";
import { ITEMS } from "./dungeon";
import { GEAR } from "./magic";
import { MONSTERS } from "./monsters";
import { COMBAT_SPELLS } from "./spellbook";
import { DEVICES, MISC, POTIONS } from "./devices";
import { CASTS, SPELLS } from "./spells";

export const LEVEL_FIELDS = [
  "reached", "ended", "rooms", "hours", "shortRests", "longRests", "roomFights", "wanderFights", "fled", "rounds",
  "downs", "deaths", "wipes", "monsterXp", "treasureXp", "coins", "itemValue", "armourSpend", "weaponSpend", "armourBought", "raiseSpend", "restDice", "restHp", "items", "unspent", "depth", "shallow", "townLevel", "townPotions", "craftDays", "craftSpend", "madeHeals", "madeShields", "madeScrolls",
  "scouted", "seen", "avoided", "crept",
] as const;
export type LevelField = (typeof LEVEL_FIELDS)[number];
export const MONSTER_FIELDS = ["fights", "count", "killed", "damage", "downs", "deaths", "wipes",
  // Turn Undead: how often it was tried against one, and what came of it.
  "prayedAt", "turned", "destroyed"] as const;
export type MonsterField = (typeof MONSTER_FIELDS)[number];
export const BUILD_FIELDS = ["made", "fights", "downs", "deaths", "damage", "taken", "kills"] as const;
export type BuildField = (typeof BUILD_FIELDS)[number];

export const SPELL_FIELDS = ["casts", "spoiled", "uses", "slots", "damage", "enemies", "kills", "healed", "revived", "cured", "castsAtLevel",
  // Control spells. tries: enemies it was cast at. landed: those it took hold of. turns: turns they lost. hindered: turns they took in spite of it. removed: out of the fight for good.
  "tries", "landed", "turns", "hindered", "removed"] as const;
export type SpellField = (typeof SPELL_FIELDS)[number];

export const GEAR_FIELDS = ["found", "turns", "hits", "damage", "extra", "kills", "procs", "tried", "useful", "ac", "fights", "wipes"] as const;
export type GearField = (typeof GEAR_FIELDS)[number];

/** Items with charges. held: fights with one in the party. uses: times it was used. gone: melted or burnt out. */
export const THING_FIELDS = ["found", "held", "uses", "gone"] as const;
export type ThingField = (typeof THING_FIELDS)[number];
/** woke: characters brought back up from 0 hit points. */
export const POTION_FIELDS = ["found", "made", "drunk", "woke"] as const;
export type PotionField = (typeof POTION_FIELDS)[number];

/** Wild Shape, by form. taken: times. broken: times it fell to 0 hit points. soaked: damage it took. */
export const FORM_FIELDS = ["taken", "turns", "damage", "kills", "soaked", "broken"] as const;
export type FormField = (typeof FORM_FIELDS)[number];

/** What monsters do to characters. One line for each ability, then each damage spell, then each condition spell.
 * tries and failed: saves and checks. turns: actions characters lost. spoiled: spells lost to a failed Constitution check. */
export const TRICK_FIELDS = ["uses", "tries", "failed", "damage", "downs", "turns", "stoned", "spoiled"] as const;
export type TrickField = (typeof TRICK_FIELDS)[number];
export const TRICKS = ABILITIES.length + SPELLS.length + HEX_NAMES.length;

// A cell is one like-for-like situation: dungeon level, kind of fight, and where the DL fell on the worksheet row.
/** The worksheet's 7 places on a row, and one for many weaker monsters. */
const PLACES = 8;
export const CELLS = 20 * 3 * PLACES;
export const cellOf = (level: number, kind: number, slot: number) => (level * 3 + kind) * PLACES + slot;
/** Room for the largest group there can be. */
export const SIZES = 12;

export class Stats {
  campaigns = 0;
  finished = 0;
  stalled = 0;
  level = Object.fromEntries(LEVEL_FIELDS.map((f) => [f, new Array<number>(21).fill(0)])) as Record<LevelField, number[]>;
  build = Object.fromEntries(BUILD_FIELDS.map((f) => [f, new Array<number>(LINES.length).fill(0)])) as Record<BuildField, number[]>;
  monster = Object.fromEntries(MONSTER_FIELDS.map((f) => [f, new Array<number>(MONSTERS.length).fill(0)])) as Record<MonsterField, number[]>;
  cellFights = new Array<number>(CELLS).fill(0);
  cellWipes = new Array<number>(CELLS).fill(0);
  cellDowns = new Array<number>(CELLS).fill(0);
  cellDeaths = new Array<number>(CELLS).fill(0);
  /** Main monster of the fight by cell. */
  monsterCell = new Array<number>(MONSTERS.length * CELLS).fill(0);
  mainFights = new Array<number>(MONSTERS.length).fill(0);
  mainWipes = new Array<number>(MONSTERS.length).fill(0);
  mainDowns = new Array<number>(MONSTERS.length).fill(0);
  mainDeaths = new Array<number>(MONSTERS.length).fill(0);
  itemsFound = new Array<number>(ITEMS.length).fill(0);
  /** Fights and wipes by number of monsters (1 to 6) and dungeon level. */
  sizeFights = new Array<number>(20 * SIZES).fill(0);
  sizeWipes = new Array<number>(20 * SIZES).fill(0);
  /** Fights and wipes by the party's share of hit points when the fight began, in tenths. */
  hpFights = new Array<number>(11).fill(0);
  hpWipes = new Array<number>(11).fill(0);
  /** Fights begun at full hit points, by dungeon level and kind of fight. */
  freshFights = new Array<number>(60).fill(0);
  freshWipes = new Array<number>(60).fill(0);
  surprisedFights = 0;
  /** Characters who fell, and how many of them died. */
  fell = 0;
  fellDied = 0;
  finishedOff = 0;
  /** By spell: times cast, casts lost to a failed Constitution check, later uses, slot levels spent, and what it did. */
  spell = Object.fromEntries(SPELL_FIELDS.map((f) => [f, new Array<number>(CASTS.length).fill(0)])) as Record<SpellField, number[]>;
  trick = Object.fromEntries(TRICK_FIELDS.map((f) => [f, new Array<number>(TRICKS).fill(0)])) as Record<TrickField, number[]>;
  /** Magic weapons and armour, by line of the Magic Items sheet. tried and useful: random characters offered one, and those it improves. */
  gear = Object.fromEntries(GEAR_FIELDS.map((f) => [f, new Array<number>(GEAR.length).fill(0)])) as Record<GearField, number[]>;
  thing = Object.fromEntries(THING_FIELDS.map((f) => [f, new Array<number>(DEVICES.length).fill(0)])) as Record<ThingField, number[]>;
  potion = Object.fromEntries(POTION_FIELDS.map((f) => [f, new Array<number>(POTIONS.length).fill(0)])) as Record<PotionField, number[]>;
  /** Potions of a spell level at which no spell does anything here. */
  dullPotions = 0;
  /** Misc items found, by name, and lines of the loot tables with nothing in the sheet. */
  misc = new Array<number>(MISC.length).fill(0);
  miscBlanks = 0;
  /** Magic weapons and armour found by the time a party first reached a level, against what is expected by then.
   * Lines of 6: +1, +2, then +3 or better, weapon then armour. haulMet: parties with at least the expected number. */
  haul = new Array<number>(21 * 6).fill(0);
  haulMet = new Array<number>(21 * 6).fill(0);
  /** Parties with enough weapons in all, enough armour in all, and enough of everything. */
  haulWeapons = new Array<number>(21).fill(0);
  haulArmour = new Array<number>(21).fill(0);
  haulAll = new Array<number>(21).fill(0);
  /** Items found that match nothing in the sheet. */
  blanks = 0;
  /** Fights in which nobody standing could hurt any enemy left, by monster. */
  useless = new Array<number>(MONSTERS.length).fill(0);
  revived = 0;
  /** Turns spent on Help and on Dodge. */
  helped = 0;
  dodged = 0;
  /** Turn Undead by Clerics, by Paladins and with an Amulet Versus Undead: attempts, and those that did something. */
  turnTries = [0, 0, 0];
  turnWorked = [0, 0, 0];
  form = Object.fromEntries(FORM_FIELDS.map((f) => [f, new Array<number>(MONSTERS.length).fill(0)])) as Record<FormField, number[]>;
  /** Aura of Protection: hits stopped, and saves made because of it. */
  aura = 0;
  graced = 0;
  /** Bardic Inspiration: dice given, then used and worked for attacks, saves and checks. */
  sung = 0;
  sungUsed = [0, 0, 0];
  sungWorked = [0, 0, 0];
  /** Divine Intervention: prayers, those answered, and what came of them: a friend raised, or the party healed. */
  prayers = 0;
  answered = [0, 0];
  /** Scrolls by rarity found, those of no use here, spells read from one, and copying into a spellbook: tries and successes. */
  scrollsFound = 0;
  dullScrolls = 0;
  scrollsRead = new Array<number>(SPELLS.length).fill(0);
  scrollsCopied = 0;
  /** Scrolls the party wrote, by spell. */
  scrollsMade = new Array<number>(SPELLS.length).fill(0);
  /** Spells cast before going into a scouted room. */
  braced = 0;
  copyFailed = 0;
  /** Turned to stone or left mindless, and how many never came back. Cursed, and cured. */
  stoned = 0;
  stoneLost = 0;
  /** Cured in town, for gold. */
  stoneCured = 0;
  /** Alive when the party ran without them: held, swallowed, sent away, or one too many to carry. */
  leftBehind = 0;
  /** Opportunity attacks by characters. */
  swipes = 0;
  /** Times a party dropped back a dungeon level after running. */
  droppedBack = 0;
  /** Times a party ran with someone to replace, and went to town. */
  towns = 0;
  /** Why the party ran: a strong group on sight, a dead friend, too few hit points, someone down and outnumbered, or an enemy it cannot hurt. */
  ran = [0, 0, 0, 0, 0];
  /** Magic items on characters who died or were left: kept by the party, and lost. */
  gearKept = 0;
  gearLost = 0;
  cursed = 0;
  uncursed = 0;
  armourLost = 0;
  surprisedWipes = 0;
  /** Fights where the monsters were surprised, and Backstab's part in them. */
  ambushFights = 0;
  ambushWipes = 0;
  backstabs = 0;
  backstabDamage = 0;
  /** How many times each combat spell was ready when a fight began. */
  spellReady = new Array<number>(COMBAT_SPELLS.length).fill(0);
  /** How many of the four stand in the front line: fights and wipes. */
  frontFights = new Array<number>(5).fill(0);
  frontWipes = new Array<number>(5).fill(0);
}

export function add(a: Stats, b: Stats): Stats {
  const walk = (x: any, y: any) => {
    for (const k of Object.keys(y)) {
      if (typeof y[k] === "number") x[k] += y[k];
      else walk(x[k], y[k]);
    }
  };
  walk(a, b);
  return a;
}
