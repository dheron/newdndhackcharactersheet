// Magic weapons and armour, from the Weapons and Armour tabs of David's Magic Items sheet.
// Rarity, price tier and numbers are the sheet's. Where the Description column is filled in, it wins over the Claude Description column.
import { LASTING, STAFF, STONESKIN, SUNBEAM, build, weaponSpell, type Device, type Thing } from "./devices";
import tables from "../data/tables.json";
import { classAllowsWeapon, isRangedWeapon } from "../../src/engine/equipment";
import { armour, weapons, type ClassName } from "../../src/rules";
import { RARITIES } from "./dungeon";
import { MONSTERS } from "./monsters";
import { cumulative, type Dice } from "./rng";
import type { Damage } from "./spells";

type Rolled = readonly [n: number, s: number, type: Damage];
export interface Gear {
  id: number;
  /** As written in the sheet. */
  name: string;
  /** Rarity and letter, such as "Rare B". */
  tier: string;
  rarity: number;
  kind: "Weapon" | "Armour";
  /** What it can be made as. One is picked at random where the sheet leaves it open. */
  bases: string[];
  plus: number;
  /** Counts as this bonus against monsters that ignore weaker weapons, if not its own. */
  pierces?: number;
  /** The bonus goes on the attack roll only. */
  hitOnly?: boolean;
  /** Extra damage on every hit, or only against some types of monster. only: these. not: all but these. twice: doubled against these. */
  extra?: { dmg: Rolled; only?: string[]; not?: string[]; twice?: string };
  /** A better bonus, more damage or both against some monsters. "random": a type picked when it is found. "colour": one colour of dragon. */
  foe?: { type: string; plus?: number; dmg?: [number, number]; times?: number; colour?: boolean };
  /** Damage is multiplied by this on every hit. */
  times?: number;
  /** Can be thrown from the back and comes back. times: damage multiplier when thrown, and against giants. */
  hurls?: { times: number; giants?: number };
  /** Thrown once, at the start of a fight. */
  opener?: boolean;
  dwarf?: number;
  str?: number;
  only?: ClassName;
  /** Special things on a natural 20 (or 19). */
  crit?: "smite" | "slay" | "behead" | "leech" | "wither";
  drinks?: boolean;
  charges?: number;
  con?: boolean;
  fast?: boolean;
  attacks?: number;
  dances?: boolean;
  defends?: boolean;
  slays?: boolean;
  builds?: boolean;
  cone?: boolean;
  caster?: boolean;
  /** +1 to all saves; advantage on saves against spells for the wielder and the front line. */
  saves?: number;
  aura?: boolean;
  resists?: Damage;
  // Armour.
  shield?: boolean;
  handsFree?: boolean;
  spellguard?: boolean;
  resistsOne?: boolean;
  immune?: Damage;
  solid?: boolean;
  elven?: boolean;
  tough?: boolean;
  coat?: boolean;
  /** Found on the Misc lines of the loot tables, not the weapon lines. */
  misc?: boolean;
  /** Up to 3 charges a hit, each 1d6 force. */
  strikes?: boolean;
  /** Casts these once a day (devices.ts). */
  casts?: Device[];
  /** A level 1 spell, this many times a day. Which one is picked when it is found. */
  spells?: number;
  /** A level 1 spell that is always on. */
  bound?: boolean;
  /** Knocks what it was made against prone, unless it saves. */
  topples?: boolean;
  /** Restrains on a critical hit. */
  stiffens?: boolean;
  /** Once a day: Hit Dice on an attack and its damage. */
  bleeds?: boolean;
  /** Stuns in place of its extra damage. */
  stuns?: boolean;
  /** Once a day: one roll again. */
  rerolls?: boolean;
  /** Claws, a curse that keeps it on, and disadvantage against demons. */
  demonic?: boolean;
  /** Once a day: the wearer becomes this beast. */
  becomes?: string;
  /** What the simulator leaves out. */
  missing?: string;
}

