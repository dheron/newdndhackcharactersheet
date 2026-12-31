// The monsters' side of a fight: whom they attack, what their abilities do, the spells they cast, and legendary actions.
import { BUFFS, C, EYE_RAYS, HEXES, HEX_NAMES, ABILITIES, riderId, type Act, type Ail, type Dmg, type Effect, type Loaded, type Magic, type Pick, type Tag } from "./abilities";
import { levelIn, corrode, drainStrength, rust, type Character } from "./character";
import { EXPOSED, HELPLESS, LIMP, OUT, PINNED, afflict, check, clear, cure, expire, reachable, save, type Ailment } from "./conditions";
import { AT_MERCY, F, FAR, IDLE, NO_REACTION, OPEN, OUTSIDERS, UNSTEADY, gripNames, type Grip } from "./control";
import { MONSTERS, type Attack, type Monster, type Option } from "./monsters";
import type { Dice } from "./rng";
import { SETTINGS } from "./settings";
import { abilityValue } from "../../src/rules";
import { aloft, ENERGIES, FOOLS, HARD_TO_HIT, OUTLANDISH, UNNATURAL, W, armouring, defence, lapse, shareOf } from "./protect";
import { isMissile } from "./threats";
import { disarm } from "./arms";
import { CASTS, OUTLASTS, SPELLS, rollPart, spellByName, type Damage, type Part, type Spell } from "./spells";
import type { Stats } from "./stats";

export type Log = ((line: string) => void) | null;

/** Spell damage still to come. once: at the end of its next turn. Otherwise as the spell says. */
export interface Lasting { by: Character; id: number; above: number; parts: Part[]; until: "once" | "save" | "action" | "never" | "leave"; round?: number; coated?: boolean; /** Only while the monster is held. */ bound?: boolean }
interface Cast { name: string; slot: number; from: Magic }

/** A monster in the current fight. These are reused from fight to fight. */
export class Foe {
  def!: Monster;
  kit!: Loaded;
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
  /** The spell that holds it, and rounds left. */
  heldBy = -1;
  holder: Character | null = null;
  heldFor = 0;
  /** Control spells on it, and all their conditions together. */
  grips: Grip[] = [];
  state = 0;
  /** Castings it has resisted and is immune to. */
  warded: number[] = [];
  lasting: Lasting[] = [];
  /** Uses left of its limited abilities and innate spells, and slots left. */
  uses: Record<string, number> = {};
  slots: number[][] = [];
  casting: Cast | null = null;
  /** An ability that takes effect at the start of its next turn. */
  pending: string | null = null;
  running: { id: number; slot: number; uses: number; from: Magic }[] = [];
  /** Took damage this round, so its own casting needs a Constitution check. */
  hurt = false;
  /** Has had its first turn of attacks. */
  charged = false;
  rushed = false;
  /** Uses a reaction, a once a turn bonus. */
  reacted = false;
  bonused = false;
  smote = false;
  /** Damage it does after splitting. */
  share = 1;
  splits = 0;
  heads = 0;
  headsLost = 0;
  turnDamage = 0;
  /** Took damage that stops its regeneration. */
  seared = false;
  /** Down for good: a Dire Troll that was burned hard enough. */
  ashes = false;
  /** Hurt since the end of its last turn. */
  angered = false;
  /** Someone regained hit points since the end of its last turn, and how much of that it had noticed. */
  hungry = false;
  noticed = 0;
  /** Displacement stops once it is hit, until the end of its next turn. */
  seen = false;
  slowed = 0;
  haste = 0;
  /** Rounds left of its protection spells, and copies left of a Mirror Image. */
  veil = 0;
  faith = 0;
  bark = 0;
  blessed = 0;
  globe = 0;
  honed = 0;
  images = 0;
  imaged = 0;
  /** +5 AC from Shield until its next turn. */
  shieldUp = 0;
  /** The damage it can do in a turn, about, once worked out. */
  worth = 0;
  /** Its own once a fight tricks. */
  spared = false;
  winded = false;
  cried = 0;
  latched: Character | null = null;
  /** Whom it fights in melee, and so where it stands. */
  at: Character | null = null;
  drank = 0;
  fed = 0;
  raised = 0;
  /** Called during the fight, so worth no XP. */
  called = false;
  /** Added to its damage by the blade it feeds, rounds left at 0 hit points, whose Strength it halved, and the round it last rolled again. */
  fury = 0;
  doomed = 0;
  readonly halved: Character[] = [];
  bent = 0;
  /** It teleported this turn, and has not attacked since. */
  blinked = false;
  /** Who killed the one it came from. */
  grudge: Character | null = null;
  /** Whom it bit this turn. */
  bitten: Character | null = null;
  /** Turns it has taken. */
  turns = 0;
}

/** 0 anyone, 1 the front line, 2 the back line. */
type Row = 0 | 1 | 2;
/** From this Intelligence a monster weighs all its choices (Claude's number, the same as for whom it attacks). */
const THINKS = 9;
/** Rounds after which a monster trusts what it sees over what it expects (Claude's number). */
const SEEN = 4;
/** What a condition takes from a character's turn. The first that fits counts. */
const COSTS: [number, number][] = [
  [C.DOMINATED, 1.6], [LIMP, 1.25], [OUT | C.STALLED | C.SWALLOWED, 1], [C.CONFUSED | C.GIBBERED, 0.75], [C.CURSED | C.SLOWED | C.BLINDED, 0.5], [C.CHARMED | C.RESTRAINED | C.POISONED | C.FRIGHTENED | C.HELD, 0.35], [C.ENFEEBLED, 0.3], [C.OUTLINED | C.PRONE, 0.2],
];
/** Abilities that need the monster to get next to someone. */
const CLOSE = new Set(["Confusing Touch", "Engulf", "Deadly Leap", "Kick", "Hold and Hurl", "Burst Forth"]);
const inRow = (c: Character, row: Row) => row === 0 || c.front === (row === 1);
/** How much of the room around a character this monster takes. */
export const share = (f: Foe) => 1 / SETTINGS.room[f.def.size]!;
const average = ([n, s, flat]: Dmg) => (n * (s + 1)) / 2 + flat;
export const FOES = 24;
const HEX = ABILITIES.length + SPELLS.length;
const hexId = new Map(HEX_NAMES.map((n, i) => [n, HEX + i]));
/** The line in the totals for a spell cast by a monster. */
export const sourceOf = (spell: string) => hexId.get(spell) ?? ABILITIES.length + spellByName.get(spell)!;
/** The same for spells that leave something behind when the caster is killed. */
const LEAVES = new Set([...OUTLASTS].map(sourceOf));
const LIFE = spellByName.get("False Life")!;
const IMAGE = spellByName.get("Mirror Image")!;
export const SHIELD = spellByName.get("Shield")!;
const byName = new Map(MONSTERS.map((m) => [m.name, m]));
/** Disadvantage: attacks against a monster whose eyes the party avoids. */
const gazes = (f: Foe) => { if (f.state & (F.BLINDED | F.ASLEEP | F.GONE)) return false; for (const k in f.kit.auras) if (f.kit.auras[k]!.gaze) return true; return false; };

export abstract class MonsterSide {
  readonly foes = Array.from({ length: FOES }, () => new Foe());
  n = 0;
  rounds = 0;
  downs = 0;
  deaths = 0;
  /** The party is surprised, or the monsters are. */
  surprised = false;
  ambush = false;
  /** Left behind when the party ran. */
  readonly left: Character[] = [];
  protected party: Character[] = [];
  protected S!: Stats;
  protected L: Log = null;
  /** The party has had a turn, so there is no more room for a run-up (David). */
  acted = false;
  /** Counts every time anyone regains hit points. */
  protected regained = 0;
  /** A monster is striking back, out of turn. */
  protected reacting = false;
  constructor(readonly dice: Dice) {}

  protected enter(f: Foe, def: Monster, i: number): void {
    f.def = def;
    f.kit = def.kit;
    f.hp = def.hp;
    f.used = f.back = f.hurt = f.charged = f.rushed = f.reacted = f.bonused = f.smote = f.ashes = f.angered = f.hungry = f.seared = f.seen = f.spared = f.winded = f.called = false;
    f.at = null;
    f.holder = f.mark = f.hurtBy = f.prey = f.latched = null;
    f.noticed = this.regained;
    f.held = f.casting = f.pending = null;
    f.lasting.length = f.running.length = f.grips.length = f.warded.length = 0;
    f.state = f.heldFor = 0;
    f.heldBy = -1;
    f.share = 1;
    f.splits = f.kit.splits ?? 0;
    f.heads = f.kit.heads ?? 0;
    f.headsLost = f.turnDamage = f.slowed = f.haste = f.cried = f.drank = f.fed = f.raised = f.turns = f.fury = f.doomed = f.bent = 0;
    f.halved.length = 0;
    f.bitten = f.grudge = null;
    f.blinked = false;
    f.veil = f.faith = f.bark = f.blessed = f.globe = f.honed = f.images = f.imaged = f.shieldUp = f.worth = 0;
    if (f.kit.unseen) f.veil = Infinity;
    f.uses = {};
    for (const k in f.kit.acts) f.uses[k] = f.kit.acts[k]!.uses ?? 1;
    f.slots = f.kit.magic.map((m) => [...m.slots]);
    for (const m of f.kit.magic) for (const s in m.uses) f.uses[m.group?.includes(s) ? "group" : s] = m.uses[s]!;
    if (this.L) f.label = `${def.name} ${i + 1}`;
  }

