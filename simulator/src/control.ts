// What the party's control spells do to monsters: conditions, who is immune, and who shakes them off more easily.
// The spells themselves are in spells.ts. Conditions follow Player's Handbook v3.
import type { Character } from "./character";
import type { Damage } from "./spells";

/** Conditions on a monster, one bit each. */
export const F = {
  PARALYZED: 1, STUNNED: 2, ASLEEP: 4, BLINDED: 8, PRONE: 16, RESTRAINED: 32, FRIGHTENED: 64, CHARMED: 128,
  /** Loses its action. */
  STALLED: 256,
  /** Spellbound until harmed (Hypnotic Pattern). */
  TRANCE: 512,
  /** Out of the fight and out of reach: another plane, a sphere of force, a harmless shape. */
  GONE: 1024,
  CONFUSED: 1 << 11, FLEEING: 1 << 12, DOMINATED: 1 << 13, BANED: 1 << 14, OUTLINED: 1 << 15, ENFEEBLED: 1 << 16, CURSED: 1 << 17,
  /** Disadvantage on attacks. */
  SICKENED: 1 << 18,
  PAINED: 1 << 19, DUELLING: 1 << 20, DANCING: 1 << 21,
  /** Cannot get to anyone, so no melee attacks. */
  AWAY: 1 << 22,
  /** The same, and nobody can reach it in melee. */
  ALOFT: 1 << 23,
  /** Elemental Bane. */
  LAID_OPEN: 1 << 24,
  SLOWED: 1 << 25,
} as const;

/** Can do nothing on its turn. */
export const IDLE = F.PARALYZED | F.STUNNED | F.ASLEEP | F.STALLED | F.TRANCE | F.GONE | F.FLEEING;
/** Fails Blast saves. */
export const FLACCID = F.PARALYZED | F.STUNNED | F.ASLEEP;
/** Attacks against it have advantage. */
export const OPEN = FLACCID | F.BLINDED | F.RESTRAINED | F.OUTLINED | F.DANCING;
/** Its attacks have disadvantage. */
export const UNSTEADY = F.BLINDED | F.FRIGHTENED | F.PRONE | F.RESTRAINED | F.SICKENED | F.PAINED | F.DANCING;
/** Any melee hit is a critical. */
export const AT_MERCY = F.PARALYZED | F.ASLEEP;
/** Left alone until every other enemy is beaten: hurting it would free it, or it is fighting for the party. */
export const CALM = F.ASLEEP | F.TRANCE | F.DOMINATED | F.DUELLING;
/** Takes no reactions. */
export const NO_REACTION = IDLE | F.CONFUSED | F.PAINED;
/** No melee attacks. */
export const FAR = F.AWAY | F.ALOFT;

/** What a monster can be immune to, as its defences line says it. */
export type Guard = "charm" | "fear" | "paralysis" | "stunned" | "sleep" | "blinded" | "prone" | "restrained" | "petrified" | "polymorph" | "maze" | "poisoned";
export const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];

export interface Control {
  /** Conditions, as bits of F. */
  state: number;
  /** Rounds, or dice of them. 1 is until the end of the next turn. Infinity: an hour or more, longer than any fight. */
  rounds: number | readonly [number, number];
  /** Immunity to any of these stops it. Monsters that resist one of them better have advantage on the save. */
  tags: Guard[];
  only?: string[];
  maxInt?: number;
  /** Largest size it works on, as a place in SIZES. */
  maxSize?: number;
  mammals?: boolean;
  /** Works only at this many hit points or fewer. */
  maxHp?: number;
  /** Hit points of creatures affected, lowest first (Sleep, Color Spray). */
  pool?: { n: number; s: number; up: number };
  /** Everyone the caster chooses, not an area. */
  all?: boolean;
  /** At most this many in the area. */
  most?: number;
  /** The target has advantage on the save because the party is fighting it. */
  wary?: boolean;
  /** Ends when the target is hurt. */
  fragile?: boolean;
  /** An ally can end it with an action. */
  shake?: boolean;
  /** Another save each time the caster is hurt (Banishment). */
  shaken?: boolean;
  /** Creatures from another plane do not come back if it runs its course. */
  home?: boolean;
  /** An Intelligence check with +5 to the roll, as an action, ends it (Maze). */
  maze?: boolean;
  /** Out of the fight for good. */
  forGood?: boolean;
  /** Changes the target's form, which golems shrug off. */
  shape?: boolean;
  slows?: boolean;
  /** The caster spends its action each turn to keep it going (Crown of Madness). */
  maintain?: boolean;
  /** Whoever resists is immune to this casting (Eyebite). */
  once?: boolean;
  gold?: number;
}

/** A spell's hold on a monster. */
export interface Grip { state: number; by: Character; id: number; level: number; left: number; k: Control; type?: Damage }

/** Monster abilities that give advantage on saves against some conditions. */
export const STEADY: Record<string, Guard[]> = {
  Fanatical: ["charm", "fear"],
  "Two Heads": ["charm", "stunned", "sleep"],
  "Three Heads": ["charm", "fear", "stunned", "sleep"],
  "Fey Ancestry": ["charm"],
};
/** Creatures from another plane, by type. */
export const OUTSIDERS = ["Celestial", "Elemental", "Fiend"];
/** The Monster Manual does not say which beasts are mammals. */
export const MAMMALS = new Set(
  "Bat|Cat|Rat|Weasel|Giant Rat|Mastiff|Boar|Camel|Mule|Panther|Pony|Wolf|Black Bear|Dire Wolf|Draft Horse|Elk|Giant Bat|Riding Horse|Swarm of Bats|Swarm of Rats|Ape|Brown Bear|Lion|Tiger|Warhorse|Giant Boar|Cave Bear|Rhinoceros|Elephant|Mammoth|Giant Ape".split("|"),
);

const NAMES = Object.entries(F).map(([k, v]) => [v, k.toLowerCase().replace("_", " ")] as const);
export const gripNames = (state: number) => NAMES.filter(([v]) => state & v).map(([, n]) => n).join(" and ");