const of = (test: (w: (typeof weapons)[number]) => boolean) => weapons.filter(test).map((w) => w.name);
const SIMPLE = of((w) => w.category === "Simple");
const MARTIAL = of((w) => w.category === "Martial");
const ANY = [...SIMPLE, ...MARTIAL];
const MARTIAL_MELEE = of((w) => w.category === "Martial" && !isRangedWeapon(w));
const SWORD = of((w) => /Sword|Rapier|Scimitar/.test(w.name));
const AXE = of((w) => / Axe$/.test(w.name));
const LIGHT = armour.filter((a) => a.group === "Light").map((a) => a.name);
const SCALE = ["Chain Shirt", "Scale Mail", "Brigandine"];
const MAIL = ["Ring Mail", "Chain Mail", "Banded Mail"];
const HEAVY = [...MAIL, "Splint", "Plate"];
const UNDEAD = ["Undead"];
const LIFELESS = ["Construct", "Undead"];

export const GEAR: Gear[] = [];
const row = (kind: Gear["kind"]) => (tier: string, name: string, bases: string[], plus: number, more: Partial<Gear> = {}) => {
  const rarity = RARITIES.indexOf(tier.slice(0, -2) as (typeof RARITIES)[number]);
  if (rarity < 0) throw new Error(`Unknown tier ${tier}`);
  GEAR.push({ id: GEAR.length, name, tier, rarity, kind, bases, plus, ...more });
};
const w = row("Weapon");
const ROLLED = "rituals, reactions and spells that do nothing in a fight";
const KICKER = "the minor property, which is nothing to do with fighting";
w("Common A", "Simple Weapon +1", SIMPLE, 1);
w("Common B", "Martial Weapon +1", MARTIAL, 1);
w("Common B", "Braided Quarterstaff +1", ["Quarterstaff"], 1, { missing: "turning into rope" });
w("Common C", "Weapon +1 with Once per Day level 1 ritual spell", ANY, 1, { missing: "the spell: no ritual of 1st level does anything in a fight" });
w("Common C", "Dagger of Throwing +1", ["Dagger"], 1, { opener: true, hurls: { times: 2 } });
w("Common C", "Festerwood Logger +1", ["Hand Axe"], 1, { extra: { dmg: [1, 4, "acid"], twice: "Plant" } });
w("Uncommon A", "Simple Weapon +2", SIMPLE, 2);
w("Uncommon A", "Weapon +1 with Once per Day Level 1 non-ritual spell", ANY, 1, { spells: 1, missing: ROLLED });
w("Uncommon A", "Weapon +1 with Minor Kicker", ANY, 1, { missing: KICKER });
w("Uncommon B", "Martial Weapon +2", MARTIAL, 2);
w("Uncommon B", "Weapon +1, with conditional +3", ANY, 1, { foe: { type: "random", plus: 3 } });
w("Uncommon C", "Axe of Hurling +1", ["Hand Axe"], 1, { hurls: { times: 2 } });
w("Uncommon C", "Weapon +1, with Three times per day level 1 spell", ANY, 1, { spells: 3, missing: ROLLED });
w("Uncommon C", "Sling of Seeking", ["Sling"], 2, { missing: "ignoring cover" });
w("Uncommon D", "Giant Slayer +1 / +3 vs Giants", [...AXE, ...SWORD], 1, { foe: { type: "Giant", plus: 3, times: 2 }, topples: true });
w("Uncommon D", "Axe of Hurling +2", ["Hand Axe"], 2, { hurls: { times: 2 } });
w("Uncommon D", "Mace of Smiting", ["Mace"], 1, { foe: { type: "Construct", plus: 3 }, crit: "smite" });
w("Uncommon D", "Mockingblade +1", SWORD, 1, { missing: "casting vicious mockery, which no doc describes, and its curse" });
w("Rare A", "Crossbow of Speed +2", ["Heavy Crossbow"], 2, { fast: true });
w("Rare A", "Simple Weapon +3", SIMPLE, 3);
w("Rare A", "Sword of Life Stealing +2", SWORD, 2, { crit: "leech" });
w("Rare A", "Death Knell +2", ["Halberd"], 2, { missing: "the gong when it kills: the sheet does not say which save" });
w("Rare B", "Martial Weapon +3", MARTIAL, 3);
w("Rare B", "Dragon Slayer +2 / +4 vs Dragon", SWORD, 2, { foe: { type: "Dragon", plus: 4, dmg: [2, 6], times: 2, colour: true } });
w("Rare C", "Flame Tongue +2", SWORD, 2, { extra: { dmg: [2, 6, "fire"] } });
w("Rare C", "Axe of Hurling +3", ["Hand Axe"], 3, { hurls: { times: 2 } });
w("Rare C", "Basilisk Dagger +1", ["Dagger"], 1, { extra: { dmg: [1, 4, "poison"] }, stiffens: true });
w("Rare D", "Scimitar of Speed +2 (Rare)", ["Scimitar"], 2, { attacks: 1 });
w("Very Rare A", "Frost Brand +2", SWORD, 2, { extra: { dmg: [1, 8, "cold"] }, resists: "cold" });
w("Very Rare A", "Dwarven Thrower +2", ["Warhammer"], 2, { dwarf: 3, hurls: { times: 2, giants: 3 } });
w("Very Rare A", "Duskcrusher +2", ["Warhammer"], 2, { extra: { dmg: [1, 8, "radiant"], only: UNDEAD }, casts: [SUNBEAM] });
w("Very Rare A", "Crossbow of Accuracy", ["Light Crossbow", "Hand Crossbow", "Heavy Crossbow"], 3, { hitOnly: true });
w("Very Rare A", "Centurion Spear +3", ["Spear"], 3, { extra: { dmg: [1, 8, "piercing"] }, hurls: { times: 1 } });
w("Very Rare B", "Baleful Talon +2", MARTIAL_MELEE, 2, { crit: "wither" });
w("Very Rare B", "Bloodaxe +2", ["Great Axe"], 2, { extra: { dmg: [1, 6, "necrotic"], not: LIFELESS }, drinks: true });
w("Very Rare C", "Dancing Sword +1", SWORD, 1, { dances: true });
w("Very Rare C", "Bone Sword +1", SWORD, 1, { builds: true });
w("Very Rare D", "Scimitar of Speed +2 (Very Rare)", ["Scimitar"], 2, { attacks: 1 });
w("Very Rare D", "Dragon's Wrath Weapon +2", ANY, 2, { extra: { dmg: [2, 6, "best" as Damage] }, cone: true });
w("Very Rare D", "Moon Sickle +3", ["Sickle"], 3, { caster: true });
w("Very Rare D", "Architect's Disdain +2", ["War Pick"], 2, { missing: "breaking objects" });
w("Very Rare E", "Arrow of Slaying", ["Long Bow", "Short Bow"], 3, { slays: true, foe: { type: "random" } });
w("Very Rare E", "Sword of Sharpness +2", SWORD, 2, { missing: "cutting off a limb: the sheet does not say what that does" });
w("Very Rare E", "Bloodshed Blade +2", SWORD, 2, { con: true, bleeds: true, missing: "the Hit Die on the attack roll" });
w("Legendary A", "Simple Weapon +4", SIMPLE, 4);
w("Legendary A", "Nine Lives Stealer", SWORD, 2, { crit: "slay", charges: 9 });
w("Legendary B", "Martial Weapon +4", MARTIAL, 4);
w("Legendary C", "Hammer of Thunderbolts +3 / +5 vs Giants", ["Warhammer"], 3, { str: 18, times: 2, foe: { type: "Giant", plus: 5, times: 5 } });
w("Legendary D", "Defender", SWORD, 4, { defends: true });
w("Legendary D", "Vorpal Sword +3", SWORD, 3, { crit: "behead" });
w("Artifact A", "Martial Weapon +5", MARTIAL, 5);
w("Artifact A", "Simple Weapon +5", SIMPLE, 5);
w("Artifact B", "Luck Blade", SWORD, 1, { saves: 1, rerolls: true, missing: "the wishes" });
w("Artifact C", "Holy Avenger", SWORD, 5, { only: "Paladin", extra: { dmg: [2, 10, "radiant"], only: ["Fiend", "Undead"] }, aura: true });

