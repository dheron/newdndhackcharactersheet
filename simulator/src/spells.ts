// What each modelled spell does, from the Spell Compendium. Numbers are checked against its text by simulator/tests.
// There is no map, so areas follow David's rule: the most dangerous enemy, and a 50% chance for each other one.
import { F, type Control, type Guard } from "./control";
import type { Arm } from "./arms";
import { FLY, W, type Shelter } from "./protect";
import type { Dice } from "./rng";
import { spells } from "../../src/rules";

export type Damage = "acid" | "cold" | "fire" | "lightning" | "poison" | "force" | "psychic" | "necrotic" | "radiant" | "bludgeoning" | "piercing" | "slashing";
export type SaveKind = "death" | "petri" | "blast" | "spell";
/** Dice of one damage type. up: extra dice for each `per` slot levels above the spell's own. "best": the caster picks the type. */
export interface Part { n: number; s: number; flat: number; type: Damage | "best"; up: number; per: number }
const D = (n: number, s: number, type: Part["type"], up = 0, flat = 0, per = 1): Part => ({ n, s, flat, type, up, per });

export interface Spell {
  name: string;
  level: number;
  use: "attack" | "heal" | "rest" | "control" | "react" | "guard" | "weapon" | "summon";
  /** Hits an area by David's rule. */
  area: boolean;
  /** Separate enemies the caster picks (Chain Lightning, Steel Wind Strike), and more for each higher slot. */
  picks: number;
  /** More creatures for each slot level above its own: a half is one more for every two. */
  upPicks: number;
  attack: "ranged" | "melee" | null;
  /** A melee spell attack made by something the caster sends, so it reaches anyone. */
  floats: boolean;
  /** Separate attacks or darts, and more for each higher slot. */
  rays: number;
  upRays: number;
  save: SaveKind | "item" | null;
  half: boolean;
  parts: Part[];
  /** A second effect on the same targets: Ice Knife's burst, Storm Sphere's winds. */
  burst: { save: SaveKind | "item"; parts: Part[] } | null;
  /** Damage on the target's next turn, only if it was hit or failed its save  */
  after: { parts: Part[] } | null;
  /** Goes on hurting the target at the end of its turns: until a save, or until it spends an action, or neither. */
  lasts: { parts: Part[]; until: "save" | "action" | "never" } | null;
  /** An area that stays in place. Each creature in it has a 50% chance a turn to leave (David).
   * when: it hurts at the start or the end of a creature's turn. now: it also hurts on appearing. ram: moving it hurts too.
   * parts and save: for later turns, where they differ from the first. grows: Acid Storm's damage by round. */
  stays: { when: "start" | "end"; now: boolean; ram: boolean; save: SaveKind | "item" | null; parts: Part[]; grows: boolean } | null;
  /** Holds the target, which spends its actions on Strength (or Dexterity) checks to get free. ACTION: one action, no check. */
  holds: "STR" | "STRDEX" | "ACTION" | null;
  /** The caster can do it again on later turns, using its action or for free. */
  again: { action: boolean; uses: number; upUses: number; auto: boolean; parts: Part[] | null } | null;
  /** Nothing happens on the turn it is cast. */
  slow: boolean;
  noEffect: string[];
  weakTo: string[];
  minInt: number;
  special: "drain" | "kill" | "prismatic" | "spare" | "dispel" | "calm" | "wind" | "shell" | "word" | null;
  /** What a protection spell does for characters. */
  shelter: Shelter | null;
  /** What a spell on weapon attacks does. */
  arm: Arm | null;
  /** What a control spell does to monsters. */
  control: Control | null;
  heal: { n: number; s: number; flat: number; up: number; upFlat: number; all: boolean; full: boolean } | null;
  revive: { gold: number; full: boolean } | null;
  /** Ends conditions. stone: petrification or a lost mind; otherwise paralysis or blindness. */
  cure: { gold: number; stone: boolean } | null;
  /** Gold a trap uses up. It goes off when the camp is attacked. */
  trap: number;
  /** What the simulator leaves out. */
  missing: string;
  /** Cast by a magic item. attack: the bonus on its attack rolls, or the wearer's own. breath: not a spell at all. */
  item?: { attack: number | "own"; breath: boolean; potion: boolean };
}
type Over = Partial<Omit<Spell, "again" | "lasts" | "after" | "stays">> & {
  stays?: Partial<NonNullable<Spell["stays"]>>;
  again?: Partial<NonNullable<Spell["again"]>>; lasts?: NonNullable<Spell["lasts"]>; after?: Part[];
};
export const SPELLS: Spell[] = [];
function spell(name: string, level: number, o: Over): void {
  const { again, after, stays, ...rest } = o;
  SPELLS.push({
    name, level, use: "attack", area: false, picks: 0, upPicks: 0, attack: null, floats: false, rays: 0, upRays: 0, save: null, half: false, trap: 0,
    parts: [], burst: null, lasts: null, holds: null, slow: false, noEffect: [], weakTo: [], minInt: 0, special: null, shelter: null, arm: null, control: null, heal: null, revive: null, cure: null, missing: "",
    ...rest,
    after: after ? { parts: after } : null,
    stays: stays ? { when: "start", now: false, ram: false, save: rest.burst?.save ?? rest.save ?? null, parts: rest.burst?.parts ?? rest.parts ?? [], grows: false, ...stays } : null,
    again: again ? { action: false, uses: 9, upUses: 0, auto: false, parts: null, ...again } : null,
  });
}
const area = (name: string, level: number, save: SaveKind | null, parts: Part[], o: Over = {}) => spell(name, level, { area: true, save, half: save !== null, parts, ...o });
const one = (name: string, level: number, save: SaveKind, parts: Part[], o: Over = {}) => spell(name, level, { save, half: true, parts, ...o });
const hit = (name: string, level: number, attack: "ranged" | "melee", parts: Part[], o: Over = {}) => spell(name, level, { attack, parts, ...o });
const none = { half: false };

