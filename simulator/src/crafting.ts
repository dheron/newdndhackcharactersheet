// Making scrolls and potions in town (Player's Handbook v3, Crafting scrolls and potions). The choices of what to make are David's (2026-12-26).
import { hasSpellbook } from "../../src/rules";
import type { Character } from "./character";
import { POTIONS, type Potion } from "./devices";
import { CASTS as SPELLS, onList, type Spell } from "./spells";

/** Gold for a scroll and for a potion, by spell level. Workdays are the spell level, twice that for a potion. */
export const SCROLL_COST = [0, 15, 40, 100, 250, 700, 2000, 5000, 14000, 40000];
export const POTION_COST = [0, 30, 80, 200, 500, 1400, 4000, 10000, 28000, 80000];

/** The cost covers parchment, ink and reagents, but not what the spell itself uses up. */
export const materials = (s: Spell): number => s.shelter?.gold || s.control?.gold || s.revive?.gold || s.cure?.gold || s.trap || 0;

/** Someone who can cast the spell, at a spell level they have slots for. Clerics, Druids, Paladins and Rangers can prepare anything on their list while they work. */
export const canMake = (c: Character, name: string, slot: number): boolean =>
  (c.two ? [c, c.two] : [c]).some((b) => (b.slotsMax[slot - 1] ?? 0) > 0 && (hasSpellbook(b.castAs) ? b.known.includes(name) : onList(b.castAs, name)));

/** What a healing potion gives back on average, or 0. One from a higher slot heals more. */
export function potionHeals(p: Potion): number {
  const s = SPELLS[p.cast]!;
  const h = s.heal;
  return !h || s.name === "Life Transference" ? 0 : ((h.n + h.up * (p.level - s.level)) * (h.s + 1)) / 2 + h.flat + h.upFlat * (p.level - s.level);
}
export const shields = (p: Potion): boolean => SPELLS[p.cast]!.shelter !== null;

const find = (name: string) => POTIONS.find((p) => p.name === name)!;
export const CURE = find("Cure Wounds");
export const HEAL = find("Heal");
export const MAGE = find("Mage Armor");
/** Protective potions besides Mage Armor, which goes only to those who wear no armour. */
export const SHIELDS = POTIONS.filter((p) => shields(p) && p !== MAGE);