// Listed with the wands and staffs.
w("Very Rare C", "Staff of Striking", ["Quarterstaff"], 3, { misc: true, strikes: true, charges: 10 });
w("Very Rare C", "Staff of Thunder & Lightning", ["Quarterstaff"], 2, { misc: true, casts: STAFF, extra: { dmg: [2, 6, "lightning"] }, stuns: true });

const a = row("Armour");
const SPELL = { bound: true, missing: "spells that do nothing in a fight" };
const MINOR = { missing: KICKER };
const SWIMS = { missing: "swimming" };
const HARD = { solid: true };
const PROOF = { resistsOne: true };
const ELVEN = { elven: true };
const [HIDE, BREAST, HALF, SPLINT, PLATE, CHAIN, SHIRT, SHIELD] = [["Hide"], ["Breastplate"], ["Halfplate"], ["Splint"], ["Plate"], ["Chain Mail"], ["Chain Shirt"], ["Shield"]];
a("Common B", "Light Armour +1", LIGHT, 1);
a("Common B", "Medium Armour +1 (Hide)", HIDE, 1);
a("Common C", "Heavy Armour +1 (Ring / Chain / Banded Mail)", MAIL, 1);
a("Uncommon A", "Light Armour +1 with Minor Kicker", LIGHT, 1, MINOR);
a("Uncommon B", "Light Armour +2", LIGHT, 2);
a("Uncommon B", "Medium Armour +1 (Chain Shirt / Scale Mail / Brigandine)", SCALE, 1);
a("Uncommon B", "Medium Armour +2 (Hide)", HIDE, 2);
a("Uncommon B", "Mariner's Armor (Leather) +1", ["Leather"], 1, SWIMS);
a("Uncommon B", "Shield +1", SHIELD, 1, { shield: true });
a("Uncommon C", "Medium Armour +1 (Breastplate)", BREAST, 1);
a("Uncommon D", "Heavy Armour +1 (Ring / Chain / Banded Mail) with Minor Kicker", MAIL, 1, MINOR);
a("Uncommon D", "Medium Armour +2 (Chain Shirt / Scale Mail / Brigandine)", SCALE, 2);
a("Rare A", "Chain Shirt of Resistance +1", SHIRT, 1, PROOF);
a("Rare A", "Heavy Armour +1 (Splint)", SPLINT, 1);
a("Rare A", "Heavy Armour +2 (Ring / Chain / Banded Mail)", MAIL, 2);
a("Rare A", "Light Armour +3", LIGHT, 3);
a("Rare A", "Medium Armour +1 (Halfplate)", HALF, 1);
a("Rare A", "Medium Armour +1 (Chain Shirt / Scale Mail / Brigandine) with Minor Kicker", SCALE, 1, MINOR);
a("Rare A", "Medium Armour +2 (Breastplate)", BREAST, 2);
a("Rare B", "Breastplate of Resistance +1", BREAST, 1, PROOF);
a("Rare B", "Chainmail of Resistance +1", CHAIN, 1, PROOF);
a("Rare B", "Elven Chain Mail +1", CHAIN, 1, ELVEN);
a("Rare B", "Heavy Armour +1 (Plate)", PLATE, 1);
a("Rare B", "Heavy Armour +2 (Splint)", SPLINT, 2);
a("Rare B", "Heavy Armour +3 (Ring / Chain / Banded Mail)", MAIL, 3);
a("Rare B", "Medium Armour +3 (Chain Shirt / Scale Mail / Brigandine)", SCALE, 3);
a("Rare B", "Medium Armour +3 (Chain Shirt / Scale Mail / Brigandine) with Minor Kicker", SCALE, 3, MINOR);
a("Rare B", "Medium Armour +3 (Hide)", HIDE, 3);
a("Rare C", "Adamantine Breastplate +2", BREAST, 2, HARD);
a("Rare C", "Elven Chain Mail +2", CHAIN, 2, ELVEN);
a("Rare C", "Heavy Armour +1 (Plate) with Minor Kicker", PLATE, 1, MINOR);
a("Rare C", "Heavy Armour +3 (Ring / Chain / Banded Mail) with Minor Kicker", MAIL, 3, MINOR);
a("Rare C", "Medium Armour +2 (Halfplate)", HALF, 2);
a("Rare C", "Medium Armour +3 (Breastplate)", BREAST, 3);
a("Rare C", "Medium Armour +1 (Breastplate) with Minor Kicker", BREAST, 1, MINOR);
a("Rare D", "Heavy Armour +2 (Plate)", PLATE, 2);
a("Rare D", "Heavy Armour +3 (Splint)", SPLINT, 3);
a("Rare D", "Medium Armour +3 (Halfplate)", HALF, 3);
a("Rare D", "Plate of Resistance +1", PLATE, 1, PROOF);
a("Rare D", "Mariner's Armor (Breastplate/Scalemail) +1", ["Breastplate", "Scale Mail"], 1, SWIMS);
a("Rare D", "Shield +2", SHIELD, 2, { shield: true });
a("Very Rare A", "Adamantine Breastplate +3", BREAST, 3, HARD);
a("Very Rare A", "Breastplate of Resistance +3", BREAST, 3, PROOF);
a("Very Rare A", "Chain Shirt of Resistance +3", SHIRT, 3, PROOF);
a("Very Rare A", "Dwarven Plate +2", PLATE, 2, { missing: "standing firm: there is no map" });
a("Very Rare A", "Elven Chain Mail +3", CHAIN, 3, ELVEN);
a("Very Rare A", "Mariner's Armor (Plate) +1", PLATE, 1, SWIMS);
a("Very Rare A", "Avian Armour +2", ["Studded Leather"], 2, { becomes: "Giant Eagle" });
a("Very Rare B", "Adamantine Plate +2", PLATE, 2, HARD);
a("Very Rare B", "Heavy Armour +3 (Plate)", PLATE, 3);
a("Very Rare B", "Armour of Rocks +1", HEAVY, 1, { casts: [STONESKIN], missing: "not being knocked prone" });
a("Very Rare B", "Bulette Plate +2", HALF, 2, { missing: "tremorsense" });
a("Very Rare B", "Hunter's Coat +1", ["Leather"], 1, { coat: true });
a("Very Rare C", "Animated Shield", SHIELD, 0, { shield: true, handsFree: true });
a("Very Rare D", "Heavy Armour +3 (Plate) with Minor Kicker", PLATE, 3, MINOR);
a("Very Rare D", "Spellguard Shield", SHIELD, 0, { shield: true, spellguard: true });
a("Very Rare E", "Heavy Armour +1 (Plate) with permanent level 1 non-attack spell", PLATE, 1, SPELL);
a("Very Rare E", "Heavy Armour +1 (Ring / Chain / Banded Mail) with permanent level 1 non-attack spell", MAIL, 1, SPELL);
a("Very Rare E", "Light Armour +1 with permanent level 1 non-attack spell", LIGHT, 1, SPELL);
a("Very Rare E", "Medium Armour +1 (Chain Shirt / Scale Mail / Brigandine) with permanent level 1 non-attack spell", SCALE, 1, SPELL);
a("Very Rare E", "Demon Plate +1", PLATE, 1, { demonic: true, missing: "disadvantage on saves against demons" });
a("Legendary A", "Adamantine Plate +3", PLATE, 3, HARD);
a("Legendary A", "Chainmail of Resistance +3", CHAIN, 3, PROOF);
a("Legendary A", "Heavy Armour +3 (Ring / Chain / Banded Mail) with permanent level 1 non-attack spell", MAIL, 3, SPELL);
a("Legendary A", "Light Armour +3 with Minor Kicker with permanent level 1 non-attack spell", LIGHT, 3, SPELL);
a("Legendary A", "Light Armour +4", LIGHT, 4);
a("Legendary A", "Shield +3", SHIELD, 3, { shield: true });
a("Legendary B", "Medium Armour +3 (Chain Shirt / Scale Mail / Brigandine) with permanent level 1 non-attack spell", SCALE, 3, SPELL);
a("Legendary B", "Heavy Armour +3 (Plate) with permanent level 1 non-attack spell", PLATE, 3, SPELL);
a("Legendary B", "Heavy Armour +4 (Ring / Chain / Banded Mail)", MAIL, 4);
a("Legendary B", "Medium Armour +4 (Chain Shirt / Scale Mail / Brigandine)", SCALE, 4);
a("Legendary B", "Medium Armour +4 (Hide)", HIDE, 4);
a("Legendary B", "Plate of Resistance +3", PLATE, 3, PROOF);
a("Legendary B", "Stonebreaker's Breastplate", BREAST, 0, { tough: true, missing: "Wall of Stone once a day, which does nothing without a map" });
a("Legendary C", "Efreeti Chain Shirt +3", SHIRT, 3, { immune: "fire" });
a("Legendary D", "Heavy Armour +4 (Splint)", SPLINT, 4);
a("Legendary D", "Medium Armour +4 (Breastplate)", BREAST, 4);
a("Legendary E", "Efreeti Chain Mail +3", CHAIN, 3, { immune: "fire" });
a("Legendary E", "Heavy Armour +4 (Plate)", PLATE, 4);
a("Legendary E", "Medium Armour +4 (Halfplate)", HALF, 4);
a("Artifact A", "Light Armour +5", LIGHT, 5);
a("Artifact B", "Heavy Armour +5 (Ring / Chain / Banded Mail)", MAIL, 5);
a("Artifact B", "Medium Armour +5 (Hide)", HIDE, 5);
a("Artifact C", "Medium Armour +5 (Chain Shirt / Scale Mail / Brigandine)", SCALE, 5);
a("Artifact D", "Heavy Armour +5 (Splint)", SPLINT, 5);
a("Artifact D", "Medium Armour +5 (Breastplate)", BREAST, 5);
a("Artifact E", "Heavy Armour +5 (Plate)", PLATE, 5);
a("Artifact E", "Medium Armour +5 (Halfplate)", HALF, 5);