// 1st level
area("Burning Hands", 1, "blast", [D(3, 6, "fire", 1)]);
one("Catapult", 1, "blast", [D(3, 8, "bludgeoning", 1)], { ...none, missing: "flying on to a second creature" });
hit("Chromatic Orb", 1, "ranged", [D(3, 8, "best", 1)]);
one("Dissonant Whispers", 1, "spell", [D(3, 6, "psychic", 1)], { missing: "making the target flee" });
area("Earth Tremor", 1, "blast", [D(1, 6, "bludgeoning", 1)], { ...none, missing: "knocking prone" });
hit("Ice Knife", 1, "ranged", [D(1, 10, "piercing")], { area: true, burst: { save: "blast", parts: [D(2, 6, "cold", 1)] } });
hit("Inflict Wounds", 1, "melee", [D(3, 10, "necrotic", 1)]);
spell("Magic Missile", 1, { rays: 3, upRays: 1, parts: [D(1, 4, "force", 0, 1)] });
hit("Magic Stone", 1, "ranged", [D(1, 10, "bludgeoning")], { again: { action: true, uses: 5 }, missing: "double dice against undead, and allies throwing the stones" });
hit("Ray of Sickness", 1, "ranged", [D(2, 8, "poison", 1)], { missing: "poisoning" });
hit("Shocking Grasp", 1, "melee", [D(3, 8, "lightning", 1)], { missing: "advantage against metal armour, and stopping reactions" });
area("Thunderwave", 1, "blast", [D(2, 8, "force", 1)], { missing: "the push" });
hit("Witch Bolt", 1, "ranged", [D(1, 12, "lightning", 1)], { again: { action: true, auto: true, parts: [D(1, 12, "lightning")] } });
// 2nd level
area("Aganazzar's Scorcher", 2, "blast", [D(3, 8, "fire", 1)]);
spell("Cloud of Daggers", 2, { parts: [D(4, 4, "slashing", 2)], stays: {} });
area("Dragon's Breath", 2, "blast", [D(3, 6, "best", 1)], { slow: true, again: { action: true }, missing: "giving the breath to an ally" });
one("Dust Devil", 2, "blast", [D(1, 8, "bludgeoning", 1)], { stays: { when: "end" }, again: {}, missing: "the push" });
hit("Flame Blade", 2, "melee", [D(3, 6, "fire", 1, 0, 2)], { again: { action: true } });
one("Flaming Sphere", 2, "blast", [D(2, 6, "fire", 1)], { stays: { when: "end", ram: true }, again: {} });
one("Heat Metal", 2, "spell", [D(2, 8, "fire", 1)], { again: {}, missing: "dropping the object, and disadvantage" });
one("Maximilian's Earthen Grasp", 2, "spell", [D(2, 6, "bludgeoning")], { ...none, holds: "STR", again: { action: true, auto: true } });
hit("Melf's Acid Arrow", 2, "ranged", [D(4, 4, "acid", 1)], { half: true, after: [D(2, 4, "acid", 1)] });
one("Mind Spike", 2, "spell", [D(3, 8, "psychic", 1)]);
one("Moonbeam", 2, "spell", [D(2, 10, "radiant", 1)], { stays: {}, again: { action: true }, missing: "shapechangers' disadvantage" });
one("Phantasmal Force", 2, "spell", [], { ...none, lasts: { parts: [D(1, 6, "psychic")], until: "never" }, missing: "the target spending an action to see through it" });
spell("Cordon of Arrows", 2, { rays: 4, upRays: 2, save: "blast", parts: [D(1, 6, "piercing")], missing: "arrows left over for later turns" });
hit("Scorching Ray", 2, "ranged", [D(2, 6, "fire")], { rays: 3, upRays: 1 });
area("Shatter", 2, "blast", [D(3, 8, "piercing", 1)], { weakTo: ["Construct"] });
area("Snilloc's Snowball Swarm", 2, "blast", [D(3, 6, "cold", 1)]);
hit("Spiritual Hammer", 2, "melee", [D(1, 8, "force", 1, 0, 2)], { floats: true, again: {} });
// 3rd level
area("Call Lightning", 3, "blast", [D(3, 10, "lightning", 1)], { again: { action: true, uses: 99 }, missing: "the bonus outdoors in a storm" });
area("Conjure Barrage", 3, "blast", [D(3, 8, "piercing")]);
area("Erupting Earth", 3, "blast", [D(3, 12, "bludgeoning", 1)]);
area("Fireball", 3, "blast", [D(8, 6, "fire", 1)]);
area("Lightning Bolt", 3, "blast", [D(8, 6, "lightning", 1)]);
area("Melf's Minute Meteors", 3, "blast", [D(2, 6, "fire")], { rays: 2, again: { uses: 2, upUses: 1 } });
area("Spike Growth", 3, null, [D(4, 4, "piercing")], { missing: "damage by distance: 10 ft of movement (4d4), once, is assumed" });
area("Thunder Step", 3, "blast", [D(3, 10, "force", 1)], { missing: "the teleport" });
area("Tidal Wave", 3, "blast", [D(4, 8, "bludgeoning")], { missing: "knocking prone" });
hit("Vampiric Touch", 3, "melee", [D(3, 6, "necrotic", 1)], { special: "drain", again: { action: true } });
area("Wind Wall", 3, "blast", [D(3, 8, "bludgeoning")], { missing: "blocking missiles" });
// 4th level
one("Blight", 4, "spell", [D(8, 8, "necrotic", 1)], { noEffect: ["Undead", "Construct"], weakTo: ["Plant"], missing: "maximum damage to plants" });
area("Evard's Black Tentacles", 4, "spell", [D(3, 6, "bludgeoning", 1)], { ...none, holds: "STRDEX", stays: {} });
area("Ice Storm", 4, "blast", [D(2, 8, "bludgeoning", 1), D(4, 6, "cold")]);
hit("Mordenkainen's Faithful Hound", 4, "melee", [D(4, 8, "piercing")], { floats: true, slow: true, again: { uses: 99 } });
one("Phantasmal Killer", 4, "spell", [D(4, 10, "psychic", 1)], { ...none, lasts: { parts: [D(4, 10, "psychic", 1)], until: "save" }, missing: "fear" });
area("Sickening Radiance", 4, "spell", [D(4, 10, "radiant")], { ...none, stays: {}, missing: "exhaustion" });
hit("Storm Sphere", 4, "ranged", [D(4, 6, "lightning", 1)], { area: true, burst: { save: "blast", parts: [D(2, 6, "bludgeoning", 1)] }, stays: { when: "end" }, again: {} });
area("Vitriolic Sphere", 4, "blast", [D(10, 4, "acid", 2)], { after: [D(5, 4, "acid")] });
area("Wall of Fire", 4, "blast", [D(5, 8, "fire", 1)], { stays: { when: "end", now: true, save: null } });
// 5th level
hit("Bigby's Hand", 5, "melee", [D(4, 8, "force", 2)], { floats: true, again: {}, missing: "every use but Clenched Fist" });
area("Cloudkill", 5, "spell", [D(5, 8, "poison", 1)], { stays: {} });
area("Cone of Cold", 5, "blast", [D(8, 8, "cold", 1)]);
area("Conjure Volley", 5, "blast", [D(8, 8, "piercing")]);
area("Dawn", 5, "spell", [D(4, 10, "radiant")], { weakTo: ["Undead", "Ooze"], stays: {}, again: { action: true } });
area("Destructive Wave", 5, "blast", [D(5, 6, "bludgeoning"), D(5, 6, "radiant")], { missing: "knocking prone" });
area("Flame Strike", 5, "blast", [D(4, 6, "fire", 1), D(4, 6, "radiant")]);
one("Immolation", 5, "blast", [D(8, 6, "fire")], { lasts: { parts: [D(4, 6, "fire")], until: "action" } });
area("Insect Plague", 5, "spell", [D(4, 10, "piercing", 1)], { stays: {} });
hit("Steel Wind Strike", 5, "melee", [D(6, 10, "force")], { picks: 5, floats: true });
area("Synaptic Static", 5, "spell", [D(8, 6, "psychic")], { minInt: 3, missing: "muddling" });
one("Wrath of Nature", 5, "blast", [D(3, 8, "bludgeoning")], { ...none, again: {}, missing: "every use but Rocks" });
// 6th level
area("Blade Barrier", 6, "blast", [D(6, 10, "slashing")], { stays: {}, missing: "cover" });
one("Chain Lightning", 6, "spell", [D(10, 8, "lightning")], { picks: 4, upPicks: 1 });
area("Circle of Death", 6, "death", [D(8, 6, "necrotic", 2)]);
one("Disintegrate", 6, "death", [D(10, 6, "force", 3, 40)]);
one("Harm", 6, "death", [D(14, 6, "necrotic")], { special: "spare" });
one("Mental Prison", 6, "spell", [D(5, 10, "psychic")], { ...none, noEffect: ["Undead", "Construct"], missing: "the prison, and 10d10 for breaking out of it" });
area("Otiluke's Freezing Sphere", 6, "blast", [D(10, 6, "cold", 1)]);
area("Sunbeam", 6, "spell", [D(6, 8, "radiant")], { weakTo: ["Undead", "Ooze"], again: { action: true }, missing: "blinding" });
area("Wall of Ice", 6, "blast", [D(10, 6, "cold", 2)], { missing: "the wall itself" });
area("Wall of Thorns", 6, "spell", [D(7, 8, "piercing", 1)], { stays: { when: "end", now: true, parts: [D(7, 8, "slashing", 1)] }, missing: "the wall itself" });
// 7th level
area("Acid Storm", 7, "spell", [D(2, 8, "acid", 1)], { lasts: { parts: [D(2, 8, "acid")], until: "action" }, stays: { grows: true } });
hit("Crown of Stars", 7, "ranged", [D(4, 12, "radiant")], { again: { uses: 6, upUses: 2 } });
one("Finger of Death", 7, "death", [D(7, 8, "necrotic", 0, 30)], { missing: "raising a zombie" });
area("Fire Storm", 7, "blast", [D(7, 10, "fire")]);
hit("Mordenkainen's Sword", 7, "melee", [D(3, 10, "force")], { floats: true, again: {} });
area("Prismatic Spray", 7, "blast", [], { special: "prismatic" });
area("Sunburst", 7, "blast", [D(12, 6, "radiant")], { weakTo: ["Undead", "Ooze"], missing: "blinding" });
area("Whirlwind", 7, "spell", [D(10, 6, "bludgeoning")], { holds: "STRDEX", again: {}, missing: "falling damage" });
// 8th and 9th level
area("Abi-Dalzim's Horrid Wilting", 8, "spell", [D(12, 8, "necrotic", 2)], { noEffect: ["Undead", "Construct"], weakTo: ["Plant"] });
spell("Feeblemind", 8, { parts: [D(4, 6, "psychic")], missing: "the loss of Intelligence and Charisma" });
area("Incendiary Cloud", 8, "spell", [D(10, 8, "fire")], { stays: { when: "end", now: true } });
area("Meteor Swarm", 9, "blast", [D(20, 6, "fire"), D(20, 6, "bludgeoning")]);
spell("Power Word Kill", 9, { special: "kill" });
area("Weird", 9, "spell", [], { ...none, lasts: { parts: [D(4, 10, "psychic")], until: "save" }, missing: "fear" });

