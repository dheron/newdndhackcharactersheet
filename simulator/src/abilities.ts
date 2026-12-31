// What each monster ability does in a fight, from David's Monster Manual. Names and numbers only; the wording stays there.
// simulator/tools/check-abilities.mjs compares the numbers with the manual. Tests check that no ability is forgotten.
import data from "../data/monsters.json";
import { CHANGES, RULINGS, adjust } from "./changes";
import type { Damage, SaveKind } from "./spells";
import { C } from "./states";

export { C };


/** Dice of damage: count, sides, flat. */
export type Dmg = readonly [n: number, s: number, flat: number, type: Damage];
export type Tag = "poison" | "charm" | "fear" | "sleep" | "mind" | "cold" | "fire" | "lightning";

/** A condition a monster causes, and how it ends. */
export interface Ail {
  state: number;
  /** Rounds it lasts: a number or dice. 1 is until the end of the character's next turn. Default: until it ends some other way. */
  rounds?: number | readonly [number, number];
  /** A save at the end of each of the character's turns ends it. */
  repeat?: SaveKind;
  /** Failing that save turns the character to stone. */
  stone?: boolean;
  /** An action and a Strength check end it (David: every escape takes an action). */
  escape?: boolean;
  /** The action is this save instead of a Strength check. */
  resave?: SaveKind;
  /** That check has disadvantage. */
  stuck?: boolean;
  /** Broken by hitting it, by the character or an ally, instead of a check. */
  web?: { ac: number; hp: number };
  /** An ally can pull the character out with an action and a Strength check, and takes this. */
  pull?: Dmg;
  /** Damage each round, at the start of the monster's turn or of the character's own. */
  dot?: { dmg: Dmg; on: "foe" | "own"; /** Another kind of damage with it. */ also?: Dmg };
  /** Ends when the character takes damage. */
  fragile?: boolean;
  /** An ally can end it with an action. */
  shake?: boolean;
  /** An ally can use an action to give another save against it, with advantage (David). */
  urge?: SaveKind;
  /** Another save each time the character takes damage. */
  jars?: SaveKind;
  /** Another save each time the monster that did it takes damage. */
  shaken?: SaveKind;
  /** Ends if the character deals this much damage to the monster in one turn (swallowed). */
  expel?: number;
  /** Frightened too, as long as it lasts. */
  scares?: boolean;
  /** How many characters it can do this to at once. */
  limit?: number;
  /** The armour loses 1 AC each round too. */
  corrodes?: boolean;
}

/** What happens to one character: maybe a save, then damage, conditions and odd effects. */
export interface Effect {
  /** item: the magic item save. */
  save?: SaveKind | "item" | "STR";
  mod?: number;
  tag?: Tag;
  dmg?: Dmg;
  /** Half damage on a success. */
  half?: boolean;
  ail?: Ail;
  /** A second condition with the first. */
  also?: Ail;
  /** Failing the save by this much gives `worse` instead. */
  by?: number;
  worse?: "stone" | "drop" | Ail;
  /** drain: hit point maximum lost equal to the hit's damage. feed: the monster regains them too. str: 1d4 Strength lost. */
  odd?: "drain" | "feed" | "str" | "curse" | "rot" | "armour" | "rust" | "die" | "mindless" | "strip" | "stable" | "banshee" | "devour" | "halve" | "zero" | "disease" | "unravel";
  /** Only someone it is already holding. */
  holding?: boolean;
  /** Only a Small character. */
  small?: boolean;
  /** Elves are not affected. */
  noElf?: boolean;
  /** What follows a failed save, or a hit with no save. */
  then?: Effect;
  /** Disadvantage on the save in metal armour. */
  metal?: boolean;
  /** Advantage on the save for everyone (charm in a fight), or for elves. */
  edge?: "all" | "elf";
}
/** An effect of an attack that hits. on: the attack's name. crit: only on a critical. */
export interface Rider { on: string; effect: Effect; crit?: boolean }

export interface Act {
  effects: Effect[];
  /** two: two random characters (David). one: one character. all: everyone. held: everyone it holds. three: beholder rays. */
  reach: "two" | "one" | "all" | "held" | "rays" | "ray";
  /** Uses a fight. Default: any number. */
  uses?: number;
  /** Comes back on this or higher on a d6. */
  recharge?: number;
  /** Takes effect at the start of the monster's next turn. */
  delay?: boolean;
  /** Whoever resists one of these monsters resists them all. */
  flock?: boolean;
  /** Takes no action. */
  free?: boolean;
  /** Only when the party was surprised, before its first turn. */
  ambush?: boolean;
  /** An attack roll of its own for each target: bonus, and how many. */
  shots?: { hit: number; n: number; d: number; melee?: boolean };
  /** Whoever succeeds is immune to this monster's ability from then on. */
  immune?: boolean;
  /** That lasts only until the start of the character's next turn. */
  brief?: boolean;
  /** Only while it holds nobody. */
  single?: boolean;
  /** One attack of this name with it. */
  strikes?: string;
  /** Repeats the whole thing this many times. */
  times?: number;
}
export interface Aura { effect: Effect; reach: "all" | "front"; immune?: boolean; /** The manual says that each one counts, so it does add up. Stops while the monster sleeps. */ each?: boolean; /** Characters look away instead. */ gaze?: boolean; at?: "end" }
export type Pick = { cost: number } & ({ attack: string; prone?: boolean } | { act: string } | { crush: string } | { recharge: true } | { spell: number } | { hurl: Dmg } | { command: true });

export interface Kit {
  hit: Rider[];
  acts: Record<string, Act>;
  auras: Record<string, Aura>;
  /** Everyone, once, when the fight begins. */
  presence?: Effect;
  /** Advantage on attacks: with an ally beside the target; against the hurt; against the prone and those at half hit points; against someone alone in front; always, at a price; at half hit points; on the first attack each turn; on every attack of its first turn; against whoever killed the one it came from. */
  edge: ("pack" | "hurt" | "weak" | "duel" | "reckless" | "bloodied" | "first" | "emerges" | "grudge")[];
  /** First attack turn of the fight only. */
  charge?: { on: string; dmg?: Dmg; prone?: boolean; hit?: number; edge?: boolean; again?: string; /** How many more of those. */ rakes?: number; /** An attack of its own. swap: in place of the first one. replaces: this attack is not made that turn. */ extra?: { hit: number; dmg: Dmg; swap?: boolean; replaces?: string }; /** From the air, so it can do it again and again. */ dive?: boolean };
  /** Extra damage once a turn: with an ally beside the target, against someone hurt, or with advantage (every hit). */
  bonus?: { when: "ally" | "hurt" | "edge" | "bloodless" | "prone"; dmg: Dmg; every?: boolean; /** Only this attack. */ on?: string };
  /** Extra damage on a hit, once a turn, this many times a fight. */
  smite?: { n: number; dmg: Dmg };
  /** Heals the worst hurt monster by touch, itself included: how many times, and the dice. */
  touch?: { n: number; dice: readonly [number, number] };
  /** A reaction when it is hit: another monster beside it is hit instead. */
  cover?: boolean;
  /** A reaction when another kind of monster beside it is hit: it is hit instead. */
  bodyguard?: boolean;
  /** Armour Class for other kinds of monster beside it. */
  wall?: number;
  /** Everyone's saves are worse while it can act. */
  gloom?: number;
  /** Characters' ranged attacks have disadvantage. */
  storm?: boolean;
  /** Flying out of reach provokes no opportunity attack. */
  flyby?: boolean;
  /** Attacks on characters who have not noticed it, in the monsters' bonus round. */
  ambush?: { times?: number; dmg?: Dmg; crit?: boolean; all?: boolean };
  /** Other monsters: a bonus to hit and save, or pack tactics. who: a monster name, or everyone. */
  leads?: { who?: string; flat?: number; die?: number; pack?: boolean };
  /** An ally with a better attack makes one instead of this one. all: instead of the whole turn. */
  rally?: "one" | "all";
  battleCry?: boolean;
  rampage?: boolean;
  /** Two of these attacks on the same character set this off. */
  combo?: { on: string; effect: Effect; /** It cannot make those attacks while it has someone (David). */ clasps?: boolean };
  /** This attack needs the target in this state. */
  needs?: Record<string, number>;
  /** While it holds someone, it does this instead of the named attack. replaces "": instead of everything. */
  crush?: { dmg: Dmg; replaces: string };
  /** While it holds someone it cannot use this attack on anyone else. */
  grip?: string;
  /** While it holds someone it cannot use this attack at all. */
  busy?: string;
  /** While it holds someone it can only make this attack, at them, and it hits. */
  locks?: string;
  /** Each turn, if it holds nobody, this or higher on a d12: advantage and this on its next attack. */
  blinks?: { from: number; dmg: Dmg };
  /** The party never sees it. */
  unseen?: boolean;
  /** It leaves alone whoever cannot move. */
  playful?: boolean;
  /** These appear when it drops to 0 hit points. */
  leaves?: { name: string; n: number };
  /** While it holds someone it can use this attack on them. */
  regrips?: boolean;
  /** Its tail cannot hit whoever it bit this turn, or whoever it holds. */
  apart?: "bitten" | "held";
  /** Armour Class while prone: this, or this much less. */
  belly?: { ac?: number; less?: number };
  /** Each hit adds 1 to its damage for the fight, up to this. */
  feeds?: number;
  /** Melee attacks against it have disadvantage. */
  flies?: boolean;
  /** Once a fight for the whole pack, 1d6 of these come in 1d4 rounds. each: and one more for each of its kind. */
  calls?: { name: string; each: boolean };
  /** It goes on for 1d4 rounds at 0 hit points. */
  fightsOn?: boolean;
  /** Whoever attacks it saves first, or misses. */
  allure?: boolean;
  /** Nobody next to it has reactions. */
  dulls?: boolean;
  /** One roll again each round. */
  fate?: boolean;
  /** Spells it can make fail, as a reaction. */
  eats?: number;
  /** A reaction when someone comes up to it: this attack. */
  faces?: string;
  /** In place of one of these attacks, if the target is prone. */
  trample?: { on: string; effect: Effect };
  /** In place of one attack, half the time. */
  instead?: { effect: Effect };
  /** Hits several characters with one attack. */
  wide?: string;
  /** Tries to hold someone this way instead of attacking, half the time. */
  grab?: { effect: Effect; keeps: boolean };
  /** rises: it gets up from 0 hit points. burn: only a single blow of this much of the damage that stops it keeps it down for good. */
  regen?: { n: number; stops: Damage[]; rises?: boolean; burn?: number };
  /** Each of these attacks that holds someone cannot be used, and it makes the other one against each of them. */
  clutch?: { hand: string; mouth: string };
  /** Regains the damage of this attack that is not weapon damage. */
  sups?: string;
  /** Once another creature has regained hit points, until the end of its next turn: advantage, and this with whatever it sups with. */
  hunger?: Dmg;
  /** Hurt since its last turn: advantage, and this on its first hit. If not: disadvantage. */
  anger?: Dmg;
  /** A reaction when someone hits it in melee: its first attack. */
  strikesBack?: boolean;
  /** This attack gets to anyone, back line too, and pulls whoever it holds next to it. */
  harpoon?: string;
  /** Each time it is hurt, whoever it holds takes this. */
  tightens?: Dmg;
  thorns?: Dmg;
  /** Wears down weapons that hit it. */
  corrodes?: boolean;
  displaced?: boolean;
  parry?: { n: number; counter?: boolean };
  relentless?: number;
  hardToKill?: boolean;
  splits?: number;
  heads?: number;
  swarm?: Dmg[];
  formation?: boolean;
  redirect?: string;
  crit?: number;
  wind?: number;
  /** A spell of this kind of damage slows it: one attack, -2 AC and Blast. */
  slowed?: { by: Damage[]; rounds: readonly [number, number] };
  reflects?: boolean;
  transfers?: boolean;
  noHealing?: boolean;
  dies?: Effect;
  summons?: { names: string[][]; crows?: boolean };
  latch?: { dmg: Dmg; limit: number; /** It regains what it drinks. */ feeds?: boolean };
  haste?: number;
  consumes?: Effect;
  feasts?: boolean;
  blesses?: number;
  /** Raises this monster from each character who dies in the fight. */
  raises?: string;
  legend?: { n: number; picks: Pick[] };
  magic: Magic[];
}
/** slots: by spell level. uses: innate spells a fight (Infinity: at will). The names are looked up in the spell tables. */
export interface Magic { attack: number; mod: number; slots: number[]; spells: string[]; uses?: Record<string, number>; group?: string[]; /** Its attacks are as good: it casts on half its turns. */ half?: boolean; /** Its line in the totals. */ id?: number }

