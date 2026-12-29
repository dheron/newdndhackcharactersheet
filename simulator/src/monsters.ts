import data from "../data/monsters.json";
import "./changes";
import { KIT, PLAIN, type Loaded } from "./abilities";
import { STEADY, type Guard } from "./control";
import type { Damage, SaveKind } from "./spells";

export interface Attack { count: number; name: string; hit: number; ranged: boolean; dice: number[][]; flat: number; /** Dice that are not weapon damage: fire, poison and so on, by place in the list. */ other?: Record<string, Damage> }
export interface Option { attacks: Attack[]; ranged: boolean; average: number }
export interface Monster {
  id: number;
  name: string;
  type: string;
  dl: number;
  xp: number;
  ac: number;
  hp: number;
  melee: Option | null;
  ranged: Option | null;
  /** Weaker attacks that do something more: used half the time. */
  meleeToo: Option | null;
  rangedToo: Option | null;
  int: number;
  wis: number;
  /** A place in SIZES. */
  size: number;
  /** Conditions it is immune to, and those it saves against with advantage. */
  immune: Guard[];
  steady: Guard[];
  /** Feet a round on the ground. */
  walk: number;
  swim: boolean;
  fly: boolean;
  evil: boolean;
  /** Truesight or blindsight: invisibility, copies and blurring do not fool it. */
  sees: boolean;
  str: number;
  dex: number;
  con: number;
  kit: Loaded;
  saves: Record<SaveKind | "item", number>;
  /** Which weapons hurt it. immune and resist: any with a magic bonus below this. blunt: only magical bludgeoning weapons. silver: the share of a silvered weapon's damage that gets through. */
  guard: { immune?: number; resist?: number; blunt?: boolean; silver?: number } | null;
  /** The weapon used on it matters. */
  picky: boolean;
  /** Damage multiplier by type, where it is not 1. */
  takes: Partial<Record<Damage, number>>;
  holdable: boolean;
  /** bonus: on saves against spells. immuneTo: spells of this level or lower. avoids: half damage becomes none. */
  magic: { bonus?: number; immuneTo?: number; except?: string; avoids?: boolean; absorbs?: Partial<Record<Damage, string>> };
  /** Average damage a round if everything hits: how dangerous the party thinks it is. */
  danger: number;
  /** Finishes off a character it dropped. */
  finishes: boolean;
  /** Can only attack once in a fight (Piercer). */
  once: boolean;
  note: string | null;
  abilities: string[];
  defences: string[];
}

const averageOf = (attacks: Attack[]) =>
  attacks.reduce((t, a) => t + a.count * (a.flat + a.dice.reduce((d, [n, s]) => d + (n! * (s! + 1)) / 2, 0)), 0);

export const MONSTERS: Monster[] = data.monsters.map((m, id) => {
  const options = (m.options as Attack[][]).map((attacks) => ({ attacks, ranged: attacks.every((a) => a.ranged), average: averageOf(attacks) }));
  const best = (ranged: boolean) => options.filter((o) => o.ranged === ranged).sort((a, b) => b.average - a.average)[0] ?? null;
  const kit = KIT.get(m.name) ?? PLAIN;
  const special = (o: Option | null) => o !== null && o.attacks.some((a) => kit.hit.some((r) => r.on === a.name));
  const other = (ranged: boolean) => (special(best(ranged)) ? null : (options.find((o) => o.ranged === ranged && special(o)) ?? null));
  return {
    id, name: m.name, type: m.type, dl: m.dl, xp: m.xp, ac: m.ac, hp: m.hp,
    melee: best(false), ranged: best(true), meleeToo: other(false), rangedToo: other(true), int: m.int, wis: m.wis, size: m.size, walk: m.walk, swim: "swim" in m, fly: "fly" in m, evil: "evil" in m, sees: "sees" in m, // Sleep does not work on undead or constructs, whatever their list says (David).
    immune: [...((m as { immune?: Guard[] }).immune ?? []), ...(m.type === "Undead" || m.type === "Construct" ? (["sleep"] as Guard[]) : [])], steady: [...m.abilities.flatMap((a) => STEADY[a.replace(/ \(.*/, "")] ?? []), ...(m.name === "Angry Sorrowsworn" ? (["fear"] as Guard[]) : [])], // its Two Heads work against fear too
    str: m.str, dex: m.dex, con: m.con, kit, saves: m.saves, takes: m.takes as Monster["takes"], guard: (m as { guard?: Monster["guard"] }).guard ?? null, picky: "guard" in m || ["bludgeoning", "piercing", "slashing"].some((d) => d in m.takes), holdable: !("holdable" in m), magic: (m as unknown as { magic?: Monster["magic"] }).magic ?? {}, danger: Math.max(0, ...options.map((o) => o.average)), finishes: (m as { finishes?: boolean }).finishes ?? false, once: m.name === "Piercer",
    note: (m as { note?: string }).note ?? null, abilities: m.abilities, defences: m.defences,
  };
});

export const BY_DL = new Map<number, Monster[]>();
for (const m of MONSTERS) BY_DL.set(m.dl, [...(BY_DL.get(m.dl) ?? []), m]);