// Healing. use "heal": in a fight. use "rest": too slow for a fight, so only between them.
const heal = (name: string, level: number, n: number, s: number, o: { flat?: number; up?: number; upFlat?: number; all?: boolean; full?: boolean } = {}, over: Over = {}) =>
  spell(name, level, { use: "heal", heal: { n, s, flat: 0, up: 0, upFlat: 0, all: false, full: false, ...o }, ...over });
heal("Cure Wounds", 1, 1, 8, { up: 1 });
heal("Goodberry", 1, 0, 0, { flat: 10 }, { use: "rest", missing: "eating berries during a fight, or keeping them" });
heal("Prayer of Healing", 2, 2, 8, { up: 1, all: true }, { use: "rest" });
heal("Aura of Vitality", 3, 2, 6, {}, { again: {} });
heal("Life Transference", 3, 8, 8, { up: 2 });
heal("Mass Healing Word", 3, 3, 4, { up: 1, all: true });
spell("Revivify", 3, { use: "heal", revive: { gold: 300, full: false } });
heal("Mass Cure Wounds", 5, 4, 8, { up: 1, all: true });
spell("Raise Dead", 5, { use: "rest", revive: { gold: 500, full: false } });
heal("Heal", 6, 0, 0, { flat: 70, upFlat: 10 });
heal("Regenerate", 7, 4, 8, { flat: 15, full: true }, { use: "rest" });
spell("Resurrection", 7, { use: "rest", revive: { gold: 1000, full: true } });
spell("Lesser Restoration", 2, { use: "heal", cure: { gold: 0, stone: false }, missing: "disease and poison" });
spell("Greater Restoration", 5, { use: "heal", cure: { gold: 100, stone: true }, missing: "exhaustion, charms and lost ability scores" });

