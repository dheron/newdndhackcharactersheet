// One fight, by the Combat chapter of Player's Handbook v3: side initiative, surprise, attacks, criticals, dying.
// Positions are a front line and a back line. This is the party's side; the monsters' side is in foes.ts.
import { GLOBE_STOPS, ABILITIES, C, HEX_NAMES, type Effect } from "./abilities";
import { CALM, F, FAR, FLACCID, IDLE, OUTSIDERS, MAMMALS, gripNames, type Control, type Grip, type Guard } from "./control";
import { canPoint, bookFor, levelIn, most, burnDie, ownAttack, wearWeapon, type Character, type Running, type Weapon } from "./character";
import { LIMP, OUT, PINNED, SHAKY, check, clear, cure, mends, reachable, release, save } from "./conditions";
import { MonsterSide, SHIELD, levelOf, sourceOf, type Foe, type Log, share } from "./foes";
import { beheads, type Found, type Gear } from "./magic";
import { MONSTERS, type Monster } from "./monsters";
import { ENERGIES, OUTLANDISH, TAINTS, FLY, UNNATURAL, VEILS, W, aloft, defence, lapse, mageGain, reveal, shelter, type Ward } from "./protect";
import { disarm, disguise, honedBy, settleArms, type Arm, type Boon } from "./arms";
import { SUMMONS, conjure, leavesBody } from "./summons";
import { potionHeals } from "./crafting";
import { threatOf, type Threat } from "./threats";
import type { Dice } from "./rng";
import { SETTINGS, type Style } from "./settings";
import { CASTS as SPELLS, SPELLS as LISTED, averagePart, rollPart, spellByName, type Damage, type Part, type SaveKind, type Spell } from "./spells";
import type { Stats } from "./stats";
import { turnOdds, turnResult } from "./turning";
import { BEAST, KINDS, KNOCKDOWN, SHOCK, STIFFEN, powersOf, type Potion, type Power, type Thing } from "./devices";
import { TALLY, chooseForm, beastsFor, inspired, inspirationDie, revert, transform, type Gift } from "./gifts";
import { unroll, type Scroll } from "./scrolls";

export type Outcome = "won" | "lost" | "fled";
export type { Log } from "./foes";

export class Fight extends MonsterSide {
  /** Gold for spells that use up diamonds; the campaign sets it and reads it back. */
  gold = 0;
  /** The party runs on sight from 3 or more monsters of the first DL, or 4 or more of the second (David). The campaign sets them. */
  tooStrong: [number, number] = [Infinity, Infinity];
  /** Nobody casts protection spells, to compare with. */
  unprotected = false;
  /** Nobody turns undead, to compare with. */
  unturning = false;
  /** Class abilities nobody uses, to compare with. */
  without: readonly Gift[] = [];
  /** The party's scrolls. The campaign sets it. */
  scrolls: Scroll[] = [];
  /** The campaign's hour, for spells that outlast a fight. */
  hour = 0;
  /** Summoned creatures that are still about. */
  pets: Character[] = [];
  /** Nobody uses items with charges, to compare with. */
  uncharged = false;
  /** Glyphs around the camp, for whatever attacks it. */
  traps: { by: Character; id: number; slot: number }[] = [];
  /** Who has tried to turn undead in this fight, and who means to this turn. */
  private readonly prayed: Character[] = [];
  private readonly turning: Character[] = [];
  /** Left behind inside a monster or on another plane, so nobody can reach what they carry. */
  readonly beyond: Character[] = [];
  /** Has the party had a turn? */
  /** Is surprise checked for? Only with wandering monsters (David). The campaign sets it. */
  canSurprise = true;
  /** The party has crept into place: it surprises the monsters 5 times in 6 (David). The campaign sets it. */
  sprung = false;
  /** A scout has seen how dangerous the room is, so everyone gets one spell or potion ready before going in (David). The campaign sets it. */
  forewarned = false;
  /** This is the party's first turn against surprised monsters, so Backstab works. */
  private unaware = false;

  /** Is there always the height to fly? Null: by chance, for each fight. Tests set it. */
  headroom: boolean | null = null;

  constructor(dice: Dice, readonly retreats = true) {
    super(dice);
  }

  /** A fight that never happened: won, and nobody hurt. */
  skip(): Outcome {
    this.rounds = this.downs = this.deaths = 0;
    this.foiled = false;
    this.left.length = this.beyond.length = 0;
    this.surprised = this.ambush = this.acted = false;
    return "won";
  }
  /** Between fights, a monster the party ran from no longer stops healing. */
  private fighting = false;

