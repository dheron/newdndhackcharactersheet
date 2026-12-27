// Potions, wands and other magic items that cast spells or have charges, from the Magic Items sheet.
// Weapons and armour are in magic.ts. Item spells are kept apart from the class spells: they save against Magic Item,
// have no caster's bonus behind them, and take effect at once.
import tables from "../data/tables.json";
import misc from "../data/misc-items.json";
import wands from "../data/wands.json";
import type { Stat } from "../../src/rules";
import { cumulative, type Dice } from "./rng";
import { C } from "./abilities";
import { CASTS, EVERY, SPELLS, spellByName, type Damage, type Part, type SaveKind, type Spell } from "./spells";

export type Place = "head" | "neck" | "body" | "back" | "waist" | "hands" | "feet" | "ring" | "held" | "wand";
/** What an item does with some of its charges. cast: a place in CASTS. */
export interface Power { cast: number; slot: number; cost: number }
export interface Device {
  id: number;
  name: string;
  /** Rarity and letter. Null for what is not an item of its own: a race's powers, and spells in weapons and armour. */
  tier: string | null;
  place: Place;
  /** Charges when full: a number, or dice and a bonus. 0: no limit. */
  charges: number | readonly [number, number, number];
  /** Charges back at dawn: all, dice and a bonus, or none. */
  back: "all" | "none" | readonly [number, number, number];
  /** Spending the last charge destroys it on a d20 roll of 1. */
  melts?: boolean;
  /** The chance that a use destroys it. */
  breaks?: number;
  powers: Power[];
  resists?: Damage;
  /** Bonus to every save, and to saves against fire. */
  saves?: number;
  fire?: number;
  poison?: number;
  /** Fire damage added to melee hits, one d6. */
  hellfire?: boolean;
  /** Cannot be taken off. */
  cursed?: boolean;
  /** Turns undead as a Cleric of the wearer's level. */
  turns?: boolean;
  /** Gives back a spent slot of up to this level. */
  recalls?: number;
  /** The rest work all the time. sets: raises a score to this. adds: to a score, up to 20. */
  sets?: Partial<Record<Stat, number>>;
  adds?: Partial<Record<Stat, number>>;
  /** Bonus to AC. bare: only with no armour and no shield. */
  ac?: number;
  bare?: number;
  /** Damage with bows. */
  bows?: number;
  /** Bonus to saves against Magic Item, and against cold. */
  itemSaves?: number;
  cold?: number;
  /** Added to ability scores for checks. */
  checks?: number;
  /** Conditions it keeps off, as bits of C. */
  proof?: number;
  /** Magic Missile does nothing. */
  missiles?: boolean;
  /** One arrow or the like caught each round, as a reaction. */
  catches?: boolean;
  evades?: boolean;
  /** Hit points back each round. */
  regrows?: number;
  /** Attacks have disadvantage until one hits, each round. */
  displaces?: boolean;
  blinks?: boolean;
  unseen?: boolean;
  /** Flies all the time, with this many riders. */
  flies?: number;
  /** Daggers it can throw as an action. */
  daggers?: number;
  /** One damage type, picked when it is found: half damage and +2 to saves. Or an elemental, which obeys. */
  gem?: "type" | "elemental";
  /** Cushions an ally's fall: 2d6 off the damage, as a reaction. */
  cushions?: boolean;
  /** Hit points added to each Hit Die the party spends. */
  camp?: number;
  /** Levels of spells that it holds, cast into it by the party. */
  stores?: number;
  /** Gone once its last charge is used. */
  once?: boolean;
  /** Read once: raises this score by 1 for good. */
  teaches?: Stat;
  /** Charges come back after a short rest too. */
  quick?: boolean;
  /** What the simulator leaves out, or has had to assume. */
  missing: string;
}
/** gem: what a ring's stone stands for. stored: the spells cast into it. */
export interface Thing { device: Device; charges: number; gem?: Damage; stored?: Power[] }
export const DEVICES: Device[] = [];
export const deviceByName = new Map<string, Device>();