// Control: what each does to monsters. A minute is 10 rounds. An hour or more is longer than any fight.
const MINUTE = 10;
/** Spells with no duration in the Compendium: what they did stays when the caster is killed. */
export const OUTLASTS = new Set(["Find Steed", "Find Greater Steed", "Time Stop", "Pyrotechnics", "Scatter", "Divine Word", "Vitriolic Sphere", "Ray of Sickness", "Heroes' Feast", "Animate Dead", "Create Undead", "Melf's Acid Arrow"]);
const TEN_MINUTES = 100;
const HOUR = 600;
const HOURS = Infinity;
type Hold = Partial<Control> & { state?: number };
const control = (name: string, level: number, save: SaveKind | null, k: Hold, over: Over = {}) =>
  spell(name, level, { use: "control", save, control: { state: 0, rounds: MINUTE, tags: [], ...k }, ...over });
const wide: Over = { area: true };
/** One creature, and one more for each higher slot. */
const more: Over = { picks: 1, upPicks: 1 };
/** One creature, and one more for every two slot levels (David, 2026-12-27). */
const fewer: Over = { picks: 1, upPicks: 0.5 };
const breathless = ["Undead", "Construct", "Elemental"];
const human = ["Humanoid"];
const charmed = { state: F.CHARMED, tags: ["charm"] as Guard[], wary: true, rounds: HOURS };
const ruled = { state: F.DOMINATED, tags: ["charm"] as Guard[], wary: true };
const slumber = { state: F.ASLEEP, tags: ["sleep"] as Guard[], fragile: true, shake: true };
const pinned = { tags: ["restrained"] as Guard[] };
// 1st level
control("Animal Friendship", 1, "spell", { ...charmed, wary: false, only: ["Beast"], maxInt: 3, fragile: true });
control("Bane", 1, "spell", { state: F.BANED }, { picks: 3, upPicks: 1 });
control("Cause Fear", 1, "spell", { state: F.FRIGHTENED, tags: ["fear"] }, more);
control("Charm Mammal", 1, "spell", { ...charmed, mammals: true }, more);
control("Charm Person", 1, "spell", { ...charmed, only: human }, more);
control("Color Spray", 1, null, { state: F.BLINDED, tags: ["blinded"], rounds: 1, pool: { n: 6, s: 10, up: 2 } }, wide);
control("Command", 1, "spell", { state: F.STALLED, rounds: 1 }, { ...more, missing: "words other than halt" });
control("Compelled Duel", 1, "spell", { state: F.DUELLING }, { missing: "the 30 ft limit" });
control("Entangle", 1, "spell", pinned, { ...wide, holds: "STR" });
control("Faerie Fire", 1, "spell", { state: F.OUTLINED }, wide);
control("Grease", 1, "spell", { state: F.PRONE, tags: ["prone"], rounds: 2 }, { ...wide, stays: { when: "end", now: true }, missing: "setting it on fire" });
control("Sleep", 1, null, { ...slumber, pool: { n: 5, s: 8, up: 2 } }, wide);
control("Tasha's Hideous Laughter", 1, "spell", { state: F.STALLED | F.PRONE }, { minInt: 4 });
// 2nd level
control("Blindness/Deafness", 2, "spell", { state: F.BLINDED, tags: ["blinded"] }, { ...more, missing: "deafness" });
spell("Calm Emotions", 2, { use: "control", special: "calm", missing: "making enemies indifferent, which ends as soon as one of them is hurt" });
control("Charm Person or Mammal", 2, "spell", { ...charmed, only: human, mammals: true }, more);
control("Crown of Madness", 2, "spell", { state: F.DOMINATED, tags: ["charm"], only: human, rounds: 1, maintain: true }, { again: { action: true } });
control("Hold Person", 2, "death", { state: F.PARALYZED, tags: ["paralysis"], only: human }, fewer);
// On an enemy, or on one of the party, whom it keeps out of reach as Fly does (David).
control("Levitate", 2, "spell", { state: F.ALOFT, rounds: TEN_MINUTES, maxSize: 2 }, { shelter: { state: FLY, when: "fight", lasts: TEN_MINUTES, who: "ally", n: 1, up: 0, gold: 0 }, missing: "weight: Medium and smaller creatures are taken to weigh 500 lb or less" });
control("Pyrotechnics", 2, "spell", { state: F.BLINDED, tags: ["blinded"], rounds: 1 }, { ...wide, missing: "smoke; the party is taken to carry a flame" });
control("Ray of Enfeeblement", 2, "spell", { state: F.ENFEEBLED });
control("Silence", 2, null, { rounds: TEN_MINUTES }, { ...wide, stays: { save: null }, missing: "deafness" });
control("Stinking Cloud", 2, "spell", { state: F.STALLED, tags: ["poisoned"], rounds: 1 }, { ...wide, stays: {}, noEffect: breathless, missing: "blocking sight" });
spell("Warding Wind", 2, { use: "control", special: "wind", missing: "everything but ranged attacks" });
control("Web", 2, "spell", pinned, { ...wide, holds: "STR", stays: {}, missing: "burning the webs" });
// 3rd level
control("Bestow Curse", 3, "spell", { state: F.CURSED }, { missing: "every curse but the wasted action" });
spell("Counterspell", 3, { use: "react" });
spell("Dispel Magic", 3, { use: "control", special: "dispel", missing: "ending spells on enemies" });
control("Fear", 3, "spell", { state: F.FLEEING, tags: ["fear"] }, { ...wide, missing: "dropping what it holds" });
control("Hold Animal", 3, "death", { state: F.PARALYZED, tags: ["paralysis"], only: ["Beast"] }, more);
control("Hypnotic Pattern", 3, "spell", { state: F.TRANCE, tags: ["charm"], fragile: true, shake: true }, wide);
control("Sleet Storm", 3, "spell", { state: F.PRONE, tags: ["prone"], rounds: 2 }, { ...wide, stays: {}, missing: "blocking sight" });
control("Slow", 3, "spell", { state: F.SLOWED, slows: true }, { picks: 6 });
control("Suggestion", 3, "spell", { state: F.GONE, rounds: HOURS }, { minInt: 6, missing: "wording: the target is told to leave, and does" });
spell("Wall of Water", 3, { use: "control", special: "wind", missing: "everything but ranged attacks" });
// 4th level
control("Banishment", 4, "spell", { state: F.GONE, shaken: true, home: true }, more);
control("Charm Monster", 4, "spell", charmed, more);
control("Compulsion", 4, "spell", { state: F.AWAY, all: true });
control("Confusion", 4, "spell", { state: F.CONFUSED }, wide);
control("Dominate Beast", 4, "spell", { ...ruled, only: ["Beast"] });
control("Elemental Bane", 4, "spell", { state: F.LAID_OPEN }, more);
control("Hold Plant", 4, "death", { state: F.STALLED, only: ["Plant", "Green Slime"] }, { picks: 4 });
control("Otiluke's Resilient Sphere", 4, "spell", { state: F.GONE, maxSize: 3 });
control("Polymorph", 4, "petri", { state: F.GONE, tags: ["polymorph"], shape: true, rounds: HOURS }, { missing: "the beast itself: it is taken to be harmless and left alone" });
control("Watery Sphere", 4, "spell", { ...pinned, maxSize: 2, most: 4 }, { ...wide, holds: "STR", missing: "carrying them off" });
// 5th level
spell("Antilife Shell", 5, { use: "control", special: "shell", missing: "being cast by someone in the front line" });
spell("Control Winds", 5, { use: "control", special: "wind", missing: "Downdraft and Updraft" });
control("Dominate Person", 5, "spell", { ...ruled, only: human });
control("Hold Monster", 5, "death", { state: F.PARALYZED, tags: ["paralysis"] }, { ...fewer, noEffect: ["Undead"] });
control("Telekinesis", 5, "spell", { state: F.RESTRAINED | F.AWAY, ...pinned, rounds: 1, maxSize: 4 }, { again: { action: true, uses: 99 }, missing: "moving objects" });
control("Transmute Rock", 5, "spell", { ...pinned, rounds: HOURS }, { ...wide, holds: "ACTION", missing: "every use but mud on the ground, and saves on later turns" });
control("Wall of Force", 5, null, { state: F.GONE, rounds: TEN_MINUTES }, { ...wide, missing: "every shape but a dome over enemies" });
// 6th level
control("Eyebite", 6, "spell", { ...slumber, once: true }, { again: { action: true }, missing: "every effect but Asleep" });
control("Flesh to Stone", 6, "petri", { forGood: true, tags: ["petrified"], shape: true }, { noEffect: ["Construct", "Elemental", "Ooze", "Plant", "Undead"], missing: "what counts as flesh: constructs, elementals, oozes, plants and undead are taken not to" });
control("Mass Suggestion", 6, "spell", { state: F.GONE, rounds: HOURS }, { picks: 12, minInt: 6, missing: "wording: the targets are told to leave, and do" });
control("Otto's Irresistible Dance", 6, null, { state: F.DANCING, tags: ["charm"] });
control("Scatter", 6, "spell", { state: F.ALOFT, rounds: 2 }, { picks: 5, missing: "speed: enemies are taken to need two turns to come back 120 ft" });
// 7th level
control("Divine Word", 7, "death", { all: true }, { special: "word", missing: "deafness" });
control("Forcecage", 7, null, { state: F.GONE, rounds: HOURS, gold: 1500 }, { missing: "the gaps between the bars of the larger cage" });
control("Power Word Pain", 7, null, { state: F.PAINED, tags: ["charm"], maxHp: 100, rounds: [1, 4] });
control("Power Word Stun", 7, null, { state: F.STUNNED, tags: ["stunned"], maxHp: 150, rounds: [1, 4] });
control("Reverse Gravity", 7, "blast", { state: F.ALOFT }, { ...wide, missing: "falling damage, as ceilings have no height" });
// 8th and 9th level
control("Dominate Monster", 8, "spell", { ...ruled, rounds: HOURS });
control("Maze", 8, null, { state: F.GONE, tags: ["maze"], maze: true, rounds: TEN_MINUTES });
control("Mass Polymorph", 9, "petri", { state: F.GONE, tags: ["polymorph"], shape: true, rounds: HOURS }, { picks: 10, missing: "the beasts themselves: they are taken to be harmless and left alone" });
control("True Polymorph", 9, "petri", { forGood: true, tags: ["polymorph"], shape: true }, { missing: "every use but turning an enemy into an object" });

