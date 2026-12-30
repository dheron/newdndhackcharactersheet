// One campaign: a random party from level 1 until everyone reaches level 20 or everyone is dead.
import { spells } from "../../src/rules";
import { canPoint, dieWorth, teach, bookFor, fillSlots, nearlyUp, regainDice, spendDie, xpFor, bestArmour, buyWeapon, drainStrength, equip, gain, handOut, levelUp, newCharacter, nextWeapon, levelIn, outfit, refresh, slotsOf, strip, wear, type Character } from "./character";
import { GEAR, fromTable, gearByName, make, ofRarity, type Found, type Gear } from "./magic";
import { COIN_SETS, MAX_DUNGEON_LEVEL, emptyRoomDl, primaryDl, topDl, rollCoins, rollEncounter, rollItems, rollRoom, rollWandering, type Encounter, type FightKind, type Item } from "./dungeon";
import { check, mends, save } from "./conditions";
import { Fight, magicOn, slotFor, type Log } from "./fight";
import { CASTS as SPELLS, spellByName, type Spell } from "./spells";
import { W, defence, lapse, mageGain, shelter } from "./protect";
import { DEVICES, STAFFS, baseWand, build, deviceByName, powersOf, miscItem, potion, recharge, type Device, type Potion, type Power, type Thing } from "./devices";
import { canCopy, canRead, ownList, scroll, unroll, type Scroll } from "./scrolls";
import { CURE, HEAL, MAGE, POTION_COST, SCROLL_COST, SHIELDS, canMake, materials, potionHeals, shields } from "./crafting";
import { clumsiest, loud, onslaught, scoutOf, stealth } from "./scouting";
import type { Gift } from "./gifts";
import { disarm } from "./arms";
import { SUMMONS } from "./summons";
import tables from "../data/tables.json";
import { Dice } from "./rng";
import { canPrepare, combatSpellId, prepareToday, prepareUsual, type Book } from "./spellbook";
import { SETTINGS, STYLES, type Style } from "./settings";
import { MONSTERS } from "./monsters";
import { CELLS, SIZES, Stats, cellOf } from "./stats";

export interface Failure {
  seed: number;
  style: string;
  level: number;
  room: number;
  where: "room" | "wandering";
  kind: string;
  monsters: string;
  surprised: boolean;
  rounds: number;
  roomsSinceLongRest: number;
  party: { build: string; race: string; level: number; hp: number; maxHp: number; ac: number; hitDice: number }[];
}
export interface Result { outcome: "finished" | "wiped" | "stalled"; level: number; failure: Failure | null }
/** One fight, for the outlier check. */
export interface Seen { level: number; e: Encounter; hp: number; outcome: string; /** Has the party had a turn? */ acted: boolean; deaths: number; party: Character[] }
export interface Options {
  /** The party plays up from level 1 to this level, winning every fight untouched, and only then fights for real. For testing high levels. */
  startLevel?: number;
  /** Fight to the death, to compare with. */
  noRetreat?: boolean;
  /** Nobody uses magic items, to compare with. */
  noItems?: boolean;
  /** Only magic weapons, or only magic armour, are used. */
  only?: "Weapon" | "Armour";
  /** Every fight is won untouched, to see what treasure alone gives a party that lives. */
  charmed?: boolean;
  /** The party buys no armour, to compare with. */
  noArmour?: boolean;
  /** Casters keep no protection spells up between fights and cast none in them, to compare with. */
  noProtection?: boolean;
  /** Nobody uses potions or items with charges, to compare with. */
  noCharges?: boolean;
  /** Every party starts with these items, by name. */
  give?: string[];
  /** Nobody turns undead, to compare with. */
  noTurning?: boolean;
  /** Class abilities nobody uses, or no scrolls, to compare with. */
  without?: Gift[];
  /** Build ids for a fixed party; random when missing. */
  party?: number[];
}

/** What scouting a room led to. ready: everyone gets something ready first. sprung: they are in place for an ambush. */
interface Plan { ready: boolean; sprung: boolean }

const PRICES = tables.prices as Record<string, number>;
const priceOfThing = (d: Device) => (d.tier ? PRICES[d.tier]! : 1);
const KIND_NAMES = ["single monster", "group", "boss and minions"];

/** Classes with Remove Curse, a 3rd level spell, on their list. */
const RAISES = ["Raise Dead", "Resurrection"].map((n) => spellByName.get(n)!);
const RESTORES = new Set(Object.entries(spells).filter(([, c]) => c?.levels[2]?.includes("Lesser Restoration")).map(([name]) => name));
const REMOVES_CURSES = new Set(Object.entries(spells).filter(([, c]) => c?.levels[3]?.includes("Remove Curse")).map(([name]) => name));

const total = (slots: readonly number[]) => slots.reduce((a, b) => a + b, 0);
/** A caster's spell slots left, and all of them, in both classes. */
const slotsLeft = (c: Character) => total(c.slots) + (c.two ? total(c.two.slots) : 0);
const slotsMax = (c: Character) => total(c.slotsMax) + (c.two ? total(c.two.slotsMax) : 0);

export class Campaign {
  readonly dice = new Dice();
  readonly fight: Fight;
  party: Character[] = [];
  private gold = 0;
  private spent = 0;
  private hoard = 0; // treasure not yet counted as XP
  private spareArmour = new Map<string, number>();
  /** Magic weapons and armour nobody is using. */
  private stash: Found[] = [];
  /** Items with charges nobody is using, and the potions. */
  private pile: Thing[] = [];
  private bag: Potion[] = [];
  private scrolls: Scroll[] = [];
  private hours = 0;
  /** Magic weapons and armour found so far: +1, +2, then +3 or better, weapon then armour. */
  private readonly haul = [0, 0, 0, 0, 0, 0];
  private restedAt = -999;
  private missing = 0;
  /** On the way to town, and safe there: the party ran and someone has to be replaced (David). Until the rest there ends. */
  private toTown = false;
  /** The dead whose bodies the party has, until the next long rest. */
  private bodies: Character[] = [];
  private carried: Character[] = [];
  private fled = false;
  /** The party has dropped back a dungeon level, and how often it has run since its last long rest. */
  private wary = false;
  private flights = 0;
  private roomsSince = 0;
  private failure: Failure | null = null;
  private seed = 0;
  private rooms = 0;
  private items: Item[] = [];
  private style: Style = STYLES[0]!;
  private log: Log = null;

  /** Counts for the way up to a start level, which nobody reads. */
  private readonly unread = new Stats();
  /** On the way up to the start level, every fight is won untouched. */
  private climbing = false;

  constructor(public stats: Stats, readonly options: Options = {}) {
    this.fight = new Fight(this.dice, !options.noRetreat);
    this.fight.uncharged = !!options.noCharges;
    this.fight.unprotected = options.noProtection ?? false;
    this.fight.unturning = options.noTurning ?? false;
    this.fight.without = options.without ?? [];
  }

  run(seed: number, style: Style, log: Log = null): Result {
    const { dice, stats } = this;
    dice.seed(seed);
    Object.assign(this, { party: [], gold: 0, spent: 0, hoard: 0, hours: 0, restedAt: -999, wary: false, toTown: false, flights: 0, missing: 0, bodies: [], stash: [], pile: [], bag: [], scrolls: [], roomsSince: 0, potionTrip: 0, townAt: 0, stocked: 0, failure: null, seed, rooms: 0, style, log });
    this.spareArmour.clear();
    this.fight.pets = [];
    this.fight.hour = 0;
    this.haul.fill(0);
    for (let i = 0; i < SETTINGS.partySize; i++) this.join(this.options.party?.[i]);
    this.climbing = false;
    for (const name of this.options.give ?? []) {
      const d = deviceByName.get(name);
      if (!d) throw new Error(`Unknown item "${name}". Items: ${DEVICES.map((x) => x.name).join(", ")}`);
      this.pile.push(build(d, dice));
    }
    this.shareThings();
    this.shop(1);
    if (this.options.startLevel) this.climb(this.options.startLevel);
    stats.campaigns++;
    let level = this.averageLevel();
    let best = level;
    for (let l = this.options.startLevel ? level : 1; l <= level; l++) stats.level.reached[l]!++;
    if (log) log(`Campaign ${seed}, ${style.name} party`);
    if (log) for (const c of this.party) log(`  ${describe(c)}`);
    const end = (outcome: Result["outcome"]): Result => {
      stats.level.ended[Math.min(level, 20)]!++;
      return { outcome, level, failure: this.failure };
    };
    while (this.rooms < SETTINGS.maxRooms) {
      level = this.averageLevel();
      if (level > best) {
        for (let l = best + 1; l <= level; l++) {
          stats.level.reached[l]!++;
          this.weigh(l);
        }
        best = level;
      }
      if (level >= 20) {
        stats.finished++;
        if (log) log("The whole party is level 20. The campaign is a success.");
        return end("finished");
      }
      this.rooms++;
      this.roomsSince++;
      this.hours += SETTINGS.hoursPerRoom;
      stats.level.rooms[level]!++;
      stats.level.hours[level]! += SETTINGS.hoursPerRoom;
      this.regrow(SETTINGS.hoursPerRoom);
      this.keepUp();
      const depth = this.dungeonLevel();
      stats.level.depth[level]! += depth;
      if (this.wary) stats.level.shallow[level]!++;
      if (!this.room(depth)) return end("wiped");
      if (this.rooms % SETTINGS.roomsPerCheck === 0 && !this.wander(1)) return end("wiped");
      if (!this.recover()) return end("wiped");
    }
    stats.stalled++;
    return end("stalled");
  }

  /** Plays from level 1 up to the start level, winning every fight untouched. The party has only what it found and bought on the way (David). */
  private climb(target: number): void {
    const { stats, log } = this;
    this.stats = this.unread;
    this.log = null;
    this.climbing = true;
    while (this.averageLevel() < target && this.rooms < SETTINGS.maxRooms) {
      this.rooms++;
      this.roomsSince++;
      this.hours += SETTINGS.hoursPerRoom;
      const before = this.averageLevel();
      this.room(this.dungeonLevel());
      if (this.rooms % SETTINGS.roomsPerCheck === 0) this.wander(1);
      this.recover();
      // Potions and scrolls get used up on the way: only those from the last level are left.
      if (this.averageLevel() > before && this.averageLevel() < target) this.bag.length = this.scrolls.length = 0;
    }
    this.climbing = false;
    this.stats = stats;
    this.log = log;
    this.rooms = 0;
  }

