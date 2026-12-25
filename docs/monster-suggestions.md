# Suggested changes to outlier monsters

Suggestions for David. Nothing here is in the Monster Manual or in `simulator/data/`.

Step one is the Dungeon Level. Step two is damage, only where it is far above other monsters at that DL (David). No ability or spell is changed.

Tried in 10,000 campaigns with `npm run -s sim -- outliers --changes simulator/changes/suggestions.json`, against 10,000 without. The number in brackets compares a monster with others met in the same situation, so x1 is normal.

| | Reach level 5 | Level 8 | Level 10 |
|---|---|---|---|
| As they are | 84% | 54% | 22% |
| With all the changes | 93% | 79% | 43% |

## Step one: raise the DL

| Monster | DL | New DL | Parties wiped: now | At the new DL |
|---|---|---|---|---|
| Priest | 2 | 6 | 7.3% (x14.9) | 1.0% (x1.0) |
| Mummy | 5 | 7 | 4.8% (x5.7) | 2.3% (x1.4) |
| Hedge Wizard | 1/2 | 2 | 0.9% (x5.6) | 0.0% (x0.6) |
| Gelatinous Cube | 4 | 7 | 5.7% (x5.6) | 2.3% (x1.3) |
| Basilisk | 6 | 9 | 8.0% (x4.9) | 4.9% (x1.4) |
| Cockatrice | 1 | 3 | 0.7% (x3.8) | 0.3% (x2.5) |
| Archmage | 7 | 9 | 8.9% (x3.7) | 4.6% (x1.2) |
| Harpy | 4 | 6 | 3.4% (x3.5) | 1.8% (x1.6) |
| Gorgon | 8 | 10 | 7.9% (x3.2) | 7.0% (x1.8) |
| Court Wizard | 6 | 7 | 4.5% (x3.0) | 3.1% (x1.7) |
| Bullywug | 1/4 | 1/2 | 0.4% (x2.9) | 0.1% (x1.1) |
| Intellect Devourer | 3 | 5 | 1.2% (x2.9) | 0.8% (x1.9) |
| Sahuagin | 1 | 2 | 0.5% (x2.8) | 0.1% (x0.9) |
| Ankheg | 3 | 4 | 1.2% (x2.8) | 0.6% (x1.4) |
| Velociraptor | 1/2 | 1 | 0.4% (x2.6) | 0.1% (x1.1) |
| Mind Flayer | 9 | 11 | 11.8% (x2.6) | 9.3% (x1.9) |
| Scarecrow | 1/2 | 2 | 0.4% (x2.0) | 0.0% (x0.3) |
| Banshee | 4 | 5 | 1.9% (x1.9) | 0.7% (x1.7) |
| Carrion Crawler | 4 | 6 | 1.9% (x1.9) | 1.1% (x1.1) |
| Gibbering Mouther | 4 | 5 | 0.6% (x0.5) | 0.2% (x0.5) |

- **Scarecrow** and **Gibbering Mouther** move because parties run from them: 56.9% (x2.1) falls to 31.2% (x1.2), and 59.5% (x1.6) to 51.8% (x1.3).
- **Still hard at the new DL:** Mind Flayer (few fights at DL 11, so a rough figure), Intellect Devourer, Gorgon, Court Wizard and Banshee, at nearly twice normal. Cockatrice is still x2.5, but that is 0.3% of fights. Mummy and Gelatinous Cube still kill about twice as many characters as others at DL 7.

## Step one: lower the DL

| Monster | DL | New DL | Parties that run: now | At the new DL |
|---|---|---|---|---|
| Cult Fanatic | 3 | 2 | 18.6% (x0.6) | 19.9% (x0.7) |
| Orc Shaman | 4 | 3 | 21.6% (x0.6) | 21.1% (x0.8) |
| Ghost | 4 | 3 | 23.2% (x0.6) | 24.8% (x0.9) |
| Phantom Warrior | 4 | 3 | 24.8% (x0.7) | 25.5% (x1.0) |
| Druid | 6 | 4 | 31.8% (x0.7) | 38.9% (x1.1) |
| Drow Priestess | 8 | 6 | 32.6% (x0.6) | 28.4% (x0.7) |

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