type Item = NonNullable<Spell["item"]>;
/** Magic Item comes before every kind of save but Death on the handbook's list. */
const vsItem = (k: SaveKind | null) => (k === null || k === "death" ? k : ("item" as const));
/** A class spell as an item casts it. Returns its place in CASTS. */
function from(name: string, over: Partial<Spell> = {}, item: Partial<Item> = {}): number {
  const s = SPELLS[spellByName.get(name)!]!;
  CASTS.push({
    ...s, save: vsItem(s.save as SaveKind | null), again: s.control ? null : s.again,
    burst: s.burst && { ...s.burst, save: vsItem(s.burst.save as SaveKind)! },
    stays: s.stays && { ...s.stays, save: vsItem(s.stays.save as SaveKind | null) },
    item: { attack: "own", breath: false, potion: false, ...item }, ...over,
  });
  return CASTS.length - 1;
}
const D = (n: number, s: number, type: Damage): Part => ({ n, s, flat: 0, type, up: 0, per: 1 });
/** Something an item does that is not a spell: a cone of fire, a blow. */
const breath = (name: string, area: boolean, half: boolean, part: Part, save: Spell["save"] = "item") =>
  from("Shatter", { name, level: 0, area, half, save, parts: [part], weakTo: [], missing: "" }, { breath: true });

const add = (name: string, tier: string | null, place: Place, charges: Device["charges"], back: Device["back"], powers: [cast: number, slot: number, cost: number][], more: Partial<Device> = {}) => {
  const d: Device = { id: DEVICES.length, name, tier, place, charges, back, powers: powers.map(([cast, slot, cost]) => ({ cast, slot, cost })), missing: "", ...more };
  DEVICES.push(d);
  deviceByName.set(name, d);
};
/** Turning invisible until the wearer attacks or casts a spell. everyone: the whole party. */
const veil = (everyone = false) => from("Invisibility", { missing: "" , shelter: { ...SPELLS[spellByName.get("Invisibility")!]!.shelter!, who: everyone ? "ally" : "self", n: everyone ? 99 : 1 } });
add("Circlet of Blasting", "Uncommon A", "head", 1, "all", [[from("Scorching Ray", {}, { attack: 5 }), 2, 1]]);
add("Pearl of Power", "Uncommon D", "held", 1, "all", [], { recalls: 3 });
add("Ring of Human Influence", "Uncommon D", "ring", 3, "all", [[from("Charm Person"), 1, 1]]);
add("Cloak of Arachnida", "Uncommon D", "back", 1, "all", [[from("Web"), 2, 1]], { poison: 2, missing: "ignoring webs and climbing" });
add("Helm of Telepathy", "Rare A", "head", 1, "all", [[from("Suggestion"), 3, 1]], { missing: "reading thoughts" });
add("Ring of the Ram", "Rare B", "ring", 3, [1, 3, 0], [[breath("Ram", false, false, D(2, 10, "force")), 0, 1]], { missing: "the push" });
add("Hell Hound Cloak", "Rare B", "back", 3, "all", [[breath("Fire breath", true, true, D(4, 6, "fire")), 0, 1]], { fire: 2 });
add("Belt of the Hellhound*", "Rare C", "waist", 1, "all", [[breath("Fire breath", true, true, D(6, 6, "fire"), "blast"), 0, 1]], { hellfire: true, cursed: true, missing: "turning to ash after death" });
add("Ring of Shocking Grasp", "Rare C", "ring", 0, "none", [[from("Shocking Grasp"), 1, 0]], { missing: "stopping reactions. The attack uses the wearer's own bonus: the sheet gives none" });
add("Boreal Pedant", "Rare D", "neck", 8, [1, 6, 2], [[from("Charm Person"), 1, 1], [from("Color Spray"), 1, 1], [from("Hypnotic Pattern"), 3, 3], [from("Ice Storm"), 4, 4]], { resists: "cold", melts: true });
add("Horn of Blasting", "Rare D", "held", 0, "none", [[breath("Blast", true, true, D(5, 6, "force")), 0, 0]], { breaks: 0.2, missing: "deafness" });
add("Amulet Versus Undead", "Very Rare B", "neck", 0, "none", [], { turns: true });
add("Staff of Thunder & Lightning", "Very Rare C", "held", 2, "all", []);
add("Robe of Stars", "Very Rare D", "body", 6, [1, 6, 0], [[from("Magic Missile"), 5, 1]], { saves: 1, missing: "the Astral Plane" });
// Items without charges. Descriptions are the sheet's own.
const always = (name: string, tier: string, place: Place, more: Partial<Device>) => add(name, tier, place, 0, "none", [], more);
always("Bonfire Charm *needs new name", "Common B", "held", { camp: 2 });
always("Ring of Mind Shielding", "Uncommon B", "ring", { proof: C.CHARMED | C.DOMINATED | C.SONG, missing: "mind reading" });
always("Ring of Warmth", "Uncommon B", "ring", { cold: 2 });
always("Boots of the Winterlands", "Uncommon C", "feet", { resists: "cold", cold: 2 });
always("Brooch of Shielding", "Uncommon D", "neck", { resists: "force", missiles: true });
always("Bracers of Archery", "Uncommon D", "hands", { bows: 2 });
always("Stone of Good Luck (Luckstone)", "Rare A", "held", { saves: 1, checks: 1 });
always("Gloves of Missile Snaring", "Rare A", "hands", { catches: true, missing: "throwing the missile back" });
always("Cloak of Protection", "Rare B", "back", { ac: 1, saves: 1 });
always("Ring of Resistance", "Rare C", "ring", { gem: "type" });
always("Cloak of Displacement", "Rare C", "back", { displaces: true });
for (const [n, tier] of [[2, "Rare C"], [3, "Very Rare C"], [4, "Legendary D"]] as const) always(`Bracers of Defense +${n}`, tier, "hands", { bare: n });
for (const [name, tier, str] of [["Hill Giant", "Rare D", 19], ["Hill Stone", "Very Rare B", 20], ["Frost Giant", "Legendary A", 21], ["Fire Giant", "Legendary D", 22], ["Cloud Giant", "Artifact A", 23], ["Storm Giant", "Artifact C", 24]] as const)
  always(`Belt of ${name} Strength`, tier, "waist", { sets: { STR: str } });
