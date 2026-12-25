// Spells that work through weapon attacks: smites, marks, blessed weapons. Numbers are from the Spell Compendium.
import type { Character } from "./character";
import type { Foe } from "./foes";
import type { Damage, Part, SaveKind } from "./spells";

/**
 * mode: hits, every weapon hit while it lasts; next, the next hit only; shot, the next attack whether it hits or not;
 * quiver, that many shots; mark, hits on one enemy.
 */
export interface Arm {
  mode: "hits" | "next" | "shot" | "quiver" | "mark";
  who: "self" | "ally" | "party";
  how: "any" | "melee" | "ranged";
  /** Cast between fights and kept up, or in a fight. */
  when: "before" | "fight";
  /** Hours for the first, rounds for the second. */
  lasts: number;
  /** Casting it includes a weapon attack. */
  strike: boolean;
  /** Extra damage. own: of the weapon's own type. */
  parts: Part[];
  own: boolean;
  /** What a hit does besides, if the target fails a save. */
  save: SaveKind | null;
  then: "vines" | "fire" | "prone" | "fear" | "blind" | "stagger" | "banish" | null;
  /** Damage to those around the target as well, by David's rule for areas. */
  burst: { parts: Part[]; save: SaveKind | null; all: boolean } | null;
  /** Only for a weapon that is not magical: bonus to hit by slot, and to damage. */
  hone: { steps: number[]; damage: boolean } | null;
  edge: boolean;
  /** Attacks a turn at least, or more with a bow. */
  attacks: number;
  shots: number;
  temp: number;
  /** Uses, and more for each higher slot. */
  uses: number;
  upUses: number;
}

/** One such spell on a character. ends: the campaign's hour. left: rounds, for those that end with the fight. */
export interface Boon { id: number; arm: Arm; above: number; plus: number; uses: number; left: number; ends: number; by: Character; target: Foe | null; type: Damage | null }

/** The bonus from Magic Weapon or Elemental Weapon at this slot. */
export const honedBy = (arm: Arm, above: number) => 1 + arm.hone!.steps.filter((n) => above >= n).length;

/** Works out the totals again after a spell starts or ends. */
export function settleArms(c: Character): void {
  c.honed = c.honedDamage = 0;
  for (const b of c.boons) if (b.plus) {
    c.honed = Math.max(c.honed, b.plus);
    if (b.arm.hone!.damage) c.honedDamage = Math.max(c.honedDamage, b.plus);
  }
}
export function disarm(c: Character, which: (b: Boon) => boolean): void {
  if (!c.boons.length) return;
  c.boons = c.boons.filter((b) => !which(b));
  settleArms(c);
}
/** Tasha's Otherworldly Guise: +2 AC, and half damage of two kinds. */
export function disguise(c: Character, plane: "upper" | "lower" | null): void {
  if ((c.guise !== null) !== (plane !== null)) c.ac += plane ? 2 : -2;
  c.guise = plane;
}