  /** What the party has found so far against what it should have by this level. */
  private weigh(level: number): void {
    const { stats, haul } = this;
    const want = EXPECTED[level - 1]!;
    let met = 0;
    haul.forEach((n, i) => {
      stats.haul[level * 6 + i]! += n;
      if (n < want[i]!) return;
      stats.haulMet[level * 6 + i]!++;
      met++;
    });
    if (met === 6) stats.haulAll[level]!++;
    const total = (a: readonly number[], k: number) => a[k]! + a[k + 2]! + a[k + 4]!;
    if (total(haul, 0) >= total(want, 0)) stats.haulWeapons[level]!++;
    if (total(haul, 1) >= total(want, 1)) stats.haulArmour[level]!++;
  }

  /** The party's average level, rounded down: how far the campaign has come. */
  private averageLevel(): number {
    let t = 0;
    for (const c of this.party) t += c.level;
    return Math.floor(t / this.party.length);
  }
  private lowestLevel(): number {
    let least = MAX_DUNGEON_LEVEL;
    for (const c of this.party) if (c.level < least) least = c.level;
    return least;
  }
  /** The dungeon level: that of the lowest level character, or one less for a party that has had to run too often (David). */
  private dungeonLevel(): number {
    return Math.max(1, this.lowestLevel() - (this.wary ? 1 : 0));
  }
  private ranAgain(): void {
    if (++this.flights < SETTINGS.fleesBeforeDropping || this.wary) return;
    this.wary = true;
    this.flights = 0;
    this.stats.droppedBack++;
    if (this.log) this.log(`  The party has run ${SETTINGS.fleesBeforeDropping} times since its last long rest, and drops back to dungeon level ${this.dungeonLevel()}.`);
  }

  private join(buildId?: number): Character {
    const c = newCharacter(this.dice, buildId);
    this.gold += this.dice.d(6) + this.dice.d(6);
    this.party.push(c);
    this.stats.build.made[c.buildId]!++;
    return c;
  }

  private raise(level: number): void {
    for (const c of this.party) {
      c.xp = xpFor(c.classes, level);
      levelUp(c, this.dice);
      const a = bestArmour(c, Infinity);
      if (a && !this.options.noArmour) wear(c, a.name);
      for (const silver of [false, true]) {
        const w = (!silver || level >= SETTINGS.silverFrom) && nextWeapon(c, silver);
        if (w) buyWeapon(c, w);
      }
      c.layOnHands = 5 * levelIn(c, "Paladin");
      fillSlots(c);
    }
    if (this.options.noItems) return;
    // What David's Loot and Magic Item Economy expects a party to have found by now, +1 to +3.
    EXPECTED[level - 1]!.forEach((n, i) => {
      const kind = i % 2 ? "Armour" : "Weapon";
      for (; n > 0; n--) {
        const item = ofRarity(i >> 1, kind, this.dice);
        if (!this.options.only || this.options.only === kind) this.stash.push(item);
      }
    });
    this.shareOut(this.stash.splice(0));
  }

  /**
   * One fight at the item's own level, with the item in the hands of whoever in the party gains most from it.
   * The rest of the party has what a party of that level is expected to have.
   */
  testGear(g: Gear, seed: number): void {
    const { dice, stats } = this;
    dice.seed(seed * GEAR.length + g.id);
    const level = GEAR_LEVEL[g.rarity]!;
    for (let tries = 0; ; tries++) {
      Object.assign(this, { party: [], gold: 0, spent: 0, hoard: 0, hours: 0, restedAt: -999, wary: false, toTown: false, flights: 0, missing: 0, bodies: [], stash: [], pile: [], bag: [], scrolls: [], roomsSince: 0, potionTrip: 0, townAt: 0, stocked: 0, failure: null, seed, rooms: 0, style: STYLES[seed % 2]!, log: null });
      for (let i = 0; i < SETTINGS.partySize; i++) this.join();
      this.raise(level);
      const item = make(g, dice);
      let top = tries < 20 ? 0 : -Infinity;
      let who: Character | null = null;
      let where = slotsOf(item)[0]!;
      for (const slot of slotsOf(item)) if (slot !== "spare") for (const c of this.party) {
        const n = gain(c, item, slot);
        if (n > top && n !== 0) [top, who, where] = [n, c, slot];
      }
      if (!who) {
        if (tries > 40) return;
        continue;
      }
      equip(who, item, where);
      break;
    }
    const e = rollWandering(level, dice);
    const before = stats.level.wipes[level]!;
    this.battle(level, e);
    stats.gear.fights[g.id]!++;
    if (stats.level.wipes[level]! > before) stats.gear.wipes[g.id]!++;
  }

  /** Would a random character of the item's level, with ordinary gear, be better off with it? */
  offerGear(g: Gear, seed: number): void {
    const { dice, stats } = this;
    dice.seed(seed * GEAR.length + g.id);
    const c = newCharacter(dice);
    c.xp = xpFor(c.classes, GEAR_LEVEL[g.rarity]!);
    levelUp(c, dice);
    const a = bestArmour(c, Infinity);
    if (a) wear(c, a.name);
    const item = make(g, dice);
    let top = 0;
    let where = slotsOf(item)[0]!;
    for (const slot of slotsOf(item)) if (slot !== "spare") {
      const n = gain(c, item, slot);
      if (n > top) [top, where] = [n, slot];
    }
    stats.gear.tried[g.id]!++;
    if (top <= 0) return;
    stats.gear.useful[g.id]!++;
    if (g.kind === "Weapon") return;
    const { ac } = c;
    equip(c, item, where);
    stats.gear.ac[g.id]! += c.ac - ac;
  }

  private room(level: number): boolean {
    const kind = rollRoom(this.dice);
    const { log } = this;
    if (kind === "empty") {
      if (log) log(`Room ${this.rooms} (dungeon level ${level}): empty`);
      return true;
    }
    if (kind === "emptyTreasure") {
      if (log) log(`Room ${this.rooms} (dungeon level ${level}): treasure, no monsters`);
      this.loot(3, emptyRoomDl(level), level);
      return true;
    }
    const treasure = kind.endsWith("Treasure");
    const k = (kind.startsWith("single") ? 0 : kind.startsWith("group") ? 1 : 2) as FightKind;
    const e = rollEncounter(level, k, treasure, false, this.dice);
    if (log) log(`Room ${this.rooms} (dungeon level ${level}): ${list(e)}${treasure ? ", with treasure" : ""}`);
    const plan = this.scout(level, e);
    if (plan === "avoid") return true;
    if (!this.battle(level, e, plan)) return false;
    if (treasure && !this.fled) this.loot(k, e.dl, e.dl);
    return true;
  }

  /** From which DL up a group is too much: the first DL for three, the second for four. Judged by the party, not the depth: one that has dropped back does not run from small monsters. */
  private limits(level: number): [number, number] {
    const strength = Math.max(level, this.lowestLevel());
    return [topDl(strength), primaryDl(strength)];
  }
  /** Someone looks into the room first (David). Then the party walks away, or gets ready, or tries to creep up. Failing costs nothing. */
  private scout(level: number, e: Encounter): Plan | "avoid" {
    const plan: Plan = { ready: false, sprung: false };
    const { party, stats, log } = this;
    const who = this.climbing || this.options.charmed || this.options.without?.includes("scouting") ? null : scoutOf(party);
    if (!who) return plan;
    const at = this.averageLevel();
    stats.level.scouted[at]!++;
    if (!check(who, "DEX", this.dice, { plus: -stealth(who), hard: loud(who) })) return plan;
    stats.level.seen[at]!++;
    if (log) log(`  ${who.build.name} scouts the room unseen`);
    const [top, strong] = this.limits(level);
    let tops = 0;
    let strongs = 0;
    for (const m of e.monsters) {
      if (m.dl >= top) tops++;
      if (m.dl >= strong) strongs++;
    }
    const standing = party.filter((c) => c.hp > 0);
    const left = standing.reduce((n, c) => n + c.hp, 0);
    const dread = onslaught(e.monsters, party) >= left * SETTINGS.dreads;
    if (tops >= 3 || strongs >= 4 || (dread && this.dice.next() < SETTINGS.avoids)) {
      stats.level.avoided[at]!++;
      if (log) log("  The party leaves the room alone.");
      return "avoid";
    }
    plan.ready = dread || strongs > 0 || e.monsters.length >= standing.length;
    if (check(clumsiest(party)!, "DEX", this.dice)) {
      plan.sprung = true;
      stats.level.crept[at]!++;
      if (log) log("  The party creeps up on them.");
    }
    return plan;
  }

  /** Rolls for wandering monsters. False if the party is wiped out. */
  private wander(checks: number): boolean {
    for (let i = 0; i < checks && !this.toTown; i++) {
      if (this.dice.d(SETTINGS.wanderDie) !== 1) continue;
      const level = this.dungeonLevel();
      const e = rollWandering(level, this.dice);
      if (this.log) this.log(`Wandering monsters: ${list(e)}`);
      if (!this.battle(level, e)) return false;
    }
    return true;
  }

  /** Told about every fight. */
  watch: ((s: Seen) => void) | null = null;