always("Gauntlets of Ogre Power", "Rare D", "hands", { sets: { STR: 19 } });
always("Gauntlets of Dexterity", "Rare D", "hands", { sets: { DEX: 19 } });
always("Headband of Intellect", "Rare D", "head", { sets: { INT: 19 } });
always("Amulet of Health", "Rare D", "neck", { sets: { CON: 19 } });
always("Ring of Free Action", "Rare D", "ring", { proof: C.PARALYZED | C.SLOWED });
add("Cloak of Boundless Spirit", "Rare D", "back", 3, "all", [], { cushions: true });
add("Ring of Spell Storing", "Rare C", "ring", 0, "none", [], { stores: 5, missing: "every spell but those that attack or control" });
always("Ring of Evasion", "Very Rare A", "ring", { evades: true });
always("Watchful Helm", "Very Rare A", "head", { ac: 1, missing: "seeing the invisible" });
always("Belt of Dwarvenkind", "Very Rare C", "waist", { adds: { CON: 2 }, poison: 2, itemSaves: 2 });
always("Bracer of Flying Daggers", "Very Rare D", "hands", { daggers: 3 });
always("Ring of Regeneration", "Very Rare E", "ring", { regrows: 1 });
always("Ring of Elemental Command", "Legendary A", "ring", { gem: "elemental" });
always("Ring of Blinking", "Legendary D", "ring", { blinks: true });
always("Winged Boots", "Very Rare C", "feet", { flies: 1, missing: "the 4 hours, which no day of fights uses up" });
always("Broom of Flying", "Very Rare E", "held", { flies: 1, missing: "the 200 lbs. it can carry" });
always("Wings of Flying", "Very Rare E", "back", { flies: 1 });
always("Carpet of Flying", "Very Rare E", "held", { flies: 3 });
always("Cloak of Invisibility", "Legendary E", "back", { unseen: true });
add("Ring of Invisibility", "Legendary C", "ring", 0, "none", [[veil(), 2, 0]]);
add("Dust of Disappearance", "Rare A", "held", 1, "none", [[veil(true), 2, 1]], { once: true });
for (const [name, stat] of [["Manual of Bodily Health", "CON"], ["Manual of Gainful Exercise", "STR"], ["Manual of Quickness of Action", "DEX"], ["Tome of Clear Thought", "INT"], ["Tome of Leadership and Influence", "CHA"], ["Tome of Understanding", "WIS"]] as const)
  always(name, "Legendary A", "held", { teaches: stat, missing: "the six weeks of study (David: ignore the time)" });