/** Rows of the sheet that cannot be found: they have no rarity or price. */
export const NO_PRICE = ["Mace of Disruption", "Sun Blade", "Sword of Quickness", "Trident of Fish Command", "Armor of Etherealness", "Armor of Invulnerability"];

const prices = tables.prices as Record<string, number>;
export const priceOf = (g: Gear) => prices[g.tier]!;

/** One magic weapon or suit of armour, as found. */
export interface Found {
  gear: Gear;
  base: string;
  /** The type of monster it was made against, the colour of dragon, or the damage type it resists. */
  foe: string;
  charges: number;
  /** AC it has lost to acid: the manual spares only nonmagical weapons, not magic armour. */
  eaten: number;
  /** Its power for the day is spent. */
  used: boolean;
  /** What it can cast, with the charges left. */
  things: Thing[];
  /** The spell that is always on, by name, or an empty string. */
  spell: string;
}
const TYPES = [...new Set(MONSTERS.map((m) => m.type))];
const COLOURS = [...new Set(MONSTERS.filter((m) => m.type === "Dragon").flatMap((m) => /(White|Black|Blue|Green|Red)/.exec(m.name)?.[1] ?? []))];
export const RESISTED = ["fire", "cold", "lightning", "acid", "poison", "force", "psychic", "necrotic", "radiant"] as const;
const DRAGONFIRE = ["acid", "fire", "cold", "poison", "lightning"] as const;

