// Every monster fights at least 32 times, which takes minutes. Each part has its own file (every-ability-1 to 3), so that they run at the same time.
import { expect, test } from "vitest";
import { KITS, abilityId, counted } from "../src/abilities";
import { Campaign } from "../src/campaign";
import { Fight } from "../src/fight";
import { MONSTERS, type Monster } from "../src/monsters";
import { Dice } from "../src/rng";
import { STYLES } from "../src/settings";
import { SPELLS } from "../src/spells";
import { Stats } from "../src/stats";

const PARTS = 3;
const by = (name: string) => MONSTERS.find((m) => m.name === name)!;

export const everyAbility = (part: number) => test(`every ability that is modelled comes up, and long campaigns leave nobody in an impossible state (part ${part + 1} of ${PARTS})`, () => {
  const mine = MONSTERS.filter((m) => m.id % PARTS === part);
  const stats = new Stats();
  const dice = new Dice();
  dice.seed(11);
  // Rust and acid need ordinary gear, and hurting some monsters needs magic weapons: half the rounds each.
  // These campaigns only supply the parties. Without scouting and crafting they are over sooner.
  const plain = new Campaign(new Stats(), { startLevel: 12, noItems: true, without: ["scouting", "crafting"] });
  const magic = new Campaign(new Stats(), { startLevel: 12, without: ["scouting", "crafting"] });
  const rounds = (from: number, to: number, monsters: Monster[]) => {
  for (let round = from; round < to; round++)
    for (const m of monsters) {
      const level = round % 4 < 2 ? plain : magic;
      level.run(round * 1000 + m.id, STYLES[round % 2]!);
      if (level.party.length < 4) continue;
      for (const c of level.party) {
        c.maxHp = 300;
        // Some fights begin with everyone nearly down, for what monsters do to the fallen.
        c.hp = round % 5 === 0 ? 20 : 300;
        c.dead = c.stone = c.dying = false;
        c.ac = 10;
        c.main.hit = 0;
      }
      const fight = new Fight(dice, round % 3 > 0);
      const end = fight.run(level.party, round % 2 ? [round % 4 === 1 ? m : { ...m, hp: Math.min(m.hp, 40) }] : [m, { ...m }, by("Bandit"), by("Goblin"), by("Hill Giant")], STYLES[round % 2]!, stats, null);
      if (end !== "lost") fight.aftermath(level.party, stats, null);
      if (end !== "lost") for (const c of level.party) {
        expect(c.state === 0 && c.ails.length === 0, `${m.name}: ${c.state}`).toBe(true);
        expect(Number.isFinite(c.hp) && c.hp <= c.maxHp, m.name).toBe(true);
        expect(c.stone && c.dead).toBe(false);
      }
    }
  };
  rounds(0, 32, mine);
  const unused = () => mine.flatMap((m) => Object.entries(KITS[m.name] ?? {}).filter(([k]) => counted(m.name, k) && stats.trick.uses[abilityId(m.name, k)] === 0).map(([k]) => `${m.name}: ${k}`));
  // Too rare to count on here. The Balor's Sword needs a critical hit, and Create Specter needs a wraith to kill someone while the others fight on: both have a test below, as does the Thief's Backstab, which needs surprise, and the Goblin Boss's Opportunist, which needs advantage and comes up in about 1 fight in 16. The Barbed Devil throws flame only when a control spell keeps it from reaching anyone: its claws and tail are better.
  // Flyby only matters to these when the front line is full, which takes more of them: crowding.test.ts has that.
  const rare = ["Owl: Flyby", "Daemonette: Slips Away", "Giant Bat: Flyby", "Giant Wasp: Flyby", "Death Knight: Reflect Spell", "Carrion Ghast: Feast", "Goblin Boss: Redirect Attack", "Goblin Boss: Opportunist", "Spirit Naga: Poison", "Drow House Captain: Sleep Dart", "Drow Priestess: Sleep Dart", "Will-o'-Wisp: Consume Life", "Stirge: Blood Drain", "Gnoll: Rampage", "Assassin: Backstab", "Barbed Devil: Hurl Flame", "Balor: Balor's Sword", "Wraith: Create Specter", "Thief: Backstab"];
  // Needs a Pink Horror to have been killed: horrors.test.ts has it.
  rare.push("Blue Horror: Grudge");
  // Only slashing weapons split them, which do them no damage, so characters switch to something blunt.
  rare.push("Ochre Jelly: Split", "Black Pudding: Split");
  const quiet = () => unused().filter((x) => !rare.includes(x));
  // Some abilities come up in only one fight in twenty or so: those monsters fight on, so that luck does not decide.
  for (let from = 32; from < 632 && quiet().length; from += 40) rounds(from, from + 40, mine.filter((m) => quiet().some((x) => x.startsWith(`${m.name}: `))));
  expect(quiet()).toEqual([]);
  expect(SPELLS.length).toBeGreaterThan(0);
}, 500_000);