/** In the hands of whoever has the staff: each once a day. */
export const STAFF: Device[] = [
  { ...deviceByName.get("Staff of Thunder & Lightning")!, charges: 1, powers: [{ cast: from("Lightning Bolt"), slot: 3, cost: 1 }] },
  { ...deviceByName.get("Staff of Thunder & Lightning")!, charges: 1, powers: [{ cast: from("Thunderwave"), slot: 1, cost: 1 }] },
];
// Wands. The charges are David's; what a charge does is in the Claude Description column only. The rarities are in data/wands.json.
const WAND = [1, 20, 80] as const;
/** A wand casts its spell at 6th level or higher (David): as from a 6th level slot. */
const at = (level: number) => Math.max(level, wands.castAt);
const wand = (name: string, powers: [number, number, number][], missing = "") => add(name, wands.themed[name as keyof typeof wands.themed], "wand", WAND, "none", powers.map(([a, l, n]) => [a, at(l), n] as [number, number, number]), { missing });
wand("Wand of Entangle", [[from("Entangle"), 1, 1]]);
wand("Wand of Fear", [[from("Fear"), 3, 1]]);
wand("Wand of Fire", [[from("Fireball"), 3, 1], [from("Wall of Fire"), 4, 1]]);
wand("Wand of Frost", [[from("Cone of Cold"), 5, 1], [from("Ice Storm"), 4, 1], [from("Wall of Ice"), 6, 1]]);
wand("Wand of Lightning", [[from("Lightning Bolt"), 3, 1]]);
wand("Wand of Magic Missiles", [[from("Magic Missile"), 1, 8]], "how many missiles an action fires: eight, as the spell at 6th level, for a charge each");
wand("Wand of Web", [[from("Web"), 2, 1]]);
export const WANDS = DEVICES.filter((d) => d.place === "wand");

// Wands of a single spell: "Wand - level 1 spell" to "level 5" in the sheet, and level 6, which only the tab "Valid Wand Spells" has.
/** Why a wand, or another item with a spell, does nothing here, or null if it works. Reactions are over before anyone could point a wand, but for Counterspell, which David lists. */
export const notInWand = (name: string): string | null => {
  const s = SPELLS[spellByName.get(name) ?? -1];
  return !s ? "does nothing in the simulator" : s.name === "Counterspell" ? null : s.use === "react" || s.shelter?.when === "react" ? "a reaction, or its own condition" : s.trap ? "uses up costly dust each time" : s.revive ? "raises the dead: it uses up a diamond each time" : null;
};
/** The spells a wand can hold and how likely each is: David's list, with more stars found more often. */
export const WAND_SPELLS = Object.values(wands.spells).map((list) => ({ names: Object.keys(list), odds: cumulative(Object.values(list).map((stars) => 1 + stars * wands.perStar)) }));
for (let level = 1; level <= WAND_SPELLS.length; level++) for (const s of WAND_SPELLS[level - 1]!.names) if (!notInWand(s) && !deviceByName.has(`Wand of ${s}`))
  add(`Wand of ${s}`, wands.base[String(level) as keyof typeof wands.base], "wand", WAND, "none", [[from(s), at(level), 1]], { missing: SPELLS[spellByName.get(s)!]!.missing });
