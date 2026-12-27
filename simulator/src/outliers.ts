// The outlier check: npm run sim -- outliers. It asks which monsters, classes, parties and spells go with parties dying or running
// more often than others do in the same situation: same dungeon level, kind of fight, place on the worksheet's row, hit points
// and number of characters.
import type { Seen } from "./campaign";
import { bookFor } from "./character";
import { CHANGES } from "./changes";
import { MONSTERS } from "./monsters";
import { SPELLS, spellByName } from "./spells";

/** Fights, parties wiped out, parties that ran, and characters lost by parties that were not wiped out. */
export type Count = [fights: number, wiped: number, fled: number, deaths: number];
type Table = Map<string, Count>;
/** follower: by the followers of a boss. first: wiped here means before the party's first turn. */
export interface Tables { monster: Table; follower: Table; first: Table; fighter: Table; party: Table; spell: Table }
export const tables = (): Tables => ({ monster: new Map(), follower: new Map(), first: new Map(), fighter: new Map(), party: new Map(), spell: new Map() });

function bump(t: Table, key: string, v: Count): void {
  const a = t.get(key);
  if (!a) t.set(key, [...v]);
  else for (let i = 0; i < 4; i++) a[i]! += v[i]!;
}
export function merge(to: Tables, from: Tables): Tables {
  for (const k of ["monster", "follower", "first", "fighter", "party", "spell"] as const) for (const [key, v] of from[k]) bump(to[k], key, v);
  return to;
}
const CLASSES = ["Fighter", "Barbarian", "Paladin", "Ranger", "Cleric", "Druid", "Wizard", "Bard", "Thief"];

/** Writes down one fight. The last part of each key is the thing, and the rest is the situation. */
export function note(t: Tables, { level, e, hp, outcome, acted, deaths, party }: Seen): void {
  const lost = outcome === "lost";
  const v: Count = [1, lost ? 1 : 0, outcome === "fled" ? 1 : 0, lost ? 0 : deaths];
  const place = `${level}|${e.kind}|${e.slot}|${hp < 0.5 ? 0 : hp < 0.8 ? 1 : 2}|${party.length}`;
  bump(t.monster, `${place}|${e.monsters[0]!.name}`, v);
  bump(t.first, `${place}|${e.monsters[0]!.name}`, [1, lost && !acted ? 1 : 0, 0, 0]);
  if (e.kind === 2) bump(t.follower, `${place}|${e.monsters.at(-1)!.name}`, v);
  if (party.length === 4) for (const k of CLASSES) bump(t.party, `${place}|${k}|${party.some((c) => c.classes.includes(k as never)) ? "with" : "without"}`, v);
  for (const c of party) {
    bump(t.fighter, `${place}|${c.classes.join("/")}`, [1, lost ? 1 : 0, 0, !lost && c.dead ? 1 : 0]);
    if (c.classes.length > 1 || !c.ready.length) continue;
    const who = `${c.classes[0]}|${c.level}|${level}|${hp < 0.5 ? 0 : hp < 0.8 ? 1 : 2}`;
    bump(t.spell, `${who}|*`, v);
    for (const id of new Set(c.ready)) if (bookFor(c, SPELLS[id]!)) bump(t.spell, `${who}|${SPELLS[id]!.name}`, v);
  }
}

export interface Found { name: string; seen: Count; expected: Count }
const zero = (): Count => [0, 0, 0, 0];
/** What happened to each thing, and what would have if it were like the others in the same situations. */
export function compare(t: Table): Found[] {
  const base = new Map<string, Count>();
  const cut = (key: string) => key.lastIndexOf("|");
  for (const [key, v] of t) bump(base, key.slice(0, cut(key)), v);
  const out = new Map<string, Found>();
  for (const [key, v] of t) {
    const name = key.slice(cut(key) + 1);
    const b = base.get(key.slice(0, cut(key)))!;
    if (!out.has(name)) out.set(name, { name, seen: zero(), expected: zero() });
    const f = out.get(name)!;
    for (let i = 0; i < 4; i++) {
      f.seen[i]! += v[i]!;
      f.expected[i]! += (v[0] * b[i]!) / b[0];
    }
  }
  return [...out.values()];
}
/** The same, but against those that lack the thing. */
function against(t: Table, split: (key: string) => { where: string; name: string; has: boolean }[]): Found[] {
  const pairs = new Map<string, { name: string; has: Count; not: Count }>();
  for (const [key, v] of t) for (const { where, name, has } of split(key)) {
    const k = `${where}|${name}`;
    if (!pairs.has(k)) pairs.set(k, { name, has: zero(), not: zero() });
    const p = pairs.get(k)![has ? "has" : "not"];
    for (let i = 0; i < 4; i++) p[i]! += v[i]!;
  }
  const out = new Map<string, Found>();
  for (const { name, has, not } of pairs.values()) {
    if (!has[0] || not[0] < 30) continue;
    if (!out.has(name)) out.set(name, { name, seen: zero(), expected: zero() });
    const f = out.get(name)!;
    for (let i = 0; i < 4; i++) {
      f.seen[i]! += has[i]!;
      f.expected[i]! += (has[0] * not[i]!) / not[0];
    }
  }
  return [...out.values()];
}

