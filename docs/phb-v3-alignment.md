# Player's Handbook v3: alignment check

Source of truth: the Google Doc "Player's Handbook v3" (`16bb7HXyDB0qPADyf6QqTxWD9cRlMbLzdnvhb0mJAN_0`), working draft of 24 November 2026, read on 6 December 2026. Exported to `sources/players-handbook.md`.

## Where the app's rules come from today

| Rule area | App file | Source named in the file |
|---|---|---|
| XP, Attack Bonus, HP dice, slots, cantrips, class ability text | `src/rules/data/classes.json` | Classes v4 |
| Saving throw targets | `src/rules/data/saving-throws.json` | Saving Throws |
| Ability score bonuses | `src/rules/data/ability-scores.json` | Ability Score Tables v4 |
| Race modifiers, traits, save bonuses | `src/rules/data/races.json` | Races (detailed) |
| Weapons, armour, starting equipment options | `src/rules/data/equipment.json` | Weapons and Armour sheet, Starting Equipment sheet |
| Multiclass combinations and restrictions | `src/rules/data/multiclass.json` | Classes v4 |
| Turn Undead | `src/rules/data/turn-undead.json` | Classes v4 |
| Class armour and weapon readings, ability upgrades, levelling, coins, alignments | `src/rules/data/decisions.json` | David, in chat |
| Magic weapon bonus | `src/sheet/derived.ts` (`sheetFor`) | David's sheet design |
| Disallowed weapon and armour warnings | `src/engine/equipment.ts`, `src/sheet/derived.ts` | David, in chat |
| Spells prepared | `src/sheet/Page2.tsx` (no limit) | none |
| Wizard spellbook size | `src/rules/index.ts` (`wizardSpellsKnown`) | Classes v4 |
| Level-up HP roll | `src/engine/levels.ts` (`hpStep`, `rollHitDie`) | Classes v4 and David |

Checked by script and found identical to the handbook: every class's XP, Attack Bonus, Wizard Spell Atk, HP column, spell slots and saving throw table; every ability score table; the weapon and armour tables; the Turn Undead table; the multiclass combinations; the 7d6 to 2d6 rolling rounds.

## Change list