export function make(gear: Gear, dice: Dice): Found {
  const foe = gear.foe?.type === "random" ? dice.pick(TYPES) : gear.foe?.colour ? dice.pick(COLOURS) : gear.resistsOne ? dice.pick([...RESISTED]) : gear.cone ? dice.pick([...DRAGONFIRE]) : "";
  return { gear, base: dice.pick(gear.bases), foe, charges: gear.coat ? 3 : (gear.charges ?? 0), eaten: 0, used: false, spell: gear.bound ? dice.pick(LASTING) : "", things: [...(gear.casts ?? []), ...(gear.spells ? [weaponSpell(gear.spells, dice)] : [])].flatMap((d) => (d ? [build(d, dice)] : [])) };
}

const TIERS = new Map<string, Gear[]>();
for (const g of GEAR) if (!g.misc) TIERS.set(`${g.tier} ${g.kind}`, [...(TIERS.get(`${g.tier} ${g.kind}`) ?? []), g]);
export const tierOf = (tier: string, kind: Gear["kind"]) => TIERS.get(`${tier} ${kind}`) ?? [];
export const gearByName = (name: string) => GEAR.find((g) => g.name === name);
/** What a line of the loot tables turns into, such as "Uncommon Weapon B". Null for other lines, and for tiers with nothing in the sheet. */
export function fromTable(name: string, dice: Dice): Found | null {
  const m = /^(.*) (Weapon|Armour) ([A-E])$/.exec(name);
  if (!m) return null;
  const list = tierOf(`${m[1]} ${m[3]}`, m[2] as Gear["kind"]);
  return list.length ? make(dice.pick(list), dice) : null;
}
/** Lines of the loot tables with nothing in the sheet to match them. */
export const EMPTY_TIERS = Object.values(tables.items as unknown as Record<string, [string, number][]>).flat().map(([n]) => n)
  .filter((n) => { const m = /^(.*) (Weapon|Armour) ([A-E])$/.exec(n); return m && !tierOf(`${m[1]} ${m[3]}`, m[2] as Gear["kind"]).length; });