/** One kind of fight only: 0 one monster, 1 a group of the same monster. The kind is the second part of the key. */
const only = (t: Table, kind: 0 | 1): Map<string, Found> => new Map(compare(new Map([...t].filter(([key]) => key.split("|")[1] === String(kind)))).map((f) => [f.name, f]));
/**
 * Monsters that go with more wipes, deaths or running than others when several come together. here: only then. both: alone too.
 * Which of the three it is: 1 wiped, 2 ran, 3 dead. Rare things do not count, however far above the others: wiped in 0.5% of fights (1% alone), ran in 20%, or 5 dead per 100.
 */
export function crowds(t: Table): { name: string; alone: Found; group: Found; by: number[]; both: boolean }[] {
  const [one, many] = [only(t, 0), only(t, 1)];
  const odd = (f: Found, i: number, sigma: number, least: number[]) => f.seen[i]! >= least[i]! * f.seen[0] && times(f, i) >= 1.5 && sure(f, i) > sigma;
  return [...many.values()].flatMap((group) => {
    const alone = one.get(group.name);
    const by = [1, 2, 3].filter((i) => odd(group, i, 4, [0, 0.005, 0.2, 0.05]));
    if (!alone || alone.seen[0] < 100 || group.seen[0] < 200 || !by.length) return [];
    return [{ name: group.name, alone, group, by, both: [1, 2, 3].some((i) => odd(alone, i, 2, [0, 0.01, 0.2, 0.05])) }];
  }).sort((a, b) => sure(b.group, 1) - sure(a.group, 1));
}

const times = (f: Found, i: number) => f.seen[i]! / Math.max(0.5, f.expected[i]!);
/** How sure it is: about 2 is a hint, 4 or more is not luck. */
const sure = (f: Found, i: number) => (f.seen[i]! - f.expected[i]!) / Math.sqrt(f.expected[i]! + 1);
const x = (n: number) => `x${n.toFixed(1)}`;
export const share = (f: Found, i: number) => `${((100 * f.seen[i]!) / f.seen[0]).toFixed(1)}%`;
export const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

/** Parties of four with each class, against those without it. */
export const classParties = (t: Table): Found[] => against(t, (key) => { const p = key.split("|"); const has = p.pop() === "with"; const name = p.pop()!; return [{ where: p.join("|"), name, has }]; });

