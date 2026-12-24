// One fight, by the Combat chapter of Player's Handbook v3: side initiative, surprise, attacks, criticals, dying.
// Positions are a front line and a back line. This is the party's side; the monsters' side is in foes.ts.
import { C } from "./abilities";
import { wearWeapon, type Character, type Running, type Weapon } from "./character";
import { LIMP, OUT, PINNED, SHAKY, check, clear, cure, mends, reachable, save } from "./conditions";
import { MonsterSide, type Foe, type Log } from "./foes";
import type { Monster } from "./monsters";
import type { Dice } from "./rng";
import { SETTINGS, type Style } from "./settings";
import { SPELLS, averagePart, rollPart, type Damage, type Part, type SaveKind, type Spell } from "./spells";
import type { Stats } from "./stats";

export type Outcome = "won" | "lost" | "fled";
export type { Log } from "./foes";

export class Fight extends MonsterSide {
  /** Gold for spells that use up diamonds; the campaign sets it and reads it back. */
  gold = 0;
  /** This is the party's first turn against surprised monsters, so Backstab works. */
  private unaware = false;

  constructor(dice: Dice, readonly retreats = true) {
    super(dice);
  }

  /** Runs the fight until one side is beaten or the party gets away. */
  run(party: Character[], monsters: Monster[], style: Style, stats: Stats, log: Log): Outcome {
    const dice = this.dice;
    this.party = party;
    this.S = stats;
    this.L = log;
    this.n = monsters.length;
    this.rounds = this.downs = this.deaths = 0;
    this.left.length = 0;
    let shooters = Math.floor(monsters.length / 2);
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      this.enter(f, monsters[i]!, i);
      // Up to half the group shoots from the back, if shooting is at least as good for it.
      const shoot = f.def.ranged && (!f.def.melee || f.def.ranged.average >= f.def.melee.average);
      f.back = !!shoot && shooters > 0 && i > 0;
      if (f.back) shooters--;
    }
    for (const c of party) {
      c.dying = false;
      c.reckless = c.hurt = c.crowded = false;
      clear(c);
      c.immune.length = 0;
      c.lost = 0;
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
      // Spells take effect once everyone who is not casting has acted (Casting Spells in Combat).
      if (partyFirst) this.resolveSpells(party, stats, log);
      this.resolveCasts();
      if (!partyFirst) this.resolveSpells(party, stats, log);
      if (this.lost()) return "lost";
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
    this.upkeep(false);
    if (this.lost()) return "lost";
    // The party Disengages, so leaving provokes no opportunity attacks (David). Each standing character
    // can carry one of the fallen, so the party cannot leave while more are down than standing.
    // It does not wait for anyone who is held, swallowed or sent away (David).
    if (this.retreats && this.wantsOut(party) && canCarry(party)) {
      for (const c of party) if (!c.dead && !c.stone && c.state & PINNED) {
        if (log) log(`    ${c.build.name} cannot get away and is left behind`);
        this.die(c, stats, c.ails.find((a) => a.state & PINNED)?.by?.def ?? null, null);
        this.left.push(c);
        stats.leftBehind++;
      }
      if (log) log("    The party disengages and runs");
      return "fled";
    }
    this.announce(party, style, log);
    const won = this.partyTurn(party, style, stats, log);
    this.unaware = false;
    if (won) return "won";
    this.legends();
    return null;
  }

  /** Below half of the party's total hit points, or someone is dead. Someone down is not a reason to leave (David). */
  private wantsOut(party: Character[]): boolean {
    let hp = 0;
    let max = 0;
    const revive = party.some((c) => c.dead) && party.some((c) => c.hp > 0 && this.healChoices(c, true).length > 0);
    for (const c of party) {
      if (c.dead && !revive) return true;
      hp += c.hp;
      max += c.maxHp + c.maxLost;
    }
    return hp < max * SETTINGS.retreatBelow;
  }

