// One fight, by the Combat chapter of Player's Handbook v3: side initiative, surprise, attacks, criticals, dying.
// Positions are a front line and a back line. Weapon attacks only: spells and monster abilities come later.
import type { Character, Weapon } from "./character";
import type { Monster, Option } from "./monsters";
import type { Dice } from "./rng";
import { SETTINGS, type Style } from "./settings";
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
}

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
      // Up to half the group shoots from the back, if shooting is at least as good for it.
      const shoot = f.def.ranged && (!f.def.melee || f.def.ranged.average >= f.def.melee.average);
      f.back = !!shoot && shooters > 0 && i > 0;
      if (f.back) shooters--;
      if (log) f.label = `${f.def.name} ${i + 1}`;
    }
    for (const c of party) {
      c.dying = false;
      c.reckless = false;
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
        const r = held ? null : this.partySide(party, style, stats, log);
        if (r) return r;
      }
    }
    return "won";
  }

  private partySide(party: Character[], style: Style, stats: Stats, log: Log): Outcome | null {
    // The party Disengages, so leaving provokes no opportunity attacks (David). Each standing character
    // can carry one of the fallen, so the party cannot leave while more are down than standing.
    if (this.retreats && this.wantsOut(party) && canCarry(party)) {
      if (log) log("    The party disengages and runs");
      return "fled";
    }
    const won = this.partyTurn(party, style, stats, log);
    this.unaware = false;
    return won ? "won" : null;
  }

  /** Below half of the party's total hit points, or someone is dead. Someone down is not a reason to leave (David). */
  private wantsOut(party: Character[]): boolean {
    let hp = 0;
    let max = 0;
    for (const c of party) {
      if (c.dead) return true;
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
    let best: Foe | null = null;
    let bestKill = false;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || (f.back && !anyRow)) continue;
      const average = (w.average + (c.favoured === f.def.type ? 4 : 0)) * (this.unaware ? c.backstab : 1);
      const kill = average >= f.hp;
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
      if (this.help(c, party, log)) continue;
      c.reckless = c.barbarian && c.hp > c.maxHp * style.recklessAbove;
      let weapon: Weapon = c.main;
      let engaged = false;
      if (!c.front && past > 0) {
        past--;
        engaged = true;
        if (c.melee && c.main.ranged) weapon = c.melee;
      }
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
    if (!crit && (r === 1 || r + w.hit + fav < f.def.ac)) {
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

  /** The wisest standing character who is free tends each dying ally. */
  private assignHelpers(party: Character[], style: Style): void {
    for (const t of party) t.helper = null;
    for (const t of party) {
      if (!t.dying || t.failures < style.tendAtFailures) continue;
      let best: Character | null = null;
      for (const c of party) if (c.hp > 0 && (!best || c.scores.WIS > best.scores.WIS) && !party.some((o) => o.helper === c)) best = c;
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
        const ok = this.dice.d(20) < c.scores.WIS;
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
    else if (r >= 10) c.successes++;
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
      const option: Option | null = f.back && frontFoes > 0 ? f.def.ranged : (f.def.melee ?? f.def.ranged);
      if (!option) continue;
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
    stats.monster.damage[f.def.id]! += Math.min(dmg, c.hp);
    stats.build.taken[c.buildId]! += Math.min(dmg, c.hp);
    c.hp -= dmg;
    if (log) log(`    ${f.label} hits ${c.build.name} for ${dmg}${crit ? " (critical)" : ""} (${a.name}), ${Math.max(0, c.hp)} hp left`);
    if (c.hp > 0) return;
    this.downs++;
    stats.monster.downs[f.def.id]!++;
    stats.build.downs[c.buildId]!++;
    c.downedBy = f.def.id;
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
        for (const h of party) if (h.hp > 0 && c.dying && this.dice.d(20) < h.scores.WIS) c.dying = false;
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

function wake(c: Character, hp: number): void {
  c.hp = hp;
  c.dying = false;
  c.successes = c.failures = 0;
}
