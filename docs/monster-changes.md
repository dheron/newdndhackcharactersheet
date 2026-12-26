# Monster changes for the Monster Manual agent

Changes David decides on while testing in the dungeon simulator that the Monster Manual does not have yet. Add each new one here and in `simulator/data/rulings.json`, and take it out of both once the manual is published with it and imported.

## Waiting for the manual

The changes before these were published on 2026-12-26 and are imported.

**Lower these DLs** (David, 2026-12-26: they are weak for their DL in the simulator). Attack bonus, saves, XP and gold follow the new DL. Everything else stays. Saves are DEATH/ITEM/PETRI/BLAST/SPELL.

| Monster | DL now | New DL | Attack bonus | Saves | XP | Gold |
|---|---|---|---|---|---|---|
| Drow Priestess | 8 | **6** | melee +6, dagger +7, hand crossbow +7 | 14/11/13/15/10 | 700 | 1,150 |
| Cult Leader | 8 | **6** | +6 | 14/11/13/15/10 | 700 | 1,150 |
| Druid | 6 | **4** | +4 | 15/12/14/16/11 | 350 | 600 |
| Phantom Warrior | 4 | **3** | +5 (same) | 13/17/13/15/17 | 250 | 400 |
| Orc Shaman | 4 | **2** | +3 | 16/13/15/17/12 | 100 | 165 |
| Cult Fanatic | 3 | **1** | +3 | 16/14/15/17/12 | 50 | 85 |

# Encounter rules

These stay out of the Monster Manual: stat blocks do not say how many appear. The simulator uses them.

## How many appear

- **Black Bear, Brown Bear, Cave Bear:** at most 2 together.
- **Battle Horror, Champion, Fire Giant Dreadnought, Skriaxit:** at most 2 together.
- **Minotaur:** at most 3 together.
- **Templar:** never in a group or as a follower. Alone, or as a boss.

## Rules for charging, pouncing and diving

David's rulings on how these are played.

- A charge or pounce does not happen if the party had its turn first. If one is used by a monster already in melee, it takes opportunity attacks.
- A diving monster (Aarakocra, Pteranodon, Peryton, Wyvern) can fly off and dive again, but takes opportunity attacks from whoever is in melee with it. Specific beats general: a Peryton has Flyby, so it takes none.
- Around one character there is room for 3 monsters up to Medium, 2 Large, or 1 Huge or Gargantuan. Mixed sizes share the room.