type Part = Partial<Kit>;
const e = (save: Effect["save"], more: Effect = {}): Effect => ({ save, ...more });
const on = (names: string, ...effects: Effect[]): Part => ({ hit: names.split("|").flatMap((n) => effects.map((effect) => ({ on: n, effect }))) });
const act = (name: string, reach: Act["reach"], effects: Effect | Effect[], more: Partial<Act> = {}): Part => ({ acts: { [name]: { reach, effects: Array.isArray(effects) ? effects : [effects], ...more } } });
const aura = (name: string, reach: Aura["reach"], effect: Effect, more: Partial<Aura> = {}): Part => ({ auras: { [name]: { reach, effect, ...more } } });
const legend = (n: number, ...picks: Pick[]): Part => ({ legend: { n, picks } });
/** The spell list of a caster. slots: "4,3,2". */
const casts = (attack: number, mod: number, slots: string, spells: string): Part => ({ magic: [{ attack, mod, slots: slots.split(",").map(Number), spells: spells.split(", ") }] });
/** Innate spells: uses a fight by name. group: these share one use. */
const innate = (mod: number, uses: Record<string, number>, attack = 0, group?: string[]): Part => ({ magic: [{ attack, mod, slots: [], spells: Object.keys(uses), uses, ...(group ? { group } : {}) }] });
const half = (p: Part): Part => ({ magic: p.magic!.map((m) => ({ ...m, half: true })) });
const handled: Part = {};

const HELD: Ail = { state: C.HELD, escape: true };
const PRONE: Ail = { state: C.PRONE };
const MINUTE = 10;
const HOUR = 600;
const prone = e("STR", { ail: PRONE });
const held = e("STR", { ail: HELD });
const poisoned = (rounds: number | readonly [number, number], repeat?: SaveKind): Ail => ({ state: C.POISONED, rounds, ...(repeat ? { repeat } : {}) });
const paralyzed = (rounds: Ail["rounds"], repeat?: SaveKind): Ail => ({ state: C.PARALYZED, rounds, ...(repeat ? { repeat } : {}) });
const paralysis = e("death", { ail: paralyzed(MINUTE, "death"), noElf: true });
const stoning = e("petri", { by: 5, worse: "stone", ail: { state: C.RESTRAINED, repeat: "petri", stone: true, rounds: 1 } });
const frightened: Ail = { state: C.FRIGHTENED, rounds: MINUTE, repeat: "spell" };
const presence = (mod: number): Part => ({ presence: e("spell", { mod, tag: "fear", ail: frightened }) });
const breath = (name: string, mod: number, dmg: Dmg, more: Effect = {}, recharge = 5): Part => act(name, "two", e("blast", { mod, dmg, half: true, ...more }), { recharge });
const ice: Effect = { ail: { state: C.RESTRAINED, escape: true } };
const corrode: Effect = { odd: "armour" };
const buffet = (mod: number, flat: number, also?: Ail): Part => act("Wing Buffet", "two", e("blast", { mod, dmg: [2, 6, flat, "bludgeoning"], ail: PRONE, ...(also ? { also } : {}) }));
const pack: Part = { edge: ["pack"] };
const charge = (attack: string, n: number, s: number, type: Damage): Part => ({ charge: { on: attack, dmg: [n, s, 0, type], prone: true } });
const distracting = aura("Distracting Buzz", "front", e("spell", { ail: { state: C.HAMPERED, rounds: 1 } }));
const stench = aura("Stench", "front", e("spell", { ail: poisoned(1) }), { immune: true });
const bodyFear = (name: string, rounds: Ail["rounds"], repeat: boolean, mod = 0): Part => aura(name, "front", e("spell", { mod, tag: "fear", ail: { state: C.FRIGHTENED, rounds, ...(repeat ? { repeat: "spell" as const } : {}) } }), { immune: repeat });
const vampireBite = on("bite", { odd: "feed" });
const vampireClaw = on("claw", { ail: HELD });
const vampireCharm = act("Charm", "one", e("spell", { mod: -2, tag: "charm", ail: { state: C.CHARMED, rounds: HOUR } }));
/** A DEATH save, and whoever the fists drop is dying like anyone else (David). */
const curse = on("fist", e("death", { odd: "curse" }));
const glare = e("death", { ail: paralyzed(MINUTE, "death") });
const swallow = (dmg: Dmg, expel: number, blind: boolean, limit: number, save: Effect = e("STR"), corrodes = false): Part => on("bite", { ...save, ail: { state: blind ? C.SWALLOWED | C.BLINDED | C.RESTRAINED : C.SWALLOWED, dot: { dmg, on: corrodes ? "own" : "foe" }, expel, limit, ...(corrodes ? { corrodes } : {}) } });
const confusing = e("spell", { tag: "mind", ail: { state: C.GIBBERED, rounds: 1 } });