// Protection. A minute is 10 rounds. Those that last an hour or more are cast between fights and kept up.
const guard = (name: string, level: number, state: number, o: Partial<Shelter>, missing = "") =>
  spell(name, level, { use: "guard", shelter: { state, when: "fight", lasts: MINUTE, who: "ally", n: 1, up: 0, gold: 0, ...o }, missing });
guard("Mage Armor", 1, W.MAGE, { when: "before", lasts: 8 });
guard("Shield", 1, 0, { when: "react", lasts: 1, who: "self" });
guard("Bless", 1, W.BLESS, { n: 3, up: 1 });
guard("False Life", 1, W.LIFE, { when: "before", lasts: 1, who: "self" });
guard("Heroism", 1, W.HERO, { up: 1 });
guard("Enhance Ability", 1, W.LIFE, { when: "before", lasts: 1 }, "every ability but Constitution, for its temporary hit points");
guard("Protection from Evil and Good", 1, W.HOLY, { lasts: TEN_MINUTES });
guard("Shield of Faith", 1, W.FAITH, { lasts: TEN_MINUTES });
guard("Invisibility", 2, W.HIDDEN, { when: "before", lasts: 1, up: 1 }, "scouting: it is cast on whoever can Backstab");
guard("Aid", 2, W.AID, { when: "before", lasts: 8, n: 3 });
guard("Barkskin", 2, W.BARK, { when: "before", lasts: 1 });
// Set before a long rest, and set off by whatever comes upon the camp.
spell("Glyph of Warding", 3, { use: "rest", area: true, save: "blast", half: true, parts: [D(5, 8, "best", 1)], trap: 200, missing: "storing a spell, and glyphs anywhere but around a camp" });
spell("Symbol", 7, { use: "rest", area: true, save: "death", half: true, parts: [D(10, 10, "necrotic")], trap: 1000, missing: "every effect but Death" });
guard("Contingency", 6, 0, { when: "react", lasts: 240, who: "self", gold: 1500 }, "any condition but the start of a dangerous fight");
guard("Time Stop", 9, 0, { who: "self" }, "using the turns for anything but protection and summoning");
guard("Blur", 2, W.BLUR, { who: "self" });
guard("Mirror Image", 2, W.IMAGES, { who: "self" });
guard("Fly", 3, FLY, { lasts: TEN_MINUTES, up: 1 }, "falling when it ends");
guard("Haste", 3, W.HASTE, {}, "every use of the extra action but an attack, and the turn lost at the end");
guard("Prayer", 3, W.PRAYER, { n: 99 });
guard("Death Ward", 4, W.DEATH, { when: "before", lasts: 8 });
guard("Fire Shield", 4, W.FIRE, { lasts: TEN_MINUTES, who: "self", up: 1 });
guard("Greater Invisibility", 4, W.UNSEEN, {});
guard("Stoneskin", 4, W.STONE, { when: "before", lasts: 1, gold: 100 });
guard("Protection from Poison", 2, W.POISON, { lasts: HOUR }, "ending a poison already at work");
guard("Warding Bond", 2, W.BOND, { when: "before", lasts: 1 }, "the pair of platinum rings, worth 50 gp each and not used up");
guard("Beacon of Hope", 3, W.HOPE, { n: 99 });
guard("Blink", 3, W.BLINK, { who: "self" });
guard("Intellect Fortress", 3, W.INTEL, { lasts: HOUR, up: 1 });
guard("Protection from Energy", 3, W.ENERGY, { lasts: HOUR });
guard("Protection from Normal Missiles", 3, W.ARROWS, { lasts: TEN_MINUTES });
guard("Aura of Life", 4, W.LIVING, { lasts: TEN_MINUTES, who: "self", n: 99 });
guard("Aura of Purity", 4, W.PURITY, { lasts: TEN_MINUTES, who: "self", n: 99 });
guard("Freedom of Movement", 4, W.FREE, { lasts: HOUR });
guard("Minor Globe of Invulnerability", 4, 0, { who: "self" }, "everyone but the caster's own line");
guard("Circle of Power", 5, W.CIRCLE, { lasts: TEN_MINUTES, who: "self", n: 99 }, "magical effects that are not spells");
guard("Dispel Evil and Good", 5, W.BANISH, { who: "self" }, "Break Enchantment");
guard("Mislead", 5, W.UNSEEN, { lasts: HOUR, who: "self" }, "the double");
guard("Globe of Invulnerability", 6, 0, { who: "self" }, "everyone but the caster's own line");
guard("Heroes' Feast", 6, W.FEAST, { when: "before", lasts: 24, n: 12, gold: 1000 });
guard("Primordial Ward", 6, W.ENERGY, { who: "self" });
guard("Mind Blank", 8, W.MIND, { when: "before", lasts: 24 });
guard("Shapechange", 9, 0, { lasts: HOUR, who: "self" }, "changing again on later turns, and what the form does besides its attacks");
guard("Foresight", 9, W.SIGHT, { when: "before", lasts: 8 }, "never being surprised");

