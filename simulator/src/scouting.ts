// Scouting a room before going in (David, 2026-12-26).
import { levelIn, type Character } from "./character";
import type { Monster } from "./monsters";
import { defence } from "./protect";
import { SPELLS, spellByName } from "./spells";

/** What Stealth adds to a Dexterity check: +4 for a Thief, who is taken to have chosen it for Expertise, and +2 for a Wood Elf's Woodland Stealth. */
export const stealth = (c: Character): number => (levelIn(c, "Thief") > 0 ? 4 : c.race.name.includes("Wood") ? 2 : 0);
/** Whoever has the best chance goes ahead. */
export function scoutOf(party: Character[]): Character | null {
  let best: Character | null = null;
  for (const c of party) if (c.hp > 0 && (!best || c.scores.DEX + stealth(c) - c.weak > best.scores.DEX + stealth(best) - best.weak)) best = c;
  return best;
}
/** The lowest Dexterity decides whether everyone gets into place unheard. */
export function clumsiest(party: Character[]): Character | null {
  let least: Character | null = null;
  for (const c of party) if (c.hp > 0 && (!least || c.scores.DEX - c.weak < least.scores.DEX - least.weak)) least = c;
  return least;
}

const mean = (dice: readonly number[] | undefined) => (dice ? (dice[0]! * (dice[1]! + 1)) / 2 + (typeof dice[2] === "number" ? dice[2] : 0) : 0);
/** The best thing a monster does besides its attacks: a breath, a spell. On average, with three quarters of the damage getting past the saves. */
const known = new Map<Monster, number[]>();
function special(m: Monster, targets: number): number {
  let list = known.get(m);
  if (!list) known.set(m, (list = []));
  if (list[targets] !== undefined) return list[targets]!;
  let best = 0;
  for (const a of Object.values(m.kit.acts)) {
    const each = a.shots ? 0 : a.effects.reduce((n, e) => n + mean(e.dmg as unknown as number[]), 0);
    best = Math.max(best, 0.75 * each * (a.reach === "all" ? targets : a.reach === "two" ? Math.min(2, targets) : 1));
  }
  for (const b of m.kit.magic) for (const name of b.spells) {
    const s = SPELLS[spellByName.get(name) ?? -1];
    if (s?.use === "attack") best = Math.max(best, 0.75 * s.parts.reduce((n, p) => n + (p.n * (p.s + 1)) / 2 + p.flat, 0) * (s.area ? Math.min(2, targets) : 1));
  }
  return (list[targets] = best);
}
/** What these monsters would do to this party in two rounds, on average: their attacks against its armour, and the best breath or spell of each once. */
export function onslaught(monsters: readonly Monster[], party: readonly Character[]): number {
  let ac = 0;
  let up = 0;
  for (const c of party) if (c.hp > 0) {
    ac += defence(c);
    up++;
  }
  if (!up) return 0;
  ac /= up;
  let total = 0;
  for (const m of monsters) {
    let blows = 0;
    for (const o of [m.melee, m.ranged]) {
      let n = 0;
      for (const a of o?.attacks ?? []) n += a.count * Math.min(0.95, Math.max(0.05, (21 + a.hit - ac) / 20)) * (a.flat + a.dice.reduce((d, x) => d + mean(x), 0));
      blows = Math.max(blows, n);
    }
    total += blows + Math.max(blows, special(m, up));
  }
  return total;
}
