import data from "../data/monsters.json";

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
  /** The best single melee attack, for opportunity attacks. */
  reaction: Attack | null;
  /** Can only attack once in a fight (Piercer). */
  once: boolean;
  note: string | null;
  abilities: string[];
  defences: string[];
}

const averageOf = (attacks: Attack[]) =>
  attacks.reduce((t, a) => t + a.count * (a.flat + a.dice.reduce((d, [n, s]) => d + (n! * (s! + 1)) / 2, 0)), 0);

const bestSingle = (options: Option[]) =>
  options.flatMap((o) => o.attacks).filter((a) => !a.ranged).sort((a, b) => averageOf([{ ...b, count: 1 }]) - averageOf([{ ...a, count: 1 }]))[0] ?? null;

export const MONSTERS: Monster[] = data.monsters.map((m, id) => {
  const options = (m.options as Attack[][]).map((attacks) => ({ attacks, ranged: attacks.every((a) => a.ranged), average: averageOf(attacks) }));
  const best = (ranged: boolean) => options.filter((o) => o.ranged === ranged).sort((a, b) => b.average - a.average)[0] ?? null;
  return {
    id, name: m.name, type: m.type, dl: m.dl, xp: m.xp, ac: m.ac, hp: m.hp,
    melee: best(false), ranged: best(true), reaction: bestSingle(options), once: m.name === "Piercer",
    note: (m as { note?: string }).note ?? null, abilities: m.abilities, defences: m.defences,
  };
});

export const BY_DL = new Map<number, Monster[]>();
for (const m of MONSTERS) BY_DL.set(m.dl, [...(BY_DL.get(m.dl) ?? []), m]);