export function describe(t: Tables, total: number): string {
  const dl = new Map(MONSTERS.map((m) => [m.name, m.dl]));
  const monsters = compare(t.monster);
  const all = monsters.reduce((a, f) => { for (let i = 0; i < 4; i++) a[i]! += f.seen[i]!; return a; }, zero());
  const enough = monsters.filter((f) => f.seen[0] >= 200);
  const top = (i: number, n: number) => enough.filter((f) => f.seen[i]! >= 20 && sure(f, i) > 4 && times(f, i) > 1.3).sort((a, b) => sure(b, i) - sure(a, i)).slice(0, n);
  const row = (f: Found, i: number) => [f.name, dl.get(f.name)!, Math.round(f.seen[0]), i === 3 ? ((100 * f.seen[3]) / f.seen[0]).toFixed(0) : share(f, i), x(times(f, i))];
  const out = [`# Outliers\n\n${total} campaigns, ${all[0]} fights, ${all[1]} parties wiped out. Each thing is compared with others in the same situation: dungeon level, kind of fight, place on the worksheet's row, hit points and number of characters. x2.0 is twice as often as they are.`];
  if (Object.keys(CHANGES).length) {
    out.push(`## Changed for this run`, table(["Monster", "DL", "Fights", "Wiped", "Against others", "Ran", "Against others", "Dead per 100 fights", "Against others"], monsters.filter((f) => CHANGES[f.name]).map((f) => [f.name, dl.get(f.name)!, f.seen[0], share(f, 1), x(times(f, 1)), share(f, 2), x(times(f, 2)), ((100 * f.seen[3]) / f.seen[0]).toFixed(0), x(times(f, 3))])));
  }
  out.push("## Monsters that wipe out parties", table(["Monster", "DL", "Fights", "Wiped", "Against others", "Of all wipes"], top(1, 20).map((f) => [...row(f, 1), `${((100 * f.seen[1]) / all[1]).toFixed(1)}%`])));
  const pick = (list: Found[], n: number) => list.filter((f) => f.seen[0] >= 200 && f.seen[1] >= 20 && sure(f, 1) > 4 && times(f, 1) > 1.3).sort((a, b) => sure(b, 1) - sure(a, 1)).slice(0, n);
  const first = compare(t.first);
  const early = first.reduce((n, f) => n + f.seen[1], 0);
  out.push("## Monsters that wipe out parties before their first turn", `${early} parties, ${((100 * early) / all[1]).toFixed(0)}% of all wipes, never had a turn.`, table(["Monster", "DL", "Fights", "Wiped before a turn", "Against others", "Of these wipes"], pick(first, 20).map((f) => [f.name, dl.get(f.name)!, f.seen[0], share(f, 1), x(times(f, 1)), `${((100 * f.seen[1]) / early).toFixed(1)}%`])));
  out.push("## Followers that wipe out parties", "Against other followers of a boss in the same place.", table(["Monster", "DL", "Fights", "Wiped", "Against others"], pick(compare(t.follower), 15).map((f) => row(f, 1))));
  out.push("## Monsters that kill characters without wiping out the party", table(["Monster", "DL", "Fights", "Dead per 100 fights", "Against others"], top(3, 15).map((f) => row(f, 3))));
  out.push("## Monsters that parties run from", table(["Monster", "DL", "Fights", "Ran", "Against others"], top(2, 15).map((f) => row(f, 2))));
  const per = (f: Found) => [share(f, 1), x(times(f, 1)), share(f, 2), x(times(f, 2)), ((100 * f.seen[3]) / f.seen[0]).toFixed(0), x(times(f, 3))];
  const packs = crowds(t.monster);
  const heads = ["Monster", "DL", "Met", "Fights", "Wiped", "Against others", "Ran", "Against others", "Dead per 100 fights", "Against others"];
  const pair = (both: boolean) => table(heads, packs.filter((p) => p.both === both).flatMap((p) => [[p.name, dl.get(p.name)!, "group", p.group.seen[0], ...per(p.group)], ["", "", "alone", p.alone.seen[0], ...per(p.alone)]]));
  out.push("## Monsters that stand out only in groups", "Groups are compared with other groups, and one alone with others alone. Alone counts as a problem from 1.5 times the others, and 1% wiped, 20% ran or 5 dead per 100 fights.", pair(false), "### In groups and alone", pair(true));
  // Too easy: far fewer wipes and escapes together than others in their place.
  const soft = (f: Found) => (f.seen[1] + f.seen[2]) / Math.max(0.5, f.expected[1] + f.expected[2]);
  out.push("## Monsters that are weak for their place", table(["Monster", "DL", "Fights", "Wiped or ran", "Against others"], enough.filter((f) => f.expected[1] + f.expected[2] >= 30).sort((a, b) => soft(a) - soft(b)).slice(0, 15).map((f) => [f.name, dl.get(f.name)!, f.seen[0], `${((100 * (f.seen[1] + f.seen[2])) / f.seen[0]).toFixed(1)}%`, x(soft(f))])));
  const fighters = compare(t.fighter).filter((f) => f.seen[0] >= 1000).sort((a, b) => times(b, 3) - times(a, 3));
  out.push("## Who dies", "Characters of each class against the others in the same fights. Wiped: how often their party is.", table(["Class", "Fights", "Dead per 100 fights", "Against others", "Party wiped, against others"], fighters.map((f) => [f.name, f.seen[0], ((100 * f.seen[3]) / f.seen[0]).toFixed(1), x(times(f, 3)), `x${times(f, 1).toFixed(2)}`])));
  const parties = classParties(t.party);
  out.push("## Parties of four with a class, against those without it", table(["Class", "Wiped", "Ran", "Dead"], parties.sort((a, b) => times(a, 1) - times(b, 1)).map((f) => [f.name, ...[1, 2, 3].map((i) => `x${times(f, i).toFixed(2)}`)])));
  // Each spell against characters of the same class and level who did not have it ready.
  const ready = compareReady(t.spell).filter((f) => f.expected[1] >= 40 && Math.abs(sure(f, 1)) >= 2.5).sort((a, b) => times(a, 1) - times(b, 1));
  const spells = (list: Found[]) => table(["Class and spell", "Level", "Fights", "Party wiped", "Ran"], list.map((f) => [f.name, SPELLS[spellByName.get(f.name.split(": ")[1]!)!]!.level, f.seen[0], `x${times(f, 1).toFixed(2)}`, `x${times(f, 2).toFixed(2)}`]));
  out.push("## Spells that go with parties living", "Against characters of the same class and level without the spell ready.", spells(ready.filter((f) => times(f, 1) < 1).slice(0, 15)));
  out.push("## Spells that go with parties dying", spells(ready.filter((f) => times(f, 1) > 1).reverse().slice(0, 10)));
  return `${out.join("\n\n")}\n`;
}
export function compareReady(t: Table): Found[] {
  const out = new Map<string, Found>();
  for (const [key, v] of t) {
    const i = key.lastIndexOf("|");
    const spell = key.slice(i + 1);
    if (spell === "*") continue;
    const everyone = t.get(`${key.slice(0, i)}|*`)!;
    const not = everyone.map((n, k) => n - v[k]!) as Count;
    if (not[0] < 30) continue;
    const name = `${key.slice(0, key.indexOf("|"))}: ${spell}`;
    if (!out.has(name)) out.set(name, { name, seen: zero(), expected: zero() });
    const f = out.get(name)!;
    for (let k = 0; k < 4; k++) {
      f.seen[k]! += v[k]!;
      f.expected[k]! += (v[0] * not[k]!) / not[0];
    }
  }
  return [...out.values()];
}