| # | Rule | App now | Handbook says | Change |
|---|---|---|---|---|
| 1 | Magic weapon bonus | Mag adds to Hit Bns only | +N to both the attack roll and the damage roll (Core Rules, Attack rolls) | `src/engine/derive.ts` `weaponLine` (line 139): add a magic argument to hit and damage. `src/sheet/derived.ts` line 148: pass it in. |
| 2 | Barbarian 9, 13, 17 | Brutal Critical: 1, 2, 3 extra dice on a crit | Savage Blows: dice explode at 9th; 2 extra dice on a crit at 13th, 3 at 17th | `classes.json` Barbarian abilities. `decisions.json` abilityUpgrades: replace "Brutal Critical" with the 13th and 17th lines only, so the 9th level line stays. `src/sheet/derived.ts` `groupOf` (line 115): allow a pattern. |
| 3 | Spells prepared | No limit | Wizard, Cleric, Druid: 2 + class level. Bard, Ranger, Paladin: 2 + half class level, rounded up | New `spellsPrepared` in `src/rules/index.ts`; `src/sheet/Page2.tsx` shows "Prepared n of N" and stops ticking past N. |
| 4 | Elf secret doors | "a passive chance ... resolved as a roll under Wisdom" | Within 10 feet, 1 in 6 chance; roll a d6 | `races.json`, the three Elf entries. |
| 5 | Halfling saves | Both subraces: +2 vs poison and fear | All Halflings: +2 vs fear, +2 vs Magic Items. Only Stout: +2 vs poison | `races.json`, both Halfling entries (traits and situational notes). |
| 6 | Wild Shape | "Wild Shape - CR ¼", "CR Druid Level / 3 round down" | DL up to Druid level / 2, rounded down, minimum DL 1/4. Table: 3rd "larger forms", 4th Swim, 8th Fly | `classes.json` Druid 1, 3, 4, 8. `decisions.json` abilityUpgrades: drop "Wild Shape - CR". |
| 7 | Paladin Aura of Protection, 10th | "All good creatures get +1 to saves" | All good creatures in the aura, including the Paladin, also get +1 to saves. Both entries stay | `classes.json` Paladin 10. Both lines already stay. |
| 8 | Ranger Favoured Enemy | "+4 attack and damage", no choice | Pick one non-humanoid type from the list, or one humanoid race; +4 attack and damage against it | `classes.json` Ranger 1. `src/sheet/derived.ts` `takesNote` (line 132) and `Page1.tsx` line 315: a write-in box for the choice, like Natural Explorer. |
| 9 | Spellbooks | Wizard only: languages + 1 per level. Bard has no spellbook; sees its whole list | Wizard and Bard: start with spells equal to languages known, +1 per level. Bard Magical Secrets go in the spellbook. Copying from a spellbook or scroll: 2 hours and 50 gp per spell level; a scroll also needs an INT check and is destroyed either way; a scroll spell need not be on the class list. Copying your own: 1 hour and 10 gp per level | `src/rules/index.ts` `wizardSpellsKnown` becomes `spellbookSize` for both. `src/creation/draft.ts` and `Creation.tsx` (line 692): the Bard picks its starting spells. `src/engine/levels.ts` (lines 100, 115): the Bard adds one spell per level. `Page2.tsx`: the Bard page lists its spellbook (blank lines fill the same space as before, so the print layout keeps its size); "Add to spellbook" offers off-list spells "from a scroll", only for spell levels the caster has slots for; a screen-only note gives the copying costs. |
| 10 | Conditions | The app has no conditions | Strength and Dexterity ability checks and Blast/Barrage saves | None: nothing in the app to change. |
| 11 | Disallowed armour | AC note: "Not allowed for ..." | Disadvantage on STR and DEX checks, attack rolls and Blast/Barrage saves, and no spellcasting | `src/sheet/derived.ts` `armourWarnings` and `castingOff` (lines 170 to 180). Casting classes that do not allow the armour lose spellcasting. |
| 12 | Disallowed weapon | Weapon note: "Not a ... weapon"; class Attack Bonus still added | No class Attack Bonus; only the ability score bonus | `src/sheet/derived.ts` line 147: Base 0 when the weapon is not allowed; note text says why. |
| 13 | Level up HP | Reroll a first 1 once; flat number from 11th | Same | None. Tested. |
| 14 | Wording and typos | Copied from the older docs, typos included | The handbook's wording, typos corrected | All class abilities, class armour, weapon and Experience text, race traits, starting equipment options, multiclass rules and Turn Undead labels now use the handbook's wording (David, 6 December 2026). This fixes "Learther Armour", "You are immunity to disease" and "Thieves Cant’". |

## Results

Each changed rule has an example character in `tests/phb-v3.test.ts` (all pass). Print check: all 13 sample characters, including a 19th level Bard with every Bard spell in the spellbook and a Wizard in Leather, print on the expected number of Letter pages with nothing cut off.

### Changed

