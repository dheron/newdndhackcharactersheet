// Conditions on characters, by Player's Handbook v3: what they are, how they end, and the saves and checks they affect.
import { C, type Ail, type Effect, type Tag } from "./abilities";
import type { Character } from "./character";
import type { Foe } from "./foes";
import { IDLE } from "./control";
import { TALLY, inspired } from "./gifts";
import { TAINTS, W, fends } from "./protect";
import { ABILITIES } from "./abilities";
import type { Dice } from "./rng";
import type { SaveKind } from "./spells";

export interface Ailment {
  state: number;
  ail: Ail;
  by: Foe | null;
  /** The ability or spell it came from, for the totals. */
  src: number;
  left: number;
  mod: number;
  tag: Tag | undefined;
  /** Damage the swallowed character has dealt this turn. */
  dealt: number;
}

/** Cannot act at all. */
export const OUT = C.PARALYZED | C.STUNNED | C.ASLEEP | C.GONE | C.TRANCE | C.SONG | C.FLEEING;
/** Fails Strength and Dexterity checks and Blast saves. */
export const LIMP = C.PARALYZED | C.STUNNED | C.ASLEEP;
/** Attacks against it have advantage. */
export const EXPOSED = LIMP | C.RESTRAINED | C.BLINDED | C.OUTLINED;
/** Any melee hit is a critical. */
export const HELPLESS = C.PARALYZED | C.ASLEEP;
/** Its own attacks have disadvantage. */
export const SHAKY = C.POISONED | C.FRIGHTENED | C.RESTRAINED | C.BLINDED | C.HAMPERED;
/** Out of reach of the monsters, or fighting for them. */
export const HIDDEN = C.GONE | C.SWALLOWED | C.FLEEING | C.DOMINATED;
/** Someone in this state cannot run with the party. */
export const PINNED = C.HELD | C.SWALLOWED | C.RESTRAINED | C.GONE | C.DOMINATED;
/** Ends when the monster that caused it dies. */
const BOUND = C.HELD | C.SWALLOWED | C.SONG | C.FRIGHTENED | C.FLEEING | C.CHARMED | C.DOMINATED | C.WRAPPED | C.HAMPERED;

export const reachable = (c: Character) => c.hp > 0 && (c.state & HIDDEN) === 0 && !c.away;
/** Can this character regain hit points? */
export const mends = (c: Character) => !c.dead && !c.stone && !c.cursed && (c.state & (C.NOHEAL | C.SWALLOWED | C.GONE)) === 0;

function settle(c: Character): void {
  c.state = 0;
  for (const a of c.ails) c.state |= a.state;
}

export function afflict(c: Character, ail: Ail, by: Foe | null, src: number, mod: number, tag: Tag | undefined, dice: Dice): boolean {
  if (c.shape && c.shape.proof & ail.state) return false;
  if (c.proof & ail.state) return false;
  if (c.guise && ail.state & (c.guise === "upper" ? C.CHARMED | C.DOMINATED | C.SONG : C.POISONED)) return false;
  if (c.wards && fends(c, ail.state, by?.def.type, src >= ABILITIES.length)) return false;
  // The same condition twice does not add up, unless two monsters are both hurting the character.
  for (const a of c.ails) if (a.state === ail.state && (a.by === by || !ail.dot)) return false;
  const left = ail.rounds === undefined ? Infinity : typeof ail.rounds === "number" ? ail.rounds : dice.roll(ail.rounds[0], ail.rounds[1]);
  c.ails.push({ state: ail.state, ail, by, src, left, mod, tag, dealt: 0 });
  c.state |= ail.state;
  if (ail.state & OUT) c.casting = -1;
  return true;
}
export function cure(c: Character, which: (a: Ailment) => boolean): boolean {
  if (!c.ails.length) return false;
  let n = 0;
  for (const a of c.ails) if (!which(a)) c.ails[n++] = a;
  const some = n < c.ails.length;
  c.ails.length = n;
  if (some) settle(c);
  return some;
}
export function clear(c: Character): void {
  c.ails.length = 0;
  c.state = 0;
}
/** A monster is killed: it lets go of everyone, and its ongoing spells end (David). lasts: spells that leave something behind. */
export const expire = (party: Character[], f: Foe, lasts: ReadonlySet<number>) => {
  for (const c of party) if (c.ails.length) cure(c, (a) => a.by === f && ((a.state & BOUND) !== 0 || (a.src >= ABILITIES.length && !lasts.has(a.src))));
};
/** A monster that is out of the fight lets go of everyone. */
export const release = (party: Character[], f: Foe) => {
  for (const c of party) if (c.ails.length) cure(c, (a) => a.by === f && (a.state & BOUND) !== 0);
};

