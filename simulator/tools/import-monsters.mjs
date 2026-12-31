// Turns the finished Monster Manual (Markdown) into numbers the simulator can use.
// Usage: node simulator/tools/import-monsters.mjs <path to monster-manual.md>
// Only names, numbers and ability names are kept. Ability text stays in the manual.
import { readFileSync, writeFileSync } from "node:fs";

const path = process.argv[2];
if (!path) throw new Error("Give the path to monster-manual.md");
const text = readFileSync(path, "utf8").replaceAll("\u2212", "-");
const num = (s) => Number(String(s).replaceAll(",", ""));
const DAMAGE = ["acid", "cold", "fire", "lightning", "poison", "force", "psychic", "necrotic", "radiant", "bludgeoning", "piercing", "slashing"];
const CONDITIONS = ["charm", "fear", "paralysis", "stunned", "sleep", "blinded", "prone", "restrained", "petrified", "polymorph", "maze", "poisoned"];
const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
const DL = { "1/4": 0.25, "1/2": 0.5 };

// Attack lines the pattern cannot say on its own. Each is listed in the report.
const SPECIAL = {
  Piercer: { note: "One drop, counted as a 10 ft fall (1d6): the block gives no height" },
};

function parseDamage(s) {
  // "2d8+9 piercing plus 2d6 poison" -> dice pairs and a flat bonus. other: the dice that are not weapon damage, by place.
  const dice = [];
  const other = {};
  let flat = 0;
  for (const part of s.split(" plus ")) {
    const m = /^[\dd+\-]+/.exec(part.trim());
    if (!m) continue;
    const kind = DAMAGE.slice(0, 9).find((d) => part.includes(d));
    for (const term of m[0].match(/[+-]?[^+-]+/g)) {
      const d = /^\+?(\d+)d(\d+)$/.exec(term);
      if (d) {
        if (kind) other[dice.length] = kind;
        dice.push([Number(d[1]), Number(d[2])]);
      }
      else flat += Number(term);
    }
  }
  if (!dice.length && !flat) throw new Error(`No damage in "${s}"`);
  return { dice, flat, ...(Object.keys(other).length ? { other } : {}) };
}

function parseAttack(s, name) {
  let t = s.trim().replace(/,$/, "");
  if (name === "Hydra") t = t.replace("1 bite per head", "9 bite");
  if (name === "Piercer") t = t.replace(/1d6 per 10 ft\. fallen, max 6d6/, "1d6");
  // Legendary Knight and Champion: modelled as "Above half HP" in abilities.ts.
  t = t.replace(/ plus \d+d\d+ \w+ while it has more than half its HP/, "");
  const m = /^(\d+) (.+?) ([+-]\d+) (.+)$/.exec(t);
  if (!m) throw new Error(`${name}: cannot read attack "${s}"`);
  const ranged = /\d+\/\d+ ft\./.test(m[2]) || /\(\d+ ft\.\)/.test(m[2]) || /range \d+ ft\./.test(m[4]);
  const thrownOrMelee = m[2].includes("melee/thrown");
  return { count: Number(m[1]), name: m[2].replace(/ \(.*\)/, ""), hit: Number(m[3]), ranged: ranged && !thrownOrMelee, ...parseDamage(m[4]) };
}