/** Every wand of one spell. */
export const BASE_WANDS = DEVICES.filter((d) => d.place === "wand" && !WANDS.includes(d));
const BASE = /^Wand - level (\d) spell$/;
/** A wand of a spell of the level, from David's list. The spell may be one that does nothing here: then there is no device. */
export function baseWand(line: string, dice: Dice): { name: string; device: Device | null } | null {
  const m = BASE.exec(line);
  if (!m) return null;
  const list = WAND_SPELLS[Number(m[1]) - 1]!;
  const s = list.names[dice.weighted(list.odds)]!;
  // "Web" and "Entangle" are in the sheet twice: as wands of their own, which are the same thing.
  return { name: `Wand of ${s}`, device: deviceByName.get(`Wand of ${s}`) ?? null };
}

// ---- Spells and powers that belong to a race, a weapon or a suit of armour ----

const part = (name: string, charges: number, powers: [number, number, number][], more: Partial<Device> = {}) => {
  add(name, null, "held", charges, "all", powers, more);
  return deviceByName.get(name)!;
};
// The handbook gives no damage for a successful save. Half is an assumption, as for every other breath.
const BREATH = breath("Dragonborn breath", true, true, { ...D(2, 6, "fire"), up: 1 }, "blast");
CASTS[BREATH]!.level = 1;
const BREATHS = [1, 2, 3, 4].map((n) => part(`Dragonborn breath ${n + 1}d6`, 1, [[BREATH, n, 1]], { quick: true, missing: "what a successful save does: taken to be half" }));
const DROW = part("Drow Faerie Fire", 1, [[from("Faerie Fire", { save: "spell" }), 1, 1]]);
const GROW = part("Duergar Enlarge", 1, [[from("Enlarge/Reduce", { arm: { ...SPELLS[spellByName.get("Enlarge/Reduce")!]!.arm!, who: "self" } }), 1, 1]]);
const FADE = part("Duergar Invisibility", 1, [[veil(), 2, 1]]);
/** What a race can do at this level. */
export function racePowers(race: string, level: number): Device[] {
  if (race === "Dragonborn") return [BREATHS[Math.min(3, Math.floor((level - 1) / 5))]!];
  if (/Drow/.test(race)) return level >= 3 ? [DROW] : [];
  if (/Duergar/.test(race)) return level >= 5 ? [GROW, FADE] : [GROW];
  return [];
}