  /** Runs the fight until one side is beaten or the party gets away. Whoever is still in a beast's form then leaves it. */
  run(party: Character[], monsters: Monster[], style: Style, stats: Stats, log: Log): Outcome {
    this.fighting = true;
    this.readers = party;
    unroll(party, this.scrolls);
    try {
      return this.play(party, monsters, style, stats, log);
    } finally {
      this.fighting = false;
      for (const c of party) {
        if (c.shape) {
          // A form lasts for hours: the Druid stays a beast on the way to the next fight.
          if (c.shape.ends && !c.pet && !c.dead && !c.stone) c.stowed = { form: c.shape.form, hp: c.hp, ends: c.shape.ends };
          this.unshape(c);
        }
        disguise(c, null);
        disarm(c, (b) => b.ends === 0);
        c.away = false;
        c.gloom = [];
      }
      this.pets = this.party.filter((c) => c.pet && !c.dead && c.pet.ends > this.hour + 0.2);
      for (let i = 0; i < 3; i++) {
        stats.sungUsed[i]! += TALLY.used[i]!;
        stats.sungWorked[i]! += TALLY.worked[i]!;
        TALLY.used[i] = TALLY.worked[i] = 0;
      }
      stats.graced += TALLY.graced;
      TALLY.graced = 0;
    }
  }
  private play(party: Character[], monsters: Monster[], style: Style, stats: Stats, log: Log): Outcome {
    const dice = this.dice;
    // Summoned creatures join this list and leave it; the campaign's own does not change.
    this.pets = this.pets.filter((c) => !c.dead && c.pet!.ends > this.hour && (c.pet!.ends < Infinity || !c.pet!.by.dead));
    this.party = party = [...party, ...this.pets];
    this.S = stats;
    this.L = log;
    this.n = monsters.length;
    this.rounds = this.downs = this.deaths = 0;
    this.foiled = false;
    this.left.length = this.beyond.length = 0;
    this.opened.length = this.prayed.length = this.turning.length = 0;
    this.gale = this.prayer = this.chant = this.still = this.tallied = 0;
    this.shell = this.globe = null;
    this.coming.length = 0;
    this.musky = monsters.some((m) => m.kit.dulls);
    this.threats = null;
    let shooters = Math.floor(monsters.length / 2);
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      this.enter(f, monsters[i]!, i);
      // Up to half the group shoots from the back, if shooting is at least as good for it.
      const shoot = f.def.ranged && (!f.def.melee || f.def.ranged.average >= f.def.melee.average);
      f.back = !!shoot && shooters > 0 && i > 0;
      if (f.back) shooters--;
    }
    const gloom = this.foes.slice(0, this.n).filter((f) => f.kit.gloom);
    for (const c of party) {
      c.gloom = gloom;
      c.dying = c.away = false;
      c.reckless = c.hurt = c.crowded = false;
      clear(c);
      c.immune.length = c.fleeting.length = 0;
      c.lost = 0;
      c.casting = -1;
      c.countered = 0;
      c.near = null;
      c.closed = c.carried = c.lifts = false;
      c.running.length = 0;
      c.parry = c.shieldUp = 0;
      c.temp = c.life;
      c.guarded = false;
      if (c.on.length) lapse(c, (w) => w.ends === 0);
      c.frenzy = c.blessed = false;
      c.inspired = 0;
      c.aided = c.dodges = c.prayedOn = false;
      c.graced = null;
      c.main.fury = 0;
      if (c.off) c.off.fury = 0;
      if (c.melee) c.melee.fury = 0;
      c.startHp = c.hp;
      c.veiled = c.displaces;
      if (!c.pet) stats.build.fights[c.buildId]!++;
    }
    for (const c of party) if (c.stowed) {
      const { form, hp, ends } = c.stowed;
      c.stowed = null;
      if (c.hp <= 0 || ends <= this.hour) continue;
      transform(c, form);
      c.shape!.ends = ends;
      c.hp = c.startHp = hp;
      if (log) log(`  ${c.build.name} is still a ${form.name}, ${hp} hp`);
    }
    this.low = !(this.headroom ?? dice.next() < SETTINGS.headroom);
    for (const c of party) c.low = this.low;
    // A carpet takes two more from the back line along.
    for (const c of party) for (let seats = c.front || c.shape || c.hp <= 0 ? 0 : c.flies - 1; seats > 0; seats--) {
      const t = party.find((x) => !x.front && !x.pet && x.hp > 0 && !aloft(x));
      if (!t) break;
      t.carried = true;
    }
    this.cushioned = party.some((c) => c.things.some((t) => t.device.cushions));
    this.feral = party.some((c) => c.pet?.wild);
    for (const c of party) for (const t of c.things) if (t.device.gem === "elemental" && c.hp > 0) this.command(c, t);
    // A Holy Avenger protects its wielder and the front line around them.
    const holy = party.find((c) => c.hp > 0 && c.main.item?.gear.aura);
    if (holy) for (const c of party) c.blessed = c === holy || (c.front && holy.front);
    this.halo.length = 0;
    if (!this.without.includes("aura")) for (const p of party) {
      const level = levelIn(p, "Paladin");
      if (p.hp <= 0 || level < 6) continue;
      this.halo.push(p);
      // At 10th level it helps the saves of good creatures: the party is taken to be good.
      if (level >= 10) for (const c of party) if (!c.graced && (c === p || (c.front && p.front))) c.graced = p;
    }
    this.picky = monsters.some((m) => m.guard !== null);
    this.stumped = false;
    this.fresh = true;
    this.acted = false;
    if (this.forewarned) this.brace(party);
    const luck = this.sprung ? (dice.d(SETTINGS.ambushDie) > 1 ? 1 : 0) : this.canSurprise ? dice.d(SETTINGS.surpriseDie) : 0;
    this.ambush = luck === 1;
    this.surprised = luck === SETTINGS.surpriseDie;
    this.unaware = this.ambush;
    if (this.ambush) stats.ambushFights++;
    let a = 0;
    let b = 0;
    while (a === b) {
      a = dice.d(6);
      b = dice.d(6);
    }
    const partyFirst = a > b;
    // Losing a side's first turn is the same as a bonus round for the other side before initiative (David).
    const first = partyFirst ? "the party" : "the monsters";
    if (log) log(this.surprised ? `  The party is surprised: the monsters get a bonus round, then ${first} act first.` : this.ambush ? `  The party surprises the monsters and gets a bonus round, then ${first} act first.` : `  ${partyFirst ? "The party" : "The monsters"} act first.`);
    this.triggers();
    if (this.beaten()) return "won";
    this.terrify();
    while (this.rounds < SETTINGS.maxRounds) {
      this.rounds++;
      if (log) log(`  Round ${this.rounds}`);
      const held = this.surprised && this.rounds === 1;
      const frozen = this.ambush && this.rounds === 1;
      // The surprised still start their turn next to whatever it is.
      if (held) this.upkeep(true);
      for (const side of partyFirst ? ["party", "monsters"] : ["monsters", "party"]) {
        if (side === "party") {
          const r = held ? null : this.partySide(party, style, stats, log);
          if (r) return r;
          if (this.lost()) return this.beaten() ? "won" : "lost";
        } else if (!frozen && this.monsterTurn(held)) return "lost";
        if (this.beaten()) return "won";
      }
      this.wane();
      if (this.gale > 0) this.gale--;
      if (this.prayer > 0) this.prayer--;
      if (this.globe && --this.globe.left <= 0) this.globe = null;
      for (const c of party) {
        if (c.on.length) lapse(c, (w) => (w.ends === 0 || !!w.proof) && --w.left <= 0);
        if (c.boons.length) disarm(c, (b) => b.ends === 0 && --b.left <= 0);
      }
      if (this.beaten()) return "won";
      if (this.stuckFast(party)) return party.some((c) => c.hp > 0 && !(c.state & OUT)) ? "fled" : "lost";
      // Spells take effect once everyone who is not casting has acted (Casting Spells in Combat).
      if (partyFirst) this.finishSpells(party, stats, log);
      this.resolveCasts();
      if (!partyFirst) this.finishSpells(party, stats, log);
      if (this.lost()) return "lost";
      if (this.beaten()) return "won";
      for (const c of party) c.hurt = false;
    }
    return "won";
  }

  private beaten(): boolean {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      // Nobody waits for whoever is out of the way (Maze, Banishment, a dome of force): the party has won and moves on (David).
      if (f.hp > 0 && !(f.state & F.GONE)) return false;
    }
    return true;
  }
  /** Rounds in which nobody gained or lost a hit point. */
  private still = 0;
  private tallied = 0;
  /** Two minutes in which nobody can hurt anybody: the party gets away if anyone can move, and is lost if not. */
  private stuckFast(party: Character[]): boolean {
    let n = 0;
    for (const c of party) n += c.hp + (c.dying ? 1000 * (1 + c.failures) : 0);
    for (let i = 0; i < this.n; i++) n += this.foes[i]!.hp * 7;
    this.still = n === this.tallied ? this.still + 1 : 0;
    this.tallied = n;
    if (this.still < SETTINGS.stillRounds) return false;
    if (this.L) this.L("    Nobody can hurt anybody");
    return true;
  }

  private partySide(party: Character[], style: Style, stats: Stats, log: Log): Outcome | null {
    this.acted = true;
    this.sweep();
    for (const c of party) {
      c.shieldUp = 0;
      c.away = false;
      c.near = null;
      c.veiled = c.displaces;
      if (c.regrows && c.hp > 0 && c.hp < c.maxHp && this.canMend(c)) {
        c.hp = Math.min(c.maxHp, c.hp + c.regrows);
        this.regained++;
      }
      if (c.wards & W.LIVING && c.hp <= 0 && !c.dead && this.canMend(c)) {
        wake(c, 1);
        const id = c.on.find((w) => w.state === W.LIVING)!.id;
        stats.spell.landed[id]!++;
        if (log) log(`    Aura of Life wakes ${c.build.name} with 1 hp`);
      }
      if (c.wards & W.HERO && c.hp > 0) c.temp = Math.max(c.temp, this.dice.d(6));
    }
    this.upkeep(false);
    if (this.lost()) return "lost";
    // The party Disengages, so leaving provokes no opportunity attacks, and running always works (David).
    // Each character who can walk carries one who cannot. Whoever is swallowed, sent away, down and held, or one too many to carry is left (David).
    const why = this.retreats && party.some(walks) ? this.wantsOut(party) : -1;
    // Whoever is stuck tries to get free first, and the party stays with them (David: they are not dead).
    // Pulling someone out of a Gelatinous Cube can drop the last one standing: then there is nobody left to run.
    const waits = why >= 0 && ((this.breakaway() && this.stays(party)) || !party.some(walks));
    if (why >= 0 && this.lost()) return "lost";
    if (waits && log) log("    The party stays with whoever is stuck");
    if (why >= 0 && !waits) {
      stats.ran[why]!++;
      const leave = (c: Character, how: string) => {
        if (log) log(`    ${c.build.name} ${how} and is left behind`);
        if (c.state & (C.SWALLOWED | C.GONE)) this.beyond.push(c);
        this.die(c, stats, (c.hp > 0 ? c.ails.find((a) => a.state & (PINNED | OUT))?.by?.def : null) ?? MONSTERS[c.downedBy] ?? null, null);
        this.left.push(c);
        stats.leftBehind++;
      };
      for (const c of party) if (!c.dead && !c.stone && !c.pet && c.state & PINNED) leave(c, "cannot get away");
      for (const c of party) if (c.pet) c.dead = true; // they hold the enemy off
      const load = party.filter(needsCarrying);
      // The most experienced are carried first.
      load.sort((x, y) => y.xp - x.xp);
      for (const c of load.slice(party.filter(walks).length)) leave(c, "cannot be carried");
      if (log) log(`    The party disengages and runs: ${WHY[why]}`);
      return "fled";
    }
    this.fresh = false;
    this.announce(party, style, log);
    const won = this.partyTurn(party, style, stats, log);
    this.unaware = false;
    if (this.shell && (this.shell.hp <= 0 || this.shell.dead)) this.shell = null;
    if (won) return "won";
    this.legends();
    return null;
  }

  /** The party stays with someone stuck as long as nobody is down. After that it cannot save everyone, and goes. */
  private stays(party: Character[]): boolean {
    return party.every((c) => c.pet || c.dead || c.stone || c.hp > 0);
  }

  /** Why the party wants to leave, as a place in WHY, or -1 to stay (David's rules). */
  private wantsOut(party: Character[]): number {
    let hp = 0;
    let max = 0;
    let down = 0;
    let up = 0;
    let enemies = 0;
    let top = 0;
    let strong = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.state & F.GONE) continue;
      enemies++;
      if (f.def.dl >= this.tooStrong[0]) top++;
      if (f.def.dl >= this.tooStrong[1]) strong++;
    }
    if (this.fresh && (top >= 3 || strong >= 4)) return 0;
    const revive = party.some((c) => c.dead) && party.some((c) => c.hp > 0 && this.healChoices(c, true).length > 0);
    for (const c of party) {
      if (c.pet) {
        if (c.hp > 0) up++;
        continue;
      }
      if (c.dead && !revive) return 1;
      if (!c.dead && !c.stone) c.hp > 0 ? up++ : down++;
      // Friends under the enemy's control are no help: their hit points do not count (David).
      if (c.state & C.DOMINATED) continue;
      // A Druid in a beast's form still has its own hit points underneath.
      const own = c.shape?.own ?? c;
      hp += own.hp;
      max += own.maxHp + own.maxLost;
    }
    if (hp < max * SETTINGS.retreatBelow) return 2;
    if (down > 0 && enemies >= up) return 3;
    return this.picky && this.hopeless(party) ? 4 : -1;
  }
  /** The party has not had a turn yet. */
  private fresh = true;
  /** Some monster in this fight shrugs off some weapons. */
  private picky = false;
  private stumped = false;
  /** There is an enemy left that nobody standing has a weapon or a spell to hurt, so the fight cannot be won (David: then the party flees). */
  private hopeless(party: Character[]): boolean {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0) continue;
      if (f.def.guard === null || party.some((c) => c.hp > 0 && this.canHurt(c, f))) continue;
      if (!this.stumped) this.S.useless[f.def.id]!++;
      if (!this.stumped && this.L) this.L(`    Nobody can hurt ${f.label}`);
      this.stumped = true;
      return true;
    }
    return false;
  }
  private canHurt(c: Character, f: Foe): boolean {
    if (c.shape) return c.shape.claws.some((x) => this.dent(c, x.weapon, f) > 0);
    if (this.dent(c, this.arm(c, c.main, f), f) > 0 || this.turnChance(c, f) > 0) return true;
    for (const id of c.ready) {
      const s = SPELLS[id]!;
      if (s.use !== "attack") continue;
      const slot = slotFor(c, s, true);
      if (slot > 0 && this.spellValue(s, slot, f) > 0) return true;
    }
    for (const x of this.things(c)) for (const p of powersOf(x)) if (this.charged(c, x, p) && SPELLS[p.cast]!.use === "attack" && this.spellValue(SPELLS[p.cast]!, p.slot, f) > 0) return true;
    return c.running.some((r) => SPELLS[r.id]!.use === "attack" && this.spellValue(SPELLS[r.id]!, SPELLS[r.id]!.level, f) > 0);
  }

  // ---- Weapons against particular monsters ----

  /** The share of a weapon's damage that gets through. */
  private bite(c: Character, w: Weapon, f: Foe): number {
    const { guard, takes } = f.def;
    let share = 1;
    if (guard) {
      let plus = w.item?.gear.pierces ?? w.plus;
      if (c.honed && w === c.main && !w.item && !c.shape) plus = Math.max(plus, c.honed);
      if (c.guise) plus = Math.max(plus, 1);
      if ((guard.blunt && (!plus || !(w.types & 1))) || plus < (guard.immune ?? 0)) share = 0;
      else if (plus < (guard.resist ?? 0)) share = 0.5;
      if (w.silver) share = Math.max(share, guard.silver ?? 0);
    }
    let best = 0;
    if (w.types & 1) best = Math.max(best, takes.bludgeoning ?? 1);
    if (w.types & 2) best = Math.max(best, takes.piercing ?? 1);
    if (w.types & 4) best = Math.max(best, takes.slashing ?? 1);
    return share * best;
  }
  /** Is this the kind of monster the weapon was made against? */
  private bane(w: Weapon, f: Foe): Gear["foe"] | undefined {
    const g = w.item?.gear.foe;
    return g && (g.type === "random" ? w.item!.foe : g.type) === f.def.type ? g : undefined;
  }
  /** The damage a normal hit does to this enemy, or below 0 if none. */
  private dent(c: Character, w: Weapon, f: Foe): number {
    let n = w.average + (c.honedDamage && w === c.main && !w.item && !c.shape ? c.honedDamage : 0);
    if (f.def.picky) {
      let extra = 0;
      let through = 0;
      for (const [d, s, type] of w.more) if (type) {
        extra += (d * (s + 1)) / 2;
        through += ((d * (s + 1)) / 2) * multiplier(f, type);
      }
      n = Math.max(0, n - extra) * this.bite(c, w, f) + through;
    }
    const item = w.item;
    if (item) {
      const { gear } = item;
      const bane = this.bane(w, f);
      if (bane) n = (n + (bane.plus ? bane.plus - w.plus : 0)) * (bane.times ?? 1);
      n *= gear.times ?? 1;
      if (gear.hurls && !c.crowded) n *= gear.hurls.times;
      if (gear.extra && !gear.extra.not?.includes(f.def.type) && (!gear.extra.only || gear.extra.only.includes(f.def.type))) n += ((gear.extra.dmg[0] * (gear.extra.dmg[1] + 1)) / 2) * multiplier(f, gear.cone ? (item.foe as Damage) : gear.extra.dmg[2]);
    }
    return n > 0 || !f.def.picky ? n : -1;
  }
  /** The best weapon to hand for this enemy, if the one in use is a poor choice. */
  private arm(c: Character, w: Weapon, f: Foe): Weapon {
    if (!f.def.picky) return w;
    let best = w;
    let top = this.dent(c, w, f);
    const far = w.ranged || (!!w.item?.gear.hurls && !c.crowded);
    for (const x of c.pack) {
      if (far ? !x.ranged && !x.item?.gear.hurls : x.ranged) continue;
      const n = this.dent(c, x, f);
      if (n > top) [best, top] = [x, n];
    }
    // Arrows that do nothing: step up with a blade that does.
    if (top <= 0 && far && !f.back) for (const x of c.melee ? [c.melee, ...c.pack] : c.pack) {
      const n = x.ranged ? -1 : this.dent(c, x, f);
      if (n > top) [best, top] = [x, n];
    }
    return best;
  }

  /** Can it not see this character? */
  private blindTo(c: Character, f: Foe): boolean {
    return !f.def.sees && (c.unseen || (c.wards & VEILS) !== 0);
  }
  /** What Backstab multiplies damage by: against the surprised, the blinded, and those who cannot see the Thief (David). */
  private stabs(c: Character, f: Foe): number {
    return c.backstab > 1 && (this.unaware || (f.state & F.BLINDED) !== 0 || this.blindTo(c, f)) ? c.backstab : 1;
  }
  /** An enemy in reach that a normal hit will kill, the most dangerous first; otherwise the most dangerous (David). */
  private target(c: Character, w: Weapon, anyRow: boolean): Foe | null {
    const times = (f: Foe) => (c.backstab > 1 ? this.stabs(c, f) : 1);
    const inside = c.state & C.SWALLOWED ? c.ails.find((a) => a.state & C.SWALLOWED)!.by : null;
    if (inside) return inside.hp > 0 ? inside : null;
    // A paladin in a duel fights nobody else.
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && f.state & F.DUELLING && f.grips.some((g) => g.state & F.DUELLING && g.by === c) && (anyRow || !f.back) && this.reach(c, w, f, times(f)) >= 0) return f;
    }
    // A Thief goes for whoever is blinded.
    if (c.backstab > 1 && !this.unaware) {
      const f = this.best(anyRow, (x) => (x.state & F.BLINDED && !(x.state & CALM) ? this.reach(c, w, x, c.backstab) : -1));
      if (f) return f;
    }
    const t = this.best(anyRow, (f) => (c.state & C.CHARMED && c.ails.some((a) => a.by === f && a.state & C.CHARMED) ? -1 : this.reach(c, w, f, times(f))));
    // Leave sleepers in front alone while there is someone behind them to fight.
    return t && !anyRow && t.state & CALM && this.activeFoes(false) > 0 ? null : t;
  }

  private reach(c: Character, w: Weapon, f: Foe, times: number): number {
    if (f.doomed) return -1; // nothing hurts it any more, and it is about to fall
    if (f.state & F.ALOFT && !w.ranged && !(w.item?.gear.hurls && !c.crowded)) return -1;
    const n = !f.def.picky && !w.item ? w.average : this.dent(c, this.arm(c, w, f), f);
    return n < 0 ? -1 : (n + (c.favoured === f.def.type ? 4 : 0)) * times;
  }

  /** average: the damage a normal hit does to this enemy; below 0 means it is no use against it. */
  private best(anyRow: boolean, average: (f: Foe) => number): Foe | null {
    let best: Foe | null = null;
    let bestKill = false;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.state & F.GONE || (f.back && !anyRow)) continue;
      const a = average(f);
      if (a < 0) continue;
      const kill = a >= f.hp;
      const calm = (f.state & CALM) !== 0;
      if (best && calm !== ((best.state & CALM) !== 0)) {
        if (calm) continue;
        best = null;
      }
      if (!best || (kill !== bestKill ? kill : f.def.danger > best.def.danger || (f.def.danger === best.def.danger && f.hp < best.hp))) {
        best = f;
        bestKill = kill;
      }
    }
    return best;
  }

  /** Returns true when every monster is dead. */
  private partyTurn(party: Character[], style: Style, stats: Stats, log: Log): boolean {
    this.assignHelpers(party, style);
    for (const c of party) if (c.hp > 0 && c.hp < c.maxHp / 2 && c.ails.some((a) => a.ail.pull)) this.rescue(c);
    this.tendSleepers(party);
    let charging = 0;
    for (const c of party) {
      if (c.dead || c.stone) continue;
      if (c.dying) {
        this.stabilise(c, stats, log);
        if (c.hp <= 0) continue;
      }
      if (c.hp <= 0) continue;
      // Monsters that got past the front line stand next to the back line.
      const engaged = !c.front && this.foes.some((f, i) => i < this.n && this.beside(f, c));
      c.dodges = c.closed = false;
      if (c.songs > 0) this.sing(c);
      c.crowded = engaged || (c.front && this.standingFoes(false) > 0);
      // Spells already running strike again, some of them for free.
      if (c.wards & W.BANISH && c.casting < 0 && !c.lost && this.dismisses(c)) {
        this.endTurn(c);
        continue;
      }
      const spent = this.keepGoing(c, party, stats, log);
      if (this.beaten()) return true;
      if (c.lost > 1) this.wild(c);
      else if (spent || c.casting >= 0 || c.lost) c.reckless = false;
      else if (!this.shake(c, party) && !this.revives(c, party) && !this.help(c, party, log) && !(this.turning.includes(c) && this.turnUndead(c)) && !this.quaff(c) && !this.takeWing(c) && ((c.front && this.shift(c)) || (!this.useThing(c) && !this.standsBy(c)))) {
        // Changing shape takes no action (David), so the beast attacks at once.
        this.shift(c);
        if (c.shape) this.maulAs(c, charging++ >= this.standingFoes(false) * SETTINGS.heldByEachFront);
        else {
        c.reckless = c.barbarian && c.hp > c.maxHp * style.recklessAbove;
        let weapon: Weapon = c.main;
        if (engaged && c.melee && c.main.ranged) weapon = c.melee;
        const hurls = !!weapon.item?.gear.hurls && !c.crowded;
        const free = weapon.ranged || hurls || charging++ >= this.standingFoes(false) * SETTINGS.heldByEachFront;
        const slow = (c.state & C.SLOWED) !== 0;
        if (c.daggers && !slow && this.flyingDaggers(c)) {
          this.vanishes(c);
          this.endTurn(c);
          if (this.beaten()) return true;
          continue;
        }
        let left = (weapon.loading || slow ? 1 : this.swings(c)) + (weapon.ranged && !slow && !weapon.loading ? this.quick(c) : 0) + (weapon.item?.gear.attacks && !slow ? weapon.item.gear.attacks : 0) + (c.wards & W.HASTE && !slow ? 1 : 0);
        let off = c.off !== null && !slow;
        const special = weapon.item?.gear;
        // A Defender's bonus goes to AC while its wielder is below half hit points.
        c.parry = special?.defends && c.hp < c.maxHp / 2 ? weapon.plus : 0;
        if (weapon.item) stats.gear.turns[weapon.item.gear.id]!++;
        if (special?.cone && !weapon.item!.used && this.standing() >= 2) {
          this.dragonfire(c, weapon.item!);
          left = 0;
          off = false;
        }
        if (c.opener && this.turnOf(c) && left > 0) {
          const f = this.target(c, c.opener, true);
          if (f && this.dent(c, c.opener, f) > 0) {
            left--;
            stats.gear.turns[c.opener.item!.gear.id]!++;
            this.strike(c, f, c.opener, c.crowded, stats, log);
          }
        }
        if (c.dancer) {
          const f = this.target(c, c.dancer, true);
          if (f) {
            stats.gear.turns[c.dancer.item!.gear.id]!++;
            this.strike(c, f, c.dancer, false, stats, log);
          }
        }
        while ((left > 0 || off) && c.hp > 0) {
          const w = left > 0 ? weapon : c.off!;
          const f = this.target(c, w, free) ?? this.target(c, w, true);
          if (!f) break;
          if (left > 0) left--;
          else off = false;
          const x = this.arm(c, w, f);
          this.strike(c, f, x, engaged && x.ranged, stats, log);
          // Cleave: killing an enemy of the listed DL or less gives another attack.
          if (f.hp <= 0 && f.def.dl <= c.cleaveDl && !slow) left++;
        }
        }
      }
      this.countHeads();
      if (this.beaten()) return true;
      if (c.casting < 0) this.vanishes(c);
      this.endTurn(c);
    }
    return this.beaten();
  }

  /** Creatures that are gone leave the field. */
  private sweep(): void {
    const { party } = this;
    for (let i = party.length - 1; i >= 0; i--) if (party[i]!.pet && party[i]!.dead) party.splice(i, 1);
  }
  /** Blink: a d20 at the end of its turn, and on 11 or more nobody can touch it until its next. */
  private vanishes(c: Character): void {
    if (!(c.blinks || c.wards & W.BLINK) || c.hp <= 0 || this.dice.d(20) < 11) return;
    c.away = true;
    const w = c.on.find((x) => x.state === W.BLINK);
    if (w) this.S.spell.landed[w.id]!++;
    if (this.L) this.L(`    ${c.build.name} blinks away`);
  }
  /** Elementals of its kind obey whoever wears a Ring of Elemental Command, so they are out of the fight. */
  private command(c: Character, t: Thing): void {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.def.name !== KINDS[t.gem!]) continue;
      this.S.thing.uses[t.device.id]!++;
      if (this.L) this.L(`    ${f.label} obeys the ${t.device.name}`);
      this.slain(f, c, true);
    }
  }
  /** Three daggers from the bracer, if they do more than the weapon in hand. */
  private flyingDaggers(c: Character): boolean {
    const w = c.daggers!;
    const f = this.target(c, w, true);
    if (!f || this.dent(c, w, f) <= 0) return false;
    const t = c.things.find((x) => x.device.daggers)!;
    const n = t.device.daggers!;
    if (n * this.odds(c, w, f) * this.dent(c, w, f) <= this.swing(c)) return false;
    this.S.thing.uses[t.device.id]!++;
    for (let i = 0; i < n && f.hp > 0; i++) this.strike(c, f, w, false, this.S, this.L);
    return true;
  }
  /** Attacks a turn, with Tenser's Transformation and the like. */
  private swings(c: Character): number {
    let n = c.attacks;
    for (const b of c.boons) n = Math.max(n, b.arm.attacks);
    return n;
  }
  /** Extra shots from Swift Quiver. */
  private quick(c: Character): number {
    let n = 0;
    for (const b of c.boons) n = Math.max(n, b.arm.shots);
    return n;
  }
  private odds(c: Character, w: Weapon, f: Foe): number {
    return Math.min(0.95, Math.max(0.05, (21 + w.hit + (w === c.main && !w.item ? c.honed : 0) - this.acOf(f)) / 20));
  }

  /** An ally who is free wakes someone asleep or spellbound, or slaps whoever a Dryad has charmed (David). */
  private tendSleepers(party: Character[]): void {
    for (const c of party) c.waker = null;
    for (const t of party) {
      if (t.hp <= 0 || !t.state || !t.ails.some((a) => a.ail.shake || a.ail.urge || (a.ail.jars && t.hp > 1))) continue;
      const c = party.find((x) => x !== t && x.hp > 0 && !x.pet && !x.lost && x.casting < 0 && !party.some((y) => y.helper === x || y.waker === x));
      if (c) t.waker = c;
    }
  }
  private shake(c: Character, party: Character[]): boolean {
    const t = party.find((x) => x.waker === c && x.ails.some((a) => a.ail.shake || a.ail.urge || a.ail.jars));
    if (!t) return false;
    if (!t.ails.some((a) => a.ail.shake || a.ail.urge)) {
      this.slap(c, t);
      return true;
    }
    if (!t.ails.some((a) => a.ail.shake)) {
      const free = cure(t, (a) => !!a.ail.urge && this.unsung(t, a, "all"));
      if (this.L) this.L(`    ${c.build.name} shakes ${t.build.name}, who ${free ? "comes to its senses" : "is still charmed"}`);
      return true;
    }
    cure(t, (a) => !!a.ail.shake);
    if (this.L) this.L(`    ${c.build.name} shakes ${t.build.name} awake`);
    return true;
  }
  /** Unarmed attacks for 1 damage each, as every wound gives a new save against the charm (David). Nobody is slapped down to 0. */
  private slap(c: Character, t: Character): void {
    const hit = most(c, "attack") + c.bonuses.meleeHit - c.weak;
    for (let k = c.attacks; k > 0 && t.hp > 1; k--) {
      const a = t.ails.find((x) => x.ail.jars);
      if (!a?.by) return;
      const r = this.dice.d(20);
      const lands = r === 20 || (r > 1 && r + hit >= defence(t));
      if (this.L) this.L(`    ${c.build.name} ${lands ? "slaps" : "tries to slap"} ${t.build.name}`);
      if (!lands) continue;
      this.injure(a.by, t, 1, a.src, "slap");
      if (this.L) this.L(`    ${t.build.name} ${t.ails.includes(a) ? "is still charmed" : "comes to its senses"}`);
    }
  }

  /** Confused or dominated: attacks on an ally, or for the confused on whoever is near. */
  private wild(c: Character): void {
    const source = c.ails.find((a) => a.state & (C.CONFUSED | C.GIBBERED | C.DOMINATED));
    if (!source?.by) return;
    const w = c.main.ranged && c.melee && c.lost === 2 ? c.melee : c.main;
    for (let k = c.lost === 3 ? c.attacks : 1; k > 0 && c.hp > 0; k--) {
      const allies = this.party.filter((t) => t !== c && reachable(t) && (c.lost === 3 || t.front === c.front));
      const near = c.lost === 3 ? 0 : this.standingFoes(false);
      if (!allies.length && !near) return;
      if (this.dice.next() * (allies.length + near) < near) {
        const f = this.target(c, w, true);
        if (f) this.strike(c, f, w, false, this.S, this.L);
        continue;
      }
      const t = this.dice.pick(allies);
      const r = this.dice.d(20);
      if (r === 1 || (r < 20 && r + w.hit - c.weak < defence(t))) continue;
      if (this.L) this.L(`    ${c.build.name} turns on ${t.build.name}`);
      this.injure(source.by, t, Math.max(1, this.dice.roll(w.dice * (r === 20 ? 2 : 1), w.sides) + w.bonus), source.src, w.name);
    }
  }

  protected swipe(c: Character, f: Foe): boolean {
    const w = c.shape ? c.shape.claws.find((x) => !x.weapon.ranged)?.weapon : c.main.ranged ? c.melee : c.main;
    if (!w || c.hp <= 0 || c.away || this.dulled(c) || c.countered === this.rounds || (this.surprised && this.rounds === 1) || c.state & (OUT | C.SWALLOWED | C.DOMINATED | C.CONFUSED | C.SLOWED)) return false;
    c.countered = this.rounds;
    this.S.swipes++;
    if (this.L) this.L(`    ${c.build.name} gets an opportunity attack on ${f.label}`);
    this.strike(c, f, w, false, this.S, this.L);
    return true;
  }
  private strike(c: Character, f: Foe, w: Weapon, hampered: boolean, stats: Stats, log: Log): void {
    const dice = this.dice;
    const came = !w.ranged && c.near !== f && f.at !== c;
    if (!w.ranged) c.near = f;
    if (!w.ranged && !(w.item?.gear.hurls && !c.crowded)) c.closed = true;
    const { kit } = f;
    if (kit.redirect && this.canReact(f)) {
      for (let i = 0; i < this.n; i++) {
        const g = this.foes[i]!;
        if (g.hp <= 0 || g.state & (IDLE | FAR) || g.def.name !== kit.redirect) continue;
        f.reacted = true;
        stats.trick.uses[kit.owner.redirect!]!++;
        if (log) log(`    ${f.label} puts ${g.label} in the way`);
        f = g;
        break;
      }
    }
    const tail = came && f.kit.faces && this.canReact(f) && !(this.ambush && this.rounds === 1) ? f.def.melee?.attacks.find((a) => a.name === f.kit.faces) : undefined;
    if (tail) {
      f.reacted = true;
      stats.trick.uses[f.kit.owner.faces!]!++;
      if (log) log(`    ${f.label} meets ${c.build.name} with its tail`);
      const { shape } = c;
      this.maul(f, c, tail);
      if (c.hp <= 0 || c.shape !== shape) return;
    }
    if (w.ranged && (this.gale > 0 || this.stormy())) hampered = true;
    this.breakDuel(c, f);
    const guard = this.guard(f, w.ranged);
    const item = w.item;
    const gear = item?.gear;
    const bane = this.bane(w, f);
    if (w.fury >= 3) c.frenzy = true;
    const boons = c.boons.length ? this.drawn(c, f, w) : NONE;
    const honed = c.honed && w === c.main && !item && !c.shape ? c.honed : 0;
    const stab = this.stabs(c, f);
    const unseen = this.blindTo(c, f);
    const edge = (c.reckless || c.aided || guard > 0 || c.frenzy || unseen || c.wards & W.SIGHT || boons.some((b) => b.arm.edge) || (c.shape && this.beastEdge(c, f, w)) ? 1 : 0) - (hampered || w.heavyPenalty || guard < 0 || c.state & SHAKY || (c.worn.armour?.gear.demonic && f.def.abilities.includes("Abyssal Restoration")) ? 1 : 0);
    c.aided = false;
    reveal(c);
    if (this.allured(c, f)) return;
    let r = dice.d(20);
    if (edge !== 0) {
      const s = dice.d(20);
      r = edge > 0 ? Math.max(r, s) : Math.min(r, s);
    }
    if (r === 1 && c.lucky) r = dice.d(20);
    const fav = c.favoured === f.def.type ? 4 : 0;
    const crit = r === 20 || (r > 1 && this.atMercy(f, w.ranged) && r + w.hit + honed - c.weak >= this.acOf(f));
    const more = bane?.plus ? bane.plus - w.plus : 0;
    let total = r + w.hit + honed + more - (gear?.defends ? c.parry : 0) + fav - c.weak - (c.state & C.BANED ? dice.d(4) : 0) + (c.wards ? this.uplift(c) : 0);
    const ac = this.acOf(f);
    if (!crit && r > 1 && total < ac && c.inspired) total += inspired(c, ac - total, 0, dice);
    // Lightning Arrow and the like are gone after one shot, hit or miss.
    for (const b of boons) if (b.arm.mode === "shot" || b.arm.mode === "quiver") b.uses--;
    if (!crit && (r === 1 || total < ac)) {
      if (boons.length) disarm(c, (b) => b.uses <= 0);
      if (log) log(`    ${c.build.name} misses ${f.label} (${w.name}, rolled ${r})`);
      return;
    }
    // Someone else takes the hit: whoever the Drow House Captain pulls in front, or a Champion stepping in.
    const beside = (g: Foe) => g !== f && g.hp > 0 && g.back === f.back && !(g.state & (IDLE | FAR));
    if (f.kit.cover && this.canReact(f)) {
      let g: Foe | null = null;
      for (let i = 0; i < this.n; i++) if (beside(this.foes[i]!) && (!g || this.foes[i]!.def.danger < g.def.danger)) g = this.foes[i]!;
      if (g) {
        f.reacted = true;
        stats.trick.uses[f.kit.owner.cover!]!++;
        if (log) log(`    ${f.label} puts ${g.label} in the way`);
        f = g;
      }
    } else for (let i = 0; i < this.n; i++) {
      const g = this.foes[i]!;
      if (!g.kit.bodyguard || g.def === f.def || !beside(g) || !this.canReact(g)) continue;
      g.reacted = true;
      stats.trick.uses[g.kit.owner.bodyguard!]!++;
      if (log) log(`    ${g.label} steps in front of ${f.label}`);
      f = g;
      break;
    }
    if (this.duped(f, total, r) || (!crit && this.wardsOff(f, total))) {
      if (log) log(`    ${c.build.name} misses ${f.label} (${w.name}, rolled ${r})`);
      return;
    }
    const parry = f.kit.parry;
    if (parry && !crit && this.canReact(f) && (!w.ranged || parry.counter)) {
      f.reacted = true;
      stats.trick.uses[f.kit.owner.parry!]!++;
      if (total < ac + parry.n) {
        if (log) log(`    ${f.label} parries ${c.build.name}`);
        const back = parry.counter && !w.ranged ? f.def.melee?.attacks[0] : undefined;
        if (back) this.maul(f, c, back);
        return;
      }
    }
    if (boons.some((b) => b.arm.burst && !b.arm.burst.all)) {
      // Lightning in place of the arrow's own damage.
      if (log) log(`    ${c.build.name} hits ${f.label} with ${SPELLS[boons.find((b) => b.arm.burst)!.id]!.name}`);
      this.unleash(c, f, boons, crit, 1);
      return;
    }
    let count = w.dice * (crit ? 2 : 1) + (crit ? c.critDice : 0);
    // Bloodshed Blade: once a day, up to half the Hit Dice go into one blow against something that would survive it.
    let blood = 0;
    if (gear?.bleeds && !item!.used && c.hitDice > 1 && f.hp > this.dent(c, w, f) * 2) {
      item!.used = true;
      for (let k = c.hitDice >> 1; k > 0; k--) blood += burnDie(c, dice);
      stats.gear.procs[gear.id]!++;
    }
    let dmg = blood + w.bonus + fav + more - (gear?.defends ? c.parry : 0) + w.fury + (c.wards & W.PRAYER ? 1 : 0) + (honed ? c.honedDamage : 0);
    while (count > 0) {
      const d = dice.d(w.sides);
      dmg += d;
      if (!(c.explode && d === w.sides)) count--;
    }
    if (bane?.dmg) dmg += dice.roll(bane.dmg[0] * (crit ? 2 : 1), bane.dmg[1]);
    if (dmg < 0) dmg = 0;
    if (gear) {
      if (gear.times) dmg *= bane?.times ?? gear.times;
      else if (bane?.times && (!bane.colour || f.def.name.includes(item!.foe))) dmg *= bane.times;
      if (gear.hurls && !w.ranged && (gear.opener || !c.crowded)) dmg *= gear.hurls.giants && f.def.type === "Giant" ? gear.hurls.giants : gear.hurls.times;
    }
    const share = f.def.picky ? this.bite(c, w, f) : 1;
    if (share !== 1) dmg = Math.floor(dmg * share);
    for (const [n, s, type] of w.more) dmg += Math.floor(dice.roll(n * (crit ? 2 : 1), s) * (type ? multiplier(f, type) : share));
    if (dmg === 0 && share === 0 && log) log(`    ${f.label} is not hurt by the ${w.name}`);
    if (stab > 1) {
      dmg *= c.backstab;
      stats.backstabs++;
      stats.backstabDamage += dmg;
    }
    if (c.state & C.ENFEEBLED && !w.ranged) dmg >>= 1;
    let dealt = this.hitFoe(c, f, dmg, "weapon", crit);
    const plain = dealt;
    if (gear) dealt += this.magic(c, f, w, r, crit);
    if (c.worn.arrow && w.ranged && f.hp > 0 && c.worn.arrow.foe === f.def.type) dealt += this.slay(c, f);
    if (c.worn.armour?.gear.coat && c.worn.armour.charges > 0 && f.hp > 0 && f.hp < f.def.hp) {
      c.worn.armour.charges--;
      dealt += this.burn(c, f, dice.roll(1, 10), "necrotic", c.worn.armour.gear);
    }
    if (c.hellfire && !w.ranged && f.hp > 0) dealt += this.hitFoe(c, f, Math.floor(dice.d(6) * multiplier(f, "fire")), "fire", false);
    if (gear) {
      stats.gear.hits[gear.id]!++;
      stats.gear.damage[gear.id]! += dealt;
      if (f.hp <= 0) stats.gear.kills[gear.id]!++;
    }
    stats.build.damage[c.buildId]! += dealt;
    if (c.pet) {
      stats.spell.damage[c.pet.id]! += dealt;
      if (f.hp <= 0) stats.spell.kills[c.pet.id]!++;
    } else if (c.shape) {
      stats.form.damage[c.shape.form.id]! += dealt;
      if (f.hp <= 0) stats.form.kills[c.shape.form.id]!++;
    }
    if (log) log(`    ${c.build.name} hits ${f.label} for ${dmg}${dealt > plain ? ` and ${dealt - plain} more` : ""}${stab > 1 ? ` (backstab x${c.backstab})` : ""}${crit ? " (critical)" : ""}${f.hp <= 0 ? ", killing it" : `, ${f.hp} hp left`}`);
    if (c.shape && !w.ranged) this.afterBite(c, f, w, crit);
    if (boons.length) this.unleash(c, f, boons, crit, share);
    if (f.kit.corrodes && !c.shape && w !== c.daggers && wearWeapon(w)) stats.trick.uses[f.kit.owner.corrodes!]!++;
    const thorns = f.kit.thorns;
    if (thorns && !w.ranged) {
      const src = f.kit.owner.thorns!;
      stats.trick.uses[src]!++;
      this.injure(f, c, dice.roll(thorns[0], thorns[1]) + thorns[2], src, thorns[3]);
    }
    if (w.slashing && f.hp > 0) this.split(f);
    if (f.kit.strikesBack && dealt > 0 && !w.ranged && f.hp > 0 && c.hp > 0 && f.def.melee && this.canReact(f)) {
      f.reacted = true;
      stats.trick.uses[f.kit.owner.strikesBack!]!++;
      if (log) log(`    ${f.label} strikes back`);
      this.reacting = true;
      this.maul(f, c, f.def.melee.attacks[0]!);
      this.reacting = false;
    }
  }

  /** A Skriaxit's sandstorm. */
  private stormy(): boolean {
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.kit.storm && this.foes[i]!.hp > 0 && !(this.foes[i]!.state & (F.GONE | F.ASLEEP))) return true;
    return false;
  }

  /** The spells that go with this attack. */
  private drawn(c: Character, f: Foe, w: Weapon): Boon[] {
    return c.boons.filter((b) => b.uses > 0 && (b.arm.how === "any" || (b.arm.how === "ranged") === w.ranged) && (b.arm.mode !== "mark" || b.target === f) && (!b.plus || (w === c.main && !w.item && !c.shape)) && (b.arm.parts.length > 0 || b.arm.then !== null || b.arm.burst !== null));
  }
  /** What they do on a hit. share: how much of the weapon's own damage gets through. */
  private unleash(c: Character, f: Foe, boons: Boon[], crit: boolean, share: number): void {
    const { dice, S } = this;
    for (const b of boons) {
      const { arm, id, above } = b;
      const once = arm.mode === "next";
      if (once) b.uses = 0;
      let n = 0;
      let type: Damage = "force";
      for (const p of arm.parts) {
        const t = arm.own ? null : p.type === "best" ? (b.type ?? bestType(f)) : id === GUISE ? (c.guise === "lower" ? "fire" : "radiant") : p.type;
        // Elemental Weapon: as many dice as its bonus.
        const roll = b.plus ? dice.roll(b.plus * (crit ? 2 : 1), p.s) : rollPart(dice, p, above, crit);
        n += Math.floor(roll * (t ? multiplier(f, t) : share));
        if (t) type = t;
      }
      this.wound(c, f, id, n, S, this.L, type);
      if (arm.burst) {
        for (const g of this.caught(f, (x) => this.near(x, f))) {
          if (g.hp <= 0 || (g === f && !arm.burst.all)) continue;
          const saved = arm.burst.save !== null && this.saves(b.by, g, SPELLS[id]!, arm.burst.save);
          this.harm(b.by, g, id, arm.burst.parts, above, saved ? 0.5 : 1, false, S, this.L);
        }
      }
      if (f.hp > 0 && arm.then) this.aftereffect(b, f);
    }
    disarm(c, (b) => b.uses <= 0);
  }
  private aftereffect(b: Boon, f: Foe): void {
    const { id, by, above } = b;
    const { S } = this;
    const { then } = b.arm;
    const s = SPELLS[id]!;
    if (then === "fire") {
      if (!f.lasting.some((l) => l.id === id)) f.lasting.push({ by, id, above: 0, parts: BURNING, until: "action" });
      return;
    }
    if (then === "banish") {
      if (f.hp > 50) return;
      S.spell.landed[id]!++;
      if (OUTSIDERS.includes(f.def.type)) this.dismiss(by, f, id);
      else if (this.activeFoes(false) > 1) this.hold(by, f, id, { state: F.GONE, rounds: MINUTE, tags: [] }, MINUTE);
      return;
    }
    const tag = then === "prone" ? "prone" : then === "fear" ? "fear" : then === "blind" ? "blinded" : then === "vines" ? "restrained" : null;
    if (tag && f.def.immune.includes(tag)) return;
    if (then === "vines" && (f.held || !f.def.holdable)) return;
    S.spell.tries[id]!++;
    if (this.saves(by, f, s, "spell")) return;
    S.spell.landed[id]!++;
    if (this.L) this.L(`    ${f.label} fails its save against ${s.name}`);
    if (then === "vines") {
      this.bind(by, f, id, MINUTE);
      f.held = "STR";
      f.lasting.push({ by, id, above, parts: VINES, until: "never", bound: true });
    } else this.hold(by, f, id, { state: then === "prone" ? F.PRONE : then === "fear" ? F.FRIGHTENED : then === "blind" ? F.BLINDED : F.SICKENED, rounds: 1, tags: [] }, then === "prone" || then === "stagger" ? 1 : MINUTE);
  }

  // ---- Weapon spells ----

  /** Weapon spells that do more this turn, and over the two or so after it, than attacking would. */
  private armChoices(c: Character): number[] {
    const own = this.swing(c);
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (s.use !== "weapon" || s.arm!.when !== "fight") return false;
      const slot = slotFor(c, s, false);
      return slot > 0 && this.armWorth(c, id, slot) > own;
    });
  }
  private armWorth(c: Character, id: number, slot: number): number {
    const s = SPELLS[id]!;
    const { arm } = s;
    const a = arm!;
    if (a.temp && c.front) return 0;
    let total = 0;
    const targets = this.armed(c, id);
    if (!targets.length) return 0;
    for (const t of targets) {
      const f = this.target(t, t.main, true);
      if (!f) continue;
      const p = this.odds(t, t.main, f);
      const hit = Math.max(0, this.dent(t, this.arm(t, t.main, f), f));
      const dice = a.parts.reduce((n, x) => n + averagePart(x, slot - s.level) * (a.own ? 1 : multiplier(f, x.type)), 0) + (a.burst ? averagePart(a.burst.parts[0]!, slot - s.level) * 0.7 * (alsoHit(this.foes.filter((g, i) => i < this.n && g !== f && this.near(g, f)).length) + (a.burst.all ? 1 : 0)) : 0);
      const swings = Math.max(a.attacks, this.swings(t)) + (t.main.ranged ? a.shots : 0);
      if (a.strike) total += p * (hit + dice) * (a.edge ? 1.2 : 1);
      if (a.mode === "hits" || a.mode === "mark" || a.mode === "quiver") total += LATER_ROUNDS * (swings * p * (hit + dice) * (a.edge ? 1.3 : 1) - this.swings(t) * p * hit);
      else if (a.then && a.then !== "fire") total += 0.1 * f.def.danger;
    }
    return total;
  }
  /** Whose weapon the spell goes on. */
  private armed(c: Character, id: number): Character[] {
    const a = SPELLS[id]!.arm!;
    const fits = (t: Character) => t.hp > 0 && !t.pet && !t.shape && !t.away && !(t.state & (OUT | C.SWALLOWED)) && !t.boons.some((b) => b.id === id) && (a.how === "any" || (a.how === "ranged") === t.main.ranged) && (a.how !== "ranged" || /Bow$/.test(t.main.name));
    if (a.who === "party") return this.party.filter(fits);
    if (a.who === "self") return fits(c) && !(a.attacks > 0 && c.main.loading) ? [c] : [];
    let best: Character | null = null;
    for (const t of this.party) if (fits(t) && (!best || t.attacks * t.main.average > best.attacks * best.main.average)) best = t;
    return best ? [best] : [];
  }
  private bless(c: Character, id: number, slot: number): void {
    const s = SPELLS[id]!;
    const a = s.arm!;
    for (const t of this.armed(c, id)) {
      const f = this.target(t, t.main, true);
      this.arms(c, t, id, slot, a.mode === "mark" ? f : null, a.lasts >= HOUR ? this.hour + 1 : 0);
      if (a.temp) t.temp = Math.max(t.temp, a.temp);
      if (id === GUISE) disguise(t, this.danger().types.has("fire") || this.danger().types.has("poison") ? "lower" : "upper");
      if (this.L) this.L(`    ${s.name} on ${t.build.name}`);
      if (a.strike && f) this.strike(t, f, this.arm(t, t.main, f), t.crowded && t.main.ranged, this.S, this.L);
    }
  }
  /** Puts a weapon spell on someone. */
  arms(c: Character, t: Character, id: number, slot: number, target: Foe | null, ends: number, type: Damage | null = null): void {
    const s = SPELLS[id]!;
    const a: Arm = s.arm!;
    const above = slot - s.level;
    t.boons.push({ id, arm: a, above, plus: a.hone ? honedBy(a, above) : 0, uses: a.mode === "quiver" ? a.uses + a.upUses * above : a.mode === "next" || a.mode === "shot" ? 1 : Infinity, left: a.lasts, ends: a.mode === "mark" ? 0 : ends, by: c, target, type });
    settleArms(t);
  }

  // ---- Summoning ----

  /** Summoning spells for a serious fight. */
  private summonChoices(c: Character): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      const k = s.use === "summon" ? SUMMONS[s.name]! : null;
      return k?.when === "fight" && slotFor(c, s, false) > 0 && (!k.corpses || this.bodies() > 0) && !this.party.some((p) => p.pet?.id === id && p.pet.by === c && p.hp > 0);
    });
  }
  /** Humanoids slain here whose bodies could be raised. */
  bodies(): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp <= 0 && !this.foes[i]!.called && leavesBody(this.foes[i]!.def)) n++;
    for (const p of this.party) if (p.pet && SUMMONS[SPELLS[p.pet.id]!.name]!.corpses) n--;
    return Math.max(0, n);
  }
  /** Calls the creatures up. hour: when they go. Returns them, for the campaign. */
  conjures(c: Character, id: number, slot: number, bodies: number, stats: Stats, log: Log): Character[] {
    const s = SPELLS[id]!;
    const k = SUMMONS[s.name]!;
    const list = k.calls(this.dice, slot - s.level, bodies).map((m) => conjure(m, { id, by: c, ends: this.hour + (k.hours || k.rounds / 600), wild: k.wild }));
    stats.spell.enemies[id]! += list.length;
    if (log && list.length) log(`    ${s.name}: ${list.length} x ${list[0]!.build.name}${list.some((p) => p.build.name !== list[0]!.build.name) ? " and others" : ""}`);
    if (k.wild && list.length) this.feral = true;
    return list;
  }

  /** What the enemies still standing can do. */
  private threats: Threat | null = null;
  private danger(): Threat {
    if (this.threats) return this.threats;
    const t: Threat = { types: new Set(), states: 0, spellSaves: false, spells: 99, shoots: false };
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0) continue;
      const x = threatOf(f.def);
      for (const d of x.types) t.types.add(d);
      t.states |= x.states;
      t.spellSaves ||= x.spellSaves;
      t.spells = Math.min(t.spells, x.spells);
      t.shoots ||= x.shoots && (f.back || !f.def.melee);
    }
    return (this.threats = t);
  }
  /** Dispel Evil and Good used up to send its most dangerous target home, if that beats hitting it. */
  private dismisses(c: Character): boolean {
    const own = this.swing(c);
    const f = this.best(false, (x) => (OUTLANDISH.includes(x.def.type) && !(x.state & CALM) ? own : -1));
    if (!f || f.hp <= own || !(c.front || c.crowded)) return false;
    const id = c.on.find((w) => w.state === W.BANISH)!.id;
    const s = SPELLS[id]!;
    lapse(c, (w) => w.state === W.BANISH);
    this.S.spell.uses[id]!++;
    const r = this.dice.d(20);
    const hit = r === 20 || (r > 1 && r + (bookFor(c, s).spellAttack || ownAttack(c)) - c.weak >= this.acOf(f));
    if (this.L) this.L(`    ${c.build.name} tries to send ${f.label} home: ${hit ? "a touch" : "misses"}`);
    if (!hit) return true;
    this.S.spell.tries[id]!++;
    if (!this.saves(c, f, s, "spell")) this.dismiss(c, f, id);
    return true;
  }
  /** Absorb Elements: a reaction and a slot, when the damage is worth it. */
  protected absorbs(c: Character, type: Damage, dmg: number): boolean {
    if (this.unprotected || !c.ready.includes(ABSORB) || c.hp <= 0 || c.away || this.dulled(c) || c.countered === this.rounds || (this.surprised && this.rounds === 1) || c.state & (OUT | C.SWALLOWED | C.DOMINATED | C.CONFUSED | C.SLOWED)) return false;
    if (dmg < c.hp / 4) return false;
    const slot = this.spare(c, ABSORB, 1);
    if (!slot || (slot > 1 && dmg < c.hp)) return false;
    if (dmg < c.hp && this.listens(c)) return false;
    c.countered = this.rounds;
    this.spend(c, ABSORB, slot, this.S);
    this.S.spell.landed[ABSORB]! += dmg - (dmg >> 1);
    if (this.L) this.L(`    ${c.build.name} casts Absorb Elements`);
    c.boons.push({ id: ABSORB, arm: { ...SPELLS[spellByName.get("Searing Smite")!]!.arm!, then: null, parts: [{ n: 1, s: 6, flat: 0, type, up: 1, per: 1 }] }, above: slot - 1, plus: 0, uses: 1, left: 2, ends: 0, by: c, target: null, type: null });
    return true;
  }

  private standing(): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & F.GONE)) n++;
    return n;
  }
  /** The character's first chance to act in this fight. */
  private turnOf(c: Character): boolean {
    const first = !this.opened.includes(c);
    if (first) this.opened.push(c);
    return first;
  }
  private readonly opened: Character[] = [];
  /** Damage from a magic item that is not the weapon's own. */
  private burn(c: Character, f: Foe, dmg: number, type: Damage, g: Gear): number {
    if (f.hp <= 0) return 0;
    const n = this.hitFoe(c, f, Math.floor(dmg * multiplier(f, type)), type, false);
    this.S.gear.extra[g.id]! += n;
    return n;
  }
  /** What a magic weapon does besides its bonus, after a hit. Returns the damage. */
  private magic(c: Character, f: Foe, w: Weapon, r: number, crit: boolean): number {
    const { dice } = this;
    const item = w.item!;
    const g = item.gear;
    const type = f.def.type;
    const lifeless = type === "Construct" || type === "Undead";
    let n = 0;
    // Thunder in place of the lightning, if there is anyone left to stun.
    const stunned = !!g.stuns && f.hp > 14 && !(f.state & IDLE) && !f.def.immune.includes("stunned");
    if (stunned && !this.resists(f, "item")) {
      this.S.gear.procs[g.id]!++;
      this.hold(c, f, SHOCK, { state: F.STUNNED, rounds: 1, tags: [] }, 1);
      if (this.L) this.L(`    ${f.label} is stunned`);
    }
    if (g.topples && f.hp > 0 && this.bane(w, f) && !(f.state & F.PRONE) && !f.def.immune.includes("prone") && !this.resists(f, "item")) {
      this.S.gear.procs[g.id]!++;
      this.hold(c, f, KNOCKDOWN, { state: F.PRONE, rounds: 1, tags: [] }, 1);
      if (this.L) this.L(`    ${f.label} is knocked prone`);
    }
    if (g.stiffens && crit && f.hp > 0 && !f.def.immune.includes("restrained") && !this.resists(f, "petri")) {
      this.S.gear.procs[g.id]!++;
      this.hold(c, f, STIFFEN, { state: F.RESTRAINED, rounds: 1, tags: [] }, 1);
      if (this.L) this.L(`    ${f.label} stiffens`);
    }
    if (g.extra && !stunned && !g.extra.not?.includes(type) && (!g.extra.only || g.extra.only.includes(type)))
      n += this.burn(c, f, dice.roll(g.extra.dmg[0] * (crit ? 2 : 1), g.extra.dmg[1]) * (g.extra.twice === type ? 2 : 1), g.cone ? (item.foe as Damage) : g.extra.dmg[2], g);
    if (g.strikes && item.charges > 0 && f.hp > 0) {
      const k = Math.min(3, item.charges);
      n += this.burn(c, f, dice.roll(k, 6), "force", g);
      item.charges -= k;
      this.S.gear.procs[g.id]!++;
      // The last charge may leave a plain quarterstaff: the campaign takes it away after the fight.
      if (item.charges === 0 && dice.d(20) === 1) item.used = true;
    }
    if (g.drinks && f.hp <= 0 && !lifeless) c.temp = Math.max(c.temp, 10);
    if (g.builds && !lifeless && w.fury < 3) w.fury++;
    if (!g.crit || f.hp <= 0 || !(r === 20 || (g.crit === "wither" && r === 19))) return n;
    let done = true;
    if (g.crit === "smite") {
      n += this.burn(c, f, type === "Construct" ? 14 : 7, "bludgeoning", g);
      if (type === "Construct" && f.hp > 0 && f.hp <= 25) n += this.hitFoe(c, f, f.hp, "force", true);
    } else if (g.crit === "leech") {
      if (!lifeless) n += this.burn(c, f, 10, "necrotic", g);
      c.temp = Math.max(c.temp, 10);
    } else if (g.crit === "wither") n += this.burn(c, f, dice.roll(6, 6) >> (this.resists(f, "death") ? 1 : 0), "necrotic", g);
    else if (g.crit === "behead") {
      done = beheads(f.def.name, type);
      if (done) n += this.hitFoe(c, f, f.hp, "force", true);
    } else {
      done = item.charges > 0 && !this.resists(f, "death");
      if (done) {
        item.charges--;
        n += this.hitFoe(c, f, f.hp, "force", true);
      }
    }
    if (done) this.S.gear.procs[g.id]!++;
    return n;
  }
  /** A monster's save against a magic item. */
  private resists(f: Foe, kind: SaveKind | "item"): boolean {
    return this.dice.d(20) + (f.def.magic.bonus ?? 0) >= f.def.saves[kind];
  }
  /** An Arrow of Slaying, used on the first enemy of its kind that a shot hits. */
  private slay(c: Character, f: Foe): number {
    const { gear } = c.worn.arrow!;
    c.worn.arrow = null;
    this.S.gear.turns[gear.id]!++;
    this.S.gear.procs[gear.id]!++;
    const n = this.hitFoe(c, f, this.resists(f, "death") ? this.dice.roll(6, 10) : f.hp, "force", true);
    this.S.gear.damage[gear.id]! += n;
    if (this.L) this.L(`    The Arrow of Slaying does ${n} to ${f.label}`);
    return n;
  }
  /** A Dragon's Wrath Weapon breathes once a day: 8d6 to everyone the area takes in, the most dangerous enemy first. */
  private dragonfire(c: Character, item: Found): void {
    item.used = true;
    const type = item.foe as Damage;
    const main = this.best(true, (f) => multiplier(f, type));
    if (!main) return;
    const dmg = this.dice.roll(8, 6);
    let n = 0;
    for (const f of this.caught(main, (x) => this.near(x, main))) if (f.hp > 0) n += this.burn(c, f, dmg >> (this.resists(f, "item") ? 1 : 0), type, item.gear);
    this.S.build.damage[c.buildId]! += n;
    this.S.gear.damage[item.gear.id]! += n;
    this.S.gear.procs[item.gear.id]!++;
    if (this.L) this.L(`    ${c.build.name}'s weapon breathes ${type}: ${n} damage`);
  }

  // ---- Spells ----

  /** Every caster says at the start of the party's turn what it will cast. In order (approved by David): heal, area, single target. */
  private announce(party: Character[], style: Style, log: Log): void {
    let hp = 0;
    let max = 0;
    let standing = 0;
    let dead = 0;
    let low = 0;
    let numb = 0;
    const stone = party.some((c) => c.stone);
    for (const c of party) {
      c.casting = -1;
      if (c.dead) {
        if (!c.pet) dead++;
        continue;
      }
      if (c.stone || c.pet) continue;
      hp += c.hp;
      max += c.maxHp;
      if (c.hp > 0) standing++;
      if (!c.shape && c.hp < c.maxHp * SETTINGS.healBelow && this.canMend(c)) low++;
      if (c.hp > 0 && (c.state & (C.PARALYZED | C.BLINDED) || hexed(c) || afraid(c))) numb++;
    }
    let foes = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & (F.GONE | CALM))) foes++;
    const high = foes > standing || hp < max / 2;
    this.turning.length = 0;
    const threat = this.threat();
    const choose = (c: Character): void => {
      const turns = this.wouldTurn(c);
      if (turns) this.turning.push(c); // unless there is healing to do
      if (c.hp <= 0 || c.lost || c.state & C.SWALLOWED || c.ready.length === 0 || c.boons.some((b) => b.arm.temp) || !(c.slots.some((n) => n > 0) || c.two?.slots.some((n) => n > 0) || c.reads.length || c.copies.length)) return;
      let list: number[] = [];
      let lifting = false;
      if (dead > 0 && (list = this.healChoices(c, true)).length) dead--;
      if (!list.length && low > 0) list = this.healChoices(c, false);
      if (!list.length && numb > 0 && (list = this.cures(c, false)).length) numb--;
      if (!list.length && stone) list = this.cures(c, true);
      if (list.length && turns) this.turning.pop();
      if (!list.length) {
        if (turns) return;
        if (c.running.some((r) => SPELLS[r.id]!.again!.action && !SPELLS[r.id]!.heal && !(SPELLS[r.id]!.control && !this.carriesOn(c, r)) && !(SPELLS[r.id]!.stays && this.inside(r.id, c)))) return; // already busy with a spell
        // A front line Druid would rather fight as a beast.
        if (c.front && this.wouldShift(c, foes, standing)) return;
        const left = c.slots.reduce((a, b) => a + b, 0) + (c.two ? c.two.slots.reduce((a, b) => a + b, 0) : 0);
        // The last slot is for Shield, or for healing.
        if (left === 1 && !this.unprotected && c.ready.includes(SHIELD)) return;
        if (style.savesLastSlot && left === 1 && c.ready.some((id) => SPELLS[id]!.heal && SPELLS[id]!.use === "heal")) return;
        // Whoever would survive the caster's best attack spell is controlled first, bosses too (David). Then damage: areas against two or more, then one target.
        const wide = this.attackChoices(c, true, high);
        const narrow = this.attackChoices(c, false, high);
        this.size(c, [...wide, ...narrow], high);
        // Scrolls are kept for enemies that are dangerous.
        const save = (c.reads.length > 0 || c.copies.length > 0) && !this.serious(foes, standing);
        const own = (ids: number[]) => (save ? ids.filter((id) => !this.byScroll(c, SPELLS[id]!)) : ids);
        if (foes >= 2) list = own(this.controlChoices(c, true, high));
        if (!list.length && foes > 0) list = own(this.controlChoices(c, foes === 1 ? null : false, high));
        if (!list.length && foes >= 2) list = own(wide);
        // Then a protection spell, in the first two rounds, if the enemy is dangerous and will not fall to an attack spell. One to a fight.
        if (!list.length && this.rounds <= 2 && c.tough.length > 0 && !c.guarded && this.serious(foes, standing)) {
          const guards = this.guardChoices(c);
          const fly = guards.filter((id) => SPELLS[id]!.name === "Fly" || raises(SPELLS[id]!));
          lifting = true;
          // More of them than fit around the front line will come for the back line.
          list = fly.length && this.walkers() > this.party.filter((t) => t.front && t.hp > 0 && !(t.state & OUT)).length ? fly : [...guards, ...this.summonChoices(c)];
        }
        if (!list.length) list = own(foes > 0 ? [...narrow, ...this.armChoices(c)] : narrow);
        // A last enemy is still worth an area spell when nothing else is ready.
        if (!list.length && foes <= 1) list = own(wide);
      }
      if (!list.length) return;
      c.casting = this.dice.pick(list);
      const lifts = lifting && raises(SPELLS[c.casting]!);
      // A wand that does about as much spares the slot.
      if (!lifts && this.wandServes(c, low, foes, standing, high)) {
        if (SPELLS[c.casting]!.heal) low--;
        c.casting = -1;
        return;
      }
      if (SPELLS[c.casting]!.heal) low = SPELLS[c.casting]!.heal!.all ? 0 : low - 1;
      c.castSlot = slotFor(c, SPELLS[c.casting]!, high);
      c.lifts = lifts; // last, as weighing up a wand sets it too
      if (log) log(`    ${c.build.name} starts casting ${SPELLS[c.casting]!.name}`);
    };
    for (const c of party) {
      const keep = this.kept(c, threat);
      if (keep) keep[0][keep[1]]!--;
      choose(c);
      if (keep) keep[0][keep[1]]!++;
    }
  }

  // ---- Turn Undead ----

  /** The chance that this character turns or destroys this monster: 0 without the ability, or once it has tried in this fight. */
  private turnChance(c: Character, f: Foe): number {
    if (this.unturning || this.prayed.includes(c)) return 0;
    return turnOdds(turnResult(c.turnAs, f.def, this.ledPack()));
  }
  private ledPack(): boolean {
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && this.foes[i]!.def.abilities.includes("Pack Master")) return true;
    return false;
  }
  /** Turning costs only an action, so it is tried whenever it has a fair chance against some undead. */
  private wouldTurn(c: Character): boolean {
    if (c.hp <= 0 || c.lost || c.state & C.SWALLOWED || !c.turnAs) return false;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && !(f.state & F.GONE) && this.turnChance(c, f) >= SETTINGS.turnWorth) return true;
    }
    return false;
  }
  /** One d20, read separately for each type of undead. A success takes in 2d6 of them, the lowest DL first. False if nothing is left to turn. */
  private turnUndead(c: Character): boolean {
    const { dice, S } = this;
    if (!this.wouldTurn(c)) return false;
    this.prayed.push(c);
    const level = c.turnAs;
    const led = this.ledPack();
    const undead: Foe[] = [];
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && !(f.state & F.GONE) && f.def.type === "Undead") undead.push(f);
    }
    undead.sort((a, b) => a.def.dl - b.def.dl || a.def.id - b.def.id);
    const roll = dice.d(20);
    let left = dice.roll(2, 6);
    /** The additional 2d4 of one type. */
    let more = 0;
    let type = -1;
    let turned = 0;
    let destroyed = 0;
    for (const f of undead) {
      const r = turnResult(level, f.def, led);
      if (f.def.id !== type) {
        type = f.def.id;
        more = r === "D*" ? dice.roll(2, 4) : 0;
      }
      S.monster.prayedAt[f.def.id]!++;
      if (!turnOdds(r) || (r !== "T" && r[0] !== "D" && roll < Number(r))) continue;
      if (more > 0) more--;
      else if (left > 0) left--;
      else continue;
      if (r[0] === "D") destroyed++;
      else turned++;
      S.monster[r[0] === "D" ? "destroyed" : "turned"][f.def.id]!++;
      this.slain(f, c, true);
    }
    const who = c.things.some((x) => x.device.turns) ? 2 : c.classes.includes("Cleric") ? 0 : 1;
    S.turnTries[who]!++;
    if (turned + destroyed) S.turnWorked[who]!++;
    if (this.L) this.L(`    ${c.build.name} turns undead (rolled ${roll}): ${turned + destroyed ? [turned && `${turned} flee`, destroyed && `${destroyed} destroyed`].filter(Boolean).join(", ") : "no effect"}`);
    return true;
  }

  // ---- Items with charges, and potions ----

  /** Would a wand do about as well as the spell this caster has in mind? Then the slot is kept for later. */
  private wandServes(c: Character, low: number, foes: number, standing: number, high: boolean): boolean {
    if (!c.things.some((t) => t.device.place === "wand" && t.charges > 0)) return false;
    const x = this.chooseThing(c);
    if (!x || x[0].device.place !== "wand") return false;
    const own = SPELLS[c.casting]!;
    const s = SPELLS[x[1].cast]!;
    if (own.revive || own.cure) return false;
    if (own.heal) return low > 0 && s.heal !== null && (this.mending(s, x[1].slot) >= SETTINGS.wandAsGood * this.mending(own, slotFor(c, own, high)));
    if (own.use !== "attack" || s.use !== "attack") return (s.use === own.use || s.use === "control") && x[1].slot + 1 >= own.level;
    return !this.serious(foes, standing) || this.promise(c, s, x[1].slot) >= SETTINGS.wandAsGood * this.promise(c, own, slotFor(c, own, high));
  }
  /** Hit points a healing spell would give back now, on average. */
  mending(s: Spell, slot: number, party = this.party): number {
    const h = s.heal!;
    const each = ((h.n + h.up * (slot - s.level)) * (h.s + 1)) / 2 + h.flat;
    const gaps = party.filter((t) => this.canMend(t) && !t.shape && t.hp < t.maxHp).map((t) => Math.min(each, t.maxHp - Math.max(0, t.hp))).sort((a, b) => b - a);
    return h.all ? gaps.reduce((a, b) => a + b, 0) : (gaps[0] ?? 0);
  }

  /** The party's potions. The campaign sets it. Anyone can reach any of them. */
  bag: Potion[] = [];
  /** What this character could use: what it wears, and what its weapon can cast. */
  things(c: Character): readonly Thing[] {
    if (c.shape) return NOTHING;
    if (this.uncharged) return c.inborn;
    const staff = c.main.item?.things;
    const suit = c.worn.armour?.things;
    return staff?.length || suit?.length || c.inborn.length ? [...c.inborn, ...c.things, ...(staff ?? []), ...(suit ?? [])] : c.things;
  }
  private charged(c: Character, t: Thing, p: Power): boolean {
    return (t.device.charges === 0 || t.charges >= p.cost) && canPoint(c, t.device, p.cast);
  }
  /** Average damage of this character's own attacks this turn, against the enemy it would pick. */
  private swing(c: Character): number {
    const w = c.main;
    const f = this.target(c, w, w.ranged);
    if (!f) return 0;
    const p = Math.min(0.95, Math.max(0.05, (21 + w.hit - this.acOf(f)) / 20));
    const n = w.loading ? 1 : c.attacks;
    const stab = this.stabs(c, f);
    // Someone hidden is seen again after the first attack.
    const times = stab > 1 && c.wards & W.HIDDEN && !c.unseen && !(f.state & F.BLINDED) ? n - 1 + stab : n * stab;
    return Math.min(f.hp, times * p * Math.max(0, this.dent(c, this.arm(c, w, f), f)));
  }
  /** Average damage of an item's spell. */
  private promise(c: Character, s: Spell, slot: number): number {
    const main = this.spellTarget(s, slot);
    if (!main) return 0;
    let n = 0;
    let others = 0;
    if (s.area) for (let i = 0; i < this.n; i++) if (this.foes[i] !== main && this.near(this.foes[i]!, main)) others++;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f !== main && !(s.area && this.near(f, main))) continue;
      const v = this.spellValue(s, slot, f);
      if (v <= 0) continue;
      const bad = s.save ? Math.min(0.95, Math.max(0.05, (f.def.saves[s.save] - 1) / 20)) : 1;
      const p = s.attack ? Math.min(0.95, Math.max(0.05, (21 + (!s.item ? bookFor(c, s).spellAttack || ownAttack(c) : s.item.attack === "own" ? ownAttack(c) : s.item.attack) - this.acOf(f)) / 20)) : s.half ? (1 + bad) / 2 : bad;
      n += Math.min(f.hp, v * p) * (f === main ? 1 : alsoHit(others) / others);
    }
    return n;
  }
  /** Spends an action on an item, if that beats the character's own attacks: control first, as for spells, then damage. */
  private useThing(c: Character): boolean {
    const x = this.chooseThing(c);
    if (!x) return false;
    this.apply(c, x[0], x[1]);
    return true;
  }
  /** Avian Armour: another body to fight in, once its wearer is badly hurt. */
  private takeWing(c: Character): boolean {
    const item = c.worn.armour;
    if (!item?.gear.becomes || item.used || c.shape || c.hp > c.maxHp * SETTINGS.healBelow) return false;
    item.used = true;
    const form = MONSTERS.find((m) => m.name === item.gear.becomes)!;
    transform(c, form);
    this.S.gear.procs[item.gear.id]!++;
    if (this.L) this.L(`    ${c.build.name} becomes a ${form.name}`);
    return true;
  }
  /** Help or Dodge, for someone whose own attacks do next to nothing. */
  private standsBy(c: Character): boolean {
    c.dodges = false;
    if (c.pet || c.shape || c.state & C.SWALLOWED || !(c.front || c.crowded)) return false;
    const own = this.swing(c);
    // Badly hurt with an enemy in reach: keep out of the way while the others finish it.
    if (c.hp < c.maxHp * SETTINGS.dodgeBelow && !c.barbarian) {
      let rest = 0;
      let left = 0;
      for (const t of this.party) if (t !== c && t.hp > 0 && !t.lost) rest += this.swing(t);
      for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & (F.GONE | CALM))) left += this.foes[i]!.hp;
      if (own < rest && own < left / 2) {
        c.dodges = true;
        this.S.dodged++;
        if (this.L) this.L(`    ${c.build.name} dodges`);
        return true;
      }
    }
    let best: Character | null = null;
    let top = own;
    for (const t of this.party) {
      if (t === c || t.hp <= 0 || t.lost || t.aided || t.casting >= 0 || t.main.ranged || !t.front) continue;
      const f = this.target(t, t.main, false);
      if (!f || this.guard(f, false) > 0 || t.reckless || t.barbarian || t.frenzy || this.blindTo(t, f)) continue;
      const p = this.odds(t, t.main, f);
      const n = p * (1 - p) * Math.min(f.hp, Math.max(0, this.dent(t, this.arm(t, t.main, f), f)) * this.stabs(t, f));
      if (n > top) [best, top] = [t, n];
    }
    if (!best) return false;
    best.aided = true;
    this.S.helped++;
    if (this.L) this.L(`    ${c.build.name} helps ${best.build.name}`);
    return true;
  }
  private chooseThing(c: Character): [Thing, Power] | null {
    if (c.shape || c.state & C.SWALLOWED) return null;
    const things = this.things(c).filter((t) => powersOf(t).length > 0);
    if (!things.length) return null;
    c.lifts = false;
    const own = this.swing(c);
    const hurt = this.party.some((t) => this.canMend(t) && !t.shape && t.hp < t.maxHp * SETTINGS.healBelow);
    let foes = 0;
    let up = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & (F.GONE | CALM))) foes++;
    for (const t of this.party) if (t.hp > 0) up++;
    const holds: [Thing, Power][] = [];
    const mends: [Thing, Power][] = [];
    const wards: [Thing, Power][] = [];
    let best: [Thing, Power] | null = null;
    let top = own;
    const worry = this.serious(foes, up);
    this.size(c, [], false);
    for (const t of things) for (const p of powersOf(t)) {
      if (!this.charged(c, t, p)) continue;
      const s = SPELLS[p.cast]!;
      if (s.revive || c.running.some((r) => r.id === p.cast)) continue;
      if (s.cure || s.special === "dispel" || s.special === "calm") {
        if ((!s.cure || this.gold >= s.cure.gold) && this.patient(this.party, p.cast)) mends.push([t, p]);
        continue;
      }
      if (s.use === "heal") {
        // A few hit points are not worth a turn unless they wake someone.
        if (hurt && s.name !== "Life Transference" && (this.party.some((x) => x.dying && this.canMend(x)) || (s.heal!.n * (s.heal!.s + 1)) / 2 + s.heal!.flat > own)) mends.push([t, p]);
        continue;
      }
      if (s.use === "rest") continue;
      if (s.use === "guard") {
        if (this.unprotected) continue;
        if (s.shelter!.state === W.HIDDEN && s.shelter!.n === 1) {
          const n = this.veilWorth(c, p.cast, p.slot);
          if (n > top) [best, top] = [[t, p], n];
        } else if (s.shelter!.when === "fight" || s.shelter!.state === W.HIDDEN) {
          if (worry && this.rounds <= 2 && !c.guarded && !(s.shelter!.gold > this.gold) && this.wards(c, p.cast, p.slot).length) wards.push([t, p]);
        }
        continue;
      }
      if (s.use === "summon") {
        const k = SUMMONS[s.name]!;
        if (k.when === "fight" && worry && this.rounds <= 2 && !c.guarded && (!k.corpses || this.bodies() > 0) && !this.party.some((x) => x.pet?.id === p.cast && x.pet.by === c && x.hp > 0)) wards.push([t, p]);
        continue;
      }
      if (s.use === "weapon") {
        if (s.arm!.when !== "fight") continue;
        const n = this.armWorth(c, p.cast, p.slot);
        if (n > top) [best, top] = [[t, p], n];
        continue;
      }
      if (s.special === "wind" || s.special === "shell") {
        if (worry && this.worthwhile(c, s)) holds.push([t, p]);
        continue;
      }
      if (s.use === "control") {
        if ((!worry && t.device.place !== "wand") || (s.stays && this.inside(p.cast, null))) continue;
        const f = this.controlTarget(c, s, p.slot);
        if (f && f.hp > own) holds.push([t, p]);
        else if (s.shelter && !this.unprotected && worry && this.rounds <= 2 && !c.guarded && this.wards(c, p.cast, p.slot).length) wards.push([t, p]);
        continue;
      }
      if (s.stays && this.inside(p.cast, null)) continue;
      const n = this.promise(c, s, p.slot);
      if (n > top) [best, top] = [[t, p], n];
    }
    // In the order spells go in: whoever needs help, control, then protection for an enemy that will take more than this turn, then damage.
    if (mends.length) return this.dice.pick(mends);
    if (holds.length) return this.dice.pick(holds);
    if (!wards.length || !this.foes.some((f, i) => i < this.n && f.hp > top && !(f.state & (F.GONE | CALM)))) return best;
    const ward = this.dice.pick(wards);
    c.lifts = raises(SPELLS[ward[1].cast]!);
    return ward;
  }
  /** What hiding a Thief adds to its next attack, less what it gives up for it. */
  private veilWorth(c: Character, id: number, slot: number): number {
    let n = 0;
    for (const t of this.wards(c, id, slot)) {
      const f = this.target(t, t.main, t.main.ranged);
      if (!f || f.def.sees) continue;
      const p = this.odds(t, t.main, f);
      const hit = Math.max(0, this.dent(t, this.arm(t, t.main, f), f));
      n += Math.min(f.hp, (1 - (1 - p) ** 2) * hit * t.backstab) - p * hit;
    }
    return n;
  }
  /** Uses an item. */
  private apply(c: Character, t: Thing, p: Power): void {
    const { S } = this;
    const s = SPELLS[p.cast]!;
    reveal(c);
    if (t.stored) t.stored.splice(t.stored.indexOf(p), 1);
    else t.charges -= p.cost;
    S.thing.uses[t.device.id]!++;
    S.spell.casts[p.cast]!++;
    if (this.L) this.L(`    ${c.build.name} uses the ${t.device.name}: ${s.name}`);
    // Nothing here has materials to pay for but the spell itself.
    this.scrolled = true;
    if (s.cure || s.special === "dispel" || s.special === "calm") {
      c.castSlot = p.slot;
      this.cureOne(c, this.party, p.cast, S, this.L);
    } else if (s.use === "heal") this.healOne(c, this.party, p.cast, p.slot, S, this.L);
    else if (s.use === "guard" || c.lifts) this.protect(c, p.cast, p.slot);
    else if (s.use === "weapon") this.bless(c, p.cast, p.slot);
    else if (s.use === "summon") {
      c.guarded = true;
      this.party.push(...this.conjures(c, p.cast, p.slot, this.bodies(), S, this.L));
    } else if (s.use === "control") this.grip(c, p.cast, p.slot, false);
    else {
      // Spells that go on: the holder does it again on later turns, as their caster would.
      const run: Running | null = s.again ? { id: p.cast, slot: p.slot, uses: s.again.uses + s.again.upUses * (p.slot - s.level), target: null } : null;
      if (run) c.running.push(run);
      if (!s.slow) this.launch(c, p.cast, p.slot, S, this.L, null, run);
    }
    this.scrolled = false;
    if (t.device.once && t.charges === 0) {
      S.thing.gone[t.device.id]!++;
      c.things.splice(c.things.indexOf(t), 1);
    }
    if (t.device.melts && t.charges === 0 && this.dice.d(20) === 1) {
      S.thing.gone[t.device.id]!++;
      c.things.splice(c.things.indexOf(t), 1);
      if (this.L) this.L(`    The ${t.device.name} is gone`);
    }
    if (t.device.breaks && this.dice.next() < t.device.breaks) {
      S.thing.gone[t.device.id]!++;
      c.things.splice(c.things.indexOf(t), 1);
      if (this.L) this.L(`    The ${t.device.name} is destroyed`);
    }
  }

  private swallow(c: Character, t: Character, p: Potion): void {
    this.bag.splice(this.bag.indexOf(p), 1);
    this.S.potion.drunk[p.id]!++;
    this.S.spell.casts[p.cast]!++;
    if (this.L) this.L(`    ${c.build.name} ${c === t ? "drinks" : `gives ${t.build.name}`} a potion of ${p.name}`);
  }
  /** Pours a potion into someone who is dying, the weakest that heals, or cures someone who cannot act. */
  private revives(c: Character, party: Character[]): boolean {
    if (!this.bag.length || c.shape || c.state & C.SWALLOWED) return false;
    if (!party.some((x) => x.casting >= 0 && SPELLS[x.casting]!.heal)) for (const t of party) {
      if (!t.dying || !this.canMend(t)) continue;
      const p = this.bag.reduce<Potion | null>((a, b) => (SPELLS[b.cast]!.heal && (!a || b.level < a.level) ? b : a), null);
      if (!p) break;
      this.swallow(c, t, p);
      this.healOne(c, [t], p.cast, p.level, this.S, this.L);
      this.S.potion.woke[p.id]!++;
      return true;
    }
    const cure = this.bag.find((p) => SPELLS[p.cast]!.cure);
    const t = cure && this.patient(party, cure.cast);
    if (!t) return false;
    this.swallow(c, t, cure);
    this.cureOne(c, [t], cure.cast, this.S, this.L);
    return true;
  }
  /** Drinks for itself: healing when badly hurt, or protection early in a serious fight, one to a fight. */
  private quaff(c: Character): boolean {
    if (!this.bag.length || c.shape || c.state & C.SWALLOWED) return false;
    if (c.hp < c.maxHp * SETTINGS.drinkBelow && this.canMend(c)) {
      let best: Potion | null = null;
      for (const p of this.bag) {
        const h = SPELLS[p.cast]!.heal;
        // Not worth a turn if it hardly shows.
        if (h && potionHeals(p) >= c.maxHp * SETTINGS.potionShows && (!best || p.level > best.level)) best = p;
      }
      if (best) {
        this.swallow(c, c, best);
        this.healOne(c, [c], best.cast, best.level, this.S, this.L);
        return true;
      }
    }
    return this.rounds <= 2 && this.drinkWard(c, false);
  }
  /** A protective potion for a serious fight. early: before it starts, when anyone without armour may want Mage Armor. */
  private drinkWard(c: Character, early: boolean): boolean {
    if (!this.bag.length || c.shape || c.guarded || this.unprotected) return false;
    let foes = 0;
    let up = 0;
    let odd = false;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & (F.GONE | CALM))) {
      foes++;
      if (UNNATURAL.includes(this.foes[i]!.def.type)) odd = true;
    }
    for (const t of this.party) if (t.hp > 0) up++;
    if (!this.serious(foes, up)) return false;
    let best: Potion | null = null;
    for (const p of this.bag) {
      const k = SPELLS[p.cast]!.shelter;
      if (!k || c.wards & k.state || (best && best.level >= p.level)) continue;
      const near = c.front || c.crowded;
      if (SPELLS[p.cast]!.name === "Fly") {
        if (c.low || near || aloft(c) || !(c.caster || c.main.ranged)) continue;
      } else if (k.state === W.HASTE || k.state === W.UNSEEN || k.state === W.SIGHT ? !c.front && c.caster : !near && k.state !== W.ENERGY && k.state !== W.FREE && !(early && k.state === W.MAGE)) continue;
      if (!this.apt(c, SPELLS[p.cast]!, p.level)) continue;
      if ((k.state === W.MAGE && mageGain(c) < 2) || (k.state === W.BARK && defence(c) > 14) || (k.state === W.HOLY && !odd)) continue;
      best = p;
    }
    if (!best) return false;
    this.swallow(c, c, best);
    c.guarded = true;
    const k = SPELLS[best.cast]!.shelter!;
    this.S.spell.enemies[best.cast]!++;
    if (k.state === W.LIFE) {
      c.temp = Math.max(c.temp, this.dice.d(4) + 4);
      return true;
    }
    // They last into the next fight if there is time.
    shelter(c, this.ward(best.cast, c));
    if (k.state === W.IMAGES) c.images = 3;
    if (k.state === W.FIRE) c.flames = 2;
    return true;
  }

  /** One protection spell or potion each before the fight, the front line first. A spell against what these monsters do comes before any other. */
  private brace(party: Character[]): void {
    for (const front of [true, false]) for (const c of party) {
      if (c.front !== front || c.pet || c.hp <= 0 || c.shape) continue;
      const all = this.guardChoices(c).filter((id) => SPELLS[id]!.name !== "Time Stop");
      const apt = all.filter((id) => ANSWERS.has(SPELLS[id]!.name));
      if (!all.length) {
        this.drinkWard(c, true);
        continue;
      }
      const id = this.dice.pick(apt.length ? apt : all);
      const slot = slotFor(c, SPELLS[id]!, false);
      this.spend(c, id, slot, this.S);
      this.scrolled = false;
      if (this.L) this.L(`    ${c.build.name} casts ${SPELLS[id]!.name} before going in`);
      this.S.braced++;
      this.protect(c, id, slot);
    }
  }

  // ---- Scrolls ----

  /** Would casting this now use up a scroll? */
  byScroll(c: Character, s: Spell): boolean {
    return c.reads.includes(s) || (c.copies.includes(s) && !bookFor(c, s).slots.some((n, i) => n > 0 && i >= s.level - 1));
  }
  /** What a spell's materials cost this character now. A scroll needs nothing (David). */
  cost(c: Character, s: Spell, gold: number): number {
    return this.byScroll(c, s) ? 0 : gold;
  }
  /** The spell being cast comes from a scroll, which has no potency (Player's Handbook v3), or from an item. */
  private scrolled = false;
  /** Who can use the scrolls: the campaign's party. */
  readers: Character[] = [];
  private useUp(id: number, stats: Stats): void {
    const i = this.scrolls.findIndex((x) => x.cast === id);
    if (i < 0) return;
    this.scrolls.splice(i, 1);
    stats.scrollsRead[id]!++;
    unroll(this.readers, this.scrolls);
  }

  // ---- Wild Shape ----

  private wouldShift(c: Character, foes: number, standing: number): boolean {
    if (c.shape || c.shifts < 1 || c.hp <= 0 || foes < 1 || c.lost || c.state & (C.SWALLOWED | C.GONE) || this.without.includes("wildshape")) return false;
    const level = levelIn(c, "Druid");
    if (!level) return false;
    const low = c.hp < c.maxHp / 2;
    if (!low && !this.serious(foes, standing)) return false;
    // Claws are not magical.
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && this.foes[i]!.def.guard?.immune) return false;
    // Another body's hit points for free are worth somewhat weaker attacks.
    return low || beastsFor(level)[0]!.melee!.average >= 0.5 * c.attacks * c.main.average;
  }
  private shift(c: Character): boolean {
    if (c.shifts < 1 || c.shape) return false;
    let foes = 0;
    let up = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & (F.GONE | CALM))) foes++;
    for (const t of this.party) if (t.hp > 0) up++;
    if (!this.wouldShift(c, foes, up)) return false;
    const { form, cost } = chooseForm(levelIn(c, "Druid"), c.shifts, this.dice);
    c.shifts -= cost;
    transform(c, form);
    c.shape!.ends = this.hour + Math.max(1, levelIn(c, "Druid") >> 1);
    this.S.form.taken[form.id]!++;
    if (this.L) this.L(`    ${c.build.name} becomes a ${form.name}: ${form.hp} hp, AC ${form.ac}`);
    return true;
  }
  protected unshape(c: Character): void {
    revert(c);
    unroll([c], this.scrolls);
  }
  /** A Druid's turn as a beast: all its natural attacks. */
  private maulAs(c: Character, free: boolean): void {
    const { claws, form } = c.shape!;
    const spent = this.prowl(c);
    if (!c.pet) this.S.form.turns[form.id]!++;
    c.reckless = false;
    const slow = (c.state & C.SLOWED) !== 0;
    let left = (slow ? 1 : c.attacks + (c.wards & W.HASTE ? 1 : 0)) - spent;
    for (let k = 0; left > 0 && c.hp > 0; k = (k + 1) % claws.length)
      for (let i = claws[k]!.count; i > 0 && left > 0 && c.hp > 0; i--) {
        const { weapon } = claws[k]!;
        const f = this.target(c, weapon, free) ?? this.target(c, weapon, true);
        if (!f) return;
        left--;
        this.strike(c, f, weapon, false, this.S, this.L);
        // Thorns and the like can end the form.
        if (!c.shape) return;
      }
  }

  // ---- What a beast can do besides its attacks: for Druids in its shape and for beasts that a spell calls. The rules are those of the Monster Manual, turned on the monsters. ----

  private beastEdge(c: Character, f: Foe, w: Weapon): boolean {
    const { edge } = c.shape!.form.kit;
    if (w.ranged) return false;
    return (edge.includes("pack") && this.party.some((t) => t !== c && t.hp > 0 && !(t.state & OUT) && (t.front || t.pet || t.shape))) || (edge.includes("bloodied") && c.hp <= c.maxHp / 2) || (edge.includes("hurt") && f.hp < f.def.hp);
  }
  private gouge(c: Character, f: Foe, n: number, type: Damage): void {
    const dealt = this.hitFoe(c, f, Math.floor(n * multiplier(f, type)), type, false);
    this.S.build.damage[c.buildId]! += dealt;
    if (c.pet) this.S.spell.damage[c.pet.id]! += dealt;
    else {
      this.S.form.damage[c.shape!.form.id]! += dealt;
      if (f.hp <= 0) this.S.form.kills[c.shape!.form.id]!++;
    }
  }
  /** One ability on one enemy. A Strength save is a roll under its score, as for characters. */
  private sway(c: Character, f: Foe, x: Effect): void {
    if (f.hp <= 0 || f.state & F.GONE) return;
    const tag = x.tag ?? (!x.ail ? null : x.ail.state & C.PRONE ? "prone" : x.ail.state & C.HELD ? "restrained" : x.ail.state & C.RESTRAINED ? "restrained" : x.ail.state & C.FRIGHTENED ? "fear" : null);
    if (!x.dmg && !tag) return;
    const safe = tag !== null && f.def.immune.includes(tag as Guard);
    if (safe && !x.dmg) return;
    const saved = !!x.save && (x.save === "STR" ? !(f.state & FLACCID) && this.dice.d(20) < f.def.str : this.saves(c, f, SPELLS[BEAST]!, x.save, x.mod ?? 0));
    if (x.dmg && (!saved || x.half)) {
      const n = this.dice.roll(x.dmg[0], x.dmg[1]) + x.dmg[2];
      this.gouge(c, f, saved ? n >> 1 : n, x.dmg[3]);
    }
    if (saved || safe || !tag || f.hp <= 0) return;
    if (tag === "restrained") {
      if (f.held || !f.def.holdable) return;
      this.bind(c, f, BEAST, MINUTE);
    } else if (tag === "prone") this.hold(c, f, KNOCKDOWN, { state: F.PRONE, rounds: 1, tags: [] }, 1);
    else if (tag === "fear") this.hold(c, f, BEAST, { state: F.FRIGHTENED, rounds: 1, tags: [] }, typeof x.ail?.rounds === "number" ? x.ail.rounds : 1);
    else return;
    if (this.L) this.L(`    ${c.build.name} leaves ${f.label} ${tag === "restrained" ? "held" : tag === "prone" ? "prone" : "frightened"}`);
  }
  /** What follows a hit. */
  private afterBite(c: Character, f: Foe, w: Weapon, crit: boolean): void {
    const { shape } = c;
    const { kit } = shape!.form;
    const rush = !shape!.rushed && kit.charge && w.name === kit.charge.on ? kit.charge : null;
    shape!.rushed = true;
    for (const r of kit.hit) if (r.on === w.name && (!r.crit || crit)) this.sway(c, f, r.effect);
    if (kit.grab && !this.foes.some((g) => g.hp > 0 && g.holder === c && g.heldBy === BEAST)) this.sway(c, f, kit.grab.effect);
    if (!rush || f.hp <= 0) return;
    if (rush.dmg) this.gouge(c, f, this.dice.roll(rush.dmg[0], rush.dmg[1]) + rush.dmg[2], rush.dmg[3]);
    if (rush.prone) this.sway(c, f, FELLED);
    const x = rush.extra;
    if (x && f.hp > 0 && this.dice.d(20) + x.hit >= this.acOf(f)) this.gouge(c, f, this.dice.roll(x.dmg[0], x.dmg[1]) + x.dmg[2], x.dmg[3]);
    if (rush.again && f.hp > 0) this.strike(c, f, w, false, this.S, this.L);
  }
  /** Before its attacks: a roar, a whirlwind or a web once, squeezing whoever it holds, and trampling the fallen. How many attacks that takes the place of. */
  private prowl(c: Character): number {
    const shape = c.shape!;
    const { kit } = shape.form;
    const up = this.foes.slice(0, this.n).filter((f) => f.hp > 0 && !(f.state & (F.GONE | CALM | FAR)));
    if (!shape.acted) {
      shape.acted = true;
      if (kit.presence) for (const f of up) this.sway(c, f, kit.presence);
      const [name, act] = Object.entries(kit.acts).find(([, a]) => a.uses === 1 && (a.reach === "two" || a.reach === "one")) ?? [];
      if (act && up.length) {
        if (this.L) this.L(`    ${c.build.name} uses ${name}`);
        up.sort((a, b) => b.def.danger - a.def.danger);
        for (const f of up.slice(0, act.reach === "two" ? 2 : 1)) for (const x of act.effects) this.sway(c, f, x);
        return Infinity;
      }
    }
    const held = up.find((f) => f.holder === c && f.heldBy === BEAST);
    const dot = kit.grab?.effect.ail?.dot;
    if (held && dot) this.gouge(c, held, this.dice.roll(dot.dmg[0], dot.dmg[1]) + dot.dmg[2], dot.dmg[3]);
    if (held && held.hp > 0 && kit.crush?.replaces === "") {
      this.gouge(c, held, this.dice.roll(kit.crush.dmg[0], kit.crush.dmg[1]) + kit.crush.dmg[2], kit.crush.dmg[3]);
      return Infinity;
    }
    const down = kit.trample && up.find((f) => f.state & F.PRONE);
    if (!down) return 0;
    this.sway(c, down, kit.trample!.effect);
    return 1;
  }

  // ---- Bardic Inspiration ----

  /** Once a turn, for free: a die for the ally who hits hardest, in a serious fight. */
  private sing(c: Character): void {
    if (c.shape || c.state & (OUT | C.SWALLOWED) || c.lost || this.without.includes("inspiration")) return;
    let foes = 0;
    let up = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & F.GONE)) foes++;
    for (const t of this.party) if (t.hp > 0) up++;
    if (!foes || !this.serious(foes, up)) return;
    let best: Character | null = null;
    let top = -Infinity;
    for (const t of this.party) {
      if (t === c || t.hp <= 0 || t.pet || t.inspired || t.state & (OUT | C.SWALLOWED)) continue;
      const n = t.attacks * t.main.average + (t.front ? 5 : 0);
      if (n > top) [top, best] = [n, t];
    }
    if (!best) return;
    c.songs--;
    best.inspired = inspirationDie(levelIn(c, "Bard"));
    this.S.sung++;
    if (this.L) this.L(`    ${c.build.name} inspires ${best.build.name} (d${best.inspired})`);
  }

  // ---- Protection spells ----

  /** What Bless and Prayer add to an attack roll. */
  private uplift(c: Character): number {
    return (c.wards & W.BLESS ? this.dice.d(4) : 0) + (c.wards & W.PRAYER ? 1 : 0);
  }
  /** Worth a turn spent on protection: an enemy at or above the Primary DL, or at least as many as there are characters. */
  private serious(foes: number, standing: number): boolean {
    if (foes >= standing) return true;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && this.foes[i]!.def.dl >= this.tooStrong[1]) return true;
    return false;
  }
  private guardChoices(c: Character): number[] {
    if (this.unprotected) return [];
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if ((s.use !== "guard" && !raises(s)) || (s.shelter!.when !== "fight" && s.shelter!.state !== W.HIDDEN)) return false;
      const slot = slotFor(c, s, false);
      return slot > 0 && this.wards(c, id, slot).length > 0;
    });
  }
  /** A protection spell as it goes on. Those of an hour or more are still there in the next fight. */
  private ward(id: number, by: Character): Ward {
    const s = SPELLS[id]!;
    const k = s.shelter!;
    const hours = k.when === "before" ? k.lasts : k.lasts >= HOUR ? k.lasts / HOUR : 0;
    const type = k.state !== W.ENERGY ? undefined : s.name === "Primordial Ward" ? "four" as const : ENERGIES.find((t) => this.danger().types.has(t));
    return { state: k.state, id, by, ends: hours && this.hour + hours, left: k.when === "before" ? Infinity : k.lasts, ...(type ? { type } : {}) };
  }
  /** Enemies that fight in melee and cannot fly, as the number of characters they fill the room around. */
  private walkers(): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && f.def.melee && !f.def.fly && !f.back && !(f.state & (F.GONE | CALM))) n += share(f);
    }
    return n;
  }
  /** Would this spell do anything against these enemies? */
  private apt(c: Character, s: Spell, slot: number): boolean {
    const t = this.danger();
    const holds = C.HELD | C.RESTRAINED | C.WRAPPED;
    switch (s.name) {
      case "Protection from Poison": return t.types.has("poison") || (t.states & C.POISONED) !== 0;
      case "Beacon of Hope": return t.spellSaves || this.party.some((x) => !x.pet && !x.dead && x.hp < x.maxHp / 2);
      case "Intellect Fortress": return t.spellSaves || t.types.has("psychic");
      case "Protection from Energy": case "Primordial Ward": return ENERGIES.some((x) => t.types.has(x));
      case "Protection from Normal Missiles": return t.shoots;
      case "Aura of Purity": return t.types.has("poison") || (t.states & TAINTS) !== 0;
      case "Freedom of Movement": return (t.states & holds) !== 0;
      case "Circle of Power": return t.spells < 99;
      case "Minor Globe of Invulnerability": return !this.globe && t.spells <= 3;
      case "Globe of Invulnerability": return !this.globe && t.spells <= 5 + slot - s.level;
      case "Shapechange": return !c.shape;
      case "Dispel Evil and Good": return this.foes.some((f, i) => i < this.n && f.hp > 0 && OUTLANDISH.includes(f.def.type));
      case "Mislead": return !c.unseen;
      case "Fly": case "Levitate": return !c.low && this.walkers() > 0;
      default: return true;
    }
  }
  /** Whom a protection spell would go on: the front line first. */
  private wards(c: Character, id: number, slot: number): Character[] {
    const s = SPELLS[id]!;
    const k = s.shelter!;
    if (!this.apt(c, s, slot)) return [];
    if (s.name === "Aura of Life" && c.wards & k.state) return [];
    // Fly, or Levitate, is for whoever shoots or casts from the back line and is not in melee yet, the weakest first (David).
    if (k.state === FLY && (s.name === "Fly" || raises(s)))
      return this.party.filter((t) => t.hp > 0 && !t.pet && !t.shape && !t.front && !t.crowded && !aloft(t) && (t.caster || t.main.ranged) && !(t.state & (C.GONE | C.SWALLOWED))).sort((a, b) => a.hp - b.hp).slice(0, 1 + k.up * (slot - s.level));
    const free = (t: Character) => t.hp > 0 && !t.pet && !(t.wards & k.state) && !(t.state & (C.GONE | C.SWALLOWED));
    if (k.state === W.HOLY && !this.foes.some((f, i) => i < this.n && f.hp > 0 && UNNATURAL.includes(f.def.type))) return [];
    if (k.state === W.HIDDEN && k.who === "self") return free(c) && c.backstab > 1 && !c.unseen && !(c.wards & W.UNSEEN) ? [c] : [];
    if (k.who === "self" && k.n === 1) return free(c) && (k.state !== W.FIRE || c.front || c.crowded) ? [c] : [];
    if (k.state === W.HIDDEN) {
      const by = (t: Character) => (t.unseen ? 0 : k.n > 9 ? 1 : t.backstab > 1 ? t.backstab * t.main.average : 0);
      return this.party.filter((t) => free(t) && !t.shape && !(t.wards & W.UNSEEN) && by(t) > 0).sort((a, b) => by(b) - by(a)).slice(0, k.n + k.up * (slot - s.level));
    }
    const score = (t: Character) => (t.front ? 100 : t.crowded ? 50 : 0) + (k.state & (W.HASTE | W.UNSEEN) ? t.attacks * t.main.average : k.state === W.FAITH ? -defence(t) : -t.hp / t.maxHp);
    return this.party.filter(free).sort((a, b) => score(b) - score(a)).slice(0, k.n + k.up * (slot - s.level));
  }
  private protect(c: Character, id: number, slot: number): void {
    const k = SPELLS[id]!.shelter!;
    c.guarded = true;
    const { name, level } = SPELLS[id]!;
    if (name.includes("Globe")) {
      this.globe = { by: c, level: level === 4 ? 3 : 5 + slot - level, left: k.lasts, id };
      this.S.spell.enemies[id]!++;
      if (this.L) this.L(`    ${name} around ${c.build.name}`);
      return;
    }
    if (name === "Shapechange") {
      const form = MONSTERS.filter((m) => m.melee && m.dl <= c.level && m.type !== "Construct" && m.type !== "Undead").sort((a, b) => b.melee!.average - a.melee!.average)[0]!;
      transform(c, form);
      this.S.spell.enemies[id]!++;
      if (this.L) this.L(`    ${c.build.name} becomes a ${form.name}: ${form.hp} hp, AC ${form.ac}`);
      return;
    }
    if (name === "Time Stop") {
      // The turns end with anything that touches someone else, so they go on the caster and on calling help.
      for (let n = this.dice.d(4) + 1; n > 0; n--) {
        const list = [...this.lonely(c), ...this.summonChoices(c)].filter((x) => !SPELLS[x]!.name.startsWith("Time"));
        if (!list.length) break;
        const next = this.dice.pick(list);
        const at = slotFor(c, SPELLS[next]!, false);
        this.spend(c, next, at, this.S);
        if (this.L) this.L(`    ${c.build.name} casts ${SPELLS[next]!.name} while time stands still`);
        if (SPELLS[next]!.use === "summon") this.party.push(...this.conjures(c, next, at, this.bodies(), this.S, this.L));
        else this.cover(c, c, next, at);
      }
      this.S.spell.enemies[id]!++;
      return;
    }
    for (const t of this.wards(c, id, slot)) this.cover(c, t, id, slot);
    if (k.state === W.PRAYER) [this.prayer, this.prayedBy] = [k.lasts, c];
  }
  private cover(by: Character, t: Character, id: number, slot: number): void {
    const { state } = SPELLS[id]!.shelter!;
    shelter(t, this.ward(id, by));
    this.S.spell.enemies[id]!++;
    if (state === W.IMAGES) t.images = 3;
    if (state === W.FIRE) t.flames = 2 + slot - SPELLS[id]!.level;
    if (this.L) this.L(`    ${SPELLS[id]!.name} on ${t.build.name}`);
  }
  /** Protection spells for a fight that would do the caster itself some good, and that end up on nobody else. */
  private lonely(c: Character): number[] {
    return this.guardChoices(c).filter((id) => {
      const { state, gold } = SPELLS[id]!.shelter!;
      return SINGLE.includes(state) && !(c.wards & state) && gold <= this.gold && this.apt(c, SPELLS[id]!, SPELLS[id]!.level);
    });
  }
  /** What a Contingency could hold: a spell of 5th level or lower that goes on its caster. */
  storable(c: Character): number | null {
    const best = c.ready.filter((id) => SPELLS[id]!.use === "guard" && SPELLS[id]!.shelter!.when === "fight" && SPELLS[id]!.level <= 5 && SINGLE.includes(SPELLS[id]!.shelter!.state)).sort((a, b) => SPELLS[b]!.level - SPELLS[a]!.level)[0];
    return best ?? null;
  }
  /** Before anyone acts: glyphs go off under whoever attacks the camp, and Contingencies in a dangerous fight. */
  private triggers(): void {
    for (const t of this.traps.splice(0)) {
      if (this.L) this.L(`    ${SPELLS[t.id]!.name} goes off`);
      this.launch(t.by, t.id, t.slot, this.S, this.L, null);
    }
    if (this.unprotected || !this.party.some((c) => c.stored) || !this.serious(this.activeFoes(false), this.party.filter((c) => c.hp > 0).length)) return;
    for (const c of this.party) if (c.stored && c.hp > 0 && !c.shape && !(c.wards & SPELLS[c.stored.id]!.shelter!.state)) {
      this.cover(c, c, c.stored.id, c.stored.slot);
      c.stored = null;
    }
  }
  /** Shield: +5 AC until its next turn, if it has its reaction and a slot. Slots above 1st only below half hit points. */
  protected shields(c: Character): boolean {
    if (this.unprotected || c.hp <= 0 || c.countered === this.rounds || this.dulled(c) || (this.surprised && this.rounds === 1) || c.state & (OUT | C.SWALLOWED | C.DOMINATED | C.CONFUSED | C.SLOWED)) return false;
    const slot = this.spare(c, SHIELD, 1);
    if (!slot || (slot > 1 && c.hp >= c.maxHp / 2)) return false;
    if (c.hp >= c.maxHp / 2 && this.listens(c)) return false;
    c.countered = this.rounds;
    this.spend(c, SHIELD, slot, this.S);
    this.S.spell.landed[SHIELD]!++;
    c.shieldUp = 5;
    if (this.L) this.L(`    ${c.build.name} casts Shield`);
    return true;
  }
  protected scorch(c: Character, f: Foe): void {
    const id = c.on.find((w) => w.state === W.FIRE)!.id;
    // Warm, or chill against something that fire does not hurt.
    const type = multiplier(f, "cold") > multiplier(f, "fire") ? "cold" : "fire";
    this.wound(c, f, id, Math.floor(this.dice.roll(c.flames, 8) * multiplier(f, type)), this.S, this.L, type);
  }

  private cures(c: Character, stone: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (!stone && (s.special === "dispel" || s.special === "calm")) return !!this.patient(this.party, id) && slotFor(c, s, false) > 0;
      return s.cure && (s.cure.stone ? stone && this.gold >= this.cost(c, s, s.cure.gold) : !stone && !!this.patient(this.party, id)) && slotFor(c, s, false) > 0;
    });
  }
  /** Can this character be healed now? A dracolich near by stops all healing. */
  private canMend(c: Character): boolean {
    if (!mends(c) || c.pet || c.away) return false;
    if (!this.fighting) return true;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.kit.noHealing && this.foes[i]!.hp > 0) return false;
    return true;
  }

  private healChoices(c: Character, dead: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (s.use !== "heal" || s.cure || !!s.revive !== dead || !slotFor(c, s, false) || c.running.some((r) => r.id === id)) return false;
      if (s.revive) return this.gold >= this.cost(c, s, s.revive.gold);
      return s.name !== "Life Transference" || c.hp > 32; // 4d8 to the caster: never enough to drop it
    });
  }

  private attackChoices(c: Character, wide: boolean, high: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (s.use !== "attack" || (s.area || s.picks > 1) !== wide || c.running.some((r) => r.id === id)) return false;
      if (s.stays && this.inside(id, null)) return false; // the same area twice would not add up
      const slot = slotFor(c, s, high);
      return slot > 0 && this.spellTarget(s, slot) !== null;
    });
  }

  /** Control spells that would do something. many: for several enemies, or one, or either (null). */
  private controlChoices(c: Character, many: boolean | null, high: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (s.use !== "control" || c.running.some((r) => r.id === id)) return false;
      const slot = slotFor(c, s, high);
      if (!slot) return false;
      if (s.special === "wind" || s.special === "shell") return many !== false && this.worthwhile(c, s);
      if (!s.control || (many !== null && (s.area || s.picks > 1 || !!s.control.all) !== many)) return false;
      if (s.stays && this.inside(id, null)) return false;
      const f = this.controlTarget(c, s, slot);
      return f !== null && c.tough.includes(f);
    });
  }
  /** Notes which enemies would, on average, survive the best of these attack spells. */
  private size(c: Character, attacks: number[], high: boolean): void {
    c.tough.length = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.held || f.grips.length > 0) continue;
      if (attacks.some((id) => this.spellValue(SPELLS[id]!, slotFor(c, SPELLS[id]!, high), f) >= f.hp)) continue;
      if (c.things.some((t) => t.device.place === "wand" && t.device.powers.some((p) => this.charged(c, t, p) && SPELLS[p.cast]!.use === "attack" && this.spellValue(SPELLS[p.cast]!, p.slot, f) >= f.hp))) continue;
      c.tough.push(f);
    }
  }
  /** Wind and water spoil arrows for both sides, so only if the monsters shoot more. A shell keeps living melee attackers from the back line. */
  private worthwhile(c: Character, s: Spell): boolean {
    let shots = 0;
    let blades = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.state & IDLE) continue;
      if (f.def.ranged && (f.back || !f.def.melee)) shots++;
      else if (f.def.type !== "Undead" && f.def.type !== "Construct") blades++;
    }
    if (s.special === "shell") return !this.shell && !c.front && blades > 0 && this.party.some((t) => t.front && t.hp > 0);
    let ours = 0;
    for (const t of this.party) if (t.hp > 0 && t.main.ranged) ours++;
    return this.gale <= 0 && shots > ours;
  }
  /** Could this spell take hold of this monster, and would it change anything? */
  private fits(c: Character, s: Spell, slot: number, f: Foe): boolean {
    const k = s.control!;
    const d = f.def;
    if (f.hp <= 0 || f.state & F.GONE || !affects(s, slot, f)) return false;
    if (s.special === "word") return OUTSIDERS.includes(d.type) || f.hp <= 40;
    if (k.tags.some((t) => d.immune.includes(t)) || (k.shape && d.abilities.includes("Immutable Form")) || d.size > (k.maxSize ?? 9) || d.int > (k.maxInt ?? 99) || f.hp > (k.maxHp ?? Infinity)) return false;
    if (k.gold && this.gold < this.cost(c, s, k.gold)) return false;
    if ((k.only || k.mammals) && !(k.only?.includes(d.type) || k.only?.includes(d.name) || (k.mammals && MAMMALS.has(d.name)))) return false;
    if (s.name === "Stinking Cloud" && d.takes.poison === 0) return false;
    if (f.warded.length && f.warded.includes(s.level * 1000 + this.party.indexOf(c))) return false;
    const again = s.again?.action && f.grips.some((g) => g.by === c && SPELLS[g.id] === s);
    if (f.state & (IDLE | CALM) && !again) return false;
    if (k.pool && f.hp > ((k.pool.n + k.pool.up * (slot - s.level)) * (k.pool.s + 1)) / 2) return false;
    if (s.holds) return !f.held && d.holdable;
    if (s.name === "Silence") return f.kit.magic.some((m, i) => (m.uses ? m.spells.some((x) => f.uses[x]! > 0) : f.slots[i]!.some((n) => n > 0)));
    if (k.state && (f.state & k.state) === k.state && !again) return false;
    if (k.state & (FAR | F.ENFEEBLED) && (!d.melee || f.back)) return false;
    if (k.state & F.LAID_OPEN) return this.element(c) !== null;
    // Sending the only enemy away for a while gains nothing, unless it does not come back.
    if ((k.state & F.GONE && k.rounds !== Infinity && !(k.home && OUTSIDERS.includes(d.type))) || k.maintain) return this.activeFoes(false) > 1;
    return true;
  }
  /** The most dangerous enemy the spell could take hold of, those that would survive an attack spell first. */
  private controlTarget(c: Character, s: Spell, slot: number, not: Foe[] = []): Foe | null {
    let best: Foe | null = null;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (best && c.tough.includes(best) && !c.tough.includes(f)) continue;
      if ((!best || f.def.danger > best.def.danger || (c.tough.includes(f) && !c.tough.includes(best))) && !not.includes(f) && this.fits(c, s, slot, f)) best = f;
    }
    return best;
  }
  /** The element Elemental Bane is cast for: one that the caster's own spells deal. */
  private element(c: Character): Damage | null {
    for (const id of c.ready) for (const p of SPELLS[id]!.parts) {
      if (p.type === "acid" || p.type === "cold" || p.type === "fire" || p.type === "lightning") return p.type;
      if (p.type === "best") return "fire";
    }
    return null;
  }
  /** Is a control spell from an earlier turn still worth this turn's action? */
  private carriesOn(c: Character, r: Running): boolean {
    const s = SPELLS[r.id]!;
    return s.control!.maintain ? this.mine(c, r.id) !== null : this.controlTarget(c, s, r.slot) !== null;
  }
  private mine(c: Character, id: number): Grip | null {
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0) for (const g of this.foes[i]!.grips) if (g.by === c && g.id === id) return g;
    return null;
  }

  /** Casts a control spell, or uses it again on a later turn. */
  private grip(c: Character, id: number, slot: number, again: boolean): void {
    const s = SPELLS[id]!;
    const { S } = this;
    if (s.special === "wind") {
      this.gale = TEN_MINUTES;
      return;
    }
    if (s.special === "shell") {
      this.shell = c;
      return;
    }
    const k = s.control!;
    const above = slot - s.level;
    const main = this.controlTarget(c, s, slot);
    if (!main) return;
    if (k.gold && !this.scrolled) this.gold -= k.gold;
    let targets = [main];
    if (s.area || k.all) {
      targets = this.caught(main, (f) => this.fits(c, s, slot, f), k.all);
      if (k.most) targets.length = Math.min(targets.length, k.most);
      if (k.pool) {
        let hp = this.dice.roll(k.pool.n + k.pool.up * above, k.pool.s);
        targets.sort((a, b) => a.hp - b.hp);
        targets = targets.filter((f) => (hp -= f.hp) >= 0 || (hp = -1) > 0);
      }
    } else for (let n = Math.max(1, s.picks + Math.floor(s.upPicks * above)); targets.length < n; ) {
      const f = this.controlTarget(c, s, slot, targets);
      if (!f) break;
      targets.push(f);
    }
    // Hold Plant: harder to resist with fewer targets.
    const mod = s.name === "Hold Plant" ? [0, -4, -2, -1][targets.length] ?? 0 : 0;
    for (const f of targets) {
      if (s.stays) {
        f.lasting.push({ by: c, id, above, parts: [], until: "leave" });
        if (!s.stays.now) continue;
      }
      S.spell.tries[id]!++;
      if (s.save && this.saves(c, f, s, s.save, mod)) {
        if (this.L) this.L(`    ${f.label} saves`);
        if (k.once) f.warded.push(s.level * 1000 + this.party.indexOf(c));
        continue;
      }
      if (s.special === "word") this.divine(c, f, id);
      else this.seize(c, f, id, again);
    }
  }
  /** Divine Word, by the hit points the target has left. */
  private divine(c: Character, f: Foe, id: number): void {
    this.S.spell.landed[id]!++;
    if (f.hp <= 20) this.wound(c, f, id, f.hp, this.S, this.L);
    else if (OUTSIDERS.includes(f.def.type)) this.dismiss(c, f, id);
    else if (f.hp <= 40) this.hold(c, f, id, { ...SPELLS[id]!.control!, state: f.hp <= 30 ? F.STUNNED | F.BLINDED : F.BLINDED }, TEN_MINUTES);
  }
  private dismiss(c: Character, f: Foe, id: number): void {
    this.S.spell.removed[id]!++;
    if (this.L) this.L(`    ${f.label} is out of the fight for good`);
    this.slain(f, c, true);
  }
  /** The spell takes hold. */
  private seize(c: Character, f: Foe, id: number, again: boolean): void {
    const s = SPELLS[id]!;
    const k = s.control!;
    this.S.spell.landed[id]!++;
    if (k.forGood) return this.dismiss(c, f, id);
    const rounds = (typeof k.rounds === "number" ? k.rounds : this.dice.roll(k.rounds[0], k.rounds[1])) + (again ? 1 : 0);
    if (s.holds) this.bind(c, f, id, rounds);
    if (k.slows) f.slowed = Math.max(f.slowed, rounds);
    if (k.state) this.hold(c, f, id, k, rounds);
    if (k.state & F.GONE && rounds === Infinity) this.S.spell.removed[id]!++;
    if (this.L) this.L(`    ${f.label} is ${s.holds ? "held fast" : gripNames(k.state)}`);
  }
  private hold(c: Character, f: Foe, id: number, k: Control, rounds: number): void {
    const old = f.grips.find((g) => g.id === id && g.by === c);
    if (old) {
      old.left = rounds;
      return;
    }
    f.grips.push({ state: k.state, by: c, id, level: SPELLS[id]!.level, left: rounds, k, ...(k.state & F.LAID_OPEN ? { type: this.element(c) ?? "fire" } : {}) });
    f.state |= k.state;
    if (!(k.state & IDLE)) return;
    f.casting = null;
    f.latched = null;
    // A grappler who cannot act lets go; one who is gone lets everybody go.
    if (k.state & F.GONE) release(this.party, f);
    else for (const t of this.party) if (t.state) cure(t, (a) => a.by === f && (a.state & (C.HELD | C.WRAPPED | C.SONG)) !== 0);
  }
  private bind(c: Character, f: Foe, id: number, rounds: number): void {
    f.holder = c;
    f.held = SPELLS[id]!.holds;
    f.heldBy = id;
    f.heldFor = rounds;
  }
  /** Attacking someone else ends a duel. */
  private breakDuel(c: Character, f: Foe): void {
    for (let i = 0; i < this.n; i++) {
      const o = this.foes[i]!;
      if (o !== f && o.state & F.DUELLING) this.free(o, (g) => g.state === F.DUELLING && g.by === c);
    }
  }
  /** Whom an area takes in: its target, one other for certain, and each of the rest half the time (David). ok: who can be in it at all. */
  private caught(main: Foe, ok: (f: Foe) => boolean, everyone = false): Foe[] {
    const out = [main];
    const others: Foe[] = [];
    for (let i = 0; i < this.n; i++) if (this.foes[i] !== main && ok(this.foes[i]!)) others.push(this.foes[i]!);
    if (!others.length) return out;
    const sure = this.dice.pick(others);
    for (const f of others) if (everyone || f === sure || this.dice.next() < SETTINGS.areaHits) out.push(f);
    return out;
  }
  /** Would an area aimed at main take in this enemy too? The caster keeps clear of anyone it would wake. */
  private near(f: Foe, main: Foe): boolean {
    return f.hp > 0 && !(f.state & F.GONE) && (!(f.state & CALM) || (main.state & CALM) !== 0);
  }
  protected shrugs(c: Character, f: Foe, id: number): boolean {
    return this.saves(c, f, SPELLS[id]!, SPELLS[id]!.item ? "item" : "spell");
  }
  protected betray(c: Character, f: Foe, id: number, dmg: number): void {
    this.wound(c, f, id, dmg, this.S, this.L);
  }
  /** A slot for a reaction. Whatever the spell it is already casting needs is taken. */
  private spare(c: Character, id: number, level: number): number {
    const { slots } = bookFor(c, SPELLS[id]!);
    const taken = c.casting >= 0 && !this.byScroll(c, SPELLS[c.casting]!) && bookFor(c, SPELLS[c.casting]!).slots === slots ? c.castSlot - 1 : -1;
    if (taken >= 0) slots[taken]!--;
    const own = id === COUNTER ? counterSlot(slots, level) : slots.findIndex((n, i) => i >= level - 1 && n > 0) + 1;
    if (taken >= 0) slots[taken]!++;
    return own;
  }
  /** Everyone who could cast Counterspell now, on a spell from a slot of this level, the best placed first. A wand spares the caster's slots. */
  private counterers(slot: number): { c: Character; own: number; odds: number; wand?: Thing }[] {
    const list: { c: Character; own: number; odds: number; wand?: Thing }[] = [];
    for (const c of this.party) {
      if (c.hp <= 0 || c.away || c.countered === this.rounds || this.dulled(c) || c.state & (OUT | C.SWALLOWED | C.BLINDED | C.DOMINATED | C.CONFUSED | C.SLOWED)) continue;
      const wand = this.things(c).find((t) => t.device.powers.some((p) => SPELLS[p.cast]!.name === "Counterspell" && this.charged(c, t, p)));
      const own = wand ? wand.device.powers[0]!.slot : c.ready.includes(COUNTER) ? this.spare(c, COUNTER, slot) : 0;
      if (!own) continue;
      const score = c.scores[wand && !c.caster ? "INT" : castingStat(c, SPELLS[COUNTER]!)] - c.weak - slot;
      list.push({ c, own, odds: own >= slot || slot <= 3 ? 1 : Math.min(1, Math.max(0, (score - 1) / 20)), wand });
    }
    return list.sort((a, b) => b.odds - a.odds || (a.wand ? 0 : a.own) - (b.wand ? 0 : b.own));
  }
  protected answer(slot: number): number {
    const list = this.counterers(slot);
    return list.length > this.toCome(0) ? list[0]!.odds : 0;
  }
  /** Counterspell, as a reaction once a round. The party hears what the monsters are casting, so nobody spends it on a lesser spell when there is a worse one to come that round. */
  protected countered(name: string, slot: number): boolean {
    const list = this.counterers(slot);
    const free = list.length - this.toCome(slot);
    for (let i = 0; i < free; i++) {
      const { c, own, odds, wand } = list[i]!;
      if (wand) {
        wand.charges -= wand.device.powers[0]!.cost;
        this.S.thing.uses[wand.device.id]!++;
      } else this.spend(c, COUNTER, own, this.S);
      c.countered = this.rounds;
      this.S.spell.tries[COUNTER]!++;
      const ok = odds === 1 || this.dice.next() < odds;
      if (ok) this.S.spell.landed[COUNTER]!++;
      if (this.L) this.L(`    ${c.build.name} ${ok ? "counters" : "fails to counter"} ${name}`);
      if (ok) return true;
    }
    return false;
  }
  /** Is this character's reaction needed for a spell of 4th level or higher that a monster has announced? */
  private listens(c: Character): boolean {
    const n = this.toCome(3);
    if (!n) return false;
    const list = this.counterers(4);
    return list.length <= n && list.some((x) => x.c === c);
  }
  /** The slot a caster keeps for Counterspell while the enemy can still cast: high enough for its best spell, or any if there is none that high (David). */
  private kept(c: Character, threat: number): [slots: number[], at: number] | null {
    if (threat < 3 || !c.ready.includes(COUNTER) || c.reads.includes(SPELLS[COUNTER]!)) return null;
    const { slots } = bookFor(c, SPELLS[COUNTER]!);
    const at = counterSlot(slots, threat);
    return at ? [slots, at - 1] : null;
  }
  /** The monsters' own Counterspell. */
  private thwarted(s: Spell, slot: number): boolean {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      // Three times a day, so a Bloodthirster keeps it for spells that matter to it (Claude's number).
      if (f.kit.eats && f.hp > 0 && slot >= 4 && (f.uses.eats ?? f.kit.eats) > 0 && this.canReact(f)) {
        f.reacted = true;
        f.uses.eats = (f.uses.eats ?? f.kit.eats) - 1;
        this.S.trick.uses[f.kit.owner.eats!]!++;
        if (this.L) this.L(`    ${f.label} makes ${s.name} fail`);
        return true;
      }
      const k = f.hp > 0 && this.canReact(f) && !(f.state & F.BLINDED) ? f.kit.magic.findIndex((m) => m.spells.includes("Counterspell")) : -1;
      const own = k < 0 ? 0 : counterSlot(f.slots[k]!, slot);
      if (!own) continue;
      f.reacted = true;
      f.slots[k]![own - 1]!--;
      const src = sourceOf("Counterspell");
      this.S.trick.uses[src]!++;
      this.S.trick.tries[src]!++;
      const ok = own >= slot || slot <= 3 || this.dice.d(20) < f.def.int - slot;
      if (this.L) this.L(`    ${f.label} ${ok ? "counters" : "fails to counter"} ${s.name}`);
      if (!ok) continue;
      this.S.trick.failed[src]!++;
      return true;
    }
    return false;
  }

  /** The best enemy for a spell, leaving out those it cannot hurt. */
  private spellTarget(s: Spell, slot: number, not: Foe[] = []): Foe | null {
    const value = (f: Foe) => (not.includes(f) ? -1 : this.spellValue(s, slot, f));
    const near = s.attack === "melee" && !s.floats;
    return this.best(!near, value) ?? (near ? this.best(true, value) : null);
  }

  /** Spells from earlier turns. True if one took the caster's action. */
  private keepGoing(c: Character, party: Character[], stats: Stats, log: Log): boolean {
    let acted = party.some((t) => t.helper === c); // saving a dying ally comes first
    const helping = acted;
    if (c.state & (OUT | C.SWALLOWED | C.DOMINATED)) return false;
    for (let k = 0; k < c.running.length; k++) {
      const r = c.running[k]!;
      const s = SPELLS[r.id]!;
      const again = s.again!;
      if (again.action && (acted || c.casting >= 0 || c.lost)) continue;
      if (s.heal) this.healOne(c, party, r.id, r.slot, stats, log);
      else if (s.control) {
        if (!this.carriesOn(c, r)) {
          if (s.control.maintain) c.running.splice(k--, 1);
          continue;
        }
        if (s.control.maintain) this.mine(c, r.id)!.left = 2;
        else this.grip(c, r.id, r.slot, true);
      } else {
        if (again.auto && (!r.target || r.target.hp <= 0 || (s.holds && !r.target.held))) {
          c.running.splice(k--, 1);
          continue;
        }
        if (!again.auto && !this.spellTarget(s, r.slot)) continue;
        // No need to move an area while an enemy is still in it.
        if (s.stays && !s.stays.ram && !s.burst && this.inside(r.id, c)) continue;
        this.launch(c, r.id, r.slot, stats, log, r);
      }
      stats.spell.uses[r.id]!++;
      if (again.action) acted = true;
      if (--r.uses <= 0) c.running.splice(k--, 1);
    }
    return acted && !helping;
  }

  private finishSpells(party: Character[], stats: Stats, log: Log): void {
    this.sweep();
    const casters = party.filter((c) => c.casting >= 0);
    this.resolveSpells(party, stats, log);
    this.scrolled = false;
    // Their turn ends once the spell has gone off.
    for (const c of casters) this.vanishes(c);
  }
  private resolveSpells(party: Character[], stats: Stats, log: Log): void {
    for (const c of party) {
      const id = c.casting;
      c.casting = -1;
      if (id < 0 || c.hp <= 0) continue;
      const s = SPELLS[id]!;
      if (!this.byScroll(c, s) && !(bookFor(c, s).slots[c.castSlot - 1]! > 0)) continue; // someone else has read the scroll
      if (c.state & C.SLOWED && this.dice.next() < 0.5) continue; // takes effect too late: no slot spent
      // Reading a scroll cannot be spoiled (David: a scroll needs nothing).
      if (c.hurt && !this.byScroll(c, s) && !check(c, "CON", this.dice)) {
        stats.spell.spoiled[id]!++;
        if (log) log(`    ${c.build.name} was hurt this round and loses ${s.name}`);
        continue;
      }
      if (s.use === "weapon" ? !this.armed(c, id).length || (s.arm!.strike && !this.target(c, c.main, true)) : s.use === "summon" ? SUMMONS[s.name]!.corpses && !this.bodies() : s.use === "guard" || c.lifts ? !this.wards(c, id, c.castSlot).length : s.revive ? !party.some((t) => t.dead) : s.cure || s.special === "dispel" || s.special === "calm" ? !this.patient(party, id) : s.control ? !this.controlTarget(c, s, c.castSlot) : s.use === "control" ? !this.worthwhile(c, s) : s.use === "heal" ? !party.some((t) => t.hp < t.maxHp && this.canMend(t)) : !this.spellTarget(s, c.castSlot)) continue;
      this.spend(c, id, c.castSlot, stats);
      if (log) log(`    ${c.build.name} casts ${s.name}${c.castSlot > s.level ? ` with a level ${c.castSlot} slot` : ""}`);
      const run: Running | null = s.again ? { id, slot: c.castSlot, uses: s.again.uses + s.again.upUses * (c.castSlot - s.level), target: null } : null;
      if (run) c.running.push(run);
      if (this.thwarted(s, c.castSlot)) {
        if (run) c.running.pop();
        continue;
      }
      if (s.cure || s.special === "dispel" || s.special === "calm") this.cureOne(c, party, id, stats, log);
      else if (s.use === "guard" || c.lifts) this.protect(c, id, c.castSlot);
      else if (s.use === "weapon") this.bless(c, id, c.castSlot);
      else if (s.use === "summon") {
        c.guarded = true;
        for (const p of this.conjures(c, id, c.castSlot, this.bodies(), stats, log)) party.push(p);
      }
      else if (s.use === "control") this.grip(c, id, c.castSlot, false);
      else if (s.use === "heal") this.healOne(c, party, id, c.castSlot, stats, log);
      else if (!s.slow) this.launch(c, id, c.castSlot, stats, log, null, run);
      if (this.beaten()) return;
    }
  }

  spend(c: Character, id: number, slot: number, stats: Stats): void {
    reveal(c);
    // Casting between fights takes its own body.
    c.stowed = null;
    this.scrolled = this.byScroll(c, SPELLS[id]!);
    if (this.scrolled) this.useUp(id, stats);
    else bookFor(c, SPELLS[id]!).slots[slot - 1]!--;
    stats.spell.casts[id]!++;
    stats.spell.slots[id]! += slot;
    if (slot === SPELLS[id]!.level) stats.spell.castsAtLevel[id]!++;
  }

  /** Whom a cure would help most. */
  private patient(party: Character[], id: number): Character | undefined {
    const s = SPELLS[id]!;
    if (s.special === "dispel") return party.find(hexed);
    if (s.special === "calm") return party.find(afraid);
    if (s.cure!.stone) return party.find((t) => t.stone);
    return party.find((t) => t.hp > 0 && t.state & C.PARALYZED) ?? party.find((t) => t.hp > 0 && t.state & C.BLINDED && !(t.state & C.SWALLOWED));
  }
  /** Lesser Restoration: paralysis or blindness. Greater Restoration: stone, or a lost mind. */
  cureOne(c: Character, party: Character[], id: number, stats: Stats, log: Log): void {
    const t = this.patient(party, id);
    if (!t) return;
    const s = SPELLS[id]!;
    stats.spell.cured[id]!++;
    if (s.special === "dispel") {
      const ends = (level: number) => level <= Math.max(3, c.castSlot) || this.dice.d(20) < c.scores[castingStat(c, s)] - c.weak - level;
      cure(t, (a) => a.src >= ABILITIES.length && !(a.state & C.GONE) && ends(spellLevel(a.src)));
      if (log) log(`    ${c.build.name} dispels the magic on ${t.build.name}`);
      return;
    }
    if (s.special === "calm") {
      // Each humanoid the caster chooses.
      for (const x of party) if (x.state) cure(x, (a) => (a.state & TERRORS) !== 0);
      if (log) log(`    ${c.build.name} calms the party`);
      return;
    }
    if (!this.scrolled) this.gold -= s.cure!.gold;
    if (s.cure!.stone) {
      t.stone = false;
      wake(t, Math.max(1, t.stoneHp));
    } else {
      const k = t.state & C.PARALYZED ? C.PARALYZED : C.BLINDED;
      cure(t, (a) => (a.state & k) !== 0);
    }
    if (log) log(`    ${c.build.name} restores ${t.build.name}`);
  }

  /** One use of a healing spell, in a fight or between fights. */
  healOne(c: Character, party: Character[], id: number, slot: number, stats: Stats, log: Log): void {
    const s = SPELLS[id]!;
    const dice = this.dice;
    const above = slot - s.level;
    if (s.revive) {
      const t = party.find((x) => x.dead)!;
      if (!this.scrolled) this.gold -= s.revive.gold;
      t.dead = false;
      wake(t, s.revive.full ? t.maxHp : 1);
      stats.spell.revived[id]!++;
      stats.revived++;
      if (log) log(`    ${t.build.name} returns to life with ${t.hp} hp`);
      return;
    }
    const h = s.heal!;
    let amount = 0;
    const sickle = !s.item && (c.main.item?.gear.caster || c.melee?.item?.gear.caster || c.worn.spare?.gear.caster);
    const roll = (t: Character) => (t.wards & W.HOPE ? (h.n + h.up * above) * h.s : dice.roll(h.n + h.up * above, h.s)) + h.flat + h.upFlat * above + (sickle ? dice.d(6) : 0);
    if (s.name === "Life Transference") {
      // The caster takes half of what the target regains.
      const cost = dice.roll(4 + above, 8);
      c.hp = Math.max(1, c.hp - cost);
      amount = 2 * cost;
    }
    let worst: Character | null = null;
    if (!h.all) {
      for (const t of party) if (this.canMend(t) && !t.shape && t.hp < t.maxHp && !(amount && t === c) && (!worst || t.hp / t.maxHp < worst.hp / worst.maxHp)) worst = t;
      if (!worst) return;
    }
    for (const t of party) {
      if (!this.canMend(t) || t.hp >= t.maxHp || (worst && t !== worst)) continue;
      const n = Math.min(t.maxHp - t.hp, h.full ? t.maxHp : amount || roll(t));
      stats.spell.healed[id]! += n;
      if (t.hp <= 0) wake(t, n);
      else t.hp += n;
      this.regained++;
      if (log) log(`    ${s.name}: ${t.build.name} regains ${n}, ${t.hp} hp`);
    }
  }

  /** The harm a spell does, when cast or when used again on a later turn. */
  private launch(c: Character, id: number, slot: number, stats: Stats, log: Log, again: Running | null, started: Running | null = null): void {
    const s = SPELLS[id]!;
    const above = slot - s.level;
    if (s.attack === "melee") c.closed = true;
    if (again && s.again!.auto) {
      this.harm(c, again.target!, id, s.again!.parts ?? s.parts, s.again!.parts ? 0 : above, 1, false, stats, log);
      return;
    }
    // The caster moves the area, so whoever was in it is out of it.
    if (again && s.stays && !s.burst)
      for (let i = 0; i < this.n; i++) {
        const f = this.foes[i]!;
        const k = f.lasting.findIndex((l) => l.id === id && l.by === c && l.until === "leave");
        if (k >= 0) f.lasting.splice(k, 1);
      }
    for (let ray = 0; ray < Math.max(1, s.rays + s.upRays * above); ray++) {
      const main = this.spellTarget(s, slot);
      if (!main) return;
      // Extra meteors come from more volleys, not from more in each volley.
      let targets = [main];
      if (s.picks > 1) {
        for (let next = this.spellTarget(s, slot, targets); next && targets.length < s.picks + Math.floor(s.upPicks * above) && this.near(next, main); next = this.spellTarget(s, slot, targets)) targets.push(next);
      } else if (s.area && !(again && s.burst)) {
        targets = this.caught(main, (f) => this.near(f, main));
      }
      for (const f of targets) {
        if (s.burst) {
          if (f === main) this.shoot(c, f, s, id, above, stats, log);
          if (again || f.hp <= 0 || !affects(s, slot, f)) continue;
          if (s.stays) f.lasting.push({ by: c, id, above, parts: s.stays.parts, until: "leave" });
          else if (!this.saves(c, f, s, s.burst.save)) this.harm(c, f, id, s.burst.parts, above, 1, false, stats, log);
        } else if (s.attack) {
          if (this.shoot(c, f, s, id, above, stats, log) && started && s.again?.auto) started.target = f;
        } else this.afflict(c, f, s, id, slot, stats, log, started, again !== null);
      }
    }
  }

  /** A spell attack roll. Returns true on a hit. */
  private shoot(c: Character, f: Foe, s: Spell, id: number, above: number, stats: Stats, log: Log): boolean {
    let r = this.dice.d(20);
    this.breakDuel(c, f);
    if (this.allured(c, f)) return false;
    const guard = this.guard(f, s.attack === "ranged");
    const edge = (guard > 0 ? 1 : 0) - ((s.attack === "ranged" && c.crowded) || guard < 0 || c.state & SHAKY ? 1 : 0);
    if (edge) r = edge > 0 ? Math.max(r, this.dice.d(20)) : Math.min(r, this.dice.d(20));
    if (r === 1 && c.lucky) r = this.dice.d(20);
    const spellAttack = s.item ? (s.item.attack === "own" ? ownAttack(c) : s.item.attack) : bookFor(c, s).spellAttack || ownAttack(c); // a Thief reading a scroll has only its own
    const crit = r === 20 || (r > 1 && this.atMercy(f, s.attack === "ranged") && r + spellAttack - c.weak >= this.acOf(f));
    if (!crit && (r === 1 || r + spellAttack - c.weak - (c.state & C.BANED ? this.dice.d(4) : 0) + (c.wards ? this.uplift(c) : 0) < this.acOf(f))) {
      if (log) log(`    ${s.name} misses ${f.label} (rolled ${r})`);
      if (s.half) this.harm(c, f, id, s.parts, above, 0.5, false, stats, log);
      return false;
    }
    if (this.duped(f, r + spellAttack - c.weak, r) || (!crit && this.wardsOff(f, r + spellAttack - c.weak))) return false;
    const dealt = this.harm(c, f, id, s.parts, above, 1, crit, stats, log);
    if (s.after && f.hp > 0) f.lasting.push({ by: c, id, above, parts: s.after.parts, until: "once" });
    if (s.special === "drain") {
      const n = this.canMend(c) ? Math.min(c.maxHp - c.hp, dealt >> 1) : 0;
      c.hp += n;
      if (n > 0) this.regained++;
      stats.spell.healed[id]! += n;
    }
    return true;
  }

  /** Everything that is not an attack roll: saves, automatic damage and the odd ones. */
  private afflict(c: Character, f: Foe, s: Spell, id: number, slot: number, stats: Stats, log: Log, started: Running | null, again: boolean): void {
    const above = slot - s.level;
    if (!affects(s, slot, f) || (s.name === "Magic Missile" && (f.shieldUp > 0 || this.wardsOff(f, -Infinity)))) {
      if (log) log(`    ${f.label} is not affected`);
      return;
    }
    if (s.special === "kill") {
      if (f.hp <= 100) this.wound(c, f, id, f.hp, stats, log);
      return;
    }
    if (s.special === "prismatic") {
      this.prismatic(c, f, s, id, stats, log, 8);
      return;
    }
    if (s.stays) {
      if (!f.lasting.some((l) => l.id === id && l.until === "leave")) f.lasting.push({ by: c, id, above, parts: s.stays.parts, until: "leave" });
      if (!s.stays.now && !(s.stays.ram && again)) {
        if (log) log(`    ${f.label} is caught in it`);
        return;
      }
    }
    const saved = s.save !== null && this.saves(c, f, s, s.save);
    if (log && s.save) log(`    ${f.label} ${saved ? "saves" : "fails its save"}`);
    const share = saved && f.kit.reflects && this.margin >= 5 && !s.area && s.picks <= 1 ? 0 : shareTaken(f, s, saved);
    if (share > 0 && s.parts.length) this.harm(c, f, id, s.parts, above, share, false, stats, log, s.special === "spare" ? 1 : 0);
    if (saved && f.kit.reflects && this.margin >= 5 && !s.area && s.picks <= 1) this.rebound(c, f, s, above, stats);
    if (f.hp <= 0) return;
    if (s.after && !saved) f.lasting.push({ by: c, id, above, parts: s.after.parts, until: "once" });
    if (saved) return;
    if (s.lasts && !f.lasting.some((l) => l.id === id)) f.lasting.push({ by: c, id, above, parts: s.lasts.parts, until: s.lasts.until });
    if (s.holds && f.def.holdable) {
      this.bind(c, f, id, MINUTE);
      if (started) started.target = f;
    }
  }

  /** Prismatic Spray: a random ray for each creature. */
  private prismatic(c: Character, f: Foe, s: Spell, id: number, stats: Stats, log: Log, sides: number): void {
    const ray = this.dice.d(sides);
    if (ray === 8) {
      this.prismatic(c, f, s, id, stats, log, 7);
      if (f.hp > 0) this.prismatic(c, f, s, id, stats, log, 7);
      return;
    }
    const saved = this.saves(c, f, s, "blast");
    if (ray <= 5) {
      const type = (["fire", "acid", "lightning", "poison", "cold"] as const)[ray - 1]!;
      this.harm(c, f, id, [{ n: 10, s: 6, flat: 0, type, up: 0, per: 1 }], 0, saved ? (f.def.magic.avoids ? 0 : 0.5) : f.def.magic.avoids ? 0.5 : 1, false, stats, log);
    } else if (!saved && !this.saves(c, f, s, ray === 6 ? "petri" : "spell")) {
      if (log) log(`    ${f.label} is ${ray === 6 ? "turned to stone" : "sent to another plane"}`);
      this.wound(c, f, id, f.hp, stats, log);
    }
  }

  private saves(c: Character, f: Foe, s: Spell, kind: SaveKind | "item", extra = 0): boolean {
    if (kind === "blast" && f.state & FLACCID) {
      this.margin = -20;
      return false;
    }
    let r = this.dice.d(20);
    const down = s.weakTo.includes(f.def.type) || (kind === "blast" && (f.held || f.state & (F.RESTRAINED | F.DANCING))) || (kind !== "death" && f.state & F.PAINED);
    const up = s.control && (s.control.wary || (f.def.steady.length > 0 && s.control.tags.some((t) => f.def.steady.includes(t))));
    if (!down !== !up) r = down ? Math.min(r, this.dice.d(20)) : Math.max(r, this.dice.d(20));
    const n = r + extra - (f.state & F.BANED ? this.dice.d(4) : 0) + (s.item || this.scrolled ? 0 : bookFor(c, s).potency) + (f.def.magic.bonus ?? 0) + (this.n > 1 || f.kit.leads ? this.boost(f, true) : 0) - (kind === "blast" && f.slowed > 0 ? 2 : 0) - (this.prayer > 0 ? 1 : 0) + (f.blessed > 0 ? this.dice.d(4) : 0) + (this.chant > 0 ? 1 : 0);
    this.margin = n - f.def.saves[kind];
    if (this.margin < 0 && this.bend(f)) return this.saves(c, f, s, kind, extra);
    return this.margin >= 0;
  }
  /** By how much the last monster save succeeded. */
  private margin = 0;
  /** A death knight turns a spell back on its caster. */
  private rebound(c: Character, f: Foe, s: Spell, above: number, stats: Stats): void {
    const src = f.kit.owner.reflects!;
    stats.trick.uses[src]!++;
    if (this.L) this.L(`    ${f.label} turns ${s.name} back on ${c.build.name}`);
    const share = save(c, s.save!, s.item || this.scrolled ? 0 : -bookFor(c, s).potency, {}, this.dice) < 0 ? 1 : s.half ? 0.5 : 0;
    let dmg = 0;
    for (const p of s.parts) dmg += Math.floor(rollPart(this.dice, p, above, false) * share);
    this.injure(f, c, dmg, src, s.name);
  }

  /** Rolls spell damage and applies resistances. Returns the damage dealt. floor: Harm leaves 1 hit point. */
  private harm(c: Character, f: Foe, id: number, parts: Part[], above: number, share: number, crit: boolean, stats: Stats, log: Log, floor = 0): number {
    let total = 0;
    let kind: Damage = "force";
    for (const p of parts) {
      const rolled = Math.floor(rollPart(this.dice, p, above, crit) * share);
      const absorbs = p.type === "best" ? undefined : f.def.magic.absorbs?.[p.type];
      if (absorbs) {
        const n = Math.min(f.def.hp - f.hp, absorbs === "all" ? rolled : this.dice.roll(4, 6));
        f.hp += n;
        if (log) log(`    ${f.label} absorbs it and regains ${n}`);
      } else {
        const bane = f.state & F.LAID_OPEN ? f.grips.find((g) => g.type === p.type || (g.type && p.type === "best")) : undefined;
        const share = multiplier(f, p.type);
        // Elemental Bane: no resistance, and 2d6 more.
        const n = bane ? Math.floor(share ? (rolled + this.dice.roll(2, 6)) * Math.max(1, share) : 0) : Math.floor(rolled * share);
        if (n > 0) kind = p.type === "best" ? bestType(f) : p.type;
        total += n;
        // Lightning slows an iron golem without hurting it.
        if (p.type !== "best" && f.def.takes[p.type] === 0 && f.kit.slowed?.by.includes(p.type)) f.slowed = this.dice.roll(f.kit.slowed.rounds[0], f.kit.slowed.rounds[1]);
      }
    }
    if (floor && total >= f.hp) total = f.hp - floor;
    this.wound(c, f, id, total, stats, log, kind);
    if (f.kit.splits && kind === "lightning" && total > 0 && f.hp > 0) this.split(f);
    return total;
  }

  private wound(c: Character, f: Foe, id: number, dmg: number, stats: Stats, log: Log, kind: Damage = "force"): void {
    if (dmg <= 0 || f.hp <= 0) return;
    const dealt = this.hitFoe(c, f, dmg, kind, false);
    stats.build.damage[c.buildId]! += dealt;
    stats.spell.damage[id]! += dealt;
    stats.spell.enemies[id]!++;
    if (f.hp <= 0) stats.spell.kills[id]!++;
    if (log) log(`    ${SPELLS[id]!.name}: ${dmg} to ${f.label}${f.hp <= 0 ? ", killing it" : `, ${f.hp} hp left`}`);
  }

  /** A monster held by a spell, or burning and clever enough to know it, spends its action on that. */
  protected struggle(f: Foe, log: Log): boolean {
    if (f.held) {
      // Restrained: disadvantage on the check.
      if (f.heldBy >= 0) this.S.spell.turns[f.heldBy]!++;
      const free = f.held === "ACTION" || Math.max(this.dice.d(20), this.dice.d(20)) < (f.held === "STR" ? f.def.str : Math.max(f.def.str, f.def.dex));
      if (free) f.held = null;
      if (log) log(`    ${f.label} struggles${free ? " free" : ", still held"}`);
      return true;
    }
    if (f.def.int >= 6 && f.lasting.some((l) => l.until === "action")) {
      if (log) log(`    ${f.label} spends its action putting a stop to the damage`);
      return true;
    }
    return false;
  }

  /** Whether anyone is still in an area this caster keeps in place. No caster: in any area of this spell. */
  /** Average damage of a spell to one enemy, or below 0 if none. */
  private spellValue(s: Spell, slot: number, f: Foe): number {
    if (f.doomed || !affects(s, slot, f)) return -1;
    if (s.special === "kill") return f.hp <= 100 ? f.hp : -1;
    if (s.special === "prismatic") return 35;
    let t = 0;
    const parts = s.parts.length ? s.parts : (s.lasts?.parts ?? []);
    for (const p of parts) t += averagePart(p, slot - s.level) * multiplier(f, p.type);
    return t > 0 ? t * Math.max(1, s.rays) : -1;
  }
  private inside(id: number, c: Character | null): boolean {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && f.lasting.some((l) => l.id === id && l.until === "leave" && (!c || l.by === c))) return true;
    }
    return false;
  }

  /** Areas that stay in place, at the start or the end of a monster's turn. It may walk out before the end. */
  protected inArea(f: Foe, when: "start" | "end", stats: Stats, log: Log): void {
    for (let k = 0; k < f.lasting.length && f.hp > 0; k++) {
      const l = f.lasting[k]!;
      if (l.until !== "leave") continue;
      const s = SPELLS[l.id]!;
      const area = s.stays!;
      if (when === "end" && !f.held && this.dice.next() < SETTINGS.leavesArea) {
        if (log) log(`    ${f.label} leaves the area of ${s.name}`);
        // Acid Storm goes on burning whoever it coated: once before it can be washed off.
        if (l.coated) f.lasting[k] = { by: l.by, id: l.id, above: 0, parts: s.lasts!.parts, until: "action" };
        else f.lasting.splice(k--, 1);
        continue;
      }
      if (when !== area.when) continue;
      if (s.control && !s.control.state && !s.holds) continue; // Silence
      if (s.control && f.held) continue;
      if (s.control) stats.spell.tries[l.id]!++;
      // Already held (Black Tentacles): the damage comes without another save.
      const saved = !f.held && area.save !== null && this.saves(l.by, f, s, area.save);
      if (log && area.save && !f.held) log(`    ${f.label} ${saved ? "saves" : "fails its save"}`);
      const share = shareTaken(f, s, saved);
      l.round = (l.round ?? 0) + 1;
      if (share > 0) {
        const parts = area.grows ? [{ ...l.parts[0]!, n: 2 * Math.min(4, l.round) }] : l.parts;
        this.harm(l.by, f, l.id, parts, l.above, share, false, stats, log);
      }
      if (saved || f.hp <= 0) continue;
      if (s.control) {
        this.seize(l.by, f, l.id, false);
        continue;
      }
      if (s.lasts) l.coated = true;
      if (s.holds && f.def.holdable) this.bind(l.by, f, l.id, MINUTE);
    }
  }

  /** Spell damage at the end of a monster's turn. */
  protected linger(f: Foe, busy: boolean, stats: Stats, log: Log): void {
    this.inArea(f, "end", stats, log);
    for (let k = 0; k < f.lasting.length && f.hp > 0; k++) {
      const l = f.lasting[k]!;
      if (l.until === "leave") continue;
      if (l.bound && !f.held) {
        f.lasting.splice(k--, 1);
        continue;
      }
      const s = SPELLS[l.id]!;
      const over = l.until === "action" ? busy : l.until === "save" ? this.saves(l.by, f, s, s.save!) : false;
      if (!over) this.harm(l.by, f, l.id, l.parts, l.above, 1, false, stats, log);
      if (over || l.until === "once") f.lasting.splice(k--, 1);
    }
  }

  /** The wisest standing character who is free tends each dying ally. */
  private assignHelpers(party: Character[], style: Style): void {
    for (const t of party) t.helper = null;
    for (const t of party) {
      if (!t.dying || t.state & C.SWALLOWED || t.failures < style.tendAtFailures || party.some((c) => c.casting >= 0 && SPELLS[c.casting]!.heal)) continue;
      let best: Character | null = null;
      for (const c of party) if (c.hp > 0 && !c.pet && c.casting < 0 && !c.lost && !(c.state & C.SWALLOWED) && (!best || c.scores.WIS > best.scores.WIS) && !party.some((o) => o.helper === c)) best = c;
      t.helper = best;
    }
  }

  /** Saving a fallen ally comes before attacking. Paladins wake them with Lay on Hands; others try to stabilise them. */
  private help(c: Character, party: Character[], log: Log): boolean {
    for (const t of party) {
      if (!t.dying || t.state & C.SWALLOWED || !this.canMend(t) && t.helper !== c) continue;
      if (c.state & C.SWALLOWED) return false;
      if (c.layOnHands > 0 && this.canMend(t)) {
        const heal = Math.min(c.layOnHands, Math.ceil(t.maxHp / 2));
        c.layOnHands -= heal;
        wake(t, heal);
        if (log) log(`    ${c.build.name} lays hands on ${t.build.name}: ${heal} hp`);
        return true;
      }
      if (t.helper === c) {
        // An ability check: roll under the Wisdom score.
        const ok = check(c, "WIS", this.dice);
        if (ok) t.dying = false;
        if (log) log(`    ${c.build.name} tries to stabilise ${t.build.name}: ${ok ? "success" : "failure"}`);
        return true;
      }
    }
    // 5 points of Lay on Hands neutralise a poison: worth a turn when it has taken someone out.
    if (c.layOnHands >= 5) for (const t of party) {
      if (t.hp <= 0 || t === c || !t.ails.some((a) => a.tag === "poison" && a.state & OUT)) continue;
      c.layOnHands -= 5;
      cure(t, (a) => a.tag === "poison");
      if (log) log(`    ${c.build.name} draws the poison out of ${t.build.name}`);
      return true;
    }
    return false;
  }

  /** The dying character's own check at the start of its turn. */
  stabilise(c: Character, stats: Stats, log: Log): void {
    const r = c.wards & W.HOPE ? Math.max(this.dice.d(20), this.dice.d(20)) : this.dice.d(20);
    if (r === 20) wake(c, 1);
    else if (r - c.weak >= 10) c.successes++;
    else this.fail(c, r === 1 ? 2 : 1, stats, null, log);
    if (c.dying && c.successes >= 3) c.dying = false;
    if (log && !c.dead) log(`    ${c.build.name} is dying: rolled ${r} (${r === 20 ? "back up with 1 hp" : c.dying ? `${c.successes} successes, ${c.failures} failures` : "stable"})`);
  }

  /**
   * After a fight the party survived: allies tend the dying each round until they are stable, awake or dead.
   * Returns true if anyone is stable but unconscious.
   */
  aftermath(party: Character[], stats: Stats, log: Log): boolean {
    let out = false;
    for (const c of party) clear(c);
    for (const c of party) {
      while (c.dying) {
        for (const h of party) if (h.hp > 0 && c.dying && this.dice.d(20) < h.scores.WIS - h.weak) c.dying = false;
        if (c.dying) this.stabilise(c, stats, log);
      }
      if (!c.dead && !c.stone && c.hp <= 0) out = true;
    }
    return out;
  }
}

