# Loot tables against the baseline: findings

Written 2026-12-25 for whoever works on the loot tables next. It stands alone. David owns the design: propose changes to him before editing his documents. The first part covers Loot Tables v12 with Coin Tables v3. The findings on v10 that led to it follow, unchanged.

## Loot Tables v12

- **The armour shortfall is fixed.** Unbeaten parties have 2.7 of 2 armours of +2 by level 10. With v10 it was 0.5.
- **Parties now find too much.** By level 10 they have 11.3 of 8 weapons of +1, and by level 20 they have 37 of 18 magic weapons and 26 of 11 magic armours.
- **v12's percentages are not the cause.** The simulator gives the item value per room that the sheet implies. The cause is the number of rooms: v12 looks fitted to about 117 rooms to reach level 10 and 270 to reach level 20 ("Scratch Work"). The simulator needs far more.

Unbeaten parties (250 to 400 for each row):

| Rules | Rooms to level 10 | Weapon +1 at level 10 | Rooms to level 20 |
|---|---|---|---|
| "Scratch Work" | 117 | 8 (the baseline) | 270 |
| Dungeon level is the average level, no multiclass characters | 148 | 9.0 | 336 |
| Dungeon level is the lowest character's (David), no multiclass characters | 158 | 9.8 | 377 |
| The same, 25% multiclass characters (David): the current rules | 179 | 11.3 | 437 |

What adds rooms:

1. Classes need different XP for the same level, so the party waits for its slowest member. "Scratch Work" uses the Fighter's XP for all four.
2. A multiclass character needs twice the XP. With the lowest level setting the depth, one of them keeps the whole party at shallower rooms that pay less XP, while the rate of items per room stays much the same.
3. Groups of stronger monsters are smaller than the worksheet's 1d3+2 (David), so rooms pay less XP.
4. Treasure turns into XP, and levels are gained, only at a long rest.

Real play with deaths finds even more: 15.5 of 8 weapons of +1 at level 10, because parties that run or replace the dead need more rooms still.

The fix is either to fit the tables to the real number of rooms, or to accept the higher counts. Refitting needs David's decision on whether these rules are final, because each of them moves the count.

Found of expected, 1,000 unbeaten parties under the current rules:

| Reaching level | Weapon +1 | Weapon +2 | Weapon +3 or better | Armour +1 | Armour +2 | Armour +3 or better |
|---|---|---|---|---|---|---|
| 3 | 3.2 of 1 | 0.3 of 0 | 0.0 of 0 | 0.8 of 0 | 0.3 of 0 | 0.0 of 0 |
| 5 | 5.9 of 3 | 0.7 of 0 | 0.0 of 0 | 1.7 of 1 | 0.7 of 0 | 0.0 of 0 |
| 7 | 8.2 of 5 | 1.3 of 1 | 0.2 of 0 | 2.7 of 2 | 1.3 of 0 | 0.1 of 0 |
| 10 | 11.3 of 8 | 2.8 of 2 | 0.6 of 0 | 4.8 of 4 | 2.7 of 2 | 0.4 of 0 |
| 12 | 13.3 of 8 | 4.5 of 3 | 1.5 of 1 | 6.7 of 4 | 4.0 of 3 | 1.0 of 0 |
| 15 | 14.8 of 8 | 6.9 of 5 | 3.6 of 3 | 8.5 of 4 | 5.6 of 4 | 2.7 of 1 |
| 20 | 15.9 of 8 | 10.3 of 5 | 11.1 of 5 | 9.7 of 4 | 6.6 of 4 | 9.5 of 3 |

### Early artifacts

v12 lists artifacts on empty room rows from dungeon level 9, and other rows from DL 11. In v10 the first were at 13. Rolls can also climb there through the 4% "Roll on the next table" lines, and v12's Very Rare items from DL 4 give the climb a head start. With v12 as written, 6.4% of parties have seen an artifact by the end of level 10 (v10: 1.2%). One early artifact is worth several levels, because its price counts as XP.

David approved two limits. They are in the simulator but not in the sheet yet:

1. No artifacts on rows below 13. Their share goes to Legendary (Claude's choice).
2. A roll climbs one rarity at most, and never into Artifact on a row below 13.

The item value per room falls as a result, so Loot Tables v12 and Coin Tables v3 no longer add up to the implied total at these levels:

| Dungeon level | 1 to 6 | 7 and 8 | 9 | 10 | 11 | 12 | 13 | 14 and up |
|---|---|---|---|---|---|---|---|---|
| Item value per room | -3% | -5% | -18% | -12% | -11% | -9% | -5% | -1% or less |

The tables above were measured before these limits and before the newer rules for choosing a class (41% multiclass characters). With both, unbeaten parties had 12.2 of 8 weapons of +1 by level 10. Multiclass characters are now back to about 23%.

# Findings on Loot Tables v10

## Summary

- **Armour is the main shortfall.** A party that never loses a fight has found 0.5 of 2 expected +2 armours by level 10, and 1.3 of 4 by level 20.
- **Weapons are close.** +1 weapons run behind from level 6 to 15 (5.9 of 8 at level 10) and then catch up. +2 weapons run ahead from level 3. Weapons of +3 or better run behind from level 13 to 19 (2.0 of 3 at level 15).
- **Main cause: rarity does not decide the bonus in the item sheet, but the baseline assumes it does.** The baseline treats Uncommon as +2 and Rare as +3. In the Magic Items sheet, 80% of Uncommon armour rolls give +1, and only 29% of Rare weapon and armour rolls give +3.
- **Loot Tables v10 does what it was built to do.** Its weapon counts by rarity match its own targets once the number of rooms is allowed for. The mismatch is between documents, not an error in v10's arithmetic.

## Sources

| What | Where |
|---|---|
| Baseline: what a party should have found by each level | Google Doc "Loot and Magic Item Economy" (`17SAQDIoezED91TEJC7phCcW3vlwrKGQdus6GQpp8psk`), section 3 |
| Tables that were simulated | Google Sheet "DM SIM Worksheet" (`1ti0zOVkYmxflvC1mga0UhIHDXa8Lj5OC6hRANUW43Qk`), tab "Loot Tables v10" |
| Targets behind v10 | Same sheet, "Scratch Work 2" (the row "Target at level 20") and the notes at the top of "Loot Tables v8" |
| Items on each rarity and letter | Google Sheet "Magic Items" (`1iOCrP4QKd5_t5ehFvYIRJZMdxCvQ9IauelBIaplknV8`), tabs Weapons and Armour |
| Simulator | This repository, `simulator/`. `npm run sim` writes the report, with these tables in "Magic weapons and armour against the baseline" |

## How it was measured

1. **Treasure only:** 1,000 parties that win every fight unhurt, from level 1 to 20. This tests the tables without deaths getting in the way. Use these numbers for tuning.
2. **Real play:** 10,000 campaigns with deaths. Few parties live past level 8.

Items count by their own bonus, not by rarity. A bonus that only applies to some enemies is not counted, so "+1 / +3 vs Giants" is +1. Rolls that land on an empty line of the item sheet count as nothing. "Had enough" is the share of parties with at least the expected total, whatever the bonus.

## Results

### Treasure only: found of expected

| Reaching level | Weapon +1 | Weapon +2 | Weapon +3 or better | Had enough weapons | Armour +1 | Armour +2 | Armour +3 or better | Had enough armour |
|---|---|---|---|---|---|---|---|---|
| 3 | 1.7 of 1 | 0.3 of 0 | 0.0 of 0 | 89% | 0.5 of 0 | 0.0 of 0 | 0.0 of 0 | 100% |
| 5 | 3.2 of 3 | 0.6 of 0 | 0.0 of 0 | 75% | 0.9 of 1 | 0.1 of 0 | 0.0 of 0 | 65% |
| 7 | 4.3 of 5 | 1.1 of 1 | 0.1 of 0 | 47% | 1.4 of 2 | 0.2 of 0 | 0.0 of 0 | 48% |
| 9 | 5.3 of 8 | 2.0 of 2 | 0.4 of 0 | 24% | 1.9 of 3 | 0.4 of 1 | 0.1 of 0 | 22% |
| 10 | 5.9 of 8 | 2.5 of 2 | 0.5 of 0 | 41% | 2.2 of 4 | 0.5 of 2 | 0.2 of 0 | 8% |
| 12 | 7.1 of 8 | 4.0 of 3 | 1.0 of 1 | 56% | 3.0 of 4 | 0.7 of 3 | 0.4 of 0 | 13% |
| 15 | 7.9 of 8 | 5.7 of 5 | 2.0 of 3 | 49% | 3.6 of 4 | 1.0 of 4 | 1.0 of 1 | 12% |
| 18 | 8.4 of 8 | 7.4 of 5 | 4.0 of 5 | 65% | 3.9 of 4 | 1.2 of 4 | 2.8 of 2 | 27% |
| 20 | 8.8 of 8 | 8.2 of 5 | 5.7 of 5 | 81% | 4.1 of 4 | 1.3 of 4 | 4.7 of 3 | 42% |

The baseline's +3 column is for +3 alone. It allows one or two items of +4 or +5 on top, over a full run. At level 20 the 5.7 weapons are 3.4 at +3, 1.7 at +4 and 0.6 at +5. The 4.7 armours are 2.4, 0.9 and 1.4.

### Real play

| Reaching level | Parties | Had enough weapons | Had enough armour |
|---|---|---|---|
| 3 | 4,159 | 91% | 100% |
| 5 | 1,435 | 82% | 71% |
| 7 | 287 | 63% | 56% |
| 8 | 90 | 69% | 47% |

### v10 against its own targets: weapons per party at level 20

| Rarity | v10 target | Simulated | Simulated, scaled to the worksheet's 270 rooms |
|---|---|---|---|
| Common | 2.7 | 3.3 | 2.8 |
| Uncommon | 5.74 | 6.5 | 5.4 |
| Rare | 5.06 | 5.6 | 4.7 |
| Very Rare | 2.5 | 3.1 | 2.6 |
| Legendary | 3 | 3.8 | 3.2 |
| Artifact | 1 | 1.4 | 1.1 |

The simulated parties go through 321 rooms to reach level 20. "Scratch Work" gives 270. The causes are listed under "Loot Tables v12" above.

## Causes

### 1. Rarity and bonus have come apart

The bonus a roll gives, using v10's letter weights and picking evenly among the items on a letter:

| Rarity | Baseline assumes | Weapons in the sheet | Armour in the sheet |
|---|---|---|---|
| Common | +1 | +1 100% | +1 58%, empty line 42% |
| Uncommon | +2 | +1 64%, +2 36% | +1 80%, +2 20% |
| Rare | +3 | +1 7%, +2 63%, +3 29% | +1 43%, +2 28%, +3 29% |
| Very Rare | None | +1 20%, +2 61%, +3 19% | +1 27%, +2 17%, +3 28%, no bonus 28% |
| Legendary | +4 | +2 13%, +3 28%, +4 45%, empty line 13% | +3 57%, +4 40%, no bonus 3% |
| Artifact | +5 | +1 23%, +5 46%, empty line 30% | +5 100% |

Many of the lower bonuses come with a power, such as fire damage or resistance. They may be worth their rarity, but they do not fill the baseline's columns.

### 2. v10 aims for less armour than the baseline

| Armour by level 20 | +1 | +2 | +3 |
|---|---|---|---|
| Baseline (Loot and Magic Item Economy) | 4 | 4 | 3 |
| Target at level 20 (Scratch Work 2) | 2.6 | 2.6 | 2 |

The weapon targets there (8, 5 and 5) match the baseline.

### 3. v10 moved weapons up in rarity

Loot Tables v8 added Very Rare weapons, which the baseline does not have, and took them out of Common, Uncommon and Rare. Its notes call the figure of 2.5 "a placeholder you can change". The total of 20 weapons did not change.

### 4. Empty lines in the item sheet

The tables can roll these, but the sheet has no item for them: Common Armour A, Legendary Weapon E, Artifact Weapon D and Artifact Weapon E. Common Armour A alone wastes 42% of Common armour rolls, which matters most at low levels.

## Two sets of loot tables

Loot and Magic Item Economy also has its own loot tables (section 4), which were not simulated. They differ from v10:

| | Economy document | Loot Tables v10 |
|---|---|---|
| Common item is a weapon | 24% | 12.24% |
| Common item is armour | 12% | 4.53% |
| Uncommon item is a weapon | 18% | 24.26% |
| Uncommon item is armour | 14% | 10.15% |
| Treasure with no item, DL 12 to 20 | 10% to 34% | Never |

The simulator used v10 because it was newer. No one should assume the document's tables meet the baseline either.

## Options for David

1. **Rewrite the baseline by rarity,** as v10 already works, if a +1 weapon with a power is meant to count as an Uncommon item. Only the target changes.
2. **Move the item sheet back to rarity equals bonus,** with powers priced some other way. The baseline then holds as written.
3. **Keep both and retune v10** against bonuses: raise the armour share, most of all for +2, and lower +2 weapons. The tables are also fitted to item value per room, so any change to shares has to be checked against that.

Whichever is chosen, filling Common Armour A is a small fix that helps at once.

## Limits

- Wands, scrolls, potions and other magic items are rolled and counted for XP, but nobody uses them in fights yet. That affects real play, not the treasure-only results.
- Six weapons and armours have no rarity or price, so they never drop: Mace of Disruption, Sun Blade, Sword of Quickness, Trident of Fish Command, Armor of Etherealness and Armor of Invulnerability.
- No proposed change to the loot tables has been tested yet.
- Everything above was measured with the worksheet's group size, 1d3+2. David has since made groups of stronger monsters smaller in the simulator. Less XP per room means more rooms per level (342 to reach level 20, up from 321), so parties find about 5% to 10% more by each level. The conclusions hold: at level 10 a party has 6.4 of 8 weapons of +1 and 0.5 of 2 armours of +2.

**Correction:** simulator reports and messages before this document counted by rarity, as if Common meant +1. They said +1 weapons stop at 3.3 of 8, and that parties end with 13.9 weapons of +3 or better. Both are wrong. The "had enough weapons" figures barely change. The armour ones were too high, because they counted empty lines and items with no bonus.