/** Level 1 spells with the ritual tag. */
const RITUALS = ["Alarm", "Ceremony", "Comprehend Languages", "Detect Magic", "Detect Poison and Disease", "Find Familiar", "Identify", "Locate Animals or Plants", "Purify Food and Drink", "Speak with Animals", "Tenser's Floating Disk", "Unseen Servant"];
const OTHERS = EVERY[1]!.filter((s) => !RITUALS.includes(s));
/** The level 1 spell in a weapon, this many times a day. Null if it does nothing here, as every ritual does. */
const inWeapon = new Map<string, Device>();
for (const s of OTHERS) if (!notInWand(s)) for (const n of [1, 3]) inWeapon.set(`${s}${n}`, part(`${s}, ${n} a day`, n, [[from(s), 1, 1]]));
export const weaponSpell = (perDay: number, dice: Dice): Device | null => inWeapon.get(`${dice.pick(OTHERS)}${perDay}`) ?? null;
/** Level 1 spells that last and work on the wearer, without an attack: what "permanent level 1 non-attack spell" can be. The sheet's examples are Invisibility to Undead, Reduce, Spider Climb and Feather Fall. */
export const LASTING = ["Beast Bond", "Bless", "Comprehend Languages", "Detect Evil and Good", "Detect Magic", "Detect Poison and Disease", "Disguise Self", "Endure Heat/Endure Cold", "Enhance Ability", "Enlarge/Reduce", "Expeditious Retreat", "False Life", "Feather Fall", "Find Traps", "Heroism", "Invisibility to Animals", "Invisibility to Undead", "Jump", "Longstrider", "Protection from Evil and Good", "Shield of Faith", "Speak with Animals", "Spider Climb"];
export const SUNBEAM = part("Duskcrusher Sunbeam", 1, [[from("Sunbeam"), 6, 1]]);
export const STONESKIN = part("Armour of Rocks Stoneskin", 1, [[from("Stoneskin", { shelter: { ...SPELLS[spellByName.get("Stoneskin")!]!.shelter!, who: "self", gold: 0 } }), 4, 1]]);
/** A blow that knocks down, and a cut that stiffens: conditions from weapons need a cast to belong to. */
export const KNOCKDOWN = from("Grease", { name: "Knockdown", level: 0, stays: null });
export const STIFFEN = from("Entangle", { name: "Stiffening", level: 0, holds: null });
export const BEAST = from("Entangle", { name: "A beast's ability", level: 0, holds: "STR" });
export const SHOCK = from("Power Word Stun", { name: "Thunder", level: 0 });

/** What a Ring of Resistance can be set with: the sheet does not list the types, so any kind that is not a weapon's. */
export const GEMS: Damage[] = ["acid", "cold", "fire", "lightning", "poison", "force", "psychic", "necrotic", "radiant"];
/** The elementals that obey a Ring of Elemental Command, and a damage type to know each by. */
export const KINDS: Partial<Record<Damage, string>> = { lightning: "Air Elemental", bludgeoning: "Earth Elemental", fire: "Fire Elemental", cold: "Water Elemental" };
/** What an item can cast now. */
export const powersOf = (t: Thing): Power[] => t.stored ?? t.device.powers;

export function build(device: Device, dice: Dice): Thing {
  const c = device.charges;
  const t: Thing = { device, charges: typeof c === "number" ? c : dice.roll(c[0], c[1]) + c[2] };
  if (device.gem) t.gem = dice.pick(device.gem === "type" ? GEMS : Object.keys(KINDS) as Damage[]);
  if (device.stores) t.stored = [];
  return t;
}
/** Dawn. */
export function recharge(t: Thing, dice: Dice): void {
  const { charges, back } = t.device;
  if (back === "none" || typeof charges !== "number") return;
  t.charges = back === "all" ? charges : Math.min(charges, t.charges + dice.roll(back[0], back[1]) + back[2]);
}

// ---- Every item in the Misc tabs with a rarity ----