// Weapon spells. Most include one weapon attack as part of casting them.
type ArmOver = Partial<Omit<Arm, "burst">> & { burst?: Partial<NonNullable<Arm["burst"]>> };
const arm = (name: string, level: number, mode: Arm["mode"], how: Arm["how"], parts: Part[], o: ArmOver = {}, missing = "") =>
  spell(name, level, { use: "weapon", missing, arm: { mode, how, parts, who: "self", when: "fight", lasts: MINUTE, strike: true, own: false, save: null, then: null, hone: null, edge: false, attacks: 0, shots: 0, temp: 0, uses: 0, upUses: 0, ...o, burst: o.burst ? { parts: [], save: null, all: false, ...o.burst } : null } });
const foul = { save: "spell" } as const;
arm("Divine Favor", 1, "hits", "any", [D(1, 4, "radiant")]);
arm("Ensnaring Strike", 1, "next", "any", [], { ...foul, then: "vines" });
arm("Hail of Thorns", 1, "next", "ranged", [], { burst: { parts: [D(1, 10, "piercing", 1)], save: "blast", all: true } });
arm("Hunter's Mark", 1, "mark", "any", [D(1, 6, "slashing")], { lasts: HOUR, own: true });
arm("Searing Smite", 1, "next", "melee", [D(1, 6, "fire", 1)], { then: "fire" });
arm("Thunderous Smite", 1, "next", "melee", [D(2, 6, "force")], { ...foul, then: "prone" }, "the push");
arm("Wrathful Smite", 1, "next", "melee", [D(1, 6, "psychic")], { ...foul, then: "fear" }, "the Wisdom check to shake off the fear");
arm("Zephyr Strike", 1, "shot", "any", [D(1, 8, "force")], { edge: true }, "speed");
arm("Enlarge/Reduce", 1, "hits", "any", [D(1, 4, "slashing")], { who: "ally", own: true, strike: false }, "shrinking an enemy");
arm("Branding Smite", 2, "next", "any", [D(2, 6, "radiant", 1)]);
arm("Magic Weapon", 2, "hits", "any", [], { when: "before", lasts: 24, who: "ally", strike: false, hone: { steps: [2, 4], damage: true } });
arm("Blinding Smite", 3, "next", "melee", [D(3, 8, "radiant")], { ...foul, then: "blind" });
arm("Crusader's Mantle", 3, "hits", "any", [D(1, 4, "radiant")], { who: "party", strike: false });
arm("Elemental Weapon", 3, "hits", "any", [D(1, 4, "best")], { when: "before", lasts: 1, who: "ally", strike: false, hone: { steps: [2, 4], damage: false } });
arm("Flame Arrows", 3, "quiver", "ranged", [D(1, 6, "fire")], { lasts: HOUR, who: "ally", uses: 12, upUses: 2 });
arm("Lightning Arrow", 3, "shot", "ranged", [D(4, 8, "lightning", 1)], { burst: { parts: [D(2, 8, "lightning", 1)] } });
arm("Staggering Smite", 4, "next", "melee", [D(4, 6, "psychic")], { ...foul, then: "stagger" }, "stopping reactions");
arm("Banishing Smite", 5, "next", "any", [D(5, 10, "force")], { then: "banish" });
arm("Holy Weapon", 5, "hits", "any", [D(2, 8, "radiant")], { lasts: HOUR, who: "ally" }, "the burst that ends it");
arm("Swift Quiver", 5, "hits", "ranged", [], { shots: 2 });
arm("Tenser's Transformation", 6, "hits", "any", [D(2, 12, "force")], { lasts: TEN_MINUTES, strike: false, edge: true, attacks: 2, temp: 50 }, "armour and weapons the caster does not carry, and the save against exhaustion");
arm("Tasha's Otherworldly Guise", 6, "hits", "any", [D(2, 6, "radiant")], { strike: false, attacks: 2 }, "flying, and the 500 gp object, which is not used up");
spell("Absorb Elements", 1, { use: "react", missing: "elemental damage that comes with a weapon or claw" });