  /** An enemy in reach that a normal hit will kill, the most dangerous first; otherwise the most dangerous (David). */
  private target(c: Character, w: Weapon, anyRow: boolean): Foe | null {
    const times = this.unaware ? c.backstab : 1;
    const inside = c.state & C.SWALLOWED ? c.ails.find((a) => a.state & C.SWALLOWED)!.by : null;
    if (inside) return inside.hp > 0 ? inside : null;
    return this.best(anyRow, (f) => (c.state & C.CHARMED && c.ails.some((a) => a.by === f && a.state & C.CHARMED) ? -1 : w.average + (c.favoured === f.def.type ? 4 : 0)) * times);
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
    this.tendSleepers(party);
    let frontStanding = 0;
    for (const c of party) if (c.front && c.hp > 0) frontStanding++;
    // Monsters that got past the front line stand next to the back line.
    let past = Math.max(0, this.standingFoes(false) - frontStanding * SETTINGS.heldByEachFront);
    let charging = 0;
    for (const c of party) {
      if (c.dead || c.stone) continue;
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
      if (c.lost > 1) this.wild(c);
      else if (spent || c.casting >= 0 || c.lost) c.reckless = false;
      else if (!this.shake(c, party) && !this.help(c, party, log)) {
        c.reckless = c.barbarian && c.hp > c.maxHp * style.recklessAbove;
        let weapon: Weapon = c.main;
        if (engaged && c.melee && c.main.ranged) weapon = c.melee;
        const free = weapon.ranged || charging++ >= this.standingFoes(false) * SETTINGS.heldByEachFront;
        const slow = (c.state & C.SLOWED) !== 0;
        let left = weapon.loading || slow ? 1 : c.attacks;
        let off = c.off !== null && !slow;
        while ((left > 0 || off) && c.hp > 0) {
          const w = left > 0 ? weapon : c.off!;
          const f = this.target(c, w, free) ?? this.target(c, w, true);
          if (!f) break;
          if (left > 0) left--;
          else off = false;
          this.strike(c, f, w, engaged && w.ranged, stats, log);
          // Cleave: killing an enemy of the listed DL or less gives another attack.
          if (f.hp <= 0 && f.def.dl <= c.cleaveDl && !slow) left++;
        }
      }
      this.countHeads();
      if (this.beaten()) return true;
      this.endTurn(c);
    }
    return this.beaten();
  }

