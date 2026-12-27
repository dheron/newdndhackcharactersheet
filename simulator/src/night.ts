// The overnight run: npm run sim -- night --hours 8. It works in batches, saves after each one, and carries on from what is saved.
// The batches are dealt into ten piles. How far the piles differ shows how certain a result is.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { MONSTERS } from "./monsters";
import { classParties, compare, compareReady, merge, share, table, tables, type Count, type Found, type Tables } from "./outliers";

export const PILES = 10;
/** Batches use every campaign seed once, from here up. */
const FIRST_SEED = 1;
/** Shown as standing out: the whole range is beyond this, and at least nine piles in ten agree. */
const [HIGH, LOW, AGREE] = [1.3, 0.77, 9];
/** Student's t for ten piles: the range holds the true figure 95 times in 100. */
const T = 2.26;
const KINDS = Object.keys(tables()) as (keyof Tables)[];

/** What one batch found. reached: parties that got to each level, from 1 to 20. */
export interface Batch { campaigns: number; reached: number[]; seen: Tables }
/** key: the code, the rules and the settings it was made with. batches: how many it has been given, those that failed included. */
export interface Pile extends Batch { key: string; batches: number; failed: number[] }

const empty = (key: string): Pile => ({ key, batches: 0, failed: [], campaigns: 0, reached: new Array<number>(20).fill(0), seen: tables() });
const fileOf = (dir: string, i: number) => join(dir, `pile-${i}.json`);

