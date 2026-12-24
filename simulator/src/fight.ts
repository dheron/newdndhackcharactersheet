// One fight, by the Combat chapter of Player's Handbook v3: side initiative, surprise, attacks, criticals, dying.
// Positions are a front line and a back line. Monster abilities come later.
import type { Character, Running, Weapon } from "./character";
import type { Monster, Option } from "./monsters";
import type { Dice } from "./rng";
import { SETTINGS, type Style } from "./settings";
import { SPELLS, averagePart, rollPart, type Part, type SaveKind, type Spell } from "./spells";
import type { Stats } from "./stats";

export type Outcome = "won" | "lost" | "fled";
export type Log = ((line: string) => void) | null;

/** A monster in the current fight. These are reused from fight to fight. */
export class Foe {
  def!: Monster;
  hp = 0;
  back = false;
  used = false;
  label = "";
  /** The character this monster is set on, the last one to hurt it, and one it dropped and means to finish. */
  mark: Character | null = null;
  hurtBy: Character | null = null;
  prey: Character | null = null;
  /** Must spend its actions getting free of a spell. */
  held: Spell["holds"] = null;
  lasting: Lasting[] = [];
}
/** Spell damage still to come. once: at the end of its next turn. Otherwise as the spell says. */
interface Lasting { by: Character; id: number; above: number; parts: Part[]; until: "once" | "save" | "action" | "never" | "leave"; round?: number; coated?: boolean }

/** 0 anyone, 1 the front line, 2 the back line. */
type Row = 0 | 1 | 2;
const inRow = (c: Character, row: Row) => row === 0 || c.front === (row === 1);
const nameOf = (c: Character) => `${c.build.name} (${c.race.name}, level ${c.level})`;

export class Fight {
  readonly foes = Array.from({ length: 8 }, () => new Foe());
  n = 0;
  rounds = 0;
  downs = 0;
  deaths = 0;
  /** The party is surprised, or the monsters are. */
  surprised = false;
  ambush = false;
  /** Gold for spells that use up diamonds; the campaign sets it and reads it back. */
  gold = 0;
  /** This is the party's first turn against surprised monsters, so Backstab works. */
  private unaware = false;

  constructor(readonly dice: Dice, readonly retreats = true) {}

