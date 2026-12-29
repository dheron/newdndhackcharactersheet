// The report: one self-contained HTML page.
import { writeFileSync } from "node:fs";
import type { Failure, Options } from "./campaign";
import { ABILITIES, HEX_NAMES, NOT_CAST, PARTLY, counted, covered } from "./abilities";
import { LINES } from "./builds";
import { ITEMS, RARITIES } from "./dungeon";
import { EXPECTED, GEAR_LEVEL } from "./campaign";
import { BASE_WANDS, DEVICES, EMPTY_MISC, MISC, MISC_TIERS, NOT_BUILT, POTIONS, STAFF, STAFFS, WANDS, type Device } from "./devices";
import { EMPTY_TIERS, GEAR, NO_PRICE, priceOf } from "./magic";
import { MONSTERS } from "./monsters";
import { COMBAT_SPELLS } from "./spellbook";
import { NOT_MODELLED, NOT_USED, NOT_YET, SPELLS, type Spell } from "./spells";
import { SETTINGS, STYLES } from "./settings";
import { CELLS, SIZES, Stats, add } from "./stats";

export interface ReportData {
  stats: Stats[]; levels: Stats; check: number; items: Stats; /** Parties that win every fight unhurt, for the loot tables. */ treasure: Stats; itemCheck: number; failures: Failure[];
  total: number; seed: number; seconds: number; cores: number; options: Options;
}

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const int = (n: number) => Math.round(n).toLocaleString("en-US");
const pct = (a: number, b: number, digits = 0) => (b === 0 ? "" : `${((100 * a) / b).toFixed(digits)}%`);
const per = (a: number, b: number, digits = 1) => (b === 0 ? "" : (a / b).toFixed(digits));
const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
const dlText = (dl: number) => (dl === 0.25 ? "1/4" : dl === 0.5 ? "1/2" : String(dl));
type Cell = string | number;
function table(head: string[], rows: Cell[][], left = 1): string {
  const cls = (i: number) => (i < left ? ' class="l"' : "");
  return `<div class="scroll"><table><thead><tr>${head.map((h, i) => `<th${cls(i)}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c, i) => `<td${cls(i)}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
const LEVELS = Array.from({ length: 19 }, (_, i) => i + 1);
/** Too few fights to say anything. */
const FEW = 50;

/** Reasons that leave nothing out of a fight. */
const HARMLESS = /^(moving about|modelled with|not in a fight|after the fight|surprise is|darkness|its statistics|needs sunlight|holding someone)/;

interface Outlier { name: string; dl: number; fights: number; wiped: number; expected: number; z: number; missing: number }
/** Each monster against others met in the same situation: dungeon level, kind of fight, and place on the worksheet row. */
export function outliers(s: Stats): Outlier[] {
  const out: Outlier[] = [];
  for (const m of MONSTERS) {
    const fights = s.mainFights[m.id]!;
    if (fights < FEW) continue;
    let expected = 0;
    let variance = 0;
    let compared = 0;
    for (let c = 0; c < CELLS; c++) {
      const n = s.monsterCell[m.id * CELLS + c]!;
      if (n === 0) continue;
      const p = s.cellWipes[c]! / s.cellFights[c]!;
      expected += n * p;
      variance += n * p * (1 - p);
      if (s.cellFights[c]! > n) compared += n;
    }
    // A DL with a single monster has nothing to be compared with.
    if (compared < fights / 2 || variance === 0) continue;
    out.push({ name: m.name, dl: m.dl, fights, wiped: s.mainWipes[m.id]! / fights, expected: expected / fights, z: (s.mainWipes[m.id]! - expected) / Math.sqrt(variance), missing: m.abilities.filter((a) => typeof covered(m.name, a) === "string" && !HARMLESS.test(covered(m.name, a) as string)).length });
  }
  return out.sort((a, b) => b.z - a.z);
}
const outlierRows = (list: Outlier[]) => list.map((o) => [o.name, dlText(o.dl), int(o.fights), pct(o.wiped, 1), pct(o.expected, 1), `${((100 * (o.wiped - o.expected))).toFixed(0)}`, o.missing]);
const OUTLIER_HEAD = ["Monster", "DL", "Fights", "Party wiped", "Others in its place", "Difference (points)", "Traits not modelled"];

export function buildReport(d: ReportData): string {
  const all = d.stats.reduce(add, new Stats());
  const shown = d.stats.map((s, i) => ({ s, name: STYLES[i]!.name })).filter((x) => x.s.campaigns > 0);
  const L = all.level;
  const fresh = d.check ? d.levels : all;
  const compare = add(add(new Stats(), all), d.levels);
  const ranked = outliers(compare);
  const parts: string[] = [];
  const h = (title: string, note = "") => parts.push(`<h2>${esc(title)}</h2>${note ? `<p>${esc(note)}</p>` : ""}`);

  const wipes = sum(L.wipes);
  const first = L.wipes.findIndex((_, i) => i > 0 && sum(L.wipes.slice(0, i + 1)) >= wipes / 2);
  parts.push(`<h1>Dungeon simulator</h1><p>${int(d.total)} campaigns, seeds ${d.seed} to ${d.seed + d.total - 1}, in ${d.seconds.toFixed(1)} seconds on ${d.cores} cores.${d.options.startLevel ? ` Every party started at level ${d.options.startLevel}.` : ""}</p>