  private battle(level: number, e: Encounter, plan: Plan = { ready: false, sprung: false }): boolean {
    const { stats, party, fight } = this;
    const S = stats.level;
    // Campaign totals go by the party's level, and monster totals by the dungeon level.
    const at = this.averageLevel();
    e.wandering ? S.wanderFights[at]!++ : S.roomFights[at]!++;
    let hp = 0;
    let max = 0;
    let front = 0;
    for (const c of party) {
      hp += c.hp;
      max += c.maxHp;
      if (c.front) front++;
      for (const s of c.two ? [...c.prepared, ...c.two.prepared] : c.prepared) {
        const id = combatSpellId(s);
        if (id >= 0) stats.spellReady[id]!++;
      }
    }
    const full = party.length === SETTINGS.partySize;
    const tenth = Math.floor((10 * hp) / max);
    const cell = cellOf(level, e.kind, e.slot);
    const main = e.monsters[0]!;
    stats.cellFights[cell]!++;
    stats.monsterCell[main.id * CELLS + cell]!++;
    stats.mainFights[main.id]!++;
    stats.sizeFights[level * SIZES + e.monsters.length]!++;
    stats.hpFights[tenth]!++;
    if (full && tenth === 10) stats.freshFights[level * 3 + e.kind]!++;
    if (full) stats.frontFights[front]!++;
    let last = -1;
    for (const m of e.monsters) {
      stats.monster.count[m.id]!++;
      if (m.id !== last) stats.monster.fights[m.id]!++;
      last = m.id;
    }
    fight.hour = this.hours;
    fight.canSurprise = e.wandering;
    fight.sprung = plan.sprung;
    fight.forewarned = plan.ready;
    fight.gold = this.gold;
    fight.bag = this.bag;
    fight.scrolls = this.scrolls;
    for (const c of party) {
      for (const t of fight.things(c)) stats.thing.held[t.device.id]!++;
    }
    fight.tooStrong = this.limits(level);
    const outcome = this.options.charmed || this.climbing ? fight.skip() : fight.run(party, e.monsters, this.style, stats, this.log);
    // A summoned creature may win alone. With everyone else dead or turned to stone, that is still the end.
    const won = outcome !== "lost" && party.some((c) => !c.dead && !c.stone);
    this.watch?.({ level, e, hp: hp / max, outcome: won ? outcome : "lost", acted: fight.acted, deaths: fight.deaths, party });
    S.raiseSpend[at]! += this.gold - fight.gold;
    this.spent += this.gold - fight.gold;
    this.gold = fight.gold;
    this.fled = outcome === "fled";
    if (this.fled) S.fled[at]!++;
    if (fight.surprised) stats.surprisedFights++;
    S.rounds[at]! += fight.rounds;
    if (!won) {
      this.failure = {
        seed: this.seed, style: this.style.name, level, room: this.rooms, where: e.wandering ? "wandering" : "room",
        kind: KIND_NAMES[e.kind]!, monsters: list(e), surprised: fight.surprised, rounds: fight.rounds, roomsSinceLongRest: this.roomsSince,
        party: party.map((c) => ({ build: c.build.name, race: c.race.name, level: c.level, hp: c.startHp, maxHp: c.maxHp, ac: c.ac, hitDice: c.hitDice })),
      };
      for (const c of party) if (!c.dead) fight.die(c, stats, MONSTERS[c.downedBy] ?? main, null);
      S.wipes[at]!++;
      stats.cellWipes[cell]!++;
      stats.mainWipes[main.id]!++;
      stats.sizeWipes[level * SIZES + e.monsters.length]!++;
      stats.hpWipes[tenth]!++;
      if (full && tenth === 10) stats.freshWipes[level * 3 + e.kind]!++;
      if (full) stats.frontWipes[front]!++;
      if (fight.surprised) stats.surprisedWipes++;
      if (fight.ambush) stats.ambushWipes++;
      last = -1;
      for (const m of e.monsters) {
        if (m.id !== last) stats.monster.wipes[m.id]!++;
        last = m.id;
      }
      if (this.log) this.log("  The whole party is dead. The campaign has failed.");
    }
    let out = won && fight.aftermath(party, stats, this.log);
    if (this.fled) {
      // Whoever has a free pair of hands carries a body out. The other dead are lost.
      let hands = 0;
      for (const c of party) if (!c.dead && !c.stone) hands += c.hp > 0 ? 1 : -1;
      this.carried.length = 0;
      const fallen = party.filter((c) => c.dead && !fight.left.includes(c)).sort((x, y) => y.xp - x.xp);
      for (const c of fallen) if (hands-- > 0) this.carried.push(c);
    }
    if (won) {
      unroll(party, this.scrolls);
      this.revive("Revivify", this.fled ? this.carried : party);
      this.pray(this.fled ? this.carried : party);
    }
    if (won && !this.fled) this.restore(party);
    if (won && !this.fled && !this.options.charmed && !this.climbing) this.callUp("after", fight.bodies());
    // Corroded weapons are cheap to replace; the cost is ignored.
    if (won) for (const c of party) if (c.main.worn || c.melee?.worn || c.off?.worn) refresh(c);
    if (out) out = !this.castHealing(() => party.some((c) => !c.dead && !c.stone && c.hp <= 0));
    stats.fell += fight.downs;
    if (won) stats.fellDied += fight.deaths;
    S.downs[at]! += fight.downs;
    S.deaths[at]! += fight.deaths;
    stats.cellDowns[cell]! += fight.downs;
    stats.cellDeaths[cell]! += fight.deaths;
    stats.mainDowns[main.id]! += fight.downs;
    stats.mainDeaths[main.id]! += fight.deaths;
    if (!won) return false;

    this.bury();
    if (this.party.length === 0) return false;
    let xp = 0;
    if (!this.fled) for (const m of e.monsters) xp += m.xp;
    S.monsterXp[at]! += xp;
    this.share(xp);
    if (this.log) this.log(`  ${this.fled ? "Got away" : "Won"} after ${fight.rounds} rounds. ${xp} XP. ${this.party.map((c) => `${c.build.name} ${c.hp}/${c.maxHp}`).join(", ")}`);
    if (this.fled) {
      this.ranAgain();
      if (this.party.length < SETTINGS.partySize) {
        this.toTown = true;
        stats.towns++;
        if (this.log) this.log("  The party goes back to town.");
      }
    }
    if (out) {
      // Stable characters come round with 1 hit point after 1d4 hours.
      const h = this.dice.d(4);
      this.pass(h);
      const ok = this.wander(1);
      if (!ok) return false;
      for (const c of this.party) if (c.hp <= 0) c.hp = 1;
    }
    return true;
  }

  /** Removes the dead. The party keeps the bodies if it won, or as many as it can carry if it ran. */
  private bury(): void {
    let n = 0;
    let found = false;
    for (const c of this.party) {
      if (c.stone) {
        // The party saves a petrified friend, even when it runs (David).
        this.bodies.push(c);
      } else if (c.dead) {
        // Left behind. The others get away with its magic items if they can reach them (David).
        if (this.fled && !this.carried.includes(c)) {
          this.missing++;
          if (this.fight.beyond.includes(c)) this.stats.gearLost += magicOn(c);
          else {
            this.stats.gearKept += magicOn(c);
            this.salvage(c);
            found = true;
          }
        } else this.bodies.push(c);
      } else this.party[n++] = c;
    }
    this.party.length = n;
    if (!n) return;
    // With nobody to raise the dead, their magic items are free too. The party puts them to use at once (David).
    if (this.bodies.some((c) => c.dead) && !this.party.some((c) => RAISES.some((id) => c.ready.includes(id) || canPrepare(c, SPELLS[id]!.name)))) {
      this.bodies = this.bodies.filter((c) => !c.dead || this.part(c));
      found = true;
    }
    if (found) this.shareOut(this.stash.splice(0));
  }
  /**
   * Divine Intervention, once a day at most, when there is something to ask for. The DM decides what the deity does.
   * Here it raises a dead friend as Resurrection does, or heals everyone (Claude's choice).
   */
  private pray(dead: Character[]): void {
    if (this.options.without?.includes("divine")) return;
    for (const c of this.party) {
      const level = levelIn(c, "Cleric");
      if (level < 10 || c.hp <= 0 || c.prayed || c.prayAgain > this.hours) continue;
      const t = dead.filter((x) => x.dead).sort((a, b) => b.xp - a.xp)[0];
      if (!t && !this.below(this.style.shortRestBelow, false)) return;
      c.prayed = true;
      this.stats.prayers++;
      if (level < 20 && this.dice.d(100) > level) continue;
      c.prayAgain = this.hours + SETTINGS.prayerRest;
      this.stats.answered[t ? 0 : 1]!++;
      if (this.log) this.log(`  ${c.build.name}'s deity ${t ? `returns ${t.build.name} to life` : "heals the party"}`);
      if (!t) {
        for (const x of this.party) if (mends(x)) x.hp = x.maxHp;
        return;
      }
      t.dead = t.dying = false;
      t.hp = t.maxHp;
      t.successes = t.failures = 0;
    }
  }
  /** Works out who can read what, after anything that changes it. */
  private sortScrolls(): void {
    this.fight.scrolls = this.scrolls;
    this.fight.readers = this.party;
    unroll(this.party, this.scrolls);
  }
  /** Wizards and Bards copy spells they lack into their spellbooks, by the handbook's rule for scrolls: gold, an Intelligence check, and the scroll is gone. */
  private copyScrolls(): void {
    if (!this.scrolls.length) return;
    for (const c of this.party) for (const b of c.two ? [c, c.two] : [c]) {
      if (b.castAs !== "Wizard" && b.castAs !== "Bard") continue;
      for (const x of [...this.scrolls].sort((p, q) => +ownList(b, q) - +ownList(b, p) || q.level - p.level)) {
        const s = SPELLS[x.cast]!;
        // Healing and raising the dead are worth more as scrolls to someone who can read them.
        const kept = x.made || (s.use === "heal" || s.revive !== null || s.cure !== null) && this.party.some((t) => canRead(t, x));
        const cost = SETTINGS.copyCost * x.level;
        if (kept || !canCopy(b, x) || cost > this.gold) continue;
        this.scrolls.splice(this.scrolls.indexOf(x), 1);
        this.gold -= cost;
        this.spent += cost;
        const ok = check(c, "INT", this.dice);
        if (ok) b.known.push(x.name);
        ok ? this.stats.scrollsCopied++ : this.stats.copyFailed++;
        if (this.log) this.log(`  ${c.build.name} ${ok ? "copies" : "fails to copy"} ${x.name} from a scroll`);
      }
    }
  }
  /** Takes everything magic from someone who is gone. */
  private salvage(c: Character): void {
    this.stash.push(...strip(c));
    this.pile.push(...c.things.splice(0));
    refresh(c);
  }
  private shareThings(): void {
    if (this.pile.length) handOut(this.party, this.pile, priceOfThing, this.log && ((c, t) => this.log!(`  ${c.build.name} takes the ${t.device.name}`)));
  }
  /** A Pearl of Power gives back the highest slot it can, once a day. */
  private recall(): void {
    for (const c of this.party) for (const t of c.things) {
      if (!t.device.recalls || t.charges < 1 || c.hp <= 0) continue;
      let from: Book | null = null;
      let at = -1;
      for (const b of c.two ? [c, c.two] : [c]) for (let i = 0; i < Math.min(t.device.recalls, b.slots.length); i++) if (b.slots[i]! < b.slotsMax[i]! && i > at) [from, at] = [b, i];
      if (!from) continue;
      from.slots[at]!++;
      t.charges--;
      this.stats.thing.uses[t.device.id]!++;
      if (this.log) this.log(`  ${c.build.name} recalls a level ${at + 1} spell with the Pearl of Power`);
    }
  }
  /** Gives up on a body the party has, and keeps what it had on. */
  private part(c: Character): false {
    this.missing++;
    const magic = c.worn.armour !== null;
    this.stats.gearKept += magicOn(c);
    this.salvage(c);
    if (c.armour && !magic) this.spareArmour.set(c.armour, (this.spareArmour.get(c.armour) ?? 0) + 1);
    return false;
  }

