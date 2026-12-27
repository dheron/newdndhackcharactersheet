# Suggested changes to outlier monsters

Suggestions for David. Nothing here is in the Monster Manual or in `simulator/data/`.

Step one is the Dungeon Level. Step two is damage, only where it is far above other monsters at that DL (David). No ability or spell is changed.

The figures for new DLs and damage are from before the Archmage moved to DL 9. Tried in 10,000 campaigns with `npm run -s sim -- outliers --changes simulator/changes/suggestions.json`, against 10,000 without. The number in brackets compares a monster with others met in the same situation, so x1 is normal.

| | Reach level 5 | Level 8 | Level 10 |
|---|---|---|---|
| As they are | 87% | 60% | 21% |
| With all the changes | 92% | 67% | 29% |

These two lines are from 5,000 campaigns each.

## Decided or in hand (David)

- **2026-12-26:** Templar is DL 6, Archpriest DL 13, Banshee DL 5, and Treant DL 14 (David said to raise it; the number is Claude's, from the trial below). All are in the Monster Manual since 2026-12-26. The Treant keeps its trees. Templars never come in numbers, in a group or as followers. The other suggested DLs in the table of outsized danger were turned down: Harpy, Intellect Devourer, Gorgon, Owlbear and Triceratops stay. Damage of the hardest hitters is looked at in `docs/alpha-strikers.md`.
- **Gelatinous Cube** is DL 6 and **Ankheg** DL 4. Both are in the Monster Manual since 2026-12-26. At DL 6 the Cube wipes out 3.4% of parties (x1.8), and at DL 4 the Ankheg 0.7% (x0.7).
- **Archmage** is DL 9, in the Monster Manual since 2026-12-26.
- **Court Wizard** and **Hedge Wizard**: still as they are in the manual. An earlier version of this page wrongly said that David was changing them.
- **Hold Person** from a higher slot takes more targets, as its Higher line says. Monsters keep casting it that way. Since 2026-12-27 it takes one more for every two slot levels, not for each (David).
- **Priest** at caster level 4: 0.8% (x4.5) at DL 2, against 7.3% before.
- **Basilisk**: the suggested DL 9 is withdrawn. 95% of its wipes come when the party is surprised and cannot look away. Otherwise it is fair at DL 6.

## Monsters of outsized danger (2026-12-26)

30,000 campaigns, three times the usual, with surprise only from wandering monsters and with holding monsters never in numbers from dungeon level 8. x2 is twice as often as others met in the same situation. The new DLs are Claude's suggestions, tried together in another 30,000 (`simulator/changes/danger-2026-12-26.json`). Nothing is changed in the Monster Manual.

| Monster | DL | Suggested DL | Parties wiped: now | At the suggested DL |
|---|---|---|---|---|
| Harpy | 4 | 6 | 2.2% (x6.4) | 0.9% (x2.5) |
| Archpriest | 11 | 13 | 2.5% (x5.7) | 1.5% (x1.8) |
| Templar | 4 | 6 | 3.7% (x9.1) | 0.3% (x1.3) |
| Owlbear | 6 | 7 | 1.4% (x2.8) | 0.7% (x1.8) |
| Cave Bear | 5 | 6 | 0.7% (x2.9) | 0.5% (x1.3) |
| Triceratops | 9 | 10 | 2.3% (x2.0) | 2.2% (x1.8) |
| Ghast | 3 | 4 | 0.3% (x3.4) | 0.1% (x1.3) |
| Gorgon | 8 | 10 | 0.9% (x4.6) | 0.3% (x1.8) |
| Intellect Devourer | 3 | 5 | 0.3% (x5.4) | 0.1% (x1.2) |
| Legendary Mage | 10 | 11 | 0.8% (x3.5) | 0.6% (x2.9) |
| Mind Flayer | 9 | 11 | 0.9% (x3.0) | 0.5% (x2.5) |
| Banshee | 4 | 5 | 0.8% (x5.2) | 0.3% (x3.4) |
| Elephant | 7 | 8 | 0.7% (x1.9) | 0.5% (x0.8) |
| Giant Scorpion | 6 | 7 | 1.0% (x2.0) | 0.5% (x1.2) |
| Rhinoceros | 5 | 6 | 0.5% (x2.2) | 0.3% (x0.9) |
| Fog Giant | 10 | 11 | 1.8% (x1.6) | 1.0% (x1.9) |
| Minotaur | 6 | 7 | 1.0% (x1.9) | 0.5% (x1.2) |
| War Priest | 6 | 7 | 1.4% (x2.7) | 0.6% (x4.7) |
| Fire Giant Dreadnought | 13 | 14 | 2.2% (x1.5) | 1.6% (x0.8) |

Also moved in the same trial, for a smaller problem (groups, followers, or killing single characters): Cockatrice (to 3), Bullywug (to 0.5), Svirfneblin (to 1), Grell (to 5), Mummy (to 6), Deinonychus (to 5), Priest (to 3). The Treant was in it too, at DL 14, but see below. Because everything moved at once, a monster's "against others" also changes when its neighbours leave: the Ankheg, Carrion Crawler and High Priest stand out more at their DLs in the trial, probably for that reason (not tested).

- **Treant** (now DL 14, with its trees: David). Animate Trees needs trees within 60 ft, and the simulator always supplies two. Without them it wipes out 1.0% (x0.9) at DL 12, against 5.7% (x2.3) with them (15,000 campaigns).
- **Harpy:** the only one that is also deadly alone: 2.3% (x16.7).
- **Templar:** 20.1% (x12.0) in groups, 0.2% alone. As followers 15.6% (x12.9). This is below dungeon level 8, where it may still come in numbers.
- **Before the party's first turn:** 58% of all wipes. The most by number: Triceratops 6.1%, Fire Giant Dreadnought 5.1%, Fog Giant 4.8%, Champion 3.9%, Elephant 3.0%, Cave Bear 2.8%.
- **Damage far above the middle of the DL** (step two, not tried here): Owlbear 32.5 against 22.75, Cave Bear 25 against 15.5, Triceratops 60.5 against 46, Fire Giant Dreadnought 75 against 51.
- **Court Wizard** and **Hedge Wizard** do not stand out in any of the lists.

| Parties that reach | Level 10 | Level 13 | Level 15 | Level 20 |
|---|---|---|---|---|
| Before the holding rule | 74% | 45% | 20% | 0.4% |
| With the holding rule | 75% | 59% | 36% | 1.3% |
| And all 27 suggested DLs | 86% | 73% | 52% | 2.9% |

From 10,000 campaigns each.

## New clerics

| Monster | DL | Parties wiped | If Hold Person always takes one target |
|---|---|---|---|
| Priest | 2 | 0.8% | 0.8% |
| Templar | 4 | 8.7% | 2.2% |
| War Priest | 6 | 8.0% | 0.6% |
| High Priest | 8 | 3.3% | 0.7% |
| Court Wizard | 6 | 4.4% | 0.5% |

Monsters cast from their highest slot down (kept by David), so a 3rd level slot holds two people. From 6,000 campaigns each way.

## Fewer in numbers (David, in the simulator)

These hold, paralyze or petrify, and several at once end a party: Templar, War Priest, Priest, Hedge Wizard, Mummy, Carrion Crawler, Intellect Devourer, Gorgon, Basilisk, Cockatrice. (The Medusa, Court Wizard and Gelatinous Cube were here too, and now only come alone.)

They come in groups, or as a boss's followers, only when their DL is at least two steps below the Primary DL. Steps count DLs in order, with 1/4, 1/2 and 1 as three of them. Otherwise another monster of the same DL comes. One alone, or as a boss, is as before. David agreed to two. The list is `simulator/data/groups.json`, the number `rareBelow` in `simulator/src/settings.ts`.

| | Reach level 5 | Level 8 | Level 10 |
|---|---|---|---|
| Before | 87% | 60% | 24% |
| Two steps | 90% | 73% | 39% |
| Two steps, and the solo list below | 90% | 74% | 41% |
| Three steps | 91% | 76% | 45% |

From 5,000 campaigns each. "Before" has Archmage at DL 9.

The same aura never stacks (David). With several Hobgoblin Warlords each gets one 1d6, and a character makes one save a turn against the Stench of any number of Ghasts. A gaze is not an aura, so each Basilisk's still counts. Not covered yet: the Balor's Fire Aura, which would add up if two Balors met the party (DL 18).

## Monsters that only come alone (David, in the simulator)

85 monsters, DL in brackets: Bandit Captain (2), Goblin Boss (2), Tiger (2), Banshee (4), Gibbering Mouther (4), Gnoll Pack Leader (4), Lizardfolk War Leader (4), Mimic (4), Nothic (4), Bugbear Chief (5), Hobgoblin Captain (5), Necromancer (5), Orc War Chief (5), Assassin (6), Black Pudding (6), Court Wizard (6), Gelatinous Cube (6), Ghoul King (6), Mercenary Captain (6), Otyugh (6), Unicorn (6), Cloaker (7), Hobgoblin Warlord (7), Bulette (8), Cult Leader (8), Flesh Golem (8), Giant Crocodile (8), High Priest (8), Roper (8), Shambling Mound (8), Umber Hulk (8), Warlord (8), Archmage (9), Chimera (9), Clay Golem (9), Medusa (9), Mind Flayer (9), Spirit Naga (9), Young White Dragon (9), Giant Ape (10), Hill Giant Chieftain (10), Hydra (10), Legendary Mage (10), Oni (10), Tyrannosaurus Rex (10), Young Black Dragon (10), Young Blue Dragon (10), Young Green Dragon (10), Young Red Dragon (10), Archpriest (11), Horned Devil (11), Rakshasa (11), Roc (11), Behir (12), Efreeti (12), Fire Giant Warmaster (12), Frost Giant Jarl (12), Iron Golem (12), Storm Giant (12), Adult White Dragon (13), Legendary Knight (13), Vampire (13), Adult Green Dragon (14), Beholder (14), Drow Matron Mother (14), Mummy Lord (14), Remorhaz (14), Vampire Wizard (14), Adult Black Dragon (15), Death Knight (15), Ice Devil (15), Purple Worm (15), Adult Blue Dragon (16), Adult Red Dragon (16), Archdruid (17), Lich (17), Balor (18), Storm Giant King (18), Ancient White Dragon (19), Dracolich (19), Pit Fiend (19), Ancient Green Dragon (20), Ancient Black Dragon (21), Ancient Blue Dragon (22), Ancient Red Dragon (22).

Each can still be a boss with other monsters as followers. Those that could be a mated pair, the Ettin, the Cyclops, the Stone Golem and the Treant still come in groups.

### Gaps in the Monster Manual

Groups need a DL of up to one above the Primary DL, so up to 19 at dungeon level 19, and followers up to 17.

| DL | Monsters | Can come in groups |
|---|---|---|
| 7 | 8 | 6: Allosaurus, Elephant, Ettin, Hook Horror, Manticore, Troll |
| 8 | 18 | 9: Barbed Devil, Barlgura, Bodak, Cyclops, Drow Priestess, Gorgon, Hill Giant, Mud Golem, Wyvern |
| 9 | 11 | 4: Frost Giant, Mammoth, Stone Giant, Triceratops |
| 10 | 12 | 2: Fire Giant, Frost Giant Shaman |
| 11 | 6 | 2: Cloud Giant, Stone Golem |
| 12 | 7 | 1: Treant |
| 13 | 3 | 0 |
| 14 | 6 | 0 |
| 15 | 4 | 0 |
| 16 | 2 | 0 |
| 17 | 2 | 0 |
| 18 | 2 | 0 |
| 19 | 3 | 0 |

When a group is rolled and no monster of that DL comes in groups, a boss of that DL with followers comes instead (David). It keeps the group room's treasure.

Followers are 1 to 3 DLs below the Primary DL. When none of the rolled DL can follow, the nearest lower DL that has one is used (Claude's choice). From dungeon level 17 that is always Treants.

| Dungeon level | Groups that become a boss | Followers from a lower DL |
|---|---|---|
| 1 to 12 | 0% | 0% |
| 13 | 20% | 0% |
| 14 | 45% | 0% |
| 15 | 75% | 10% |
| 16 | 90% | 80% |
| 17 to 19 | 100% | 100% |

Parties that start at a level and reach 20 (1,000 campaigns each):

| Start at | Before the solo list | Now |
|---|---|---|
| 15 | 0% | 0% |
| 19 | 6% | 2.5% |

## Problems mainly in groups

From before the two rules above and before auras stopped stacking.

From 24,000 campaigns with `npm run -s sim -- outliers`, which now lists these. A group is several of the same monster. Groups are compared with other groups in the same situation, and one alone with others alone. Alone counts as a problem from 1.5 times the others, and 1% wiped, 20% ran or 5 dead per 100 fights.

| Monster | DL | Wiped: group | Wiped: alone | Ran: group | Dead per 100: group | Dead per 100: alone |
|---|---|---|---|---|---|---|
| Templar | 4 | 17.1% (x9.7) | 0.8% | 35.6% (x0.8) | 16 (x2.5) | 1 |
| Intellect Devourer | 3 | 2.1% (x4.6) | 0.1% | 63.8% (x1.6) | 3 (x1.0) | 3 |
| Hedge Wizard | 0.5 | 1.7% (x7.8) | 0.0% | 32.6% (x1.0) | 8 (x3.6) | 1 |
| Priest | 2 | 1.6% (x6.9) | 0.0% | 32.9% (x0.9) | 6 (x3.3) | 0 |
| Cloaker | 7 | 6.0% (x2.3) | 0.5% | 52.8% (x0.8) | 19 (x2.4) | 2 |
| Court Wizard | 6 | 7.4% (x2.4) | 0.3% | 44.8% (x0.8) | 14 (x1.6) | 1 |
| Cockatrice | 1 | 1.2% (x4.3) | 0.1% | 49.8% (x1.3) | 5 (x2.8) | 1 |
| Hobgoblin Warlord | 7 | 5.5% (x2.1) | 0.1% | 73.7% (x1.1) | 13 (x1.7) | 0 |
| Bullywug | 0.25 | 0.6% (x3.4) | 0.0% | 41.3% (x1.7) | 6 (x4.1) | 0 |
| Gelatinous Cube | 6 | 6.2% (x2.0) | 0.3% | 59.3% (x1.0) | 39 (x4.5) | 3 |
| Carrion Crawler | 4 | 3.2% (x1.9) | 0.2% | 60.2% (x1.3) | 22 (x3.4) | 2 |
| Sahuagin | 1 | 0.8% (x3.0) | 0.1% | 47.3% (x1.2) | 4 (x2.1) | 0 |
| Pteranodon | 1 | 0.8% (x2.8) | 0.0% | 53.2% (x1.3) | 5 (x2.5) | 1 |
| Ghast | 3 | 0.8% (x1.8) | 0.1% | 45.0% (x1.1) | 6 (x1.8) | 1 |
| Medusa | 9 | 12.1% (x1.8) | 1.5% | 65.9% (x0.9) | 6 (x0.4) | 4 |
| Velociraptor | 0.5 | 0.6% (x2.7) | 0.1% | 40.9% (x1.3) | 2 (x0.9) | 0 |
| Tyrannosaurus Rex | 10 | 12.5% (x2.4) | 1.3% | 72.1% (x1.0) | 9 (x1.0) | 1 |
| Giant Spider | 2 | 0.5% (x2.1) | 0.0% | 34.8% (x1.0) | 6 (x3.3) | 1 |
| High Priest | 8 | 5.3% (x1.4) | 0.4% | 51.7% (x0.8) | 33 (x3.1) | 2 |
| Ghoul King | 6 | 3.8% (x1.3) | 0.5% | 54.7% (x0.9) | 14 (x1.6) | 2 |
| Kobold Wizard | 2 | 0.4% (x1.6) | 0.2% | 29.2% (x0.8) | 11 (x5.4) | 2 |
| Hydra | 10 | 6.9% (x1.4) | 1.6% | 75.5% (x1.0) | 28 (x3.0) | 4 |
| Svirfneblin | 0.5 | 0.3% (x1.2) | 0.0% | 30.6% (x0.9) | 12 (x5.0) | 1 |
| Mimic | 4 | 1.8% (x1.0) | 0.3% | 42.0% (x0.9) | 14 (x2.2) | 2 |
| Legendary Mage | 10 | 4.6% (x0.9) | 1.3% | 67.4% (x0.9) | 18 (x2.0) | 5 |
| Grick | 3 | 0.3% (x0.7) | 0.0% | 37.6% (x1.0) | 7 (x2.3) | 1 |
| Grell | 4 | 1.2% (x0.7) | 0.2% | 54.7% (x1.2) | 21 (x3.2) | 3 |
| Gibbering Mouther | 4 | 0.5% (x0.3) | 0.1% | 81.8% (x1.7) | 9 (x1.4) | 1 |
| Will-o'-Wisp | 3 | 0.1% (x0.1) | 0.0% | 36.4% (x0.9) | 8 (x2.4) | 3 |

### In groups and alone

| Monster | DL | Wiped: group | Wiped: alone | Ran: group | Dead per 100: group | Dead per 100: alone |
|---|---|---|---|---|---|---|
| Mummy | 5 | 9.5% (x7.3) | 0.3% | 48.0% (x0.9) | 47 (x7.7) | 8 |
| War Priest | 6 | 14.1% (x4.5) | 1.5% | 44.2% (x0.7) | 36 (x4.1) | 3 |
| Basilisk | 6 | 12.2% (x4.0) | 1.6% | 60.4% (x1.0) | 3 (x0.4) | 5 |
| Gorgon | 8 | 15.0% (x4.0) | 1.4% | 73.9% (x1.1) | 19 (x1.9) | 6 |
| Harpy | 4 | 4.6% (x2.7) | 2.0% | 37.2% (x0.8) | 18 (x2.8) | 4 |
| Mind Flayer | 9 | 20.8% (x2.9) | 3.3% | 47.8% (x0.7) | 40 (x3.0) | 10 |
| Archpriest | 11 | 13.5% (x2.7) | 7.0% | 59.5% (x0.9) | 30 (x4.0) | 11 |
| Scarecrow | 0.5 | 0.5% (x2.1) | 0.0% | 71.7% (x2.2) | 6 (x2.5) | 1 |
| Banshee | 4 | 2.4% (x1.4) | 0.6% | 46.1% (x1.0) | 13 (x2.0) | 5 |
| Roper | 8 | 5.2% (x1.5) | 1.1% | 66.3% (x1.0) | 20 (x1.9) | 6 |
| Young White Dragon | 9 | 4.9% (x0.7) | 1.1% | 82.5% (x1.2) | 31 (x2.4) | 8 |

## Step one: raise the DL

| Monster | DL | New DL | Parties wiped: now | At the new DL |
|---|---|---|---|---|
| Mummy | 5 | 7 | 4.8% (x5.7) | 2.8% (x1.6) |
| Cockatrice | 1 | 3 | 0.7% (x3.3) | 0.4% (x2.5) |
| Harpy | 4 | 6 | 3.0% (x3.0) | 1.8% (x0.9) |
| Gorgon | 8 | 10 | 8.6% (x3.2) | 6.1% (x1.4) |
| Bullywug | 1/4 | 1/2 | 0.5% (x3.0) | 0.1% (x0.9) |
| Intellect Devourer | 3 | 5 | 1.2% (x4.2) | 0.8% (x1.9) |
| Sahuagin | 1 | 2 | 0.5% (x3.1) | 0.1% (x0.8) |
| Velociraptor | 1/2 | 1 | 0.4% (x2.3) | 0.2% (x1.6) |
| Mind Flayer | 9 | 11 | 11.8% (x2.2) | 8.1% (x1.9) |
| Scarecrow | 1/2 | 2 | 0.4% (x1.9) | 0.0% (x0.3) |
| Banshee | 4 | 5 | 1.7% (x1.6) | 0.8% (x2.0) |
| Carrion Crawler | 4 | 6 | 2.0% (x1.9) | 1.3% (x0.7) |
| Gibbering Mouther | 4 | 5 | 0.4% (x0.4) | 0.2% (x0.5) |

- **Scarecrow** and **Gibbering Mouther** move because parties run from them: 57.4% (x2.1) falls to 31.5% (x1.2), and 59.0% (x1.7) to 51.2% (x1.3).
- **Still hard at the new DL:** Mind Flayer (few fights at DL 11, so a rough figure), Intellect Devourer and Banshee, at about twice normal. Cockatrice is still x2.5, but that is 0.4% of fights. The Mummy still kills more than twice as many characters as others at DL 7.

## Step one: lower the DL

| Monster | DL | New DL | Parties that run: now | At the new DL |
|---|---|---|---|---|
| Cult Fanatic | 3 | 2 | 17.8% (x0.6) | 19.7% (x0.7) |
| Orc Shaman | 4 | 3 | 19.8% (x0.6) | 21.2% (x0.8) |
| Ghost | 4 | 3 | 23.3% (x0.7) | 25.5% (x1.0) |
| Phantom Warrior | 4 | 3 | 24.2% (x0.7) | 26.1% (x1.0) |
| Druid | 6 | 4 | 30.2% (x0.7) | 38.1% (x1.1) |
| Drow Priestess | 8 | 6 | 31.7% (x0.6) | 28.2% (x0.6) |

## Step two: damage out of step with the DL

Average damage a round if everything hits, against the middle monster of the same DL. To hit, hit points and AC stay as they are. The last column is each monster with only the damage changes made.

| Monster | DL | Now | Middle of the DL | Suggestion | New damage | Wiped: now and after |
|---|---|---|---|---|---|---|
| Black Bear | 1 | 9 | 5.5 | 2 x rend 1d6 | 7 | 0.4%, 0.2% |
| Troglodyte | 1 | 8.5 | 5.5 | 2 x claw 1d4, bite 1d4 | 7.5 | 0.3%, 0.2% |
| Brown Bear | 2 | 13 | 8.5 | bite 1d6+1, claw 1d6+1 | 9 | 0.4%, 0.1% |
| Giant Spider | 2 | 11.5 | 8.5 | bite 1d8 + 1d6 | 8 | 0.4%, 0.1% |
| Ghast | 3 | 14.5 | 9 | bite 1d6+2, claw 1d6+2 | 11 | 0.6%, 0.4% |
| Cave Bear | 5 | 25 | 17 | 2 x rend 1d8+4 | 17 | 0.9%, 0.5% |

Above their DL on paper but normal in play, so left alone: Grick (its beak only attacks someone it holds), Orc War Chief, Bugbear Chief, Ettercap and Lizardfolk War Leader.

## Held characters

The simulator used to kill anyone held the moment the party ran. That was a mistake in the simulator, not in the monsters. Now:

- Everyone who is stuck tries to break free before the party leaves, and the party stays until they do.
- Someone only held or restrained fights on, unless breaking free is likely to work. This is Claude's reading.
- A web is cut by attacking it, by the character or an ally. An ally can pull someone out of a Gelatinous Cube and takes the acid.
- Once someone is down as well, the party goes, and whoever is still stuck is lost. This is Claude's assumption. If the party always stays, these monsters kill fewer characters (Mimic 2, Giant Spider 2), but they wipe out parties about twice as often, and 50% reach level 8 instead of 54%.

Dead per 100 fights, before and after: Giant Spider 16 and 5, Mimic 26 and 9, Giant Scorpion 20 and 9, Roper 38 and 13, Crocodile 9 and 4. None of them needs a new DL.
