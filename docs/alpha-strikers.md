# Alpha strikers: damage against their DL and their family

**Decided:** David went through these one by one on 2026-12-26. His changes are in [`monster-changes.md`](monster-changes.md), and the results at the end of [`simulator-plan.md`](simulator-plan.md). The tables below are from before that.

For David, 2026-12-26. These are the monsters that most often wipe out a party before it has had a turn, which is now 66% of all wipes. Nothing here is in the Monster Manual or used by the simulator. The changes tried are in `simulator/changes/alpha-strikers.json`.

**Short answer.** There are two different problems. Some hit too hard all the time (the bears, the Owlbear, the Ghast, the Triceratops). Others hit normally but have a very big opening turn (Ankheg, Wyvern, Rhinoceros, Deinonychus, Pteranodon, Minotaur, Griffon, Champion, Fire Giant Dreadnought). The Fog Giant, Elephant and Mammoth are close to others of their DL.

How to read the tables:

- **Damage a round:** weapon attacks if every one hits, as in the DM Guide. Charges, poison, spells and breath are not in it.
- **Middle of its DL:** the middle one of the monsters of that DL that come in groups. From DL 9 up there are only 2 to 4 of these, so treat those comparisons as rough.
- **DM Guide:** its range of damage per round for the DL.
- **Opening turn of three:** the share of a rested party's hit points that three of them really take in their first turn, misses and abilities included, at the level where that DL is Primary. 600 fights each. Damage beyond what kills is counted.
- An asterisk marks monsters that only come alone in play.

## Against their DL

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Brown Bear | 2 | 13 | 8.5 (x1.5) | 7 to 12 | 24% | 13% (x1.8) |
| Ghast | 3 | 14.5 | 9 (x1.6) | 9 to 17 | 22% | 15% (x1.5) |
| Deinonychus | 4 | 14.5 | 12.75 (x1.1) | 12 to 22 | 34% | 16% (x2.1) |
| Ankheg | 4 | 13.5 | 12.75 (x1.1) | 12 to 22 | 49% | 16% (x3.0) |
| Cave Bear | 5 | 25 | 15.5 (x1.6) | 15 to 29 | 34% | 17% (x2.0) |
| Rhinoceros | 5 | 18 | 15.5 (x1.2) | 15 to 29 | 39% | 17% (x2.3) |
| Owlbear | 6 | 32.5 | 22 (x1.5) | 18 to 34 | 36% | 23% (x1.6) |
| Minotaur | 6 | 28 | 22 (x1.3) | 18 to 34 | 43% | 23% (x1.9) |
| Griffon | 6 | 28.5 | 22 (x1.3) | 18 to 34 | 38% | 23% (x1.6) |
| Elephant | 7 | 38 | 31.5 (x1.2) | 22 to 41 | 42% | 32% (x1.3) |
| Wyvern | 8 | 30 | 30 (x1.0) | 26 to 48 | 50% | 22% (x2.3) |
| Triceratops | 9 | 60.5 | 46.5 (x1.3) | 31 to 57 | 60% | 47% (x1.3) |
| Fog Giant | 10 | 54 | 50 (x1.1) | 37 to 69 | 58% | 52% (x1.1) |
| Champion | 12 | 51 | 39.5 (x1.3) | 49 to 92 | 71% | 50% (x1.4) |
| Fire Giant Dreadnought | 13 | 75 | 63 (x1.2) | 54 to 100 | 89% | 61% (x1.5) |

**Why the DL does not show it.** The DM Guide spreads damage over four rounds, so a charge or a one-off spray in round 1 counts for a quarter. It also counts every attack as hitting, so a high attack bonus is not in it. A group of alpha strikers ends the fight in one or two rounds, when those are what matter. This is Claude's reading of the numbers, not something tested by itself.

## Against their family

Dinosaurs, giants and bears are families in the Monster Manual notes. Chargers, fighters and flyers are Claude's groupings.

### Bears (and the Owlbear)