// Creatures that fight for the party. What appears is in summons.ts.
const SPECIAL = "what the creatures do besides their attacks";
for (const [name, level, missing] of [
  ["Animate Dead", 3, SPECIAL], ["Conjure Animals", 3, SPECIAL],
  ["Find Steed", 2, "riding it: it fights beside the Paladin"], ["Find Greater Steed", 4, "riding it: it fights beside the Paladin. The Monster Manual has no pegasus or saber-toothed tiger"], ["Giant Insect", 4, `${SPECIAL}, and finding the insects: they are taken to be there`], ["Animate Objects", 5, "finding the objects: they are taken to be there"],
  ["Conjure Elemental", 5, SPECIAL], ["Danse Macabre", 5, SPECIAL], ["Create Undead", 6, `${SPECIAL}, and waiting for night`],
] as const) spell(name, level, { use: "summon", missing });

/** Weapon and summoning spells that are not modelled, and why. */
export const NOT_USED: Record<string, string> = {
  Simulacrum: "a copy of a whole character, for a Wizard of 13th level or more with 12 hours to spare",
  Shillelagh: "no character here fights with a club or an ordinary quarterstaff",
  "Alter Self": "claws of 1d6 are no better than the weapon in hand",
  "Conjure Minor Elementals": "the Monster Manual has no elemental of DL 2 or lower",
  "Conjure Woodland Beings": "the Monster Manual has no fey of DL 2 or lower",
  "Conjure Celestial": "the Monster Manual has no celestial of DL 5 or lower",
  "Summon Celestial": "the Spell Compendium has no stat block for the spirit",
  "Planar Ally": "a bargain that the DM decides, and ten minutes to cast",
};

