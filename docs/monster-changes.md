# Monster changes for the Monster Manual agent

Changes David decides on while testing in the dungeon simulator that the Monster Manual does not have yet. Add each new one here and in `simulator/data/rulings.json`, and take it out of both once the manual is published with it and imported.

## Waiting for the manual

The changes before these were published on 2026-12-26 and are imported.

**Lower these DLs** (David, 2026-12-26: they are weak for their DL in the simulator). Attack bonus, saves, XP and gold follow the new DL. Everything else stays. Saves are DEATH/ITEM/PETRI/BLAST/SPELL.

| Monster | DL now | New DL | Attack bonus | Saves | XP | Gold |
|---|---|---|---|---|---|---|
| Phantom Warrior | 4 | **3** | +5 (same) | 13/17/13/15/17 | 250 | 400 |
| Orc Shaman | 4 | **2** | +3 | 16/13/15/17/12 | 100 | 165 |

**Do not lower these after all** (David, 2026-12-27). They looked weak only because the simulator played them badly. If you have already lowered them, put them back: Drow Priestess to DL 8, Cult Leader to DL 8, Druid to DL 6, Cult Fanatic to DL 3, with the attack bonus, saves, XP and gold they had before.

# Encounter rules

These stay out of the Monster Manual: stat blocks do not say how many appear. The simulator uses them.

## How many appear

- **Black Bear, Brown Bear, Cave Bear:** at most 2 together.
- **Battle Horror, Champion, Fire Giant Dreadnought, Skriaxit:** at most 2 together.
- **War Priest, Priest, Hedge Wizard, Mummy, Carrion Crawler, Intellect Devourer, Gorgon, Basilisk, Cockatrice:** at most 2 together (David, 2026-12-27: they hold, paralyze or petrify). As before, two only when they are at least 2 steps of DL below the Primary DL, and only one from dungeon level 8.
- **Minotaur:** at most 3 together.
- **Templar, Drow Priestess:** never in a group or as a follower. Alone, or as a boss.

## Rules for charging, pouncing and diving

David's rulings on how these are played.

- A charge or pounce does not happen if the party had its turn first. If one is used by a monster already in melee, it takes opportunity attacks.
- A diving monster (Aarakocra, Pteranodon, Peryton, Wyvern) can fly off and dive again, but takes opportunity attacks from whoever is in melee with it. Specific beats general: a Peryton has Flyby, so it takes none.
- Around one character there is room for 3 monsters up to Medium, 2 Large, or 1 Huge or Gargantuan. Mixed sizes share the room.