const NOTHING: readonly Thing[] = [];
/** Protection that can go on one creature alone. */
const SINGLE: number[] = [W.BLUR, W.IMAGES, W.HASTE, W.UNSEEN, W.FAITH, W.STONE, W.FIRE, W.HOLY];
/** The knockdown at the end of a charge. */
const FELLED: Effect = { save: "STR", ail: { state: C.PRONE } };
const MINUTE = 10;
const HOUR = 600;
const NONE: Boon[] = [];
const ABSORB = spellByName.get("Absorb Elements")!;
const GUISE = spellByName.get("Tasha's Otherworldly Guise")!;
/** Rounds a weapon spell is expected to go on helping after the one it is cast in. */
const LATER_ROUNDS = 2;
const BURNING: Part[] = [{ n: 1, s: 6, flat: 0, type: "fire", up: 0, per: 1 }];
const VINES: Part[] = [{ n: 1, s: 6, flat: 0, type: "piercing", up: 1, per: 1 }];
const TEN_MINUTES = 100;
const COUNTER = spellByName.get("Counterspell")!;
const TERRORS = C.FRIGHTENED | C.FLEEING | C.CHARMED | C.SONG;
const HEXED = OUT | C.STALLED | C.CURSED | C.CONFUSED | C.DOMINATED | C.SLOWED | C.BLINDED;
const spellLevel = (src: number) => levelOf(LISTED[src - ABILITIES.length]?.name ?? HEX_NAMES[src - ABILITIES.length - LISTED.length]!);
/** Under a monster's spell that Dispel Magic could end. The banished are out of reach. */
const hexed = (c: Character) => c.hp > 0 && !(c.state & (C.GONE | C.SWALLOWED)) && c.ails.some((a) => a.src >= ABILITIES.length && (a.state & HEXED) !== 0);
const afraid = (c: Character) => c.hp > 0 && !(c.state & (C.GONE | C.SWALLOWED)) && (c.state & TERRORS) !== 0;
/** The score for a check to end or counter a spell. */
const castingStat = (c: Character, s: Spell) => { const cls = bookFor(c, s).castAs; return cls === "Wizard" ? "INT" : cls === "Bard" ? "CHA" : "WIS"; };
/** The slot for a Counterspell: the lowest that is sure to work, or else the lowest there is. */
function counterSlot(slots: number[], level: number): number {
  let any = 0;
  for (let l = 3; l <= slots.length; l++) if (slots[l - 1]! > 0) {
    if (l >= level || level <= 3) return l;
    any ||= l;
  }
  return any;
}

