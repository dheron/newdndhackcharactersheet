// The class abilities that are not spells: Wild Shape, Bardic Inspiration, Aura of Protection and Divine Intervention
// (Player's Handbook v3). Turn Undead is in turning.ts.
import { C } from "./abilities";
import { Weapon, levelIn, type Character } from "./character";
import type { Guard } from "./control";
import { MONSTERS, type Attack, type Monster } from "./monsters";
import { W } from "./protect";
import type { Dice } from "./rng";
import type { Damage } from "./spells";

export const GIFTS = ["aura", "inspiration", "wildshape", "divine", "scrolls", "scouting", "crafting"] as const;
export type Gift = (typeof GIFTS)[number];

// ---- Bardic Inspiration ----

export function inspirationDie(level: number): number {
  return level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : level >= 1 ? 6 : 0;
}
export const inspirations = (level: number) => (level >= 10 ? 6 : level >= 1 ? 3 : 0);

/** Counted here because saves and checks do not know the totals. The fight adds them up when it ends.
 * used and worked: on attacks, saves and checks. graced: saves made only because of a Paladin's +1. */
export const TALLY = { used: [0, 0, 0], worked: [0, 0, 0], graced: 0 };
/**
 * A roll that failed by this much: the character spends its inspiration if the die could make up for it.
 * what: 0 an attack, 1 a save, 2 a check. Returns what the die adds, or 0.
 */
export function inspired(c: Character, short: number, what: 0 | 1 | 2, dice: Dice): number {
  if (!c.inspired || short > c.inspired) return 0;
  const n = dice.d(c.inspired);
  c.inspired = 0;
  TALLY.used[what]!++;
  if (n >= short) TALLY.worked[what]!++;
  return n;
}

// ---- Wild Shape ----

/** Hit points, adjusted for AC as the Dungeon Master's Guide does, times damage a round. */
const danger = (m: Monster) => m.hp * 1.08 ** (m.ac - 14) * m.melee!.average;
/** Beasts that can fight on dry land. A swarm is not a beast but many. */
export const BEASTS = MONSTERS.filter((m) => m.type === "Beast" && !m.name.startsWith("Swarm") && m.melee && (m.walk >= 20 || m.fly)).sort((a, b) => danger(b) - danger(a));
export const ELEMENTALS = ["Air Elemental", "Earth Elemental", "Fire Elemental", "Water Elemental"].map((n) => MONSTERS.find((m) => m.name === n)!);

/** The highest Danger Level of a beast, by Druid level: the level itself up to 5th, then one more at 7th, 9th, 12th, 15th and 18th (David). */
export const FORM_DL = [0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 10, 10, 10];
/** The level a Druid can first become an elemental (David). */
export const ELEMENTAL_LEVEL = 15;
/** The beasts a Druid of this level can become, the best fighters first. Any size, swimmers too (David). */
export function beastsFor(level: number): Monster[] {
  return BEASTS.filter((m) => m.dl <= FORM_DL[level]! && (level >= 8 || !m.fly));
}
export const CHOICES = Array.from({ length: 21 }, (_, l) => beastsFor(l).slice(0, 3));
/** One of the three best beasts, or an elemental for both uses if that is stronger. */
export function chooseForm(level: number, uses: number, dice: Dice): { form: Monster; cost: number } {
  const beasts = CHOICES[level]!;
  if (level >= ELEMENTAL_LEVEL && uses >= 2) {
    const form = dice.pick(ELEMENTALS);
    if (danger(form) > danger(beasts[0]!)) return { form, cost: 2 };
  }
  return { form: dice.pick(beasts), cost: 1 };
}

/** What a Druid's own body and gear had, put away while it is transformed. */
const PUT_AWAY = ["hp", "maxHp", "ac", "saves", "scores", "ready", "things", "main", "melee", "off", "dancer", "opener", "pack", "attacks", "cleaveDl", "backstab", "critDice", "explode", "soak", "solid",
  "spellguard", "metal", "armour", "shield", "worn", "hellfire", "front", "turnAs", "charm", "ward", "small", "favoured", "maxLost", "aid", "feast",
  "proof", "missiles", "catches", "regrows", "displaces", "blinks", "unseen", "flies", "daggers", "checks"] as const;
type Own = Pick<Character, (typeof PUT_AWAY)[number]>;
export interface Shape { form: Monster; own: Own; claws: { weapon: Weapon; count: number }[]; proof: number; /** What it does once: its charge, and its roar or whirlwind. */ rushed: boolean; acted: boolean; /** The hour the form ends. Without one it ends with the fight. */ ends?: number }

