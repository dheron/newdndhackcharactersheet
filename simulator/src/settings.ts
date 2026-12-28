// Every number here is a choice, not a rule from David's docs, unless it says otherwise.
export const SETTINGS = {
  partySize: 4, // the worksheet's Scratch Work assumes four
  /** Replacement characters start with this share of the lowest living member's XP (David). */
  replacementXp: 0.8,
  /** A party that has run this many times since its last long rest drops back one dungeon level (David says "multiple times"; the number is an assumption), until a long rest it reaches without running again. */
  fleesBeforeDropping: 2,
  /** The monsters in data/groups.json come in numbers only this many steps of DL below the Primary DL or lower. (David) */
  rareBelow: 2,
  /** From this dungeon level those of them that hold, paralyze or petrify never come in numbers: one alone, or as a boss, still does. (David) */
  rareAloneFrom: 8,
  /** From this dungeon level most groups are many weaker monsters, and every boss has weaker followers (approved by David). */
  hordesFrom: 8,
  /** Share of groups from that level that stay strong (approved by David). */
  strongGroups: 0.2,
  /** Steps of DL below the Primary DL, how many come as a group and how many follow a boss: 1d3 plus this. (approved by David) */
  hordes: [{ below: 5, group: 3, followers: 1 }, { below: 6, group: 5, followers: 3 }, { below: 7, group: 7, followers: 5 }],
  /** Wandering monsters arrive on a 1 on this die (approved by David). */
  wanderDie: 6,
  roomsPerCheck: 3,
  /** Share of new characters who are multiclass, whenever their race allows it (David). */
  multiclass: 0.25,
  /** A score is high from here: the ability tables give no attack, damage or spell bonus below it. */
  highScore: 15,
  /** A player who did not set out for a combination takes one when every score it needs is this good. David's examples are pairs of 17s. */
  greatScore: 17,
  /** Share who take a combination over a single class when the dice make them change and both fit. */
  multiclassTurn: 0.75,
  /** The first Dexterity that adds to AC, which a Barbarian doubles (David). */
  barbarianDex: 14,
  /** A potion of healing is drunk below this share of hit points. */
  drinkBelow: 0.35,
  /** Copying a scroll into a spellbook, for each level of the spell (Player's Handbook v3). */
  copyCost: 50,
  /** Days before a deity answers the same Cleric again, in hours (Player's Handbook v3: 7 days). */
  prayerRest: 168,
  /** A Cleric or Paladin tries to turn undead when the chance is at least this. It costs an action and works once a fight. */
  turnWorth: 0.1,
  /** A Paladin's Charisma must be this good (David). */
  paladinCha: 13,
  /** How often a player sets out for a class, where 1 is the usual (David: 4 to 5% each of Paladins, Rangers and Barbarians, and no more than half fighting classes). The numbers are Claude's. */
  wanted: { Paladin: 2.1, Fighter: 0.15, Ranger: 0.95, Barbarian: 1.25 } as Record<string, number>,
  /** Classes that players want more or less often by race (David), and how much each point of racial modifier on a needed score changes that. */
  raceMatters: ["Barbarian", "Ranger"] as string[],
  racePull: 2,
  /** How often a player whose idea did not work out turns to a Fighter when another class suits the scores as well, where 1 is an even pick. Mostly archer or Thief. */
  turnFighter: 0.25,
  /** Characters buy silvered weapons from this level. The first monsters that silver matters to are DL 4. */
  silverFrom: 3,
  /** No artifact from a monster or room row below this (David), as in Loot Tables v10. */
  artifactsFrom: 13,
  shortRestChecks: 1,
  longRestChecks: 2,
  waitHoursPerCheck: 4,
  /** Between fights, healing wands bring everyone up to this share of hit points. */
  wandHealsTo: 0.9,
  /** Healing spells, scrolls and potions between fights: for anyone below this share of hit points (David). */
  healsBetween: 0.5,
  /** The share of its own slots each healer keeps for the fight (David). */
  healerKeeps: 0.5,
  /** A caster uses a wand in place of a slot if it promises at least this share of what the slot would do. */
  wandAsGood: 0.6,
  /** How many wands one character carries. The docs give no limit. */
  wands: 4,
  /** One long rest in 24 hours, 8 of them the rest itself (Player's Handbook v3). */
  waitAfterLongRest: 16,
  /** Time to explore a room. Not in the docs. */
  hoursPerRoom: 1 / 6,
  /** How many monsters of each size, Tiny to Gargantuan, fit around one character. Mixed sizes share the room. (David) */
  room: [3, 3, 3, 2, 1, 1],
  /** Chance that a room has the height to fly or levitate in (David). */
  headroom: 0.75,
  /** Chance of an opportunity attack from the front line on a monster that goes around it (David). */
  slipHit: 0.5,
  /** How many characters can fight each monster in melee. */
  heldByEachFront: 2,
  /** One d6 for each fight with wandering monsters, none for rooms (David): 1 the monsters are surprised, 6 the party is (David: 1 in 6 each). */
  surpriseDie: 6,
  /** A party that has crept up on a room surprises the monsters unless this die shows 1 (David: 5 times in 6). */
  ambushDie: 6,
  /** A scouted room would cost the party this share of the hit points it has now: then it walks away this often, and tries an ambush the rest of the time (David). */
  dreads: 0.5,
  avoids: 0.5,
  /** An area takes in its target, one other enemy, and each of the rest this often (David). */
  areaHits: 0.5,
  /** Workdays in town each time, and the share of its gold a party spends on scrolls and potions (David). */
  craftDays: 14,
  craftShare: 0.5,
  /** A healing potion that gives back less than this share of someone's hit points is not worth a turn in a fight. */
  potionShows: 0.15,
  /** Share of spell picks that are random combat spells instead of the build's next priority. */
  randomSpells: 0.5,
  /** Gold for a cure in town for someone turned to stone (David). */
  stoneCure: 500,
  /** Glyphs are only drawn by a party with this many times their price. Not in the docs. */
  trapGold: 5,
  /** Someone in reach of the enemy below this share of hit points Dodges, if the others do more harm. Not in the docs. */
  dodgeBelow: 0.25,
  /** Casters heal an ally below this share of hit points in a fight (approved by David). */
  healBelow: 0.25,
  /** Chance each turn that a monster leaves an area spell that stays in place (David). */
  leavesArea: 0.5,
  /** Stop a campaign that goes nowhere. */
  maxRooms: 5000,
  maxRounds: 500,
  /** A fight in which nobody is hurt for this many rounds is over. Not in the docs. */
  stillRounds: 20,
  /** The party runs below this share of its total hit points, or once a character is dead (David). */
  retreatBelow: 0.5,
};

export interface Style {
  name: "cautious" | "reckless";
  shortRestBelow: number;
  longRestBelow: number;
  /** Use Reckless Attack only above this share of hit points. */
  recklessAbove: number;
  /** Long rest once the party has used this share of its spell slots, or never. */
  longRestAtSlotsUsed: number;
  /** Keeps its last slot for healing. */
  savesLastSlot: boolean;
  /** An ally tends a dying character once it has this many failures. */
  tendAtFailures: number;
}
export const STYLES: Style[] = [
  { name: "cautious", shortRestBelow: 0.5, longRestBelow: 0.5, recklessAbove: 0.5, longRestAtSlotsUsed: 0.5, savesLastSlot: true, tendAtFailures: 0 },
  { name: "reckless", shortRestBelow: 0.25, longRestBelow: 0.25, recklessAbove: 0, longRestAtSlotsUsed: Infinity, savesLastSlot: false, tendAtFailures: 1 },
];
