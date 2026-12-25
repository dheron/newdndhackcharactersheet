// Protection spells on characters: what each does, and how it changes attacks on them. Numbers are from the Spell Compendium.
import { C } from "./abilities";
import type { Character } from "./character";

export const W = {
  MAGE: 1, BARK: 2, STONE: 4, LIFE: 8, AID: 16, DEATH: 32, SIGHT: 64,
  FAITH: 128, HASTE: 256, BLESS: 512, PRAYER: 1024, BLUR: 2048, IMAGES: 4096, UNSEEN: 8192, HOLY: 16384, FIRE: 32768, HERO: 65536,
} as const;

/** when: cast between fights and kept up, or cast in a fight, or a reaction. lasts: hours for the first, rounds for the second. */
export interface Shelter { state: number; when: "before" | "fight" | "react"; lasts: number; who: "self" | "ally"; n: number; up: number; gold: number }

/** One spell on a character. ends: the campaign's hour, for those cast between fights. left: rounds, for the others. */
export interface Ward { state: number; id: number; ends: number; left: number }

/** Attack rolls against the character have disadvantage. */
export const HARD_TO_HIT = W.BLUR | W.UNSEEN | W.SIGHT;
/** Its own attack rolls have advantage: the attacker cannot see it, or it sees what is coming. */
export const SURE = W.UNSEEN | W.SIGHT;
/** What Protection from Evil and Good works against. */
export const UNNATURAL = ["Aberration", "Celestial", "Elemental", "Fey", "Fiend", "Undead"];
const SCARED = C.FRIGHTENED | C.FLEEING;
/** Conditions the character's spells keep off. type: the kind of monster behind it. */
export const fends = (c: Character, state: number, type: string | undefined) =>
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
  return c.wards & W.BARK ? Math.max(16, ac) : ac;
}
const AC = W.MAGE | W.BARK | W.FAITH | W.HASTE;
/** The spells that raise its AC, for the totals. */
export const armouring = (c: Character) => c.on.filter((w) => w.state & AC);

export function shelter(c: Character, w: Ward): void {
  const old = c.on.find((x) => x.state === w.state);
  if (old) Object.assign(old, w);
  else c.on.push(w);
  c.wards |= w.state;
}
/** Ends some of the spells on a character. */
export function lapse(c: Character, which: (w: Ward) => boolean): void {
  if (!c.on.length) return;
  c.on = c.on.filter((w) => {
    if (!which(w)) return true;
    c.wards &= ~w.state;
    if (w.state === W.AID) {
      c.maxHp = Math.max(1, c.maxHp - c.aid);
      c.hp = Math.min(c.hp, c.maxHp);
      c.aid = 0;
    } else if (w.state === W.LIFE) c.life = 0;
    else if (w.state === W.IMAGES) c.images = 0;
    return false;
  });
}