  protected standingFoes(back: boolean): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && this.foes[i]!.back === back && !(this.foes[i]!.state & F.GONE)) n++;
    return n;
  }
  /** Those free to make melee attacks from the front, or all who can act. */
  protected activeFoes(melee: boolean): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && !(f.state & (IDLE | F.DOMINATED | (melee ? FAR : 0))) && !(melee && f.back)) n++;
    }
    return n;
  }

  // ---- Control spells on monsters ----

  /** Ends some of the spells on a monster. */
  protected free(f: Foe, which: (g: Grip) => boolean): boolean {
    if (!f.grips.length) return false;
    let n = 0;
    f.state = 0;
    for (const g of f.grips) if (!which(g)) {
      f.grips[n++] = g;
      f.state |= g.state;
    } else if (g.k.slows) f.slowed = 0;
    const some = n < f.grips.length;
    f.grips.length = n;
    return some;
  }
  /** The end of a round: spells run out. */
  protected wane(): void {
    if (this.chant > 0 && --this.chant <= 0) for (const c of this.party) c.prayedOn = false;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0) continue;
      if (f.held && --f.heldFor <= 0) f.held = null;
      if (f.veil > 0) f.veil--;
      if (f.faith > 0) f.faith--;
      if (f.bark > 0) f.bark--;
      if (f.blessed > 0) f.blessed--;
      if (f.globe > 0) f.globe--;
      if (f.honed > 0) f.honed--;
      if (f.images > 0 && --f.imaged <= 0) f.images = 0;
      if (!f.grips.length) continue;
      let lost: Grip | null = null;
      for (const g of f.grips) if (--g.left <= 0 && g.k.home && OUTSIDERS.includes(f.def.type)) lost = g;
      if (lost) {
        this.say(`${f.label} does not come back`);
        this.S.spell.removed[lost.id]!++;
        this.slain(f, lost.by, true);
      } else if (this.free(f, (g) => g.left <= 0) && !f.state) this.say(`${f.label} is free again`);
    }
  }
  /** Monsters on their way: in which round, which, and how many. */
  protected readonly coming: { at: number; name: string; n: number }[] = [];
  /** The monsters' bonus round against a surprised party. */
  private sneaking = false;
  /** A Lord of Change rolls again, once a round. */
  protected bend(f: Foe): boolean {
    if (!f.kit.fate || f.bent === this.rounds + 1) return false;
    f.bent = this.rounds + 1;
    this.S.trick.uses[f.kit.owner.fate!]!++;
    this.say(`${f.label} bends fate and rolls again`);
    return true;
  }
  /** Is someone next to a Keeper of Secrets, and so without a reaction? */
  protected musky = false;
  protected dulled(c: Character): boolean {
    if (!this.musky || !(c.front || c.crowded)) return false;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.kit.dulls && this.foes[i]!.hp > 0 && !(this.foes[i]!.state & F.GONE)) return true;
    return false;
  }
  /** Whoever attacks a Keeper of Secrets saves first. True if the attack misses. */
  protected allured(c: Character, f: Foe): boolean {
    if (!f.kit.allure || f.state & (F.ASLEEP | F.GONE)) return false;
    const src = f.kit.owner.allure!;
    const key = this.foes.indexOf(f) * 1000 + src;
    if (c.immune.includes(key)) return false;
    this.S.trick.uses[src]!++;
    this.S.trick.tries[src]!++;
    if (save(c, "spell", 0, {}, this.dice) >= 0) {
      c.immune.push(key);
      return false;
    }
    this.S.trick.failed[src]!++;
    this.say(`${c.build.name} cannot bring itself to hit ${f.label}`);
    return true;
  }
  protected canReact(f: Foe): boolean {
    return !f.reacted && f.slowed <= 0 && !(f.state & NO_REACTION);
  }
  /** Whoever charmed a monster is safe from it. */
  protected spares(f: Foe, c: Character): boolean {
    return (f.state & F.CHARMED) !== 0 && f.grips.some((g) => g.state & F.CHARMED && g.by === c);
  }
  /** The monster acting now. */
  private now: Foe | null = null;
  private fair = (c: Character): boolean => reachable(c) && !(this.now?.state && this.spares(this.now, c)) && !(this.now?.kit.playful && c.state & HELPLESS);
  /** In an area of Silence. */
  private muted(f: Foe): boolean {
    return f.lasting.some((l) => CASTS[l.id]!.name === "Silence");
  }
  /** Rounds of wind or water that spoil arrows. */
  protected gale = 0;
  /** Keeps living creatures away from the back line (Antilife Shell). */
  protected shell: Character | null = null;
  /** A monster's save against a spell already on it. */
  protected abstract shrugs(c: Character, f: Foe, id: number): boolean;
  /** Damage by a monster to another, on the account of the character who made it do so. */
  protected abstract betray(c: Character, f: Foe, id: number, dmg: number): void;
  /** The party may stop a monster's spell. */
  /** An opportunity attack on a monster, with the character's reaction. False if it cannot make one. */
  protected abstract swipe(c: Character, f: Foe): boolean;
  protected abstract countered(name: string, slot: number): boolean;
  /** How likely the party is to counter one more spell from a slot of this level now. */
  protected abstract answer(slot: number): number;
  /** Whether the monsters have seen one of their spells countered in this fight. */
  protected foiled = false;
  /** A character was hurt: whoever they banished may come back. */
  private back: Foe | null = null;
  private shaken(c: Character): void {
    this.back = null;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp > 0 && f.state & F.GONE && this.free(f, (g) => !!g.k.shaken && g.by === c && this.shrugs(c, f, g.id))) {
        this.back = f;
        this.say(`${f.label} returns`);
      }
    }
  }

  /** What control spells make of this monster's turn. True if it loses its action. */
  private stopped(f: Foe): boolean {
    const { dice } = this;
    const with_ = (state: number) => f.grips.find((g) => g.state & state)!;
    let g: Grip | null = null;
    if (f.state & IDLE) {
      g = with_(IDLE);
      // Whoever runs is soon out of reach.
      if (g.state & F.FLEEING) f.state |= g.state |= F.ALOFT;
    } else if (f.state & F.DANCING) {
      g = with_(F.DANCING);
      const { by, id } = g;
      if (this.shrugs(by, f, id)) this.free(f, (x) => x.id === id);
    } else if (f.state & F.CURSED && !this.shrugs(with_(F.CURSED).by, f, with_(F.CURSED).id)) g = with_(F.CURSED);
    else if (f.state & F.DOMINATED) {
      g = with_(F.DOMINATED);
      this.turncoat(f, g);
    } else if (f.state & F.CONFUSED) {
      const r = dice.d(10);
      if (r <= 8) g = with_(F.CONFUSED);
      if (r === 7 || r === 8) this.flail(f, g!);
    }
    if (g) {
      this.S.spell.turns[g.id]!++;
      this.say(`${f.label} loses its turn (${gripNames(g.state)})`);
      return true;
    }
    for (const x of f.grips) this.S.spell.hindered[x.id]!++;
    return false;
  }
  /** Dominated: attacks the most dangerous of its friends. */
  private turncoat(f: Foe, g: Grip): void {
    for (const a of (f.def.melee ?? f.def.ranged)?.attacks ?? [])
      for (let k = 0; k < a.count; k++) {
        let t: Foe | null = null;
        for (let i = 0; i < this.n; i++) {
          const x = this.foes[i]!;
          if (x !== f && x.hp > 0 && !(x.state & (F.GONE | F.ALOFT | F.DOMINATED | F.ASLEEP | F.TRANCE)) && (!t || x.def.danger > t.def.danger)) t = x;
        }
        if (!t) return;
        this.brawl(f, t, a, g);
      }
  }
  /** Confused: one attack on whoever is near. */
  private flail(f: Foe, g: Grip): void {
    const a = f.def.melee?.attacks[0];
    if (!a) return;
    const near = this.foes.slice(0, this.n).filter((x) => x !== f && x.hp > 0 && x.back === f.back && !(x.state & (F.GONE | F.ALOFT)));
    const allies = f.back ? [] : this.party.filter((c) => c.front && reachable(c));
    const k = (this.dice.next() * (near.length + allies.length)) | 0;
    if (k < near.length) this.brawl(f, near[k]!, a, g);
    else if (allies[k - near.length]) this.maul(f, allies[k - near.length]!, a);
  }
  private brawl(f: Foe, t: Foe, a: Attack, g: Grip): void {
    const r = this.dice.d(20);
    if (r !== 20 && (r === 1 || r + a.hit < this.acOf(t))) return;
    let dmg = a.flat;
    for (const d of a.dice) dmg += this.dice.roll(d[0]! * (r === 20 ? 2 : 1), d[1]!);
    this.say(`${f.label} turns on ${t.label}`);
    this.betray(g.by, t, g.id, dmg);
  }
  /** An action to wake a friend. Only monsters with Intelligence 6 or more think of it. */
  private rouse(f: Foe): boolean {
    if (f.def.int < 6) return false;
    for (let i = 0; i < this.n; i++) {
      const t = this.foes[i]!;
      if (t === f || t.hp <= 0 || t.state & F.GONE || !t.grips.some((g) => g.k.shake)) continue;
      this.free(t, (g) => !!g.k.shake);
      this.say(`${f.label} shakes ${t.label} awake`);
      return true;
    }
    return false;
  }
  /** Anyone left who can go on fighting for the party? */
  protected lost(): boolean {
    for (const c of this.party) if (c.hp > 0 && !(c.state & C.DOMINATED)) return false;
    return true;
  }
  private say(line: string): void {
    if (this.L) this.L(`    ${line}`);
  }

  // ---- Harm to characters ----

  die(c: Character, stats: Stats, by: Monster | null, log: Log): void {
    if (c.pet) return this.vanish(c);
    if (c.shape) this.unshape(c);
    c.dead = true;
    c.dying = false;
    c.hp = 0;
    clear(c);
    this.quench(c);
    this.deaths++;
    stats.build.deaths[c.buildId]!++;
    if (by) stats.monster.deaths[by.id]!++;
    else if (c.downedBy >= 0) stats.monster.deaths[c.downedBy]!++;
    if (log) log(`    ${c.build.name} (${c.race.name}, level ${c.level}) DIES`);
  }
  /** A character is killed, so its ongoing spells end: on enemies, on allies, and the creatures it called (David). */
  private quench(c: Character): void {
    const ends = (id: number) => !OUTLASTS.has(CASTS[id]!.name);
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0) continue;
      f.lasting = f.lasting.filter((l) => l.by !== c || !ends(l.id));
      if (f.held && f.holder === c) f.held = null;
      if (this.free(f, (g) => g.by === c && ends(g.id)) && !f.state) this.say(`${f.label} is free: ${c.build.name} is dead`);
    }
    if (this.globe?.by === c) this.globe = null;
    if (this.prayedBy === c) this.prayer = 0;
    for (const t of this.party) {
      if (t.pet && t.pet.by === c && !t.dead && ends(t.pet.id)) this.vanish(t);
      if (t.on.some((w) => w.by === c && ends(w.id))) lapse(t, (w) => w.by === c && ends(w.id));
      if (t.boons.some((b) => b.by === c)) disarm(t, (b) => b.by === c);
    }
  }
  protected fail(c: Character, n: number, stats: Stats, by: Monster | null, log: Log): void {
    c.failures += n;
    if (c.failures >= 3) this.die(c, stats, by, log);
  }

  /** Someone wears a Cloak of Boundless Spirit. */
  protected cushioned = false;
  /** A Globe of Invulnerability: spells of this level or lower do nothing to the caster's line. */
  protected globe: { by: Character; level: number; left: number; id: number } | null = null;
  private shuts(c: Character, level: number): boolean {
    const g = this.globe;
    return g !== null && level <= g.level && (c === g.by || c.front === g.by.front);
  }
  protected shut(c: Character, level: number): boolean {
    const g = this.globe;
    if (!g || !this.shuts(c, level)) return false;
    this.S.spell.landed[g.id]!++;
    return true;
  }
  /** Absorb Elements, as a reaction. */
  protected abstract absorbs(c: Character, type: Damage, dmg: number): boolean;
  /** Damage of one type, after whatever makes the character take less of it. */
  private soften(c: Character, type: Damage, n: number): number {
    if (n <= 0) return n;
    if (c.soak || c.wards || c.guise) {
      if (n >= 8 && c.wards & W.ENERGY && c.countered !== this.rounds && !this.dulled(c)) for (const w of c.on) if (w.type === "four" && ENERGIES.includes(type)) {
        // Primordial Ward: immune to this type until the end of its next turn, and then the spell is over.
        c.countered = this.rounds;
        w.type = type;
        w.proof = true;
        w.left = Math.min(w.left, 2);
      }
      const share = shareOf(c, type);
      if (share < 1 && c.wards) for (const w of c.on) if (GUARDS.get(w.state)?.includes(type)) {
        this.S.spell.landed[w.id]!++;
        break;
      }
      n = Math.floor(n * share);
    }
    return n >= 8 && ENERGIES.includes(type) && this.absorbs(c, type, n) ? n >> 1 : n;
  }
  /** Damage to a character. src is its line in the totals, or -1 for a plain attack. */
  protected injure(f: Foe, c: Character, dmg: number, src: number, what: string): void {
    if (TYPED.has(what)) dmg = this.soften(c, what as Damage, dmg);
    // Warding Bond: half, and the Paladin takes as much.
    const by = c.wards & W.BOND && c.hp > 0 && dmg > 1 ? c.bond : null;
    if (!by) return this.harmed(f, c, dmg, src, what);
    if (by.hp <= 0) {
      lapse(c, (w) => w.state === W.BOND);
      return this.harmed(f, c, dmg, src, what);
    }
    dmg >>= 1;
    this.S.spell.landed[c.on.find((w) => w.state === W.BOND)!.id]! += dmg;
    this.harmed(f, c, dmg, src, what);
    this.harmed(f, by, dmg, src, "the bond");
  }
  private harmed(f: Foe, c: Character, dmg: number, src: number, what: string): void {
    const { S } = this;
    if (c.hp <= 0) {
      // Damage while dying is a failed check.
      if (dmg > 0 && c.dying) this.fail(c, 1, S, f.def, this.L);
      return;
    }
    // Cloak of Boundless Spirit, for whoever is in trouble.
    if (this.cushioned && dmg >= 7 && (dmg >= c.hp || c.hp < c.maxHp / 2) && !c.pet) for (const t of this.party) {
      if (t === c || t.hp <= 0 || t.away || t.countered === this.rounds || this.dulled(t) || t.state & (OUT | C.SWALLOWED)) continue;
      const x = t.things.find((y) => y.device.cushions && y.charges > 0);
      if (!x) continue;
      t.countered = this.rounds;
      x.charges--;
      S.thing.uses[x.device.id]!++;
      dmg = Math.max(0, dmg - this.dice.roll(2, 6));
      break;
    }
    if (c.temp > 0) {
      const n = Math.min(c.temp, dmg);
      c.temp -= n;
      if (c.life > c.temp) {
        S.spell.landed[LIFE]! += c.life - c.temp;
        c.life = c.temp;
      }
      dmg -= n;
    }
    if (dmg <= 0) return;
    c.hurt = true;
    const dealt = Math.min(dmg, c.hp);
    S.monster.damage[f.def.id]! += dealt;
    if (c.pet) S.spell.landed[c.pet.id]! += dealt;
    else S.build.taken[c.buildId]! += dealt;
    if (src >= 0) S.trick.damage[src]! += dealt;
    c.hp -= dmg;
    if (c.shape && !c.pet) S.form.soaked[c.shape.form.id]! += dealt;
    this.shaken(c);
    if (this.feral) this.unruly(c);
    this.say(`${c.build.name} takes ${dmg} (${what}), ${Math.max(0, c.hp)} hp left`);
    if (c.hp <= 0 && c.pet) return this.vanish(c);
    if (c.hp <= 0 && c.shape) {
      // What the beast could not take carries over to the Druid.
      const over = -c.hp;
      S.form.broken[c.shape.form.id]!++;
      this.unshape(c);
      S.build.taken[c.buildId]! += Math.min(over, c.hp);
      S.monster.damage[f.def.id]! += Math.min(over, c.hp);
      c.hp -= over;
      this.say(`${c.build.name} returns to its own form, ${Math.max(0, c.hp)} hp left`);
    }
    if (c.hp > 0) {
      if (c.state) this.jolt(f, c);
      return;
    }
    this.drop(f, c, src, -c.hp);
  }

  /** A summoned creature is gone. It is taken off the field before the party's next turn. */
  protected vanish(c: Character): void {
    if (c.dead) return;
    c.hp = 0;
    c.dead = true;
    clear(c);
    this.gone.push(c);
    if (this.L) this.farewell();
  }
  /** Summoned creatures whose end has not been written in the log. */
  private gone: Character[] = [];
  private farewell(): void {
    for (const c of this.gone) this.say(`${c.build.name} is gone`);
    this.gone.length = 0;
  }
  /** A conjured elemental is on the field, and may break free each time its caster is hurt. */
  protected feral = false;
  private unruly(c: Character): void {
    for (const p of this.party) {
      if (!p.pet?.wild || p.pet.by !== c || p.hp <= 0 || save(p, "spell", c.potency, {}, this.dice) < 0) continue;
      const { hp } = p;
      const { name } = p.build;
      this.vanish(p);
      const g = this.callUp(name);
      if (g) g.hp = hp;
    }
  }

  /** Death Ward. True if it saved the character. */
  private saved(c: Character): boolean {
    if (!(c.wards & W.DEATH)) return false;
    this.S.spell.landed[c.on.find((w) => w.state === W.DEATH)!.id]!++;
    lapse(c, (w) => w.state === W.DEATH);
    c.hp = 1;
    this.say(`Death Ward saves ${c.build.name}`);
    return true;
  }

  protected drop(f: Foe, c: Character, src: number, over: number): void {
    if (c.pet) return this.vanish(c);
    if (this.saved(c)) return;
    const { S } = this;
    this.downs++;
    S.monster.downs[f.def.id]!++;
    S.build.downs[c.buildId]!++;
    if (src >= 0) S.trick.downs[src]!++;
    c.downedBy = f.def.id;
    c.casting = -1; // the announced spell is lost
    if (f.def.finishes) f.prey = c;
    c.hp = 0;
    cure(c, (a) => !(a.state & C.SWALLOWED));
    if (over >= c.maxHp) this.die(c, S, f.def, this.L);
    else {
      c.dying = true;
      c.successes = c.failures = 0;
      this.say(`${c.build.name} falls`);
    }
  }

  /** Damage wakes sleepers, and gives a new save against a song or a vampire. */
  private jolt(f: Foe, c: Character): void {
    cure(c, (a) => {
      if (a.ail.fragile) return true;
      if (a.ail.jars) return save(c, a.ail.jars, a.mod, { tag: a.tag }, this.dice) >= 0;
      if (a.state & C.SONG) return a.by!.def !== f.def && this.unsung(c, a);
      return (a.state & C.CHARMED) !== 0 && !(a.state & C.TRANCE) && a.by === f && save(c, "spell", a.mod, { tag: "charm" }, this.dice) >= 0;
    });
  }

  /** Another save against a song. Whoever makes it is immune to the songs of that flock. */
  protected unsung(c: Character, a: Ailment, edge?: "all"): boolean {
    if (save(c, "spell", a.mod, { tag: a.tag, edge }, this.dice) < 0) return false;
    if (!c.immune.includes(a.src)) c.immune.push(a.src);
    return true;
  }

  /** What an ability does to one character. Returns true unless the character resisted it. dealt: the damage of the hit it came with. */
  protected suffer(f: Foe, c: Character, x: Effect, src: number, dealt = 0, extraMod = 0): boolean {
    const { dice, S } = this;
    if (x.holding && !c.ails.some((a) => a.by === f && a.state & C.HELD)) return false;
    if (c.dead || c.stone || c.hp <= 0 || (x.small && !c.small) || (x.noElf && c.elf)) return false;
    if (c.elf && (x.tag === "charm" || x.tag === "sleep") && x.edge !== "elf") return false;
    let failed = true;
    let by = 99;
    const mod = (x.mod ?? 0) + extraMod;
    if (x.save) {
      if (x.save === "STR") failed = !check(c, "STR", dice);
      else {
        by = -save(c, x.save, mod, x, dice, x.save === "spell" || src >= ABILITIES.length);
        failed = by > 0;
      }
      S.trick.tries[src]!++;
      if (failed) S.trick.failed[src]!++;
      this.say(`${c.build.name} ${failed ? "fails" : "makes"} ${x.save === "STR" ? "a Strength check" : `a ${x.save} save`}`);
    }
    const worse = failed && x.worse !== undefined && by >= x.by!;
    if (x.odd === "banshee") {
      if (failed && c.hp <= 25) this.injure(f, c, c.hp, src, "keening");
      else if (failed) this.injure(f, c, dice.roll(x.dmg![0], x.dmg![1]), src, "keening");
      return failed;
    }
    if (x.dmg && (failed || x.half)) {
      const cat = (c.evasion && x.save === "blast" && x.half) || (x.save !== undefined && src >= ABILITIES.length && (c.wards & W.CIRCLE) !== 0);
      const full = dice.roll(x.dmg[0], x.dmg[1]) + x.dmg[2];
      this.injure(f, c, failed ? full : cat ? 0 : full >> 1, src, x.dmg[3]);
      if (c.hp <= 0) {
        if (x.odd === "stable" && c.dying) c.dying = false;
        if (x.odd === "devour" && !c.dead) this.die(c, S, f.def, this.L);
        return failed;
      }
    }
    if (!failed) return false;
    switch (x.odd) {
      case "drain":
      case "feed": {
        // The vampire's bite drains only its necrotic part: 4d6 of the damage dealt.
        const n = x.odd === "feed" ? Math.min(dealt, dice.roll(4, 6)) : dealt;
        if (c.wards & W.LIVING) break;
        c.maxHp -= n;
        c.maxLost += n;
        c.hp = Math.min(c.hp, c.maxHp);
        if (x.odd === "feed") f.hp = Math.min(f.def.hp, f.hp + n);
        this.say(`${c.build.name}'s hit point maximum drops by ${n}`);
        if (c.maxHp <= 0) this.wither(f, c, src);
        break;
      }
      case "str":
        if (c.shape) {
          // The beast's Strength, not the Druid's.
          c.scores.STR -= dice.d(4);
          if (c.scores.STR <= 0) this.unshape(c);
          break;
        }
        drainStrength(c, dice.d(4));
        this.say(`${c.build.name} has ${c.scores.STR} Strength left`);
        if (c.scores.STR <= 0) {
          this.wither(f, c, src);
          this.call(f, "Shadow");
        }
        break;
      case "curse":
        if (!c.cursed) S.cursed++;
        c.cursed = true;
        c.cursedBy = f.def.id;
        break;
      case "rot":
        // Divine Health.
        if (levelIn(c, "Paladin")) break;
        c.rot = true;
        c.cursedBy = f.def.id;
        break;
      case "halve":
        // A humanoid only: a beast's Strength is its own.
        if (c.shape || c.pet || f.halved.includes(c)) break;
        f.halved.push(c);
        drainStrength(c, c.scores.STR >> 1);
        this.say(`${c.build.name} has ${c.scores.STR} Strength left`);
        break;
      case "zero":
        this.injure(f, c, c.hp, src, "death glare");
        break;
      case "disease":
        // Divine Health.
        if (!c.pet && !levelIn(c, "Paladin")) c.diseased = true;
        break;
      case "unravel": {
        const w = [...c.on].filter((x) => x.by !== undefined).sort((a, b) => CASTS[b.id]!.level - CASTS[a.id]!.level)[0];
        if (!w) break;
        lapse(c, (x) => x === w);
        this.say(`${CASTS[w.id]!.name} on ${c.build.name} is unravelled`);
        break;
      }
      case "armour":
        this.eat(c);
        break;
      case "rust":
        this.eat(c, true);
        break;
      case "die":
        this.wither(f, c, src);
        break;
      case "strip": {
        // Dispel Magic, as when a monster casts it with a 3rd level slot.
        const n = c.on.length;
        lapse(c, (w) => w.by !== undefined && (CASTS[w.id]!.level <= 3 || dice.d(20) < Math.max(f.def.int, f.def.wis) - CASTS[w.id]!.level));
        if (c.on.length < n) this.say(`The storm ends ${n - c.on.length} of the spells on ${c.build.name}`);
        break;
      }
      case "mindless":
        if (dice.roll(3, 6) >= c.scores.INT) this.petrify(f, c, src, "loses its mind");
        break;
    }
    if (c.dead || c.stone || c.hp <= 0) return true;
    if (worse) {
      if (x.worse === "stone") this.petrify(f, c, src, "turns to stone");
      else if (x.worse === "drop") this.injure(f, c, c.hp, src, "death gaze");
      else this.put(f, c, x.worse as Ail, src, mod, x);
      return true;
    }
    if (x.ail) this.put(f, c, x.ail, src, mod, x);
    if (x.also) this.put(f, c, x.also, src, mod, x);
    if (x.then) this.suffer(f, c, x.then, src);
    return true;
  }
  /** Acid or rust. */
  private eat(c: Character, rusts = false): void {
    if (c.shape) return;
    const had = c.armour;
    if (!(rusts ? rust(c) : corrode(c))) return;
    if (had && !c.armour) this.S.armourLost++;
    this.say(`${c.build.name}'s gear ${rusts ? "rusts" : "corrodes"}: AC ${c.ac}${had && !c.armour ? `, the ${had} is destroyed` : ""}`);
  }
  /** Frightened for as long as it is held: until the end of its next turn, over and over. */
  private scare(f: Foe, c: Character, src: number): void {
    afflict(c, { state: C.FRIGHTENED, rounds: 1 }, f, src, 0, "fear", this.dice);
  }
  private put(f: Foe, c: Character, ail: Ail, src: number, mod: number, x: Effect): void {
    if (ail.limit && this.party.filter((t) => t.ails.some((a) => a.by === f && a.state === ail.state)).length >= ail.limit) return;
    if (afflict(c, ail, f, src, mod, x.tag, this.dice) && this.L) this.say(`${c.build.name} is ${statesOf(ail.state)}`);
    if (ail.scares && this.holds(f, c)) this.scare(f, c, src);
  }
  /** Killed outright. */
  private wither(f: Foe, c: Character, src: number): void {
    if (c.pet) return this.vanish(c);
    if (this.saved(c)) return;
    const { S } = this;
    this.downs++;
    S.monster.downs[f.def.id]!++;
    S.build.downs[c.buildId]!++;
    S.trick.downs[src]!++;
    c.downedBy = f.def.id;
    this.die(c, S, f.def, this.L);
  }
  protected petrify(f: Foe | null, c: Character, src: number, how: string): void {
    if (c.pet) return this.vanish(c);
    if (c.shape) this.unshape(c);
    c.stone = true;
    c.stoneHp = c.hp;
    c.hp = 0;
    c.dying = false;
    c.casting = -1;
    if (f) c.downedBy = f.def.id;
    clear(c);
    this.S.stoned++;
    if (src >= 0) this.S.trick.stoned[src]!++;
    this.say(`${c.build.name} ${how}`);
  }

  // ---- The party's side of conditions ----

  /** The start of every character's turn: auras, damage, checks to get free, and turns lost. */
  protected upkeep(asleep: boolean): void {
    const { S } = this;
    let auras = false;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && hasAny(this.foes[i]!.kit.auras)) auras = true;
    for (const c of this.party) {
      c.lost = 0;
      if (c.fleeting.length) {
        c.immune = c.immune.filter((k) => !c.fleeting.includes(k));
        c.fleeting.length = 0;
      }
      if (c.dead || c.stone) continue;
      if (c.state & C.PRONE && !(c.state & LIMP)) cure(c, (a) => a.state === C.PRONE);
      if (auras && reachable(c)) this.auras(c, asleep, "start");
      if (!c.state) continue;
      for (const a of [...c.ails]) {
        if (!c.ails.includes(a)) continue;
        if (a.ail.dot?.on === "own") {
          this.tick(a, c);
          if (c.dead) break;
        }
        a.dealt = 0;
        if (c.hp <= 0 || asleep) continue;
        this.escape(a, c);
      }
      if (c.hp <= 0 || asleep) continue;
      this.dither(c);
      if (c.lost === 0) continue;
      const a = c.ails.find((x) => x.state & (OUT | C.STALLED | C.CONFUSED | C.GIBBERED | C.CURSED | C.DOMINATED | C.WRAPPED | C.RESTRAINED));
      if (a) S.trick.turns[a.src]!++;
    }
  }
  /** Auras already felt this turn. The same aura never stacks (David); each gaze is its own monster's. */
  private readonly felt: string[] = [];
  private auras(c: Character, asleep: boolean, at: "start" | "end"): void {
    this.felt.length = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.state & F.GONE) continue;
      for (const name in f.kit.auras) {
        const a = f.kit.auras[name]!;
        if ((a.at === "end") !== (at === "end")) continue;
        // Everyone who can looks away from a gaze, and pays for it when attacking. The surprised cannot.
        if (a.gaze && !asleep) continue;
        if (a.reach === "front" && !(c.front || c.crowded || (f.kit.harpoon && this.holds(f, c)))) continue;
        const key = i * 1000 + f.kit.owner[name]!;
        if (a.immune && c.immune.includes(key)) continue;
        if (a.each && f.state & F.ASLEEP) continue;
        if (!a.gaze) {
          if (this.felt.includes(name)) continue;
          this.felt.push(name);
        }
        this.S.trick.uses[f.kit.owner[name]!]!++;
        let { effect } = a;
        // Storms that touch are one storm: the dice of each add up, for one save (David).
        if (a.each && effect.dmg) {
          let n = 0;
          for (let j = 0; j < this.n; j++) { const o = this.foes[j]!; if (o.hp > 0 && !(o.state & (F.GONE | F.ASLEEP)) && o.kit.auras[name]) n++; }
          const [dice, sides, flat, type] = effect.dmg;
          if (n > 1) effect = { ...effect, dmg: [dice * n, sides, flat * n, type] };
        }
        if (!this.suffer(f, c, effect, f.kit.owner[name]!) && a.immune) c.immune.push(key);
        if (c.hp <= 0) return;
      }
    }
  }
  /** Is this monster holding this character? */
  private holds(f: Foe, c: Character): boolean {
    return !c.dead && c.ails.some((a) => a.by === f && (a.state & C.HELD) !== 0);
  }
  private tick(a: Ailment, c: Character): void {
    if (a.ail.scares) this.scare(a.by!, c, a.src);
    const [n, s, flat, type] = a.ail.dot!.dmg;
    this.injure(a.by!, c, this.dice.roll(n, s) + flat, a.src, type);
    const { also } = a.ail.dot!;
    if (also && !c.dead) this.injure(a.by!, c, this.dice.roll(also[0], also[1]) + also[2], a.src, also[3]);
    if (a.ail.corrodes) this.eat(c);
  }
  /** Held, and nothing more: the holder does nothing with it, so the character goes on fighting. */
  private harmless(a: Ailment): boolean {
    if (a.state !== C.HELD || a.ail.dot || !a.by) return false;
    const { kit } = a.by;
    if (kit.crush || kit.needs || kit.clutch || kit.harpoon || kit.hit.some((r) => r.effect.holding)) return false;
    for (const k in kit.acts) if (kit.acts[k]!.reach === "held") return false;
    return true;
  }
  /**
   * An action to get free (David): a Strength check, or for a web hitting it. While the fight goes on, someone who is only held
   * or restrained fights instead if the check is more likely to fail than not. all: the party wants to leave, so everyone tries.
   */
  private escape(a: Ailment, c: Character, all = false): void {
    if (!a.ail.escape || c.lost || (!all && this.harmless(a))) return;
    const maze = (a.state & C.GONE) !== 0;
    if (c.state & LIMP & ~a.state) return;
    if (!all && a.state === C.RESTRAINED && (c.caster || (!a.ail.web && !a.ail.dot && (c.scores.STR / 20) ** 2 < 0.5))) return;
    if (a.ail.resave && !all && this.fails(c, a.ail.resave, a.mod, a.tag ? { tag: a.tag } : {}) > 0.5) return;
    c.lost = 1;
    // A creature stunned by being held can still try, or it could never get free.
    const free = a.ail.resave ? save(c, a.ail.resave, a.mod, a.tag ? { tag: a.tag } : {}, this.dice) >= 0 : a.ail.web ? this.cuts(c, a.ail.web, true) : maze ? check(c, "INT", this.dice, { plus: 5 }) : check(c, "STR", this.dice, { evenLimp: true, hard: !!a.ail.stuck });
    if (free) cure(c, (x) => x === a);
    if (this.L) this.say(`${c.build.name} ${free ? "gets free" : "tries to get free and fails"}`);
  }
  /** One turn's attacks on a web. */
  private cuts(c: Character, web: { ac: number; hp: number }, inside: boolean): boolean {
    let { hp } = web;
    const w = c.main;
    for (let i = 0; i < Math.max(1, c.attacks) && hp > 0; i++) {
      const r = inside ? Math.min(this.dice.d(20), this.dice.d(20)) : this.dice.d(20);
      if (r === 20 || (r > 1 && r + w.hit - c.weak >= web.ac)) hp -= Math.max(1, this.dice.roll(w.dice, w.sides) + w.bonus);
    }
    return hp <= 0;
  }
  /** Someone stuck who is awake and could still get free. The swallowed, dominated and sent away are not among them. */
  private stuck(c: Character): boolean {
    return c.hp > 0 && !c.dead && !c.stone && !c.pet && (c.state & PINNED) !== 0 && c.ails.every((a) => !(a.state & PINNED) || (!!a.ail.escape && !(a.state & (C.SWALLOWED | C.GONE | C.DOMINATED)))) && !(c.state & OUT & ~C.STUNNED);
  }
  /** The party wants to leave: everyone who is stuck tries to get free, and allies cut or pull them out. True if someone still is. */
  protected breakaway(): boolean {
    let left = false;
    for (const c of this.party) {
      if (!this.stuck(c)) {
        // Someone who is down can still be cut or pulled out by an ally.
        if (c.hp <= 0 && !c.dead && !c.pet && c.state & PINNED) this.rescue(c);
        continue;
      }
      for (const a of [...c.ails]) if (a.state & PINNED) this.escape(a, c, true);
      if (this.stuck(c)) this.rescue(c);
      if (this.stuck(c)) left = true;
    }
    return left;
  }
  /** An ally with nothing better to do gets someone out of a web, or out of a Gelatinous Cube. */
  protected rescue(c: Character): boolean {
    for (const a of [...c.ails]) {
      if (!a.ail.web && !a.ail.pull) continue;
      let t: Character | null = null;
      for (const x of this.party) if (x !== c && x.hp > 0 && !x.pet && !x.away && !x.lost && x.casting < 0 && !(x.state & (OUT | PINNED)) && (!t || (a.ail.web ? x.main.average > t.main.average : x.scores.STR > t.scores.STR))) t = x;
      if (!t) return false;
      t.lost = 1;
      const free = a.ail.web ? this.cuts(t, a.ail.web, false) : check(t, "STR", this.dice);
      this.say(`${t.build.name} ${free ? "gets" : "fails to get"} ${c.build.name} out`);
      if (free) cure(c, (x) => x === a);
      if (a.ail.pull) this.injure(a.by!, t, this.dice.roll(a.ail.pull[0], a.ail.pull[1]) + a.ail.pull[2], a.src, a.ail.pull[3]);
      if (!free) return false;
    }
    return true;
  }
  /** What becomes of this character's turn. */
  private dither(c: Character): void {
    const { dice } = this;
    const s = c.state;
    if (s & C.DOMINATED) c.lost = 3;
    else if (s & (OUT | C.STALLED | C.WRAPPED)) c.lost = 1;
    else if (s & C.CONFUSED) {
      const r = dice.d(10);
      if (r <= 8) c.lost = r <= 6 ? 1 : 2;
    } else if (s & C.GIBBERED) c.lost = dice.d(8) <= 6 ? 1 : 2;
    else if (s & C.CURSED && save(c, "spell", 0, {}, dice) < 0) c.lost = 1;
  }
  /** The end of a character's turn: saves to shake things off, and time running out. */
  protected endTurn(c: Character): void {
    if (c.hp > 0 && c.state & C.SWALLOWED) {
      const a = c.ails.find((x) => x.state & C.SWALLOWED)!;
      if (a.ail.expel && a.dealt >= a.ail.expel) {
        cure(c, (x) => x === a);
        afflict(c, { state: C.PRONE }, null, a.src, 0, undefined, this.dice);
        this.say(`${c.build.name} is spat out`);
      }
    }
    if (c.hp > 0 && c.state)
      for (const a of [...c.ails]) {
        a.left--;
        let over = a.left <= 0;
        if (a.ail.repeat) {
          const ok = save(c, a.ail.repeat, a.mod, a.tag ? { tag: a.tag } : {}, this.dice) >= 0;
          if (!ok && a.ail.stone) {
            this.petrify(a.by, c, a.src, "turns to stone");
            return;
          }
          over ||= ok;
          this.say(`${c.build.name} ${ok ? "shakes off being" : "is still"} ${statesOf(a.state)}`);
        }
        if (over) cure(c, (x) => x === a);
      }
    if (reachable(c)) this.auras(c, false, "end");
  }

  // ---- Harm to monsters ----

  /** Damage to a monster by a character. Returns what it lost. */
  protected hitFoe(c: Character, f: Foe, dmg: number, type: Damage | "weapon", crit: boolean): number {
    if (dmg <= 0 || f.hp <= 0 || f.doomed) return 0;
    const { kit } = f;
    // A blow to the caster may bring back the banished.
    for (const t of this.party) if (t.state & C.GONE) cure(t, (a) => a.by === f && !!a.ail.shaken && save(t, a.ail.shaken, a.mod, {}, this.dice) >= 0);
    f.hurt = true;
    f.hurtBy = c;
    f.seen = true;
    if (kit.transfers) {
      // Whoever the cloaker has wrapped takes half.
      const t = this.party.find((x) => x.hp > 0 && x.ails.some((a) => a.by === f && a.state & C.WRAPPED));
      if (t) {
        this.injure(f, t, dmg >> 1, kit.owner["Damage Transfer"]!, "damage transfer");
        dmg -= dmg >> 1;
      }
    }
    f.angered = true;
    if (kit.regen && type !== "weapon" && kit.regen.stops.includes(type)) {
      f.seared = true;
      if (kit.regen.burn && dmg >= kit.regen.burn && dmg >= f.hp) f.ashes = true;
    }
    if (kit.tightens) for (const t of this.party) if (t.hp > 0 && this.holds(f, t)) {
      this.S.trick.uses[kit.owner.tightens!]!++;
      this.injure(f, t, this.dice.roll(kit.tightens[0], kit.tightens[1]), kit.owner.tightens!, kit.tightens[3]);
    }
    if (kit.heads && type === "fire") f.seared = true;
    if (kit.slowed && type !== "weapon" && kit.slowed.by.includes(type)) f.slowed = this.dice.roll(kit.slowed.rounds[0], kit.slowed.rounds[1]);
    const dealt = Math.min(dmg, f.hp);
    f.hp -= dmg;
    if (f.state) this.free(f, (g) => !!g.k.fragile || (g.state === F.DUELLING && g.by !== c));
    f.turnDamage += dealt;
    if (c.state & C.SWALLOWED) for (const a of c.ails) if (a.by === f && a.state & C.SWALLOWED) a.dealt += dealt;
    if (f.hp <= 0) {
      if (kit.relentless && !f.spared && dmg <= kit.relentless) {
        f.spared = true;
        f.hp = 1;
        this.S.trick.uses[kit.owner.relentless!]!++;
        this.say(`${f.label} refuses to fall`);
      } else if (kit.hardToKill && !crit && type !== "radiant" && this.dice.d(20) >= f.def.saves.death) {
        f.hp = 1;
        this.S.trick.uses[kit.owner.hardToKill!]!++;
        this.say(`${f.label} gets back up with 1 hp`);
      } else if (kit.fightsOn) {
        f.hp = 1;
        f.doomed = this.dice.d(4);
        this.S.trick.uses[kit.owner.fightsOn!]!++;
        this.say(`${f.label} is at 0 hit points and fights on`);
      } else this.slain(f, c);
    }
    return dealt;
  }
  protected slain(f: Foe, c: Character | null, whole = false): void {
    f.hp = 0;
    this.free(f, () => true);
    f.held = null;
    if (!f.called) this.S.monster.killed[f.def.id]!++;
    if (c) this.S.build.kills[c.buildId]!++;
    f.casting = null;
    expire(this.party, f, LEAVES);
    const { leaves } = f.kit;
    if (leaves && !whole) {
      this.S.trick.uses[f.kit.owner.leaves!]!++;
      for (let i = 0; i < leaves.n; i++) {
        const g = this.callUp(leaves.name);
        if (g) g.grudge = c;
      }
    }
    const boom = f.kit.dies;
    if (!boom || whole) return;
    this.S.trick.uses[f.kit.owner.dies!]!++;
    this.say(`${f.label} explodes`);
    for (const t of this.someone(2)) this.suffer(f, t, boom, f.kit.owner.dies!);
  }
  /** Oozes: slashing and lightning split them, sharing out what hit points are left. */
  protected split(f: Foe): void {
    if (f.splits <= 0 || f.hp < 2) return;
    const half = f.hp >> 1;
    const other = this.call(f, f.def.name);
    if (!other) return;
    other.hp = f.hp = half;
    other.share = f.share = f.share / 2;
    other.splits = --f.splits;
    this.S.trick.uses[f.kit.owner.splits!]!++;
    this.say(`${f.label} splits in two, ${half} hp each`);
  }
  /** Another monster joins the fight. */
  private call(f: Foe, name: string): Foe | null {
    return this.callUp(name, f);
  }
  private callUp(name: string, f: Foe | null = null): Foe | null {
    if (this.n >= FOES) return null;
    const i = this.n++;
    const g = this.foes[i]!;
    this.enter(g, byName.get(name)!, i);
    g.called = true;
    if (f && name === f.def.name) for (const k in g.uses) g.uses[k] = f.uses[k]!;
    this.say(`${g.label} appears`);
    return g;
  }
  /** The end of one character's turn, for the hydra. */
  protected countHeads(): void {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.kit.heads && f.hp > 0 && f.turnDamage >= 20) {
        f.heads--;
        f.headsLost++;
        this.say(`${f.label} loses a head: ${f.heads} left`);
        if (f.heads <= 0) this.slain(f, f.hurtBy);
      }
      f.turnDamage = 0;
    }
  }
  protected acOf(f: Foe): number {
    let ac = f.def.ac;
    if (f.slowed > 0) ac -= 2;
    if (f.haste > 0) ac += 2;
    if (f.faith > 0) ac += 2;
    if (f.bark > 0) ac = Math.max(16, ac);
    ac += f.shieldUp;
    if (f.kit.belly && f.state & F.PRONE) ac = f.kit.belly.ac ?? ac - f.kit.belly.less!;
    if (this.chant > 0) ac++; // -1 to the party's attacks
    if (f.kit.formation) for (let i = 0; i < this.n; i++) if (this.foes[i] !== f && this.foes[i]!.hp > 0 && this.foes[i]!.def === f.def && this.foes[i]!.back === f.back) return ac + 1;
    // A Dreadnought's shield wall, once however many there are.
    for (let i = 0; i < this.n; i++) {
      const g = this.foes[i]!;
      if (g.kit.wall && g.hp > 0 && g.def !== f.def && g.back === f.back) return ac + g.kit.wall;
    }
    return ac;
  }
  /** Advantage (1) or disadvantage (-1) on attacks against this monster. */
  protected guard(f: Foe, ranged: boolean): number {
    const up = (f.kit.edge.includes("reckless") && f.turns > 0) || (f.state & OPEN) !== 0 || f.held !== null || (!ranged && (f.state & F.PRONE) !== 0);
    const down = (f.kit.displaced && !f.seen) || (f.kit.flies && !ranged) || gazes(f) || (f.veil > 0 && !(f.state & F.OUTLINED)) || (ranged && (f.state & F.PRONE) !== 0);
    return (up ? 1 : 0) - (down ? 1 : 0);
  }
  /** A melee hit on someone helpless is a critical. */
  protected atMercy(f: Foe, ranged: boolean): boolean {
    return !ranged && (f.state & AT_MERCY) !== 0;
  }
  /** A bonus from leaders, for attacks and saves. */
  protected boost(f: Foe, saving = false): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const l = this.foes[i]!.kit.leads;
      if (!l || this.foes[i]!.hp <= 0) continue;
      const own = this.foes[i] === f;
      // The same aura never stacks (David): an earlier one that reaches f has done it.
      let twice = false;
      for (let j = 0; j < i; j++) if (this.foes[j]!.kit.leads === l && this.foes[j]!.hp > 0 && (this.foes[j] !== f || l.flat === 0)) twice = true;
      if (twice) continue;
      if (l.flat === 0) n += saving ? 1 : 0; // Aura of Faith: saves only, and itself too
      else if (!own && (!l.who || l.who === f.def.name)) n += (saving && l.flat ? 0 : (l.flat ?? 0)) + (l.die ? this.dice.d(l.die) : 0);
    }
    return n;
  }

  // ---- The monsters' turn ----

  /** Everyone, once, as the fight begins. */
  protected terrify(): void {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      const x = f.kit.presence;
      if (!x) continue;
      const src = f.kit.owner.presence!;
      this.S.trick.uses[src]!++;
      for (const c of this.party) if (reachable(c)) this.suffer(f, c, x, src);
    }
  }

  protected abstract inArea(f: Foe, when: "start" | "end", stats: Stats, log: Log): void;
  protected abstract linger(f: Foe, busy: boolean, stats: Stats, log: Log): void;
  protected abstract struggle(f: Foe, log: Log): boolean;

  /** Returns true when the party has lost. */
  protected monsterTurn(bonusRound: boolean): boolean {
    const over = this.eachMonster(bonusRound);
    this.now = null;
    return over;
  }
  private eachMonster(bonusRound: boolean): boolean {
    this.sneaking = bonusRound;
    for (const x of this.coming) if (x.at === this.rounds) for (; x.n > 0; x.n--) this.callUp(x.name);
    const count = this.n;
    for (let i = 0; i < count; i++) {
      const f = this.foes[i]!;
      if (f.used) continue;
      // A troll gets up again unless fire or acid stopped it.
      if (f.hp <= 0 && f.kit.regen?.burn && f.seared && !f.ashes) {
        // A burn stops a Dire Troll for one turn only.
        f.seared = false;
        continue;
      }
      if (f.hp <= 0 && !(f.kit.regen?.rises && !f.seared && !f.ashes && !this.over())) continue;
      this.foeTurn(f, bonusRound);
      if (f.doomed && f.hp > 0 && --f.doomed === 0) {
        this.say(`${f.label} falls dead`);
        this.slain(f, f.hurtBy);
      }
      if (this.lost()) return true;
    }
    return false;
  }
  private over(): boolean {
    return this.standingFoes(false) + this.standingFoes(true) === 0;
  }

  private foeTurn(f: Foe, bonusRound: boolean): void {
    const { S, L, kit } = { S: this.S, L: this.L, kit: f.kit };
    f.reacted = f.bonused = f.smote = false;
    f.shieldUp = 0;
    f.bitten = null;
    f.turns++;
    this.now = f;
    if (kit.regen) {
      if (!f.seared && f.hp < f.def.hp) {
        S.trick.uses[kit.owner.regen!]!++;
        f.hp = Math.min(f.def.hp, f.hp + kit.regen.n);
        this.regained++;
        this.say(`${f.label} regains hit points: ${f.hp}`);
      }
      f.seared = false;
    }
    if (kit.hunger) f.hungry = this.regained > f.noticed;
    if (f.hp <= 0) return;
    if (f.state & F.GONE) {
      const g = f.grips.find((x) => x.state & F.GONE)!;
      S.spell.turns[g.id]!++;
      if (g.k.maze && this.dice.d(20) + 5 < f.def.int) {
        this.free(f, (x) => x === g);
        this.say(`${f.label} finds its way out`);
      }
      return;
    }
    // It stands up, unless something keeps it from acting.
    if (f.state & F.PRONE && !(f.state & IDLE)) this.free(f, (g) => g.state === F.PRONE);
    if (f.lasting.length) this.inArea(f, "start", S, L);
    if (f.hp <= 0) return;
    const out = f.state !== 0 && this.stopped(f);
    if (f.pending) {
      const name = f.pending;
      f.pending = null;
      if (!out) this.perform(f, name, f.kit.acts[name]!, true);
    }
    // Whoever it holds, wraps or has swallowed.
    for (const c of this.party)
      if (c.ails.length) for (const a of [...c.ails]) if (a.by === f && a.ail.dot?.on === "foe" && !c.dead) this.tick(a, c);
    for (const k in kit.acts) {
      const r = kit.acts[k]!.recharge;
      if (r && !f.uses[k] && this.dice.d(6) >= r) f.uses[k] = 1;
    }
    const busy = !out && this.struggle(f, L);
    this.runOn(f);
    if (!busy && !out && !this.rouse(f)) this.act(f, bonusRound);
    if (f.hp <= 0) return;
    if (f.lasting.length) this.linger(f, busy, S, L);
    if (f.hp <= 0) return;
    const fire = kit.acts["Fire Aura"];
    if (fire) {
      const near = this.someone(2, (c) => c.front || c.crowded);
      if (near.length) S.trick.uses[kit.owner["Fire Aura"]!]!++;
      for (const c of near) this.suffer(f, c, fire.effects[0]!, kit.owner["Fire Aura"]!);
    }
    if (kit.heads) {
      if (f.headsLost > 0 && !f.seared) {
        const n = Math.min(2 * f.headsLost, 9 - f.heads);
        f.heads += n;
        f.hp = Math.min(f.def.hp, f.hp + 20 * n);
        S.trick.uses[kit.owner.heads!]! += n;
        this.say(`${f.label} grows ${n} head${n === 1 ? "" : "s"}: ${f.heads}, ${f.hp} hp`);
      }
      f.headsLost = 0;
      f.seared = false;
    }
    if (f.slowed > 0) f.slowed--;
    if (f.haste > 0) f.haste--;
    if (f.cried > 0) f.cried--;
    f.seen = f.angered = f.hungry = false;
    f.noticed = this.regained;
  }

  /** Up to n different characters the monsters can reach, at random (David: a monster's area hits two). */
  protected someone(n: number, fits: (c: Character) => boolean = () => true): Character[] {
    const list = this.party.filter((c) => this.fair(c) && fits(c));
    while (list.length > n) list.splice((this.dice.next() * list.length) | 0, 1);
    return list;
  }

  private melee(f: Foe): Option | null {
    if (f.state & FAR) return f.def.ranged;
    return f.back && this.standingFoes(false) > 0 ? f.def.ranged : (f.def.melee ?? f.def.ranged);
  }

  private act(f: Foe, bonusRound: boolean): void {
    const { kit, uses } = f;
    let option = this.melee(f);
    const far = (f.state & FAR) !== 0;
    const other = far || option?.ranged ? f.def.rangedToo : f.def.meleeToo;
    if (other && this.dice.next() < 0.5) option = other;
    if (option && !option.attacks[0]!.ranged && this.stranded(f)) option = f.def.ranged ?? option;
    if (!this.party.some(this.fair)) return;
    if (kit.latch && f.latched) {
      this.drink(f);
      return;
    }
    if (kit.battleCry && !f.cried && uses.cry !== 0 && this.n > 1) {
      uses.cry = 0;
      for (let i = 0; i < this.n; i++) if (this.foes[i] !== f) this.foes[i]!.cried = 1;
      this.S.trick.uses[kit.owner.battleCry!]!++;
      this.say(`${f.label} gives a battle cry`);
      return;
    }
    if (kit.haste && this.rounds >= kit.haste && uses.haste !== 0) {
      uses.haste = 0;
      f.haste = 11;
      this.S.trick.uses[kit.owner.haste!]!++;
      this.say(`${f.label} casts Haste`);
      return;
    }
    if (kit.wind && !f.winded && f.hp <= f.def.hp / 2) {
      f.winded = true;
      f.hp += kit.wind;
      this.S.trick.uses[kit.owner.wind!]!++;
      this.say(`${f.label} gets its second wind: ${f.hp} hp`);
      return;
    }
    for (const k in kit.acts) {
      const a = kit.acts[k]!;
      if (a.free && uses[k]! > 0 && (!a.ambush || (bonusRound && !f.charged))) {
        this.perform(f, k, a);
        if (a.uses) uses[k]!--;
      }
    }
    if (!this.party.some(this.fair)) return;
    if (this.bigAction(f, option)) return;
    if (option) this.attack(f, option, bonusRound);
  }

  /** A breath weapon, a spell, a summons: anything that takes the place of its attacks. */
  private bigAction(f: Foe, option: Option | null): boolean {
    const { kit, uses, dice } = { kit: f.kit, uses: f.uses, dice: this.dice };
    if (kit.summons && uses.summons !== 0 && this.summon(f)) return true;
    if (kit.calls && uses.calls !== 0) {
      let pack = 0;
      for (let i = 0; i < this.n; i++) if (this.foes[i]!.def.id === f.def.id && kit.calls.each) {
        this.foes[i]!.uses.calls = 0;
        if (this.foes[i]!.hp > 0) pack++;
      }
      uses.calls = 0;
      const n = dice.d(6) + pack;
      this.coming.push({ at: this.rounds + dice.d(4), name: kit.calls.name, n });
      this.S.trick.uses[kit.owner.calls!]!++;
      this.say(`${f.label} calls ${n} ${kit.calls.name}${n === 1 ? "" : "s"}`);
      return true;
    }
    if (kit.raises && this.party.filter((c) => c.dead && !c.pet).length > this.foes.slice(0, this.n).reduce((t, g) => t + g.raised, 0)) {
      f.raised++;
      this.S.trick.uses[kit.owner.raises!]!++;
      this.call(f, kit.raises);
      return true;
    }
    if (f.def.int >= THINKS) {
      if (this.think(f, option)) return true;
    } else if (this.instinct(f, option)) return true;
    if (f.state & FAR) return false;
    if (kit.consumes || kit.feasts) {
      const t = this.party.find((c) => (kit.feasts ? c.dead && !c.pet && f.fed === 0 : c.hp <= 0 && !c.dead && !c.stone && !(c.state & C.SWALLOWED)));
      if (t && (f.hp < f.def.hp || (kit.consumes && dice.next() < 0.5))) {
        this.S.trick.uses[kit.owner[kit.feasts ? "feasts" : "consumes"]!]!++;
        if (kit.feasts) {
          f.fed++;
          f.hp = Math.min(f.def.hp, f.hp + dice.d(8));
          this.say(`${f.label} feeds on ${t.build.name}`);
        } else if (save(t, "death", 0, {}, dice) < 0) {
          this.die(t, this.S, f.def, this.L);
          f.hp = Math.min(f.def.hp, f.hp + dice.roll(3, 6));
        }
        return true;
      }
    }
    if (kit.touch && (uses.touch ?? kit.touch.n) > 0) {
      let worst: Foe | null = null;
      for (let i = 0; i < this.n; i++) {
        const g = this.foes[i]!;
        if (g.hp > 0 && g.hp < g.def.hp / 2 && !(g.state & (F.GONE | F.ALOFT)) && (!worst || g.hp / g.def.hp < worst.hp / worst.def.hp)) worst = g;
      }
      if (worst && (f.def.int >= THINKS || dice.next() < 0.5)) {
        uses.touch = (uses.touch ?? kit.touch.n) - 1;
        worst.hp = Math.min(worst.def.hp, worst.hp + dice.roll(kit.touch.dice[0], kit.touch.dice[1]));
      this.regained++;
        this.S.trick.uses[kit.owner.touch!]!++;
        this.say(`${f.label} heals ${worst.label}: ${worst.hp} hp`);
        return true;
      }
    }
    if (kit.blesses && (uses.bless ?? kit.blesses) > 0) {
      let worst: Foe | null = null;
      for (let i = 0; i < this.n; i++) if (this.foes[i] !== f && this.foes[i]!.hp > 0 && this.foes[i]!.hp < this.foes[i]!.def.hp / 2) worst = this.foes[i]!;
      if (worst) {
        uses.bless = (uses.bless ?? kit.blesses) - 1;
        worst.hp += dice.d(8);
        this.S.trick.uses[kit.owner.blesses!]!++;
        return true;
      }
    }
    // While it holds someone, it may crush them instead of attacking.
    if (kit.crush && kit.crush.replaces === "" && this.crush(f)) return true;
    if (kit.grab && dice.next() < 0.5) {
      const t = this.pickTarget(f, false, 0);
      if (t && !t.ails.some((a) => a.by === f)) {
        if (kit.grab.keeps && option) this.attack(f, option, false, t);
        this.S.trick.uses[kit.owner.grab!]!++;
        if (t.hp > 0) this.suffer(f, t, kit.grab.effect, kit.owner.grab!);
        return true;
      }
    }
    if (kit.rally === "all" && dice.next() < 0.5 && this.rally(f, option)) return true;
    return false;
  }

  /** What its attacks give in a turn, about: nothing if nobody is in reach. */
  private gives(f: Foe, option: Option | null): number {
    return !option || (!option.attacks[0]!.ranged && this.stranded(f)) ? 0 : option.average * 0.6;
  }
  /** What monsters that do not think it over do with their abilities: whatever comes to mind. */
  private instinct(f: Foe, option: Option | null): boolean {
    const { kit, uses, dice } = { kit: f.kit, uses: f.uses, dice: this.dice };
    const worth = this.gives(f, option);
    // Limited abilities first, as soon as they can do something.
    for (const k in kit.acts) {
      const a = kit.acts[k]!;
      if (a.free || a.uses === 0 || uses[k]! <= 0 || !this.useful(f, k, a)) continue;
      const limited = a.uses !== undefined || a.recharge !== undefined;
      if (!limited && a.reach !== "held") {
        // Otherwise it weighs the ability against its attacks.
        const value = this.value(a, worth);
        if (value < worth / 2 || dice.next() >= value / (value + worth)) continue;
      }
      if (limited) uses[k]!--;
      this.perform(f, k, a);
      return true;
    }
    // A spell it can use again, or a new one.
    const again = f.running.findIndex((r) => SPELLS[r.id]!.again!.action);
    if (again >= 0 && dice.next() < 0.5) {
      const r = f.running[again]!;
      this.say(`${f.label} uses ${SPELLS[r.id]!.name} again`);
      this.blast(f, SPELLS[r.id]!, r.slot, r.from, ABILITIES.length + r.id);
      if (--r.uses <= 0) f.running.splice(again, 1);
      return true;
    }
    if (kit.magic.length && (!kit.magic[0]!.half || dice.next() < 0.5) && this.prepareCast(f)) return true;
    return false;
  }

  // ---- Judgement: what each choice is worth, in points of damage ----

  /** The party's damage a round, about, and each character's part in it. */
  private force(c: Character): number {
    return Math.max(c.main.average * c.attacks * 0.65, c.caster ? 2.5 * c.level : 0);
  }
  private partyForce(): number {
    let n = 0;
    for (const c of this.party) if (this.fair(c)) n += this.force(c);
    // After a few rounds it goes by how much it has really been hurt.
    const round = this.rounds;
    if (round > SEEN) {
      let lost = 0;
      for (let i = 0; i < this.n; i++) lost += this.foes[i]!.def.hp - Math.max(0, this.foes[i]!.hp);
      n = Math.min(n, (1.5 * lost) / round);
    }
    return Math.max(1, n);
  }
  /**
   * How much living longer is worth, 0 to 1. Monsters that will kill the party well before it kills them gain nothing by
   * holding it off: they should get on with it.
   */
  private need = 1;
  private weighNeed(): void {
    let hp = 0;
    for (const c of this.party) if (this.fair(c)) hp += c.hp;
    let own = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0) own += this.foes[i]!.hp;
    this.need = Math.min(1, hp / Math.max(1, this.allForce()) / Math.max(0.5, own / this.partyForce()));
  }
  private worthOf(f: Foe): number {
    if (!f.worth) f.worth = Math.max(1, this.rate(f));
    return f.worth;
  }
  /** Damage only: valuing control by the last control spell would feed on itself. */
  private raw = false;
  /** The damage it can do in a turn, with its attacks or its best ability or spell. Worked out once a fight. */
  private rate(f: Foe): number {
    let top = (this.melee(f)?.average ?? 0) * 0.6;
    if (f.def.int < THINKS) return top;
    this.raw = true;
    for (const k in f.kit.acts) {
      const a = f.kit.acts[k]!;
      if (a.uses !== 0 && a.reach !== "rays" && a.reach !== "ray" && a.reach !== "held") top = Math.max(top, this.actWorth(f, k, a, 0));
    }
    f.kit.magic.forEach((m, i) => {
      for (const name of m.spells) {
        const slot = m.uses ? levelOf(name) : f.slots[i]!.reduce((best, n, l) => (n > 0 ? l + 1 : best), 0);
        if (HEXES[name] || BUFFS[name] || slot < levelOf(name)) continue;
        const s = SPELLS[spellByName.get(name)!]!;
        if (s.parts.length && !s.heal && s.use !== "react") top = Math.max(top, this.spellWorth(f, { name, slot, from: m }, 0));
      }
    });
    this.raw = false;
    return top;
  }
  private allForce(): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && !(this.foes[i]!.state & IDLE)) n += this.worthOf(this.foes[i]!);
    return n;
  }
  /** Rounds the monsters have left, about. */
  private roundsLeft(): number {
    let hp = 0;
    for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0) hp += this.foes[i]!.hp;
    return Math.min(5, Math.max(1, hp / this.partyForce()));
  }
  /** Taking a character out of the fight for some rounds buys the monsters that share of them. */
  private removal(c: Character, rounds: number): number {
    if (this.raw) return 0;
    return (this.force(c) / this.partyForce()) * Math.min(rounds, this.roundsLeft()) * this.allForce() * this.need;
  }
  /** How likely the character is to fail a save. */
  private fails(c: Character, kind: Effect["save"], mod: number, x: { tag?: Tag; edge?: Effect["edge"] } = {}): number {
    if (!kind) return 1;
    if (kind === "STR") return Math.min(0.95, Math.max(0.05, (21 - c.scores.STR) / 20));
    if (kind === "blast" && c.state & LIMP) return 1;
    const t = c.saves[kind];
    const n = t.bonus + mod - c.weak + (x.tag ? (c.ward[x.tag] ?? 0) + (c.charm[x.tag] ?? 0) : 0) + (c.graced ? 1 : 0) + (c.wards & W.BLESS ? 2.5 : 0);
    const p = Math.min(1, Math.max(0, (t.base - n - 1) / 20));
    return x.edge === "all" || c.spellguard ? p * p : p;
  }
  private effectWorth(f: Foe, c: Character, x: Effect, mod = 0): number {
    if (c.elf && (x.noElf || ((x.tag === "charm" || x.tag === "sleep") && x.edge !== "elf"))) return 0;
    if (x.holding && !c.ails.some((a) => a.by === f && a.state & C.HELD)) return 0;
    const p = this.fails(c, x.save, (x.mod ?? 0) + mod, x);
    let v = 0;
    if (x.dmg) v += this.woundWorth(c, average(x.dmg) * shareOf(c, x.dmg[3]), p, x.half ? 0.5 : 0);
    if (x.odd === "zero") v += this.woundWorth(c, c.hp, p);
    else if (x.odd === "unravel") v += this.removal(c, 1) * 0.3;
    else if (x.odd === "die") v += p * (c.hp + this.removal(c, 9));
    else if (x.odd === "mindless") v += (p * this.removal(c, 9)) / 2;
    if (x.worse === "stone" || x.worse === "drop") v += Math.max(0, p - (x.by ?? 0) / 20) * (c.hp + this.removal(c, 9));
    for (const a of [x.ail, x.also]) if (a) {
      if ((c.state & a.state) === a.state) continue;
      let rounds = a.rounds === undefined ? 9 : typeof a.rounds === "number" ? a.rounds : (a.rounds[0] * (a.rounds[1] + 1)) / 2;
      if (a.repeat) rounds = Math.min(rounds, 1 / Math.max(0.1, 1 - p));
      if (a.escape) rounds = Math.min(rounds, 2);
      const cost = COSTS.find(([s]) => a.state & s)?.[1] ?? 0.15;
      v += p * cost * (a.fragile ? 0.7 : 1) * this.removal(c, rounds);
      if (a.dot) v += p * Math.min(c.hp, average(a.dot.dmg) * Math.min(rounds, this.roundsLeft()));
    }
    if (x.then) v += p * this.effectWorth(f, c, x.then, mod);
    return v;
  }
  /** Damage counts for no more than the character has left, and for more if it drops them. */
  private woundWorth(c: Character, n: number, p: number, otherwise = 0): number {
    const one = (d: number) => (d <= 0 ? 0 : Math.min(d, c.hp) + Math.min(1, d / c.hp) ** 2 * this.removal(c, 9));
    return p * one(n) + (1 - p) * one(n * otherwise);
  }
  /** Some chosen, or as many at random. */
  private together(list: number[], n: number, chosen: boolean): number {
    if (list.length <= n) return list.reduce((a, b) => a + b, 0);
    if (!chosen) return (list.reduce((a, b) => a + b, 0) / list.length) * n;
    return list.sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
  }
  private actWorth(f: Foe, name: string, a: Act, attack: number): number {
    if (a.reach === "rays" || a.reach === "ray") return attack * 100;
    if (a.reach === "held") return attack * 50;
    const list = this.party.filter((c) => this.open(f, name, a, c));
    if (a.shots) return !list.length ? 0 : a.effects[0]!.dmg ? a.effects.reduce((t, x) => t + (x.dmg ? average(x.dmg) * 0.6 * (a.shots!.n + a.shots!.d / 2) : 0), 0) : this.together(list.map((c) => this.effectWorth(f, c, a.effects[0]!)), 1, false) * 0.6;
    const each = list.map((c) => a.effects.reduce((t, x) => t + this.effectWorth(f, c, x), 0));
    const blow = a.strikes ? f.def.melee?.attacks.find((x) => x.name === a.strikes) : undefined;
    return this.together(each, a.reach === "all" ? 9 : a.reach === "two" ? 2 : 1, false) * (a.times ?? 1) * (a.delay ? 0.8 : 1) + (blow && !this.stranded(f) ? once(blow) * 0.6 : 0);
  }
  private strikeWorth(c: Character, s: Spell, slot: number, m: Magic): number {
    if (s.special === "kill") return c.hp <= 100 ? c.hp + this.removal(c, 9) : 0;
    const above = slot - s.level;
    let n = s.special === "prismatic" ? 35 : 0;
    for (const p of s.parts) n += ((p.n + (p.up * Math.floor(above / p.per))) * (p.s + 1) / 2 + p.flat) * (p.type === "best" ? 1 : shareOf(c, p.type));
    const p = s.attack ? Math.min(0.95, Math.max(0.05, (21 + m.attack - defence(c)) / 20)) : this.fails(c, s.save ?? undefined, m.mod, { tag: tagOf(s.parts[0]?.type) });
    const v = this.woundWorth(c, n, p, s.half ? 0.5 : 0);
    // A spell that goes on without an action hurts whoever stays, and most step out.
    return v * (s.again ? 1 + Math.min(s.again.uses, this.roundsLeft() - 1) * (s.again.action ? 0.2 : 0.7) : 1);
  }
  private spellWorth(f: Foe, { name, slot, from }: Cast, attack: number): number {
    const h = HEXES[name];
    if (h) {
      const x = h.effect;
      const above = slot - h.level;
      const list = this.party.filter((c) => this.fair(c) && !(x.ail && c.state & (x.ail.state | OUT)) && !this.shuts(c, h.level));
      if (h.reach === "sleep") {
        let pool = (5 + 2 * above) * 4.5;
        let v = 0;
        for (const c of list.sort((a, b) => a.hp - b.hp)) if ((pool -= c.hp) >= 0) v += this.effectWorth(f, c, x);
        return v;
      }
      if (h.reach === "word") return this.together(list.filter((c) => c.hp <= 150).map((c) => this.effectWorth(f, c, x)), 1, false);
      if (h.reach === "holy") return list.filter((c) => c.hp <= 40).reduce((t, c) => t + this.fails(c, "death", from.mod) * (c.hp <= 20 ? c.hp + this.removal(c, 9) : this.removal(c, 9) * 0.6), 0);
      const n = (h.reach === "all" ? 6 : h.reach === "two" ? 2 : h.reach === "three" ? 3 : 1) + Math.floor((h.up ?? 0) * above);
      return this.together(list.map((c) => this.effectWorth(f, c, x, x.save ? from.mod : 0)), n, h.reach === "one");
    }
    if (BUFFS[name]) return this.buffWorth(f, name, slot, attack);
    const s = SPELLS[spellByName.get(name)!]!;
    if (s.special === "dispel") {
      const t = this.spellbound(f);
      return t ? this.worthOf(t) * (t.held || t.state & IDLE ? 2 : 0.5) : 0;
    }
    if (s.heal) {
      const heal = s.heal;
      const above = slot - s.level;
      const n = ((heal.n + heal.up * above) * (heal.s + 1)) / 2 + heal.flat + heal.upFlat * above;
      const hurt = this.foes.slice(0, this.n).filter((g) => g.hp > 0 && g.hp < g.def.hp).sort((a, b) => a.hp / a.def.hp - b.hp / b.def.hp);
      return (heal.all ? hurt : hurt.slice(0, 1)).reduce((t, g) => t + (Math.min(n, g.def.hp - g.hp) / this.partyForce()) * this.worthOf(g) * this.need, 0);
    }
    const n = s.picks > 1 ? s.picks + Math.floor(s.upPicks * (slot - s.level)) : s.area ? 2 : 1;
    const list = this.party.filter((c) => this.fair(c) && !this.shuts(c, s.level)).map((c) => this.strikeWorth(c, s, slot, from));
    return this.together(list, n, !s.area && s.picks <= 1) * Math.max(1, s.rays + s.upRays * (slot - s.level));
  }
  /** Who still lacks this protection, the most dangerous first. */
  private unwarded(f: Foe, name: string, slot: number): Foe[] {
    const b = BUFFS[name]!;
    if (b.kind === "prayer") return this.chant > 0 ? [] : [f];
    const has = (g: Foe) => (b.kind === "images" ? g.images : b.kind === "bless" ? g.blessed : g[b.kind as "veil" | "faith" | "bark" | "globe" | "honed"]) > 0 || (b.kind === "bark" && g.def.ac >= 16);
    const list = b.who === "self" ? [f] : this.foes.slice(0, this.n).filter((g) => g.hp > 0 && !(g.state & (F.GONE | F.DOMINATED)));
    return list.filter((g) => !has(g)).sort((a, c) => this.worthOf(c) - this.worthOf(a)).slice(0, b.who === "three" ? 3 + (b.up ?? 0) * (slot - b.level) : 1);
  }
  private buffWorth(f: Foe, name: string, slot: number, attack: number): number {
    const kind = BUFFS[name]!.kind;
    const on = this.unwarded(f, name, slot);
    if (!on.length) return 0;
    const left = this.roundsLeft();
    let arms = 0;
    let blows = 0;
    for (const c of this.party) if (this.fair(c)) {
      if (!c.caster || c.main.average * c.attacks * 0.65 >= 2.5 * c.level) arms += this.force(c);
      blows += c.attacks;
    }
    arms /= this.partyForce();
    if (kind === "bless" || kind === "prayer") {
      const n = kind === "bless" ? on.reduce((t, g) => t + this.worthOf(g), 0) * 0.15 : this.allForce() * 0.15;
      return n * Math.max(0, left - 1);
    }
    if (kind === "honed") return 9 * 0.6 * (this.melee(f)?.attacks.reduce((t, a) => t + a.count, 0) ?? 0) * Math.max(0, left - 1);
    // Turns it lives longer for the attacks that miss, at what a turn of it is worth.
    const g = on[0]!;
    const lasts = Math.min(6, Math.max(1, g.hp / (this.partyForce() / Math.max(1, Math.min(2, this.activeFoes(false))))));
    const stops = kind === "veil" ? 0.3 * arms : kind === "faith" ? 0.13 * arms : kind === "bark" ? Math.max(0, 16 - g.def.ac) * 0.06 * arms : kind === "globe" ? 0.7 * (1 - arms) : Math.min(0.5, (4 / Math.max(1, blows) / lasts) * arms);
    const each = g === f ? Math.max(attack, this.worthOf(f)) : this.worthOf(g);
    return each * (lasts * (stops / (1 - stops)) * this.need + (kind === "veil" && this.melee(g) ? 0.2 * Math.max(0, lasts - 1) : 0));
  }
  private fortify(f: Foe, name: string, slot: number): void {
    const { kind, rounds } = BUFFS[name]!;
    if (kind === "prayer") {
      this.chant = rounds;
      for (const c of this.party) c.prayedOn = true;
      return;
    }
    for (const g of this.unwarded(f, name, slot)) {
      if (kind === "images") [g.images, g.imaged] = [3, rounds];
      else if (kind === "bless") g.blessed = rounds;
      else g[kind] = rounds;
      this.say(`${name} on ${g.label}`);
    }
  }
  /** An attack that would hit goes for a copy instead: 6 or more on a d20 with three, 8 with two, 11 with one. */
  protected duped(f: Foe, total: number, r: number): boolean {
    if (!f.images || this.dice.d(20) < [99, 11, 8, 6][f.images]!) return false;
    if (r === 20 || total >= 10 + abilityValue("DEX", "ac", Math.min(24, Math.max(3, f.def.dex)))) f.images--;
    this.say(`A mirror image of ${f.label} is struck at`);
    return true;
  }
  /** The monster's Shield, as a reaction to a hit that +5 AC would stop, or to Magic Missile. */
  protected wardsOff(f: Foe, total: number): boolean {
    if (f.shieldUp || total >= this.acOf(f) + 5 || !this.canReact(f)) return false;
    const k = f.kit.magic.findIndex((m, i) => m.spells.includes("Shield") && f.slots[i]!.some((n) => n > 0));
    if (k < 0) return false;
    f.slots[k]![f.slots[k]!.findIndex((n) => n > 0)]!--;
    f.reacted = true;
    f.shieldUp = 5;
    this.S.trick.uses[sourceOf("Shield")]!++;
    this.say(`${f.label} casts Shield`);
    return true;
  }
  /** The best spell it has, with what it is worth. */
  private wisest(f: Foe, most: number, attack = this.worthOf(f)): { cast: Cast | null; v: number } {
    let cast: Cast | null = null;
    let top = 0;
    const weigh = (x: Cast) => {
      if (!this.spellHelps(f, x.name, x.slot)) return;
      const v = this.spellWorth(f, x, attack) * this.guess(f);
      if (v > top) [cast, top] = [x, v];
    };
    f.kit.magic.forEach((m, i) => {
      if (m.uses) for (const name of m.spells) {
        if (f.uses[m.group?.includes(name) ? "group" : name]! > 0 && levelOf(name) <= most) weigh({ name, slot: levelOf(name), from: m });
      } else for (const name of m.spells) {
        let first = true;
        for (let slot = levelOf(name); slot <= Math.min(9, most); slot++) if (f.slots[i]![slot - 1]! > 0) {
          if (first || rises(name, slot)) weigh({ name, slot, from: m });
          first = false;
        }
      }
    });
    return { cast, v: top };
  }
  /** Nobody judges perfectly, so equals do not always do the same thing. */
  private guess(f: Foe): number {
    const off = f.def.int >= 13 ? 0.1 : 0.25;
    return 1 - off + 2 * off * this.dice.next();
  }
  /** Does the best thing it can do besides attacking. False: it attacks. */
  private think(f: Foe, option: Option | null): boolean {
    const { kit, uses } = f;
    const attack = this.gives(f, option);
    this.weighNeed();
    let top = attack;
    let how: (() => void) | null = null;
    for (const k in kit.acts) {
      const a = kit.acts[k]!;
      if (a.free || a.uses === 0 || uses[k]! <= 0 || !this.useful(f, k, a)) continue;
      const v = this.actWorth(f, k, a, attack || 1) * this.guess(f);
      if (v > top) [top, how] = [v, () => {
        if (a.uses !== undefined || a.recharge !== undefined) uses[k]!--;
        this.perform(f, k, a);
      }];
    }
    f.running.forEach((r, i) => {
      const s = SPELLS[r.id]!;
      if (!s.again!.action) return;
      const v = this.together(this.party.filter(this.fair).map((c) => this.strikeWorth(c, s, r.slot, r.from)), s.area ? 2 : 1, !s.area) * this.guess(f);
      if (v > top) [top, how] = [v, () => {
        this.say(`${f.label} uses ${s.name} again`);
        this.blast(f, s, r.slot, r.from, ABILITIES.length + r.id);
        if (--r.uses <= 0) f.running.splice(i, 1);
      }];
    });
    if (kit.magic.length && !this.muted(f)) {
      const { cast, v } = this.wisest(f, 9, top);
      // A blow before it is done can spoil it.
      const whole = 1 - (0.6 * Math.max(0, 21 - f.def.con)) / 20;
      // Once it has seen a spell countered, it does not feed another to someone ready to do it again (David).
      const lands = cast && this.foiled ? whole * (1 - this.answer(cast.slot)) : whole;
      if (cast && v * lands > top) [top, how] = [v * lands, () => {
        f.casting = cast;
        this.say(`${f.label} starts casting ${cast.name}`);
      }];
    }
    if (!how) return false;
    (how as () => void)();
    return true;
  }
  /** The legendary action that gives the most for its cost. */
  private bestPick(f: Foe, list: Pick[]): Pick {
    let best = list[0]!;
    let top = -1;
    this.weighNeed();
    const attacks = (f.def.melee ?? f.def.ranged)?.attacks ?? [];
    const plain = (this.melee(f)?.average ?? 0) * 0.6;
    for (const p of list) {
      let v = plain / 2;
      if ("act" in p) v = this.actWorth(f, p.act, f.kit.acts[p.act]!, plain / 3);
      else if ("spell" in p) v = this.wisest(f, p.spell).v;
      else if ("attack" in p) {
        const a = attacks.find((x) => x.name === p.attack);
        v = a ? once(a) * 0.6 * (p.prone ? 1.3 : 1) : 0;
      } else if ("crush" in p) v = f.kit.crush ? average(f.kit.crush.dmg) : 0;
      else if ("hurl" in p) v = average(p.hurl);
      else if ("recharge" in p) for (const k in f.kit.acts) {
        const a = f.kit.acts[k]!;
        if (a.recharge && !f.uses[k]) v = Math.max(0, ((7 - a.recharge) / 6) * (1 - (7 - a.recharge) / 6) * (this.actWorth(f, k, a, plain) - plain));
      }
      v = (v / p.cost) * this.guess(f);
      if (v > top) [best, top] = [p, v];
    }
    return best;
  }
  /** The one a spell does the most to. */
  private ripest(s: Spell, slot: number, m: Magic): Character[] {
    let best: Character | null = null;
    let top = -1;
    for (const c of this.party) if (this.fair(c)) {
      const v = this.strikeWorth(c, s, slot, m);
      if (v > top) [best, top] = [c, v];
    }
    return best ? [best] : [];
  }

  private crush(f: Foe): boolean {
    const { crush, owner } = f.kit;
    const t = this.party.find((c) => c.hp > 0 && c.ails.some((a) => a.by === f && a.state & C.HELD));
    if (!t || !crush) return false;
    this.S.trick.uses[owner.crush!]!++;
    this.injure(f, t, this.dice.roll(crush.dmg[0], crush.dmg[1]) + crush.dmg[2], owner.crush!, "crushed");
    return true;
  }

  /** Two demons, a second treant, a swarm of crows. */
  private summon(f: Foe): boolean {
    const s = f.kit.summons!;
    const src = f.kit.owner.summons!;
    if (s.crows) {
      // Every scarecrow calls together until a swarm comes: a d6 no higher than the number calling.
      let calling = 0;
      for (let i = 0; i < this.n; i++) {
        const g = this.foes[i]!;
        if (g.def.name === "Swarm of Crows") return false;
        if (g.def === f.def && g.hp > 0) calling++;
      }
      if (f.uses.called === this.rounds) return true;
      for (let i = 0; i < this.n; i++) if (this.foes[i]!.def === f.def) this.foes[i]!.uses.called = this.rounds;
      this.S.trick.uses[src]!++;
      if (this.dice.d(6) <= calling) this.call(f, s.names[0]![0]!);
      return true;
    }
    f.uses.summons = 0;
    this.S.trick.uses[src]!++;
    for (const n of this.dice.pick(s.names)) {
      const g = this.call(f, n);
      if (g && n === f.def.name) g.uses.summons = 0;
    }
    return true;
  }

  private rally(f: Foe, option: Option | null): boolean {
    const mine = option ? Math.max(...option.attacks.map(once)) : 0;
    let best: Attack | null = null;
    let who: Foe | null = null;
    for (let i = 0; i < this.n; i++) {
      const g = this.foes[i]!;
      if (g === f || g.hp <= 0 || (f.def.name === "Death Knight" && g.def.type !== "Undead")) continue;
      for (const a of this.melee(g)?.attacks ?? []) if (once(a) > mine && (!best || once(a) > once(best))) {
        best = a;
        who = g;
      }
    }
    if (!who || !best) return false;
    this.S.trick.uses[f.kit.owner.rally!]!++;
    this.say(`${f.label} orders ${who.label} to attack`);
    const t = this.pickTarget(who, best.ranged, best.hit);
    if (t) this.maul(who, t, best);
    return true;
  }

  /** Does this do anything to someone right now? */
  private useful(f: Foe, name: string, a: Act): boolean {
    if (a.reach === "rays" || a.reach === "ray") return true;
    if (a.reach === "held") return this.party.some((c) => c.hp > 0 && c.ails.some((x) => x.by === f && x.state & C.HELD));
    return this.party.some((c) => this.open(f, name, a, c));
  }
  private open(f: Foe, name: string, a: Act, c: Character): boolean {
    if (a.single && this.party.some((t) => this.holds(f, t))) return false;
    if (a.ambush && !a.free && !this.sneaking) return false; // it is known for a threat
    if (name === "Death Glare" && !f.halved.includes(c)) return false;
    if (name === "Siren Song" && c.front) return false;
    if (!this.fair(c) || (CLOSE.has(name) && this.above(f, c)) || (a.immune && c.immune.includes(this.keyOf(f, name)))) return false;
    if (a.effects.some((x) => x.dmg)) return true;
    const x = a.effects[0]!;
    if (x.odd === "unravel") return c.on.some((w) => w.by !== undefined);
    if (c.elf && (x.tag === "charm" || x.tag === "sleep") && x.edge !== "elf") return false;
    return !x.ail || (c.state & x.ail.state) !== x.ail.state;
  }
  private keyOf = (f: Foe, name: string) => (f.kit.acts[name]!.flock ? 0 : this.foes.indexOf(f) * 1000) + f.kit.owner[name]!;
  /** A rough worth, in points of damage, to weigh against its attacks. */
  private value(a: Act, attack: number): number {
    if (a.reach === "rays") return attack * 100;
    let v = 0;
    for (const x of a.effects) {
      if (x.dmg) v += average(x.dmg) * (x.half ? 0.75 : 0.6) * (a.shots ? a.shots.n + a.shots.d / 2 : 1);
      if (x.ail && x.ail.state & OUT) v += attack;
      else if (x.ail && x.ail.state !== C.PRONE) v += attack / 2;
    }
    return v * (a.reach === "two" ? Math.min(2, this.party.filter(this.fair).length) : a.reach === "all" ? 3 : 1);
  }

  private perform(f: Foe, name: string, a: Act, now = false): void {
    if (a.delay && !now) {
      f.pending = name;
      this.say(`${f.label} begins ${name}`);
      return;
    }
    const src = f.kit.owner[name]!;
    const { dice } = this;
    if (a.reach !== "held" && a.reach !== "rays" && a.reach !== "ray" && !this.party.some((c) => this.open(f, name, a, c))) return;
    this.S.trick.uses[src]!++;
    this.say(`${f.label} uses ${name}`);
    if (a.strikes) {
      const blow = f.def.melee?.attacks.find((x) => x.name === a.strikes);
      const t = blow && !(f.state & FAR) ? this.pickTarget(f, false, blow.hit) : null;
      if (blow && t) this.maul(f, t, blow);
      if (f.hp <= 0) return;
    }
    for (let k = 0; k < (a.times ?? 1); k++) {
      if (a.reach === "rays" || a.reach === "ray") {
        const rays: number[] = [];
        while (rays.length < (a.reach === "ray" ? 1 : 3)) {
          const r = dice.d(10) - 1;
          if (!rays.includes(r)) rays.push(r);
        }
        for (const r of rays) {
          const ray = EYE_RAYS[r]!;
          const t = this.someone(1)[0];
          if (!t) return;
          this.say(`${ray.name} ray at ${t.build.name}`);
          if (ray.hit === undefined || this.rollToHit(f, t, ray.hit, true, false).hit) this.suffer(f, t, ray.effect, src);
        }
        continue;
      }
      let targets: Character[];
      if (a.reach === "held") targets = this.party.filter((c) => c.hp > 0 && c.ails.some((x) => x.by === f && x.state & C.HELD));
      else if (a.reach === "all") targets = this.party.filter((c) => this.open(f, name, a, c));
      else if (a.reach === "two") targets = this.someone(2, (c) => !(CLOSE.has(name) && this.above(f, c)) && !(a.immune && c.immune.includes(this.keyOf(f, name))));
      else {
        const t = this.victim(f, 0);
        targets = t && this.open(f, name, a, t) ? [t] : this.someone(1, (c) => this.open(f, name, a, c));
      }
      if (name === "Extract Brain" || name === "Chain Slam") targets.length = Math.min(1, targets.length);
      if (a.shots) {
        for (let n = a.shots.n + (a.shots.d ? dice.d(a.shots.d) : 0); n > 0; n--) {
          const plain = a.effects[0]!.dmg;
          const t = a.shots.melee ? this.pickTarget(f, false, a.shots.hit) : plain ? this.victim(f, 0) : targets[0];
          if (!t) return;
          const r = this.rollToHit(f, t, a.shots.hit, !a.shots.melee, true);
          this.say(`${f.label} ${r.hit ? "hits" : "misses"} ${t.build.name} (${name}, rolled ${r.r})`);
          if (r.hit && plain) this.injure(f, t, dice.roll(plain[0] * (r.crit ? 2 : 1), plain[1]) + plain[2], src, name);
          if (r.hit) for (const x of a.effects.slice(plain ? 1 : 0)) if (t.hp > 0) this.suffer(f, t, x, src);
        }
        continue;
      }
      for (const c of targets) {
        if (a.reach === "held" && name === "Swallow") cure(c, (x) => x.by === f);
        for (const x of a.effects) if (!this.suffer(f, c, x, src) && a.immune && x.save) {
          c.immune.push(this.keyOf(f, name));
          if (a.brief) c.fleeting.push(this.keyOf(f, name));
        }
      }
    }
  }

  // ---- Attacks ----

  /** The ceiling of this room is too low to fly under, for either side (David). */
  protected low = false;
  /** Out of this monster's reach in the air: a character who flies, unless it is engaged in melee (David). Whoever holds the front line is, and so is anyone who has made a melee attack since its last turn or has this monster next to it already. A monster that flies gets to anyone. */
  private above(f: Foe, c: Character): boolean {
    return aloft(c) && !c.front && !c.closed && !f.def.fly && !this.beside(f, c);
  }
  /** Everyone it could attack is in the air, out of its reach. */
  private stranded(f: Foe): boolean {
    return this.party.every((c) => !this.fair(c) || this.above(f, c));
  }
  /** Does this monster have room to attack this character in melee? Three Medium ones fit around a character, two Large or one Huge (David). */
  private room(f: Foe, c: Character): boolean {
    if (f.at === c) return true;
    if (this.above(f, c)) return false;
    let used = share(f);
    for (let i = 0; i < this.n; i++) {
      const g = this.foes[i]!;
      if (g !== f && g.at === c && this.beside(g, c)) used += share(g);
    }
    return used < 1.01;
  }
  /** Is this monster next to this character? */
  protected beside(f: Foe, c: Character): boolean {
    return f.at === c && f.hp > 0 && !(f.state & (F.GONE | F.FLEEING | FAR));
  }
  /** Whoever it takes on in melee. Null if there is no room next to anyone it can get to. */
  private pickTarget(f: Foe, ranged: boolean, hit: number): Character | null {
    if (ranged) return this.victim(f, 0);
    const t = this.close(f, hit);
    if (t) f.at = t;
    return t;
  }
  private close(f: Foe, hit: number): Character | null {
    let front = 0;
    let back = 0;
    for (const c of this.party) if (this.fair(c)) c.front ? front++ : back++;
    if (front + back === 0) return null;
    const foes = this.activeFoes(false);
    // Nothing living gets past an Antilife Shell to the back line.
    if (this.shell && f.def.type !== "Undead" && f.def.type !== "Construct") return front === 0 ? null : front + back > foes ? this.shield(1, hit, f) : this.victim(f, 1, f);
    // A party that outnumbers the monsters decides who takes their melee attacks (David).
    const pick = (row: Row) => (front + back > foes ? this.shield(row, hit, f) : this.victim(f, row, f));
    if (front === 0) return pick(2);
    // Once past the front line it stays there, unless the party decides.
    const past = f.at !== null && !f.at.front && this.fair(f.at);
    const t = past && front + back <= foes ? null : pick(1);
    if (t || back === 0) return t;
    if (past) return pick(2);
    // With no room at the front line it goes for the back line, and half the time someone gets an opportunity attack (David).
    if (!this.party.some((c) => !c.front && this.fair(c) && this.room(f, c))) return null;
    if (f.kit.flyby && !(this.low && f.def.fly)) this.S.trick.uses[f.kit.owner.flyby!]!++;
    else if (this.dice.next() < SETTINGS.slipHit) {
      const near = this.party.filter((c) => c.front && this.fair(c));
      while (near.length && !this.swipe(near.splice((this.dice.next() * near.length) | 0, 1)[0]!, f));
      if (f.hp <= 0) return null;
    }
    return pick(2);
  }

  private attack(f: Foe, option: Option, bonusRound: boolean, at: Character | null = null): void {
    const { kit, dice } = { kit: f.kit, dice: this.dice };
    if (f.def.once) f.used = true;
    const steeredOut = () => this.party.filter(this.fair).length > this.activeFoes(false);
    let t = at;
    const melee = !option.attacks[0]!.ranged;
    if (kit.charge && melee) {
      if (kit.charge.dive && this.low) f.rushed = true;
      else if (kit.charge.dive) {
        // It flies off and dives again, past the weapons of whoever it was fighting (David). With Flyby nobody gets to strike: specific beats general (David).
        if (!(f.state & (F.RESTRAINED | F.PRONE)) && f.slowed <= 0) {
          for (const c of this.party) if (this.beside(f, c) || c.near === f) {
            if (kit.flyby) this.S.trick.uses[kit.owner.flyby!]!++;
            else this.swipe(c, f);
            c.near = null;
            if (f.hp <= 0) return;
          }
          f.at = null;
          f.charged = f.rushed = false;
        }
      } else if (this.acted) f.rushed = true; // the party got to it first, so there is no run-up (David)
    }
    // Its jaws are locked, or it blinks: not both, as it would have to let go.
    const locked = kit.locks ? (this.party.find((c) => c.hp > 0 && this.holds(f, c)) ?? null) : null;
    if (locked) t = locked;
    if (kit.blinks && !locked && !(f.state & F.RESTRAINED) && dice.d(12) >= kit.blinks.from) {
      f.blinked = true;
      this.say(`${f.label} blinks`);
    }
    let gored = false;
    let crushed = false;
    let first = true;
    let left = f.slowed > 0 ? 1 : Infinity;
    let swap = kit.instead && dice.next() < 0.5;
    let rally = kit.rally === "one" && dice.next() < 0.5;
    let trampled = false;
    let raging = kit.rampage ?? false;
    const landed = new Map<Character, number>();
    const downs = this.downs;
    // Whoever its harpoon caught earlier is next to it by now.
    const reeled = kit.harpoon ? this.party.filter((c) => this.holds(f, c)) : [];
    for (const a of option.attacks) {
      const mouthful = kit.clutch ? this.party.filter((c) => c.hp > 0 && this.holds(f, c)) : [];
      const count = f.heads && a.name === "bite" ? f.heads : kit.clutch?.hand === a.name ? a.count - mouthful.length : kit.clutch?.mouth === a.name ? Math.max(1, mouthful.length) : a.count;
      if (kit.harpoon && kit.harpoon !== a.name && t && !t.front && !reeled.includes(t)) t = null;
      for (let k = 0; k < count && left > 0; k++, left--) {
        if (f.hp <= 0) return;
        const prey = f.prey;
        if (prey && !a.ranged && !steeredOut() && !prey.dead && !prey.stone && prey.hp <= 0) {
          this.finish(f, prey, a);
          continue;
        }
        f.prey = null;
        if (!t || !this.fair(t)) t = kit.harpoon === a.name ? this.victim(f, 0) : this.pickTarget(f, a.ranged, a.hit);
        if (!t) {
          if (f.hp <= 0 || a.ranged) return;
          if (first && f.def.ranged && f.def.ranged !== option) return this.attack(f, f.def.ranged, bonusRound);
          this.say(`${f.label} cannot get to anyone`);
          return;
        }
        if (gored && kit.charge?.extra?.replaces === a.name) continue;
        // Its claws are busy with whoever it hugs (David).
        if (kit.combo?.clasps && kit.combo.on === a.name && this.party.some((c) => !c.dead && c.ails.some((x) => x.by === f && x.src === kit.owner.combo))) continue;
        // The beak only at someone held, and so on.
        const need = kit.needs?.[a.name];
        let on = t;
        if (need) {
          const held = this.party.find((c) => c.hp > 0 && c.state & need && !(c.state & C.SWALLOWED) && (need === C.PARALYZED || c.ails.some((x) => x.by === f && x.state & need)));
          if (!held) continue;
          on = held;
        }
        if (locked && kit.locks !== a.name) continue;
        if (locked) on = locked;
        if (kit.busy === a.name && this.party.some((c) => !c.dead && this.holds(f, c))) continue;
        if (kit.clutch?.mouth === a.name && mouthful[k] && mouthful[k]!.hp > 0) on = mouthful[k]!;
        if (kit.crush?.replaces === a.name) {
          if (crushed || this.crush(f)) {
            crushed = true;
            continue;
          }
        }
        if (kit.grip === a.name && this.party.some((c) => !c.dead && c.ails.some((x) => x.by === f && x.state & (C.HELD | C.SWALLOWED) && x.src === kit.owner.grip))) {
          if (a.name === "bite" && f.def.name !== "Giant Frog" && !kit.regrips) continue;
          if (a.name === "bite" && !kit.regrips) return;
          const same = this.party.find((c) => c.hp > 0 && c.ails.some((x) => x.by === f && x.state & C.HELD));
          if (!same || f.def.name === "Balor") continue;
          on = same;
        }
        if (kit.apart && a.name === "tail") {
          const not = (c: Character) => (kit.apart === "bitten" ? f.bitten === c : this.holds(f, c));
          if (not(on)) {
            const others = this.party.filter((c) => this.fair(c) && !not(c) && c.front && !this.above(f, c));
            if (!others.length) continue;
            on = dice.pick(others);
          }
        }
        if (a.name === "bite") f.bitten = on;
        if (rally && this.rally(f, option)) {
          rally = false;
          continue;
        }
        if (swap && !(on.state & (C.PRONE | C.FRIGHTENED))) {
          swap = false;
          this.S.trick.uses[kit.owner.instead!]!++;
          this.suffer(f, on, kit.instead!.effect, kit.owner.instead!);
          continue;
        }
        if (kit.trample && !trampled && a.name === kit.trample.on && on.state & C.PRONE) {
          trampled = true;
          this.S.trick.uses[kit.owner.trample!]!++;
          this.suffer(f, on, kit.trample.effect, kit.owner.trample!);
          continue;
        }
        const x = kit.charge?.extra;
        if (first && x?.swap && !f.charged && !f.rushed && !a.ranged) {
          first = false;
          if (this.gore(f, on, x) && on.hp > 0) this.suffer(f, on, { save: "STR", ail: { state: C.PRONE } }, kit.owner.charge!);
          continue;
        }
        const fresh = !f.rushed;
        const hit = this.maul(f, on, a, first, bonusRound, k, locked === on);
        if (hit && fresh && f.rushed) gored = true;
        if (f.hp <= 0) return; // burned by a Fire Shield
        first = false;
        if (kit.wide === a.name) for (const c of this.someone(2, (c) => c !== on && c.front === on.front && !this.above(f, c))) this.maul(f, c, a, false, bonusRound);
        if (hit && kit.combo?.on === a.name) landed.set(on, (landed.get(on) ?? 0) + 1);
        if (hit && kit.latch && on.hp > 0) {
          f.latched = on;
          f.drank = 0;
          return;
        }
      }
    }
    f.charged = true;
    if (kit.combo) for (const [c, n] of landed) if (n >= 2 && c.hp > 0 && !this.party.some((x) => x.ails.some((y) => y.by === f))) {
      this.S.trick.uses[kit.owner.combo!]!++;
      this.suffer(f, c, kit.combo.effect, kit.owner.combo!);
    }
    const best = option.attacks[option.attacks.length - 1]!;
    if (raging && this.downs > downs && !best.ranged) {
      raging = false;
      this.S.trick.uses[kit.owner.rampage!]!++;
      const c = this.pickTarget(f, false, best.hit);
      if (c) this.maul(f, c, best);
    }
    if (f.haste > 0) {
      const c = this.pickTarget(f, false, best.hit);
      if (c) this.maul(f, c, best);
    }
  }
  private gore(f: Foe, c: Character, x: { hit: number; dmg: Dmg }): boolean {
    const src = f.kit.owner.charge!;
    this.S.trick.uses[src]!++;
    const r = this.rollToHit(f, c, x.hit, false, true);
    if (r.hit) this.injure(f, c, this.dice.roll(x.dmg[0] * (r.crit ? 2 : 1), x.dmg[1]) + x.dmg[2], src, "charge");
    return r.hit;
  }

  /** A stirge drinks until it is full or pulled off. */
  private drink(f: Foe): void {
    const c = f.latched!;
    const src = f.kit.owner.latch!;
    if (c.hp <= 0 || !this.fair(c) || check(c, "STR", this.dice)) {
      f.latched = null;
      return;
    }
    const { dmg, limit, feeds } = f.kit.latch!;
    const n = this.dice.roll(dmg[0], dmg[1]);
    this.S.trick.uses[src]!++;
    this.injure(f, c, n, src, "blood drain");
    f.drank += n;
    if (feeds) {
      f.hp = Math.min(f.def.hp, f.hp + n);
      this.regained++;
    }
    if (f.drank >= limit || c.hp <= 0) {
      this.say(`${f.label} flies off, full`);
      f.hp = 0;
    }
  }

  /** The standing character in the row who can take the most of these attacks. */
  private shield(row: Row, hit: number, by: Foe | null = null): Character | null {
    let best: Character | null = null;
    let most = 0;
    for (const c of this.party) {
      if (!this.fair(c) || !inRow(c, row) || (by && !this.room(by, c))) continue;
      const lasts = c.hp / Math.min(19, Math.max(1, 21 + hit - defence(c)));
      if (lasts > most) {
        most = lasts;
        best = c;
      }
    }
    return best;
  }

  /** Who a monster attacks, by its Intelligence (David). Ties are random. Only standing characters in the row count. */
  protected victim(f: Foe, row: Row, by: Foe | null = null): Character | null {
    const int = f.def.int;
    if (int <= 5) {
      // 1 and 2: whoever is nearest, until they fall. 3 to 5: whoever hurt it last.
      const c = int <= 2 ? f.mark : f.hurtBy;
      if (c && this.fair(c) && inRow(c, row) && !(by && !this.room(by, c))) return c;
    }
    let best: Character | null = null;
    let top = -Infinity;
    let ties = 0;
    for (const c of this.party) {
      if (!this.fair(c) || !inRow(c, row) || (by && !this.room(by, c))) continue;
      let score = int <= 2 ? (c.front ? 1 : 0) : int <= 5 ? 0 : int <= 8 ? -defence(c) : (c.caster ? 1 : 0) - c.hp / c.maxHp / 2;
      // Clever monsters leave alone whoever an attack would only wake.
      if (int >= 6 && c.state & C.TRANCE) score -= 100;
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
  private finish(f: Foe, c: Character, a: Attack): void {
    const { S, L } = this;
    const r = Math.max(this.dice.d(20), this.dice.d(20));
    const hit = r === 20 || (r > 1 && r + a.hit >= defence(c));
    if (L) L(`    ${f.label} ${hit ? "mauls" : "misses"} the fallen ${c.build.name} (${a.name}, rolled ${r})`);
    if (!hit) return;
    if (!c.dying) {
      c.dying = true;
      c.successes = c.failures = 0;
    }
    if (c.failures + 2 >= 3) S.finishedOff++;
    this.fail(c, 2, S, f.def, L);
  }

  /** Advantage for a monster's attack: above 0 yes, below 0 the opposite. */
  private edge(f: Foe, c: Character, ranged: boolean, first: boolean, rush: boolean): number {
    let up = c.reckless || (c.frenzy && !ranged) || (c.state & EXPOSED) !== 0 || (!ranged && (c.state & C.PRONE) !== 0) || f.cried > 0 || rush || (f.veil > 0 && !(f.state & F.OUTLINED));
    const { sees } = f.def;
    let down = (c.wards !== 0 && ((c.wards & (sees ? HARD_TO_HIT & ~FOOLS : HARD_TO_HIT)) !== 0 || ((c.wards & W.HOLY) !== 0 && UNNATURAL.includes(f.def.type)) || ((c.wards & W.BANISH) !== 0 && OUTLANDISH.includes(f.def.type)))) || (!sees && (c.veiled || c.unseen)) || (c.dodges && c.hp > 0 && !(c.state & (OUT | PINNED))) || (ranged && (c.state & C.PRONE) !== 0) || (f.state !== 0 && ((f.state & UNSTEADY) !== 0 || ((f.state & F.DUELLING) !== 0 && !f.grips.some((g) => g.state & F.DUELLING && g.by === c))));
    if (!up && !ranged) up = gazes(f) && f.def.name !== "Bodak";
    if (f.kit.anger && !this.reacting) {
      if (f.angered) up = true;
      else down = true;
    }
    up ||= f.hungry;
    if (!up)
      for (const k of f.kit.edge) {
        if (k === "reckless") up = !ranged;
        else if (k === "hurt") up = c.hp < c.maxHp;
        else if (k === "weak") up = (c.state & C.PRONE) !== 0 || c.hp <= c.maxHp / 2;
        else if (k === "bloodied") up = f.hp <= f.def.hp / 2;
        else if (k === "first") up = first;
        else if (k === "emerges") up = f.turns === 1;
        else if (k === "grudge") up = f.grudge === c;
        else if (k === "pack") up = !ranged && this.allyBeside(f, c);
        else if (k === "duel") up = !ranged && !this.allyBeside(f, c);
        if (up) {
          this.S.trick.uses[f.kit.owner[k]!]!++;
          break;
        }
      }
    if (!up && !ranged && this.n > 1)
      for (let i = 0; i < this.n; i++) {
        const l = this.foes[i]!;
        if (l !== f && l.hp > 0 && l.kit.leads?.pack && l.kit.leads.who === f.def.name) up = this.allyBeside(f, c);
      }
    return (up ? 1 : 0) - (down ? 1 : 0);
  }
  /** Is another monster next to this character? */
  private allyBeside(f: Foe, c: Character): boolean {
    for (let i = 0; i < this.n; i++) if (this.foes[i] !== f && this.beside(this.foes[i]!, c)) return true;
    return false;
  }
  private rollToHit(f: Foe, c: Character, bonus: number, ranged: boolean, first: boolean, rush = false, warded = false): { hit: boolean; crit: boolean; r: number; edge: number } {
    const edge = this.edge(f, c, ranged, first, rush) - (warded ? 1 : 0);
    let r = this.dice.d(20);
    const once = r;
    if (edge) r = edge > 0 ? Math.max(r, this.dice.d(20)) : Math.min(r, this.dice.d(20));
    const top = r >= (f.kit.crit ?? 20);
    const plain = c.ac + c.parry - (c.state & C.SLOWED ? 2 : 0);
    const guarded = c.wards !== 0 || c.shieldUp > 0;
    const ac = guarded ? plain + defence(c) - c.ac : plain;
    // Aura of Protection: evil and summoned creatures fighting the front line are within 10 feet of a Paladin there.
    const awed = this.halo.length > 0 && !ranged && c.front && (f.def.evil || f.called) && this.halo.some((p) => p.hp > 0);
    const total = r + bonus - (f.state & F.BANED ? this.dice.d(4) : 0) + (this.n > 1 ? this.boost(f) : 0) - (this.prayer > 0 ? 1 : 0) - (awed ? 1 : 0) + (f.blessed > 0 ? this.dice.d(4) : 0) + (this.chant > 0 ? 1 : 0);
    let hit = r === 20 || (r > 1 && total >= ac);
    if (awed && !hit && r > 1 && total + 1 >= ac) this.S.aura++;
    if (guarded && !hit && r > 1) {
      // For the totals: what stopped this one.
      if (total >= plain) for (const w of armouring(c)) this.S.spell.landed[w.id]!++;
      if (total >= plain && c.shieldUp) this.S.spell.landed[SHIELD]!++;
      if (edge < 0 && once > r && total + once - r >= ac) for (const w of c.on) if (w.state & (HARD_TO_HIT | W.HOLY | W.BANISH)) this.S.spell.landed[w.id]!++;
    }
    if (hit && c.images > 0 && !f.def.sees) {
      // A d20 for whether it goes for a copy: 6 or more with three, 8 with two, 11 with one.
      if (this.dice.d(20) >= [99, 11, 8, 6][c.images]!) {
        if (total >= 10 + c.bonuses.ac || r === 20) c.images--;
        this.S.spell.landed[IMAGE]!++;
        this.say(`${f.label} strikes at a mirror image of ${c.build.name}`);
        if (!c.images) lapse(c, (w) => w.state === W.IMAGES);
        hit = false;
      }
    }
    if (hit && r < 20 && c.ready.length > 0 && !c.shieldUp && c.ready.includes(SHIELD) && total < Math.max(ac, plain + 5 + defence(c) - c.ac) && this.shields(c)) hit = false;
    if (!hit && this.bend(f)) return this.rollToHit(f, c, bonus, ranged, first, rush, warded);
    if (hit) c.veiled = false;
    return { hit, crit: hit && !c.solid && (top || (!ranged && (c.state & HELPLESS) !== 0)), r, edge };
  }

  /** Paladins with an Aura of Protection. */
  protected readonly halo: Character[] = [];
  /** Rounds of Prayer left: -1 to the monsters' attacks, damage and saves. */
  protected prayer = 0;
  protected prayedBy: Character | null = null;
  /** The same from the monsters' side. */
  protected chant = 0;
  /** Shield, as a reaction to a hit it would stop. */
  protected abstract shields(c: Character): boolean;
  /** A Druid returns to its own form. */
  protected abstract unshape(c: Character): void;
  /** Fire Shield burns whoever hits in melee. */
  protected abstract scorch(c: Character, f: Foe): void;

  /** One attack. Returns true if it hit. */
  protected maul(f: Foe, c: Character, a: Attack, first = false, bonusRound = false, k = 0, sure = false): boolean {
    const { dice, S, L } = this;
    const { kit } = f;
    const rush = kit.charge && !f.charged && !f.rushed && (kit.charge.on === a.name || (kit.charge.on === "bite" && !kit.charge.dmg)) ? kit.charge : null;
    if (rush) f.rushed = true;
    const blink = kit.blinks && f.blinked ? kit.blinks : null;
    f.blinked = false;
    const roll = sure ? { hit: true, crit: false, r: 0, edge: 0 } : this.rollToHit(f, c, a.hit + (rush?.hit ?? 0), a.ranged, first, !!rush?.edge || !!blink, a.ranged && this.gale > 0);
    const wrapped = (c.state & C.WRAPPED) !== 0 && a.name === "bite" && c.ails.some((x) => x.by === f);
    if (!roll.hit && !wrapped) {
      if (L) L(`    ${f.label} misses ${c.build.name} (${a.name}, rolled ${roll.r})`);
      return false;
    }
    if (a.ranged && (c.wards & W.ARROWS || c.catches) && isMissile(a)) {
      if (c.wards & W.ARROWS && !f.def.abilities.some((x) => /^Magic (Weapons|Attacks)/.test(x))) {
        S.spell.landed[c.on.find((w) => w.state === W.ARROWS)!.id]!++;
        return false;
      }
      if (c.catches && c.countered !== this.rounds && !this.dulled(c) && !(c.state & (OUT | C.SWALLOWED))) {
        c.countered = this.rounds;
        const glove = c.things.find((x) => x.device.catches);
        if (glove) S.thing.uses[glove.device.id]!++;
        if (L) L(`    ${c.build.name} catches ${f.label}'s missile (${a.name})`);
        return false;
      }
    }
    const unready = bonusRound ? kit.ambush : undefined;
    const crit = roll.crit || (!!unready?.crit && !c.solid);
    const x = crit ? 2 : 1;
    let dmg = a.flat;
    /** The part that is not weapon damage. */
    let sup = 0;
    if (kit.swarm && f.hp <= f.def.hp / 2) for (const d of kit.swarm) dmg += dice.roll(d[0] * x, d[1]);
    else if (c.soak || c.guise || c.wards & (W.STONE | OTHERS)) {
      const soak = c.soak ?? {};
      // The items that resist weapons resist all three kinds. Stoneskin does not add to them, and only works on nonmagical attacks.
      const stone = (c.wards & W.STONE) !== 0 && !f.def.abilities.some((x) => /^Magic (Weapons|Attacks)/.test(x));
      const physical = Math.min(soak.slashing ?? 1, stone ? 0.5 : 1);
      if (stone) this.S.spell.landed[c.on.find((w) => w.state === W.STONE)!.id]!++;
      dmg = a.flat * physical;
      a.dice.forEach((d, i) => {
        const n = dice.roll(d[0]! * x, d[1]!) * (a.other?.[i] ? shareOf(c, a.other[i]!) : physical);
        dmg += n;
        if (a.other?.[i]) sup += n;
      });
      dmg = Math.floor(dmg);
    } else for (let i = 0; i < a.dice.length; i++) {
      const n = dice.roll(a.dice[i]![0]! * x, a.dice[i]![1]!);
      dmg += n;
      if (a.other?.[i]) sup += n;
    }
    if (this.prayer > 0) dmg--;
    if (dmg < 0) dmg = 0;
    if (kit.feeds && !a.ranged) {
      if (f.fury) this.tally(kit.owner.feeds!, f.fury);
      dmg += f.fury;
      f.fury = Math.min(kit.feeds, f.fury + 1);
    }
    if (unready && (first || unready.times)) {
      const more = unready.times ? dmg * (unready.times - 1) : unready.dmg ? dice.roll(unready.dmg[0] * x, unready.dmg[1]) : 0;
      dmg += more;
      this.tally(kit.owner.ambush!, more);
    }
    if (rush) {
      const more = rush.dmg ? dice.roll(rush.dmg[0] * x, rush.dmg[1]) : 0;
      dmg += more;
      this.tally(kit.owner.charge!, more);
    }
    if (blink) {
      const more = dice.roll(blink.dmg[0] * x, blink.dmg[1]);
      dmg += more;
      this.tally(kit.owner.blinks!, more);
    }
    const b = kit.bonus;
    if (b && !a.ranged && (!b.on || b.on === a.name) && (b.every || !f.bonused) && (b.when === "edge" ? roll.edge > 0 : b.when === "hurt" ? c.hp < c.maxHp : b.when === "prone" ? (c.state & C.PRONE) !== 0 : b.when === "ally" ? this.allyBeside(f, c) : f.hp > f.def.hp / 2)) {
      const more = dice.roll(b.dmg[0] * x, b.dmg[1]);
      f.bonused = true;
      dmg += more;
      this.tally(kit.owner.bonus!, more);
    }
    if (kit.anger && f.angered && !this.reacting && !f.bonused) {
      f.bonused = true;
      const more = this.soften(c, kit.anger[3], dice.roll(kit.anger[0] * x, kit.anger[1]));
      dmg += more;
      this.tally(kit.owner.anger!, more);
    }
    if (kit.sups === a.name) {
      if (f.hungry && kit.hunger) {
        const more = this.soften(c, kit.hunger[3], dice.roll(kit.hunger[0] * x, kit.hunger[1]));
        dmg += more;
        sup += more;
        this.tally(kit.owner.hunger!, more);
      }
      this.S.trick.uses[kit.owner.sups!]!++;
      f.hp = Math.min(f.def.hp, f.hp + Math.floor(sup));
      this.regained++;
    }
    if (kit.smite && !a.ranged && !f.smote && (f.uses.smite ?? kit.smite.n) > 0) {
      f.smote = true;
      f.uses.smite = (f.uses.smite ?? kit.smite.n) - 1;
      const { dmg: s } = kit.smite;
      const more = this.soften(c, s[3], dice.roll(s[0] * x, s[1]));
      dmg += more;
      this.tally(kit.owner.smite!, more);
    }
    if (f.honed > 0) dmg += this.soften(c, "radiant", dice.roll(2 * x, 8));
    if (this.chant > 0) dmg++;
    if (f.share !== 1) dmg = Math.floor(dmg * f.share);
    if (f.state & F.ENFEEBLED && !a.ranged) dmg >>= 1;
    const dealt = Math.min(dmg, c.hp);
    if (L) L(`    ${f.label} hits ${c.build.name} for ${dmg}${crit ? " (critical)" : ""} (${a.name}), ${Math.max(0, c.hp - dmg)} hp left`);
    const log = this.L;
    this.L = null;
    this.back = null;
    this.injure(f, c, dmg, -1, a.name);
    this.L = log;
    this.farewell();
    if (this.back) this.say(`${(this.back as Foe).label} returns`);
    if (c.wards & W.FIRE && !a.ranged && f.hp > 0) this.scorch(c, f);
    if (c.hp <= 0) {
      if (L && !c.dead) L(`    ${c.build.name} falls`);
      if (L && c.dead && !c.pet) L(`    ${c.build.name} DIES`);
      // A phase spider's bite leaves those it drops stable.
      if (kit.hit.some((r) => r.on === a.name && r.effect.odd === "stable")) c.dying = false;
      return true;
    }
    for (const r of kit.hit) {
      if (r.on !== a.name && !(k === 0 && r.on === `${a.name}#1`)) continue;
      if (r.crit && !crit) continue;
      const id = riderId.get(r)!;
      S.trick.uses[id]!++;
      this.suffer(f, c, r.effect, id, dealt);
      if (c.hp <= 0) return true;
    }
    if (rush) {
      if (rush.prone) this.suffer(f, c, { save: "STR", ail: { state: C.PRONE } }, kit.owner.charge!);
      if (rush.again) for (let n = rush.rakes ?? 1; n > 0 && c.hp > 0 && f.hp > 0; n--) this.maul(f, c, a, false, false, 1);
      else if (rush.extra && c.hp > 0) this.gore(f, c, rush.extra);
    }
    return true;
  }
  private tally(src: number, dmg: number): void {
    this.S.trick.uses[src]!++;
    this.S.trick.damage[src]! += dmg;
  }

  // ---- Legendary actions ----

  /** After the party's side has acted. Picks at random among what would do something. */
  protected legends(): void {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      const l = f.kit.legend;
      if (!l || f.hp <= 0 || f.state & (IDLE | F.DOMINATED)) continue;
      this.now = f;
      let left = l.n;
      const src = f.kit.owner.legend!;
      while (left > 0 && f.hp > 0 && this.party.some(this.fair)) {
        const list = l.picks.filter((p) => p.cost <= left && this.ready(f, p));
        if (!list.length) break;
        const p = f.def.int >= THINKS ? this.bestPick(f, list) : this.dice.pick(list);
        left -= p.cost;
        this.S.trick.uses[src]!++;
        this.say(`${f.label} takes a legendary action`);
        this.legend(f, p);
      }
    }
    this.now = null;
  }
  private ready(f: Foe, p: Pick): boolean {
    if ("act" in p) return this.useful(f, p.act, f.kit.acts[p.act]!);
    if ("crush" in p) return this.party.some((c) => c.hp > 0 && c.ails.some((a) => a.by === f && a.state & C.HELD));
    if ("recharge" in p) return Object.keys(f.kit.acts).some((k) => f.kit.acts[k]!.recharge && !f.uses[k]);
    if ("spell" in p) return this.spellFor(f, p.spell, true) !== null;
    if ("command" in p) return this.n > 1;
    if ("attack" in p && f.kit.grip === p.attack) return !this.party.some((c) => c.ails.some((a) => a.by === f && a.state & (C.HELD | C.SWALLOWED) && a.src === f.kit.owner.grip));
    return true;
  }
  private legend(f: Foe, p: Pick): void {
    if ("act" in p) this.perform(f, p.act, f.kit.acts[p.act]!);
    else if ("crush" in p) this.crush(f);
    else if ("recharge" in p) {
      for (const k in f.kit.acts) if (f.kit.acts[k]!.recharge && !f.uses[k] && this.dice.d(6) >= f.kit.acts[k]!.recharge!) f.uses[k] = 1;
    } else if ("spell" in p) this.cast(f, (f.def.int >= THINKS ? this.wisest(f, p.spell).cast : null) ?? this.spellFor(f, p.spell, true)!);
    else if ("command" in p) this.rally(f, null);
    else if ("hurl" in p) {
      const src = f.kit.owner["Hold and Hurl"]!;
      const t = this.party.find((c) => c.hp > 0 && c.ails.some((a) => a.by === f && a.state & C.HELD));
      if (t) {
        this.S.trick.uses[src]!++;
        cure(t, (a) => a.by === f);
        this.injure(f, t, this.dice.roll(p.hurl[0], p.hurl[1]) + p.hurl[2], src, "hurled");
      } else this.perform(f, "Hold and Hurl", f.kit.acts["Hold and Hurl"]!);
    } else {
      const a = (f.def.melee ?? f.def.ranged)?.attacks.find((x) => x.name === p.attack);
      const t = a && this.pickTarget(f, a.ranged, a.hit);
      if (!a || !t || (f.state & FAR && !a.ranged)) return;
      if (this.maul(f, t, a) && p.prone && t.hp > 0) this.suffer(f, t, { save: "STR", ail: { state: C.PRONE } }, f.kit.owner.legend!);
    }
  }

  // ---- Monsters' spells ----

  /** Chooses a spell to announce. It takes effect after everyone who is not casting has acted, like the party's. */
  private prepareCast(f: Foe): boolean {
    if (this.muted(f)) return false;
    const c = this.spellFor(f, 9, false);
    if (!c) return false;
    f.casting = c;
    this.say(`${f.label} starts casting ${c.name}`);
    return true;
  }
  /** The highest slot left first, and a random spell among those that would do something with it. */
  private spellFor(f: Foe, most: number, legendary: boolean): Cast | null {
    const list: Cast[] = [];
    f.kit.magic.forEach((m) => {
      if (!m.uses) return;
      for (const s of m.spells) {
        const left = f.uses[m.group?.includes(s) ? "group" : s]!;
        if (left > 0 && levelOf(s) <= most && this.spellHelps(f, s, levelOf(s))) list.push({ name: s, slot: levelOf(s), from: m });
      }
    });
    // Innate spells it can cast all day compete with its attacks.
    if (list.length && (legendary || f.uses[list[0]!.name] !== Infinity || this.dice.next() < 0.5)) return this.dice.pick(list);
    list.length = 0;
    for (let slot = Math.min(9, most); slot > 0; slot--) {
      f.kit.magic.forEach((m, i) => {
        if (m.uses || !(f.slots[i]![slot - 1]! > 0)) return;
        for (const s of m.spells) {
          const l = levelOf(s);
          if (l > slot || (l < slot && !rises(s, slot)) || !this.spellHelps(f, s, slot)) continue;
          list.push({ name: s, slot, from: m });
        }
      });
      if (list.length) return this.dice.pick(list);
    }
    // Lower spells that gain nothing from a higher slot, once those are all that is left.
    f.kit.magic.forEach((m, i) => {
      if (m.uses) return;
      for (const s of m.spells) for (let l = levelOf(s); l <= Math.min(9, most); l++) if (f.slots[i]![l - 1]! > 0) {
        if (this.spellHelps(f, s, l)) list.push({ name: s, slot: l, from: m });
        break;
      }
    });
    return list.length ? this.dice.pick(list) : null;
  }
  private spellHelps(f: Foe, name: string, slot: number): boolean {
    const h = HEXES[name];
    if (h) {
      if (h.reach === "word") return this.party.some((c) => this.fair(c) && c.hp <= 150 && !(c.state & C.STUNNED));
      if (h.reach === "holy") return this.party.some((c) => this.fair(c) && c.hp <= 40);
      const x = h.effect;
      const alone = this.party.filter(this.fair).length;
      // Shutting everyone away only puts the fight off.
      if (x.ail && x.ail.state & C.GONE && !x.save && alone <= (h.reach === "two" ? 2 : 1)) return false;
      return this.party.some((c) => this.fair(c) && !(c.elf && (x.tag === "charm" || x.tag === "sleep")) && !(c.state & ((x.ail?.state ?? 0) | OUT)) && (h.reach !== "sleep" || c.hp <= 5 * 8 + 16 * (slot - 1))) && alone > 0;
    }
    if (BUFFS[name]) return this.unwarded(f, name, slot).length > 0;
    const s = SPELLS[spellByName.get(name)!]!;
    if (s.special === "dispel") return this.spellbound(f) !== null;
    if (s.use === "react" || s.use === "guard" || s.use === "weapon" || s.use === "summon") return false;
    if (s.use === "heal") {
      for (let i = 0; i < this.n; i++) if (this.foes[i]!.hp > 0 && this.foes[i]!.hp < this.foes[i]!.def.hp / 2) return true;
      return false;
    }
    if (s.special === "kill") return this.party.some((c) => this.fair(c) && c.hp <= 100);
    return !f.running.some((r) => SPELLS[r.id] === s);
  }

  /** How many spells of a higher level than this the monsters have announced and not cast yet. */
  protected toCome(level: number): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.casting && f.casting.slot > level && f.hp > 0 && !(f.state & (IDLE | F.DOMINATED))) n++;
    }
    return n;
  }
  /** The highest level of spell the monsters can still cast. */
  protected threat(): number {
    let top = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      if (f.hp <= 0 || f.state & F.GONE) continue;
      f.kit.magic.forEach((m, k) => {
        if (m.uses) for (const s of m.spells) if (f.uses[m.group?.includes(s) ? "group" : s]! > 0) top = Math.max(top, levelOf(s));
        if (!m.uses) for (let l = m.slots.length; l > top; l--) if (f.slots[k]![l - 1]! > 0) top = l;
      });
    }
    return top;
  }

  protected resolveCasts(): void {
    for (let i = 0; i < this.n; i++) {
      const f = this.foes[i]!;
      const cast = f.casting;
      f.casting = null;
      this.now = f;
      if (cast && f.hp > 0 && !(f.state & (IDLE | F.DOMINATED)) && !this.muted(f)) {
        if (f.slowed > 0 && this.dice.next() < 0.5) this.say(`${f.label} is too slow to finish ${cast.name}`);
        else if (f.hurt && this.dice.d(20) >= f.def.con) {
          this.S.trick.spoiled[sourceOf(cast.name)]!++;
          this.say(`${f.label} was hurt this round and loses ${cast.name}`);
        } else if (this.spellHelps(f, cast.name, cast.slot)) this.cast(f, cast);
      }
      f.hurt = false;
      if (this.lost()) break;
    }
    this.now = null;
  }

  /** A friend, or itself, worth a Dispel Magic. */
  private spellbound(f: Foe): Foe | null {
    let best: Foe | null = null;
    for (let i = 0; i < this.n; i++) {
      const t = this.foes[i]!;
      if (t.hp > 0 && !(t.state & F.GONE) && (t.grips.length > 0 || t.held) && (!best || (t !== f && t.def.danger > best.def.danger))) best = t;
    }
    return best;
  }

  private cast(f: Foe, { name, slot, from }: Cast): void {
    const src = sourceOf(name);
    const { dice } = this;
    if (from.uses) f.uses[from.group?.includes(name) ? "group" : name]!--;
    else f.slots[f.kit.magic.indexOf(from)]![slot - 1]!--;
    this.S.trick.uses[src]!++;
    this.S.trick.uses[from.id!]!++;
    this.say(`${f.label} casts ${name}`);
    // In pain, a spell needs a Death save.
    if (f.state & F.PAINED && dice.d(20) < f.def.saves.death) return;
    if (this.countered(name, slot)) {
      this.foiled = true;
      return;
    }
    if (BUFFS[name]) {
      this.fortify(f, name, slot);
      return;
    }
    const h = HEXES[name];
    if (h) {
      const x = h.effect;
      const above = slot - h.level;
      const fits = (c: Character) => !(x.ail && c.state & (x.ail.state | OUT)) && !(c.elf && (x.tag === "charm" || x.tag === "sleep"));
      let targets: Character[];
      if (h.reach === "sleep") {
        let pool = dice.roll(5 + 2 * above, 8);
        targets = [];
        for (const c of this.party.filter((c) => this.fair(c) && fits(c)).sort((a, b) => a.hp - b.hp)) {
          if (c.hp > pool) break;
          pool -= c.hp;
          targets.push(c);
        }
      } else if (h.reach === "holy") {
        for (const c of this.party.filter((c) => this.fair(c) && c.hp <= 40)) {
          if (save(c, "death", from.mod, {}, dice) >= 0) continue;
          this.S.trick.failed[src]!++;
          if (c.hp <= 20) this.suffer(f, c, { odd: "die" }, src);
          else this.suffer(f, c, { ail: { state: c.hp <= 30 ? C.STUNNED | C.BLINDED : C.BLINDED, rounds: 100 } }, src);
        }
        return;
      } else if (h.reach === "word") targets = this.someone(1, (c) => c.hp <= 150 && fits(c));
      // One target at a time is chosen. An area still takes in two at random (David).
      else if (h.reach === "one" && f.def.int >= THINKS) targets = this.party.filter((c) => this.fair(c) && fits(c)).map((c) => ({ c, v: this.effectWorth(f, c, x, from.mod) })).sort((a, b) => b.v - a.v).slice(0, 1 + Math.floor((h.up ?? 0) * above)).map((t) => t.c);
      else targets = this.someone(h.reach === "all" ? 6 : (h.reach === "two" ? 2 : h.reach === "three" ? 3 : 1) + Math.floor((h.up ?? 0) * above), fits);
      for (const c of targets) if (!this.shut(c, h.level)) this.suffer(f, c, x, src, 0, x.save ? from.mod : 0);
      return;
    }
    const id = spellByName.get(name)!;
    const s = SPELLS[id]!;
    if (s.use === "heal") {
      this.mendFoes(s, slot);
      return;
    }
    if (s.special === "dispel") {
      const t = this.spellbound(f);
      if (!t) return;
      const ends = (level: number) => level <= Math.max(3, slot) || dice.d(20) < Math.max(f.def.int, f.def.wis) - level;
      if (t.held && ends(CASTS[t.heldBy]!.level)) t.held = null;
      this.free(t, (g) => ends(g.level));
      this.say(`${t.label} is ${t.state ? `still ${gripNames(t.state)}` : "free"}`);
      return;
    }
    if (s.again) f.running.push({ id, slot, uses: s.again.uses, from });
    if (!s.slow) this.blast(f, s, slot, from, src);
  }

  private mendFoes(s: Spell, slot: number): void {
    const h = s.heal!;
    const above = slot - s.level;
    const hurt = this.foes.slice(0, this.n).filter((g) => g.hp > 0 && g.hp < g.def.hp).sort((a, b) => a.hp / a.def.hp - b.hp / b.def.hp);
    for (const g of h.all ? hurt : hurt.slice(0, 1)) {
      g.hp = Math.min(g.def.hp, g.hp + this.dice.roll(h.n + h.up * above, h.s) + h.flat + h.upFlat * above);
      this.regained++;
      this.say(`${g.label} is healed: ${g.hp} hp`);
    }
  }

  /** Spells that go on: at the start of its turn, without an action, unless it is casting something else. */
  protected runOn(f: Foe): void {
    for (let k = 0; k < f.running.length; k++) {
      const r = f.running[k]!;
      const s = SPELLS[r.id]!;
      if (s.again!.action) continue;
      this.blast(f, s, r.slot, r.from, ABILITIES.length + r.id);
      if (--r.uses <= 0) f.running.splice(k--, 1);
      if (this.lost()) return;
    }
  }

  /** Damage spells against characters. Areas hit two at random (David). Characters step out of an area that stays, so it hurts them once. */
  private blast(f: Foe, s: Spell, slot: number, m: Magic, src: number): void {
    const { dice } = this;
    const above = slot - s.level;
    const n = s.picks > 1 ? s.picks + Math.floor(s.upPicks * above) : s.area ? 2 : 1;
    for (let ray = Math.max(1, s.rays + s.upRays * above); ray > 0; ray--)
      for (const c of s.area || s.picks > 1 || f.def.int < THINKS ? this.someone(n) : this.ripest(s, slot, m)) {
        if (this.globe && this.shut(c, s.level)) continue;
        if (s.name === "Magic Missile" && c.missiles) continue;
        if (s.name === "Magic Missile" && (c.shieldUp || (c.ready.includes(SHIELD) && this.shields(c)))) {
          this.S.spell.landed[SHIELD]!++;
          continue;
        }
        if (s.special === "kill") {
          if (c.hp <= 100) this.suffer(f, c, { odd: "die" }, src);
          continue;
        }
        if (s.special === "prismatic") {
          this.prism(f, c, m, src, 8);
          continue;
        }
        let crit = false;
        let share = 1;
        if (s.attack) {
          const r = this.rollToHit(f, c, m.attack, s.attack === "ranged", false, false, c.spellguard);
          if (!r.hit) continue;
          crit = r.crit;
        } else if (s.save) {
          const failed = save(c, s.save, m.mod, { tag: tagOf(s.parts[0]?.type) }, dice, true) < 0;
          this.S.trick.tries[src]!++;
          if (failed) this.S.trick.failed[src]!++;
          share = failed ? 1 : s.half && !(c.evasion && s.save === "blast") && !(c.wards & W.CIRCLE) ? 0.5 : 0;
        }
        let dmg = 0;
        for (const p of s.parts) dmg += this.soften(c, p.type as Damage, Math.floor(rollPart(dice, p, above, crit) * share));
        if (s.special === "spare") dmg = Math.min(dmg, c.hp - 1);
        const dealt = Math.min(dmg, c.hp);
        this.injure(f, c, dmg, src, s.name);
        if (s.special === "drain") f.hp = Math.min(f.def.hp, f.hp + (dealt >> 1));
        if (c.hp <= 0 || share < 1) continue;
        if (s.name === "Ray of Sickness") this.suffer(f, c, { save: "spell", mod: m.mod, tag: "poison", ail: { state: C.POISONED, rounds: 1 } }, src);
        if (s.lasts) {
          const p = s.lasts.parts[0]!;
          this.suffer(f, c, { ail: { state: s.lasts.until === "save" ? C.FRIGHTENED : C.BLEEDING, rounds: 10, ...(s.lasts.until === "save" ? { repeat: "spell" as const } : {}), dot: { dmg: [p.n + p.up * above, p.s, p.flat, p.type as Damage], on: "own" } } }, src, 0, m.mod);
        }
      }
  }
  private prism(f: Foe, c: Character, m: Magic, src: number, sides: number): void {
    const ray = this.dice.d(sides);
    if (ray === 8) {
      this.prism(f, c, m, src, 7);
      if (c.hp > 0) this.prism(f, c, m, src, 7);
    } else if (ray <= 5) this.suffer(f, c, { save: "blast", mod: m.mod, half: true, dmg: [10, 6, 0, (["fire", "acid", "lightning", "poison", "cold"] as const)[ray - 1]!] }, src);
    else if (save(c, "blast", m.mod, {}, this.dice) < 0) this.suffer(f, c, { save: ray === 6 ? "petri" : "spell", mod: m.mod, by: 0, worse: "stone" }, src);
  }
}