/** Every ability that is modelled, by monster and by its name in the manual without the brackets. */
export const KITS: Record<string, Record<string, Part>> = {
  Bullywug: { "Leaping Strike": { charge: { on: "melee weapon", edge: true } } },
  "Animated Broom": { Knockdown: on("slam", { ...prone, small: true }) },
  "Giant Centipede": { "Poison Bite": on("bite", { ail: poisoned(1) }) },
  "Giant Rat": { "Pack Tactics": pack },
  Kobold: { "Pack Tactics": pack },
  Mastiff: { Knockdown: on("bite", prone) },
  "Wretched Sorrowsworn": { Latch: { latch: { dmg: [1, 4, 0, "piercing"], limit: Infinity, feeds: true } } },
  Stirge: { "Blood Drain": { latch: { dmg: [2, 4, 0, "piercing"], limit: 10 } } },
  Owl: { Flyby: { flyby: true } },
  "Giant Bat": { Flyby: { flyby: true } },
  "Giant Wasp": { Flyby: { flyby: true } },
  Aarakocra: { Dive: { charge: { on: "melee weapon", hit: 4, dive: true } } },
  "Animated Sword": { Parry: { parry: { n: 2 } } },
  Boar: { Charge: charge("gore", 1, 6, "piercing") },
  Crocodile: { "Death Grip": on("bite", held) },
  Derro: { "Hooked Weapon": on("melee weapon", prone), "Poisoned Bolts": on("light crossbow", e("spell", { tag: "poison", ail: poisoned(MINUTE, "spell") })) },
  "Giant Frog": { Swallow: { ...on("bite", { holding: true, small: true, ail: { state: C.SWALLOWED | C.BLINDED, dot: { dmg: [2, 4, 0, "acid"], on: "foe" } } }), grip: "bite" }, Grab: on("bite", held) },
  "Hedge Wizard": { Spells: casts(0, -1, "3", "Charm Person, Magic Missile, Sleep") },
  Panther: { Pounce: { charge: { on: "rend", prone: true, again: "rend" } } },
  Piercer: { "Acid Slime": { thorns: [0, 0, 1, "acid"] }, "One Chance": handled },
  Scarecrow: { "Whispering Aura": aura("Whispering Aura", "front", e("spell", { tag: "mind", dmg: [1, 6, 0, "psychic"] })), "Summon Crows": { summons: { names: [["Swarm of Crows"]], crows: true } } },
  Shadow: { "Draining Touch": on("touch", { odd: "str" }) },
  Svirfneblin: { "Stun Dart": act("Stun Dart", "two", e("death", { mod: 4, ail: { state: C.STUNNED, rounds: 1 } }), { uses: 1, immune: true, flock: true, brief: true }) },
  "Swarm of Insects": { "Reduced Swarm": { swarm: [[1, 4, 0, "piercing"]] }, "Distracting Buzz": distracting },
  Thief: { Backstab: { ambush: { times: 2 } } },
  Velociraptor: { "Pack Tactics": pack },
  Wolf: { "Pack Tactics": pack },
  Zombie: { "Hard to Kill": { hardToKill: true } },
  Cockatrice: { "Petrifying Bite": on("bite", stoning) },
  "Constrictor Snake": { Constrict: { grab: { effect: held, keeps: false }, crush: { dmg: [3, 4, 1, "bludgeoning"], replaces: "" } } },
  "Dire Wolf": { "Pack Tactics": pack, Knockdown: on("bite", prone) },
  Elk: { Charge: charge("ram", 1, 6, "bludgeoning") },
  Gnoll: { Rampage: { rampage: true } },
  Hobgoblin: { Formation: { formation: true } },
  Pteranodon: { Dive: { charge: { on: "bite", hit: 4, dive: true } }, "Pack Tactics": pack },
  Sahuagin: { "Blood Frenzy": { edge: ["hurt"] } },
  "Swarm of Bats": { "Reduced Swarm": { swarm: [[1, 4, 0, "piercing"]] } },
  "Swarm of Crows": { "Reduced Swarm": { swarm: [[1, 6, 0, "piercing"]] } },
  "Swarm of Poisonous Insects": { "Reduced Swarm": { swarm: [[1, 4, 0, "piercing"], [1, 6, 0, "poison"]] }, "Distracting Buzz": distracting },
  "Swarm of Rats": { "Reduced Swarm": { swarm: [[1, 4, 0, "piercing"]] } },
  Troglodyte: { Stench: stench },
  "Bandit Captain": { Leader: { leads: { who: "Bandit", flat: 1 } } },
  Berserker: { Reckless: { edge: ["reckless"] } },
  "Brown Bear": { Knockdown: on("claw", prone) },
  Ghoul: { "Paralyzing Claw": on("claw", paralysis) },
  "Giant Spider": { Web: act("Web", "one", e("blast", { ail: { state: C.RESTRAINED, escape: true, web: { ac: 10, hp: 5 } } }), { uses: 1 }) },
  "Goblin Boss": { Opportunist: { bonus: { when: "edge", dmg: [1, 6, 0, "piercing"], every: true } }, "Redirect Attack": { redirect: "Goblin" } },
  "Goblin Wizard": { Spells: casts(0, 0, "4,2", "Magic Missile, Witch Bolt, Grease, Stinking Cloud, Ray of Enfeeblement") },
  "Gray Ooze": { "Corrosive Form": { corrodes: true }, "Corroding Pseudopod": on("pseudopod", corrode) },
  "Kobold Wizard": { Spells: casts(0, 0, "4,2", "Grease, Sleep, Mirror Image, Chromatic Orb") },
  Lion: { "Pack Tactics": pack, Roar: { instead: { effect: e("spell", { tag: "fear", ail: { state: C.FRIGHTENED, rounds: 1 } }) } } },
  Poltergeist: { Unseen: { edge: ["first"] } },
  Priest: { Spells: casts(0, -1, "3,2", "Bless, Command, Cure Wounds, Hold Person, Spiritual Hammer") },
  "Rust Monster": { Antennae: act("Antennae", "one", e("item", { odd: "rust" }), { free: true }), "Rust Metal": { corrodes: true } },
  Sergeant: { Rally: { rally: "all" } },
  Specter: { "Life Drain": on("touch", { odd: "drain" }) },
  "Swarm of Snakes": { "Reduced Swarm": { swarm: [[1, 4, 0, "piercing"], [1, 6, 0, "poison"]] } },
  Tiger: { Knockdown: on("rend", prone) },
  Warhorse: { Charge: charge("hooves", 2, 4, "bludgeoning") },
  Ankheg: { "Soft Underside": { belly: { less: 3 } }, Hold: on("bite", held), "Acid Spray": act("Acid Spray", "two", e("blast", { dmg: [3, 6, 0, "acid"], half: true }), { uses: 1 }) },
  Bugbear: { Ambush: { ambush: { dmg: [2, 6, 0, "piercing"] } } },
  "Cult Fanatic": { Spells: casts(0, 0, "3,1", "Bane, Command, Inflict Wounds, Hold Person, Spiritual Hammer") },
  Duelist: { Duel: { edge: ["duel"] } },
  Ettercap: { Poison: on("bite", e("spell", { tag: "poison", ail: poisoned(MINUTE, "spell") })) },
  Ghast: { "Paralyzing Claw": on("claw", paralysis), Stench: stench },
  "Giant Eagle": { Snatch: { combo: { on: "rend", effect: held } } },
  Grick: { Hold: { ...on("tentacle", held), needs: { beak: C.HELD } } },
  "Intellect Devourer": { "Devour Intellect": act("Devour Intellect", "one", e("death", { mod: 4, dmg: [2, 10, 0, "psychic"], odd: "mindless" }), { free: true }) },
  "Will-o'-Wisp": { "Consume Life": { consumes: e("death", { dmg: [3, 6, 0, "necrotic"] }) } },
  Banshee: { Keening: act("Keening", "all", e("death", { odd: "banshee", dmg: [3, 6, 0, "psychic"] }), { recharge: 3, delay: true }) },
  "Carrion Crawler": { "Paralyzing Tentacle": on("tentacle", e("death", { mod: 4, ail: paralyzed([2, 6]) })), Bite: { needs: { bite: C.PARALYZED } } },
  "Carrion Ghast": { "Paralyzing Claw": on("claw", paralysis), "Savage Hunger": { ambush: { crit: true } }, Feast: { feasts: true } },
  Deinonychus: { Pounce: { charge: { on: "claw", prone: true, extra: { hit: 5, dmg: [2, 6, 1, "slashing"], replaces: "bite" } } }, "Pack Tactics": pack },
  "Gelatinous Cube": {
    "Corroding Pseudopod": on("pseudopod", corrode), "Paralyzing Pseudopod": on("pseudopod", e("death", { ail: paralyzed([5, 4]) })),
    Engulf: act("Engulf", "one", e("death", { ail: { state: C.HELD | C.RESTRAINED, escape: true, dot: { dmg: [3, 6, 0, "acid"], on: "foe" }, pull: [3, 6, 0, "acid"] } }), { free: true }),
  },
  Ghost: { "Horrifying Visage": aura("Horrifying Visage", "all", e("spell", { tag: "fear", ail: { state: C.FRIGHTENED, rounds: 1 } }), { immune: true }) },
  "Giant Boar": { Charge: charge("gore", 2, 6, "piercing"), "Bloodied Fury": { edge: ["bloodied"] } },
  "Gibbering Mouther": {
    Hold: on("bite", { save: "STR", ail: { ...HELD, dot: { dmg: [2, 4, 0, "piercing"], on: "foe" } } }), "Blood Drain": handled,
    Gibbering: aura("Gibbering", "all", confusing),
  },
  "Gnoll Pack Leader": { Rampage: { rampage: true }, Packmaster: { leads: { who: "Gnoll", pack: true } }, "Slay Foe": { bonus: { when: "hurt", dmg: [2, 8, 0, "slashing"] } } },
  Grell: { "Paralyzing Tentacle": on("tentacle", e("death", { mod: 4, ail: paralyzed([2, 4]) })) },
  Harpy: { "Luring Song": act("Luring Song", "all", e("spell", { mod: 4, tag: "charm", edge: "elf", ail: { state: C.SONG, urge: "spell" } }), { immune: true, flock: true }) },
  "Lizardfolk War Leader": { Reckless: { edge: ["reckless"] } },
  Mimic: { Adhesive: on("pseudopod|bite", { ail: { ...HELD, stuck: true } }) },
  Nothic: { "Rotting Gaze": act("Rotting Gaze", "one", e("spell", { dmg: [4, 6, 0, "necrotic"] })) },
  "Ochre Jelly": { Envelop: on("pseudopod", { save: "STR", ail: { ...HELD, dot: { dmg: [3, 4, 0, "acid"], on: "foe" } } }), Split: { splits: 2 } },
  Templar: { Spells: casts(0, -1, "3,3,2", "Bless, Shield of Faith, Prayer, Command, Hold Person, Spiritual Hammer, Dispel Magic") },
  "Orc Shaman": { Spells: casts(0, 0, "4,2", "Barkskin, Charm Person, Ray of Sickness, Entangle, Heat Metal, Blindness/Deafness") },
  Peryton: { Flyby: { flyby: true }, Dive: { charge: { on: "gore", dmg: [2, 8, 0, "piercing"], dive: true } } },
  "Phantom Warrior": { "Reckless Fury": { edge: ["reckless"] } },
  Wight: { "Life Drain": on("longsword#1", { odd: "drain" }) },
  "Bearded Devil": {
    "Beard Poison": on("beard", e("spell", { tag: "poison", ail: { state: C.POISONED | C.NOHEAL, rounds: MINUTE, repeat: "spell" } })),
    "Infernal Wound": on("melee weapon", e("spell", { ail: { state: C.BLEEDING, rounds: MINUTE, dot: { dmg: [1, 10, 0, "slashing"], on: "own" } } })),
  },
  "Bugbear Chief": { Ambush: { ambush: { dmg: [2, 6, 0, "piercing"] } } },
  "Cave Bear": { Knockdown: on("rend", prone) },
  "Giant Constrictor Snake": { Constrict: { grab: { effect: held, keeps: true }, crush: { dmg: [2, 6, 3, "bludgeoning"], replaces: "" } } },
  Gladiator: { "Shield Bash": { instead: { effect: prone } } },
  "Hobgoblin Captain": { "Martial Advantage": { bonus: { when: "ally", dmg: [3, 6, 0, "slashing"] } } },
  Knight: { Leadership: { leads: { die: 4 } } },
  Mummy: { Curse: curse, "Dreadful Glare": act("Dreadful Glare", "one", glare, { free: true, immune: true }) },
  Necromancer: { Spells: casts(4, -2, "4,3,3,3,1", "Cause Fear, Ray of Enfeeblement, Bestow Curse, Vampiric Touch, Blight") },
  "Orc War Chief": { "Gruumsh's Fury": handled, Relentless: { relentless: 20 } },
  "Phase Spider": { "Poison Bite": on("bite", e("spell", { tag: "poison", dmg: [4, 8, 0, "poison"], half: true, odd: "stable" })), "Ethereal Ambush": { edge: ["first"] }, "Ethereal Jaunt": handled },
  Rhinoceros: { Charge: charge("gore", 2, 8, "piercing") },
  "Shadow Demon": { "Ambush Strike": { bonus: { when: "edge", dmg: [2, 8, 0, "psychic"], every: true } } },
  Wraith: { "Life Drain": on("touch", { odd: "drain" }), "Create Specter": { raises: "Specter" } },
  "Air Elemental": { Whirlwind: act("Whirlwind", "two", e("blast", { dmg: [3, 6, 0, "bludgeoning"], half: true, ail: PRONE }), { uses: 1 }) },
  Assassin: { Backstab: { ambush: { times: 3 } } },
  Basilisk: { "Petrifying Gaze": aura("Petrifying Gaze", "all", stoning, { gaze: true }) },
  "Black Pudding": { "Corrosive Form": { corrodes: true }, "Acid Body": { thorns: [1, 8, 0, "acid"] }, "Corroding Pseudopod": on("pseudopod", corrode), Split: { splits: 3 } },
  "War Priest": { Spells: casts(0, -2, "3,3,3,2", "Bless, Prayer, Command, Cure Wounds, Hold Person, Spiritual Hammer, Mass Healing Word, Banishment, Dispel Magic") },
  "Court Wizard": { Spells: casts(4, -2, "4,3,3,1", "Charm Person, Magic Missile, Hold Person, Fireball, Shield, Counterspell, Dispel Magic") },
  "Displacer Beast": { Displacement: { displaced: true } },
  Druid: { Spells: casts(0, -1, "3,3,1", "Barkskin, Cure Wounds, Entangle, Thunderwave, Flaming Sphere, Moonbeam, Call Lightning") },
  "Fire Elemental": { "Fiery Body": { thorns: [1, 8, 0, "fire"] } },
  "Ghoul King": { "Paralyzing Claw": on("claw", paralysis) },
  "Giant Scorpion": { Grab: on("claw", held), Poison: on("sting", e("spell", { tag: "poison", dmg: [1, 10, 0, "poison"] })) },
  Griffon: { Pounce: { charge: { on: "claw", prone: true, again: "claw" } } },
  "Mercenary Captain": { Leader: { leads: { flat: 1 } } },
  Minotaur: { Charge: charge("gore", 2, 6, "piercing") },
  Otyugh: { Hold: on("tentacle", held), "Rotting Bite": on("bite", e("spell", { odd: "rot" })) },
  Owlbear: { Hug: { combo: { on: "claw", clasps: true, effect: { ail: { ...HELD, dot: { dmg: [2, 6, 0, "bludgeoning"], on: "foe" } } } } } },
  Unicorn: { Charge: { charge: { on: "horn", dmg: [2, 6, 0, "piercing"] } }, "Unicorn's Blessing": { blesses: 3 } },
  "Water Elemental": { "Drag Under": { grab: { effect: { save: "STR", ail: { ...HELD, dot: { dmg: [2, 8, 0, "bludgeoning"], on: "own" } } }, keeps: false } } },
  Archmage: { Spells: casts(6, -3, "4,4,4,3,2,1", "Shield, Wall of Force, Globe of Invulnerability, Cone of Cold, Chain Lightning, Counterspell, Dispel Magic") },
  Cloaker: {
    Wrap: on("bite", { save: "STR", ail: { state: C.HELD | C.WRAPPED, escape: true } }), "Damage Transfer": { transfers: true },
    Moan: act("Moan", "one", e("death", { ail: paralyzed(5) })),
  },
  Elephant: { Charge: { charge: { on: "gore", prone: true } }, Trample: { trample: { on: "gore", effect: e("blast", { dmg: [2, 10, 4, "bludgeoning"], half: true }) } } },
  "Hobgoblin Warlord": { "Martial Advantage": { bonus: { when: "ally", dmg: [3, 6, 0, "slashing"] } }, "Aura of Tyranny": { leads: { die: 6 } } },
  "Hook Horror": { Hold: on("hook", held), Beak: { needs: { beak: C.HELD } } },
  Manticore: { "Tail Volley": act("Tail Volley", "one", { dmg: [1, 6, 2, "piercing"] }, { uses: 4, shots: { hit: 7, n: 2, d: 4 } }) },
  // A creature its Embrace holds is frightened, takes damage every round, and more whenever the Lost is hurt.
  "Lost Sorrowsworn": {
    Embrace: act("Embrace", "one", [{ dmg: [3, 10, 2, "piercing"] }, e("STR", { ail: { ...HELD, limit: 1, scares: true, dot: { dmg: [4, 8, 0, "psychic"], on: "foe" } } })], { shots: { hit: 8, n: 1, d: 0, melee: true }, single: true }),
    Panic: handled, "Tightening Embrace": { tightens: [1, 8, 0, "psychic"] },
  },
  "Lonely Sorrowsworn": { Harpoon: { ...on("harpoon arm", e("STR", { ail: { ...HELD, limit: 2 } })), harpoon: "harpoon arm" }, "Will Drain": aura("Will Drain", "front", e("spell", { dmg: [3, 6, 0, "psychic"] })) },
  "Two-headed Troll": { Regeneration: { regen: { n: 15, stops: ["fire", "acid"], rises: true } } },
  "Dire Troll": { Regeneration: { regen: { n: 15, stops: ["fire", "acid"], rises: true, burn: 10 } } },
  "Hungry Sorrowsworn": { Grab: { ...on("claw", e("STR", { ail: { ...HELD, limit: 2 } })), clutch: { hand: "claw", mouth: "bite" } }, Feed: { sups: "bite" }, "Life Hunger": { hunger: [2, 10, 0, "necrotic"] } },
  "Angry Sorrowsworn": { "Rising Anger": { anger: [3, 12, 0, "psychic"] }, "Strike Back": { strikesBack: true } },
  Troll: { Regeneration: { regen: { n: 10, stops: ["fire", "acid"], rises: true } } },
  "Barbed Devil": { "Hurl Flame": act("Hurl Flame", "one", { dmg: [3, 6, 0, "fire"] }, { shots: { hit: 9, n: 1, d: 0 } }) },
  Barlgura: { Reckless: { edge: ["reckless"] }, "Innate Spells": innate(0, { Entangle: 1, "Phantasmal Force": 1 }) },
  Bodak: { "Death Gaze": aura("Death Gaze", "all", e("death", { dmg: [3, 10, 0, "psychic"], by: 5, worse: "drop" }), { gaze: true }), "Aura of Annihilation": aura("Aura of Annihilation", "all", { dmg: [0, 0, 5, "necrotic"] }, { at: "end" }) },
  Bulette: { "Deadly Leap": act("Deadly Leap", "two", e("blast", { dmg: [3, 10, 0, "bludgeoning"], half: true, ail: PRONE })) },
  "Cult Leader": { Spells: casts(0, -2, "4,4,3,2,1", "Bane, Command, Inflict Wounds, Hold Person, Spiritual Hammer, Bestow Curse, Banishment, Insect Plague, Dispel Magic") },
  "Drow Priestess": {
    "Sleep Dart": on("hand crossbow", e("spell", { mod: -4, ail: { state: C.ASLEEP, fragile: true, shake: true } })),
    Spells: casts(0, -1, "4,4,3,2,1", "Bane, Command, Cure Wounds, Inflict Wounds, Blindness/Deafness, Hold Person, Spiritual Hammer, Bestow Curse, Banishment, Insect Plague, Dispel Magic"),
    "Innate Spells": innate(0, { "Faerie Fire": 1 }),
  },
  "Flesh Golem": { "Fire and Cold Slow": { slowed: { by: ["fire", "cold"], rounds: [2, 6] } } },
  "Giant Crocodile": { "Death Grip": { ...on("bite", held), apart: "held" }, "Tail Sweep": on("tail", prone) },
  Gorgon: { Charge: charge("gore", 2, 8, "piercing"), "Petrifying Breath": act("Petrifying Breath", "two", stoning, { recharge: 5 }) },
  "High Priest": { Spells: casts(0, -2, "5,4,4,3,2,1", "Bless, Command, Cure Wounds, Hold Person, Spiritual Hammer, Banishment, Flame Strike, Mass Cure Wounds, Heal, Dispel Magic") },
  "Hill Giant": { Kick: on("kick", prone) },
  "Mud Golem": { Smother: on("slam", { save: "STR", ail: { state: C.HELD | C.BLINDED, escape: true, dot: { dmg: [1, 8, 0, "bludgeoning"], on: "own" } } }) },
  Roper: { "Venomous Grip": on("tentacle", { ail: HELD }, { save: "death", by: 6, worse: { state: C.PARALYZED, rounds: 1 } }) },
  "Shambling Mound": { Engulf: { combo: { on: "slam", effect: { ail: { state: C.HELD | C.BLINDED, escape: true, dot: { dmg: [1, 6, 0, "bludgeoning"], on: "own" } } } } } },
  "Umber Hulk": {
    "Burst Forth": act("Burst Forth", "two", e("blast", { dmg: [1, 8, 0, "bludgeoning"], half: true, ail: PRONE }), { ambush: true, free: true, uses: 1 }),
    "Confusing Gaze": aura("Confusing Gaze", "all", confusing, { gaze: true }),
  },
  Warlord: { Rally: { rally: "one" } },
  Wyvern: { Poison: on("sting", e("spell", { tag: "poison", dmg: [7, 6, 0, "poison"], half: true })), Dive: { charge: { on: "bite", hit: 4, dive: true } } },
  Chimera: {
    "Snake Tail": on("tail", e("spell", { tag: "poison", dmg: [3, 6, 0, "poison"], half: true, ail: poisoned(HOUR) })),
    "Fire Breath": breath("Fire Breath", 0, [5, 8, 0, "fire"], { tag: "fire" }),
    "Lion's Roar": act("Lion's Roar", "all", e("spell", { tag: "fear", ail: { state: C.FRIGHTENED, rounds: [1, 4] } }), { uses: 1 }),
    Gore: { charge: { on: "claw", extra: { hit: 11, dmg: [3, 8, 3, "piercing"], swap: true }, prone: true } },
  },
  "Clay Golem": { Spells: { haste: 3 } },
  Mammoth: { Charge: { charge: { on: "gore", prone: true } }, Trample: { trample: { on: "gore", effect: e("blast", { dmg: [4, 10, 5, "bludgeoning"], half: true }) } } },
  Medusa: { "Petrifying Gaze": aura("Petrifying Gaze", "all", stoning, { gaze: true }) },
  "Mind Flayer": {
    Tentacles: on("tentacle", { save: "death", ail: { state: C.STUNNED | C.HELD, escape: true } }, { ail: HELD }),
    "Extract Brain": act("Extract Brain", "held", e("death", { dmg: [10, 10, 0, "piercing"], half: true, odd: "devour" })),
    "Mind Blast": act("Mind Blast", "two", e("death", { ail: { state: C.STUNNED, rounds: [3, 4] } }), { recharge: 5 }),
    "Innate Spells": innate(-3, { "Dominate Monster": 1 }),
  },
  "Spirit Naga": {
    Poison: on("bite", e("spell", { tag: "poison", dmg: [7, 8, 0, "poison"], half: true })),
    Spells: { magic: [...casts(4, -1, "4,4,3,3,2", "Charm Person, Sleep, Hold Person, Lightning Bolt, Suggestion, Blight, Dominate Person").magic!, ...casts(0, -1, "3,2", "Bane, Command, Inflict Wounds, Blindness/Deafness").magic!] },
  },
  Triceratops: { Charge: { charge: { on: "gore", prone: true } }, Trample: { trample: { on: "bite", effect: e("blast", { dmg: [4, 10, 4, "bludgeoning"], half: true }) } } },
  "Young White Dragon": { "Cold Breath": breath("Cold Breath", 0, [5, 6, 5, "cold"], { tag: "cold", ...ice }), "Frightful Presence": presence(0) },
  "Frost Giant Shaman": { Spells: casts(0, -1, "3,3,3,2", "Cure Wounds, Thunderwave, Moonbeam, Call Lightning, Erupting Earth, Wind Wall, Ice Storm") },
  "Giant Ape": { "Boulder Toss": act("Boulder Toss", "two", e("blast", { dmg: [7, 6, 0, "bludgeoning"], half: true, then: prone }), { uses: 1 }) },
  "Hill Giant Chieftain": { Kick: on("kick", prone), "Staggering Blow": on("melee weapon", { ail: { state: C.HAMPERED, rounds: 1 } }) },
  Hydra: { "Multiple Heads": { heads: 9 } },
  "Legendary Mage": { Spells: casts(6, -2, "5,5,5,5,5,3,2,1", "Magic Missile, Hold Person, Scorching Ray, Fireball, Ice Storm, Wall of Fire, Cone of Cold, Chain Lightning, Prismatic Spray, Maze, Shield, Wall of Force, Forcecage, Counterspell, Dispel Magic") },
  Oni: {
    Regeneration: { regen: { n: 10, stops: [] } }, "Spiked Chain": { ...on("spiked chain", held), grip: "spiked chain" },
    "Chain Slam": act("Chain Slam", "held", e("death", { dmg: [4, 8, 0, "bludgeoning"], half: true, ail: { state: C.STUNNED, rounds: 1 } })),
    "Innate Spells": innate(-2, { "Cone of Cold": 2, "Charm Person": 1, Sleep: 1 }),
    Spells: casts(6, -2, "5,5,5,5,4,3,1", "Hold Person, Fear, Suggestion, Dominate Person, Telekinesis, Mass Suggestion, Dispel Magic"),
  },
  "Tyrannosaurus Rex": { "Tail Sweep": on("tail", prone), "Frightful Presence": presence(0) },
  "Young Black Dragon": { "Corroding Bite": on("bite", corrode), "Acid Breath": breath("Acid Breath", 0, [8, 6, 2, "acid"], { odd: "armour" }), "Frightful Presence": presence(0) },
  "Young Blue Dragon": { "Lightning Breath": breath("Lightning Breath", 0, [7, 8, 5, "lightning"], { metal: true }), "Frightful Presence": presence(0) },
  "Young Green Dragon": { "Poison Breath": breath("Poison Breath", 0, [7, 6, 5, "poison"], { tag: "poison", ail: poisoned(1) }), "Frightful Presence": presence(0) },
  "Young Red Dragon": { "Fire Breath": breath("Fire Breath", 0, [6, 10, 3, "fire"], { tag: "fire" }), "Frightful Presence": presence(0) },
  Archpriest: {
    "Aura of Faith": { leads: { flat: 0 } },
    Spells: casts(0, -4, "7,7,7,7,5,3,2", "Bless, Shield of Faith, Command, Cure Wounds, Hold Person, Spiritual Hammer, Mass Healing Word, Banishment, Flame Strike, Mass Cure Wounds, Blade Barrier, Heal, Sunbeam, Divine Word, Dispel Magic"),
    "Legendary Actions": legend(2, { cost: 1, attack: "melee weapon" }, { cost: 1, spell: 1 }, { cost: 2, spell: 2 }),
  },
  "Cloud Giant": { Spells: innate(0, { "Ice Storm": 1, Telekinesis: 1 }) },
  "Horned Devil": { Regeneration: { regen: { n: 5, stops: ["radiant"] } }, "Barbed Whip": on("barbed whip", e("death", { ail: { state: C.STUNNED, rounds: 1 } })), "Innate Spells": innate(-2, { "Lightning Bolt": 3, "Wall of Fire": 1 }) },
  Rakshasa: { Spells: casts(0, 0, "4,3,3,1", "Mirror Image, Greater Invisibility, Charm Person, Cause Fear, Sleep, Phantasmal Force, Hypnotic Pattern, Suggestion, Fear, Confusion, Phantasmal Killer") },
  Roc: { Hold: on("talons", { save: "STR", ail: { state: C.HELD | C.WRAPPED, escape: true } }), "Pinned Arms": handled, "Wing Buffet": act("Wing Buffet", "two", e("blast", { dmg: [6, 6, 0, "bludgeoning"] }), { recharge: 5 }) },
  "Stone Golem": { Spells: innate(0, { Slow: 3 }) },
  Behir: {
    Constrict: { ...on("constrict", held), needs: { claws: C.HELD } }, Swallow: swallow([6, 6, 0, "acid"], 30, false, 4),
    "Lightning Breath": breath("Lightning Breath", 0, [10, 10, 0, "lightning"], { tag: "lightning" }),
  },
  Efreeti: { "Innate Spells": innate(0, { "Wall of Fire": 1 }) },
  "Fire Giant Warmaster": { Charge: charge("melee weapon", 2, 8, "bludgeoning"), "Legendary Actions": legend(2, { cost: 1, attack: "melee weapon" }) },
  "Frost Giant Jarl": {
    Reckless: { edge: ["reckless"] }, "Battle Cry": { battleCry: true },
    Kick: act("Kick", "one", { dmg: [3, 6, 6, "bludgeoning"], then: prone }, { uses: 0 }),
    "Hold and Hurl": act("Hold and Hurl", "one", held, { uses: 0 }),
    "Legendary Actions": legend(3, { cost: 2, act: "Kick" }, { cost: 1, hurl: [4, 6, 0, "bludgeoning"] }),
  },
  "Iron Golem": { "Lightning Slow": { slowed: { by: ["lightning"], rounds: [3, 1] } }, "Poison Breath": breath("Poison Breath", 0, [12, 8, 0, "poison"], { tag: "poison" }, 6) },
  "Storm Giant": { Spells: innate(0, { "Call Lightning": 1, "Chain Lightning": 1, "Lightning Bolt": 1 }) },
  Treant: { "Animate Trees": { summons: { names: [["Treant", "Treant"]] } } },
  "Adult White Dragon": {
    "Death Grip": { ...on("bite", { ail: { state: C.HELD, escape: true } }), crush: { dmg: [2, 10, 5, "piercing"], replaces: "bite" } },
    "Cold Breath": breath("Cold Breath", -2, [8, 6, 8, "cold"], { tag: "cold", ...ice }), "Frightful Presence": presence(-2),
    "Legendary Actions": legend(2, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 1, crush: "Death Grip" }),
  },
  "Legendary Knight": {
    "Superior Critical": { crit: 18 }, "Parry and Counter": { parry: { n: 3, counter: true } }, "Second Wind": { wind: 50 },
    "Above half HP": { bonus: { when: "bloodless", dmg: [2, 6, 0, "slashing"], every: true } },
    "Legendary Actions": legend(3, { cost: 1, attack: "melee weapon" }, { cost: 2, attack: "melee weapon", prone: true }),
  },
  Vampire: { Claws: vampireClaw, Bite: vampireBite, Charm: vampireCharm, Regeneration: { regen: { n: 20, stops: ["radiant"] } }, "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 2, attack: "bite" }) },
  "Adult Green Dragon": {
    "Poison Breath": breath("Poison Breath", -2, [10, 6, 8, "poison"], { tag: "poison", ail: poisoned(1) }), "Frightful Presence": presence(-2),
    "Lingering Gas": handled, "Legendary Actions": legend(2, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, recharge: true }),
  },
  Beholder: { "Eye Rays": act("Eye Rays", "rays", []), "Eye Ray": act("Eye Ray", "ray", [], { uses: 0 }), "Legendary Actions": legend(2, { cost: 1, act: "Eye Ray" }) },
  "Drow Matron Mother": {
    Spells: casts(0, -4, "8,8,8,8,6,4,2", "Shield of Faith, Bane, Command, Cure Wounds, Inflict Wounds, Blindness/Deafness, Hold Person, Spiritual Hammer, Bestow Curse, Banishment, Flame Strike, Insect Plague, Mass Cure Wounds, Blade Barrier, Harm, Divine Word, Dispel Magic"),
    "Innate Spells": innate(0, { "Faerie Fire": 1 }),
    "Legendary Actions": legend(3, { cost: 1, attack: "melee weapon" }, { cost: 1, spell: 1 }, { cost: 2, spell: 2 }, { cost: 3, spell: 3 }),
  },
  "Mummy Lord": {
    Curse: curse, "Dreadful Glare": act("Dreadful Glare", "one", glare, { immune: true }),
    "Whirlwind of Sand": act("Whirlwind of Sand", "two", e("blast", { ail: { state: C.BLINDED, rounds: 1 } }), { uses: 0 }),
    Spells: casts(0, -3, "6,6,6,4,2,2", "Bane, Command, Inflict Wounds, Blindness/Deafness, Hold Person, Bestow Curse, Banishment, Blight, Insect Plague, Harm, Dispel Magic"),
    "Legendary Actions": legend(2, { cost: 1, act: "Dreadful Glare" }, { cost: 1, attack: "fist" }, { cost: 1, act: "Whirlwind of Sand" }, { cost: 2, spell: 9 }),
  },
  Remorhaz: {
    "Heated Body": { thorns: [4, 6, 0, "fire"] }, "Melting Hide": { corrodes: true },
    "Burst Forth": act("Burst Forth", "two", e("blast", { dmg: [5, 6, 0, "bludgeoning"], half: true, ail: PRONE }), { ambush: true, free: true, uses: 1 }),
    Swallow: swallow([6, 6, 0, "fire"], 30, true, 2),
  },
  "Vampire Wizard": {
    Spells: casts(5, -2, "4,4,4,3,2,1", "Magic Missile, Ray of Sickness, Hold Person, Suggestion, Vampiric Touch, Blight, Dominate Person, Circle of Death, Shield, Mirror Image, Greater Invisibility, Counterspell"),
    Claws: vampireClaw, Bite: vampireBite, Charm: vampireCharm, Regeneration: { regen: { n: 20, stops: ["radiant"] } }, "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 2, attack: "bite" }),
  },
  "Adult Black Dragon": {
    "Corroding Bite": on("bite", corrode), "Corrosive Body": { thorns: [2, 6, 0, "acid"] }, "Acid Breath": breath("Acid Breath", -2, [12, 6, 6, "acid"], { odd: "armour" }),
    "Frightful Presence": presence(-2), "Legendary Actions": legend(2, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, recharge: true }),
  },
  "Death Knight": {
    "Reflect Spell": { reflects: true }, "Fear Aura": aura("Fear Aura", "front", e("spell", { tag: "fear", ail: { state: C.FLEEING, rounds: MINUTE, repeat: "spell" } }), { immune: true }),
    Parry: { parry: { n: 4 } }, "Command Undead": { rally: "all" },
    "Innate Spells": innate(-2, { "Dispel Magic": 2, Command: Infinity, "Wall of Ice": Infinity, Fireball: 1, "Power Word Kill": 1, "Power Word Stun": 1 }, 0, ["Fireball", "Power Word Kill", "Power Word Stun"]),
    "Legendary Actions": legend(3, { cost: 1, attack: "melee weapon" }, { cost: 1, command: true }),
  },
  "Ice Devil": {
    "Chilling Gaze": act("Chilling Gaze", "one", e("death", { tag: "cold", dmg: [6, 6, 0, "cold"], ail: { state: C.PARALYZED, rounds: 1 } })),
    "Innate Spells": innate(-1, { "Ice Storm": 3, "Cone of Cold": 2 }),
    "Legendary Actions": legend(3, { cost: 1, attack: "spear" }, { cost: 1, attack: "bite" }, { cost: 1, attack: "tail" }, { cost: 2, act: "Chilling Gaze" }),
  },
  "Purple Worm": {
    "Wide Bite": { wide: "bite" }, Hold: on("bite", held), "Poison Tail": on("tail", e("spell", { tag: "poison", dmg: [10, 6, 0, "poison"], half: true })),
    Swallow: act("Swallow", "held", { ail: { state: C.SWALLOWED, dot: { dmg: [5, 6, 0, "acid"], on: "foe" }, expel: 30, limit: 3 } }),
  },
  "Adult Blue Dragon": {
    "Lightning Breath": breath("Lightning Breath", -2, [12, 8, 8, "lightning"], { metal: true }), "Frightful Presence": presence(-2), "Wing Buffet": buffet(-2, 5),
    "Legendary Actions": legend(2, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, act: "Wing Buffet" }, { cost: 2, recharge: true }),
  },
  "Adult Red Dragon": {
    "Fire Breath": breath("Fire Breath", -2, [12, 10, 6, "fire"], { tag: "fire" }), "Frightful Presence": presence(-2), "Wing Buffet": buffet(-2, 5),
    "Legendary Actions": legend(2, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, act: "Wing Buffet" }),
  },
  Archdruid: {
    Spells: casts(0, -3, "8,8,8,8,6,4,2", "Barkskin, Cure Wounds, Entangle, Faerie Fire, Thunderwave, Flaming Sphere, Heat Metal, Moonbeam, Call Lightning, Erupting Earth, Blight, Ice Storm, Wall of Fire, Insect Plague, Wrath of Nature, Heal, Sunbeam, Wall of Thorns, Fire Storm, Dispel Magic"),
    "Legendary Actions": legend(3, { cost: 1, attack: "melee weapon" }, { cost: 1, spell: 1 }, { cost: 2, spell: 2 }, { cost: 3, spell: 3 }),
  },
  Lich: {
    "Paralyzing Touch": on("touch", e("death", { ail: { state: C.PARALYZED } })), "Fear Aura": bodyFear("Fear Aura", [1, 6], false),
    "Frightening Gaze": act("Frightening Gaze", "one", e("spell", { tag: "fear", ail: frightened }), { immune: true }),
    Spells: casts(8, -4, "5,5,5,5,5,3,2,1", "Magic Missile, Ray of Sickness, Hold Person, Ray of Enfeeblement, Bestow Curse, Fireball, Slow, Vampiric Touch, Blight, Phantasmal Killer, Cone of Cold, Dominate Person, Circle of Death, Disintegrate, Finger of Death, Power Word Stun, Abi-Dalzim's Horrid Wilting, Shield, Wall of Force, Counterspell, Dispel Magic"),
    "Legendary Actions": legend(3, { cost: 1, act: "Frightening Gaze" }, { cost: 2, attack: "touch" }, { cost: 2, spell: 9 }),
  },
  Balor: {
    "Fear Aura": bodyFear("Fear Aura", MINUTE, true), "Fire Aura": act("Fire Aura", "all", { dmg: [3, 8, 0, "fire"] }, { uses: 0 }),
    "Fire Whip": { ...on("fire whip", { save: "STR", ail: { ...HELD, dot: { dmg: [4, 6, 0, "fire"], on: "foe" } } }), grip: "fire whip" },
    "Balor's Sword": { hit: [{ on: "melee weapon", effect: e("death", { odd: "die" }), crit: true }] }, "Death Throes": { dies: e("blast", { tag: "fire", dmg: [20, 6, 0, "fire"], half: true }) },
    Gate: { summons: { names: [["Shadow Demon", "Shadow Demon"], ["Barlgura"]] } }, "Innate Spells": innate(-3, { Fear: Infinity, "Dominate Person": Infinity, "Dispel Magic": Infinity }),
    "Legendary Actions": legend(2, { cost: 1, attack: "fire whip" }, { cost: 2, spell: 9 }),
  },
  "Storm Giant King": {
    Thunderbolt: act("Thunderbolt", "one", e("blast", { dmg: [6, 8, 0, "lightning"], half: true }), { uses: 0 }),
    "Innate Spells": innate(-2, { "Call Lightning": 2, "Chain Lightning": 2, "Lightning Bolt": 2 }),
    "Legendary Actions": legend(3, { cost: 1, attack: "melee weapon" }, { cost: 2, act: "Thunderbolt" }),
  },
  "Ancient White Dragon": {
    "Death Grip": { ...on("bite", { ail: { state: C.HELD, escape: true } }), crush: { dmg: [2, 10, 6, "piercing"], replaces: "bite" } },
    "Cold Breath": breath("Cold Breath", -3, [12, 6, 12, "cold"], { tag: "cold", ...ice }), "Frightful Presence": presence(-3),
    "Freezing Fog": act("Freezing Fog", "all", e("blast", { mod: -3, ail: PRONE }), { uses: 1 }),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 1, crush: "Death Grip" }, { cost: 2, recharge: true }),
  },
  Dracolich: {
    "Life Suppression": { noHealing: true }, "Frightful Presence": presence(-3),
    "Paralyzing Gaze": act("Paralyzing Gaze", "one", { ...glare, mod: -3 }, { immune: true }), "Necrotic Breath": breath("Necrotic Breath", -3, [12, 6, 12, "necrotic"]),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "bite" }, { cost: 1, attack: "tail" }, { cost: 2, act: "Paralyzing Gaze" }),
  },
  "Pit Fiend": {
    Regeneration: { regen: { n: 10, stops: [] } }, "Fear Aura": bodyFear("Fear Aura", MINUTE, true),
    "Foul Bite": on("bite", e("spell", { tag: "poison", ail: { state: C.POISONED | C.NOHEAL, rounds: MINUTE, repeat: "spell", dot: { dmg: [6, 6, 0, "poison"], on: "own" } } })),
    Hellfire: act("Hellfire", "two", e("blast", { mod: -2, tag: "fire", dmg: [10, 6, 0, "fire"], half: true }), { uses: 1, times: 2 }),
    Gate: { summons: { names: [["Bearded Devil", "Bearded Devil"], ["Barbed Devil"]] } },
    "Innate Spells": innate(-2, { "Wall of Fire": Infinity, "Hold Person": Infinity, Suggestion: Infinity, "Charm Person": Infinity, "Greater Invisibility": Infinity }),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "melee weapon" }, { cost: 3, spell: 9 }),
  },
  "Ancient Green Dragon": {
    "Poison Breath": breath("Poison Breath", -3, [14, 6, 12, "poison"], { tag: "poison", ail: { state: C.POISONED | C.NOHEAL, rounds: HOUR } }), "Frightful Presence": presence(-3), "Lingering Gas": handled,
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, attack: "bite" }, { cost: 2, recharge: true }),
  },
  "Ancient Black Dragon": {
    "Corroding Bite": on("bite", corrode), Swallow: swallow([6, 6, 0, "acid"], 40, true, 1, e("petri", { mod: -3 }), true), "Corrosive Body": { thorns: [2, 6, 0, "acid"] },
    "Acid Breath": breath("Acid Breath", -3, [17, 6, 12, "acid"], { odd: "armour" }), "Frightful Presence": presence(-3),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, attack: "bite" }, { cost: 2, recharge: true }),
  },
  "Ancient Blue Dragon": {
    "Lightning Breath": breath("Lightning Breath", -3, [18, 8, 12, "lightning"], { metal: true }), "Frightful Presence": presence(-3), "Wing Buffet": buffet(-3, 6, { state: C.BLINDED, rounds: 1 }),
    Thunderclap: act("Thunderclap", "one", e("spell", { mod: -3, ail: PRONE }), { uses: 0 }),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 1, act: "Thunderclap" }, { cost: 2, act: "Wing Buffet" }, { cost: 2, recharge: true }),
  },
  "Ancient Red Dragon": {
    "Fire Breath": breath("Fire Breath", -3, [20, 10, 10, "fire"], { tag: "fire" }), "Frightful Presence": presence(-3), "Wing Buffet": buffet(-3, 6),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 1, attack: "tail" }, { cost: 2, act: "Wing Buffet" }, { cost: 2, recharge: true }),
  },
};

