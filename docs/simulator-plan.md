# Dungeon simulator: plan

Status: proposal, waiting for David's approval. No simulator code is written yet.

## Goal

Run a party from level 1 to 20 through dungeons, with character deaths and replacement characters, thousands of times. Use the results to find monsters, spells, magic items and levels that behave oddly.

The simulator plays the rules as written. It is not tuned to make Danger Levels or loot come out as expected. Where they do not, that is a finding.

## A separate app

- Its own app, in a `simulator/` folder on its own branch. The character sheet app does not change.
- It reads the character sheet's `src/rules` and `src/engine` directly, so there is one copy of the class, race, spell and equipment rules.
- It runs from the command line and writes a report page. There is no other screen at first.
- This repo is public. Only the finished Monster Manual, which already has a public page, is copied in. Nothing from the `books/` folder of the private monster repo is.

## One campaign

1. Build four random 1st level characters from the base characters below.
2. Enter the dungeon level that matches the party's level.
3. For each room, roll its type, its monsters and its treasure on the worksheet's tables.
4. Fight, using up hit points, spell slots, Hit Dice and items.
5. Rest or go on, and check for wandering monsters.
6. Between fights, share out items and buy better armour.
7. After a long rest, count treasure as XP, level up and replace the dead.
8. Stop when the party reaches level 20, or when everyone is dead.

There is no town. Its jobs (buying, turning treasure into XP, finding new characters) happen inside the steps above.

## Where the numbers come from

| Need | Source |
|---|---|
| Characters, combat, resting, XP | Player's Handbook v3 |
| Monsters, with their XP and gp | `monster-manual.md` in the monster repo (250 monsters) |
| Room types and group sizes | DM SIM Worksheet, Basic Dungeon Room Rolls |
| Monster DL by dungeon level | DM SIM Worksheet, Monster Rolls by Dungeon Levels (the odds are in the formulas) |
| Item tables | DM SIM Worksheet, Loot Tables v10 |
| Coins, gems and art | DM SIM Worksheet, Coin Tables v2 |
| Magic items | Magic Items sheet |
| Spells | Spell Compendium |

## Size and speed

The worksheet's own numbers give about 14 rooms per level, so about 270 rooms and 90 fights from level 1 to 20 if nobody dies. Deaths add more. 10,000 campaigns is therefore roughly 1 to 2 million fights.

A bare test loop (four against four, weapon attacks only) ran about 475,000 fights a second on one processor core. Real fights, with decisions, spells and conditions, will be much slower. Even 50 times slower is about 9,500 a second, or 2 to 4 minutes for 10,000 campaigns on one core.

**Target: 10,000 campaigns in under 5 minutes on a laptop.** TypeScript is fast enough for that, so the shared rules do not need rewriting in another language.

How it stays fast:

- All text (stat blocks, spells, items) is turned into numbers once, at the start.
- A character's bonuses are worked out only when something changes, such as a level or an item.
- Fights reuse the same memory.
- No play log is kept. Every campaign has a seed, so any one can be replayed with a full log.
- Campaigns do not depend on each other, so they run on all processor cores.
- Speed is measured at every milestone.

## Fights

- **Position:** each side has a front line and a back line, plus range. There is no map. This is fast, but it judges area spells and movement only roughly.
- **Decisions:** simple, readable rules for each class and monster: who to attack, when to heal, when to spend a spell. Two play styles, cautious and reckless, show whether a result comes from the game or from how it was played.
- **Coverage:** every monster ability, spell and item is marked modelled, partly modelled or not modelled. Every report shows this. Nothing is skipped silently.

## What the report shows

- How far campaigns get, and the number of rooms, days and deaths at each level.
- Deaths by class, level and monster.
- Monsters that kill far more or less than others of their DL.
- How often each spell and item is used, and the result with and without it. Both runs use the same seeds, so small differences show up with fewer runs.
- Gold and magic found at each level, against the loot doc's baseline.
- The seeds of the strangest campaigns, to replay and read.

## Milestones