const WHY = ["the enemy is too strong", "someone is dead", "too many hit points are gone", "someone is down and the enemy has the numbers", "nobody can hurt what is left"];
/** Free to go and able to help someone along. */
const walks = (c: Character) => !c.pet && !c.dead && !c.stone && c.hp > 0 && !(c.state & (PINNED | LIMP | C.TRANCE | C.SONG | C.FLEEING));
/** Alive and free to be moved, but going nowhere alone. Whoever is fleeing in terror gets away without help. */
const needsCarrying = (c: Character) => !c.pet && !c.dead && !c.stone && !(c.state & (PINNED | C.FLEEING)) && !walks(c);
/** How many magic items a character has on. */
export const magicOn = (c: Character) => Object.values(c.worn).filter(Boolean).length;

/** The slot to use: the highest left, or the lowest that works. 0 when there is none. */
export function slotFor(c: Character, s: Spell, high: boolean): number {
  if (c.reads.includes(s)) return s.level;
  const { slots } = bookFor(c, s);
  const grows = high && (s.upRays > 0 || s.upPicks > 0 || !!s.control?.pool || s.parts.some((p) => p.up > 0) || !!s.heal?.up || !!s.heal?.upFlat || !!s.again?.upUses || !!s.burst || !!s.lasts?.parts.some((p) => p.up > 0));
  if (grows) {
    for (let l = slots.length; l >= s.level; l--) if (slots[l - 1]! > 0) {
      // A spell that grows only every second level goes from the lowest slot that does as much.
      if (s.upPicks > 0 && s.upPicks < 1) for (let k = s.level; k < l; k++) if (slots[k - 1]! > 0 && Math.floor(s.upPicks * (k - s.level)) === Math.floor(s.upPicks * (l - s.level))) return k;
      return l;
    }
  } else for (let l = s.level; l <= slots.length; l++) if (slots[l - 1]! > 0) return l;
  return c.copies.includes(s) ? s.level : 0;
}