  private lose(c: Character): void {
    this.missing++;
    this.salvage(c);
    this.stats.stoneLost++;
    if (this.log) this.log(`  ${c.build.name} is lost as a statue`);
  }
  /** Takes the gold a spell cast through the fight's own code has used. */
  private pay(): void {
    const n = this.gold - this.fight.gold;
    this.gold -= n;
    this.spent += n;
    this.stats.level.raiseSpend[this.averageLevel()]! += n;
  }
  /** A long rest is when casters choose their spells, so one who can prepare what the party needs does. Nobody has to if someone else has it ready. */
  private prepares(c: Character, id: number): void {
    const { name } = SPELLS[id]!;
    if (c.hp <= 0 || c.ready.includes(id) || this.party.some((x) => x.hp > 0 && x.ready.includes(id) && slotFor(x, SPELLS[id]!, false))) return;
    if (prepareToday(c, name) && this.log) this.log(`  ${c.build.name} prepares ${name}`);
  }
  /** Greater Restoration for anyone turned to stone. */
  private restore(group: Character[], rested = false): void {
    const id = spellByName.get("Greater Restoration")!;
    const s = SPELLS[id]!;
    for (const c of this.party) {
      if (rested && this.gold >= s.cure!.gold && group.some((t) => t.stone)) this.prepares(c, id);
      if (c.hp <= 0 || !c.ready.includes(id)) continue;
      for (let slot = slotFor(c, s, false); slot && this.gold >= this.fight.cost(c, s, s.cure!.gold) && group.some((t) => t.stone); slot = slotFor(c, s, false)) {
        this.fight.spend(c, id, slot, this.stats);
        this.fight.gold = this.gold;
        this.fight.cureOne(c, group, id, this.stats, this.log);
        this.pay();
      }
    }
  }

  /** What a rest gives back: Strength and hit point maximum, unless a curse or a disease keeps them down. */
  private refreshed(c: Character): void {
    if (c.strLost) drainStrength(c, -c.strLost);
    if (c.maxLost && !c.cursed && !c.rot) {
      c.maxHp += c.maxLost;
      c.maxLost = 0;
    }
  }
  /** Magic for a disease: Lay on Hands, or Lesser Restoration by anyone who has it on their class list and a slot for it. */
  private treat(c: Character): void {
    if (!c.rot && !c.diseased) return;
    const paladin = this.party.find((x) => x.layOnHands >= 5 && x.hp > 0);
    const spare = (b: Book | null) => b !== null && RESTORES.has(b.castAs) && b.slots.some((n, i) => i >= 1 && n > 0);
    const h = paladin ?? (c.diseased ? this.party.find((x) => x.hp > 0 && (spare(x) || spare(x.two))) : undefined);
    if (!h) return;
    if (paladin) paladin.layOnHands -= 5;
    else {
      const { slots } = spare(h) ? h : h.two!;
      slots[slots.findIndex((n, i) => i >= 1 && n > 0)]!--;
    }
    c.rot = c.diseased = false;
    if (this.log) this.log(`  ${h.build.name} cures ${c.build.name} of a disease`);
  }
  /** Curses and diseases, once a day at the long rest. Anyone with Remove Curse on their class list and a slot for it casts it. */
  private sicken(): void {
    for (const c of this.party) {
      if (c.cursed) {
        const spare = (b: Book | null) => b !== null && REMOVES_CURSES.has(b.castAs) && b.slots.some((n, i) => i >= 2 && n > 0);
        const h = this.party.find((x) => spare(x) || spare(x.two));
        if (h) {
          const { slots } = spare(h) ? h : h.two!;
          slots[slots.findIndex((n, i) => i >= 2 && n > 0)]!--;
          c.cursed = false;
          this.stats.uncursed++;
          if (this.log) this.log(`  ${h.build.name} lifts the curse on ${c.build.name}`);
        }
      }
      this.treat(c);
      if (c.rot && save(c, "spell", 0, {}, this.dice) >= 0) c.rot = false;
      if (!c.cursed && !c.rot) continue;
      const n = c.cursed ? this.dice.roll(3, 6) : this.dice.d(10);
      c.maxHp -= n;
      c.maxLost += n;
      c.hp = Math.min(c.hp, c.maxHp);
      if (this.log) this.log(`  ${c.build.name} wastes away: ${c.maxHp} hit points at most`);
      if (c.maxHp > 0) continue;
      this.fight.die(c, this.stats, MONSTERS[c.cursedBy] ?? null, this.log);
      this.stats.level.deaths[this.averageLevel()]!++;
      this.missing++;
      this.salvage(c);
    }
    this.party = this.party.filter((c) => !c.dead);
  }

  /** Equal shares; Humans add their bonus. */
  private share(xp: number): void {
    const each = Math.floor(xp / this.party.length);
    for (const c of this.party) c.xp += each + Math.floor((each * (c.race.xpBonusPercent ?? 0)) / 100);
  }

  private loot(row: number, coinDl: number, itemKey: number): void {
    const level = this.averageLevel();
    const { stats, dice, items } = this;
    const coins = rollCoins(coinDl, COIN_SETS[row]!, dice);
    items.length = 0;
    rollItems(row, itemKey, dice, items);
    let value = 0;
    const fresh: Found[] = [];
    for (const i of items) {
      value += i.value;
      stats.itemsFound[i.id]!++;
      if (/ Potion$/.test(i.name)) {
        const p = potion(i.rarity, dice);
        if (!p) stats.dullPotions++;
        else {
          stats.potion.found[p.id]!++;
          if (!this.options.noItems && !this.options.noCharges) this.bag.push(p);
          if (this.log) this.log(`  Found: potion of ${p.name}`);
        }
        continue;
      }
      if (/ Scroll$/.test(i.name)) {
        const x = scroll(i.rarity, dice);
        stats.scrollsFound++;
        if (x.cast < 0) stats.dullScrolls++;
        else if (!this.options.noItems && !this.options.without?.includes("scrolls")) this.scrolls.push(x);
        if (this.log) this.log(`  Found: scroll of ${x.name}`);
        continue;
      }
      if (/ Misc /.test(i.name)) {
        const m = miscItem(i.name, dice);
        if (!m) {
          stats.miscBlanks++;
          continue;
        }
        stats.misc[m.id]!++;
        if (this.log) this.log(`  Found: ${m.name}`);
        const off = this.options.noItems || this.options.noCharges;
        const staff = STAFFS.includes(m.name) ? gearByName(m.name)! : null;
        const wand = baseWand(m.name, dice);
        const d = wand ? wand.device : deviceByName.get(m.name);
        if (wand && this.log) this.log(`  It is a ${wand.name}`);
        if (d) stats.thing.found[d.id]!++;
        if (staff) {
          stats.gear.found[staff.id]!++;
          if (!off && this.options.only !== "Armour") fresh.push(make(staff, dice));
        } else if (d?.teaches && !off) this.study(d);
        else if (d && !off) this.pile.push(build(d, dice));
        continue;
      }
      if (this.options.noItems || !/ (Weapon|Armour) /.test(i.name) || (this.options.only && !i.name.includes(` ${this.options.only} `))) continue;
      const item = fromTable(i.name, dice);
      if (!item) stats.blanks++;
      else {
        stats.gear.found[item.gear.id]!++;
        // Counted by the item's own bonus, not its rarity: the sheet has +1 weapons up to Artifact.
        if (item.gear.plus > 0) this.haul[Math.min(3, item.gear.plus) * 2 - (item.gear.kind === "Weapon" ? 2 : 1)]!++;
        fresh.push(item);
        if (this.log) this.log(`  Found: ${called(item)}`);
      }
    }
    this.shareOut(fresh);
    this.gold += coins;
    this.hoard += coins + value;
    stats.level.coins[level]! += coins;
    stats.level.itemValue[level]! += value;
    stats.level.items[level]! += items.length;
    if (this.log) this.log(`  Treasure: ${coins} gp in coins, gems and art; ${items.map((i) => i.name).join(", ")}`);
    this.shop(level);
  }