const NOTHING: Character["worn"] = { main: null, melee: null, off: null, spare: null, dancer: null, opener: null, arrow: null, armour: null, shield: null };
const PROOF: Partial<Record<Guard, number>> = {
  charm: C.CHARMED | C.DOMINATED | C.SONG, fear: C.FRIGHTENED | C.FLEEING, paralysis: C.PARALYZED, stunned: C.STUNNED, sleep: C.ASLEEP, blinded: C.BLINDED, prone: C.PRONE, restrained: C.RESTRAINED, poisoned: C.POISONED,
};

/** A natural attack as a weapon. Dice of fire or poison are kept apart from the blow itself. */
function claw(a: Attack): Weapon {
  const w = new Weapon();
  w.name = a.name;
  w.hit = a.hit;
  w.bonus = a.flat;
  w.dice = 0;
  w.sides = 1;
  w.types = 7; // the importer does not say which of the three it is
  a.dice.forEach(([n, s], i) => {
    const type = a.other?.[i];
    if (!type && w.dice === 0) [w.dice, w.sides] = [n!, s!];
    else w.more.push([n!, s!, type ?? null]);
  });
  w.average = w.bonus + (w.dice * (w.sides + 1)) / 2 + w.more.reduce((t, [n, s]) => t + (n * (s + 1)) / 2, 0);
  return w;
}
export function transform(c: Character, form: Monster): void {
  const own = {} as Record<string, unknown>;
  for (const k of PUT_AWAY) own[k] = c[k];
  const claws = form.melee!.attacks.map((a) => ({ weapon: claw(a), count: a.count }));
  const soak: Partial<Record<Damage, number>> = { ...form.takes };
  // Weapons that are not magical do nothing, or half, to some elementals. A monster's own attacks count as such.
  const share = form.guard?.immune ? 0 : form.guard?.resist ? 0.5 : 1;
  if (share < 1) for (const t of ["bludgeoning", "piercing", "slashing"] as const) soak[t] = Math.min(soak[t] ?? 1, share);
  const best = claws.reduce((a, b) => (b.weapon.average > a.weapon.average ? b : a)).weapon;
  const s = form.saves;
  c.shape = { form, own: own as unknown as Own, claws, proof: form.immune.reduce((t, g) => t | (PROOF[g] ?? 0), 0), rushed: false, acted: false };
  Object.assign(c, {
    hp: form.hp, maxHp: form.hp, ac: form.ac, scores: { ...c.scores, STR: form.str, DEX: form.dex, CON: form.con },
    saves: { death: { base: s.death, bonus: 0 }, petri: { base: s.petri, bonus: 0 }, blast: { base: s.blast, bonus: 0 }, spell: { base: s.spell, bonus: 0 }, item: { base: s.item, bonus: 0 } },
    ready: [], things: [], main: best, melee: null, off: null, dancer: null, opener: null, pack: [], attacks: claws.reduce((t, x) => t + x.count, 0), cleaveDl: -1, backstab: 1, critDice: 0, explode: false,
    soak: Object.keys(soak).length ? soak : null, solid: false, spellguard: false, metal: false, armour: null, shield: false, worn: NOTHING, hellfire: false, front: true, turnAs: 0, charm: {}, ward: {}, small: form.size <= 1, favoured: "", maxLost: 0, aid: 0, feast: 0,
    // Its gear is part of the beast now and does nothing.
    dodges: false, aided: false,
    proof: 0, missiles: false, catches: false, regrows: 0, displaces: false, blinks: false, unseen: false, flies: 0, daggers: null, checks: 0,
  });
}
/** Back to its own body, with the hit points it had. What was done to the beast's body stays with the beast. */
export function revert(c: Character): void {
  const shape = c.shape!;
  // Aid cast on the beast goes on.
  const { aid } = c;
  Object.assign(c, shape.own);
  c.shape = null;
  // Aid or a feast that ended meanwhile ends for its own body too.
  for (const [k, state] of [["aid", W.AID], ["feast", W.FEAST]] as const) {
    if (!c[k] || c.wards & state) continue;
    c.maxHp = Math.max(1, c.maxHp - c[k]);
    c.hp = Math.min(c.hp, c.maxHp);
    c[k] = 0;
  }
  if (aid) {
    c.aid += aid;
    c.maxHp += aid;
  }
}

// ---- Uses ----

/** After a long rest, or for someone new. */
export function renewGifts(c: Character): void {
  c.shifts = 2;
  c.songs = inspirations(levelIn(c, "Bard"));
  c.prayed = false;
}
