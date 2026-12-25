# Dungeon simulator

A separate app from the character sheet. It plays parties through dungeons from level 1, thousands of times, using the character sheet's own rules code. Plan and decisions: [`docs/simulator-plan.md`](../docs/simulator-plan.md). Base characters: [`docs/simulator-base-characters.md`](../docs/simulator-base-characters.md).

**Built so far:** weapon attacks, damage, healing, control and the main protection spells (183 of the 263 combat spells), multiclass characters, and the monsters' abilities, spells, legendary actions and defences, the class abilities (Turn Undead, Wild Shape, Bardic Inspiration, Aura of Protection, Divine Intervention), magic weapons and armour, potions, scrolls, and magic items with charges. Other magic items, and the party's weapon and summoning spells, are not modelled yet, so results are not balance findings.

## Use

From the repository's main folder, after `npm ci`:

```
npm run sim                                      10,000 campaigns and a report
npm run sim -- --campaigns 50000 --style reckless
npm run sim -- --start-level 10                  play up to level 10 unhurt, then for real
npm run sim -- --party fighter-great,cleric-war,thief-sniper,wizard-blaster
npm run -s sim -- replay --seed 3335             the full log of one campaign
npm run sim:check                                type check and tests
```

The report is written to `simulator/results/report.html`, and every failed campaign to `failures.jsonl` beside it. A replay needs the same `--style`, `--party`, `--start-level` and `--retreat` as the run it came from. A change to the code or data can change what a seed does.

Other options: `--seed` (first seed), `--cores`, `--out` (folder), `--retreat off` (fight to the death, to compare), `--protection off` (no protection spells, to compare), `--turning off` (nobody turns undead), `--without aura,inspiration,wildshape,divine,scrolls` (any of these, to compare), `--charges off` (nobody uses potions or items with charges), `--give "Wand of Fire"` (every party starts with these items, separated by commas), and `--level-check` (parties that play up to each level for the level by level check, 2,000 unless set; 0 turns it off), `--item-check` (fights for each magic weapon, 1,000 unless set; 0 turns it off), `--items off`, `weapons` or `armour` (nobody uses magic items, or only one kind, to compare), and `--buy-armour off` (the party keeps its starting armour, to compare).

## Data

- `data/monsters.json`: from the Monster Manual, by `node simulator/tools/import-monsters.mjs <monster-manual.md>`. Numbers and ability names only.
- `data/tables.json`: copied from the DM SIM Worksheet and the Item Prices tab. The tests check the averages against the worksheet's own figures.
- `data/builds.json`: the base characters. Run `node simulator/tools/builds-doc.mjs` after a change.
- `data/combat-spells.json`: which spells count as combat spells, sorted by kind.
- `src/abilities.ts`: what each monster ability does, or why it is left out. Numbers and names only. `node simulator/tools/check-abilities.mjs <monster-manual.md>` lists numbers that differ from the manual; run it after the manual changes. The tests fail if a monster has an ability that is in neither list.
- `src/spells.ts`: what each modelled spell does, with what is left out. The tests check it against the Spell Compendium.
- `src/protect.ts`: what protection spells do for characters.
- `src/turning.ts`: Turn Undead. `src/gifts.ts`: the other class abilities.
- `src/scrolls.ts`: what scrolls hold, who can read them, and who can copy them.
- `src/devices.ts`: potions, wands and other items with charges. `data/misc-items.json` lists the Misc tabs of the Magic Items sheet by tier.
- `src/builds.ts`: the multiclass combinations, and which build a set of scores suits.
- `src/control.ts`: the conditions that control spells put on monsters.
- `src/magic.ts`: every magic weapon and suit of armour in the Magic Items sheet, with what is left out.
- `src/settings.ts`: the choices that are not in the docs.
