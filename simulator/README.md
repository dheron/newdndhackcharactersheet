# Dungeon simulator

A separate app from the character sheet. It plays parties through dungeons from level 1, thousands of times, using the character sheet's own rules code. Plan and decisions: [`docs/simulator-plan.md`](../docs/simulator-plan.md). Base characters: [`docs/simulator-base-characters.md`](../docs/simulator-base-characters.md).

**Built:** weapon attacks, the party's spells of every kind, multiclass characters, the class abilities (Turn Undead, Wild Shape, Bardic Inspiration, Aura of Protection, Divine Intervention), magic weapons, armour and miscellaneous items, potions, scrolls, and the monsters' abilities, spells, legendary actions and defences. The report ends with a list of what is left out and why.

## Running it on your own computer

You need [Node.js](https://nodejs.org) 22 or later, Git, and [Claude Code](https://code.claude.com/docs) if you want Claude to run it. Everything it needs is in this repository: no internet, account or database once it is installed.

```
git clone https://github.com/dheron/newdndhackcharactersheet.git
cd newdndhackcharactersheet
git checkout claude/nice-meitner-ci5fpn     (until it is merged)
npm ci
npm run sim
```

Then open `simulator/results/report.html` in a browser. For Claude, start `claude` in the same folder and ask in plain words, for example:

- "Run the simulator and tell me what stands out."
- "Which monsters wipe out the most parties?"
- "Try the Priest without Hold Person and compare."
- "Show me the fight log of the campaign with seed 3335."

## Use

From the repository's main folder, after `npm ci`:

```
npm run sim                                      10,000 campaigns and a report
npm run sim -- --campaigns 50000 --style reckless
npm run sim -- --start-level 10                  play up to level 10 unhurt, then for real
npm run sim -- --party fighter-great,cleric-war,thief-sniper,wizard-blaster
npm run -s sim -- replay --seed 3335             the full log of one campaign
npm run -s sim -- outliers                       monsters, classes, parties and spells that stand out
npm run -s sim -- outliers --changes my.json     the same, with changes to monsters
npm run sim:night                                8 hours, saved as it goes, with a report of what is certain
npm run sim:check                                type check and tests
```

The report is written to `simulator/results/report.html`, and every failed campaign to `failures.jsonl` beside it. A replay needs the same `--style`, `--party`, `--start-level` and `--retreat` as the run it came from. A change to the code or data can change what a seed does.

**Outliers** compares each thing with others in the same situation (dungeon level, kind of fight, place on the worksheet's row, hit points and number of characters), and writes `simulator/results/outliers.md`. A run of 10,000 campaigns is enough for the common monsters.

**Overnight** (`npm run sim:night`, or `node simulator/dist/cli.mjs night --hours 6 --cores 6` after `npm run sim:build`) runs batches of 2,000 campaigns until the time is up.

- Every finished batch is saved in `simulator/results/night`. After a restart, or on the next night, the same command carries on and adds to it with new campaigns.
- Ctrl+C stops it, keeps every finished batch and writes the report. `--hours 0` only writes the report.
- Open `simulator/results/night/night.html`. It gives a range for each figure and lists what stands out only if it holds up in at least 9 of 10 separate parts of the campaigns. What may be odd but is still too rare to be sure is listed apart.
- After a change to the code, the monsters, the options or `--batch`, the old results move to a `before-...` folder inside it and the count starts again, so different versions are never mixed.
- Turn off sleep and pause updates on the computer first. Do not run two at once in the same folder: give the second its own `--out`.

**Changes** tries a different version of a monster without touching the data. The file names monsters, with new values for anything in `data/monsters.json` (`dl`, `ac`, `hp`, `saves`, `options` and so on), and under `abilities` anything in `src/abilities.ts`:

```json
{
  "Troll": { "hp": 84 },
  "Priest": { "dl": 6 },
  "Ankheg": { "abilities": { "Acid Spray": { "dmg": [2, 6, 0, "acid"] } } }
}
```

`null` takes an ability away, to see what it does. Suggested changes only move the DL, then damage far out of step with it (David). Settings: `uses` (a fight), `recharge`, `reach` (one, two, all, front), `save`, `mod` (added to the character's save), `half`, `dmg`, `rounds`, `repeat` (a save each turn), `spells`, `slots`. `simulator/changes/suggestions.json` is an example: see [`docs/monster-suggestions.md`](../docs/monster-suggestions.md).

Other options: `--seed` (first seed), `--cores`, `--out` (folder), `--retreat off` (fight to the death, to compare), `--protection off` (no protection spells, to compare), `--turning off` (nobody turns undead), `--without aura,inspiration,wildshape,divine,scrolls,scouting,crafting` (any of these, to compare), `--charges off` (nobody uses potions or items with charges), `--give "Wand of Fire"` (every party starts with these items, separated by commas), and `--level-check` (parties that play up to each level for the level by level check, 2,000 unless set; 0 turns it off), `--item-check` (fights for each magic weapon, 1,000 unless set; 0 turns it off), `--items off`, `weapons` or `armour` (nobody uses magic items, or only one kind, to compare), and `--buy-armour off` (the party keeps its starting armour, to compare).

## Data

- `data/monsters.json`: from the Monster Manual, by `node simulator/tools/import-monsters.mjs <monster-manual.md>`. Numbers and ability names only.
- `data/rulings.json`: David's decisions that the Monster Manual does not have yet, in the form `--changes` takes. Take a line out once the manual has it.
- `data/groups.json`: monsters that only come alone, and those that come in numbers only well below the Primary DL (David).
- `data/tables.json`: copied from the DM SIM Worksheet and the Item Prices tab. The tests check the averages against the worksheet's own figures.
- `data/builds.json`: the base characters. Run `node simulator/tools/builds-doc.mjs` after a change.
- `data/combat-spells.json`: which spells count as combat spells, sorted by kind.
- `src/abilities.ts`: what each monster ability does, or why it is left out. Numbers and names only. `node simulator/tools/check-abilities.mjs <monster-manual.md>` lists numbers that differ from the manual; run it after the manual changes. The tests fail if a monster has an ability that is in neither list.
- `src/spells.ts`: what each modelled spell does, with what is left out. The tests check it against the Spell Compendium.
- `src/protect.ts`: what protection spells do for characters.
- `src/turning.ts`: Turn Undead. `src/gifts.ts`: the other class abilities.
- `src/scrolls.ts`: what scrolls hold, who can read them, and who can copy them.
- `src/devices.ts`: potions, wands and miscellaneous items, and the items left out, with the reason. `data/misc-items.json` lists the Misc tabs of the Magic Items sheet by tier.
- `data/wands.json`: the rarity of each wand, proposed by Claude. Change it here. `docs/wands.md` has the tests.
- `src/builds.ts`: the multiclass combinations, and which build a set of scores suits.
- `src/arms.ts`: weapon spells. `src/summons.ts`: summoning spells. `src/threats.ts`: what a monster can do that a protection spell would stop.
- `src/outliers.ts` and `src/changes.ts`: the outlier check and `--changes`.
- `src/control.ts`: the conditions that control spells put on monsters.
- `src/magic.ts`: every magic weapon and suit of armour in the Magic Items sheet, with what is left out.
- `src/settings.ts`: the choices that are not in the docs.
