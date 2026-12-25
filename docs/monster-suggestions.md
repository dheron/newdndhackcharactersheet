# Suggested changes to outlier monsters

Suggestions for David. Nothing here is in the Monster Manual or in `simulator/data/`. Each change was tried in 10,000 campaigns with `npm run -s sim -- outliers --changes simulator/changes/suggestions.json`, and compared with 10,000 without changes. "Against others" compares a monster with others met in the same situation, so x1 is normal.

With all of them, 73% of parties reach level 8 instead of 52%, and 41% reach level 10 instead of 19%.

## Wipe out parties too often

| Monster | DL | Problem | Suggestion | Parties wiped: now | With the change |
|---|---|---|---|---|---|
| Priest | 2 | Hold Person on whole groups | Take Hold Person off its list, or make it DL 4 (still x4 there) | 7.3% (x15) | 0.1% |
| Mummy | 5 | Several mummies glare at no cost, every turn | Dreadful Glare takes its action, once a fight | 4.7% (x5.5) | 0.7% (x1.5) |
| Basilisk | 6 | Gaze reaches everyone, and failing by 5 is stone at once | Gaze reaches the front line only, and stone always takes two failed saves | 8.0% (x4.9) | 0.8% (x0.9) |
| Gelatinous Cube | 4 | Engulf comes free with its attack | Engulf takes its action | 4.8% (x5.2) | 0.9% (x1.8) |
| Harpy | 4 | The song has no second save | A save at the end of each turn | 3.6% (x3.8) | 0.4% (x0.8) |
| Archmage | 7 | Casts as an 11th level Wizard: Chain Lightning and Cone of Cold | DL 9 | 9.1% (x3.4) | 3.9% (x1.3) |
| Court Wizard | 6 | Hold Person | Take it off its list | 4.4% (x2.8) | 0.4% (x0.5) |
| Hedge Wizard | 1/2 | Sleep against 1st level parties | Take Sleep off its list | 0.9% (x5.3) | 0.4% (x2.5) |
| Intellect Devourer | 3 | Devour Intellect comes free with its attack | It takes its action | 1.4% (x3.1) | 0.5% (x2.3) |
| Ankheg | 3 | A group sprays 4d6 acid each | Acid Spray 2d6 | 1.3% (x2.9) | 0.3% (x1.4) |
| Cockatrice | 1 | Petrifying Bite | +4 on the save | 0.8% (x3.7) | 0.3% (x1.7) |
| Gorgon | 8 | Breath turns to stone at once on failing by 5 | Stone always takes two failed saves | 8.3% (x2.9) | 3.8% (x1.9) |
| Mind Flayer | 9 | Mind Blast stuns for 3d4 rounds | Stuns for 1 round | 9.8% (x2.2) | 2.5% (x0.7) |

## Kill one character, or make parties run

| Monster | DL | Problem | Suggestion | Now | With the change |
|---|---|---|---|---|---|
| Roper | 8 | AC 20 and 34 damage a round | DL 9 | 3.2% wiped, 38 dead per 100 fights | 2.9%, 34 (still x2.5) |
| Scarecrow | 1/2 | Whispering Aura hurts the whole front line each round | Drop the aura, or make it one target | 57% of parties run (x2.1) | 23% (x0.9) |
| Bullywug | 1/4 | Leaping Strike gives advantage | Drop the advantage | 35% run (x1.6) | 28% (x1.4) |

**Holding is what kills single characters.** Giant Spider, Mimic, Giant Scorpion and Crocodile are fair fights, but the party does not wait for anyone who is held when it runs (David's rule), so whoever is stuck dies. Without the hold, deaths per 100 fights drop from 16 to 2 (Giant Spider), 26 to 1 (Mimic), 20 to 3 (Giant Scorpion) and 9 to 2 (Crocodile). A rule may be better than changing the monsters: for example, one ally can use an action to pull someone free.

## Weak for their DL

Cult Fanatic (DL 3), Orc Shaman (DL 4), Druid (DL 6), Cult Leader and Drow Priestess (DL 8) have about half the hit points of others at their DL, or less, and weak attacks. More hit points alone (28, 35, 45, 75 and 75) barely helped: parties are wiped out or run about as rarely as before. They need better spells too, or a lower DL. Part of this may be the simulator: monsters do not cast protection or summoning spells yet.

## Next in line once these are fixed

Cloaker and Hobgoblin Warlord (DL 7, about x2 each and 10% of all wipes between them), Carrion Crawler and Banshee (DL 4), Ghoul King (DL 6), Medusa (DL 9), High Priest (DL 8), Archpriest (DL 11).