<p class="key">${pct(all.finished, all.campaigns, 1)} of parties reached level 20. Half of the failures came by level ${first}.</p>
<p class="warn">Weapon attacks, spells of every kind, class abilities, and monsters' abilities and spells. Magic weapons and armour are in${d.options.noItems ? ", but turned off for this run" : ""}. What is left out is listed at the end.${d.options.noRetreat ? " Retreat is turned off." : ""} These are not balance findings.</p>`);

  h("How far parties get", "Share of parties that reached each level.");
  parts.push(table(["Level", ...shown.map((x) => x.name)], Array.from({ length: 20 }, (_, i) => i + 1).filter((l) => l === 1 || l === 20 || L.reached[l]! > 0).map((l) => [l, ...shown.map((x) => pct(x.s.level.reached[l]!, x.s.campaigns, 1))])));

  h("Losing a fight at full strength, at every level", d.check
    ? `Chance the whole party dies in a fight it starts at full hit points. ${int(d.check)} parties for each level played up from level 1, winning every fight on the way so that enough of them got there, and fought for real from then on (David). They have only the items and gold they found. Nobody died on the way, so they are somewhat better off than real survivors. Blank means fewer than ${FEW} fights.`
    : "Chance the whole party dies in a fight it starts at full hit points.");
  parts.push(table(["Dungeon level", "Single monster", "Group of 2 to 5", "Boss and minions"], LEVELS.filter((l) => sum(fresh.freshFights.slice(l * 3, l * 3 + 3)) > 0).map((l) => [l, ...[0, 1, 2].map((k) => (fresh.freshFights[l * 3 + k]! < FEW ? "" : pct(fresh.freshWipes[l * 3 + k]!, fresh.freshFights[l * 3 + k]!)))])));

  h("Level by level", "Per party that reached the level. A death includes the final wipe. Hit Dice and hit points on a short rest are for the whole party together.");
  parts.push(table(["Level", "Parties", "Rooms", "Average dungeon level", "Rooms after dropping back", "Days", "Fights in rooms", "Wandering", "Ran away", "Rounds per fight", "Short rests", "Hit Dice spent per short rest", "Hit points per short rest", "Long rests", "Deaths", "Ended here"],
    LEVELS.filter((l) => L.rooms[l]! > 0).map((l) => {
      const n = L.reached[l]!;
      const f = L.roomFights[l]! + L.wanderFights[l]!;
      return [l, int(n), per(L.rooms[l]!, n), per(L.depth[l]!, L.rooms[l]!), pct(L.shallow[l]!, L.rooms[l]!), per(L.hours[l]! / 24, n), per(L.roomFights[l]!, n), per(L.wanderFights[l]!, n), per(L.fled[l]!, n), per(L.rounds[l]!, f), per(L.shortRests[l]!, n), per(L.restDice[l]!, L.shortRests[l]!), per(L.restHp[l]!, L.shortRests[l]!), per(L.longRests[l]!, n), per(L.deaths[l]!, n), pct(L.wipes[l]!, n)];
    })));

  h("Saving the fallen");
  parts.push(`<p>Characters fell to 0 hit points ${int(all.fell)} times. In fights the party survived, ${int(all.fellDied)} characters died. ${int(all.finishedOff)} were finished off by a monster while down. The party ran from ${pct(sum(L.fled), sum(all.cellFights))} of its fights and left ${int(all.leftBehind)} living characters behind. The dead had ${int(all.gearKept + all.gearLost)} magic weapons and armour on them, and the party got ${pct(all.gearKept, all.gearKept + all.gearLost)} of those back.</p>`);
  parts.push(table(["Why the party ran", "Times", "Share"], ["The enemy looked too strong", "Someone was dead", "Below half hit points", "Someone down, and at least as many enemies as characters standing", "Nobody could hurt what was left"].map((w, i) => [w, int(all.ran[i]!), pct(all.ran[i]!, sum(all.ran))])));

  const fights = sum(all.cellFights);
  h("Surprise and Backstab");
  const thiefFights = LINES.reduce((t, b, i) => t + (b.classes.includes("Thief") ? all.build.fights[i]! : 0), 0);
  parts.push(`<p>The party surprised the monsters in ${pct(all.ambushFights, fights)} of fights and was surprised in ${pct(all.surprisedFights, fights)}. Thieves landed a Backstab in about 1 fight in ${all.backstabs ? Math.round(thiefFights / all.backstabs) : "0"}, for ${per(all.backstabDamage, all.backstabs)} damage on average.</p>`);

  h("Scouting", "Before every room with monsters, whoever has the best Dexterity check looks in first (David). Shares are of rooms with monsters.");
  parts.push(`<p>Before going into dangerous rooms, characters cast ${int(all.braced)} spells.</p>`);
  parts.push(table(["Party level", "Rooms scouted", "Scout unseen", "Room left alone", "Party crept up"], LEVELS.filter((l) => L.scouted[l]! > 0).map((l) => [l, int(L.scouted[l]!), pct(L.seen[l]!, L.scouted[l]!), pct(L.avoided[l]!, L.scouted[l]!), pct(L.crept[l]!, L.scouted[l]!)])));

  h("Potions and scrolls made in town", "Per party that reached the level. A party goes to town whenever someone levels up, and once a level when it has fewer than one good healing potion each (David). Days in town are not counted as days in the dungeon.");
  parts.push(table(["Level", "Trips to level up", "Trips for potions", "Days making things", "Gold spent", "Healing potions", "Protective potions", "Scrolls"], LEVELS.filter((l) => L.reached[l]! > 0).map((l) => { const n = L.reached[l]!; return [l, per(L.townLevel[l]!, n), per(L.townPotions[l]!, n), per(L.craftDays[l]!, n), int(L.craftSpend[l]! / n), per(L.madeHeals[l]!, n), per(L.madeShields[l]!, n), per(L.madeScrolls[l]!, n)]; })));

  h("Turn Undead", "Turned undead run away. They count as beaten, with full XP (David). Includes the level check.");
  const undead = MONSTERS.filter((m) => m.type === "Undead");
  const M = compare.monster;
  parts.push(table(["Who", "Attempts", "Worked"], ["Clerics", "Paladins", "With an Amulet Versus Undead"].map((w, i) => [w, int(compare.turnTries[i]!), pct(compare.turnWorked[i]!, compare.turnTries[i]!)])));
  parts.push(table(["Undead", "DL", "Met", "Faced a turning", "Turned", "Destroyed", "Share of all met"], undead.map((m) => [m.name, dlText(m.dl), int(M.count[m.id]!), int(M.prayedAt[m.id]!), int(M.turned[m.id]!), int(M.destroyed[m.id]!), pct(M.turned[m.id]! + M.destroyed[m.id]!, M.count[m.id]!)])));

  h("What failures share", "How often a fight wiped the party out, by how the fight began. This compares failures with fights that were won.");
  const rate = (label: string, f: number, w: number): Cell[] => [label, int(f), pct(w, f)];
  const size = Array.from({ length: SIZES - 1 }, (_, i) => i + 1).map((n) => [LEVELS.reduce((t, l) => t + all.sizeFights[l * SIZES + n]!, 0), LEVELS.reduce((t, l) => t + all.sizeWipes[l * SIZES + n]!, 0)] as const);
  parts.push(table(["", "Fights", "Party wiped"], [
    ...size.flatMap(([f, w], i) => (f ? [rate(`${i + 1} monster${i ? "s" : ""}`, f, w)] : [])),
    rate("Party surprised", all.surprisedFights, all.surprisedWipes),
    rate("Monsters surprised", all.ambushFights, all.ambushWipes),
    rate("Neither side surprised", fights - all.surprisedFights - all.ambushFights, wipes - all.surprisedWipes - all.ambushWipes),
    rate("Full hit points", all.hpFights[10]!, all.hpWipes[10]!),
    rate("50% to 99% of hit points", sum(all.hpFights.slice(5, 10)), sum(all.hpWipes.slice(5, 10))),
    rate("Below 50% of hit points", sum(all.hpFights.slice(0, 5)), sum(all.hpWipes.slice(0, 5))),
    ...[0, 1, 2, 3, 4].map((n) => rate(`${n} of 4 in the front line`, all.frontFights[n]!, all.frontWipes[n]!)),
  ]));

  h("Monsters that stand out", "Each monster (as the group or the boss) against other monsters in the same place on the worksheet's row, at the same dungeon level and in the same kind of fight. Includes the level check. The peer figure includes the monster itself. Traits not modelled counts abilities the simulator ignores, so a weak monster with many of them may not be weak.");
  parts.push(`<h3>Deadlier than its peers</h3>${table(OUTLIER_HEAD, outlierRows(ranked.slice(0, 15)))}<h3>Weaker than its peers</h3>${table(OUTLIER_HEAD, outlierRows(ranked.slice(-15).reverse()))}`);

  // Monsters' abilities and spells, from the campaigns and the level check.
  const T = compare.trick;
  const label = (i: number): [string, string, string] => {
    const a = ABILITIES[i];
    if (a) return [a.monster, dlText(MONSTERS.find((m) => m.name === a.monster)!.dl), a.name];
    return ["", "", SPELLS[i - ABILITIES.length]?.name ?? HEX_NAMES[i - ABILITIES.length - SPELLS.length]!];
  };
  const TRICK_HEAD = ["Used", "Failed the save", "Damage per use", "Fell per 100 uses", "Turns lost per 100 uses", "Turned to stone per 100 uses"];
  const trickCells = (i: number): Cell[] => { const n = T.uses[i]!; return [int(n), pct(T.failed[i]!, T.tries[i]!), per(T.damage[i]!, n), per(100 * T.downs[i]!, n), per(100 * T.turns[i]!, n, 0), T.stoned[i] ? per(100 * T.stoned[i]!, n) : ""]; };
  const known = ABILITIES.map((_, i) => i).filter((i) => T.uses[i]! >= FEW);
  const top = (score: (i: number) => number) => known.filter((i) => score(i) > 0).sort((x, y) => score(y) - score(x)).slice(0, 25).map((i) => [label(i)[2], label(i)[0], label(i)[1], ...trickCells(i)]);
  const ABILITY_HEAD = ["Ability", "Monster", "DL", ...TRICK_HEAD];
  h("Monster abilities", `Includes the level check. A use is one breath, one hit that carries an effect, or one turn next to an aura. Fell counts characters brought to 0 hit points by the ability itself. A turn is lost when a character can do nothing with it. Abilities used fewer than ${FEW} times are left out.`);
  parts.push(`<h3>What brings characters down</h3>${table(ABILITY_HEAD, top((i) => (T.downs[i]! + T.stoned[i]!) / T.uses[i]!), 2)}<h3>What costs the most turns</h3>${table(ABILITY_HEAD, top((i) => T.turns[i]! / T.uses[i]!), 2)}`);
  parts.push(`<p>${int(compare.stoned)} characters were turned to stone or lost their minds, and ${int(compare.stoneLost)} of them were never restored in a party that went on. ${int(compare.stoneCured)} were cured in town. ${int(compare.cursed)} were cursed, and ${int(compare.uncursed)} curses were lifted. Acid and rust destroyed ${int(compare.armourLost)} suits of armour.</p>`);
  const silent = ABILITIES.flatMap((a, i) => (T.uses[i] === 0 && counted(a.monster, a.name) && compare.monster.fights[MONSTERS.findIndex((m) => m.name === a.monster)]! >= FEW ? [`${a.monster}: ${a.name}`] : []));
  parts.push(`<p>Never used, because the monster always had something better to do: ${esc(silent.join(", "))}.</p>`);
  h("Monsters' spells", "Cast by monsters at characters. Turns lost and damage run over the whole fight. Lost when hurt is how often the monster failed its Constitution check.");
  parts.push(table(["Spell", ...TRICK_HEAD, "Lost when hurt"], T.uses.map((_, i) => i).filter((i) => i >= ABILITIES.length && T.uses[i]! + T.spoiled[i]! > 0).sort((x, y) => T.uses[y]! - T.uses[x]!).map((i) => [label(i)[2], ...trickCells(i), pct(T.spoiled[i]!, T.uses[i]! + T.spoiled[i]!)])));

  h("Base characters", "From the campaigns, not the level check. Damage includes spells. The multiclass combinations come after the single classes. Weapon and summoning spells and some class abilities are not in yet, so builds that lean on them look weak.");
  const b = all.build;
  parts.push(table(["Build", "Made", "Fights each", "Deaths per 100 fights", "Damage dealt per fight", "Damage taken per fight", "Kills per fight"],
    LINES.map((x, i) => [x.name, int(b.made[i]!), per(b.fights[i]!, b.made[i]!), per(100 * b.deaths[i]!, b.fights[i]!), per(b.damage[i]!, b.fights[i]!), per(b.taken[i]!, b.fights[i]!), per(b.kills[i]!, b.fights[i]!, 2)])));

  // Spells: the campaigns and the level check together, so high level spells have enough casts.
  const X = compare.spell;
  const casts = (i: number) => X.casts[i]!;
  const ths = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];
  const wide = (s: Spell) => s.area || s.picks > 1;
  const spellRows = (many: boolean) => SPELLS.flatMap((s, i) => {
    if (s.use !== "attack" || wide(s) !== many) return [];
    const n = casts(i);
    const peers = SPELLS.flatMap((p, j) => (p.use === "attack" && wide(p) === many && p.level === s.level && casts(j) >= FEW ? [X.damage[j]! / casts(j)] : [])).sort((a, b) => a - b);
    const mid = peers.length ? (peers[(peers.length - 1) >> 1]! + peers[peers.length >> 1]!) / 2 : 0;
    const each = n ? X.damage[i]! / n : 0;
    return [[s.name, ths[s.level]!, int(n), per(X.slots[i]!, n), per(X.damage[i]!, n), n >= FEW && peers.length > 2 ? `${(each / mid).toFixed(1)}x` : "", per(100 * X.kills[i]!, n, 0), pct(X.spoiled[i]!, n + X.spoiled[i]!), s.missing] as Cell[]];
  });
  const spellTable = (head: string[], rows: Cell[][]) => table(head, rows).replaceAll(/<td>([^<]*)<\/td><\/tr>/g, '<td class="l w">$1</td></tr>').replace(/<th>([^<]*)<\/th><\/tr>/, '<th class="l">$1</th></tr>');
  const HEAD = ["Spell", "Level", "Casts", "Average slot", "Damage per cast", "Against its level", "Kills per 100 casts", "Lost when hurt", "Not modelled"];
  h("Area damage spells", `Includes the level check. Damage per cast is what enemies actually lost, over the whole fight, including later turns. Against its level compares it with the middle area spell of the same level: 2.0x is twice as much. Lost when hurt is how often the caster failed the Constitution check. Fewer than ${FEW} casts are not compared.`);
  parts.push(spellTable(HEAD, spellRows(true)));
  h("Single target damage spells", "Casters prefer an area spell while two or more enemies stand, so these are often cast at the last enemy, which may have few hit points left. Compare them with each other, not with area spells.");
  parts.push(spellTable(HEAD, spellRows(false)));
  h("Healing spells", "In fights and between them.");
  parts.push(spellTable(["Spell", "Level", "Casts", "Average slot", "Hit points per cast", "Raised or cured", "Not modelled"], SPELLS.flatMap((s, i) => (s.use !== "heal" && s.use !== "rest" ? [] : [[s.name, ths[s.level]!, int(casts(i)), per(X.slots[i]!, casts(i)), s.revive || s.cure ? "" : per(X.healed[i]!, casts(i)), s.revive ? int(X.revived[i]!) : s.cure ? int(X.cured[i]!) : "", s.missing]]))));

  h("Control spells", `Includes the level check. Enemies affected, turns lost and turns hindered are per cast, over the whole fight. A hindered turn is one the enemy took with the spell on it: at disadvantage, slowed, easier to hit, or unable to reach anyone. Out for good is how often an enemy left the fight and did not come back. Damage is what dominated and confused enemies did to each other. Lost when hurt is how often the caster failed the Constitution check. The most turns lost come first. Grease only shows as enemies affected, since they stand up on their next turn, and Silence only stops monsters' spells.`);
  const ctl = SPELLS.map((s, i) => ({ s, i, n: casts(i) })).filter((x) => x.s.use === "control" && x.s.control && x.n > 0).sort((a, b) => X.turns[b.i]! / b.n - X.turns[a.i]! / a.n || b.n - a.n);
  parts.push(spellTable(["Spell", "Level", "Casts", "Resisted", "Enemies affected", "Turns lost", "Turns hindered", "Out for good per 100 casts", "Damage", "Lost when hurt", "Not modelled"], ctl.map(({ s, i, n }) => [
    s.name, ths[s.level]!, int(n), s.save && X.tries[i] ? pct(Math.max(0, X.tries[i]! - X.landed[i]!), X.tries[i]!) : "", per(X.landed[i]!, n), per(X.turns[i]!, n), per(X.hindered[i]!, n), X.removed[i] ? per(100 * X.removed[i]!, n, 0) : "", X.damage[i] ? per(X.damage[i]!, n) : "", pct(X.spoiled[i]!, n + X.spoiled[i]!), s.missing])));
  const id = (n: string) => SPELLS.findIndex((s) => s.name === n);
  const never = SPELLS.filter((s, i) => s.use === "control" && casts(i) === 0).map((s) => s.name);
  parts.push(`<p>Counterspell was cast ${int(casts(id("Counterspell")))} times and stopped ${pct(X.landed[id("Counterspell")]!, X.tries[id("Counterspell")]!)} of the spells. Dispel Magic freed ${int(X.cured[id("Dispel Magic")]!)} allies, and Calm Emotions was cast ${int(casts(id("Calm Emotions")))} times to end fear and charm. ${["Warding Wind", "Wall of Water", "Control Winds", "Antilife Shell"].map((n) => `${n}: ${int(casts(id(n)))}`).join(", ")} casts.${never.length ? ` Never cast: ${esc(never.join(", "))}.` : ""}</p>`);

  h("Protection spells", "Includes the level check. Helped counts attacks that would have hit without the spell, for those that raise AC, give disadvantage or make copies. For Shield it is hits and Magic Missiles stopped, for Stoneskin blows halved, for Death Ward deaths avoided, and for False Life hit points absorbed. Bless, Heroism, Aid, Prayer, Haste's extra attack and Greater Invisibility's advantage show up in the results, not here.");
  parts.push(spellTable(["Spell", "Level", "Casts", "Average slot", "Characters per cast", "Helped", "Helped per cast", "Damage", "Lost when hurt", "Not modelled"], SPELLS.flatMap((s, i) => (s.use !== "guard" ? [] : [[s.name, ths[s.level]!, int(casts(i)), per(X.slots[i]!, casts(i)), s.shelter!.who === "self" && s.shelter!.n === 1 ? 1 : per(X.enemies[i]!, casts(i)), X.landed[i] ? int(X.landed[i]!) : "", X.landed[i] ? per(X.landed[i]!, casts(i)) : "", X.damage[i] ? int(X.damage[i]!) : "", X.spoiled[i] ? pct(X.spoiled[i]!, casts(i) + X.spoiled[i]!) : "", s.missing]]))));

  h("Weapon spells", "Smites, marks and blessed weapons. Damage is what the spell adds, not the weapon's own. Includes the level check.");
  parts.push(spellTable(["Spell", "Level", "Casts", "Average slot", "Damage per cast", "Enemies who failed a save", "Lost when hurt", "Not modelled"], SPELLS.flatMap((s, i) => (s.use !== "weapon" && s.name !== "Absorb Elements" ? [] : [[s.name, ths[s.level]!, int(casts(i)), per(X.slots[i]!, casts(i)), per(X.damage[i]!, casts(i)), X.tries[i] ? pct(X.landed[i]!, X.tries[i]!) : "", X.spoiled[i] ? pct(X.spoiled[i]!, casts(i) + X.spoiled[i]!) : "", s.missing]]))));
  h("Summoning spells", "Damage and kills are what the creatures did. Damage taken is what they drew away from the party. Includes the level check.");
  parts.push(spellTable(["Spell", "Level", "Casts", "Average slot", "Creatures per cast", "Damage per cast", "Kills per 100 casts", "Damage taken per cast", "Not modelled"], SPELLS.flatMap((s, i) => (s.use !== "summon" ? [] : [[s.name, ths[s.level]!, int(casts(i)), per(X.slots[i]!, casts(i)), per(X.enemies[i]!, casts(i)), per(X.damage[i]!, casts(i)), per(100 * X.kills[i]!, casts(i), 0), per(X.landed[i]!, casts(i)), s.missing]]))));

  h("Class abilities", "Wild Shape, Bardic Inspiration, Aura of Protection and Divine Intervention. Includes the level check.");
  {
    const F = compare.form;
    const forms = MONSTERS.filter((m) => F.taken[m.id]! > 0).sort((a, b) => a.dl - b.dl || a.name.localeCompare(b.name));
    parts.push(`<p>Aura of Protection stopped ${int(compare.aura)} hits by evil or summoned monsters, and its +1 made ${int(compare.graced)} saves. Bards gave ${int(compare.sung)} dice of inspiration. Clerics of 10th level or more prayed ${int(compare.prayers)} times and were answered ${int(sum(compare.answered))} times: ${int(compare.answered[0]!)} raised a dead friend and ${int(compare.answered[1]!)} healed the party.</p>`);
    parts.push(table(["Inspiration used on", "Times", "Turned a failure into a success"], ["Attack rolls", "Saving throws", "Ability checks"].map((w, i) => [w, int(compare.sungUsed[i]!), pct(compare.sungWorked[i]!, compare.sungUsed[i]!)])));
    parts.push(table(["Wild Shape", "DL", "Times", "Rounds each", "Damage a round", "Kills per 100 times", "Hit points absorbed each time", "Beaten out of it"], forms.map((m) => [m.name, dlText(m.dl), int(F.taken[m.id]!), per(F.turns[m.id]!, F.taken[m.id]!), per(F.damage[m.id]!, F.turns[m.id]!), per(100 * F.kills[m.id]!, F.taken[m.id]!, 0), per(F.soaked[m.id]!, F.taken[m.id]!), pct(F.broken[m.id]!, F.taken[m.id]!)])));
  }

  h("Scrolls", "Each holds a random spell of a level from Loot and Magic Item Economy, from any class's list. Includes the level check.");
  parts.push(`<p>${int(compare.scrollsFound)} found, ${pct(compare.dullScrolls, compare.scrollsFound)} of them with a spell that does nothing in the simulator. ${int(sum(compare.scrollsRead))} were read. Wizards and Bards tried to copy ${int(compare.scrollsCopied + compare.copyFailed)} into their spellbooks and managed ${pct(compare.scrollsCopied, compare.scrollsCopied + compare.copyFailed)}. The rest were not used: nobody could read them, or the party died first.</p>`);
  parts.push(table(["Read most often", "Level", "Times"], SPELLS.map((s, i) => ({ s, n: compare.scrollsRead[i]! })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 25).map(({ s, n }) => [s.name, s.level, int(n)])));

  h("Miscellaneous magic items", "Found on the Misc lines of the loot tables, and worn by whoever's own attacks are worth least, or whoever they suit. Those with charges are used when that beats the character's own attack. Uses are counted for those and for a few others: catching a missile, softening a blow, calling an elemental to heel, throwing daggers. Item spells save against Magic Item and get no bonus from the wearer. Includes the level check.");
  {
    const H = compare.thing;
    const Y = compare.spell;
    const doing = (i: number) => [...DEVICES[i]!.powers, ...STAFF.flatMap((s) => (s.id === i ? s.powers : []))].map((p) => p.cast);
    const over = (i: number, f: (cast: number) => number) => doing(i).reduce((t, x) => t + f(x), 0);
    const head = ["Item", "Tier", "Found", "Fights with one", "Uses per 100 fights", "Damage per use", "Kills per 100 uses", "Enemy turns lost per use", "Not modelled"];
    const line = (x: Device) => {
      const n = H.uses[x.id]! || over(x.id, (k) => Y.casts[k]!);
      // Several items can cast the same thing, such as a breath that grows with level.
      const casts = over(x.id, (k) => Y.casts[k]!) || n;
      return [x.name, x.tier ?? "none", int(H.found[x.id]!), int(H.held[x.id]!), per(100 * n, H.held[x.id]!, 0), per(over(x.id, (k) => Y.damage[k]!), casts), per(100 * over(x.id, (k) => Y.kills[k]!), casts), per(over(x.id, (k) => Y.turns[k]!), casts), x.missing];
    };
    const own = DEVICES.filter((x) => !x.name.startsWith("Wand of ") && x.tier !== null);
    parts.push(spellTable(head, [...own, ...WANDS].map(line)));
    parts.push(`<h3>Wands of one spell</h3><p>From the lines "Wand - level 1 spell" to "level 5" of the sheet: ${int(sum(BASE_WANDS.map((x) => H.found[x.id]!)))} found that do something in a fight. Rarities are Claude's suggestion.</p>`);
    parts.push(spellTable(head, BASE_WANDS.filter((x) => H.held[x.id]! > 0).map(line)));
    parts.push(`<h3>Powers of races, and spells in weapons and armour</h3>`);
    parts.push(spellTable(["Power", "Fights with it", "Uses per 100 fights", "Damage per use", "Kills per 100 uses", "Enemy turns lost per use", "Not modelled"], DEVICES.filter((x) => x.tier === null && H.held[x.id]! > 0).map((x) => line(x)).map((x) => [x[0]!, ...x.slice(3)])));
    const O = compare.potion;
    parts.push(`<h3>Potions</h3><p>Each holds one spell for one creature. Drinking one, or giving one to someone who is down or cannot act, takes an action. Only spells that do something in a fight are used, so potions here are at their best. ${int(compare.dullPotions)} more were of level 5 or 8, where no such spell does anything in a fight.</p>`);
    parts.push(spellTable(["Potion", "Level", "Found", "Made", "Used", "Hit points per use", "Characters brought back up"], POTIONS.map((p) => [p.name, p.level, int(O.found[p.id]!), int(O.made[p.id]!), int(O.drunk[p.id]!), Y.healed[p.cast] ? per(Y.healed[p.cast]!, O.drunk[p.id]!) : "", O.woke[p.id] ? int(O.woke[p.id]!) : ""])));
    const built = (n: string) => DEVICES.some((x) => x.name === n) || STAFFS.includes(n);
    parts.push(`<p>The sheet has nothing for these lines of the loot tables: ${EMPTY_MISC.join(", ")}. They came up ${int(compare.miscBlanks)} times. Most staffs have no rarity or price, so they cannot be found.</p>`);
    parts.push(`<p>Found, but do nothing yet: ${esc(MISC.map((n, i) => ({ n, i })).filter((x) => !built(x.n) && compare.misc[x.i]! > 0).map((x) => `${x.n} (${MISC_TIERS[x.i]}, ${int(compare.misc[x.i]!)}${NOT_BUILT[x.n] ? `: ${NOT_BUILT[x.n]}` : ""})`).join("; "))}.</p>`);
  }

  h("Spells ready", `Half the picks follow the build's priority and half are random. ${COMBAT_SPELLS.length} spells count as combat spells, and ${SPELLS.length} of them can be cast so far. Includes the level check.`);
  const ready = COMBAT_SPELLS.map((s, i) => ({ s, n: compare.spellReady[i]! })).sort((x, y) => x.n - y.n);
  const few = ready.filter((x) => x.n < 200);
  parts.push(`<p>${int(ready.filter((x) => x.n > 0).length)} of ${COMBAT_SPELLS.length} were ready in at least one fight. ${few.length ? `Ready in fewer than 200 fights: ${esc(few.map((x) => `${x.s} (${x.n})`).join(", "))}.` : "Every one was ready in at least 200 fights."}</p>`);

  if (!d.options.noItems) {
    const G = all.gear;
    const K = d.items.gear;
    const middle = (x: number[]) => { const s = [...x].sort((p, q) => p - q); return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : 0; };
    if (d.itemCheck) {
      h("Magic weapons", `Each was tried in ${int(d.itemCheck)} fights by the party member it helped most, at the middle of its rarity's level band in your Loot and Magic Item Economy: ${RARITIES.map((r, i) => `${r} ${GEAR_LEVEL[i]}`).join(", ")}. Damage per turn is what enemies lost on each turn the weapon was used. Against its rarity compares that with the middle weapon of the same rarity. Useful to is the share of random characters with ordinary gear who would swap to it. The Dancing Sword and the Dagger of Throwing count only their own damage, which comes on top of the wielder's other weapon.`);
      const each = (i: number) => K.damage[i]! / Math.max(1, K.turns[i]!);
      const mids = RARITIES.map((_, r) => middle(GEAR.filter((g) => g.rarity === r && g.kind === "Weapon" && g.id >= 0 && !g.slays).map((g) => each(g.id))));
      parts.push(spellTable(["Weapon", "Tier", "Price (gp)", "Damage per turn", "Against its rarity", "Kills per 100 turns", "Special per 100 turns", "Useful to", "Not modelled"], GEAR.filter((g) => g.kind === "Weapon").map((g) => [g.name, g.tier, int(priceOf(g)), g.slays ? `${per(K.damage[g.id]!, K.turns[g.id]!)} once` : per(K.damage[g.id]!, K.turns[g.id]!), g.slays ? "" : `${(each(g.id) / mids[g.rarity]!).toFixed(1)}x`, g.slays ? "" : per(100 * K.kills[g.id]!, K.turns[g.id]!, 0), !g.slays && K.procs[g.id] ? per(100 * K.procs[g.id]!, K.turns[g.id]!) : "", pct(K.useful[g.id]!, K.tried[g.id]!), g.missing ?? ""])));
      h("Magic armour and shields", "Offered to random characters who already wear the best ordinary armour they can. Useful to is the share it would improve. AC gained is the average for them.");
      parts.push(spellTable(["Armour", "Tier", "Price (gp)", "Useful to", "AC gained", "Also", "Not modelled"], GEAR.filter((g) => g.kind === "Armour").map((g) => [g.name, g.tier, int(priceOf(g)), pct(K.useful[g.id]!, K.tried[g.id]!), per(K.ac[g.id]!, K.useful[g.id]!), [g.resistsOne && "halves one damage type", g.solid && "no critical hits", g.immune && "immune to fire", g.tough && "halves weapon damage", g.spellguard && "advantage against spells", g.elven && "Wizards, Bards and Thieves too", g.coat && "1d10 necrotic, 3 charges", g.handsFree && "leaves both hands free"].filter(Boolean).join(", "), g.missing ?? ""])));
    }
    parts.push(`<p>In the campaigns, parties found ${int(sum(G.found))} magic weapons and suits of armour. Another ${int(all.blanks)} rolls landed on lines with nothing in the sheet: ${esc(EMPTY_TIERS.join(", "))}. ${esc(NO_PRICE.join(", "))} have no rarity or price, so they are never found.</p>`);
  }

  if (!d.options.noItems) {
    const haul = (s: Stats, l: number): Cell[] => {
      const n = s.level.reached[l]!;
      const kind = (k: number) => [0, 2, 4].map((t) => s.haul[l * 6 + t + k]!).reduce((a, b) => a + b, 0) / n;
      const want = (k: number) => EXPECTED[l - 1]![k]! + EXPECTED[l - 1]![k + 2]! + EXPECTED[l - 1]![k + 4]!;
      return [l, int(n), ...[0, 1, 2, 3, 4, 5].map((i) => `${(s.haul[l * 6 + i]! / n).toFixed(1)} of ${EXPECTED[l - 1]![i]}`), `${kind(0).toFixed(1)} of ${want(0)}`, pct(s.haulWeapons[l]!, n), `${kind(1).toFixed(1)} of ${want(1)}`, pct(s.haulArmour[l]!, n), pct(s.haulAll[l]!, n)];
    };
    const HAUL = ["Reaching level", "Parties", "Weapon +1", "Armour +1", "Weapon +2", "Armour +2", "Weapon +3 or better", "Armour +3 or better", "All weapons", "Had enough", "All armour", "Had enough", "Met every column"];
    h("Magic weapons and armour against the baseline", "What a party had found in all when it first reached each level, against the baseline in your Loot and Magic Item Economy: found of expected. Items count by their own bonus, not by rarity, so a roll that lands on an empty line of the item sheet, or an item with no bonus, counts as nothing. Had enough is the share of parties with at least the expected number, whatever the bonus.");
    parts.push(table(HAUL, LEVELS.filter((l) => l > 2 && all.level.reached[l]! >= 20).map((l) => haul(all, l))));
    if (d.treasure.campaigns) {
      parts.push(`<h3>If nobody ever died</h3><p>${int(d.treasure.campaigns)} parties that win every fight unhurt, to test the loot tables by themselves up to level 20.</p>`);
      parts.push(table(HAUL, [...LEVELS, 20].filter((l, i, a) => l > 2 && a.indexOf(l) === i && d.treasure.level.reached[l]! > 0).map((l) => haul(d.treasure, l))));
    }
  }

  const stuck = MONSTERS.filter((m) => all.useless[m.id]! + d.levels.useless[m.id]! > 0).map((m) => ({ m, n: all.useless[m.id]! + d.levels.useless[m.id]!, f: all.monster.fights[m.id]! + d.levels.monster.fights[m.id]! })).sort((x, y) => y.n / y.f - x.n / x.f);
  h("Monsters the party could not hurt", "Fights with an enemy that nobody left standing had a weapon or an attack spell to hurt, so the party ran if it could (David). Includes the level check.");
  parts.push(table(["Monster", "DL", "Fights", "Could not be hurt"], stuck.slice(0, 15).map(({ m, n, f }) => [m.name, dlText(m.dl), int(f), pct(n, f)])));

  h("Gold and treasure", "Per party that reached the level. Gold earned is coins, gems and art. It can be spent only on ordinary armour, ordinary and silvered weapons, scrolls and potions made in town, and diamonds to raise the dead. Gold in hand is after the last long rest of the level, averaged over long rests.");
  parts.push(table(["Level", "Gold earned", "Suits of armour bought", "Spent on armour", "Spent on weapons", "Spent on raising the dead", "Gold in hand", "Magic items found", "Their value (gp)", "XP from monsters", "XP from treasure"],
    LEVELS.filter((l) => L.rooms[l]! > 0).map((l) => { const n = L.reached[l]!; return [l, int(L.coins[l]! / n), per(L.armourBought[l]!, n), int(L.armourSpend[l]! / n), int(L.weaponSpend[l]! / n), int(L.raiseSpend[l]! / n), L.longRests[l] ? int(L.unspent[l]! / L.longRests[l]!) : "", per(L.items[l]!, n), int(L.itemValue[l]! / n), int(L.monsterXp[l]! / n), int(L.treasureXp[l]! / n)]; })));
  parts.push(table(["Magic items found", "Number"], RARITIES.map((r, i) => [r, int(ITEMS.reduce((t, x) => t + (x.rarity === i ? all.itemsFound[x.id]! : 0), 0))])));

  h("Sample failures", "The campaigns that got furthest before failing. Replay any seed to read its full log. All failures are in failures.jsonl.");
  parts.push(table(["Seed", "Style", "Level", "Room", "Monsters", "Surprised", "Party (hit points when the fight began)"],
    [...d.failures].sort((x, y) => y.level - x.level || y.room - x.room).slice(0, 15).map((f) => [f.seed, f.style, f.level, f.room, `${f.monsters}${f.where === "wandering" ? " (wandering)" : ""}`, f.surprised ? "yes" : "no", f.party.map((c) => `${c.build} ${c.level} (${c.hp}/${c.maxHp})`).join(", ")]), 7));

  h("Not modelled yet");
  const reasons = new Map<string, Set<string>>();
  for (const m of MONSTERS) for (const a of m.abilities) {
    const why = covered(m.name, a);
    if (typeof why === "string") reasons.set(why, (reasons.get(why) ?? new Set()).add(a.replace(/ \(.*/, "")));
  }
  parts.push(`<ul>${Object.entries(NOT_USED).map(([s, why]) => `<li>${esc(s)}: ${esc(why)}.</li>`).join("\n")}
${[...new Set(Object.values(NOT_YET))].map((why) => `<li>Protection spells: ${esc(Object.keys(NOT_YET).filter((n) => NOT_YET[n] === why).join(", "))}: ${esc(why)}.</li>`).join("\n")}
${Object.entries(NOT_MODELLED).map(([s, why]) => `<li>${esc(s)}: ${esc(why)}.</li>`).join("\n")}
<li>Drow light sensitivity and Darkness, which do nothing without light or a map.</li>
${PARTLY.map((x) => `<li>${esc(x)}.</li>`).join("")}
${MONSTERS.filter((m) => m.note).map((m) => `<li>${esc(m.name)}: ${esc(m.note)}.</li>`).join("")}</ul>`);

  parts.push(`<h3>Monster abilities that are left out</h3><ul>${[...reasons].map(([why, names]) => `<li>${esc([...names].join(", "))}: ${esc(why)}.</li>`).join("")}</ul>
<h3>Spells on monsters' lists that they do not cast</h3><ul>${[...new Set(Object.values(NOT_CAST))].map((why) => `<li>${esc(Object.keys(NOT_CAST).filter((n) => NOT_CAST[n] === why).join(", "))}: ${esc(why)}.</li>`).join("")}</ul>`);

  h("Choices that are not in the docs");
  parts.push(`<ul>${d.options.noRetreat ? "<li>Nobody retreats.</li>" : `<li>The party runs once it is below ${100 * SETTINGS.retreatBelow}% of its total hit points or a character is dead (David). Everyone Disengages, so nobody is attacked on the way out (David). The party gets no XP or treasure from that fight, and is not chased.</li>
<li>Anyone held or restrained tries to get free first, and the party stays with them unless someone is down as well (David). The swallowed, banished and dominated are lost, and so is anyone still held when the party goes. Each standing character can carry one fallen ally, so the party cannot leave while more are down than standing. Anyone with free hands carries a body out. The other dead are left behind with their armour.</li>`}
<li>Each turn a caster heals an ally who is down or below ${100 * SETTINGS.healBelow}% of their hit points. Otherwise, if an enemy would survive the caster's best attack spell, it casts a control spell that can hold that enemy, bosses included (David): one that takes in several if two or more stand, or else one for a single target. If nothing needs controlling, or no control spell fits, it casts an area damage spell at two or more enemies, then a damage spell at one, then it attacks. An enemy would survive if the spell's average damage, with no save made, is less than the hit points it has left. Only one control spell is spent on an enemy at a time. It picks at random among the prepared spells that fit, and never casts at something the spell cannot hurt.</li>
<li>It uses its highest slot when the party is outnumbered or below half its hit points, and its lowest otherwise (David). A cautious caster keeps its last slot for healing.</li>
<li>Area spells hit the most dangerous enemy and one other for certain, and have a ${100 * SETTINGS.areaHits}% chance to hit each of the rest (David), whatever the size of the area. So do the areas of magic items and weapon spells.</li>
<li>Scouting: before every room with monsters, whoever has the best Dexterity check looks in (David). A Thief adds 4, as if Stealth were one of its two Experiences with Expertise, and a Wood Elf 2 for Woodland Stealth. Padded, Scale Mail, Brigandine, Halfplate and heavy armour give Disadvantage on this check, but not on the next one (David). A failure costs nothing.</li>
<li>A party that has seen the room leaves it alone if it would run from it on sight, and half the time if the monsters would do half of the party's hit points in two rounds (David). That is their attacks against the party's average AC, and the best breath or spell of each once. It gets no XP or treasure from that room.</li>
<li>Otherwise it tries an ambush: the character with the lowest Dexterity makes a check, and on a success the party surprises the monsters ${SETTINGS.ambushDie - 1} times in ${SETTINGS.ambushDie} (David). Before a dangerous fight everyone first casts one protection spell or drinks one protective potion (David): those against what the monsters do come first. Dangerous means as many monsters as characters, one at or above the Primary DL, or half of the party's hit points in two rounds.</li>
<li>Potions and scrolls are made in town, by the handbook's costs and days: up to ${SETTINGS.craftDays} workdays a visit, with half the party's gold (David). A healing potion for each character comes first, at the highest level that leaves days and gold for the others, then a protective potion for each, then scrolls (David). Healing potions too weak for a fight are not made: they must give back ${100 * SETTINGS.potionShows}% of an average character's hit points. Heal is brewed as soon as someone can. Materials that a spell uses up are paid for as well.</li>
<li>A caster who makes something works alone, on one thing at a time, and everyone has an alchemist's kit (David). Clerics, Druids, Paladins and Rangers can make anything on their list.</li>
<li>A monster in an area that stays in place has a 50% chance each turn to leave (David). It hurts at the start or the end of the turn, as the spell says. Once out, a monster stays out unless the caster moves the area.</li>
<li>Control spells last as long as the Spell Compendium says, a minute being 10 rounds. Conditions follow the handbook. Immunities come from each monster's defences. Sleep never works on undead or constructs (David).</li>
<li>The party leaves alone anyone asleep, spellbound, dominated or in a duel until every other enemy is beaten, and keeps its area spells off them.</li>
<li>An enemy out of the way for an hour or more, or turned to stone, counts as beaten and gives full XP. If every enemy is out of reach for a few minutes, the party waits.</li>
<li>Celestials, elementals and fiends count as creatures from another plane, for Banishment and Divine Word.</li>
<li>Suggestion needs a target with Intelligence 6 or more, and tells it to leave.</li>
<li>Monsters with Intelligence 6 or more use an action to shake a sleeping or spellbound friend awake. Those that know Counterspell and Dispel Magic use them.</li>
<li>Warding Wind, Wall of Water and Control Winds give every ranged weapon attack in the fight disadvantage, on both sides. They are cast only when more monsters than characters shoot.</li>
<li>A monster held by a spell spends its actions on checks to get free. One with Intelligence 6 or more also spends an action to put out a fire or wash off acid.</li>
<li>Touch spells reach the monsters' front line, even from the back. Heat Metal works on humanoids only. Call Lightning works underground.</li>
<li>The idea a player starts with is a combination ${100 * SETTINGS.multiclass}% of the time (David), and rolls for it. Among single classes, a Paladin is wanted ${SETTINGS.wanted.Paladin} times as often as most, a Barbarian ${SETTINGS.wanted.Barbarian} times, a Ranger ${SETTINGS.wanted.Ranger} and a Fighter ${SETTINGS.wanted.Fighter} (David chose the shares to aim for, not these numbers). For a Barbarian or Ranger that doubles with each point of racial bonus to a score the class needs, and halves with each point of penalty. When a Fighter and another class suit the scores as well, the Fighter is picked ${SETTINGS.turnFighter} times as often. Anyone else takes one only when two scores turn out ${SETTINGS.greatScore} or more (David). Combinations that few races allow are likelier for the races that do allow them, to even out the totals. The class is an idea that sets the order of the rolls, and the player checks after each roll whether it still holds (David). It holds while the class of the best score of STR, DEX, INT and WIS is among its classes (STR a Fighter, DEX a Thief or an archer, INT a Wizard, WIS a Cleric or Druid; a Paladin, Ranger or Bard answers to its weapon score), and every score it needs is ${SETTINGS.highScore} or more (David). If not, the player turns to a class or combination that the rolls so far suit. The weapon and the row follow the scores too.</li>
<li>Classes of opportunity (David): a Ranger needs WIS and DEX or STR, a Bard INT and DEX or STR, a Paladin STR, WIS and CHA ${SETTINGS.paladinCha} or more, and a Barbarian STR, CON and DEX ${SETTINGS.barbarianDex} or more. A Paladin is always taken when the scores allow it. Rangers, Paladins and Barbarians, alone or in a combination, are only open to players who wanted one of the three or a Fighter, and Bards to players who wanted a Bard or a Thief (David). A player of a simple class who happens to roll a second high score moves to one of these, or to a combination ${100 * SETTINGS.multiclassTurn}% of the time when the scores are great enough for both. STR and WIS as the two best scores, both ${SETTINGS.highScore} or more, make a Fighter/Cleric where the race allows it, not a melee Ranger (David). A Thief always needs DEX, and a Wizard of any combination stands in the back (David), with DEX to shoot or STR for a sword when an enemy gets through. If nothing reaches ${SETTINGS.highScore}, the best score decides the class.</li>
<li>Humans and Half-Elves put their two +1s on the second and third scores they roll.</li>
<li>A multiclass character takes its equipment from its best fighting class, and wears nothing that switches off an ability of another class. Its level, for the dungeon level, is that of its highest class. Extra attacks from two classes do not add up. A Hit Die heals its roll divided by the number of classes, as it does for hit points.</li>
<li>A Thief who is also a Wizard or Bard learns and prepares Invisibility early.</li>
<li>Every Wizard learns and prepares Shield, Mage Armor and Counterspell first (David), Druids and Rangers Barkskin, Clerics and Paladins Shield of Faith, and Bards Mirror Image.</li>
<li>Mage Armor, Barkskin, Aid, False Life, Stoneskin, Death Ward and Foresight are cast between fights and renewed when they run out, on whoever gains most, with a slot at most one level above the spell's own. AC spells do not add to Barkskin, which is a floor of 16.</li>
<li>A caster with Counterspell keeps a slot for it, as high as the enemy's best spell if it can, and saves its reaction for the worst spell announced that round (David).</li>
<li>Once monsters have seen a spell countered in a fight, those with INT 9 or more do something else while someone is ready to counter again (David).</li>
<li>Shield is cast only on a hit that it turns into a miss, or on Magic Missile. A slot above 1st level is used only below half hit points. It shares the one reaction a round with Counterspell. A Wizard keeps its last slot for them.</li>
<li>Other protection spells are cast in the fight, one for each caster, if an enemy would survive the caster's best attack spell, no control or area spell fits, it is the first two rounds (David), and the enemy is at or above the Primary DL or there are as many enemies as characters. They go on the front line first.</li>
<li>Wild Shape: changing shape takes no action, so the beast attacks in the same turn (David). A front line Druid takes a form at the start of a serious fight (see above for protection spells) or below half its hit points, before casting anything but healing. Others do so when they have no spell to cast. The form goes on to the next fight with the hit points it has left, for half its level in hours (David). The Druid turns back sooner to cast or be healed between fights, and at a rest. The highest DL is the Druid's level up to 5th, then 6 at 7th, 7 at 9th, 8 at 12th, 9 at 15th and 10 at 18th (David). It picks one of the three strongest beasts it is allowed, by hit points, AC and damage, as if it had seen them all. From 15th level (David) it would become an elemental if that were stronger by the same measure, but the beasts of that level always are. The measure does not count what an elemental is immune to. Beasts that cannot move on land and swarms are left out.</li>
<li>Until 3rd level a Druid takes no form larger than Medium: the class table says "larger forms" at 3rd, and nothing says how large before that.</li>
<li>A transformed Druid has the beast's hit points, AC, attacks, saving throws, Strength, Dexterity and Constitution, and none of its magic items. It fights in the front line, cannot use items or turn undead, and returns to its own form after the fight. Spells already running go on.</li>
<li>Bardic Inspiration: each turn of a serious fight the Bard gives a die, which takes no action (David), to the ally who hits hardest and has none. The ally uses it on the first attack, save or check that fails by no more than the die can add, so it knows how close it was.</li>
<li>Aura of Protection covers the front line. Melee attacks on the front line by evil or summoned monsters count as made inside it. The whole party counts as good (David). Two Paladins' auras do not add up. It works while the Paladin is above 0 hit points.</li>
<li>Divine Intervention: the DM decides what the deity does, so this is a placeholder. A Cleric asks after a fight, once between long rests, if a friend is dead or someone needs a rest. The deity raises the dead friend as Resurrection does, or restores everyone's hit points.</li>
<li>A scroll is read by a character with a level in a class that has the spell on its list, or by a Thief of 10th level. The spell level does not matter, and a scroll has no potency (Player's Handbook v3). Attack rolls use the reader's own bonus. It needs no materials and cannot be spoiled by damage (David). Reactions cannot be cast from a scroll. Attack, control and protection scrolls are kept for serious fights.</li>
<li>Wizards and Bards copy scrolls of spells they lack at the next long rest, by the handbook's rule, for ${SETTINGS.copyCost} gp a level and an Intelligence check. The hours it takes are not counted. Healing scrolls that someone can read are not copied.</li>
<li>Turn Undead takes an action, once a fight, when it has at least a ${100 * SETTINGS.turnWorth}% chance on something. The enemies with the lowest DL go first. Turned undead run away for good and count as beaten, with full XP (David). While a Ghoul King stands, ghouls count as DL 5 (Monster Manual).</li>
<li>Using a magic item is an action, and so is drinking a potion or giving one (David). Items take effect at once, spells that take a minute included. Item spells save against Magic Item, except where the save is Death, and get nothing from the wearer. An item in the sheet that names no attack bonus uses the wearer's own.</li>
<li>A character uses one item in each place on the body, and two rings (David). A save avoids all the damage of a Ring of the Ram, and a Horn of Blasting does force damage and has a 20% chance to be destroyed each time it is used (David). Charges come back at a long rest.</li>
<li>A potion holds a random spell that helps one creature, of a level from Loot and Magic Item Economy, and only spells that do something in a fight are picked. Anyone in the party can reach any potion. Characters drink healing below ${100 * SETTINGS.drinkBelow}% of their hit points, and one protective potion in the first two rounds of a serious fight.</li>
<li>Between fights, wands and Lay on Hands come first. Then anyone below half hit points gets healing spells and scrolls, and after that potions; each healer keeps half its slots for the fight (David). Hit Dice come last. A cautious party takes a long rest once half its spell slots are gone.</li>
<li>The party pays for diamonds that are used up, except when it reads a scroll. Components that are not used up are ignored.</li>
<li>A long rest restores all hit points, half the Hit Dice and all spell slots (David). On a short rest each character spends Hit Dice until they are nearly full or have none left.</li>
<li>The wisest free ally tries to stabilise each dying character before attacking: at once in a cautious party, after one failed check in a reckless one.</li>
<li>Monsters fight to the death.</li>
<li>A monster's area hits two characters at random (David). Auras of 30 feet or more reach everyone, and smaller ones reach the front line.</li>
<li>Monsters use abilities with a recharge or a daily limit as soon as they can do something. An ability they can use every turn is picked at random against their attacks, by how much it is worth.</li>
<li>Monsters cast from their highest slot down, picking at random among spells that would do something. They announce and can lose a spell to a Constitution check, like characters. Legendary actions come after the party's turn, picked at random.</li>
<li>Areas of a monster's spell that stay in place hurt once: characters step out.</li>
<li>Getting out of a hold takes an action and a Strength check (David). A character who is held and nothing more goes on fighting instead.</li>
<li>Constrictor Snake, Giant Constrictor Snake and Water Elemental ask for a "STR save", which does not exist. They use a Strength check.</li>
<li>Characters look away from a gaze, which gives disadvantage on their attacks and the monster advantage. The surprised cannot.</li>
<li>An ally uses its action to shake someone awake. Someone charmed by a Harpy's song makes a new save with advantage when shaken (David).</li>
<li>The party runs, and always gets away (David): on sight from 3 or more monsters at or above the dungeon level, or 4 or more at or above the Primary DL; when it is below half its hit points; when someone is dead; or when someone is down and at least as many enemies as characters are standing.</li>
<li>When the party runs, each character who can walk carries one who cannot. Anyone over that is left behind and dies (David).</li>
<li>The party always saves someone turned to stone, even when it runs (David). Greater Restoration (100 gp) brings them back at once or at the next long rest. If nobody can cast it, a cure in town costs ${SETTINGS.stoneCure} gp (David). A party that cannot pay replaces them.</li>
<li>Only Wizards and Bards have spellbooks. Everyone else can prepare any spell on the class list at a long rest (David): the simulator does this for Greater Restoration, Raise Dead and Resurrection when a friend needs one, in place of the last spell it chose, until the next long rest.</li>
<li>Hit point maximum and Strength lost come back with any rest, unless a mummy's curse or an otyugh's disease keeps them down. A character with Remove Curse on their class list and a slot for it lifts a curse at a long rest.</li>
<li>Strength tables start at 3, so a drained score of 1 or 2 counts as 3.</li>
<li>A corroded weapon is replaced after the fight for free. Destroyed armour is bought again at the normal price.</li>
<li>Monsters that are called up, or split off from an ooze, give no XP.</li>
<li>Room around one character (David): ${SETTINGS.room[2]} monsters up to Medium, ${SETTINGS.room[3]} Large, or ${SETTINGS.room[4]} Huge or Gargantuan. Mixed sizes share it. With no room left at the front line they go for the back line, with a ${100 * SETTINGS.slipHit}% chance of an opportunity attack from the front line. With no room anywhere they use a ranged attack or lose the turn. Each character makes one opportunity attack a round, with its reaction.</li>
<li>Charging and pouncing only happens in a monster's first turn, and only if the party has not had a turn yet (David). Monsters that dive can fly off and dive again every round, but whoever is in melee with them gets an opportunity attack, unless the monster has Flyby (David).</li>
<li>The party attacks an enemy in reach that a normal hit will kill. If there is none, it attacks the one that deals the most damage (David).</li>
<li>Monsters choose by Intelligence (David). 1 or 2: the nearest. 3 to 5: whoever hurt them last. 6 to 8: the lowest AC. 9 or more: casters, then the most wounded.</li>
<li>When more characters than monsters are standing, the party picks who takes the melee attacks (David): the front line character who can last longest.</li>
<li>Hungry, Ravenous, Bloodthirsty and Cruel monsters finish off a character they dropped (David).</li>
<li>Surprise is checked for only with wandering monsters, never in a room (David). One d6: on a 1 the monsters are surprised, on a 6 the party is (David). The side that surprises the other gets a bonus round before initiative counts. Backstab works in the party's bonus round, on a blinded enemy, and for a Thief the enemy cannot see (David).</li>
<li>Invisibility goes on whoever can Backstab, before a fight, with a slot of its own level, and ends with the first attack or spell. Truesight and Blindsight see through it and through Blur, Mirror Image and the rest. That is their usual meaning: no doc defines them.</li>
<li>Wands: the rarities are Claude's suggestion (simulator/data/wands.json). Anyone with the spell on their class list can use a wand, able to cast it or not, and so can a Thief from level 10 (David). Each carries up to ${SETTINGS.wands}. A wand of one spell holds a spell from David's list (Valid Wand Spells), found more often the more stars it has there: each star adds as much as the first chance (David). It needs no materials. Many spells do nothing in a fight, so many wands do nothing here. A caster uses a wand in place of a slot when its spell is at least as high.</li>
<li>A manual or tome is read at once by whoever gains most from it (David: ignore the six weeks), and works once.</li>
<li>A Dragonborn's breath does half damage on a successful save: the handbook does not say.</li>
<li>A character in reach of the enemy and below ${100 * SETTINGS.dodgeBelow}% of its hit points Dodges when the others do more harm. One whose own attacks do next to nothing Helps an ally instead. Ready is not used: there is nothing to wait for without a map.</li>
<li>A party with ${SETTINGS.trapGold} times the price in gold sets Glyph of Warding and Symbol around its camp with slots it has left. They go off under the first monsters that attack it.</li>
<li>A Paladin's steed fights beside it as a creature of its own, comes back to full hit points with a long rest, and stays until it falls.</li>
<li>Beasts, a Druid's or a spell's, use the abilities the Monster Manual gives them: knockdowns, charges, holds, trampling, pack tactics, and webs or whirlwinds once.</li>
<li>Up to half of a group shoots from the back if its ranged attack is at least as good.</li>
<li>Exploring a room takes ${Math.round(60 * SETTINGS.hoursPerRoom)} minutes.</li>
<li>A party long rests when it can level up, when someone has died, or when it is hurt and out of Hit Dice.</li>
<li>Artifacts do not drop from rows below ${SETTINGS.artifactsFrom}, and the line that sends a roll to the next rarity works once for each item (David, not in the sheet yet). The artifacts taken out of a row become Legendary.</li>
<li>The dungeon level is that of the lowest level character, up to 19 (David). A party that runs ${SETTINGS.fleesBeforeDropping} times between two long rests drops back one dungeon level, and never more than one. It returns after its next long rest, unless it has run again at the shallower level. A party that runs and is short of a character goes to town (David): no wandering monsters, no waiting, everything restored, and a new character joins. David asked for the drop; the numbers are an assumption. The party's level in these tables is its average, rounded down. The campaign is won when that average reaches 20.</li>
<li>Magic items go to whoever gains most from them, by average damage against a typical AC or by AC. The party keeps the rest. The party recovers the magic items of the dead, even when it runs, and shares them out at once (David). They are lost only with someone who was swallowed or sent away. If someone can raise the dead, a body the party has keeps its items until the next long rest.</li>
<li>Where the sheet leaves the weapon or armour open, such as Martial Weapon +2, it is picked at random. "Sword" means any sword, rapier or scimitar.</li>
<li>Weapon +1 with conditional +3 and the Arrow of Slaying work against one monster type, picked at random. A Dragon Slayer's double damage is against one colour, picked at random.</li>
<li>A character whose weapon does no bludgeoning damage buys an ordinary blunt one the class can use (David), as soon as there is gold. Characters use whichever weapon hurts the enemy most, and changing weapon takes no time.</li>
<li>From level ${SETTINGS.silverFrom}, once armour is bought, fighting characters buy a silvered copy of their melee weapon for 50 gp plus twice its price (David). "Silver Half" means it does half damage to a monster that is immune to it otherwise.</li>
<li>The party runs from a fight when there is an enemy left that nobody standing has a weapon or spell to hurt (David), even if others can still be hurt.</li>
<li>Hurled weapons do double damage only when no enemy is next to the thrower. A Dagger of Throwing is thrown once, at the start of the fight.</li>
<li>A Dancing Sword adds one attack each turn while its owner fights with another weapon. A Defender's bonus goes to AC while its owner is below half hit points.</li>
<li>A Vorpal Sword cannot behead oozes, plants, elementals, swarms, hydras, beholders and will-o'-wisps.</li>
<li>Monsters save against magic items with their ITEM save, or DEATH where the item says so.</li>
<li>From level 10 a Thief can use any magic weapon or armour (Use Magic Device).</li>
<li>Any monster of the right DL can appear, including horses and other animals.</li></ul>`);

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Dungeon simulator report</title><style>
:root{color-scheme:light dark;--fg:#1c1c1c;--bg:#fff;--line:#d5d5d5;--soft:#f3f3f3;--mute:#555}
@media(prefers-color-scheme:dark){:root{--fg:#e8e8e8;--bg:#161616;--line:#3a3a3a;--soft:#222;--mute:#aaa}}
body{font:16px/1.5 system-ui,sans-serif;color:var(--fg);background:var(--bg);max-width:60rem;margin:0 auto;padding:1.5rem 1rem 4rem}
h1{font-size:1.7rem;margin:0}h2{font-size:1.25rem;margin:2.5rem 0 .25rem}h3{font-size:1rem;margin:1.25rem 0 .25rem}
p{margin:.25rem 0 .75rem;max-width:44rem}h2+p{color:var(--mute)}.key{font-size:1.15rem;font-weight:600}.warn{border-left:4px solid var(--fg);padding-left:.75rem}
.scroll{overflow-x:auto;margin:.5rem 0 1rem}table{border-collapse:collapse;font-size:.9rem;font-variant-numeric:tabular-nums}
th,td{padding:.3rem .7rem;border-bottom:1px solid var(--line);text-align:right;vertical-align:top}th{background:var(--soft);font-weight:600;vertical-align:bottom}.l{text-align:left}
.w{min-width:12rem}li{margin:.3rem 0;max-width:44rem}</style></head><body>${parts.join("\n")}</body></html>\n`;
}
export function writeReport(path: string, d: ReportData): void {
  writeFileSync(path, buildReport(d));
}