const LISTS = structuredClone(misc.tiers) as Record<string, string[]>;
for (const [level, tier] of Object.entries(wands.base)) (LISTS[tier] ??= []).push(`Wand - level ${level} spell`);
for (const [name, tier] of Object.entries(wands.themed)) (LISTS[tier] ??= []).push(name);
export const MISC = Object.values(LISTS).flat();
const miscId = new Map<string, number>(Object.entries(LISTS).flatMap(([tier, names]) => names.map((n) => [`${tier}|${n}`, 0] as [string, number])));
[...miscId.keys()].forEach((k, i) => miscId.set(k, i));
/** In step with MISC: the tier of each. */
export const MISC_TIERS = [...miscId.keys()].map((k) => k.split("|")[0]!);
/** Weapons listed among the staffs. */
export const STAFFS = ["Staff of Striking", "Staff of Thunder & Lightning"];
/** Items that are not built, and why. */
export const NOT_BUILT: Record<string, string> = {
  "Gem of Brightness": "no number of charges",
  "Robe of Scintillating Colors": "no number of uses, and no length for the stun",
  "Cape of the Mountebank": "Dimension Door does nothing without a map",
  "Hat of Disguise": "no use in a fight",
  Driftglobe: "no use in a fight",
  "Crystal Ball": "no use in a fight",
  "Ring of Telekinesis": "only moves objects",
  "Ring of Three Wishes": "a wish can do anything",
  "Ring of Djinni Summoning": "the Monster Manual has no djinni",
  "Boots of Levitation": "waiting for David: does levitating keep out of reach, as flying does",
  "Cloak of the Bat": "waiting for David: it flies only in dim light or dark, and the party carries light",
  ...Object.fromEntries(["Boots of Speed", "Boots of Striding and Springing", "Ring of Jumping", "Slippers of Climbing", "Gloves of Swimming and Climbing", "Bracers of Brachiation", "Claws of the Umber Hulk", "Mammoth Boots", "Rope of Climbing", "Ring of Swimming", "Cloak of the Manta Ray", "Ring of Water Walking", "Ring of Feather Falling"].map((n) => [n, "movement does nothing without a map"])),
  ...Object.fromEntries(["Quiver of Ehlonna", "Sending Stones", "Ring of Sustenance", "Amulet of Proof Against Detection and Location", "Goggles of Night", "Lantern of Revealing", "Gloves of Thievery", "Cloak of Elvenkind", "Ring of Chameleon Power"].map((n) => [n, "no use in a fight"])),
  "Sphere Of Annihilation": "destroys whatever it touches, with no rule for hitting or for losing control",
};
/** What "Rare Misc B" turns into: a name and its place in MISC. Null when the sheet has nothing of that tier. */
export function miscItem(line: string, dice: Dice): { id: number; name: string } | null {
  const m = /^(.*) Misc ([A-E])$/.exec(line)!;
  const tier = `${m[1]} ${m[2]}`;
  const list = LISTS[tier];
  if (!list?.length) return null;
  const name = dice.pick(list);
  return { id: miscId.get(`${tier}|${name}`)!, name };
}
export const EMPTY_MISC = Object.values(tables.items as unknown as Record<string, [string, number][]>).flat().filter(([n, share]) => share > 0 && / Misc /.test(n) && !LISTS[n.replace(" Misc", "")]?.length).map(([n]) => n);

// ---- Potions ----

/** Spell levels of a potion by rarity: the potion lines of Tables A to E in Loot and Magic Item Economy, with their shares of the d100. */
export const POTION_LEVELS: [level: number, share: number][][] = [
  [[1, 8], [2, 8]], [[2, 4], [3, 12], [4, 8]], [[4, 10], [5, 10]], [[5, 8], [6, 20], [7, 14]], [[7, 8], [8, 16]],
];
export interface Potion { id: number; name: string; level: number; cast: number }
/** Spells for one creature (Potion Making) that do something for whoever drinks them in a fight. */
export const POTIONS: Potion[] = [
  "Cure Wounds", "False Life", "Heroism", "Mage Armor", "Protection from Evil and Good", "Shield of Faith",
  "Barkskin", "Blur", "Lesser Restoration", "Mirror Image", "Haste", "Death Ward", "Fire Shield", "Greater Invisibility", "Stoneskin", "Heal", "Regenerate", "Foresight", "Protection from Energy", "Freedom of Movement", "Fly",
].map((name, id) => {
  const over: Partial<Spell> = name === "Regenerate" ? { heal: { n: 4, s: 8, flat: 15, up: 0, upFlat: 0, all: false, full: false } } : {};
  return { id, name, level: SPELLS[spellByName.get(name)!]!.level, cast: from(name, over, { potion: true }) };
});
/** A potion of this rarity. Null when no spell of its level does anything here. */
export function potion(rarity: number, dice: Dice): Potion | null {
  const rows = POTION_LEVELS[rarity]!;
  let n = dice.next() * rows.reduce((t, r) => t + r[1], 0);
  const level = rows.find((r) => (n -= r[1]) < 0)![0];
  const list = POTIONS.filter((p) => p.level === level);
  return list.length ? dice.pick(list) : null;
}