| # | Rule | Files | Example and result |
|---|---|---|---|
| 1 | Magic weapon +N on hit and damage | `src/engine/derive.ts`, `src/sheet/derived.ts` | Fighter 1, STR 17, Long Sword: +3, 1d8/1d10 +5. With Mag 1: +4, 1d8/1d10 +6 |
| 2 | Savage Blows | `classes.json`, `decisions.json`, `src/sheet/derived.ts` | Barbarian 13: exploding dice line and "2 extra dice" line. Barbarian 20: exploding dice and "3 extra dice"; no Brutal Critical |
| 3 | Spells prepared | `classes.json`, `src/rules/index.ts`, `src/sheet/Page2.tsx` | Wizard 1: 3. Cleric 5: 7. Bard 1: 3. Ranger 5: 5. Paladin 6: 5. Ticking stops at the limit |
| 4 | Elf secret doors | `races.json` | All three Elves show the 1 in 6 text |
| 5 | Halfling saves | `races.json` | Lightfoot: "+2 vs fear", Magic Item +2. Stout: "+2 vs poison and fear" |
| 6 | Wild Shape by DL | `classes.json`, `decisions.json` | Druid 1: "DL up to Druid level / 2, rounded down (minimum DL 1/4)"; no CR text at any level |
| 7 | Aura of Protection at 10th | `classes.json` | Paladin 10 shows both lines |
| 8 | Favoured Enemy choice | `classes.json`, `src/sheet/derived.ts`, `src/sheet/Page1.tsx` | Ranger 1: the full text and an "Enemy" box beside it |
| 9 | Wizard and Bard spellbooks | `classes.json`, `src/rules/index.ts`, `src/engine/derive.ts`, `src/engine/levels.ts`, `src/creation/draft.ts`, `src/creation/Creation.tsx`, `src/sheet/LevelUp.tsx`, `src/sheet/Page2.tsx` | Bard 1, INT 16: picks 5 spells at creation; level up offers one more, not ones already in the book or taken by Magical Secrets. "Add to spellbook" offers scroll spells from other lists, only for levels with slots. Copying costs shown on screen |
| 11 | Disallowed armour | `src/engine/equipment.ts`, `src/sheet/derived.ts` | Wizard in Leather: AC note "Not allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves; no spells", Blast / Barrage note "Disadvantage (armour)", spellcasting off. Thief in Chain Mail: same, without "no spells". Fighter/Druid in Chain Mail: Druid cannot cast, no disadvantage. Cleric in Plate: nothing |
| 12 | Disallowed weapon | `src/sheet/derived.ts` | Wizard 6 (Attack Bonus 1), STR 17: Long Sword +2 (Base 0), note "Not a Wizard weapon: no class Attack Bonus"; Dagger +3 |
| 13 | Level up HP | none | d10: 1 then 6 gives 6; 1 then 1 gives 1. Fighter 11: +3 flat, no CON |

Also: `sources/players-handbook.md` (the export), `CLAUDE.md` (source table), `docs/character-sheet-spec.md`, `docs/rules-report.md` (regenerated), and the tests in `tests/sheet.test.ts`, `tests/engine.test.ts`, `tests/levels.test.ts`, `tests/rules-data.test.ts`.

### Follow-up (David, 6 December 2026)

- **Wording:** every rules text in `classes.json`, `races.json`, `equipment.json` (starting options), `multiclass.json` and `turn-undead.json` now uses the handbook's words. An ability is the class table entry, or "Name - description" where the handbook describes it in a paragraph. The option names in `src/engine/equipment.ts` and the rule texts kept off the Abilities list in `decisions.json` follow. One exception: the Favoured Enemy line leaves out the list of monster types, because the full text pushed the Ranger's page 1 past one printed page. The list shows as the hint on the Enemy box on screen.
- **Typos fixed:** "Learther Armour" (now "Leather Armour"), "You are immunity to disease" (now "You are immune to disease."), "Thieves Cant’" (now "Thieves' Cant"), plus "Shortbow", "Light Cross and 2 Dagger", "Longsword and Shortsword", "One Handed", "Jack of All Trade", "an save" and the lower case "pickpocket, arcana". "Mage" for Wizard is not an issue.
- **Shields:** a Shield counts as armour for every class except the Barbarian, who may always carry one. A Wizard with a Shield gets the disadvantage note and cannot cast; a Fighter/Wizard with a Shield cannot cast Wizard spells.

### Two-weapon fighting (David, 6 December 2026)

The handbook's rule (Combat, Two-weapon fighting) and the Ranger's Two-Handed Fighting are on the sheet: an Off-hand tick in a melee row's Note box, off-hand damage without the STR bonus (a Ranger keeps it), and a warning when the pair breaks the rule. David's readings where the handbook is silent are in `decisions.json` (`twoWeaponFighting`). Files: `src/engine/equipment.ts` (`offHandProblem`), `src/sheet/derived.ts`, `src/sheet/Page1.tsx`, `src/sheet/sheet.css`, `src/model/character.ts`. Examples in `tests/phb-v3.test.ts`: Fighter with Short Sword and Dagger (Dagger 1d4 +2, no warning); Long Sword and Dagger (warning: main-hand weapon must be Light too); Ranger with Long Sword and Battle Axe (Battle Axe keeps STR, no warning); Ranger with a Great Axe in the off hand (warning); Fighter/Ranger in Chain Mail falls back to the Light rule.