const TYPED = new Set<string>(["acid", "cold", "fire", "lightning", "poison", "force", "psychic", "necrotic", "radiant", "bludgeoning", "piercing", "slashing"]);
/** Wards that change damage of some type. */
const OTHERS = W.FIRE | W.ENERGY | W.POISON | W.PURITY | W.LIVING | W.INTEL | W.MIND | W.FEAST;
/** What each halves, for the totals. */
const GUARDS = new Map<number, readonly Damage[]>([[W.ENERGY, ENERGIES], [W.POISON, ["poison"]], [W.PURITY, ["poison"]], [W.LIVING, ["necrotic"]], [W.INTEL, ["psychic"]], [W.MIND, ["psychic"]], [W.FEAST, ["poison"]]]);
const once = (a: Attack) => a.flat + a.dice.reduce((t, [n, s]) => t + (n! * (s! + 1)) / 2, 0);
const hasAny = (o: object) => { for (const _ in o) return true; return false; };
export const levelOf = (s: string) => HEXES[s]?.level ?? SPELLS[spellByName.get(s)!]!.level;
/** Does this slot do more for the spell than the one below it? */
const rises = (name: string, slot: number): boolean => {
  const h = HEXES[name];
  if (h) return !!h.up && Math.floor(h.up * (slot - h.level)) > Math.floor(h.up * (slot - 1 - h.level));
  const s = SPELLS[spellByName.get(name)!]!;
  return s.upRays > 0 || s.upPicks > 0 || s.parts.some((p) => p.up > 0) || !!s.heal?.up || !!s.heal?.upFlat;
};
const tagOf = (t: Part["type"] | undefined) => (t === "poison" || t === "cold" || t === "fire" ? t : undefined);
const NAMES: [number, string][] = Object.entries(C).map(([k, v]) => [v, k.toLowerCase()]);
const statesOf = (s: number) => NAMES.filter(([v]) => s & v).map(([, n]) => n).join(" and ");