/** An ability check: roll under the score. */
export function check(c: Character, stat: "STR" | "DEX" | "CON" | "WIS" | "INT", dice: Dice, o: { evenLimp?: boolean; hard?: boolean; plus?: number } = {}): boolean {
  if (stat === "STR" && c.state & LIMP && !o.evenLimp) return false;
  let r = dice.d(20);
  if (r === 20 && c.lucky) r = dice.d(20);
  if (c.wards & W.SIGHT) r = Math.min(r, dice.d(20));
  if (o.hard || c.state & (C.POISONED | C.FRIGHTENED) || (stat === "STR" && c.state & C.RESTRAINED)) r = Math.max(r, dice.d(20));
  const short = r + (o.plus ?? 0) - (c.scores[stat] + c.checks - c.weak) + 1;
  return short <= 0 || inspired(c, short, 2, dice) >= short;
}

const LATER = W.HOPE | W.INTEL | W.FEAST | W.POISON | W.PURITY | W.CIRCLE;
/** Advantage on this save from a protection spell. */
const warded = (c: Character, kind: SaveKind | "item", x: Pick<Effect, "tag" | "ail">, spell: boolean) =>
  (kind === "spell" && (c.wards & (W.HOPE | W.INTEL | W.FEAST)) !== 0) || (spell && (c.wards & W.CIRCLE) !== 0) || ((c.wards & W.POISON) !== 0 && x.tag === "poison") || ((c.wards & W.PURITY) !== 0 && x.ail !== undefined && (x.ail.state & TAINTS) !== 0);

/** How far a save beats its target, or falls short (below 0). */
export function save(c: Character, kind: SaveKind | "item", mod: number, x: Pick<Effect, "tag" | "edge" | "metal" | "ail">, dice: Dice, spell = kind === "spell"): number {
  if (kind === "blast" && c.state & LIMP) return -20;
  const t = c.saves[kind];
  let n = t.bonus + mod - c.weak;
  if (x.tag) {
    n += (c.ward[x.tag] ?? 0) + (c.charm[x.tag] ?? 0);
    if (kind === "spell" && (x.tag === "mind" || x.tag === "charm" || x.tag === "fear" || x.tag === "sleep")) n += c.bonuses.mindSpellSave;
  }
  if (c.state & C.BANED) n -= dice.d(4);
  if (c.wards & W.BLESS) n += dice.d(4);
  if (c.wards & W.PRAYER) n++;
  if (c.prayedOn) n--;
  if (c.wards & W.BOND) n++;
  const graced = c.graced !== null && c.graced.hp > 0;
  if (graced) n++;
  // A Blackguard's aura, while it can act. It never adds up.
  for (const f of c.gloom) if (f.hp > 0 && f.held === null && !(f.state & IDLE)) {
    n += f.kit.gloom!;
    break;
  }
  if (kind === "blast" && c.state & C.SLOWED) n -= 2;
  const edge = (x.edge === "all" || (kind === "blast" && c.dodges && c.hp > 0) || (x.edge === "elf" && c.elf) || (spell && (c.spellguard || c.blessed)) || (kind === "blast" && (c.frenzy || c.wards & W.HASTE)) || c.wards & W.SIGHT || (c.wards & LATER && warded(c, kind, x, spell)) ? 1 : 0) - ((kind === "blast" && c.state & C.RESTRAINED) || (x.metal && c.metal) ? 1 : 0);
  let r = dice.d(20);
  if (r === 1 && c.lucky) r = dice.d(20);
  if (edge) r = edge > 0 ? Math.max(r, dice.d(20)) : Math.min(r, dice.d(20));
  const by = r + n - t.base;
  if (graced && by === 0) TALLY.graced++;
  const got = by < 0 ? by + inspired(c, -by, 1, dice) : by;
  // A Luck Blade's one roll again goes on something that would put its wielder out of the fight.
  if (got < 0 && c.luck > 0 && (kind === "death" || kind === "petri" || (x.ail && x.ail.state & OUT))) {
    c.luck--;
    return Math.max(got, dice.d(20) + n - t.base);
  }
  return got;
}