// Added on 2026-12-25.
Object.assign(KITS, {
  Aboleth: {
    Enslave: act("Enslave", "one", e("spell", { tag: "charm", ail: { state: C.CHARMED | C.TRANCE } }), { uses: 3 }),
    Tail: act("Tail", "one", { dmg: [2, 10, 4, "bludgeoning"] }, { uses: 0, shots: { hit: 13, n: 1, d: 0, melee: true } }),
    "Legendary Actions": legend(2, { cost: 1, attack: "tentacle" }, { cost: 1, act: "Tail" }),
  },
  "Drow House Captain": {
    "Living Shield": { cover: true },
    "Sleep Dart": on("hand crossbow", e("spell", { mod: -4, ail: { state: C.ASLEEP, fragile: true, shake: true } })),
    "Innate Spells": half(innate(0, { "Faerie Fire": 1 })),
  },
  Champion: { "Above half HP": { bonus: { when: "bloodless", dmg: [2, 6, 0, "slashing"], every: true } }, Bodyguard: { bodyguard: true } },
  "Grand Templar": {
    "Holy Smite": { smite: { n: 3, dmg: [6, 8, 0, "radiant"] } }, "Lay on Hands": { touch: { n: 3, dice: [4, 8] } },
    Spells: half(casts(0, -2, "5,4,4,3,2,1", "Bless, Shield of Faith, Prayer, Holy Weapon, Command, Spiritual Hammer, Dispel Magic, Banishment, Flame Strike, Heal")),
  },
  Blackguard: {
    "Unholy Smite": { smite: { n: 3, dmg: [6, 8, 0, "necrotic"] } }, "Unholy Aura": { gloom: -1 },
    "Poisoned Blade": on("melee weapon", e("spell", { tag: "poison", ail: { state: C.POISONED, repeat: "spell", dot: { dmg: [4, 6, 0, "poison"], on: "own" } } })),
    Spells: half(casts(0, 0, "4,3,2", "Shield of Faith, Command, Bestow Curse, Dispel Magic")),
  },
  "Fire Giant Dreadnought": { Charge: charge("shield bash", 2, 8, "bludgeoning"), "Shield Wall": { wall: 2 } },
  Planetar: { Regeneration: { regen: { n: 10, stops: [] } }, "Innate Spells": half(innate(-3, { "Dispel Magic": 3, "Flame Strike": 3 })) },
  Skriaxit: {
    Sandstorm: aura("Sandstorm", "all", e("spell", { dmg: [1, 8, 0, "slashing"], half: true }), { each: true }), "Strips Magic": aura("Strips Magic", "all", { odd: "strip" }), "Ruins Missiles": { storm: true },
  },
  Marilith: {
    Constrict: { ...on("tail", { save: "STR", ail: { ...HELD, dot: { dmg: [4, 6, 0, "bludgeoning"], on: "foe" } } }), grip: "tail" },
    "Innate Spells": half(innate(-2, { "Bestow Curse": 1, Telekinesis: 1 })),
  },
} satisfies typeof KITS);