| # | Deliverable | David reviews |
|---|---|---|
| 1 | Whole campaign loop, level 1 to 20, weapon attacks only: characters, rooms, rests, wandering monsters, deaths, replacements, loot value, levelling, report | The report, and one campaign's log |
| 2 | Magic weapons and armour, healing, and the most used spells of each casting class | The changes in the report |
| 3 | Monster abilities, most common first: breath weapons, regeneration, paralysis, legendary actions | Coverage list |
| 4 | Remaining spells and magic items, in batches | Coverage list |
| 5 | With and without comparisons, and outlier lists | Findings |

The full loop comes first so that speed and the 1 to 20 run are proven early. Results from milestone 1 are not balance findings, because casters have no spells yet.

## David's decisions

- **Replacement characters:** start with about 0.8 times the XP of the living party member with the least XP. That usually puts them one level behind.
- **The whole party dies:** the campaign has failed. Failures are kept and studied for patterns (see Failed campaigns).
- **The town is abstracted.** Armour upgrades can be bought at any time.
- **Parties are random,** built from a set of base characters.
- **Resting and wandering monsters** need rules. A proposal follows.

## Resting and wandering monsters (proposal)

What a rest restores comes from the handbook: short rest 1 hour, long rest 8 hours, one long rest in 24 hours. No doc says how often to check for wandering monsters, so the numbers here are Claude's proposal and each is a setting.

**The check.** Roll a d6. On a 1, wandering monsters arrive.

| When | Checks |
|---|---|
| Exploring | 1 after every 3 rooms |
| Short rest | 1 |
| Long rest | 2 |
| Waiting until another long rest is allowed | 1 for every 4 hours |

- **Who arrives:** rolled on the same worksheet tables as a monster room. They give XP but carry no treasure.
- **During a rest:** the party fights with what it has left, because a rest only helps when it ends. The rest then continues. The handbook says it takes an hour of fighting to break one.
- **What it costs:** a long rest has about a 31% chance of at least one visit. Exploring adds about 15 fights over a full campaign, on top of the 90 in rooms.

**When the party rests.**

| | Cautious | Reckless |
|---|---|---|
| Short rest, if Hit Dice are left | Anyone below half hit points | Anyone below a quarter |
| Long rest | Hit Dice are gone and anyone is below half, or the casters have used half their slots | Hit Dice are gone and anyone is below a quarter |

## Base characters (proposal)

- Two builds for each of the nine classes, 18 in all. A build sets the order the ability scores are picked in, the starting equipment, the spells to take first and how the character fights.
- Two builds of a class differ in how they fight, for example a Fighter in melee and a Fighter with a bow.
- Race is random, and ability scores are rolled fresh each time with the handbook's dice. The same build therefore turns up strong, weak and in between.
- Any mix of classes can come up, including a party with no healer. That is worth measuring.
- Multiclass characters come later.
- David reviews the 18 builds before they are used.

## Failed campaigns

For every failure the simulator keeps:

- The party: classes, races, levels, armour and magic items.
- Its state when the last fight began: hit points, spell slots, Hit Dice and rooms since the last rest.
- The fight: dungeon level, monsters, who was surprised, and whether it was a room or wandering monsters.
- The seed, to replay it.

The report looks for what failures share: monsters, group sizes, party make-up, missing items and level. It compares them with parties that met the same thing and lived, because a monster that is merely common would otherwise look deadly.

If most parties die early, few will reach the high levels. The report always shows how many parties reached each level, and a second mode starts parties at a chosen level so that high levels can still be tested.

## Smaller defaults

- Buying covers the handbook's armour table only. Magic armour has to be found.
- The party keeps a dead character's items. Replacements arrive with starting equipment, after the next long rest.
- Raise Dead and similar spells are used when the party can cast them and pay for them.

## Gaps in the docs that affect results

- DL 21 and up has no XP or gp on the reward chart. They can appear at dungeon level 19.
- High DLs have few monsters: 26 in total at DL 13 and up. High level results will rest on a handful of stat blocks.
- Several magic items have no price or description. They cannot drop until they do.
- Loot and Magic Item Economy has different item tables from Loot Tables v10. The plan uses v10, the newer one.
- There are no rules for traps, so empty rooms are safe apart from wandering monsters.