  /** An ally who is free wakes someone asleep or spellbound. */
  private tendSleepers(party: Character[]): void {
    for (const c of party) c.waker = null;
    for (const t of party) {
      if (t.hp <= 0 || !t.state || !t.ails.some((a) => a.ail.shake)) continue;
      const c = party.find((x) => x.hp > 0 && !x.lost && x.casting < 0 && !party.some((y) => y.helper === x || y.waker === x));
      if (c) t.waker = c;
    }
  }
  private shake(c: Character, party: Character[]): boolean {
    const t = party.find((x) => x.waker === c && x.ails.some((a) => a.ail.shake));
    if (!t) return false;
    cure(t, (a) => !!a.ail.shake);
    if (this.L) this.L(`    ${c.build.name} shakes ${t.build.name} awake`);
    return true;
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
      if (r === 1 || (r < 20 && r + w.hit - c.weak < t.ac)) continue;
      if (this.L) this.L(`    ${c.build.name} turns on ${t.build.name}`);
      this.injure(source.by, t, Math.max(1, this.dice.roll(w.dice * (r === 20 ? 2 : 1), w.sides) + w.bonus), source.src, w.name);
    }
  }

  private strike(c: Character, f: Foe, w: Weapon, hampered: boolean, stats: Stats, log: Log): void {
    const dice = this.dice;
    const { kit } = f;
    if (kit.redirect && !f.reacted) {
      for (let i = 0; i < this.n; i++) {
        const g = this.foes[i]!;
        if (g.hp <= 0 || g.def.name !== kit.redirect) continue;
        f.reacted = true;
        stats.trick.uses[kit.owner.redirect!]!++;
        if (log) log(`    ${f.label} puts ${g.label} in the way`);
        f = g;
        break;
      }
    }
    const guard = this.guard(f);
    const edge = (c.reckless || guard > 0 ? 1 : 0) - (hampered || w.heavyPenalty || guard < 0 || c.state & SHAKY ? 1 : 0);
    let r = dice.d(20);
    if (edge !== 0) {
      const s = dice.d(20);
      r = edge > 0 ? Math.max(r, s) : Math.min(r, s);
    }
    if (r === 1 && c.lucky) r = dice.d(20);
    const fav = c.favoured === f.def.type ? 4 : 0;
    const crit = r === 20;
    const total = r + w.hit + fav - c.weak - (c.state & C.BANED ? dice.d(4) : 0);
    const ac = this.acOf(f);
    if (!crit && (r === 1 || total < ac)) {
      if (log) log(`    ${c.build.name} misses ${f.label} (${w.name}, rolled ${r})`);
      return;
    }
    const parry = f.kit.parry;
    if (parry && !crit && !f.reacted && (!w.ranged || parry.counter)) {
      f.reacted = true;
      stats.trick.uses[f.kit.owner.parry!]!++;
      if (total < ac + parry.n) {
        if (log) log(`    ${f.label} parries ${c.build.name}`);
        const back = parry.counter && !w.ranged ? f.def.melee?.attacks[0] : undefined;
        if (back) this.maul(f, c, back);
        return;
      }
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
    if (c.state & C.ENFEEBLED && !w.ranged) dmg >>= 1;
    const dealt = this.hitFoe(c, f, dmg, "weapon", crit);
    stats.build.damage[c.buildId]! += dealt;
    if (log) log(`    ${c.build.name} hits ${f.label} for ${dmg}${stab ? ` (backstab x${c.backstab})` : ""}${crit ? " (critical)" : ""}${f.hp <= 0 ? ", killing it" : `, ${f.hp} hp left`}`);
    if (f.kit.corrodes && wearWeapon(w)) stats.trick.uses[f.kit.owner.corrodes!]!++;
    const thorns = f.kit.thorns;
    if (thorns && !w.ranged) {
      const src = f.kit.owner.thorns!;
      stats.trick.uses[src]!++;
      this.injure(f, c, dice.roll(thorns[0], thorns[1]) + thorns[2], src, thorns[3]);
    }
    if (w.slashing && f.hp > 0) this.split(f);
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
        dead++;
        continue;
      }
      if (c.stone) continue;
      hp += c.hp;
      max += c.maxHp;
      if (c.hp > 0) standing++;
      if (c.hp < c.maxHp * SETTINGS.healBelow && this.canMend(c)) low++;
      if (c.hp > 0 && c.state & (C.PARALYZED | C.BLINDED)) numb++;
    }
    let foes = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0) foes++;
    const high = foes > standing || hp < max / 2;
    for (const c of party) {
      if (c.hp <= 0 || c.lost || c.state & C.SWALLOWED || c.ready.length === 0 || !c.slots.some((n) => n > 0)) continue;
      let list: number[] = [];
      if (dead > 0 && (list = this.healChoices(c, true)).length) dead--;
      if (!list.length && low > 0) list = this.healChoices(c, false);
      if (!list.length && numb > 0 && (list = this.cures(c, false)).length) numb--;
      if (!list.length && stone) list = this.cures(c, true);
      if (!list.length) {
        if (c.running.some((r) => SPELLS[r.id]!.again!.action && !SPELLS[r.id]!.heal && !(SPELLS[r.id]!.stays && this.inside(r.id, c)))) continue; // already busy with a spell
        const left = c.slots.reduce((a, b) => a + b, 0);
        if (style.savesLastSlot && left === 1 && c.ready.some((id) => SPELLS[id]!.heal && SPELLS[id]!.use === "heal")) continue;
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

  private cures(c: Character, stone: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      return s.cure && (s.cure.stone ? stone && this.gold >= s.cure.gold : !stone) && slotFor(c, s, false) > 0;
    });
  }
  /** Can this character be healed now? A dracolich near by stops all healing. */
  private canMend(c: Character): boolean {
    if (!mends(c)) return false;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.kit.noHealing && this.foes[i]!.hp > 0) return false;
    return true;
  }

  private healChoices(c: Character, dead: boolean): number[] {
    return c.ready.filter((id) => {
      const s = SPELLS[id]!;
      if (s.use !== "heal" || s.cure || !!s.revive !== dead || !slotFor(c, s, false) || c.running.some((r) => r.id === id)) return false;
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
    if (c.state & (OUT | C.SWALLOWED | C.DOMINATED)) return false;
    for (let k = 0; k < c.running.length; k++) {
      const r = c.running[k]!;
      const s = SPELLS[r.id]!;
      const again = s.again!;
      if (again.action && (acted || c.casting >= 0 || c.lost)) continue;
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
      if (c.state & C.SLOWED && this.dice.next() < 0.5) continue; // takes effect too late: no slot spent
      if (c.hurt && !check(c, "CON", this.dice)) {
        stats.spell.spoiled[id]!++;
        if (log) log(`    ${c.build.name} was hurt this round and loses ${s.name}`);
        continue;
      }
      if (s.revive ? !party.some((t) => t.dead) : s.cure ? !this.patient(party, id) : s.use === "heal" ? !party.some((t) => t.hp < t.maxHp && this.canMend(t)) : !this.spellTarget(s, c.castSlot)) continue;
      this.spend(c, id, c.castSlot, stats);
      if (log) log(`    ${c.build.name} casts ${s.name}${c.castSlot > s.level ? ` with a level ${c.castSlot} slot` : ""}`);
      const run: Running | null = s.again ? { id, slot: c.castSlot, uses: s.again.uses + s.again.upUses * (c.castSlot - s.level), target: null } : null;
      if (run) c.running.push(run);
      if (s.cure) this.cureOne(c, party, id, stats, log);
      else if (s.use === "heal") this.healOne(c, party, id, c.castSlot, stats, log);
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

  /** Whom a cure would help most. */
  private patient(party: Character[], id: number): Character | undefined {
    if (SPELLS[id]!.cure!.stone) return party.find((t) => t.stone);
    return party.find((t) => t.hp > 0 && t.state & C.PARALYZED) ?? party.find((t) => t.hp > 0 && t.state & C.BLINDED && !(t.state & C.SWALLOWED));
  }
  /** Lesser Restoration: paralysis or blindness. Greater Restoration: stone, or a lost mind. */
  cureOne(c: Character, party: Character[], id: number, stats: Stats, log: Log): void {
    const t = this.patient(party, id);
    if (!t) return;
    const s = SPELLS[id]!;
    this.gold -= s.cure!.gold;
    stats.spell.cured[id]!++;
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
      for (const t of party) if (this.canMend(t) && t.hp < t.maxHp && !(amount && t === c) && (!worst || t.hp / t.maxHp < worst.hp / worst.maxHp)) worst = t;
      if (!worst) return;
    }
    for (const t of party) {
      if (!this.canMend(t) || t.hp >= t.maxHp || (worst && t !== worst)) continue;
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
    const guard = this.guard(f);
    const edge = (guard > 0 ? 1 : 0) - ((s.attack === "ranged" && c.crowded) || guard < 0 || c.state & SHAKY ? 1 : 0);
    if (edge) r = edge > 0 ? Math.max(r, this.dice.d(20)) : Math.min(r, this.dice.d(20));
    if (r === 1 && c.lucky) r = this.dice.d(20);
    const crit = r === 20;
    if (!crit && (r === 1 || r + c.spellAttack - c.weak - (c.state & C.BANED ? this.dice.d(4) : 0) < this.acOf(f))) {
      if (log) log(`    ${s.name} misses ${f.label} (rolled ${r})`);
      if (s.half) this.harm(c, f, id, s.parts, above, 0.5, false, stats, log);
      return false;
    }
    const dealt = this.harm(c, f, id, s.parts, above, 1, crit, stats, log);
    if (s.after && f.hp > 0) f.lasting.push({ by: c, id, above, parts: s.after.parts, until: "once" });
    if (s.special === "drain") {
      const n = this.canMend(c) ? Math.min(c.maxHp - c.hp, dealt >> 1) : 0;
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
    const share = saved && f.kit.reflects && this.margin >= 5 && !s.area && s.picks <= 1 ? 0 : shareTaken(f, s, saved);
    if (share > 0 && s.parts.length) this.harm(c, f, id, s.parts, above, share, false, stats, log, s.special === "spare" ? 1 : 0);
    if (saved && f.kit.reflects && this.margin >= 5 && !s.area && s.picks <= 1) this.rebound(c, f, s, above, stats);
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
    const n = r + c.potency + (f.def.magic.bonus ?? 0) + (this.n > 1 || f.kit.leads ? this.boost(f, true) : 0) - (kind === "blast" && f.slowed > 0 ? 2 : 0);
    this.margin = n - f.def.saves[kind];
    return this.margin >= 0;
  }
  /** By how much the last monster save succeeded. */
  private margin = 0;
  /** A death knight turns a spell back on its caster. */
  private rebound(c: Character, f: Foe, s: Spell, above: number, stats: Stats): void {
    const src = f.kit.owner.reflects!;
    stats.trick.uses[src]!++;
    if (this.L) this.L(`    ${f.label} turns ${s.name} back on ${c.build.name}`);
    const share = save(c, s.save!, -c.potency, {}, this.dice) < 0 ? 1 : s.half ? 0.5 : 0;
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
        const n = Math.floor(rolled * multiplier(f, p.type));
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
  protected linger(f: Foe, busy: boolean, stats: Stats, log: Log): void {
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
      if (!t.dying || t.state & C.SWALLOWED || t.failures < style.tendAtFailures || party.some((c) => c.casting >= 0 && SPELLS[c.casting]!.heal)) continue;
      let best: Character | null = null;
      for (const c of party) if (c.hp > 0 && c.casting < 0 && !c.lost && !(c.state & C.SWALLOWED) && (!best || c.scores.WIS > best.scores.WIS) && !party.some((o) => o.helper === c)) best = c;
      t.helper = best;
    }
  }

  /** Saving a fallen ally comes before attacking. Paladins wake them with Lay on Hands; others try to stabilise them. */
  private help(c: Character, party: Character[], log: Log): boolean {
    for (const t of party) {
      if (!t.dying || t.state & C.SWALLOWED || !this.canMend(t) && t.helper !== c) continue;
      if (c.state & C.SWALLOWED) return false;
      if (c.build.cls === "Paladin" && c.layOnHands > 0 && this.canMend(t)) {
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

/** Can the characters who are free to go carry everyone who is down or cannot move? */
function canCarry(party: Character[]): boolean {
  let spare = 0;
  let going = false;
  for (const c of party) {
    if (c.dead || c.stone || c.state & PINNED) continue;
    if (c.hp > 0) going = true;
    if (c.state & C.FLEEING) continue;
    spare += c.hp > 0 && !(c.state & (LIMP | C.TRANCE | C.SONG)) ? 1 : -1;
  }
  return going && spare >= 0;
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
