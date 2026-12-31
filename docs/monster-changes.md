# Monster changes for the Monster Manual agent

Changes David decides on while testing in the dungeon simulator that the Monster Manual does not have yet. Add each new one here and in `simulator/data/rulings.json`, and take it out of both once the manual is published with it and imported.

## Waiting for the manual

DL, with the attack bonus, saves, XP and gold that follow it (David, 2026-12-31). Saves are DEATH / ITEM / PETRI / BLAST / SPELL. Damage, AC, HP and abilities stay as they are.

| Monster | DL | XP | Gold | Attack | Saves |
|---|---|---|---|---|---|
| Dryad | 1 to 2 | 100 | 165 gp | claw +3, no change | 13 / 17 / 13 / 15 / 18 |
| Pink Horror | 2 to 3 | 250 | 400 gp | claw +4, fire bolt +4 | 12 / 13 / 12 / 13 / 12, no change |
| Invisible Stalker | 6 to 7 | 850 | 1,400 gp | vortex +7, no change | 11 / 15 / 11 / 13 / 15 |
| Flamer of Tzeentch | 6 to 7 | 850 | 1,400 gp | burning touch +6, fire bolt +7, no change | 10 / 11 / 10 / 11 / 10, no change |
| Beast of Nurgle | 7 to 8 | 1,000 | 1,650 gp | tentacle +9 | 9 / 10 / 9 / 10 / 9 |

"No change" means the tables give the same number at the new DL.

Every earlier change is in the manual, and the simulator has imported it as of 2026-12-31 (316 monsters).

**When a DL changes, attack bonus and saves follow it** (David, 2026-12-31). A change list must never say that nothing else in the stat block changes.

**Do not lower these** (David, 2026-12-27): Drow Priestess (DL 8), Cult Leader (DL 8), Druid (DL 6), Cult Fanatic (DL 3). They looked weak only because the simulator played them badly.

# Encounter rules

These stay out of the Monster Manual: stat blocks do not say how many appear. The simulator uses them.

## How many appear

- **Black Bear, Brown Bear, Cave Bear:** at most 2 together.
- **Battle Horror, Champion, Fire Giant Dreadnought, Skriaxit:** at most 2 together.
- **Cult Fanatic, Manticore:** at most 2 together (David, 2026-12-27).
- **Two-headed Troll, Dire Troll, Hungry Sorrowsworn:** at most 2 together (David, 2026-12-29).
- **War Priest, Priest, Hedge Wizard, Mummy, Carrion Crawler, Intellect Devourer, Gorgon, Basilisk, Cockatrice:** at most 2 together (David, 2026-12-27: they hold, paralyze or petrify). As before, two only when they are at least 2 steps of DL below the Primary DL, and only one from dungeon level 8.
- **Minotaur:** at most 3 together.
- **Dryad:** at most 3 together (David, 2026-12-31).
- **Templar, Drow Priestess:** never in a group or as a follower. Alone, or as a boss.
- **Keeper of Secrets, Great Unclean One, Lord of Change, Bloodthirster:** never in a group or as a follower (David, 2026-12-30).

## Rules for charging, pouncing and diving

David's rulings on how these are played.

- A charge or pounce does not happen if the party had its turn first. If one is used by a monster already in melee, it takes opportunity attacks.
- A diving monster (Aarakocra, Pteranodon, Peryton, Wyvern) can fly off and dive again, but takes opportunity attacks from whoever is in melee with it. Specific beats general: a Peryton has Flyby, so it takes none.
- Around one character there is room for 3 monsters up to Medium, 2 Large, or 1 Huge or Gargantuan. Mixed sizes share the room.
