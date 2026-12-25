// Turn Undead, from Player's Handbook v3. The table is read from the app's rules data.
import { turnUndead, type ClassName } from "../../src/rules";
import type { Monster } from "./monsters";

const COLUMNS: number[] = [];
turnUndead.columns.forEach((name, i) => {
  const [from, to] = name.endsWith("+") ? [parseInt(name), 20] : name.split("-").map(Number);
  for (let l = from!; l <= (to ?? from!); l++) COLUMNS[l] = i;
});
const ROWS = turnUndead.rows.map((r) => r.values);
const rowOf = (dl: number) => (dl < 1 ? 0 : Math.min(dl, ROWS.length - 1));

/** The level a character turns undead as: a Cleric's own, a Paladin's from 3rd level on and two lower. 0: not at all. */
export function turnLevel(c: { classes: readonly ClassName[]; levels: readonly number[] }): number {
  let best = 0;
  for (let i = 0; i < c.classes.length; i++) {
    if (c.classes[i] === "Cleric") best = Math.max(best, c.levels[i]!);
    if (c.classes[i] === "Paladin" && c.levels[i]! >= 3) best = Math.max(best, c.levels[i]! - 2);
  }
  return best;
}
/** Pack Master: ghouls near a Ghoul King count as DL 5 (Monster Manual). */
const LED = 5;
/** What the table says: a number to roll, T, D, D* or -. led: a Ghoul King is there. */
export function turnResult(level: number, def: Pick<Monster, "type" | "dl" | "abilities" | "name">, led = false): string {
  if (level < 1 || def.type !== "Undead" || def.abilities.includes("Cannot Be Turned")) return "-";
  return ROWS[rowOf(led && def.name === "Ghoul" ? LED : def.dl)]![COLUMNS[Math.min(level, 20)]!]!;
}
/** The chance of success. */
export const turnOdds = (r: string): number => (r === "-" ? 0 : r === "T" || r[0] === "D" ? 1 : (21 - Number(r)) / 20);