The whole family hits about 1.5 to 1.6 times as hard as the middle of its DL, so it is consistent: a change should be made to all of them. The DM Guide's own example Owlbear has STR 18, 59 HP and 25 damage, not STR 19, 40 HP and 32.5.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Black Bear | 1 | 9 | 5.5 (x1.6) | 5 to 9 | 19% | 13% (x1.5) |
| Brown Bear | 2 | 13 | 8.5 (x1.5) | 7 to 12 | 24% | 13% (x1.8) |
| Cave Bear | 5 | 25 | 15.5 (x1.6) | 15 to 29 | 34% | 17% (x2.0) |
| Owlbear | 6 | 32.5 | 22 (x1.5) | 18 to 34 | 36% | 23% (x1.6) |

### Dinosaurs

Attacks climb in step with DL. The Triceratops is the one above the guide's range. The Deinonychus gets an extra attack from Pounce. The Pteranodon's bite almost never misses in its opening turn, with +4 from Dive and advantage from Pack Tactics.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Velociraptor | 0.5 | 5 | 4.5 (x1.1) | 4 to 7 | 14% | 7% (x2.1) |
| Pteranodon | 1 | 7 | 5.5 (x1.3) | 5 to 9 | 33% | 13% (x2.6) |
| Deinonychus | 4 | 14.5 | 12.75 (x1.1) | 12 to 22 | 34% | 16% (x2.1) |
| Allosaurus | 7 | 35.5 | 31.5 (x1.1) | 22 to 41 | 33% | 32% (x1.0) |
| Triceratops | 9 | 60.5 | 46.5 (x1.3) | 31 to 57 | 60% | 47% (x1.3) |
| Tyrannosaurus Rex * | 10 | 66 | 50 (x1.3) | 37 to 69 | 76% | 52% (x1.5) |

### Chargers

Ordinary attacks are normal. The Charge is what stands out, most for the Rhinoceros, Warhorse and Minotaur. The Elephant and Mammoth are close to others of their DL.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Elk | 1 | 5.5 | 5.5 (x1.0) | 5 to 9 | 21% | 13% (x1.6) |
| Boar | 0.5 | 3.5 | 4.5 (x0.8) | 4 to 7 | 11% | 7% (x1.6) |
| Warhorse | 2 | 10 | 8.5 (x1.2) | 7 to 12 | 27% | 13% (x2.0) |
| Giant Boar | 4 | 10 | 12.75 (x0.8) | 12 to 22 | 21% | 16% (x1.2) |
| Rhinoceros | 5 | 18 | 15.5 (x1.2) | 15 to 29 | 39% | 17% (x2.3) |
| Minotaur | 6 | 28 | 22 (x1.3) | 18 to 34 | 43% | 23% (x1.9) |
| Elephant | 7 | 38 | 31.5 (x1.2) | 22 to 41 | 42% | 32% (x1.3) |
| Mammoth | 9 | 46 | 46.5 (x1.0) | 31 to 57 | 50% | 47% (x1.1) |

### Giants

The true giants are in step, and so is the Fog Giant: it is dangerous because everything at DL 10 hits hard. The Cyclops hits above its DL. The Dreadnought adds a Charge of 4d8 to the strongest attacks of the group giants.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Ettin | 7 | 32 | 31.5 (x1.0) | 22 to 41 | 31% | 32% (x1.0) |
| Hill Giant | 8 | 36 | 30 (x1.2) | 26 to 48 | 38% | 22% (x1.7) |
| Cyclops | 8 | 41 | 30 (x1.4) | 26 to 48 | 43% | 22% (x1.9) |
| Frost Giant | 9 | 46 | 46.5 (x1.0) | 31 to 57 | 42% | 47% (x0.9) |
| Stone Giant | 9 | 47 | 46.5 (x1.0) | 31 to 57 | 44% | 47% (x0.9) |
| Fire Giant | 10 | 50 | 50 (x1.0) | 37 to 69 | 52% | 52% (x1.0) |
| Fog Giant | 10 | 54 | 50 (x1.1) | 37 to 69 | 58% | 52% (x1.1) |
| Fire Giant Dreadnought | 13 | 75 | 63 (x1.2) | 54 to 100 | 89% | 61% (x1.5) |

### Fighters