// Added on 2026-12-30.
const diseased = e("item", { odd: "disease" });
const pulped = (n: number, s: number, flat: number): Effect => e("blast", { dmg: [n, s, flat, "bludgeoning"], half: true });
Object.assign(KITS, {
  Jackalwere: { "Sleep Gaze": act("Sleep Gaze", "one", e("spell", { tag: "sleep", ail: { state: C.ASLEEP, rounds: MINUTE, fragile: true, shake: true } }), { ambush: true }), "Pack Tactics": pack },
  Dimetrodon: { "Tearing Bite": { crit: 19 } },
  "Swarm of Compsognathus": { "Reduced Swarm": { swarm: [[1, 6, 0, "piercing"]] }, "Numbing Venom": on("bites", e("spell", { ail: { state: C.HAMPERED, rounds: 1 } })), "Picks on the Weak": { edge: ["weak"] } },
  Wererat: { Bite: handled, "Call Rats": { calls: { name: "Giant Rat", each: true } } },
  Bloodletter: { "Feeding Blade": { feeds: 5 }, Rampage: { rampage: true } },
  Pachycephalosaurus: { Charge: { charge: { on: "kick", prone: true, extra: { hit: 7, dmg: [4, 6, 3, "bludgeoning"], swap: true } } } },
  Plaguebearer: { Regeneration: { regen: { n: 3, stops: [] } }, "Diseased Wounds": on("melee weapon", diseased), "Cloud of Flies": { flies: true } },
  Dilophosaurus: { "Blinding Spit": act("Blinding Spit", "one", e("spell", { ail: { state: C.BLINDED, escape: true, resave: "spell" } })) },
  "Sea Hag": {
    "Horrific Appearance": aura("Horrific Appearance", "all", e("spell", { odd: "halve" }), { gaze: true, immune: true }),
    "Death Glare": act("Death Glare", "one", e("death", { odd: "zero" }), { uses: 3 }),
    "Innate Spells": innate(0, { Thunderwave: 2, "Tidal Wave": 1 }),
  },
  Wereboar: { Charge: charge("gore", 2, 6, "piercing"), "Bloodied Fury": { edge: ["bloodied"] }, "Fights On": { fightsOn: true } },
  Werecrocodile: { "Death Grip": { ...on("bite", held), apart: "held" }, "Tail Sweep": on("tail", prone), "Death Roll": { crush: { dmg: [4, 10, 4, "piercing"], replaces: "" } } },
  Werewolf: { "Call Wolves": { calls: { name: "Wolf", each: true } } },
  Ankylosaurus: { "Soft Belly": { belly: { ac: 11 } } },
  "Annis Hag": {
    Hug: { combo: { on: "claw", clasps: true, effect: { ail: { ...HELD, dot: { dmg: [4, 8, 0, "bludgeoning"], on: "foe" } } } } },
    "Despairing Cackle": act("Despairing Cackle", "all", e("spell", { tag: "fear", ail: frightened }), { immune: true }),
  },
  Weretiger: { Pounce: { charge: { on: "claw", prone: true, again: "claw", rakes: 2 } } },
  "Mountain Giant": { Kick: on("kick", prone) },
  Werebear: {
    Hug: { combo: { on: "claw", clasps: true, effect: { ail: { ...HELD, dot: { dmg: [2, 8, 0, "bludgeoning"], on: "foe" } } } } },
    "Fights On": { fightsOn: true }, "Call Bears": { calls: { name: "Brown Bear", each: false } },
  },
  Diplodocus: { "Tail Sweep": on("tail", prone), "Wide Sweep": act("Wide Sweep", "two", pulped(3, 8, 5)), "Rear Up": act("Rear Up", "two", pulped(3, 10, 5)), "Walk Through": act("Walk Through", "two", pulped(3, 8, 5)) },
  Fomorian: {
    "Evil Eye": act("Evil Eye", "one", e("spell", { dmg: [6, 8, 0, "psychic"], half: true, then: { ail: { state: C.HAMPERED, limit: 1 } } }), { recharge: 5, strikes: "melee weapon" }),
    "Curse of the Evil Eye": handled,
  },
  Spinosaurus: { "Long Body": { apart: "bitten" }, "Death Grip": { ...on("bite", held), grip: "bite", regrips: true }, "Tail Sweep": on("tail", prone), "Frightful Presence": presence(0) },
  Stegosaurus: { "Always Facing You": { faces: "tail" } },
  Brachiosaurus: { "Tail Sweep": on("tail", prone), "Earthshaking Steps": act("Earthshaking Steps", "two", prone, { free: true, uses: 1 }), "Rear Up": act("Rear Up", "two", pulped(8, 10, 6)), "Walk Through": act("Walk Through", "two", pulped(5, 10, 6)) },
  "Keeper of Secrets": {
    Allure: { allure: true }, "Dulling Musk": { dulls: true },
    "Siren Song": act("Siren Song", "one", e("spell", { ail: { state: C.STALLED, rounds: 1 } }), { uses: 0 }),
    Spells: casts(5, -2, "4,4,4,3,2,1", "Charm Person, Tasha's Hideous Laughter, Hold Person, Mirror Image, Fear, Hypnotic Pattern, Suggestion, Charm Monster, Confusion, Dominate Person, Mass Suggestion"),
    "Legendary Actions": legend(3, { cost: 1, attack: "claw" }, { cost: 2, act: "Siren Song" }, { cost: 2, spell: 9 }),
  },
  "Great Unclean One": {
    Regeneration: { regen: { n: 15, stops: [] } }, "Diseased Wounds": on("sword|flail", diseased),
    "Crawling with Nurglings": aura("Crawling with Nurglings", "front", { dmg: [2, 6, 0, "piercing"] }, { at: "end" }),
    Burst: { leaves: { name: "Swarm of Nurglings", n: 1 } },
    Vomit: breath("Vomit", 0, [10, 6, 0, "poison"], { tag: "poison" }),
    Spells: casts(5, -2, "4,4,4,3,2,1", "Grease, Ray of Sickness, Blindness/Deafness, Ray of Enfeeblement, Stinking Cloud, Bestow Curse, Slow, Blight, Vitriolic Sphere, Cloudkill, Circle of Death"),
    "Legendary Actions": legend(3, { cost: 1, recharge: true }, { cost: 2, attack: "sword" }, { cost: 2, attack: "flail" }),
  },
  "Lord of Change": {
    "Bends Fate": { fate: true }, "Paralyzing Gaze": act("Paralyzing Gaze", "one", glare), "Unravel Magic": act("Unravel Magic", "one", { odd: "unravel" }, { uses: 0 }),
    Spells: casts(8, -4, "5,5,5,5,5,3,2,1", "Charm Person, Magic Missile, Mirror Image, Scorching Ray, Fireball, Suggestion, Confusion, Dominate Person, Chain Lightning, Flesh to Stone, Prismatic Spray, Feeblemind"),
    "Legendary Actions": legend(3, { cost: 1, attack: "talon" }, { cost: 1, act: "Unravel Magic" }, { cost: 2, spell: 9 }),
  },
  Bloodthirster: {
    "Melting Whip": on("whip", corrode), Rampage: { rampage: true }, "Spell Eater": { eats: 3 },
    Hoof: act("Hoof", "one", [{ dmg: [3, 8, 6, "bludgeoning"] }, prone], { uses: 0, shots: { hit: 18, n: 1, d: 0, melee: true } }),
    "Legendary Actions": legend(3, { cost: 1, act: "Hoof" }, { cost: 2, attack: "melee weapon" }),
  },
} satisfies typeof KITS);