  /** A manual or tome is read at once (David) by whoever gets the most out of it, and then it is used up. */
  private study(d: Device): void {
    const stat = d.teaches!;
    let best: Character | null = null;
    let top = 0;
    for (const c of this.party) {
      const own = c.scores[stat] - (c.lift[stat] ?? 0);
      if (c.dead || c.stone || c.shape || own >= 24) continue;
      const casts = (...list: string[]) => c.classes.some((x) => list.includes(x));
      // Attacks for Strength and Dexterity, Hit Dice for Constitution, spells for the rest. A point that a belt already covers is no use, and from 14 up one is likely to raise a bonus.
      const worth = { STR: c.main.ranged ? 0 : 3 * c.attacks, DEX: c.main.ranged ? 3 * c.attacks : c.metal ? 0.5 : 1, CON: c.hitDiceMax * (c.front ? 0.6 : 0.4), INT: casts("Wizard") ? 5 : 0, WIS: casts("Cleric", "Druid") ? 5 : 0.5, CHA: casts("Paladin", "Bard") ? 2 : 0.1 }[stat];
      const n = worth * (c.lift[stat] ? 0.1 : 1) * (own >= SETTINGS.highScore - 1 ? 2 : 1);
      if (n > top) [best, top] = [c, n];
    }
    if (!best) return;
    teach(best, stat);
    this.stats.thing.uses[d.id]!++;
    if (this.log) this.log(`  ${best.build.name} reads the ${d.name}: ${stat} ${best.scores[stat]}`);
  }

  private shareOut(items: Found[]): void {
    this.shareThings();
    if (items.length) outfit(this.party, items, this.stash, this.log && ((c, item) => this.log!(`  ${c.build.name} takes the ${called(item)}`)));
  }

  /** Better armour, bought between fights: the front line first. */
  private shop(level: number): void {
    this.arm(level, false);
    if (!this.options.noArmour) this.dress(level);
    if (level >= SETTINGS.silverFrom) this.arm(level, true);
  }
  /** An ordinary blunt weapon, then a silvered one, for monsters that shrug off the rest. */
  private arm(level: number, silver: boolean): void {
    for (const c of this.party) {
      const w = nextWeapon(c, silver);
      if (!w || w.cost > this.gold) continue;
      if (this.log) this.log(`  ${c.build.name} buys a ${silver ? "silvered " : ""}${w.name} for ${w.cost} gp`);
      this.gold -= w.cost;
      this.spent += w.cost;
      this.stats.level.weaponSpend[level]! += w.cost;
      buyWeapon(c, w);
    }
  }
  private dress(level: number): void {
    for (const front of [true, false])
      for (const c of this.party) {
        if (c.front !== front || c.armourDone) continue;
        const a = bestArmour(c, this.gold);
        if (!a) continue;
        if (this.log) this.log(`  ${c.build.name} buys ${a.name} for ${a.cost} gp (AC ${c.ac} to ${a.ac})`);
        this.gold -= a.cost;
        this.spent += a.cost;
        this.stats.level.armourSpend[level]! += a.cost;
        this.stats.level.armourBought[level]!++;
        const old = wear(c, a.name);
        if (old) this.stash.push(old);
      }
  }

  private pass(hours: number): void {
    this.hours += hours;
    this.regrow(hours);
    this.stats.level.hours[this.averageLevel()]! += hours;
  }

  /** A Ring of Regeneration heals 1 hit point a round, which is 600 an hour. */
  private regrow(hours: number): void {
    for (const c of this.party) if (c.regrows && mends(c) && c.hp > 0) c.hp = Math.min(c.maxHp, c.hp + Math.round(600 * hours * c.regrows));
  }

  /** Would counting the treasure raise anyone's level? */
  private levelWaiting(): boolean {
    const each = Math.floor(this.hoard / this.party.length);
    return this.party.some((c) => nearlyUp(c, each));
  }

  private below(share: number, onlyIfNoDice: boolean): boolean {
    for (const c of this.party) if (!c.cursed && !c.diseased && c.hp < c.maxHp * share && (!onlyIfNoDice || c.hitDice === 0)) return true;
    return false;
  }

  /** Resting between rooms. False if wandering monsters wipe the party out. */
  private recover(): boolean {
    const { style } = this;
    // Badly hurt under the fur, it turns back to be healed. Dead or stone, it is itself again.
    for (const c of this.party) if (c.stowed && c.hp < c.maxHp * SETTINGS.healsBetween) c.stowed = null;
    this.sortScrolls();
    this.recall();
    this.healByWand(SETTINGS.wandHealsTo);
    this.layHands();
    // Magic before Hit Dice: spells and scrolls, then potions unless the party is about to camp (David).
    const hurt = () => this.party.some((c) => mends(c) && c.hp < c.maxHp * SETTINGS.healsBetween);
    this.castHealing(hurt, SETTINGS.healerKeeps);
    if (!(this.party.length < SETTINGS.partySize || this.slotsUsed() >= style.longRestAtSlotsUsed || this.levelWaiting())) this.drinkBetween();
    if (!this.toTown && this.crafts) {
      // Back to town whenever someone levels up, and once a level for potions (David).
      const up = this.levelWaiting();
      if (up || this.potionsLow()) {
        this.toTown = true;
        this.stats.level[up ? "townLevel" : "townPotions"][this.averageLevel()]!++;
        if (!up) this.potionTrip = this.averageLevel();
        if (this.log) this.log(`  The party goes back to town ${up ? "to train" : "for potions"}.`);
        return this.longRest();
      }
    }
    for (;;) {
      if (this.party.length < SETTINGS.partySize || this.below(style.longRestBelow, true) || this.slotsUsed() >= style.longRestAtSlotsUsed || this.levelWaiting()) return this.longRest();
      if (!this.below(style.shortRestBelow, false)) return true;
      this.pray([]);
      if (!this.below(style.shortRestBelow, false)) return true;
      // Hit Dice first, then healing spells. With neither, the loop goes round to a long rest.
      if (!this.shortRest()) return false;
      if (this.below(style.shortRestBelow, true)) this.castHealing(() => this.below(style.shortRestBelow, false), SETTINGS.healerKeeps);
      if (this.below(style.shortRestBelow, true) && style.shortRestBelow <= style.longRestBelow) return this.longRest();
    }
  }

  /** The share of the party's spell slots already spent. */
  private slotsUsed(): number {
    let left = 0;
    let max = 0;
    for (const c of this.party) {
      left += slotsLeft(c);
      max += slotsMax(c);
    }
    return max === 0 ? 0 : 1 - left / max;
  }

  /** Spells that last an hour or more, cast as soon as they are not up. Not with a slot more than one level above the spell's own. */
  private keepUp(): void {
    this.fight.hour = this.hours;
    for (const c of this.party) {
      if (c.on.length) lapse(c, (w) => w.ends <= this.hours);
      disarm(c, (b) => b.ends <= this.hours);
      if (c.stowed && c.stowed.ends <= this.hours) c.stowed = null;
    }
    this.hone();
    this.callUp("before", 0);
    if (this.options.noProtection) return;
    this.setAside();
    for (const c of this.party) {
      if (c.hp <= 0 || c.stowed) continue;
      // What magic armour always does for its wearer.
      const always = c.worn.armour?.spell;
      if (always) this.bind(c, spellByName.get(always) ?? -1);
      // Spells from wands and the like first, then the caster's own. Invisibility comes last: casting anything else would end it.
      const from: [id: number, slot: number, item: [Thing, Power] | null][] = [];
      for (const t of this.options.noCharges ? [] : this.fight.things(c)) for (const p of powersOf(t)) if (SPELLS[p.cast]!.shelter?.when === "before" && canPoint(c, t.device, p.cast)) from.push([p.cast, p.slot, [t, p]]);
      for (const id of c.ready) if (SPELLS[id]!.shelter?.when === "before") from.push([id, 0, null]);
      if (from.length > 1) from.sort((a, b) => +(SPELLS[a[0]]!.shelter!.state === W.HIDDEN) - +(SPELLS[b[0]]!.shelter!.state === W.HIDDEN));
      for (const [id, power, item] of from) {
        const s = SPELLS[id]!;
        const k = s.shelter!;
        if (item && item[1].cost > item[0].charges) continue;
        const gold = item ? 0 : this.fight.cost(c, s, k.gold);
        if (gold > this.gold) continue;
        const slot = power || slotFor(c, s, false);
        // A Thief's Backstab is worth a slot of the spell's own level, no more.
        if (!slot || slot > s.level + (k.state === W.HIDDEN ? 0 : 1)) continue;
        const help = (t: Character) => (t.hp <= 0 || (k.state === W.BOND && (t === c || !t.front || c.hp < c.maxHp / 2)) || t.wards & k.state ? 0 : k.state === W.MAGE ? mageGain(t) - 1 : k.state === W.BARK ? (15 - defence(t)) * (t.front ? 3 : 1) : k.state === W.LIFE ? +(t === c && !t.life) : k.state === W.HIDDEN ? (t.unseen || t.wards & W.UNSEEN || (k.who === "self" && t !== c) ? 0 : item && !item[1].cost ? 1 : t.backstab > 1 ? t.backstab * t.main.average : 0) : k.who === "self" && t !== c ? 0 : 1 + (t.front ? 100 : 0) - t.hp / 1000);
        const who = this.party.filter((t) => help(t) > 0).sort((a, b) => help(b) - help(a) || +(b === c) - +(a === c)).slice(0, k.n + (k.state === W.HIDDEN ? slot - s.level : 0));
        // Aid waits until it helps at least half the party.
        if (!who.length || (k.n > 1 && who.length < 2)) continue;
        if (item) this.useCharge(c, item);
        else this.fight.spend(c, id, slot, this.stats);
        this.gold -= gold;
        this.spent += gold;
        for (const t of who) {
          shelter(t, { state: k.state, id, by: c, ends: this.hours + k.lasts, left: 0 });
          this.stats.spell.enemies[id]!++;
          if (k.state === W.BOND) t.bond = c;
          else if (k.state === W.FEAST) {
            t.feast = this.dice.roll(2, 10);
            t.maxHp += t.feast;
            t.hp += t.feast;
            t.rot = t.diseased = false;
          } else if (k.state === W.AID) {
            t.aid = 5 * (1 + slot - s.level);
            t.maxHp += t.aid;
            t.hp += t.aid;
          } else if (k.state === W.LIFE) t.life = this.vigour(s, slot);
        }
        if (this.log) this.log(`  ${c.build.name} casts ${s.name} on ${who.map((t) => t.build.name).join(", ")}`);
      }
    }
  }

