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

1. Build four 1st level characters with the handbook's creation rules.
2. Enter the dungeon level that matches the party's level.
3. For each room, roll its type, its monsters and its treasure on the worksheet's tables.
4. Fight, using up hit points, spell slots, Hit Dice and items.
5. Rest, go on, or return to town. XP for treasure counts only once it is back in town (handbook).
6. Level up, share out items, replace the dead.
7. Stop when the party reaches level 20, or when a limit is hit.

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
| 1 | Whole campaign loop, level 1 to 20, weapon attacks only: characters, rooms, deaths, replacements, loot value, levelling, report | The report, and one campaign's log |
| 2 | Magic weapons and armour, healing, and the most used spells of each casting class | The changes in the report |
| 3 | Monster abilities, most common first: breath weapons, regeneration, paralysis, legendary actions | Coverage list |
| 4 | Remaining spells and magic items, in batches | Coverage list |
| 5 | With and without comparisons, and outlier lists | Findings |

The full loop comes first so that speed and the 1 to 20 run are proven early. Results from milestone 1 are not balance findings, because casters have no spells yet.

## Decisions for David

None of these are in the docs. The proposal is used unless David says otherwise, and each is a setting that can be changed.

| Question | Proposal |
|---|---|
| Replacement character's level | One level below the lowest living party member, minimum 1 |
| Replacement character's gear | Starting equipment only. The party keeps the dead character's items |
| When replacements join | On the next return to town |
| The whole party dies | The campaign ends, and the level is recorded |
| When to rest | Short rest when anyone is below half hit points. Return to town when the healers are out of spells and anyone is still below half |
| Party make-up | Random classes, with a second mode for a fixed party |
| Raise Dead and similar | Used when the party can cast it and pay for it |

## Gaps in the docs that affect results

- DL 21 and up has no XP or gp on the reward chart. They can appear from dungeon level 18.
- High DLs have few monsters: 26 in total at DL 13 and up. High level results will rest on a handful of stat blocks.
- Several magic items have no price or description. They cannot drop until they do.
- Loot and Magic Item Economy has different item tables from Loot Tables v10. The plan uses v10, the newer one.
- There are no rules for traps or wandering monsters, so empty rooms are safe.