// Added on 2026-12-31.
/** Within 10 feet at the start of a turn: disadvantage until the next. */
const dizzying = (name: string) => aura(name, "front", e("spell", { ail: { state: C.HAMPERED, rounds: 1 } }), { immune: true });
Object.assign(KITS, {
  "Blue Horror": { Grudge: { edge: ["grudge"] } },
  Pixie: {
    "Sleep Arrows": act("Sleep Arrows", "one", e("spell", { tag: "sleep", ail: { state: C.ASLEEP, rounds: HOUR, fragile: true, shake: true } }), { shots: { hit: 5, n: 1, d: 0 } }),
    "Confusing Touch": act("Confusing Touch", "one", e("spell", { tag: "mind", ail: { state: C.CONFUSED, rounds: MINUTE } }), { uses: 1 }),
    "Innate Spells": innate(-1, { Confusion: 1, "Dispel Magic": 1, Entangle: 1, "Phantasmal Force": 1, Sleep: 1 }),
  },
  "Blink Dog": { "Locked Jaw": { ...on("bite", held), locks: "bite" }, Blink: { blinks: { from: 7, dmg: [1, 6, 0, "piercing"] } } },
  "Chaos Fury": { "Picks on the Weak": { edge: ["weak"] } },
  Dryad: { Charm: act("Charm", "one", e("spell", { mod: 2, tag: "charm", ail: { state: C.DOMINATED, jars: "spell" } }), { uses: 1 }) },
  "Pink Horror": {
    "Mad Cackling": dizzying("Mad Cackling"), Split: { leaves: { name: "Blue Horror", n: 2 } },
    Spells: casts(0, 0, "3", "Grease, Magic Missile, Tasha's Hideous Laughter"),
  },
  "Swarm of Nurglings": { "Reduced Swarm": { swarm: [[1, 6, 0, "piercing"], [1, 4, 0, "poison"]] }, "Diseased Wounds": on("bites", diseased) },
  Daemonette: { "Slips Away": { flyby: true } },
  "Flesh Hound": { "Pack Tactics": pack },
  "Screamer of Tzeentch": { "Slashing Pass": act("Slashing Pass", "two", e("blast", { dmg: [3, 6, 0, "slashing"], half: true })), "Eats Spells": on("bite", { odd: "unravel" }) },
  "Flamer of Tzeentch": { "Sheet of Fire": breath("Sheet of Fire", 0, [5, 6, 0, "fire"], { tag: "fire" }) },
  "Invisible Stalker": { Invisible: { unseen: true } },
  "Rot Fly of Nurgle": { Regeneration: { regen: { n: 3, stops: [] } }, "Diseased Wounds": on("proboscis", diseased), "Acid Spray": breath("Acid Spray", 0, [5, 6, 0, "acid"]) },
  Salamander: { "Burning Coils": { ...on("tail", e("STR", { ail: { ...HELD, dot: { dmg: [2, 6, 0, "bludgeoning"], also: [1, 6, 0, "fire"], on: "foe" } } })), busy: "tail" } },
  "Beast of Nurgle": { Regeneration: { regen: { n: 5, stops: [] } }, "Diseased Touch": on("tentacle", e("death", { odd: "disease", ail: paralyzed([1, 4]) })), "New Playmate": { playful: true } },
  "Fiend of Slaanesh": { "Drowsy Musk": dizzying("Drowsy Musk") },
  "Green Hag": { "Innate Spells": innate(0, { "Ray of Enfeeblement": Infinity, Entangle: 2 }) },
  Xorn: { Lunge: { edge: ["emerges"] } },
  "Juggernaut of Khorne": {
    "Burning Blood": { thorns: [1, 8, 0, "fire"] },
    Stampede: act("Stampede", "two", e("blast", { dmg: [4, 8, 0, "bludgeoning"], half: true, ail: PRONE }), { recharge: 5 }),
    Trample: { bonus: { when: "prone", dmg: [1, 8, 0, "bludgeoning"], every: true, on: "hoof" } },
  },
} satisfies typeof KITS);