  /** Temporary hit points of False Life, or of Enhance Ability on Constitution. */
  private vigour(s: Spell, slot: number): number {
    return s.name === "Enhance Ability" ? this.dice.roll(2, 6) : this.dice.d(4) + 4 + 5 * (slot - s.level);
  }
  /** One use of an item between fights. */
  private useCharge(c: Character, [t, p]: [Thing, Power]): void {
    t.charges -= p.cost;
    this.stats.thing.uses[t.device.id]!++;
    this.stats.spell.casts[p.cast]!++;
    if (!t.device.once || t.charges > 0) return;
    this.stats.thing.gone[t.device.id]!++;
    c.things.splice(c.things.indexOf(t), 1);
  }
  /** The spell that is always on in a suit of magic armour. */
  private bind(c: Character, id: number): void {
    const s = SPELLS[id];
    if (!s || c.shape) return;
    if (s.arm) {
      if (!c.boons.some((b) => b.id === id)) this.fight.arms(c, c, id, s.level, null, Infinity);
    } else if (s.shelter && !(c.wards & s.shelter.state)) {
      if (s.shelter.state === W.LIFE) c.life = this.vigour(s, s.level);
      shelter(c, { state: s.shelter.state, id, by: c, ends: Infinity, left: 0 });
    }
  }
  /** Everything the party has that can cast a spell like this one. */
  private charged(which: (s: Spell) => boolean): [Character, Thing, Power][] {
    const out: [Character, Thing, Power][] = [];
    if (!this.options.noCharges) for (const c of this.party) if (c.hp > 0 && !c.stowed && c.things.length) for (const t of this.fight.things(c)) for (const p of powersOf(t)) if (t.charges >= p.cost && p.cost > 0 && which(SPELLS[p.cast]!) && canPoint(c, t.device, p.cast)) out.push([c, t, p]);
    return out;
  }
  /** Healing from wands, while someone is below this share of hit points. They come before Hit Dice and slots, and heal further than those do: a wand that only stopped the party from resting would do harm. */
  private healByWand(share: number): void {
    while (this.below(share, false)) {
      const x = this.charged((s) => s.heal !== null && s.name !== "Life Transference")[0];
      if (!x) return;
      const s = SPELLS[x[2].cast]!;
      if (this.log) this.log(`  ${x[0].build.name} uses the ${x[1].device.name}`);
      this.useCharge(x[0], [x[1], x[2]]);
      const before = this.party.reduce((n, c) => n + c.hp, 0);
      for (let i = s.again ? 10 : 1; i > 0; i--) this.fight.healOne(x[0], this.party, x[2].cast, x[2].slot, this.stats, this.log);
      if (this.party.reduce((n, c) => n + c.hp, 0) === before) return;
    }
  }

  /** Magic Weapon and Elemental Weapon, on the best fighter whose weapon is not magical. */
  private hone(): void {
    for (const [c, t, p] of this.charged((s) => s.arm?.when === "before")) {
      const best = this.party.filter((x) => x.hp > 0 && !x.main.item && !x.honed && (x.front || !x.caster)).sort((a, b) => b.attacks * b.main.average - a.attacks * a.main.average)[0];
      if (!best) return;
      this.useCharge(c, [t, p]);
      const { arm } = SPELLS[p.cast]!;
      this.fight.arms(c, best, p.cast, p.slot, null, this.hours + arm!.lasts, arm!.parts.length ? this.dice.pick(["acid", "cold", "fire", "lightning"] as const) : null);
      if (this.log) this.log(`  ${c.build.name} uses the ${t.device.name} on ${best.build.name}`);
    }
    for (const c of this.party) for (const id of c.hp > 0 && !c.stowed ? c.ready : []) {
      const s = SPELLS[id]!;
      if (s.arm?.when !== "before") continue;
      const slot = slotFor(c, s, false);
      if (!slot || slot > s.level + 1) continue;
      let best: Character | null = null;
      for (const t of this.party) if (t.hp > 0 && !t.main.item && !t.honed && (t.front || !t.caster) && (!best || t.attacks * t.main.average > best.attacks * best.main.average)) best = t;
      if (!best) return;
      this.fight.spend(c, id, slot, this.stats);
      this.stats.spell.enemies[id]!++;
      this.fight.arms(c, best, id, slot, null, this.hours + s.arm.lasts, s.arm.parts.length ? this.dice.pick(["acid", "cold", "fire", "lightning"] as const) : null);
      if (this.log) this.log(`  ${c.build.name} casts ${s.name} on ${best.build.name}`);
    }
  }
  /** Creatures that take a minute to call: an elemental before a fight, or the dead after one. One casting at a time. */
  private callUp(when: "before" | "after", bodies: number): void {
    const { fight } = this;
    for (const [c, t, p] of this.charged((s) => s.use === "summon" && SUMMONS[s.name]!.when === when && !SUMMONS[s.name]!.gold)) {
      const id = p.cast;
      if ((SUMMONS[SPELLS[id]!.name]!.corpses && bodies < 1) || SPELLS[id]!.name === "Conjure Elemental" || fight.pets.some((x) => x.pet!.id === id && x.pet!.by === c)) continue;
      this.useCharge(c, [t, p]);
      const come = fight.conjures(c, id, p.slot, bodies, this.stats, this.log);
      if (SUMMONS[SPELLS[id]!.name]!.corpses) bodies -= come.length;
      fight.pets.push(...come);
    }
    for (const c of this.party) for (const id of c.hp > 0 && !c.stowed ? c.ready : []) {
      const s = SPELLS[id]!;
      const k = s.use === "summon" ? SUMMONS[s.name]! : null;
      // One steed at a time.
      if (k?.hours === Infinity && fight.pets.some((p) => p.pet!.ends === Infinity && p.pet!.by === c)) continue;
      if (k?.when !== when || (k.corpses && bodies < 1) || fight.pets.some((p) => p.pet!.id === id && p.pet!.by === c)) continue;
      // The four elementals are DL 6, one more than a 5th level slot can call.
      const slot = s.name === "Conjure Elemental" ? slotFrom(c, s, 6) : slotFor(c, s, false);
      if (!slot || slot > s.level + 1) continue;
      const gold = k.gold * Math.min(3, bodies);
      if (fight.cost(c, s, gold) > this.gold) continue;
      this.gold -= fight.cost(c, s, gold);
      this.spent += fight.cost(c, s, gold);
      fight.spend(c, id, slot, this.stats);
      if (this.log) this.log(`  ${c.build.name} casts ${s.name}`);
      const come = fight.conjures(c, id, slot, bodies, this.stats, this.log);
      bodies -= k.corpses ? come.length : 0;
      fight.pets.push(...come);
    }
  }

  /** Healing potions, the weakest first, for whoever is worst off. */
  private drinkBetween(): void {
    const heals = (p: Potion) => SPELLS[p.cast]!.heal !== null && SPELLS[p.cast]!.name !== "Life Transference";
    for (;;) {
      let worst: Character | null = null;
      for (const c of this.party) if (mends(c) && c.hp < c.maxHp * SETTINGS.healsBetween && (!worst || c.hp / c.maxHp < worst.hp / worst.maxHp)) worst = c;
      const p = worst && this.bag.filter(heals).sort((a, b) => a.level - b.level)[0];
      if (!worst || !p) return;
      this.bag.splice(this.bag.indexOf(p), 1);
      this.stats.potion.drunk[p.id]!++;
      this.stats.spell.casts[p.cast]!++;
      if (this.log) this.log(`  ${worst.build.name} drinks a potion of ${p.name}`);
      this.fight.healOne(worst, [worst], p.cast, p.level, this.stats, this.log);
    }
  }

  /**
   * Healing spells and scrolls between fights, the best use of a slot first, until nobody needs one.
   * True if the need is met. A healer stops once only this share of its own slots is left; scrolls do not count.
   */
  private castHealing(needed: () => boolean, keep = 0): boolean {
    while (needed()) {
      const choices: [Character, number, number][] = [];
      let best = 0;
      for (const c of this.party) {
        if (c.hp <= 0) continue;
        const spare = !keep || slotsLeft(c) > keep * slotsMax(c);
        for (const id of c.ready) {
          const s = SPELLS[id]!;
          const slot = s.heal && s.name !== "Life Transference" && (spare || c.reads.includes(s)) ? slotFor(c, s, false) : 0;
          if (!slot) continue;
          const worth = this.fight.mending(s, slot, this.party) / slot;
          if (worth <= 0) continue;
          if (worth > best) choices.length = 0;
          if (worth >= best) choices.push([c, id, slot]);
          best = Math.max(best, worth);
        }
      }
      if (!choices.length) return false;
      const [c, id, slot] = this.dice.pick(choices);
      const s = SPELLS[id]!;
      if (this.log) this.log(`  ${c.build.name} casts ${s.name}`);
      this.fight.spend(c, id, slot, this.stats);
      // Aura of Vitality heals once a round for a minute.
      for (let i = s.again ? 10 : 1; i > 0; i--) this.fight.healOne(c, this.party, id, slot, this.stats, this.log);
    }
    return true;
  }

  /** Brings back the dead with one spell, if someone can cast it and the party can pay for it. */
  private revive(name: string, group: Character[], rested = false): void {
    const id = spellByName.get(name)!;
    const s = SPELLS[id]!;
    for (const c of this.party) {
      if (rested && this.gold >= s.revive!.gold && group.some((t) => t.dead)) this.prepares(c, id);
      if (c.hp <= 0 || !c.ready.includes(id)) continue;
      for (let slot = slotFor(c, s, false); slot && this.gold >= this.fight.cost(c, s, s.revive!.gold) && group.some((t) => t.dead); slot = slotFor(c, s, false)) {
        if (this.log) this.log(`  ${c.build.name} casts ${name}`);
        this.fight.spend(c, id, slot, this.stats);
        this.fight.gold = this.gold;
        this.fight.healOne(c, group, id, slot, this.stats, this.log);
        this.pay();
      }
    }
  }

