// Protection spells on characters: what each does, and how it changes attacks on them. Numbers are from the Spell Compendium.
import { C } from "./abilities";
import type { Character } from "./character";
import type { Damage } from "./spells";

export const W = {
  MAGE: 1, BARK: 2, STONE: 4, LIFE: 8, AID: 16, DEATH: 32, SIGHT: 64,
  FAITH: 128, HASTE: 256, BLESS: 512, PRAYER: 1024, BLUR: 2048, IMAGES: 4096, UNSEEN: 8192, HOLY: 16384, FIRE: 32768, HERO: 65536,
  BANISH: 1 << 17, BOND: 1 << 18, HOPE: 1 << 19, BLINK: 1 << 20, INTEL: 1 << 21, ENERGY: 1 << 22, ARROWS: 1 << 23, LIVING: 1 << 24,
  PURITY: 1 << 25, FREE: 1 << 26, CIRCLE: 1 << 27, FEAST: 1 << 28, MIND: 1 << 29, POISON: 1 << 30,
  /** Invisible until it attacks or casts a spell. */
  HIDDEN: 1 << 31,
} as const;
/** The state of a character with Fly or Levitate on it: it has no bit in W, as all 32 are taken, so look at `flying` instead. */
export const FLY = 0;
/** In the air, by a spell or an item. */
export const aloft = (c: Character): boolean => !c.low && (c.flying || c.flies > 0 || c.carried);

/** when: cast between fights and kept up, or cast in a fight, or a reaction. lasts: hours for the first, rounds for the second. */
export interface Shelter { state: number; when: "before" | "fight" | "react"; lasts: number; who: "self" | "ally"; n: number; up: number; gold: number }

/** One spell on a character. ends: the campaign's hour, for those cast between fights. left: rounds, for the others. */
export interface Ward { state: number; id: number; ends: number; left: number; /** Who cast it, if not an item. */ by?: Character; /** The kind of damage it halves, or all four of Primordial Ward's. */ type?: Damage | "four"; /** Primordial Ward has given its immunity. */ proof?: boolean }

/** Attack rolls against the character have disadvantage. */
export const HARD_TO_HIT = W.BLUR | W.UNSEEN | W.HIDDEN | W.SIGHT;
/** Those of them that work on the enemy's eyes. */
export const FOOLS = W.BLUR | W.UNSEEN | W.HIDDEN;
/** Cannot be seen. */
export const VEILS = W.UNSEEN | W.HIDDEN;
/** What Protection from Evil and Good works against. */
export const UNNATURAL = ["Aberration", "Celestial", "Elemental", "Fey", "Fiend", "Undead"];
/** What Dispel Evil and Good works against. */
export const OUTLANDISH = ["Celestial", "Elemental", "Fey", "Fiend", "Undead"];
const SCARED = C.FRIGHTENED | C.FLEEING;
const SPELLBOUND = C.CHARMED | C.DOMINATED | C.SONG;
/** Aura of Purity gives advantage on saves against these. */
export const TAINTS = C.BLINDED | SPELLBOUND | SCARED | C.PARALYZED | C.POISONED | C.STUNNED;
export const ENERGIES: readonly Damage[] = ["acid", "cold", "fire", "lightning"];
const HALVES = W.FIRE | W.ENERGY | W.POISON | W.PURITY | W.LIVING | W.INTEL | W.MIND | W.FEAST;
/** The share of this kind of damage it takes. Two things that halve it do not add up. */
export function shareOf(c: Character, type: Damage): number {
  let n = c.soak?.[type] ?? 1;
  if (c.guise && (c.guise === "upper" ? type === "radiant" || type === "necrotic" : type === "fire" || type === "poison")) n = Math.min(n, 0.5);
  const w = c.wards & HALVES;
  if (!w) return n;
  if ((w & W.MIND && type === "psychic") || (w & W.FEAST && type === "poison")) return 0;
  if ((w & W.FIRE && type === "cold") || (w & (W.POISON | W.PURITY) && type === "poison") || (w & W.LIVING && type === "necrotic") || (w & W.INTEL && type === "psychic")) return Math.min(n, 0.5);
  if (w & W.ENERGY) for (const x of c.on) if (x.state === W.ENERGY && (x.type === type || (x.type === "four" && ENERGIES.includes(type)))) return x.proof ? 0 : Math.min(n, 0.5);
  return n;
}
/** Conditions the character's spells keep off. type: the kind of monster behind it. */
export const fends = (c: Character, state: number, type: string | undefined, magic = false) =>
  ((c.wards & W.FEAST) !== 0 && (state & (SCARED | C.POISONED)) !== 0) || ((c.wards & W.MIND) !== 0 && (state & SPELLBOUND) !== 0) ||
  ((c.wards & W.FREE) !== 0 && (state & (C.HELD | C.RESTRAINED | C.WRAPPED | (magic ? C.PARALYZED | C.SLOWED : 0))) !== 0 && !(state & C.SWALLOWED)) ||
  ((c.wards & W.HERO) !== 0 && (state & SCARED) !== 0) || ((c.wards & W.HOLY) !== 0 && type !== undefined && UNNATURAL.includes(type) && (state & (SCARED | C.CHARMED | C.DOMINATED | C.SONG)) !== 0);

/** What Mage Armor adds: a base of 13 in place of 10, with the ordinary Dexterity bonus. */
export const mageGain = (c: Character) => (c.armour || c.shape ? 0 : Math.max(0, 3 - (c.barbarian ? c.bonuses.ac : 0)));
/** AC with spells. Barkskin is a floor, so it does not add to anything. */
export function defence(c: Character): number {
  if (!c.wards && !c.shieldUp) return c.ac;
  let ac = c.ac + c.shieldUp;
  if (c.wards & W.MAGE) ac += mageGain(c);
  if (c.wards & W.FAITH) ac += 2;
  if (c.wards & W.HASTE) ac += 2;
  if (c.wards & W.BOND) ac++;
  return c.wards & W.BARK ? Math.max(16, ac) : ac;
}
const AC = W.MAGE | W.BARK | W.FAITH | W.HASTE | W.BOND;
/** The spells that raise its AC, for the totals. */
export const armouring = (c: Character) => c.on.filter((w) => w.state & AC);

export function shelter(c: Character, w: Ward): void {
  const old = c.on.find((x) => x.state === w.state);
  if (old) Object.assign(old, w);
  else c.on.push(w);
  c.wards |= w.state;
  if (w.state === FLY) c.flying = true;
}
/** Attacking or casting a spell ends some kinds of invisibility. */
export const reveal = (c: Character): void => { if (c.wards & W.HIDDEN) lapse(c, (w) => w.state === W.HIDDEN); };
/** Ends some of the spells on a character. */
export function lapse(c: Character, which: (w: Ward) => boolean): void {
  if (!c.on.length) return;
  c.on = c.on.filter((w) => {
    if (!which(w)) return true;
    c.wards &= ~w.state;
    if (w.state === FLY) c.flying = false;
    if (w.state === W.AID) {
      c.maxHp = Math.max(1, c.maxHp - c.aid);
      c.hp = Math.min(c.hp, c.maxHp);
      c.aid = 0;
    } else if (w.state === W.LIFE) c.life = 0;
    else if (w.state === W.IMAGES) c.images = 0;
    else if (w.state === W.BOND) c.bond = null;
    else if (w.state === W.FEAST) {
      c.maxHp = Math.max(1, c.maxHp - c.feast);
      c.hp = Math.min(c.hp, c.maxHp);
      c.feast = 0;
    }
    return false;
  });
}