/** The beholder's rays, 1 to 10. */
export const EYE_RAYS: { name: string; effect: Effect; hit?: number }[] = [
  { name: "Charm", effect: e("spell", { mod: -1, tag: "charm", edge: "all", ail: { state: C.CHARMED, rounds: HOUR } }) },
  { name: "Sleep", effect: e("spell", { mod: -1, tag: "sleep", ail: { state: C.ASLEEP, rounds: MINUTE, fragile: true, shake: true } }) },
  { name: "Fear", effect: e("spell", { mod: -1, tag: "fear", ail: frightened }) },
  { name: "Slow", effect: e("spell", { mod: -1, ail: { state: C.SLOWED, rounds: MINUTE } }) },
  { name: "Paralyzing", effect: e("death", { mod: -1, ail: paralyzed(MINUTE, "death") }) },
  { name: "Telekinetic", effect: e("spell", { mod: -1, ail: { state: C.RESTRAINED, rounds: 1 } }) },
  { name: "Petrification", effect: e("petri", { mod: -1, by: 0, worse: "stone" }) },
  { name: "Disintegration", effect: e("death", { mod: -1, dmg: [10, 6, 40, "force"], half: true, odd: "devour" }) },
  { name: "Death", effect: e("death", { mod: -1, dmg: [7, 8, 30, "necrotic"], half: true }) },
  { name: "Cause Serious Wounds", effect: { dmg: [6, 10, 0, "necrotic"] }, hit: 10 },
];

/** Spells monsters cast on themselves and each other, from the Spell Compendium. rounds: Infinity for an hour or more. up: more targets for each higher slot. */
export type BuffKind = "veil" | "images" | "faith" | "bark" | "bless" | "prayer" | "globe" | "honed";
export const BUFFS: Record<string, { level: number; kind: BuffKind; who: "self" | "one" | "three" | "all"; rounds: number; up?: number }> = {
  Bless: { level: 1, kind: "bless", who: "three", rounds: 10, up: 1 },
  "Shield of Faith": { level: 1, kind: "faith", who: "one", rounds: 100 },
  Barkskin: { level: 2, kind: "bark", who: "one", rounds: Infinity },
  "Mirror Image": { level: 2, kind: "images", who: "self", rounds: 10 },
  Prayer: { level: 3, kind: "prayer", who: "all", rounds: 10 },
  "Greater Invisibility": { level: 4, kind: "veil", who: "one", rounds: 10 },
  "Holy Weapon": { level: 5, kind: "honed", who: "self", rounds: Infinity },
  "Globe of Invulnerability": { level: 6, kind: "globe", who: "self", rounds: 10 },
};
/** The highest level of spell that a Globe of Invulnerability keeps out. */
export const GLOBE_STOPS = 5;

/** Spells monsters cast that put a condition on characters, from the Spell Compendium. up: more targets for each higher slot. */
/** up: more targets for each slot level above the spell's own. A half is one more for every two. */
export interface Hex { level: number; reach: "one" | "two" | "three" | "all" | "sleep" | "word" | "holy"; up?: number; effect: Effect }
export const HEXES: Record<string, Hex> = {
  Bane: { level: 1, reach: "three", up: 1, effect: e("spell", { ail: { state: C.BANED, rounds: MINUTE } }) },
  "Cause Fear": { level: 1, reach: "one", up: 1, effect: e("spell", { tag: "fear", ail: { state: C.FRIGHTENED, rounds: MINUTE } }) },
  "Charm Person": { level: 1, reach: "one", up: 1, effect: e("spell", { tag: "charm", edge: "all", ail: { state: C.CHARMED, rounds: HOUR } }) },
  "Tasha's Hideous Laughter": { level: 1, reach: "one", effect: e("spell", { ail: { state: C.STALLED | C.PRONE, rounds: MINUTE } }) },
  "Charm Monster": { level: 4, reach: "one", up: 1, effect: e("spell", { tag: "charm", edge: "all", ail: { state: C.CHARMED, rounds: HOUR } }) },
  "Flesh to Stone": { level: 6, reach: "one", effect: e("petri", { by: 0, worse: "stone" }) },
  Command: { level: 1, reach: "one", up: 1, effect: e("spell", { tag: "mind", ail: { state: C.STALLED, rounds: 1 } }) },
  Entangle: { level: 1, reach: "two", effect: e("spell", { ail: { state: C.RESTRAINED, rounds: MINUTE, escape: true } }) },
  "Faerie Fire": { level: 1, reach: "two", effect: e("spell", { ail: { state: C.OUTLINED, rounds: MINUTE } }) },
  Grease: { level: 1, reach: "two", effect: e("spell", { ail: PRONE }) },
  Sleep: { level: 1, reach: "sleep", up: 2, effect: { tag: "sleep", ail: { state: C.ASLEEP, rounds: MINUTE, fragile: true, shake: true } } },
  "Blindness/Deafness": { level: 2, reach: "one", up: 1, effect: e("spell", { ail: { state: C.BLINDED, rounds: MINUTE } }) },
  "Hold Person": { level: 2, reach: "one", up: 0.5, effect: e("death", { ail: { state: C.PARALYZED, rounds: MINUTE } }) },
  "Ray of Enfeeblement": { level: 2, reach: "one", effect: e("spell", { ail: { state: C.ENFEEBLED, rounds: MINUTE } }) },
  "Stinking Cloud": { level: 2, reach: "two", effect: e("spell", { tag: "poison", ail: { state: C.STALLED, rounds: 1 } }) },
  "Bestow Curse": { level: 3, reach: "one", effect: e("spell", { ail: { state: C.CURSED, rounds: MINUTE } }) },
  Fear: { level: 3, reach: "two", effect: e("spell", { tag: "fear", ail: { state: C.FLEEING, rounds: MINUTE } }) },
  "Hypnotic Pattern": { level: 3, reach: "two", effect: e("spell", { tag: "charm", ail: { state: C.TRANCE, rounds: MINUTE, fragile: true, shake: true } }) },
  Slow: { level: 3, reach: "all", effect: e("spell", { ail: { state: C.SLOWED, rounds: MINUTE } }) },
  Suggestion: { level: 3, reach: "one", effect: e("spell", { tag: "mind", ail: { state: C.TRANCE, rounds: HOUR, fragile: true } }) },
  Banishment: { level: 4, reach: "one", up: 1, effect: e("spell", { ail: { state: C.GONE, rounds: MINUTE, shaken: "spell" } }) },
  Confusion: { level: 4, reach: "two", effect: e("spell", { tag: "mind", ail: { state: C.CONFUSED, rounds: MINUTE } }) },
  "Dominate Person": { level: 5, reach: "one", effect: e("spell", { tag: "charm", edge: "all", ail: { state: C.DOMINATED, rounds: MINUTE } }) },
  // Two characters inside, as for the party's own dome over two enemies. Nothing gets in or out.
  "Wall of Force": { level: 5, reach: "two", effect: { ail: { state: C.GONE, rounds: 100 } } },
  Forcecage: { level: 7, reach: "one", effect: { ail: { state: C.GONE, rounds: HOUR } } },
  Telekinesis: { level: 5, reach: "one", effect: e("spell", { ail: { state: C.RESTRAINED, rounds: 1 } }) },
  "Mass Suggestion": { level: 6, reach: "all", effect: e("spell", { tag: "mind", ail: { state: C.TRANCE, rounds: HOUR, fragile: true } }) },
  "Divine Word": { level: 7, reach: "holy", effect: e("death") },
  "Power Word Stun": { level: 7, reach: "word", effect: { ail: { state: C.STUNNED, rounds: [1, 4] } } },
  "Dominate Monster": { level: 8, reach: "one", effect: e("spell", { tag: "charm", edge: "all", ail: { state: C.DOMINATED, rounds: HOUR } }) },
  Maze: { level: 8, reach: "one", effect: { ail: { state: C.GONE, rounds: 100, escape: true } } },
};