The Champion adds 2d8 to each of three hits while above half hit points, which is always so in its opening turn: 78 a round, not 51.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Veteran | 4 | 13 | 12.75 (x1.0) | 12 to 22 | 14% | 16% (x0.9) |
| Gladiator | 5 | 17 | 15.5 (x1.1) | 15 to 29 | 16% | 17% (x1.0) |
| Knight | 5 | 13 | 15.5 (x0.8) | 15 to 29 | 17% | 17% (x1.0) |
| Champion | 12 | 51 | 39.5 (x1.3) | 49 to 92 | 71% | 50% (x1.4) |
| Blackguard | 13 | 51 | 63 (x0.8) | 54 to 100 | 33% | 61% (x0.5) |

### Flyers

The Wyvern's attacks are exactly in the middle. Its Dive and the 7d6 poison of its sting are not.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Peryton | 4 | 12 | 12.75 (x0.9) | 12 to 22 | 22% | 16% (x1.4) |
| Griffon | 6 | 28.5 | 22 (x1.3) | 18 to 34 | 38% | 23% (x1.6) |
| Manticore | 7 | 20.5 | 31.5 (x0.7) | 22 to 41 | 33% | 32% (x1.0) |
| Wyvern | 8 | 30 | 30 (x1.0) | 26 to 48 | 50% | 22% (x2.3) |
| Chimera * | 9 | 63 | 46.5 (x1.4) | 31 to 57 | 35% | 47% (x0.7) |

### Ghouls

Only the Ghast is out of step: it hits as hard as the Carrion Ghast, one DL above it.

| Monster | DL | Damage a round | Middle of its DL | DM Guide | Opening turn of three | Middle of its DL |
|---|---|---|---|---|---|---|
| Ghoul | 2 | 9.5 | 8.5 (x1.1) | 7 to 12 | 16% | 13% (x1.2) |
| Ghast | 3 | 14.5 | 9 (x1.6) | 9 to 17 | 22% | 15% (x1.5) |
| Carrion Ghast | 4 | 14.5 | 12.75 (x1.1) | 12 to 22 | 19% | 16% (x1.2) |
| Ghoul King * | 6 | 27 | 22 (x1.2) | 18 to 34 | 36% | 23% (x1.6) |

## Suggested damage: those that always hit too hard

Each loses 1 or 2 points of STR (the Triceratops, Cave Bear and Ghast 2, the others 1). Damage and attack bonus follow from the Ability Score Tables. Dice, number of attacks and abilities stay. All keep their DL by the guide's formula, except that the Owlbear needs 43 HP and not 40 to stay DL 6.

| Monster | DL | STR | Damage a round | Wiped: now | With the change |
|---|---|---|---|---|---|
| Black Bear | 1 | 15 to 14 | 9 to 7 | not among the worst | 0.1% (x1.3) |
| Brown Bear | 2 | 17 to 16 | 13 to 11 | 0.1% before a turn (x4.7) | 0.1% (x1.3) |
| Ghast | 3 | 16 to 14 | 14.5 to 10.5 | 0.3% (x3.4) | 0.1% (x1.6) |
| Cave Bear | 5 | 20 to 18 | 25 to 19 | 0.6% (x2.6) | 0.2% (x1.1) |
| Owlbear | 6 | 19 to 18 | 32.5 to 26.5 | 1.3% (x3.0) | 0.7% (x1.6) |
| Triceratops | 9 | 22 to 20 | 60.5 to 54.5 | 2.5% (x2.1) | 1.5% (x1.5) |

20,000 campaigns each way, all six together. Parties reaching level 10 go from 79% to 80%, level 13 from 63% to 65% and level 15 from 42% to 45% (10,000 campaigns each). So this puts the six in line, but it does not change how far parties get by much.

## The big opening turns

Not tried yet. Their ordinary attacks are fine, so the number to look at is the damage of the opening ability: Charge (Rhinoceros 2d8, Minotaur 3d6, Fire Giant Dreadnought 4d8), Acid Spray (Ankheg 4d6 to two characters), poison (Wyvern 7d6), Pounce (Deinonychus and Griffon, an extra attack) and the Champion's 2d8 above half hit points.
