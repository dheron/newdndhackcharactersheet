// The simulator's command line. Run through npm: see simulator/README.md.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { Campaign, type Failure, type Options } from "./campaign";
import { LINES } from "./builds";
import { GIFTS } from "./gifts";
import { CHANGES } from "./changes";
import { GEAR } from "./magic";
import { night, open, write } from "./night";
import { describe, merge, note, tables, type Tables } from "./outliers";
import { writeReport } from "./report";
import { STYLES, type Style } from "./settings";
import { Stats, add } from "./stats";

interface Job { from: number; to: number; seed: number; styles: number[]; options: Options; check: number; items: number; /** This worker, and how many share the two checks. */ core: number; cores: number; outliers: boolean }
/** levels: the level check, all start levels together. items: the item check. */
interface Done { stats: Stats[]; failures: Failure[]; levels: Stats; items: Stats; treasure: Stats; seen: Tables }
const TREASURE = 1000;

/** Runs a slice of campaigns. Even seeds are cautious and odd seeds reckless when both are asked for. */
function work(job: Job): Done {
  const stats = STYLES.map(() => new Stats());
  const runs = stats.map((s) => new Campaign(s, job.options));
  const failures: Failure[] = [];
  const seen = tables();
  if (job.outliers) for (const c of runs) c.watch = (s) => note(seen, s);
  for (let i = job.from; i < job.to; i++) {
    const seed = job.seed + i;
    const s = job.styles[seed % job.styles.length]!;
    const r = runs[s]!.run(seed, STYLES[s]!);
    if (r.failure) failures.push(r.failure);
  }
  // The level check: parties that play up from level 1 to every level, so high levels are tested even if no campaign gets there.
  const levels = new Stats();
  for (let l = 1; job.check > 0 && l <= 19; l++) {
    const c = new Campaign(levels, { ...job.options, startLevel: l });
    for (let i = job.core; i < job.check; i += job.cores) c.run(job.seed + i, STYLES[job.styles[(job.seed + i) % job.styles.length]!]!);
  }
  // The item check: every magic weapon in the hands of someone it suits, and every item offered to random characters.
  const items = new Stats();
  const shop = new Campaign(items, job.options);
  for (const g of GEAR) for (let i = job.core; i < job.items; i += job.cores) {
    shop.offerGear(g, job.seed + i);
    if (g.kind === "Weapon") shop.testGear(g, job.seed + i);
  }
  // The treasure check: parties that always win, to see what the loot tables give up to level 20.
  const treasure = new Stats();
  const lucky = new Campaign(treasure, { charmed: true });
  if (job.items > 0) for (let i = job.core; i < TREASURE; i += job.cores) lucky.run(job.seed + i, STYLES[i % 2]!);
  return { stats, failures, levels, items, treasure, seen };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0]?.startsWith("--") || !args[0] ? "run" : args.shift()!;
  const flag = (name: string) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? undefined : args[i + 1];
  };
  const number = (name: string, fallback: number) => {
    const v = flag(name);
    if (v === undefined) return fallback;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} needs a whole number`);
    return n;
  };
  const options: Options = {};
  const start = number("start-level", 1);
  if (start < 1 || start > 19) throw new Error("--start-level is 1 to 19");
  if (start > 1) options.startLevel = start;
  const retreat = flag("retreat") ?? "on";
  if (retreat !== "on" && retreat !== "off") throw new Error("--retreat is on or off");
  if (retreat === "off") options.noRetreat = true;
  const items = flag("items") ?? "on";
  if (!["on", "off", "weapons", "armour"].includes(items)) throw new Error("--items is on, off, weapons or armour");
  if (items === "weapons") options.only = "Weapon";
  if (items === "armour") options.only = "Armour";
  const buy = flag("buy-armour") ?? "on";
  if (buy !== "on" && buy !== "off") throw new Error("--buy-armour is on or off");
  if (buy === "off") options.noArmour = true;
  if (items === "off") options.noItems = true;
  const protection = flag("protection") ?? "on";
  if (protection !== "on" && protection !== "off") throw new Error("--protection is on or off");
  if (protection === "off") options.noProtection = true;
  const charges = flag("charges") ?? "on";
  if (charges !== "on" && charges !== "off") throw new Error("--charges is on or off");
  if (charges === "off") options.noCharges = true;
  const give = flag("give");
  if (give) options.give = give.split(",").map((s) => s.trim());
  const turning = flag("turning") ?? "on";
  if (turning !== "on" && turning !== "off") throw new Error("--turning is on or off");
  if (turning === "off") options.noTurning = true;
  const without = flag("without");
  if (without) {
    options.without = without.split(",").map((x) => {
      const g = GIFTS.find((k) => k === x.trim());
      if (!g) throw new Error(`--without takes ${GIFTS.join(", ")}`);
      return g;
    });
  }
  const party = flag("party");
  if (party) {
    options.party = party.split(",").map((id) => {
      const i = LINES.findIndex((b) => b.id === id.trim());
      if (i < 0) throw new Error(`Unknown build "${id}". Builds: ${LINES.map((b) => b.id).join(", ")}`);
      return i;
    });
    if (options.party.length !== 4) throw new Error("--party needs four builds");
  }
  const styleName = flag("style") ?? "both";
  const styles = styleName === "both" ? [0, 1] : [STYLES.findIndex((s) => s.name === styleName)];
  if (styles[0] === -1) throw new Error("--style is cautious, reckless or both");

  if (command === "replay") {
    const seed = number("seed", 1);
    const style: Style = STYLES[styles[seed % styles.length]!]!;
    new Campaign(new Stats(), options).run(seed, style, (line) => process.stdout.write(`${line}\n`));
    return;
  }
  if (!["run", "outliers", "night"].includes(command)) throw new Error(`Unknown command "${command}". Use run, outliers, night or replay.`);
  const outliers = command !== "run";

  const total = number("campaigns", 10000);
  const check = options.startLevel || outliers ? 0 : Math.min(total, number("level-check", 2000));
  const itemCheck = options.startLevel || options.noItems || outliers ? 0 : Math.min(total, number("item-check", 1000));
  const seed = number("seed", 1);
  const cores = Math.max(1, Math.min(number("cores", cpus().length), command === "night" ? Infinity : total));
  const out = flag("out") ?? "simulator/results";
  /** Deals the campaigns out to the cores. */
  const share = (total: number, seed: number): Promise<Done[]> => {
    const n = Math.min(cores, total);
    const workers: Worker[] = [];
    return Promise.all(
      Array.from({ length: n }, (_, i) => {
        const job: Job = { from: Math.floor((total * i) / n), to: Math.floor((total * (i + 1)) / n), seed, styles, options, check, items: itemCheck, core: i, cores: n, outliers };
        return new Promise<Done>((resolve, reject) => {
          const w = new Worker(fileURLToPath(import.meta.url), { workerData: job });
          workers.push(w);
          w.once("message", resolve);
          w.once("error", reject);
        });
      }),
    ).catch((e: unknown) => {
      for (const w of workers) void w.terminate();
      throw e;
    });
  };
  if (command === "night") {
    const hours = Number(flag("hours") ?? 8);
    if (!(hours >= 0)) throw new Error("--hours needs a number");
    const dir = flag("out") ?? "simulator/results/night";
    const key = createHash("sha256").update(readFileSync(fileURLToPath(import.meta.url))).update(JSON.stringify([options, styles, CHANGES])).digest("hex");
    const batch = number("batch", 2000);
    if (batch < 1) throw new Error("--batch is 1 or more");
    console.log(`Running for ${hours} hours on ${cores} cores. Ctrl+C stops it and keeps every finished batch.`);
    process.once("SIGINT", () => {
      write(dir, open(dir, `${key} ${batch}`, () => {}));
      console.log(`Stopped. Report: ${dir}/night.html`);
      process.exit();
    });
    await night({
      dir, key, hours, batch, log: (s) => console.log(s),
      run: async (seed, campaigns) => {
        const parts = await share(campaigns, seed);
        const reached = Array.from({ length: 20 }, (_, l) => parts.reduce((n, p) => n + p.stats.reduce((m, s) => m + s.level.reached[l + 1]!, 0), 0));
        return { campaigns, reached, seen: parts.map((p) => p.seen).reduce(merge, tables()) };
      },
    });
    console.log(`Report: ${dir}/night.html`);
    return;
  }
  const began = performance.now();
  const parts = await share(total, seed);
  const seconds = (performance.now() - began) / 1000;
  const stats = STYLES.map((_, s) => parts.map((p) => p.stats[s]!).reduce(add, new Stats()));
  const levels = parts.map((p) => p.levels).reduce(add, new Stats());
  const itemStats = parts.map((p) => p.items).reduce(add, new Stats());
  const treasure = parts.map((p) => p.treasure).reduce(add, new Stats());
  const failures = parts.flatMap((p) => p.failures).sort((a, b) => a.seed - b.seed);
  mkdirSync(out, { recursive: true });
  if (outliers) {
    const text = describe(parts.map((p) => p.seen).reduce(merge, tables()), total);
    writeFileSync(`${out}/outliers.md`, text);
    console.log(`${text}\n${total} campaigns in ${seconds.toFixed(1)} s. Written to ${out}/outliers.md`);
    return;
  }
  writeFileSync(`${out}/failures.jsonl`, failures.map((f) => JSON.stringify(f)).join("\n") + "\n");
  writeReport(`${out}/report.html`, { stats, levels, check, items: itemStats, treasure, itemCheck, failures, total, seed, seconds, cores, options });
  const fights = [...stats, levels, itemStats].reduce((t, s) => t + [...s.level.roomFights, ...s.level.wanderFights].reduce((a, b) => a + b, 0), 0);
  console.log(`${total} campaigns, ${fights} fights in ${seconds.toFixed(1)} s on ${cores} cores (${Math.round(fights / seconds)} fights a second${check ? `, including a level check of ${check} parties at each level` : ""})`);
  stats.forEach((s, i) => s.campaigns && console.log(`${STYLES[i]!.name}: ${s.campaigns} campaigns, ${s.finished} reached level 20, ${s.stalled} stopped at the room limit\n  parties reaching each level: ${s.level.reached.slice(1).join(" ")}`));
  console.log(`Report: ${out}/report.html`);
}

// Quiet exit when the output is cut short, for example by "head".
if (isMainThread) process.stdout.on("error", () => process.exit());
if (isMainThread) main().catch((e: Error) => { console.error(e.message); process.exit(1); });
else parentPort!.postMessage(work(workerData as Job));