const odds = new Map<string, { names: string[]; odds: number[] }>();
/** A random weapon or suit of armour of one rarity, by the loot tables' odds. */
export function ofRarity(rarity: number, kind: Gear["kind"], dice: Dice): Found {
  const key = `${rarity}${kind}`;
  let t = odds.get(key);
  if (!t) {
    const rows = (tables.items as unknown as Record<string, [string, number][]>)[RARITIES[rarity]!]!.filter(([n]) => n.includes(` ${kind} `) && !EMPTY_TIERS.includes(n));
    odds.set(key, (t = { names: rows.map((r) => r[0]), odds: cumulative(rows.map((r) => r[1])) }));
  }
  return fromTable(t.names[dice.weighted(t.odds)]!, dice)!;
}

const byWeapon = new Map(weapons.map((x) => [x.name, x]));
/** May this class use the weapon? Elves add Long Swords and Long Bows. A Thief of level 10 can use any magic item. */
export function mayWield(cls: ClassName, elf: boolean, level: number, name: string): boolean {
  if (name === "Lance") return false; // mounted only (David)
  return classAllowsWeapon(cls, byWeapon.get(name)!) || (elf && (name === "Long Sword" || name === "Long Bow")) || (cls === "Thief" && level >= 10);
}
/** Has a head to cut off. */
export const beheads = (name: string, type: string) => !["Ooze", "Plant", "Elemental"].includes(type) && !/^Swarm|^Hydra$|Beholder|Flameskull|Will-o/.test(name);