  /** After a long rest: Resurrection or Raise Dead for the bodies the party has. The rest give up their armour. */
  private raiseBodies(): void {
    if (!this.bodies.length) return;
    this.revive("Resurrection", this.bodies, true);
    const whole = this.bodies.filter((c) => !c.dead);
    this.revive("Raise Dead", this.bodies, true);
    this.restore(this.bodies, true);
    // Nobody can cast it, so the party pays for a cure in town (David).
    for (const c of this.bodies) {
      if (!c.stone || this.gold < SETTINGS.stoneCure) continue;
      this.gold -= SETTINGS.stoneCure;
      this.spent += SETTINGS.stoneCure;
      this.stats.level.raiseSpend[this.averageLevel()]! += SETTINGS.stoneCure;
      this.stats.stoneCured++;
      c.stone = false;
      c.stoneHp = Math.max(1, c.stoneHp);
      if (this.log) this.log(`  ${c.build.name} is cured in town for ${SETTINGS.stoneCure} gp`);
    }
    for (const c of this.bodies) {
      if (c.stone) {
        this.lose(c);
        continue;
      }
      if (c.stoneHp > 0) {
        c.stoneHp = 0;
        c.hp = c.maxHp;
        this.party.push(c);
        continue;
      }
      if (c.dead) {
        this.part(c);
        continue;
      }
      c.weak = 4;
      if (whole.includes(c)) c.hp = c.maxHp;
      this.party.push(c);
    }
    this.bodies = [];
  }

  private layHands(): void {
    for (const p of this.party) {
      while (p.layOnHands > 0) {
        let worst: Character | null = null;
        for (const c of this.party) if (mends(c) && c.hp < c.maxHp / 2 && (!worst || c.hp / c.maxHp < worst.hp / worst.maxHp)) worst = c;
        if (!worst) break;
        const heal = Math.min(p.layOnHands, Math.ceil(worst.maxHp / 2) - worst.hp + 1);
        p.layOnHands -= heal;
        worst.hp = Math.min(worst.maxHp, worst.hp + heal);
        if (this.log) this.log(`  ${p.build.name} heals ${worst.build.name} for ${heal}`);
      }
    }
  }

  private shortRest(): boolean {
    this.stats.level.shortRests[this.averageLevel()]!++;
    if (this.log) this.log("Short rest.");
    this.pass(1);
    if (!this.wander(SETTINGS.shortRestChecks)) return false;
    // Bonfire Charm.
    const charm = Math.max(0, ...this.party.flatMap((c) => c.things.map((t) => t.device.camp ?? 0)));
    for (const c of this.party) {
      this.refreshed(c);
      c.shifts = 2; // Wild Shape
      c.stowed = null; // both uses are back, so it rests in its own body
      for (const t of c.inborn) if (t.device.quick) t.charges = 1;
      while (c.hitDice > 0 && !c.cursed && !c.diseased && c.maxHp - c.hp >= dieWorth(c)) {
        const before = c.hp;
        c.hp = Math.min(c.maxHp, c.hp + spendDie(c, this.dice) + charm);
        this.stats.level.restDice[this.averageLevel()]!++;
        this.stats.level.restHp[this.averageLevel()]! += c.hp - before;
      }
    }
    return true;
  }

  /** Glyphs around the camp, from slots that are about to come back, while the party has gold to spare. */
  private setTraps(): void {
    const { traps } = this.fight;
    for (const c of this.party) for (const id of c.hp > 0 ? c.ready : []) {
      const s = SPELLS[id]!;
      const slot = s.trap && !traps.some((t) => t.id === id) && this.gold >= SETTINGS.trapGold * s.trap ? slotFor(c, s, true) : 0;
      if (!slot) continue;
      this.gold -= s.trap;
      this.spent += s.trap;
      this.fight.spend(c, id, slot, this.stats);
      traps.push({ by: c, id, slot });
      if (this.log) this.log(`  ${c.build.name} sets a ${s.name}`);
    }
  }
  /** Contingency: a protection spell set aside for the next dangerous fight. The statuette is paid for once. */
  private setAside(): void {
    const id = spellByName.get("Contingency")!;
    for (const c of this.party) {
      if (c.hp <= 0 || c.stored || !c.ready.includes(id) || (!c.statuette && this.gold < 1500)) continue;
      const held = this.fight.storable(c);
      const slot = slotFor(c, SPELLS[id]!, false);
      if (held === null || !slot) continue;
      const at = slotFor(c, SPELLS[held]!, false);
      if (!at || at >= slot) continue;
      if (!c.statuette) {
        this.gold -= 1500;
        this.spent += 1500;
        c.statuette = true;
      }
      this.fight.spend(c, id, slot, this.stats);
      this.fight.spend(c, held, at, this.stats);
      c.stored = { id: held, slot: at };
      if (this.log) this.log(`  ${c.build.name} sets ${SPELLS[held]!.name} aside with Contingency`);
    }
  }

  /** A day's charges for magic items. */
  private refill(c: Character): void {
    for (const t of c.things) recharge(t, this.dice);
    for (const item of Object.values(c.worn)) {
      if (!item) continue;
      // A Staff of Striking whose last charge went badly is a plain quarterstaff now.
      if (item.gear.strikes) {
        if (item.used) {
          for (const k in c.worn) if (c.worn[k as keyof typeof c.worn] === item) c.worn[k as keyof typeof c.worn] = null;
          refresh(c);
          continue;
        }
        item.charges = Math.min(10, item.charges + this.dice.d(6) + 4);
      }
      item.used = false;
      for (const t of item.things) recharge(t, this.dice);
      if (item.gear.coat) item.charges = Math.min(3, item.charges + this.dice.d(3));
    }
  }

  // ---- Scrolls and potions made in town (Player's Handbook v3; what to make is David's) ----

  private get crafts(): boolean {
    return !this.options.charmed && !this.options.without?.includes("crafting");
  }
  /** The level at which the party last went to town for potions, the one at which it was last there, and the healing potions it left with. */
  private potionTrip = 0;
  private townAt = 0;
  private stocked = 0;
  /** Healing potions that are worth a turn to these characters. */
  private healing(): number {
    const least = this.goodHeal();
    return this.bag.filter((p) => potionHeals(p) >= least).length;
  }
  private goodHeal(): number {
    return (SETTINGS.potionShows * this.party.reduce((n, c) => n + c.maxHp, 0)) / this.party.length;
  }
  /** The lowest slot that makes a Cure Wounds potion worth having for this party, and that someone here has: 0 if nobody can make one. */
  private cureSlot(): number {
    const least = this.goodHeal();
    for (let slot = 1; slot <= 5; slot++) if (potionHeals({ ...CURE, level: slot }) >= least && this.party.some((c) => canMake(c, CURE.name, slot))) return slot;
    return 0;
  }
  /** Fewer than one healing potion each, and the skill and gold to make more. Once a level. */
  private potionsLow(): boolean {
    const level = this.averageLevel();
    if (this.options.noCharges || this.potionTrip === level || this.party.length < SETTINGS.partySize) return false;
    const n = this.healing();
    // Straight after a visit there is nothing new to do about it.
    if (n >= this.party.length || (this.townAt === level && n >= this.stocked)) return false;
    const purse = this.gold * SETTINGS.craftShare;
    const slot = this.cureSlot();
    return (slot > 0 && POTION_COST[slot]! <= purse) || (POTION_COST[6]! <= purse && this.party.some((c) => canMake(c, HEAL.name, 6)));
  }
  /** Up to 14 workdays in town, every caster on one thing at a time: a healing potion for each character, a protective one for each, then scrolls. */
  private craft(level: number): void {
    const { stats, dice, party } = this;
    let purse = Math.floor(this.gold * SETTINGS.craftShare);
    const workers = party.filter((c) => c.hp > 0 && (c.slotsMax.length > 0 || c.two !== null)).map((c) => ({ c, days: SETTINGS.craftDays }));
    type Worker = (typeof workers)[number];
    const pay = (w: Worker, days: number, cost: number, what: string) => {
      w.days -= days;
      purse -= cost;
      this.gold -= cost;
      this.spent += cost;
      stats.level.craftSpend[level]! += cost;
      if (this.log) this.log(`  ${w.c.build.name} makes a ${what} in ${days} days for ${cost} gp`);
    };
    const priceOf = (p: Potion) => POTION_COST[p.level]! + materials(SPELLS[p.cast]!);
    const brew = (w: Worker, p: Potion) => {
      pay(w, 2 * p.level, priceOf(p), `level ${p.level} potion of ${p.name}`);
      this.bag.push(p);
      stats.potion.made[p.id]!++;
      stats.level[potionHeals(p) ? "madeHeals" : "madeShields"][level]!++;
    };
    /** The potion of the highest level that leaves days and gold for the others still wanted. lower: how weak it may be if not. */
    const next = (list: readonly Potion[], want: number, lower: number): [Worker, Potion] | null => {
      const able = workers.flatMap((w) => list.filter((p) => 2 * p.level <= w.days && priceOf(p) <= purse && canMake(w.c, p.name, p.level)).map((p) => [w, p] as [Worker, Potion]));
      if (!able.length) return null;
      const days = [...new Set(able.map(([w]) => w))].reduce((n, w) => n + w.days, 0) / want;
      const fair = able.filter(([, p]) => p.level <= lower || (2 * p.level <= days && priceOf(p) <= purse / want));
      const from = fair.length ? fair : able;
      const best = fair.length ? Math.max(...from.map(([, p]) => p.level)) : Math.min(...from.map(([, p]) => p.level));
      return dice.pick(from.filter(([, p]) => p.level === best));
    };
    if (!this.options.noCharges) {
      const least = Math.max(1, this.cureSlot());
      const cures = [1, 2, 3, 4, 5].filter((slot) => slot >= least).map((slot) => ({ ...CURE, level: slot }));
      for (let want = party.length - this.healing(); want > 0; want--) {
        // Heal gives back 70 hit points, far more than anything else for the days it takes.
        const x = next([HEAL], 1, 6) ?? next(cures, want, least);
        if (!x) break;
        brew(...x);
      }
      let want = party.length - this.bag.filter(shields).length;
      for (let bare = party.filter((c) => mageGain(c) >= 2).length - this.bag.filter((p) => p.id === MAGE.id).length; bare > 0 && want > 0; bare--, want--) {
        const x = next([MAGE], 1, 1);
        if (!x) break;
        brew(...x);
      }
      for (; want > 0; want--) {
        const x = next(SHIELDS, want, 1);
        if (!x) break;
        brew(...x);
      }
    }
    if (!this.options.without?.includes("scrolls")) {
      const write = (w: Worker, id: number) => {
        const s = SPELLS[id]!;
        pay(w, s.level, SCROLL_COST[s.level]! + materials(s), `scroll of ${s.name}`);
        this.scrolls.push({ name: s.name, level: s.level, cast: id, made: true });
        stats.scrollsMade[id]!++;
        stats.level.madeScrolls[level]!++;
      };
      const fits = (w: Worker, id: number, gold: number) => {
        const s = SPELLS[id]!;
        return s.level > 0 && s.level <= w.days && SCROLL_COST[s.level]! + materials(s) <= gold && canMake(w.c, s.name, s.level);
      };
      const raise = spellByName.get("Revivify")!;
      const raiser = this.scrolls.some((x) => x.cast === raise) ? undefined : workers.find((w) => fits(w, raise, purse));
      if (raiser) write(raiser, raise);
      workers.forEach((w, i) => {
        // An even share of what is left for each caster.
        let share = purse / (workers.length - i);
        for (;;) {
          const list = w.c.ready.filter((id) => ["attack", "control", "guard", "heal"].includes(SPELLS[id]!.use) && SPELLS[id]!.shelter?.when !== "react" && !SPELLS[id]!.revive && fits(w, id, share));
          if (!list.length) break;
          const top = Math.max(...list.map((id) => SPELLS[id]!.level));
          const before = purse;
          write(w, dice.pick(list.filter((id) => SPELLS[id]!.level === top)));
          share -= before - purse;
        }
      });
    }
    const days = SETTINGS.craftDays - Math.min(SETTINGS.craftDays, ...workers.map((w) => w.days));
    stats.level.craftDays[level]! += days;
    this.townAt = level;
    this.stocked = this.healing();
    if (!days) return;
    // Time in town is not time in the dungeon: it is counted apart.
    this.hours += 24 * days;
    this.restedAt = this.hours;
    for (const c of party) {
      c.weak = Math.max(0, c.weak - days);
      for (let i = 0; i < days; i++) this.refill(c);
    }
  }

