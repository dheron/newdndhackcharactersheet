// Compares the numbers in simulator/src/abilities.ts with David's Monster Manual, which stays in its private repository.
// Usage: node simulator/tools/check-abilities.mjs path/to/monster-manual.md
// For each modelled ability it lists saves, save penalties and dice that are in one place and not in the other.
import { readFileSync } from "node:fs";
import { runnerImport } from "vite";

const { module: { KITS } } = await runnerImport(new URL("../src/abilities.ts", import.meta.url).pathname);
const text = readFileSync(process.argv[2], "utf8").replace(/\r/g, "").replace(/−/g, "-");
const KIND = { death: "DEATH", petri: "PETRI", blast: "BLAST", spell: "SPELL", item: "ITEM", STR: "STR" };
let differences = 0;
let checked = 0;
for (const block of text.split(/\n### /).slice(1)) {
  const kit = KITS[block.slice(0, block.indexOf("\n")).trim()];
  if (!kit) continue;
  const name = block.slice(0, block.indexOf("\n")).trim();
  const entries = [...block.matchAll(/^\*\*([^*]+?):?\*\*:?(.*(?:\n(?!\*\*|#|\*[A-Z]|---).*)*)/gm)].map((m) => [m[1].replace(/ \(.*/, "").trim(), `${m[1]} ${m[2]}`]);
  for (const [ability, part] of Object.entries(kit)) {
    if (Object.keys(part).length === 0) continue;
    const at = entries.findIndex(([k]) => k === ability);
    if (at < 0) {
      console.log(`${name} / ${ability}: no such entry`);
      differences++;
      continue;
    }
    let body = entries[at][1];
    if (ability === "Legendary Actions") body = entries.slice(at).map((x) => x[1]).join("\n");
    checked++;
    const mine = { dice: new Set(), saves: new Set(), mods: new Set() };
    const walk = (x) => {
      if (Array.isArray(x)) {
        if (x.length === 4 && typeof x[0] === "number" && typeof x[3] === "string") {
          if (x[0]) mine.dice.add(`${x[0]}d${x[1]}${x[2] ? `+${x[2]}` : ""}`);
          return;
        }
        x.forEach(walk);
      } else if (x && typeof x === "object") {
        if (x.save) mine.saves.add(KIND[x.save]);
        if (x.repeat) mine.saves.add(KIND[x.repeat]);
        if (x.escape || x.prone) mine.saves.add("STR");
        if (x.mod) mine.mods.add(x.mod);
        if (Array.isArray(x.rounds)) mine.dice.add(`${x.rounds[0]}d${x.rounds[1]}`);
        Object.entries(x).forEach(([k, v]) => k !== "rounds" && walk(v));
      }
    };
    walk(part);
    const theirs = {
      dice: new Set([...body.matchAll(/(\d+d\d+)(?:\s*([+-])\s*(\d+))?/g)].map((m) => m[1] + (m[2] ? m[2] + m[3] : ""))),
      saves: new Set([...body.matchAll(/\b(DEATH|PETRI|BLAST|SPELL|ITEM|STR)\b/g)].map((m) => m[1])),
      mods: new Set([...body.matchAll(/(?:save|check)s?[^.]*? at (-\d)|targets (-\d)/g)].map((m) => Number(m[1] ?? m[2]))),
    };
    const out = [];
    for (const k of ["dice", "saves", "mods"]) {
      const a = [...mine[k]].filter((x) => !theirs[k].has(x));
      const b = [...theirs[k]].filter((x) => !mine[k].has(x));
      if (a.length) out.push(`only here: ${a.join(", ")}`);
      if (b.length) out.push(`only in the manual: ${b.join(", ")}`);
    }
    if (out.length) {
      differences++;
      console.log(`${name} / ${ability}: ${out.join("; ")}`);
    }
  }
}
console.log(`${checked} abilities checked, ${differences} with a difference to look at.`);