const monsters = [];
for (const block of text.split(/\n### /).slice(1)) {
  const head = /^\*\*(.+?)\*\* \((.+?)\)\s*$/m.exec(block);
  if (!head) throw new Error(`No name line in ${block.slice(0, 60)}`);
  const name = head[1];
  const r = /^(\w+).*?, DL ([\d/]+), ([\d,]+) XP, ([\d,]+) gp$/.exec(head[2]);
  if (!r) throw new Error(`${name}: cannot read "${head[2]}"`);
  const def = /\*\*AC\*\* (\d+).*?\*\*HP\*\* ([\d,]+)/.exec(block);
  if (!def) throw new Error(`${name}: no AC or HP`);
  // How it gets about, and whether it is evil: for Wild Shape and the Paladin's aura.
  const speed = /\*\*Speed\*\* (.*)/.exec(block)[1];
  const moves = { walk: Number(/^(\d+) ft/.exec(speed)?.[1] ?? 0), ...(/swim/.test(speed) ? { swim: true } : {}), ...(/fly/.test(speed) ? { fly: true } : {}), ...(/Evil/.test(head[2]) ? { evil: true } : {}) };
  const lines = block.split("\n").map((l) => l.trim());
  const atkAt = lines.findIndex((l) => l.startsWith("**Atk**"));
  const atk = lines[atkAt].replace("**Atk** ", "");
  const options = atk === "none" ? [] : atk.split(/,? or (?=\d+ [a-z])/).map((o) => o.split(/(?:,| and) (?=\d+ [a-z])/).map((a) => parseAttack(a, name)));
  // "One of its attacks can be a bite, +3 2d4 piercing."
  const bite = /\*\*Bite:\*\* One of its attacks can be a bite, ([+-]\d+ .+?)\./.exec(block);
  if (bite) options.unshift([{ ...options[0][0], count: options[0][0].count - 1 }, parseAttack(`1 bite ${bite[1]}`, name)]);
  const italic = lines.slice(atkAt + 1).find((l) => /^\*[^*]/.test(l)) ?? "";
  const defences = [...italic.replaceAll("*", "").matchAll(/(Resist|Immune|Vulnerable) ([^;]+)/g)].map((m) => m[0].trim());
  const abilities = lines.slice(atkAt + 1).map((l) => /^\*\*(.+?):?\*\*/.exec(l)?.[1].replace(/:$/, "")).filter(Boolean);
  const int = Number(/\*\*INT\*\* (\d+)/.exec(block)[1]);
  // Monsters described this way finish off a character they dropped (David).
  const finishes = /\b(Hungry|Ravenous|Bloodthirsty|Cruel)\b/.test(italic);
  const score = (s) => Number(new RegExp(`\\*\\*${s}\\*\\* (\\d+)`).exec(block)[1]);
  // Which weapons hurt it. immune and resist: any magic bonus below this one. blunt: only magical bludgeoning weapons.
  const guard = {};
  const below = (word) => (new RegExp(`${word} Mundane Weapons`).test(italic) ? 1 : Number(new RegExp(`${word} Below \\+(\\d) Weapons`).exec(italic)?.[1] ?? 0));
  if (below("Immune")) guard.immune = below("Immune");
  if (below("Resist")) guard.resist = below("Resist");
  if (/\*\*Blunt Magic Only:\*\*/.test(block)) guard.blunt = true;
  // The share of a silvered weapon's damage that gets through.
  if (/Silver Half/.test(italic)) guard.silver = 0.5;
  if (/except silver(ed)?\b/.test(italic)) guard.silver = 1;
  // Resist, Immune and Vulnerable against each kind of damage.
  const takes = {};
  let holdable = true;
  for (const [, word, list] of italic.replaceAll("*", "").matchAll(/(Resist|Immune|Vulnerable) ([^;]+?)(?=, (?:Resist|Immune|Vulnerable) |;|$)/g))
    for (const w of list.split(", ").map((x) => x.trim().toLowerCase())) {
      if (DAMAGE.includes(w)) takes[w] = { Resist: 0.5, Immune: 0, Vulnerable: 2 }[word];
      if (word === "Immune" && w === "restrained") holdable = false;
    }
  // Conditions it is immune to.
  const immune = [...new Set([...italic.replaceAll("*", "").matchAll(/Immune ([^;]+?)(?=, (?:Resist|Immune|Vulnerable) |;|$)/g)].flatMap((m) => m[1].split(", ")).map((w) => w.trim().toLowerCase()).map((w) => (w === "paralyzed" ? "paralysis" : w)).filter((w) => CONDITIONS.includes(w)))];
  // Finds its way without ordinary sight, so blurring, copies and invisibility do not fool it. Tremorsense only tells where someone is.
  const sees = /Truesight|Blindsight/.test(italic);
  const magic = {};
  const resist = /\*\*Magic Resistance:\*\* .*? \+(\d+) bonus/.exec(block);
  if (resist) magic.bonus = Number(resist[1]);
  if (/\*\*Limited Magic Immunity:\*\*.*6th level or lower/.test(block)) magic.immuneTo = 6;
  if (/\*\*Spell Immunity:\*\* Spells (don't affect|and other magical effects)/.test(block)) magic.immuneTo = 9;
  if (/\*\*Brass Collar:\*\*.*immune to spells of 3rd level or lower/.test(block)) magic.immuneTo = 3;
  const except = /\*\*Spell Immunity:\*\* Spells don't affect the wisp, except magic missile/.test(block);
  if (except) magic.except = "Magic Missile";
  if (/\*\*Avoidance:\*\*/.test(block)) magic.avoids = true;
  // "4d6": regains that much. "all": regains what it would have taken.
  for (const [, type, d] of block.matchAll(/\*\*(Lightning|Fire) Absorption:\*\*.*?regains (4d6|that many)/g)) (magic.absorbs ??= {})[type.toLowerCase()] = d === "4d6" ? "4d6" : "all";
  monsters.push({
    name, str: score("STR"), dex: score("DEX"), con: score("CON"), saves: { death: score("DEATH"), petri: score("PETRI"), blast: score("BLAST"), spell: score("SPELL"), item: score("ITEM") }, takes, ...(Object.keys(guard).length ? { guard } : {}), ...(holdable ? {} : { holdable }), ...(Object.keys(magic).length ? { magic } : {}), int, ...(finishes ? { finishes } : {}), type: r[1], size: SIZES.indexOf(/^\w+, (\w+)/.exec(head[2])[1]), wis: score("WIS"), ...(immune.length ? { immune } : {}), dl: DL[r[2]] ?? Number(r[2]), xp: num(r[3]), ac: Number(def[1]), hp: num(def[2]), ...moves, ...(sees ? { sees } : {}),
    options, ...(SPECIAL[name] ? { note: SPECIAL[name].note } : {}), defences, abilities,
  });
}
const seen = new Set();
for (const m of monsters) { if (seen.has(m.name)) throw new Error(`Twice: ${m.name}`); seen.add(m.name); }
const out = { source: "monster-manual.md, David's finished Monster Manual", note: "Generated by simulator/tools/import-monsters.mjs. Do not edit.", monsters };
writeFileSync(new URL("../data/monsters.json", import.meta.url), `{\n"source": ${JSON.stringify(out.source)},\n"note": ${JSON.stringify(out.note)},\n"monsters": [\n${monsters.map((m) => JSON.stringify(m)).join(",\n")}\n]}\n`);
console.log(`${monsters.length} monsters`);