/** Written beside the old file and then swapped, so a power cut leaves the old one whole. */
function save(file: string, p: Pile): void {
  const next = `${file}.new`;
  const fd = openSync(next, "w");
  writeSync(fd, JSON.stringify({ ...p, seen: Object.fromEntries(KINDS.map((k) => [k, [...p.seen[k]]])) }));
  fsyncSync(fd);
  closeSync(fd);
  // A virus scanner can hold a file on Windows for a moment.
  for (let tries = 0; ; tries++) {
    try {
      renameSync(next, file);
      return;
    } catch (e) {
      if (tries >= 20) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
function load(dir: string, i: number, key: string, log: (s: string) => void): Pile {
  const file = fileOf(dir, i);
  if (!existsSync(file)) return empty(key);
  try {
    const d = JSON.parse(readFileSync(file, "utf8")) as Omit<Pile, "seen"> & { seen: Record<keyof Tables, [string, Count][]> };
    const seen = tables();
    for (const k of KINDS) seen[k] = new Map(d.seen[k]);
    return { ...d, seen };
  } catch {
    renameSync(file, `${file}.broken-${stamp()}`);
    log(`${file} could not be read. It is set aside, and that tenth starts again.`);
    return empty(key);
  }
}
/** The saved piles. Results made with other code, monsters or settings are not mixed in: they move to a folder of their own. */
export function open(dir: string, key: string, log: (s: string) => void): Pile[] {
  mkdirSync(dir, { recursive: true });
  const piles = Array.from({ length: PILES }, (_, i) => load(dir, i, key, log));
  if (piles.every((p) => p.key === key)) return piles;
  const old = join(dir, `before-${stamp()}`);
  mkdirSync(old, { recursive: true });
  for (const f of [...piles.map((_, i) => `pile-${i}.json`), "night.md", "night.html"]) if (existsSync(join(dir, f))) renameSync(join(dir, f), join(old, f));
  log(`The simulator or its settings changed since the last run, so this starts from nothing. The old results are in ${old}`);
  return piles.map(() => empty(key));
}

export interface Night {
  dir: string; key: string; hours: number; batch: number;
  run: (seed: number, campaigns: number) => Promise<Batch>;
  log: (s: string) => void;
  now?: () => number;
}
/** Runs batches until the time is up. The last batch is finished, so it ends a little late. */
export async function night({ dir, key, hours, batch, run, log, now = () => performance.now() }: Night): Promise<Pile[]> {
  // The size of a batch decides which campaigns are in it, so it is part of what must stay the same.
  const piles = open(dir, `${key} ${batch}`, log);
  const total = () => piles.reduce((n, p) => n + p.campaigns, 0);
  if (total()) log(`Carrying on from ${total().toLocaleString("en-US")} campaigns.`);
  const began = now();
  let reported = began;
  let row = 0;
  for (let done = 1; now() - began < hours * 3_600_000; done++) {
    const i = piles.reduce((best, p, j) => (p.batches < piles[best]!.batches ? j : best), 0);
    const p = piles[i]!;
    const seed = FIRST_SEED + (i + PILES * p.batches) * batch;
    try {
      const b = await run(seed, batch);
      p.campaigns += b.campaigns;
      b.reached.forEach((n, l) => (p.reached[l]! += n));
      merge(p.seen, b.seen);
      row = 0;
    } catch (e) {
      p.failed.push(seed);
      log(`The batch from seed ${seed} failed and is left out: ${(e as Error).message}`);
      if (++row >= 3) {
        log("Three batches in a row failed, so it stops here.");
        break;
      }
    }
    p.batches++;
    save(fileOf(dir, i), p);
    const hour = (now() - began) / 3_600_000;
    log(`${hour.toFixed(2)} of ${hours} hours, ${total().toLocaleString("en-US")} campaigns saved`);
    if (now() - reported > 1_800_000) {
      write(dir, piles);
      reported = now();
    }
  }
  write(dir, piles);
  return piles;
}

/** A figure with its range, and how many piles are above 1. */
interface Sure { f: Found; value: number; low: number; high: number; above: number }
const ratio = (f: Found | undefined, of: number[]) => {
  if (!f) return 1;
  const sum = (v: Count) => of.reduce((n, i) => n + v[i]!, 0);
  return sum(f.seen) / Math.max(0.5, sum(f.expected));
};
/** The figure from everything, with a range from leaving out each pile in turn. */
export function certain(piles: Pile[], kind: keyof Tables, count: (t: Tables[keyof Tables]) => Found[], ofs: number[][]): Sure[][] {
  const whole = tables()[kind];
  const pour = (t: typeof whole, from: typeof whole, sign: 1 | -1) => {
    for (const [k, v] of from) {
      const a = t.get(k) ?? [0, 0, 0, 0];
      t.set(k, a.map((n, i) => n + sign * v[i]!) as Count);
    }
  };
  for (const p of piles) pour(whole, p.seen[kind], 1);
  const byName = (list: Found[]) => new Map(list.map((f) => [f.name, f]));
  const alone = piles.map((p) => byName(count(p.seen[kind])));
  const without = piles.map((p) => {
    const rest = new Map(whole);
    pour(rest, p.seen[kind], -1);
    for (const [k, v] of rest) if (!v[0]) rest.delete(k);
    return byName(count(rest));
  });
  const all = count(whole);
  return ofs.map((of) => all.map((f) => {
    const n = piles.length;
    const parts = without.map((w) => ratio(w.get(f.name), of));
    const mean = parts.reduce((a, b) => a + b, 0) / n;
    const off = T * Math.sqrt(((n - 1) / n) * parts.reduce((a, b) => a + (b - mean) ** 2, 0));
    const value = ratio(f, of);
    return { f, value, low: Math.max(0, value - off), high: value + off, above: alone.filter((a) => ratio(a.get(f.name), of) > 1).length };
  }));
}

/** The report: only what holds up, then what may be odd but needs more campaigns. */
export function describeNight(piles: Pile[]): string {
  const campaigns = piles.reduce((n, p) => n + p.campaigns, 0);
  const out = [`# Overnight results\n\n${campaigns.toLocaleString("en-US")} campaigns so far.`];
  const failed = piles.flatMap((p) => p.failed);
  if (failed.length) out.push(`${failed.length} batches failed and are left out. They start at these seeds: ${failed.join(", ")}.`);
  if (piles.some((p) => !p.campaigns)) return `${[...out, `Too few to say what is certain: it needs at least ${PILES} batches.`].join("\n\n")}\n`;
  out.push(`Each thing is compared with others in the same situation: dungeon level, kind of fight, place on the worksheet's row, hit points and number of characters. x2.0 is twice as often as they are. The range holds the true figure about 95 times in 100. The campaigns are split into ${PILES} parts, and only what is out of line across its whole range, and in at least ${AGREE} of the ${PILES}, is listed as standing out.`);

  const levels = [5, 10, 15, 20].map((l) => {
    const parts = piles.map((p) => (100 * p.reached[l - 1]!) / p.campaigns);
    const mean = parts.reduce((a, b) => a + b, 0) / PILES;
    const off = (T * Math.sqrt(parts.reduce((a, b) => a + (b - mean) ** 2, 0) / (PILES - 1))) / Math.sqrt(PILES);
    return [l, `${mean.toFixed(1)}%`, `${Math.max(0, mean - off).toFixed(1)}% to ${Math.min(100, mean + off).toFixed(1)}%`];
  });
  out.push("## Parties reaching each level", table(["Level", "Parties", "Range"], levels));

  const dl = new Map(MONSTERS.map((m) => [m.name, m.dl]));
  const range = (s: Sure) => `x${s.low.toFixed(1)} to x${s.high.toFixed(1)}`;
  const high = (s: Sure) => s.low > HIGH && s.above >= AGREE;
  const low = (s: Sure) => s.high < LOW && s.above <= PILES - AGREE;
  const unsure: (string | number)[][] = [];
  const strong = (title: string, what: string, list: Sure[], i: number, least = 0) => {
    const many = (s: Sure) => s.f.seen[i]! >= least * s.f.seen[0];
    const rows = list.filter((s) => high(s) && many(s)).sort((a, b) => b.value - a.value).slice(0, 25);
    out.push(`## ${title}`, rows.length ? table(["Monster", "DL", "Fights", what, "Against others", "Range"], rows.map((s) => [s.f.name, dl.get(s.f.name)!, s.f.seen[0], i === 3 ? ((100 * s.f.seen[3]) / s.f.seen[0]).toFixed(1) : share(s.f, i), `x${s.value.toFixed(1)}`, range(s)])) : "None.");
    for (const s of list) if (many(s) && !high(s) && s.value >= 2 && s.high > 2 * HIGH && s.f.seen[i]! >= 3) unsure.push([s.f.name, dl.get(s.f.name)!, title, s.f.seen[i]!, `x${s.value.toFixed(1)}`, range(s)]);
  };
  const [wiped, ran, dead, hard] = certain(piles, "monster", compare, [[1], [2], [3], [1, 2]]) as [Sure[], Sure[], Sure[], Sure[]];
  strong("Monsters that wipe out parties", "Wiped", wiped, 1);
  strong("Followers that wipe out parties", "Wiped", certain(piles, "follower", compare, [[1]])[0]!, 1);
  strong("Monsters that wipe out parties before their first turn", "Wiped before a turn", certain(piles, "first", compare, [[1]])[0]!, 1);
  strong("Monsters that kill characters without wiping out the party", "Dead per 100 fights", dead, 3, 0.05);
  strong("Monsters that parties run from", "Ran", ran, 2, 0.2);
  const weak = hard.filter((s) => low(s) && s.f.expected[1] + s.f.expected[2] >= 30).sort((a, b) => a.value - b.value).slice(0, 25);
  out.push("## Monsters that are weak for their DL", "How often parties are wiped out or run.", weak.length ? table(["Monster", "DL", "Fights", "Against others", "Range"], weak.map((s) => [s.f.name, dl.get(s.f.name)!, s.f.seen[0], `x${s.value.toFixed(2)}`, `x${s.low.toFixed(2)} to x${s.high.toFixed(2)}`])) : "None.");
  out.push("## Not certain yet", "Twice as bad as others or worse so far, but too rare to be sure. More campaigns settle these.", unsure.length ? table(["Monster", "DL", "For", "Times seen", "Against others", "Range"], unsure.sort((a, b) => Number(b[3]) - Number(a[3])).slice(0, 25)) : "None.");

  const fine = (s: Sure) => `x${s.low.toFixed(2)} to x${s.high.toFixed(2)}`;
  const real = (s: Sure) => (s.low > 1 && s.above >= AGREE) || (s.high < 1 && s.above <= PILES - AGREE);
  const classes = certain(piles, "party", classParties, [[1]])[0]!.sort((a, b) => a.value - b.value);
  out.push("## Parties of four with a class, against those without it", table(["Class", "Wiped", "Range", "Certain"], classes.map((s) => [s.f.name, `x${s.value.toFixed(2)}`, fine(s), real(s) ? "yes" : "no"])));
  const spells = certain(piles, "spell", compareReady, [[1]])[0]!.filter((s) => real(s) && s.f.expected[1] >= 40);
  const list = (rows: Sure[]) => (rows.length ? table(["Class and spell", "Fights", "Party wiped", "Range"], rows.map((s) => [s.f.name, s.f.seen[0], `x${s.value.toFixed(2)}`, fine(s)])) : "None.");
  out.push("## Spells that go with parties living", "Against characters of the same class and level without the spell ready.", list(spells.filter((s) => s.value < 1).sort((a, b) => a.value - b.value).slice(0, 25)));
  out.push("## Spells that go with parties dying", list(spells.filter((s) => s.value > 1).sort((a, b) => b.value - a.value).slice(0, 15)));
  return `${out.join("\n\n")}\n`;
}

/** The headings, tables and plain text above, as a page. */
export function page(md: string): string {
  const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const body = md.trim().split("\n\n").map((b) => {
    if (b.startsWith("## ")) return `<h2>${safe(b.slice(3))}</h2>`;
    if (b.startsWith("# ")) return `<h1>${safe(b.slice(2))}</h1>`;
    if (!b.startsWith("|")) return `<p>${safe(b)}</p>`;
    const [head, , ...rows] = b.split("\n").map((r) => r.slice(2, -2).split(" | "));
    return `<div><table><tr>${head!.map((c) => `<th>${safe(c)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${safe(c)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Overnight results</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem}div{overflow-x:auto}table{border-collapse:collapse}th,td{text-align:left;padding:.3rem .8rem .3rem 0;border-bottom:1px solid #8886;font-variant-numeric:tabular-nums}</style></head>
<body>
${body}
</body></html>
`;
}
export function write(dir: string, piles: Pile[]): void {
  const md = describeNight(piles);
  writeFileSync(join(dir, "night.md"), md);
  writeFileSync(join(dir, "night.html"), page(md));
}
