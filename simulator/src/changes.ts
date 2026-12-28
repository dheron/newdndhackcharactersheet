// Trying a change to a monster without touching the data: npm run sim -- --changes my-changes.json
// The file names monsters and what is different about them. Numbers replace those in data/monsters.json. "abilities" changes
// what is in abilities.ts: null takes the ability away, and settings replace those of the same name. See the README.
import { readFileSync } from "node:fs";
import data from "../data/monsters.json";
import rulings from "../data/rulings.json";
import { C } from "./states";

type Json = Record<string, unknown>;
const at = process.argv.indexOf("--changes");
// Workers do not get the command line, but they do get this.
if (at > 0 && process.argv[at + 1]) process.env.SIM_CHANGES = process.argv[at + 1];
const file = process.env.SIM_CHANGES;
/** David's decisions that the Monster Manual does not have yet. */
export const RULINGS = rulings as unknown as Record<string, Json>;
export const CHANGES: Record<string, Json> = file ? JSON.parse(readFileSync(file, "utf8")) : {};

// David's decisions come first.
for (const [name, change] of [...Object.entries(RULINGS), ...Object.entries(CHANGES)]) {
  const list = data.monsters as unknown as Json[];
  const m = list.find((x) => x.name === name);
  if (!m) throw new Error(`--changes: there is no monster called "${name}"`);
  const { abilities: _, ...rest } = change;
  for (const k of Object.keys(rest)) if (!(k in m)) throw new Error(`--changes: ${name} has no "${k}". It has ${Object.keys(m).join(", ")}`);
  // Monsters of one DL are worth the same XP.
  if (rest.dl !== undefined && rest.xp === undefined) rest.xp = list.find((x) => x.dl === rest.dl)?.xp ?? m.xp;
  if (rest.saves) rest.saves = { ...(m.saves as Json), ...(rest.saves as Json) };
  Object.assign(m, rest);
}

const AIL = ["state", "rounds", "repeat", "stone", "escape", "stuck", "dot", "fragile", "shake", "urge", "expel", "limit"];
const EFFECT = ["save", "mod", "tag", "dmg", "half", "by", "worse", "odd", "then", "edge", "ail"];
/** Sets a value, or takes it away with null. */
function put(o: Json, key: string, value: unknown): void {
  if (value === null) delete o[key];
  else if (key === "state") o[key] = String(value).split("+").reduce((n, s) => n | (C[s.trim().toUpperCase() as keyof typeof C] ?? 0), 0);
  else if (key === "slots" && typeof value === "string") o[key] = value.split(",").map(Number);
  else if (key === "spells" && typeof value === "string") o[key] = value.split(", ");
  else o[key] = value;
}
/** One ability with these settings changed. */
export function adjust(part: Json, change: Json): Json {
  const p = structuredClone(part);
  const effects: Json[] = [];
  const uses = [...Object.values((p.acts ?? {}) as Json), ...Object.values((p.auras ?? {}) as Json)] as Json[];
  const seek = (o: unknown): void => {
    if (!o || typeof o !== "object") return;
    const x = o as Json;
    if (x.effect) effects.push(x.effect as Json);
    if (Array.isArray(x.effects)) effects.push(...(x.effects as Json[]));
    for (const v of Object.values(x)) seek(v);
  };
  seek(p);
  for (const [key, value] of Object.entries(change)) {
    const where = AIL.includes(key) ? effects.map((x) => x.ail as Json).filter(Boolean)
      : EFFECT.includes(key) && effects.length ? effects
        : uses.length ? uses : p.magic ? (p.magic as Json[]) : [p];
    if (!where.length) throw new Error(`--changes: nothing to set "${key}" on`);
    for (const o of where) put(o, key, value);
  }
  return p;
}
