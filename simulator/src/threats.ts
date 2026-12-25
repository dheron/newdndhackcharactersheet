// What each monster can do to a party, read off its abilities and spells, so that casters choose protection that helps.
import { HEXES } from "./abilities";
import type { Monster } from "./monsters";
import { SPELLS, spellByName, type Damage } from "./spells";

export interface Threat {
  types: Set<Damage>;
  /** Conditions, as bits of C. */
  states: number;
  /** Asks for Spell saves. */
  spellSaves: boolean;
  /** The lowest level of spell it casts at characters, or 99. */
  spells: number;
  /** Shoots or throws ordinary missiles. */
  shoots: boolean;
}
const TYPES = new Set(["acid", "cold", "fire", "lightning", "poison", "force", "psychic", "necrotic", "radiant"]);
/** "hurl flame" is not a missile. */
export const isMissile = (a: { ranged: boolean; name: string }) => a.ranged && a.name !== "hurl flame";
const known = new Map<Monster, Threat>();

export function threatOf(m: Monster): Threat {
  let t = known.get(m);
  if (t) return t;
  t = { types: new Set(), states: 0, spellSaves: false, spells: 99, shoots: false };
  const walk = (x: unknown): void => {
    if (typeof x === "string" && TYPES.has(x)) t!.types.add(x as Damage);
    else if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      if (typeof o.state === "number") t!.states |= o.state;
      if (o.save === "spell") t!.spellSaves = true;
      for (const k in o) walk(o[k]);
    }
  };
  const { magic, slowed: _, regen: __, ...kit } = m.kit as unknown as Record<string, unknown>;
  walk(kit);
  for (const o of [m.melee, m.ranged, m.meleeToo, m.rangedToo]) for (const a of o?.attacks ?? []) {
    walk(a.other);
    if (isMissile(a)) t.shoots = true;
  }
  for (const b of m.kit.magic) for (const name of b.spells) {
    const h = HEXES[name];
    if (h) {
      walk(h.effect);
      t.spells = Math.min(t.spells, h.level);
      continue;
    }
    const s = SPELLS[spellByName.get(name) ?? -1];
    if (s?.use !== "attack") continue;
    walk(s.parts);
    if (s.save === "spell") t.spellSaves = true;
    t.spells = Math.min(t.spells, s.level);
  }
  known.set(m, t);
  return t;
}
