import data from "../data/monsters.json";
import type { Damage, SaveKind } from "./spells";

export interface Attack { count: number; name: string; hit: number; ranged: boolean; dice: number[][]; flat: number }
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
  int: number;
  str: number;
  dex: number;
  saves: Record<SaveKind, number>;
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
  return {
    id, name: m.name, type: m.type, dl: m.dl, xp: m.xp, ac: m.ac, hp: m.hp,
    melee: best(false), ranged: best(true), int: m.int, str: m.str, dex: m.dex, saves: m.saves, takes: m.takes as Monster["takes"], holdable: !("holdable" in m), magic: (m as unknown as { magic?: Monster["magic"] }).magic ?? {}, danger: Math.max(0, ...options.map((o) => o.average)), finishes: (m as { finishes?: boolean }).finishes ?? false, once: m.name === "Piercer",
    note: (m as { note?: string }).note ?? null, abilities: m.abilities, defences: m.defences,
  };
});

export const BY_DL = new Map<number, Monster[]>();
for (const m of MONSTERS) BY_DL.set(m.dl, [...(BY_DL.get(m.dl) ?? []), m]);