  private longRest(): boolean {
    // Only one long rest in 24 hours, so the party may have to wait.
    let wait = this.restedAt + SETTINGS.waitAfterLongRest - this.hours;
    while (wait > 0 && !this.toTown) {
      const h = Math.min(wait, SETTINGS.waitHoursPerCheck);
      this.pass(h);
      if (!this.wander(1)) return false;
      if (this.below(this.style.shortRestBelow, false) && this.party.some((c) => c.hitDice > 0 && c.hp < c.maxHp) && !this.shortRest()) return false;
      this.layHands();
      wait = this.restedAt + SETTINGS.waitAfterLongRest - this.hours;
    }
    for (const c of this.party) c.stowed = null;
    const level = this.averageLevel();
    this.stats.level.longRests[level]!++;
    if (this.log) this.log("Long rest.");
    this.pass(8);
    if (!this.toTown) this.setTraps();
    const safe = this.wander(SETTINGS.longRestChecks);
    this.fight.traps.length = 0;
    if (!safe) return false;
    for (const p of this.fight.pets) if (p.pet!.ends === Infinity) p.hp = p.maxHp;
    // Checked only now: the party may have run from wandering monsters while it waited or rested.
    const town = this.toTown;
    this.toTown = false;
    this.restedAt = this.hours;
    this.roomsSince = 0;
    this.store();
    // It has not run since it dropped back: ready for its own level again.
    if (this.flights === 0 || town) this.wary = false;
    this.flights = 0;
    // Treasure counts as XP once the party has rested in safety.
    this.stats.level.treasureXp[level]! += this.hoard;
    this.share(this.hoard);
    this.hoard = 0;
    // Before they sleep, so that the rest heals them.
    for (const c of this.party) if (c.diseased) this.treat(c);
    for (const c of this.party) {
      this.refreshed(c);
      prepareUsual(c);
      const n = levelUp(c, this.dice);
      if (n > 0 && this.log) this.log(`  ${describe(c)} (level up)`);
      if (!c.cursed && !c.diseased) c.hp = c.maxHp;
      regainDice(c);
      c.layOnHands = 5 * levelIn(c, "Paladin");
      fillSlots(c);
      if (c.weak > 0) c.weak--;
      this.refill(c);
    }
    this.sicken();
    if (this.party.length === 0) {
      this.stats.level.wipes[level]!++;
      return false;
    }
    this.copyScrolls();
    this.sortScrolls();
    this.raiseBodies();
    // Someone new, or items from someone who is gone: look through everything again.
    const changed = this.missing > 0;
    this.replace();
    if (changed) this.shareOut(this.stash.splice(0));
    if (town && this.crafts) this.craft(Math.min(this.averageLevel(), 20));
    this.shop(Math.min(level, 20));
    // Town is a full reset, also for anyone just raised or hired. A curse still has to be lifted.
    if (town) for (const c of this.party) {
      while (c.hitDice < c.hitDiceMax) regainDice(c);
      c.diseased = false; // someone there cures it
      if (!c.cursed) c.hp = c.maxHp;
      c.layOnHands = 5 * levelIn(c, "Paladin");
      fillSlots(c);
    }
    this.sortScrolls();
    this.stats.level.unspent[level]! += this.gold;
    return true;
  }

  /** Slots left at the end of the day go into a Ring of Spell Storing, the highest level spells that fit first. */
  private store(): void {
    for (const w of this.party) for (const t of w.things) {
      if (!t.stored) continue;
      let room = t.device.stores! - t.stored.reduce((n, p) => n + p.slot, 0);
      while (room > 0) {
        let best: [Character, number, number] | null = null;
        for (const c of this.party) for (const id of c.hp > 0 ? c.ready : []) {
          const s = SPELLS[id]!;
          if ((s.use !== "attack" && s.use !== "control") || !(s.parts.length || s.control) || s.again || s.slow || s.control?.gold || this.fight.byScroll(c, s)) continue;
          const slot = slotFor(c, s, false);
          if (slot && slot <= room && (!best || slot > best[2])) best = [c, id, slot];
        }
        if (!best) break;
        const [c, id, slot] = best;
        bookFor(c, SPELLS[id]!).slots[slot - 1]!--;
        t.stored.push({ cast: id, slot, cost: 0 });
        room -= slot;
        if (this.log) this.log(`  ${c.build.name} stores ${SPELLS[id]!.name} in ${w.build.name}'s ring`);
      }
    }
  }

  /** New characters for the dead: a share of the lowest living member's XP, starting equipment, plus armour the party kept. */
  private replace(): void {
    if (this.missing === 0) return;
    let least = Infinity;
    for (const c of this.party) least = Math.min(least, c.xp);
    for (; this.missing > 0; this.missing--) {
      const c = this.join();
      c.xp = Math.floor(least * SETTINGS.replacementXp);
      levelUp(c, this.dice);
      c.layOnHands = 5 * levelIn(c, "Paladin");
      fillSlots(c);
      for (const [name, n] of this.spareArmour) {
        if (n < 1 || !upgrade(c, name)) continue;
        this.spareArmour.set(name, n - 1);
      }
      if (this.log) this.log(`  A new character joins: ${describe(c)}`);
    }
  }
}

/** The lowest slot left of at least this level. */
function slotFrom(c: Character, s: Spell, level: number): number {
  const { slots } = bookFor(c, s);
  for (let l = level; l <= slots.length; l++) if (slots[l - 1]! > 0) return l;
  return 0;
}

function upgrade(c: Character, name: string): boolean {
  const a = bestArmour(c, Infinity);
  if (!a || a.name !== name) return false;
  const old = wear(c, name);
  if (old) throw new Error("A new character already has magic armour");
  return true;
}

/** Weapons and armour a party is expected to have found in all by each level: Weapon +1, Armour +1, Weapon +2, Armour +2, Weapon +3, Armour +3 (Loot and Magic Item Economy). */
export const EXPECTED = [
  [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0], [3, 1, 0, 0, 0, 0],
  [4, 1, 0, 0, 0, 0], [5, 2, 1, 0, 0, 0], [6, 2, 1, 1, 0, 0], [8, 3, 2, 1, 0, 0], [8, 4, 2, 2, 0, 0],
  [8, 4, 3, 2, 0, 0], [8, 4, 3, 3, 1, 0], [8, 4, 3, 3, 2, 0], [8, 4, 4, 3, 3, 0], [8, 4, 5, 4, 3, 1],
  [8, 4, 5, 4, 4, 1], [8, 4, 5, 4, 4, 2], [8, 4, 5, 4, 5, 2], [8, 4, 5, 4, 5, 3], [8, 4, 5, 4, 5, 3],
];
/** The level each rarity is tested at: the middle of its band in the same document. */
export const GEAR_LEVEL = [3, 6, 8, 11, 14, 18];
const called = (item: Found) => `${item.gear.name}${item.gear.bases.length > 1 ? ` (${item.base})` : ""}${item.foe ? `, ${item.foe}` : ""}`;

const describe = (c: Character) => `${c.build.name}, ${c.race.name}, level ${c.level}, ${c.hp}/${c.maxHp} hp, AC ${c.ac}, ${c.armour ?? "no armour"}${c.shield ? " and shield" : ""}, ${c.main.item ? c.main.item.gear.name : c.main.name} +${c.main.hit}`;
function list(e: Encounter): string {
  const count = new Map<string, number>();
  for (const m of e.monsters) count.set(m.name, (count.get(m.name) ?? 0) + 1);
  return [...count].map(([n, c]) => `${c} ${n}`).join(" and ");
}