/** Abilities that change nothing here, by name, and why. Any monster. */
export const NO_EFFECT: Record<string, string> = {};
const skip = (why: string, names: string) => names.split("|").forEach((n) => (NO_EFFECT[n] = why));
skip("moving about: there is no map", "Agile|Skirmisher|Swarm|Reel|Leap|Standing Leap|Snow Burst|Reactive Heads|Incorporeal Movement|Slippery|Teleport|Heat and Noise|Flapping Cloud|Web Walker|Swamp Strider|Amorphous|Spider Climb|Strong Swimmer|Squeeze|Tunneler|Ice Walk|Poor Depth Perception|Siege|Eats Metal and Wood|Tree Stride|Bounding|Air Form");
skip("holding someone does nothing by itself without a map", "Net");
skip("darkness and hiding: light is not tracked", "Shadowborn|Fog Sight|Blinding Sand|Shadow Cloak|Invisibility|Variable Illumination|Sunlight|Sunlight Sensitive|Sunlight Weakness|Sunlight Sensitivity|Sunlight Hypersensitivity|Light Sensitivity|Light Blindness|Clear Water");
skip("surprise is one d6 for everyone (David)", "Keen Sight|Keen Smell|Keen Sight and Smell|False Appearance|Transparent|Vigilant|Iron Scent|Echolocation|Detect Sentience|Beautiful Disguise|Silent");
skip("modelled with the monster's defences", "Magic Resistance|Spell Immunity|Limited Magic Immunity|Brass Collar|Lightning Absorption|Fire Absorption|Avoidance");
skip("needs something the party does not have", "Turn Undead|Warding Globe|Blessed Bolt|Doused|Stone Vulnerability|Earth Spells");
skip("the party saves Dispel Magic for its own people, and Antimagic Field is not modelled", "Antimagic Susceptibility");
skip("needs sunlight, running water, garlic, a stake or alcohol", "Running Water|Stake|Forbiddance|Repelled|Alcohol");
skip("a kind of protection spell: comes with the party's own", "Phantasms");
skip("changes only whom it attacks", "Berserk");
skip("modelled with its saves against control spells", "Fanatical|Two Heads|Three Heads|Fey Ancestry|Immutable Form");
skip("matters only to someone who resists ordinary weapons", "Magic Weapons|Magic Attacks");
skip("modelled with the monster's defences", "Blunt Magic Only");
skip("modelled with Turn Undead", "Pack Master|Cannot Be Turned");
skip("the undead it could command already fight for it", "Control Undead");
skip("after the fight", "Diabolical Restoration|Celestial Restoration|Abyssal Restoration|Undead Restoration|Reconstruction|Misty Escape|Bat Form|Create Wight|Rejuvenation|Phylactery");
skip("cold damage only slows its walk", "Cold Slows");
skip("the party would have to fight its own member", "Possession|Body Thief");
skip("the party ignores its tentacles and attacks the body", "Tentacles");
skip("the cone would stop the party's spells and its own eye rays alike", "Antimagic Cone");
skip("thrown rocks: no character throws them", "Catch Missiles");
skip("only when a character grabs it", "Barbed Hide");
skip("modelled with Engulf", "Pull Out");
skip("not in a fight", "Hears All|Reads Desires|Move|Swim Move|Burrow Move|All-Around Sight|Wakeful|Mimicry|Beast of Burden|Dragon's Friend|Weird Insight|Trusted Face|Twisted Wishes|Servitude|Speak with Plants|Never Loses the Trail|Perfect Tracking|Trackless|Treasure Sense");
skip("gives one ally advantage on its next attack: not tracked", "Exposing Blow");
/** Parts of modelled abilities that are left out. */
export const PARTLY: string[] = [
  "Roper: Strength is not halved after a failed save",
  "Vampires, wights, wraiths and mummies: nobody they kill rises later",
  "Dire Troll: nobody burns it while it is down and others still fight; it only stays down if the blow that drops it does 10 fire or acid damage",
  "Champion and Drow House Captain: Bodyguard and Living Shield work against weapon attacks, not attacks of spells",
  "Fomorian: the Curse of the Evil Eye gives disadvantage on attacks until the fight ends, and nothing on Blast saves",
  "Keeper of Secrets: its Siren Song costs someone in the back line their turn; the front line is next to it already",
  "Lord of Change: Feeblemind only does its damage, as for every caster here",
  "Annis Hag: nobody loses a turn to pick up what the Despairing Cackle makes them drop",
  "Xorn: its Lunge works on its first turn only: it does not go back into the stone during a fight",
  "Pink Horror and Great Unclean One: what comes out of them is worth no XP, like everything that joins during a fight",
  "Skriaxit: its storm does not hurt monsters of other kinds, and Strips Magic leaves spells on weapons alone",
];
/** Left out for one monster only. */
export const LEFT_OUT: Record<string, Record<string, string>> = {
  Aboleth: { "Slime Skin": "after the fight: the party finds water until someone cures it, and nobody is hurt by it here", "Innate Spells": "an illusion: does nothing here" },
  "Fog Giant": { "Innate Spells": "Fog Cloud: light and sight are not tracked" },
  Champion: { Disarm: "picking the weapon up again is the free object of the character's next move (Player's Handbook)" },
  Blackguard: { "Disease Touch": "it would give up its attacks, and the disease only matters after the fight" },
  Planetar: { "Healing Touch": "it would give up three attacks to heal about 18" },
  "Battle Horror": { "Spell Immunity": "its creator chooses the three spells, and the manual does not name any", "Healed by Magic Missile": "the party does not cast force spells at it" },
  Duergar: { Spells: "Enlarge and Invisibility cost it a turn each: protection spells are not built for monsters yet" },
  Rakshasa: { "Innate Spells": "none of them matter in a fight" },
  Archdruid: { "Change Shape": "turning into another monster is not built: it would have the beast's hit points as well as its own" },
  Oni: { "Change Shape": "its statistics stay the same" },
  Grimlock: { "Sound Sensitive": "needs a loud noise" },
  "Annis Hag": { "Innate Spells": "Fog Cloud and Disguise Self: light and sight are not tracked" },
  Plaguebearer: { "Droning Count": "the handbook does not say what Maintaining a spell is" },
  "Blue Horror": { Scrambler: "moving about: there is no map" },
  "Swarm of Nurglings": { Thieving: "it steals one small object: what characters carry loose is not tracked" },
  Xorn: { "Stone Spells": "the party does not know that these spells hurt it" },
};

for (const were of ["Jackalwere", "Wererat", "Wereraven", "Wereboar", "Werecrocodile", "Werewolf", "Weretiger", "Werebear"])
  LEFT_OUT[were] = { ...LEFT_OUT[were], "Change Shape": "its statistics stay the same", ...(were === "Jackalwere" ? {} : { Curse: "after the fight, on the night of a full moon: days are counted, the moon is not" }) };

/** Spells on monsters' lists that they do not cast here, and why. */
export const NOT_CAST: Record<string, string> = {};
const notCast = (why: string, names: string) => names.split("|").forEach((n) => (NOT_CAST[n] = why));
notCast("protection and illusion on themselves: not built for monsters yet, only for the party", "Shield|Mage Armor|Mirror Image|Barkskin|Bless|Prayer|Aid|False Life|Misty Step|Shield of Faith|Stoneskin|Greater Invisibility|Invisibility|Freedom of Movement|Globe of Invulnerability|Gaseous Form|Darkness|Fog Cloud|Sleet Storm|Enlarge/Reduce|Polymorph Self|Lesser Restoration|Shillelagh|Remove Curse|Gust of Wind|Wind Walk|Control Winds|Control Weather|Levitate");
notCast("walls and silence, which need a map", "Silence|Wall of Force|Forcecage");
notCast("summons: comes with summoning spells", "Animate Dead|Conjure Animals|Danse Macabre|Create Undead");
notCast("raises the dead", "Revivify|Raise Dead|Resurrection|Regenerate");
notCast("takes its action every turn, or needs someone with few hit points: it always has something better", "Crown of Madness|Color Spray");
notCast("works on beasts only", "Dominate Beast");
notCast("ends the fight for someone by sending them to another plane", "Plane Shift");
notCast("not in the Spell Compendium", "Power Word Blind|Produce Flame|Detect Invisibility|Read Magic");

const strip = (a: string) => a.replace(/ \(.*/, "");
/** How an ability of a monster is treated: true if modelled, otherwise the reason it is not. */
export function covered(monster: string, ability: string): true | string | null {
  const a = strip(ability);
  if (KITS[monster]?.[a]) return true;
  const why = LEFT_OUT[monster]?.[a] ?? NO_EFFECT[a];
  if (why) return why;
  // Lines under Legendary Actions are part of that entry.
  if (/\(cost /.test(ability) && KITS[monster]?.["Legendary Actions"]) return true;
  return null;
}

// What --changes says about abilities.
for (const [monster, { abilities }] of [...Object.entries(RULINGS), ...Object.entries(CHANGES)]) for (const [name, change] of Object.entries((abilities ?? {}) as Record<string, Record<string, unknown> | null>)) {
  const kit = (KITS[monster] ??= {});
  if (!kit[name]) throw new Error(`--changes: ${monster} has no ability called "${name}" that the simulator uses. It has ${Object.keys(kit).join(", ") || "none"}`);
  kit[name] = change ? (adjust(kit[name], change) as Part) : handled;
}

/** One line in the report for each modelled ability. */
export const ABILITIES: { monster: string; name: string }[] = [];
const ids = new Map<string, number>();
for (const m of data.monsters) for (const name of Object.keys(KITS[m.name] ?? {})) {
  ids.set(`${m.name}/${name}`, ABILITIES.length);
  ABILITIES.push({ monster: m.name, name });
}
export const abilityId = (monster: string, name: string) => ids.get(`${monster}/${name}`) ?? -1;

/** Riders, acts and the rest with the number of the ability they came from. */
export interface Loaded extends Kit { owner: Record<string, number> }
export const KIT = new Map<string, Loaded>();
export const riderId = new Map<Rider, number>();
for (const [monster, list] of Object.entries(KITS)) {
  const k: Loaded = { hit: [], acts: {}, auras: {}, edge: [], magic: [], owner: {} };
  for (const [name, p] of Object.entries(list)) {
    const id = abilityId(monster, name);
    for (const r of p.hit ?? []) {
      const own = { ...r };
      k.hit.push(own);
      riderId.set(own, id);
    }
    const { hit: _, acts, auras, edge, magic, needs, ...rest } = p;
    Object.assign(k.acts, acts);
    Object.assign(k.auras, auras);
    k.edge.push(...(edge ?? []));
    k.magic.push(...(magic ?? []).map((m) => ({ ...m, id })));
    if (needs) k.needs = { ...k.needs, ...needs };
    Object.assign(k, rest);
    for (const key of [...Object.keys(rest), ...(edge ?? [])]) k.owner[key] = id;
    k.owner[name] = id;
  }
  KIT.set(monster, k);
}
export const PLAIN: Loaded = { hit: [], acts: {}, auras: {}, edge: [], magic: [], owner: {} };

export const HEX_NAMES = Object.keys(HEXES);
/** Whether each use of an ability adds to the totals. The rest only change a number, or are part of another ability. */
const QUIET = new Set(["unseen", "playful", "busy", "clutch", "harpoon", "crit", "belly", "apart", "flies", "dulls", "regrips", "needs", "wide", "grip", "slowed", "displaced", "formation", "leads", "noHealing", "swarm", "transfers", "wall", "gloom", "storm"]);
export const counted = (monster: string, name: string) => Object.keys(KITS[monster]?.[name] ?? {}).some((k) => !QUIET.has(k));