/** Protection spells that do nothing here, and why. */
const MAP = "moves the caster, and there is no map";
export const NOT_YET: Record<string, string> = {
  "Misty Step": MAP, "Dimension Door": MAP, "Far Step": MAP,
  "Magic Circle": "takes a minute to cast, and needs a map",
  Sanctuary: "ends when the one it protects fights back, and everyone here does",
  "Mass Invisibility": "a 7th level slot for one attack each with advantage: a caster who has one has better uses for it",
};

/** The class spells, then those that magic items cast (devices.ts adds them). Fights use this list. */
export const CASTS: Spell[] = [...SPELLS];
/** The spells on each class's list. */
const LISTS = new Map(Object.entries(spells).map(([cls, c]) => [cls, new Set(Object.values(c!.levels).flat())]));
export const onList = (cls: string, spell: string) => LISTS.get(cls)?.has(spell) ?? false;
/** Every spell of each level on any class's list, built or not: what a scroll or a wand can hold. */
export const EVERY: string[][] = Array.from({ length: 10 }, (_, l) => [...new Set(Object.values(spells).flatMap((c) => (l ? (c!.levels[String(l)] ?? []) : [])))].sort());
export const spellByName = new Map(SPELLS.map((s, i) => [s.name, i]));
/** Damage, healing and control spells that are not modelled, and why. */
export const NOT_MODELLED: Record<string, string> = {
  "Prismatic Wall": "only hurts what walks through it",
  Tsunami: "takes a minute to cast",
  "Wall of Sand": "deals no damage",
  Reincarnate: "marked NEEDS DESIGN in the Spell Compendium",
  Darkness: "blinds both sides alike without a map",
  "Fog Cloud": "blinds both sides alike without a map",
  Earthbind: "nothing flies in the simulator",
  "Gust of Wind": "only pushes, and there is no map",
  "Grasping Vine": "only pulls, and there is no map",
  "Plant Growth": "only slows movement, and there is no map",
  "Control Water": "needs a body of water",
  "Wall of Stone": "needs a map: enemies go round it or break through",
  "Antimagic Field": "shuts off the party's own magic as much as the enemy's, and needs a map",
  Imprisonment: "takes a minute to cast",
  "Soul Cage": "cast when a humanoid dies, not on the caster's turn",
};

const extra = (p: Part, above: number) => p.up * Math.floor(above / p.per);
export const rollPart = (dice: Dice, p: Part, above: number, crit: boolean) => dice.roll((p.n + extra(p, above)) * (crit ? 2 : 1), p.s) + p.flat;
export const averagePart = (p: Part, above: number) => ((p.n + extra(p, above)) * (p.s + 1)) / 2 + p.flat;
