# Is DL a good measure of danger?

An audit for David, 2026-12-25. Nothing in the game or the simulator was changed.

**Short answer.** From DL 1/2 to about DL 11, yes: a higher DL is reliably more dangerous. From DL 12 up, mostly not: the rows are too close together and monsters inside a row differ too much. At every level, how many monsters there are matters more than one step of DL. DL also climbs faster than parties do from about DL 7.

## How it was measured

Campaign results cannot answer this, because strong monsters only meet strong parties and parties run away. So every monster above DL 0 fought the same parties at every party level from 1 to 20: 240 fights each, alone and in threes (also in sixes up to DL 2), 2.7 million fights in all. Parties were rested, with the items found on the way up, and nobody ran.

A monster's **danger** here is the party level at which it wipes out half of the parties. Higher is worse. It is accurate to about 0.2 of a level.

Two more tests: 48 or so monsters with one number changed at a time, and all of them with abilities switched off (120 fights each). And 967,000 campaign fights, with running away, to see what decides who dies.

## Between DLs

"Harder" is how often a random monster of the higher DL is more dangerous than a random one of the lower DL. 50% would mean that DL says nothing.

| DLs | Tested | 1 DL apart | 2 apart | 3 apart | DL explains |
|---|---|---|---|---|---|
| 1/2 to 5 | in threes | 87% | 96% | 98% | 85% of the difference |
| 6 to 11 | in threes | 80% | 89% | 98% | 73% |
| 6 to 11 | alone | 75% | 89% | 100% | 70% |
| 12 to 22 | alone | 63% | 59% | 68% | 50% |
| 12 to 16 | alone | 66% | 60% | 76% | 18% |

Without casters, DL 12 to 22 comes out at 67%, 74% and 78%. Better, but still far worse than lower down.

Danger of one monster, by DL:

| DL | Middle | Lowest | Highest |
|---|---|---|---|
| 11 | 7.7 | Archpriest 6.9 | Stone Golem 8.4 |
| 12 | 11.9 | Efreeti 7.9 | Iron Golem 14.2 |
| 13 | 11.3 | Vampire 11.2 | Adult White Dragon 13.3 |
| 14 | 11.5 | Drow Matron Mother 7.6 | Beholder 13.5 |
| 15 | 13.8 | Ice Devil 11.3 | Adult Black Dragon 14.5 |
| 16 | 14.7 | Adult Blue Dragon 14.5 | Adult Red Dragon 15.0 |
| 17 | 8.9 | Archdruid 7.0 | Lich 10.8 |
| 18 | 16.0 | Storm Giant King 14.1 | Balor 18.0 |
| 19 | 15.6 | Dracolich 14.1 | Pit Fiend 17.7 |
| 20 to 22 | 18.8 | Ancient Green Dragon 17.4 | Ancient Red Dragon 19.2 |

DL 12, 13 and 14 cannot be told apart.

**Why.** In the DM Guide's table the top of each row from DL 1 to 11 is 1.6 to 1.9 times its bottom. At DL 12 it is 1.3 times, and from DL 13 about 1.2. All of DL 12 to 20 covers less than five times, which is about three rows lower down. One change to HP or one uncounted ability moves a monster several rows.

## Within a DL

How many monsters are within one DL of what their number says:

| DLs | Within 1 DL | Within 2 DL |
|---|---|---|
| 1/2 to 5 (threes) | 92% | 98% |
| 6 to 8 (threes) | 89% | 95% |
| 9 to 10 (threes) | 86% | 95% |
| 12 to 22 (alone) | 24% | 48% |

Weak for their DL: Cult Fanatic, Orc Shaman, Drow Priestess, Cult Leader, Frost Giant Shaman, Drow Matron Mother, Mummy Lord, Lich, Archdruid, Ice Devil, Remorhaz, Storm Giant, Efreeti. Strong for it: Intellect Devourer, Clay Golem, Iron Golem, Treant (it animates two more), Adult White Dragon, Beholder. Casters are probably stronger at the table, see the limits below.

## DL climbs faster than parties

Three monsters at the Primary DL, against a rested party that does not run:

| Dungeon level | Primary DL | Parties wiped out | Lowest to highest monster |
|---|---|---|---|
| 3 | 2 | 9% | 2% to 24% |
| 5 | 4 | 21% | 2% to 48% |
| 7 | 6 | 39% | 7% to 62% |
| 8 | 7 | 52% | 35% to 70% |
| 9 | 8 | 57% | 7% to 93% |
| 10 | 9 | 72% | 41% to 90% |
| 11 | 10 | 75% | 18% to 95% |

One monster at the Primary DL wipes out 7% or less at all of these. The worksheet raises the Primary DL by one per dungeon level. Up to DL 5 one more DL needs about one more party level. From DL 6 to 11, in threes, it needs about 1.75. That is a large part of why campaigns end at levels 8 to 10.

## What matters more than DL

**Number of monsters.** Three of a monster are as dangerous as one that is 4 to 5 DLs higher.

**In campaigns**, each of these multiplies the odds of the party being wiped out:

| | Dungeon levels 2 to 5 | 6 to 8 | 9 to 13 |
|---|---|---|---|
| The party is surprised | x6.1 | x7.0 | x8.1 |
| Below half hit points | x5.8 | x5.7 | x4.3 |
| One character missing | x7.7 | x5.6 | x4.5 |
| One more monster | x1.5 | x2.1 | x2.0 |
| One DL higher | x1.6 | x1.3 | x1.3 |

These campaigns were run before David's rule that a party goes to town when it runs and has someone to replace. With it, 99.9% of fights are at full strength, so the row for a missing character hardly comes up any more.

DL looks small here partly because the worksheet already keeps it close to the party's level, and because parties run from fights they are losing. The tests above show that it still matters.

**What the DL formula leaves out.** Each change, in party levels of danger, with abilities off:

| Change | DL 1/2 to 5, threes | DL 6 to 11, threes | DL 12 to 22, alone |
|---|---|---|---|
| Damage x1.5 | +0.5 | +1.6 | +1.3 |
| Hit points x1.5 | +0.5 | +0.8 | +0.85 |
| Attack bonus +3 | +0.4 | +1.0 | +0.4 |
| AC +3 | +0.3 | +0.3 | +0.55 |
| Saves 3 better | 0 | +0.3 | +0.55 |

- The formula treats HP and damage as equal. From DL 6 damage counts for up to twice as much.
- It leaves out the attack bonus, which is worth about as much as half again the HP in groups. Middle attack bonuses in the manual are well above the table's: 13 against 9 at DL 10, 16 against 10 at DL 12 and 18 against 12 at DL 18.
- Its 8% for each point of AC is about right.
- Abilities are worth little on average up to DL 11, but up to 6 party levels in groups for hold, paralyze, petrify and swallow (Gelatinous Cube, Gorgon, High Priest, Court Wizard, Mind Flayer). At DL 12 to 16 they are worth 2.6 levels on average, and at DL 17 to 22, 3.4. There, what the formula does not count is most of the difference.

## Limits

- Monsters pick at random among abilities they can use every turn, and do not cast protection spells. Good play makes casters more dangerous than this shows.
- There is no map: flying, reach, range and burrowing count for little.
- DL 13 and up has 1 to 6 monsters in a row, so single rows are not reliable. The pattern over all of them is.
- High-level parties have never been checked against play at a table.
- In threes, dangers above 20 are off the end of the scale, so DL 12 and up is judged alone.

## Suggestions

1. **Keep DL as it is from 0 to 11.**
2. **Make DL 12 and up wider.** Continue the 1.6 times step instead of 1.2. What is now DL 12 to 20 would become about three rows. Each would then be about 2 party levels harder than the last, against 0.8 now, while monsters inside a row differ by about 2. XP, saves and the worksheet would need to follow.
3. **Or keep the rows and judge by hand** with a simulator check of each monster at DL 12 and up. That costs nothing to change, but DL stays a label there.
4. **Budget by number as well as DL.** The number already falls near the Primary DL. From dungeon level 7 it could fall one more, or groups could come from one DL lower.
5. **Add the attack bonus to the formula**, and count holds, paralysis, petrification and swallowing when several monsters come together.