## Version 0.4.0 (David's change list, 15 December 2026)

David listed ten changes. Items 1, 2, 4, 6, 8, 9 and 10 were already in the app from the 6 December work and were checked again in the code and tests. What was added:

- **Wild Shape (item 5):** the Wild Shape line now has the handbook's uses and duration (twice, regained after a short or long rest; hours equal to half the Druid's level, rounded down, minimum 1) as well as the DL limit. Elemental Wild Shape at 10th has its description. `classes.json`.
- **Savage Blows (item 4):** the 9th level line adds "A die that explodes can explode again." The 13th level line replaces nothing; the 17th replaces the 13th, because the handbook says the Barbarian "also" adds the dice. `classes.json`.
- **Favoured Enemy (item 7):** chosen at creation on the class step, from the thirteen monster types or a humanoid race the player writes in; it fills the Enemy box on the sheet. `classes.json` (`favouredEnemyTypes`), `src/creation/draft.ts`, `src/creation/Creation.tsx`.
- **Copying spells (item 3):** "Copy into the spellbook" opens a dialog: another spellbook of the class or a scroll, 2 hours and 50 gp per spell level, paid from the coins on hand. "Copy your spell into another book" pays 1 hour and 10 gp per level and adds nothing. A spell from another class's list is filed at its Spell Compendium level. The old free "Add to spellbook" is gone. `classes.json` (`knownSpells.copying`), `src/engine/spellbook.ts`, `src/sheet/Page2.tsx`.
- **Ability names (David, 15 December 2026):** the handbook wording made page 1's Abilities box overflow in print for 286 of 771 test characters (race, class and level combinations). An ability written "Name - description", or "Name: description" with a short name before the colon, now shows only its name, on screen and in print, with the full text in the spell card on hover or press and hold; lines with the same name show once. Clipped characters went from 286 to 40. The 40 left are multiclass Elves, Gnomes and Duergar (mostly with Thief) whose race traits are full sentences with no name; they still lose the Languages lines in print. `src/sheet/derived.ts` (`abilityName`), `src/sheet/Page1.tsx`, `src/spells/SpellInfo.tsx`, `src/sheet/sheet.css`.
- Version 0.4.0 in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.

### Follow-up (David, 15 December 2026)

- **Multiclass level 1 HP** now follows the handbook: add each class's die maximum and CON bonus, divide by the number of classes, round down, at least 1 per class. Fighter/Wizard with CON 15: 8 (was 7). `src/engine/derive.ts` (`level1Hp`), `decisions.json`.
- **Barbarian Danger Sense** (3rd level) adds the DEX Blast/Barrage bonus a second time, so it is doubled; a multiclass Barbarian in armour loses it. `src/sheet/derived.ts`.
- **Ability choices in print** read "Favoured Enemy: orc" and "Natural Explorer: forest" (the label is no longer repeated). `src/sheet/Page1.tsx`.
- **Thieves' Cant** comes on top of the INT language count (David), so a Wizard/Thief's spellbook starts with one more spell. `src/rules/index.ts` (`classLanguages`, `spellbookSize`), `src/engine/derive.ts`, `src/creation/draft.ts`.
- **Spells prepared:** each class has its own limit (David).

### XP tables (handbook of 16 December 2026)

The handbook's XP Required column changed for all nine classes at levels 2 to 20 (about a third higher, rounded). Nothing else in the handbook changed since the 6 December copy. `classes.json` now has the new XP; Classes v4 still has the old tables, so it is no longer a source for XP. Saved characters keep their level; only the XP for their next level changes (David, 24 December 2026).

### Spellbooks and Spell Compendium (24 December 2026)

David fixed the spells that had different levels on different lists. Re-exported all six spellbooks and the Spell Compendium. 20 spells moved level and Feeblemind left the Bard list (it is now 8th level, Wizard only). Every spell now has one level across all class lists and the Compendium. The Bard should not have Feeblemind (David): opening a saved character removes any spellbook spell above the highest spell level its spellbook classes have slots for, from the spellbook, the level-up records and the prepared list. A Wizard/Bard keeps Feeblemind for the Wizard. `dropUnfitSpells` in `src/engine/spellbook.ts`, called from `fromFileText`.
