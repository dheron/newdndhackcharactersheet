// The overnight run: it saves as it goes, carries on, never counts a campaign twice, and only calls certain what is.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import groups from "../data/groups.json";
import { MONSTERS } from "../src/monsters";
import { describeNight, night, page, PILES, type Batch, type Pile } from "../src/night";
import { tables, type Count } from "../src/outliers";
import { Dice } from "../src/rng";

let dir = "";
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "night-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const dice = new Dice();
const names = ["Ogre", "Troll", "Harpy", "Wolf", "Ghoul"];
/** Each monster is met `fights` times a batch in the same place, and wipes parties out at its own rate. */
const fake = (rates: Record<string, number>, fights = 1000) => (seed: number, campaigns: number): Promise<Batch> => {
  dice.seed(seed);
  const seen = tables();
  for (const n of names) {
    const v: Count = [fights, 0, 0, 0];
    for (let i = 0; i < fights; i++) if (dice.next() < (rates[n] ?? 0.02)) v[1]++;
    seen.monster.set(`3|0|2|2|4|${n}`, v);
  }
  return Promise.resolve({ campaigns, reached: Array.from({ length: 20 }, (_, l) => campaigns - l), seen });
};
/** Plays n batches, one an hour. */
const play = (n: number, run: (seed: number, campaigns: number) => Promise<Batch>, key = "a", log: string[] = []): Promise<Pile[]> => {
  let hour = 0;
  return night({ dir, key, hours: n, batch: 100, log: (s) => log.push(s), now: () => hour * 3_600_000, run: (seed, c) => { hour++; return run(seed, c); } });
};
const campaigns = (p: Pile[]) => p.reduce((n, x) => n + x.campaigns, 0);
const seeds: number[] = [];
const noted = (seed: number, c: number) => { seeds.push(seed); return fake({})(seed, c); };
const section = (md: string, title: string) => md.split("\n## ").find((s) => s.startsWith(title))!;

test("a second night adds to the first, with campaigns nobody has played yet", async () => {
  seeds.length = 0;
  await play(13, noted);
  const p = await play(12, noted);
  expect(campaigns(p)).toBe(2500);
  expect([...seeds].sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => 1 + 100 * i));
  expect(p.reduce((n, x) => n + x.seen.monster.get("3|0|2|2|4|Ogre")![0], 0)).toBe(25_000);
  expect(p.reduce((n, x) => n + x.reached[19]!, 0)).toBe(25 * 81);
});

test("a run cut off in the middle keeps every finished batch", async () => {
  let n = 0;
  const cut = (seed: number, c: number) => (++n > 7 ? new Promise<Batch>(() => {}) : fake({})(seed, c));
  void play(20, cut);
  while (n < 8) await new Promise((r) => setTimeout(r, 5));
  seeds.length = 0;
  const p = await play(1, noted);
  expect(seeds).toEqual([701]);
  expect(campaigns(p)).toBe(800);
});

test("a file cut short by a crash is set aside, and only that tenth starts again", async () => {
  await play(20, noted);
  writeFileSync(join(dir, "pile-3.json"), readFileSync(join(dir, "pile-3.json"), "utf8").slice(0, 200));
  seeds.length = 0;
  const p = await play(1, noted);
  expect(seeds).toEqual([301]);
  expect(campaigns(p)).toBe(1900);
  expect(readdirSync(dir).some((f) => f.startsWith("pile-3.json.broken"))).toBe(true);
});

test("results from other code or monsters are never mixed in, and are kept", async () => {
  await play(11, noted);
  const p = await play(1, noted, "b");
  expect(campaigns(p)).toBe(100);
  const old = readdirSync(dir).find((f) => f.startsWith("before-"))!;
  expect(existsSync(join(dir, old, "pile-0.json")) && existsSync(join(dir, old, "night.html"))).toBe(true);
});

test("a batch that fails is left out and named, and three in a row stop the night", async () => {
  const p = await play(12, (seed, c) => (seed === 201 ? Promise.reject(new Error("no")) : fake({})(seed, c)));
  expect(campaigns(p)).toBe(1100);
  expect(describeNight(p)).toContain("1 batches failed and are left out. They start at these seeds: 201.");
  const log: string[] = [];
  await play(50, () => Promise.reject(new Error("no")), "b", log);
  expect(log.filter((l) => l.includes("failed and is left out"))).toHaveLength(3);
});

test("only what holds up is listed, and the range holds the true figure", async () => {
  // The Harpy wipes out four times as many as the Ogre, and the rest are alike.
  const md = describeNight(await play(30, fake({ Harpy: 0.08 })));
  const bad = section(md, "Monsters that wipe out parties\n");
  expect(bad).toContain("Harpy");
  for (const n of names) if (n !== "Harpy") expect(bad).not.toContain(n);
  // Against all five, itself included: 0.08 to an average of 0.032 is x2.5.
  const [, low, high] = /x([\d.]+) to x([\d.]+)/.exec(bad)!;
  expect(Number(low)).toBeLessThanOrEqual(2.5);
  expect(Number(high)).toBeGreaterThanOrEqual(2.5);
  // The same thing seen a few times only is not certain.
  const few = describeNight(await play(10, fake({ Harpy: 0.08 }, 12), "b"));
  expect(section(few, "Monsters that wipe out parties\n")).toContain("None.");
  expect(page(md)).toContain("<td>Harpy</td>");
  expect(describeNight(await play(PILES - 1, fake({}), "c"))).toContain("Too few");
});

test("the four monsters are back at the manual's DL, and Drow Priestesses come alone or lead", () => {
  const dl = (n: string) => MONSTERS.find((m) => m.name === n)!.dl;
  expect(["Drow Priestess", "Cult Leader", "Cult Fanatic", "Druid"].map(dl)).toEqual([8, 8, 3, 6]);
  expect(groups.solo).toContain("Drow Priestess");
});