  /** Runs the fight until one side is beaten or the party gets away. */
  run(party: Character[], monsters: Monster[], style: Style, stats: Stats, log: Log): Outcome {
    const dice = this.dice;
    this.n = monsters.length;
    this.rounds = this.downs = this.deaths = 0;
    let shooters = Math.floor(monsters.length / 2);
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      f.def = monsters[i]!;
      f.hp = f.def.hp;
      f.used = false;
      f.mark = f.hurtBy = f.prey = null;
      f.held = null;
      f.lasting.length = 0;
      // Up to half the group shoots from the back, if shooting is at least as good for it.
      const shoot = f.def.ranged && (!f.def.melee || f.def.ranged.average >= f.def.melee.average);
      f.back = !!shoot && shooters > 0 && i > 0;
      if (f.back) shooters--;
      if (log) f.label = `${f.def.name} ${i + 1}`;
    }
    for (const c of party) {
      c.dying = false;
      c.reckless = c.hurt = c.crowded = false;
      c.casting = -1;
      c.running.length = 0;
      c.startHp = c.hp;
      stats.build.fights[c.buildId]!++;
    }
    const luck = dice.d(SETTINGS.surpriseDie);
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
    while (this.rounds < SETTINGS.maxRounds) {
      this.rounds++;
      if (log) log(`  Round ${this.rounds}`);
      const held = this.surprised && this.rounds === 1;
      const frozen = this.ambush && this.rounds === 1;
      if (partyFirst) {
        if (!held) {
          const r = this.partySide(party, style, stats, log);
          if (r) return r;
        }
        if (!frozen && this.monsterTurn(party, stats, log)) return "lost";
      } else {
        if (!frozen && this.monsterTurn(party, stats, log)) return "lost";
        if (this.beaten()) return "won";
        const r = held ? null : this.partySide(party, style, stats, log);
        if (r) return r;
      }
      if (this.beaten()) return "won";
      // Spells take effect once everyone who is not casting has acted (Casting Spells in Combat).
      this.resolveSpells(party, stats, log);
      if (this.beaten()) return "won";
      for (const c of party) c.hurt = false;
    }
    return "won";
  }

  private beaten(): boolean {
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0) return false;
    return true;
  }

  private partySide(party: Character[], style: Style, stats: Stats, log: Log): Outcome | null {
    // The party Disengages, so leaving provokes no opportunity attacks (David). Each standing character
    // can carry one of the fallen, so the party cannot leave while more are down than standing.
    if (this.retreats && this.wantsOut(party) && canCarry(party)) {
      if (log) log("    The party disengages and runs");
      return "fled";
    }
    this.announce(party, style, log);
    const won = this.partyTurn(party, style, stats, log);
    this.unaware = false;
    return won ? "won" : null;
  }

  /** Below half of the party's total hit points, or someone is dead. Someone down is not a reason to leave (David). */
  private wantsOut(party: Character[]): boolean {
    let hp = 0;
    let max = 0;
    const revive = party.some((c) => c.dead) && party.some((c) => c.hp > 0 && this.healChoices(c, true).length > 0);
    for (const c of party) {
      if (c.dead && !revive) return true;
      hp += c.hp;
      max += c.maxHp;
    }
    return hp < max * SETTINGS.retreatBelow;
  }

  private standingFoes(back: boolean): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && this.foes[i]!.back === back) n++;
    return n;
  }

  /** An enemy in reach that a normal hit will kill, the most dangerous first; otherwise the most dangerous (David). */
  private target(c: Character, w: Weapon, anyRow: boolean): Foe | null {
    const times = this.unaware ? c.backstab : 1;
    return this.best(anyRow, (f) => (w.average + (c.favoured === f.def.type ? 4 : 0)) * times);
  }

  /** average: the damage a normal hit does to this enemy; below 0 means it is no use against it. */
  private best(anyRow: boolean, average: (f: Foe) => number): Foe | null {
    let best: Foe | null = null;
    let bestKill = false;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || (f.back && !anyRow)) continue;
      const a = average(f);
      if (a < 0) continue;
      const kill = a >= f.hp;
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
    let frontStanding = 0;
    for (const c of party) if (c.front && c.hp > 0) frontStanding++;
    // Monsters that got past the front line stand next to the back line.
    let past = Math.max(0, this.standingFoes(false) - frontStanding * SETTINGS.heldByEachFront);
    let charging = 0;
    for (const c of party) {
      if (c.dead) continue;
      if (c.dying) {
        this.stabilise(c, stats, log);
        if (c.hp <= 0) continue;
      }
      if (c.hp <= 0) continue;
      const engaged = !c.front && past > 0;
      if (engaged) past--;
      c.crowded = engaged || (c.front && this.standingFoes(false) > 0);
      // Spells already running strike again, some of them for free.
      const spent = this.keepGoing(c, party, stats, log);
      if (this.beaten()) return true;
      if (spent || c.casting >= 0) {
        c.reckless = false;
        continue;
      }
      if (this.help(c, party, log)) continue;
      c.reckless = c.barbarian && c.hp > c.maxHp * style.recklessAbove;
      let weapon: Weapon = c.main;
      if (engaged && c.melee && c.main.ranged) weapon = c.melee;
      const swings = weapon.loading ? 1 : c.attacks;
      const free = weapon.ranged || charging++ >= this.standingFoes(false) * SETTINGS.heldByEachFront;
      let left = swings;
      let off = c.off !== null;
      while (left > 0 || off) {
        const w = left > 0 ? weapon : c.off!;
        const f = this.target(c, w, free) ?? this.target(c, w, true);
        if (!f) return true;
        if (left > 0) left--;
        else off = false;
        this.strike(c, f, w, engaged && w.ranged, stats, log);
        // Cleave: killing an enemy of the listed DL or less gives another attack.
        if (f.hp <= 0 && f.def.dl <= c.cleaveDl) left++;
      }
    }
    return this.standingFoes(false) + this.standingFoes(true) === 0;
  }

  private strike(c: Character, f: Foe, w: Weapon, hampered: boolean, stats: Stats, log: Log): void {
    const dice = this.dice;
    const edge = (c.reckless ? 1 : 0) - (hampered || w.heavyPenalty ? 1 : 0);
    let r = dice.d(20);
    if (edge !== 0) {
      const s = dice.d(20);
      r = edge > 0 ? Math.max(r, s) : Math.min(r, s);
    }
    if (r === 1 && c.lucky) r = dice.d(20);
    const fav = c.favoured === f.def.type ? 4 : 0;
    const crit = r === 20;
    if (!crit && (r === 1 || r + w.hit + fav - c.weak < f.def.ac)) {
      if (log) log(`    ${c.build.name} misses ${f.label} (${w.name}, rolled ${r})`);
      return;
    }
    let count = w.dice * (crit ? 2 : 1) + (crit ? c.critDice : 0);
    let dmg = w.bonus + fav;
    while (count > 0) {
      const d = dice.d(w.sides);
      dmg += d;
      if (!(c.explode && d === w.sides)) count--;
    }
    if (dmg < 0) dmg = 0;
    const stab = this.unaware && c.backstab > 1;
    if (stab) {
      dmg *= c.backstab;
      stats.backstabs++;
      stats.backstabDamage += dmg;
    }
    f.hurtBy = c;
    const dealt = Math.min(dmg, f.hp);
    f.hp -= dmg;
    stats.build.damage[c.buildId]! += dealt;
    if (f.hp <= 0) {
      stats.build.kills[c.buildId]!++;
      stats.monster.killed[f.def.id]!++;
    }
    if (log) log(`    ${c.build.name} hits ${f.label} for ${dmg}${stab ? ` (backstab x${c.backstab})` : ""}${crit ? " (critical)" : ""}${f.hp <= 0 ? ", killing it" : `, ${f.hp} hp left`}`);
  }

  // ---- Spells ----

  /** Every caster says at the start of the party's turn what it will cast. In order (approved by David): heal, area, single target. */
  private announce(party: Character[], style: Style, log: Log): void {
    let hp = 0;
    let max = 0;
    let standing = 0;
    let dead = 0;
    let low = 0;
    for (const c of party) {
      c.casting = -1;
      if (c.dead) {
        dead++;
        continue;
      }
      hp += c.hp;
      max += c.maxHp;
      if (c.hp > 0) standing++;
      if (c.hp < c.maxHp * SETTINGS.healBelow) low++;
    }
    let foes = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0) foes++;
    const high = foes > standing || hp < max / 2;
    for (const c of party) {
      if (c.hp <= 0 || c.ready.length === 0 || !c.slots.some((n) => n > 0)) continue;
      let list: number[] = [];
      if (dead > 0 && (list = this.healChoices(c, true)).length) dead--;
      if (!list.length && low > 0) list = this.healChoices(c, false);
      if (!list.length) {
        if (c.running.some((r) => SPELLS[r.id]!.again!.action && !SPELLS[r.id]!.heal && !(SPELLS[r.id]!.stays && this.inside(r.id, c)))) continue; // already busy with a spell
        const left = c.slots.reduce((a, b) => a + b, 0);
        if (style.savesLastSlot && left === 1 && c.ready.some((id) => SPELLS[id]!.use === "heal" && !SPELLS[id]!.revive)) continue;
        if (foes >= 2) list = this.attackChoices(c, true, high);
        if (!list.length) list = this.attackChoices(c, false, high);
        // A last enemy is still worth an area spell when nothing else is ready.
        if (!list.length && foes === 1) list = this.attackChoices(c, true, high);
      }
      if (!list.length) continue;
      c.casting = this.dice.pick(list);
      if (SPELLS[c.casting]!.heal) low = SPELLS[c.casting]!.heal!.all ? 0 : low - 1;
      c.castSlot = slotFor(c, SPELLS[c.casting]!, high);
      if (log) log(`    ${c.build.name} starts casting ${SPELLS[c.casting]!.name}`);
    }
  }

  private healChoices(c: Character, dead: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (s.use !== "heal" || !!s.revive !== dead || !slotFor(c, s, false) || c.running.some((r) => r.id === id)) return false;
      if (s.revive) return this.gold >= s.revive.gold;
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

  /** The best enemy for a spell, leaving out those it cannot hurt. */
  private spellTarget(s: Spell, slot: number, not: Foe[] = []): Foe | null {
    const value = (f: Foe) => {
      if (not.includes(f) || !affects(s, slot, f)) return -1;
      if (s.special === "kill") return f.hp <= 100 ? f.hp : -1;
      if (s.special === "prismatic") return 35;
      let t = 0;
      const parts = s.parts.length ? s.parts : (s.lasts?.parts ?? []);
      for (const p of parts) t += averagePart(p, slot - s.level) * multiplier(f, p.type);
      return t > 0 ? t * Math.max(1, s.rays) : -1;
    };
    const near = s.attack === "melee" && !s.floats;
    return this.best(!near, value) ?? (near ? this.best(true, value) : null);
  }

  /** Spells from earlier turns. True if one took the caster's action. */
  private keepGoing(c: Character, party: Character[], stats: Stats, log: Log): boolean {
    let acted = party.some((t) => t.helper === c); // saving a dying ally comes first
    const helping = acted;
    for (let k = 0; k < c.running.length; k++) {
      const r = c.running[k]!;
      const s = SPELLS[r.id]!;
      const again = s.again!;
      if (again.action && (acted || c.casting >= 0)) continue;
      if (s.heal) this.healOne(c, party, r.id, r.slot, stats, log);
      else {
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

  private resolveSpells(party: Character[], stats: Stats, log: Log): void {
    for (const c of party) {
      const id = c.casting;
      c.casting = -1;
      if (id < 0 || c.hp <= 0) continue;
      const s = SPELLS[id]!;
      if (c.hurt && this.dice.d(20) >= c.scores.CON - c.weak) {
        stats.spell.spoiled[id]!++;
        if (log) log(`    ${c.build.name} was hurt this round and loses ${s.name}`);
        continue;
      }
      if (s.revive ? !party.some((t) => t.dead) : s.use === "heal" ? !party.some((t) => !t.dead && t.hp < t.maxHp) : !this.spellTarget(s, c.castSlot)) continue;
      this.spend(c, id, c.castSlot, stats);
      if (log) log(`    ${c.build.name} casts ${s.name}${c.castSlot > s.level ? ` with a level ${c.castSlot} slot` : ""}`);
      const run: Running | null = s.again ? { id, slot: c.castSlot, uses: s.again.uses + s.again.upUses * (c.castSlot - s.level), target: null } : null;
      if (run) c.running.push(run);
      if (s.use === "heal") this.healOne(c, party, id, c.castSlot, stats, log);
      else if (!s.slow) this.launch(c, id, c.castSlot, stats, log, null, run);
      if (this.beaten()) return;
    }
  }

  spend(c: Character, id: number, slot: number, stats: Stats): void {
    c.slots[slot - 1]!--;
    stats.spell.casts[id]!++;
    stats.spell.slots[id]! += slot;
    if (slot === SPELLS[id]!.level) stats.spell.castsAtLevel[id]!++;
  }

  /** One use of a healing spell, in a fight or between fights. */
  healOne(c: Character, party: Character[], id: number, slot: number, stats: Stats, log: Log): void {
    const s = SPELLS[id]!;
    const dice = this.dice;
    const above = slot - s.level;
    if (s.revive) {
      const t = party.find((x) => x.dead)!;
      this.gold -= s.revive.gold;
      t.dead = false;
      wake(t, s.revive.full ? t.maxHp : 1);
      stats.spell.revived[id]!++;
      stats.revived++;
      if (log) log(`    ${t.build.name} returns to life with ${t.hp} hp`);
      return;
    }
    const h = s.heal!;
    let amount = 0;
    const roll = () => dice.roll(h.n + h.up * above, h.s) + h.flat + h.upFlat * above;
    if (s.name === "Life Transference") {
      // The caster takes half of what the target regains.
      const cost = dice.roll(4 + above, 8);
      c.hp = Math.max(1, c.hp - cost);
      amount = 2 * cost;
    }
    let worst: Character | null = null;
    if (!h.all) {
      for (const t of party) if (!t.dead && t.hp < t.maxHp && !(amount && t === c) && (!worst || t.hp / t.maxHp < worst.hp / worst.maxHp)) worst = t;
      if (!worst) return;
    }
    for (const t of party) {
      if (t.dead || t.hp >= t.maxHp || (worst && t !== worst)) continue;
      const n = Math.min(t.maxHp - t.hp, h.full ? t.maxHp : amount || roll());
      stats.spell.healed[id]! += n;
      if (t.hp <= 0) wake(t, n);
      else t.hp += n;
      if (log) log(`    ${s.name}: ${t.build.name} regains ${n}, ${t.hp} hp`);
    }
  }

  /** The harm a spell does, when cast or when used again on a later turn. */
  private launch(c: Character, id: number, slot: number, stats: Stats, log: Log, again: Running | null, started: Running | null = null): void {
    const s = SPELLS[id]!;
    const above = slot - s.level;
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
      const targets = [main];
      if (s.picks > 1) {
        for (let next = this.spellTarget(s, slot, targets); next && targets.length < s.picks + s.upPicks * above; next = this.spellTarget(s, slot, targets)) targets.push(next);
      } else if (s.area && !(again && s.burst)) {
        for (let i = 0; i < this.n; i++) {
          const f = this.foes[i]!;
          if (f !== main && f.hp > 0 && this.dice.next() < 0.5) targets.push(f);
        }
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
    if (s.attack === "ranged" && c.crowded) r = Math.min(r, this.dice.d(20));
    if (r === 1 && c.lucky) r = this.dice.d(20);
    const crit = r === 20;
    if (!crit && (r === 1 || r + c.spellAttack - c.weak < f.def.ac)) {
      if (log) log(`    ${s.name} misses ${f.label} (rolled ${r})`);
      if (s.half) this.harm(c, f, id, s.parts, above, 0.5, false, stats, log);
      return false;
    }
    const dealt = this.harm(c, f, id, s.parts, above, 1, crit, stats, log);
    if (s.after && f.hp > 0) f.lasting.push({ by: c, id, above, parts: s.after.parts, until: "once" });
    if (s.special === "drain") {
      const n = Math.min(c.maxHp - c.hp, dealt >> 1);
      c.hp += n;
      stats.spell.healed[id]! += n;
    }
    return true;
  }

  /** Everything that is not an attack roll: saves, automatic damage and the odd ones. */
  private afflict(c: Character, f: Foe, s: Spell, id: number, slot: number, stats: Stats, log: Log, started: Running | null, again: boolean): void {
    const above = slot - s.level;
    if (!affects(s, slot, f)) {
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
    const share = shareTaken(f, s, saved);
    if (share > 0 && s.parts.length) this.harm(c, f, id, s.parts, above, share, false, stats, log, s.special === "spare" ? 1 : 0);
    if (f.hp <= 0) return;
    if (s.after && !saved) f.lasting.push({ by: c, id, above, parts: s.after.parts, until: "once" });
    if (saved) return;
    if (s.lasts && !f.lasting.some((l) => l.id === id)) f.lasting.push({ by: c, id, above, parts: s.lasts.parts, until: s.lasts.until });
    if (s.holds && f.def.holdable) {
      f.held = s.holds;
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

  private saves(c: Character, f: Foe, s: Spell, kind: SaveKind): boolean {
    let r = this.dice.d(20);
    if (s.weakTo.includes(f.def.type) || (f.held && kind === "blast")) r = Math.min(r, this.dice.d(20));
    return r + c.potency + (f.def.magic.bonus ?? 0) >= f.def.saves[kind];
  }

  /** Rolls spell damage and applies resistances. Returns the damage dealt. floor: Harm leaves 1 hit point. */
  private harm(c: Character, f: Foe, id: number, parts: Part[], above: number, share: number, crit: boolean, stats: Stats, log: Log, floor = 0): number {
    let total = 0;
    for (const p of parts) {
      const rolled = Math.floor(rollPart(this.dice, p, above, crit) * share);
      const absorbs = p.type === "best" ? undefined : f.def.magic.absorbs?.[p.type];
      if (absorbs) {
        const n = Math.min(f.def.hp - f.hp, absorbs === "all" ? rolled : this.dice.roll(4, 6));
        f.hp += n;
        if (log) log(`    ${f.label} absorbs it and regains ${n}`);
      } else total += Math.floor(rolled * multiplier(f, p.type));
    }
    if (floor && total >= f.hp) total = f.hp - floor;
    this.wound(c, f, id, total, stats, log);
    return total;
  }

  private wound(c: Character, f: Foe, id: number, dmg: number, stats: Stats, log: Log): void {
    const dealt = Math.min(dmg, f.hp);
    if (dealt <= 0) return;
    f.hp -= dmg;
    f.hurtBy = c;
    stats.build.damage[c.buildId]! += dealt;
    stats.spell.damage[id]! += dealt;
    stats.spell.enemies[id]!++;
    if (f.hp <= 0) {
      stats.build.kills[c.buildId]!++;
      stats.monster.killed[f.def.id]!++;
      stats.spell.kills[id]!++;
    }
    if (log) log(`    ${SPELLS[id]!.name}: ${dmg} to ${f.label}${f.hp <= 0 ? ", killing it" : `, ${f.hp} hp left`}`);
  }

  /** A monster held by a spell, or burning and clever enough to know it, spends its action on that. */
  private struggle(f: Foe, log: Log): boolean {
    if (f.held) {
      // Restrained: disadvantage on the check.
      const free = Math.max(this.dice.d(20), this.dice.d(20)) < (f.held === "STR" ? f.def.str : Math.max(f.def.str, f.def.dex));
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
  private inside(id: number, c: Character | null): boolean {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && f.lasting.some((l) => l.id === id && l.until === "leave" && (!c || l.by === c))) return true;
    }
    return false;
  }

  /** Areas that stay in place, at the start or the end of a monster's turn. It may walk out before the end. */
  private inArea(f: Foe, when: "start" | "end", stats: Stats, log: Log): void {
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
      if (s.lasts) l.coated = true;
      if (s.holds && f.def.holdable) f.held = s.holds;
    }
  }

  /** Spell damage at the end of a monster's turn. */
  private linger(f: Foe, busy: boolean, stats: Stats, log: Log): void {
    this.inArea(f, "end", stats, log);
    for (let k = 0; k < f.lasting.length && f.hp > 0; k++) {
      const l = f.lasting[k]!;
      if (l.until === "leave") continue;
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
      if (!t.dying || t.failures < style.tendAtFailures || party.some((c) => c.casting >= 0 && SPELLS[c.casting]!.heal)) continue;
      let best: Character | null = null;
      for (const c of party) if (c.hp > 0 && c.casting < 0 && (!best || c.scores.WIS > best.scores.WIS) && !party.some((o) => o.helper === c)) best = c;
      t.helper = best;
    }
  }

  /** Saving a fallen ally comes before attacking. Paladins wake them with Lay on Hands; others try to stabilise them. */
  private help(c: Character, party: Character[], log: Log): boolean {
    for (const t of party) {
      if (!t.dying) continue;
      if (c.build.cls === "Paladin" && c.layOnHands > 0) {
        const heal = Math.min(c.layOnHands, Math.ceil(t.maxHp / 2));
        c.layOnHands -= heal;
        wake(t, heal);
        if (log) log(`    ${c.build.name} lays hands on ${t.build.name}: ${heal} hp`);
        return true;
      }
      if (t.helper === c) {
        // An ability check: roll under the Wisdom score.
        const ok = this.dice.d(20) < c.scores.WIS - c.weak;
        if (ok) t.dying = false;
        if (log) log(`    ${c.build.name} tries to stabilise ${t.build.name}: ${ok ? "success" : "failure"}`);
        return true;
      }
    }
    return false;
  }

  /** The dying character's own check at the start of its turn. */
  stabilise(c: Character, stats: Stats, log: Log): void {
    const r = this.dice.d(20);
    if (r === 20) wake(c, 1);
    else if (r - c.weak >= 10) c.successes++;
    else this.fail(c, r === 1 ? 2 : 1, stats, null, log);
    if (c.dying && c.successes >= 3) c.dying = false;
    if (log && !c.dead) log(`    ${c.build.name} is dying: rolled ${r} (${r === 20 ? "back up with 1 hp" : c.dying ? `${c.successes} successes, ${c.failures} failures` : "stable"})`);
  }

  private fail(c: Character, n: number, stats: Stats, by: Monster | null, log: Log): void {
    c.failures += n;
    if (c.failures >= 3) this.die(c, stats, by, log);
  }

  die(c: Character, stats: Stats, by: Monster | null, log: Log): void {
    c.dead = true;
    c.dying = false;
    c.hp = 0;
    this.deaths++;
    stats.build.deaths[c.buildId]!++;
    if (by) stats.monster.deaths[by.id]!++;
    else if (c.downedBy >= 0) stats.monster.deaths[c.downedBy]!++;
    if (log) log(`    ${nameOf(c)} DIES`);
  }
  /** Returns true when the party has lost. */
  private monsterTurn(party: Character[], stats: Stats, log: Log): boolean {
    let melee = 0;
    const frontFoes = this.standingFoes(false);
    const foes = frontFoes + this.standingFoes(true);
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.used) continue;
      if (f.lasting.length) this.inArea(f, "start", stats, log);
      if (f.hp <= 0) continue;
      const busy = this.struggle(f, log);
      if (busy) {
        this.linger(f, busy, stats, log);
        continue;
      }
      const option: Option | null = f.back && frontFoes > 0 ? f.def.ranged : (f.def.melee ?? f.def.ranged);
      if (!option) {
        this.linger(f, busy, stats, log);
        continue;
      }
      if (f.def.once) f.used = true;
      let front = 0;
      let back = 0;
      for (const c of party) if (c.hp > 0) c.front ? front++ : back++;
      if (front + back === 0) return true;
      // Each front line character holds back two melee attackers; the rest reach the back line.
      let row: Row = 0;
      if (!option.ranged) row = front === 0 ? 2 : back === 0 ? 1 : melee++ < front * SETTINGS.heldByEachFront ? 1 : 2;
      // A party that outnumbers the monsters decides who takes their melee attacks (David).
      const steered = !option.ranged && front + back > foes;
      if (steered) row = front > 0 ? 1 : 2;
      let t: Character | null = null;
      for (const a of option.attacks)
        for (let k = 0; k < a.count; k++) {
          const prey = f.prey;
          if (prey && !a.ranged && !steered && !prey.dead && prey.hp <= 0) {
            this.finish(f, prey, a, stats, log);
            continue;
          }
          f.prey = null;
          if (!t || t.hp <= 0) {
            t = steered ? this.shield(party, row, a.hit) : this.victim(f, party, row);
            t ??= this.victim(f, party, 0);
            if (!t) return true;
          }
          this.maul(f, t, a, stats, log);
        }
      if (f.lasting.length) this.linger(f, busy, stats, log);
    }
    for (const c of party) if (c.hp > 0) return false;
    return true;
  }

  /** The standing character in the row who can take the most of these attacks. */
  private shield(party: Character[], row: Row, hit: number): Character | null {
    let best: Character | null = null;
    let most = 0;
    for (const c of party) {
      if (c.hp <= 0 || !inRow(c, row)) continue;
      const lasts = c.hp / Math.min(19, Math.max(1, 21 + hit - c.ac));
      if (lasts > most) {
        most = lasts;
        best = c;
      }
    }
    return best;
  }

  /** Who a monster attacks, by its Intelligence (David). Ties are random. Only standing characters in the row count. */
  private victim(f: Foe, party: Character[], row: Row): Character | null {
    const int = f.def.int;
    if (int <= 5) {
      // 1 and 2: whoever is nearest, until they fall. 3 to 5: whoever hurt it last.
      const c = int <= 2 ? f.mark : f.hurtBy;
      if (c && c.hp > 0 && inRow(c, row)) return c;
    }
    let best: Character | null = null;
    let top = -Infinity;
    let ties = 0;
    for (const c of party) {
      if (c.hp <= 0 || !inRow(c, row)) continue;
      const score = int <= 2 ? (c.front ? 1 : 0) : int <= 5 ? 0 : int <= 8 ? -c.ac : (c.caster ? 1 : 0) - c.hp / c.maxHp / 2;
      if (score > top) {
        top = score;
        best = c;
        ties = 1;
      } else if (score === top && this.dice.next() * ++ties < 1) best = c;
    }
    f.mark = best;
    return best;
  }

  /** An attack on an unconscious character: advantage, and any hit is a critical, so two failures. */
  private finish(f: Foe, c: Character, a: Option["attacks"][number], stats: Stats, log: Log): void {
    const r = Math.max(this.dice.d(20), this.dice.d(20));
    const hit = r === 20 || (r > 1 && r + a.hit >= c.ac);
    if (log) log(`    ${f.label} ${hit ? "mauls" : "misses"} the fallen ${c.build.name} (${a.name}, rolled ${r})`);
    if (!hit) return;
    if (!c.dying) {
      c.dying = true;
      c.successes = c.failures = 0;
    }
    if (c.failures + 2 >= 3) stats.finishedOff++;
    this.fail(c, 2, stats, f.def, log);
  }

  private maul(f: Foe, c: Character, a: Option["attacks"][number], stats: Stats, log: Log): void {
    const dice = this.dice;
    let r = dice.d(20);
    if (c.reckless) r = Math.max(r, dice.d(20));
    const crit = r === 20;
    if (!crit && (r === 1 || r + a.hit < c.ac)) {
      if (log) log(`    ${f.label} misses ${c.build.name} (${a.name}, rolled ${r})`);
      return;
    }
    let dmg = a.flat;
    for (const d of a.dice) dmg += dice.roll(d[0]! * (crit ? 2 : 1), d[1]!);
    if (dmg < 0) dmg = 0;
    if (dmg > 0) c.hurt = true;
    stats.monster.damage[f.def.id]! += Math.min(dmg, c.hp);
    stats.build.taken[c.buildId]! += Math.min(dmg, c.hp);
    c.hp -= dmg;
    if (log) log(`    ${f.label} hits ${c.build.name} for ${dmg}${crit ? " (critical)" : ""} (${a.name}), ${Math.max(0, c.hp)} hp left`);
    if (c.hp > 0) return;
    this.downs++;
    stats.monster.downs[f.def.id]!++;
    stats.build.downs[c.buildId]!++;
    c.downedBy = f.def.id;
    c.casting = -1; // the announced spell is lost
    if (f.def.finishes) f.prey = c;
    const over = -c.hp;
    c.hp = 0;
    if (over >= c.maxHp) this.die(c, stats, f.def, log);
    else {
      c.dying = true;
      c.successes = c.failures = 0;
      if (log) log(`    ${c.build.name} falls`);
    }
  }

  /**
   * After a fight the party survived: allies tend the dying each round until they are stable, awake or dead.
   * Returns true if anyone is stable but unconscious.
   */
  aftermath(party: Character[], stats: Stats, log: Log): boolean {
    let out = false;
    for (const c of party) {
      while (c.dying) {
        for (const h of party) if (h.hp > 0 && c.dying && this.dice.d(20) < h.scores.WIS - h.weak) c.dying = false;
        if (c.dying) this.stabilise(c, stats, log);
      }
      if (!c.dead && c.hp <= 0) out = true;
    }
    return out;
  }
}

/** Can the standing characters carry everyone who is down? */
function canCarry(party: Character[]): boolean {
  let spare = 0;
  for (const c of party) if (!c.dead) spare += c.hp > 0 ? 1 : -1;
  return spare >= 0;
}

/** The slot to use: the highest left, or the lowest that works. 0 when there is none. */
export function slotFor(c: Character, s: Spell, high: boolean): number {
  const grows = high && (s.upRays > 0 || s.upPicks > 0 || s.parts.some((p) => p.up > 0) || !!s.heal?.up || !!s.heal?.upFlat || !!s.again?.upUses || !!s.burst || !!s.lasts?.parts.some((p) => p.up > 0));
  if (grows) {
    for (let l = c.slots.length; l >= s.level; l--) if (c.slots[l - 1]! > 0) return l;
  } else for (let l = s.level; l <= c.slots.length; l++) if (c.slots[l - 1]! > 0) return l;
  return 0;
}

/** The share of spell damage taken. Avoidance turns half into none, and full into half. */
function shareTaken(f: Foe, s: Spell, saved: boolean): number {
  const avoids = f.def.magic.avoids && s.half;
  if (saved) return s.half && !avoids ? 0.5 : 0;
  return avoids ? 0.5 : 1;
}

function affects(s: Spell, slot: number, f: Foe): boolean {
  const m = f.def.magic;
  if (m.immuneTo !== undefined && slot <= m.immuneTo && m.except !== s.name) return false;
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