/** Levitate: for an enemy, or for one of the party. */
const raises = (s: Spell): boolean => s.control !== null && s.shelter !== null;
/** Protection against something in particular, which a scout can see coming. */
const ANSWERS = new Set(["Protection from Evil and Good", "Protection from Poison", "Intellect Fortress", "Protection from Energy", "Primordial Ward", "Protection from Normal Missiles", "Aura of Purity", "Freedom of Movement", "Circle of Power", "Dispel Evil and Good", "Fly", "Levitate"]);
/** How many of the others an area takes in, on average. */
const alsoHit = (others: number) => (others > 0 ? 1 + SETTINGS.areaHits * (others - 1) : 0);

/** The share of spell damage taken. Avoidance turns half into none, and full into half. */
function shareTaken(f: Foe, s: Spell, saved: boolean): number {
  const avoids = f.def.magic.avoids && s.half;
  if (saved) return s.half && !avoids ? 0.5 : 0;
  return avoids ? 0.5 : 1;
}

function affects(s: Spell, slot: number, f: Foe): boolean {
  const m = f.def.magic;
  if (f.globe > 0 && s.level <= GLOBE_STOPS) return false;
  if (m.immuneTo !== undefined && !s.item?.breath && slot <= m.immuneTo && m.except !== s.name) return false;
  // Heat Metal needs metal to heat: only humanoids are taken to carry it.
  return !s.noEffect.includes(f.def.type) && f.def.int >= s.minInt && (s.name !== "Heat Metal" || f.def.type === "Humanoid");
}

const CHOICE = ["acid", "cold", "fire", "lightning", "poison"] as const;
/** How much of this damage an enemy takes. "best" is the caster's pick of five types. */
function multiplier(f: Foe, type: Part["type"]): number {
  if (type !== "best") return f.def.magic.absorbs?.[type] ? 0 : (f.def.takes[type] ?? 1);
  let best = 0;
  for (const t of CHOICE) if (!f.def.magic.absorbs?.[t]) best = Math.max(best, f.def.takes[t] ?? 1);
  return best;
}

function wake(c: Character, hp: number): void {
  c.hp = hp;
  c.dying = false;
  c.successes = c.failures = 0;
}

/** The type a caster picks from five: the one that hurts most. */
function bestType(f: Foe): Damage {
  let best: Damage = "fire";
  let top = -1;
  for (const t of CHOICE) {
    const m = f.def.magic.absorbs?.[t] ? 0 : (f.def.takes[t] ?? 1) + (t === "fire" ? 0.1 : 0);
    if (m > top) {
      top = m;
      best = t;
    }
  }
  return best;
}
