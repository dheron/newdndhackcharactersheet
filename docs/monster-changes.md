# Monster changes for the Monster Manual agent

Changes David decides on while testing in the dungeon simulator that the Monster Manual does not have yet. Add each new one here and in `simulator/data/rulings.json`, and take it out of both once the manual is published with it and imported.

## Waiting for the manual

A clean copy with only the manual's changes, to hand over: [`monster-manual-changes-to-make.md`](monster-manual-changes-to-make.md).

The changes before these were published on 2026-12-26 and are imported.

**New DLs** (David, 2026-12-26 to 2026-12-28). Attack bonus, saves, XP and gold follow the new DL, from the manual's own tables. Everything else stays. Saves are DEATH/ITEM/PETRI/BLAST/SPELL.

| Monster | DL now | New DL | Attack bonus | Saves | XP | Gold |
|---|---|---|---|---|---|---|
| Phantom Warrior | 4 | **3** | +5 (same) | 13/17/13/15/17 | 250 | 400 |
| Orc Shaman | 4 | **3** | +4 (same) | 15/13/14/16/11 | 250 | 400 |
| Mind Flayer | 9 | **10** | +9 | 8/9/8/9/8 | 1,700 | 2,800 |
| Stone Golem | 11 | **10** | +13 (same) | 9/13/9/11/14 | 1,700 | 2,800 |
| Storm Giant | 11 | **12** | +16, longbow +10 | 8/12/8/10/13 | 2,800 | 11,000 |
| Archpriest | 13 | **14** | +10 (same) | 10/7/9/11/6 | 4,300 | 25,500 |
| Drow Matron Mother | 14 | **15** | +11, dagger +13 | 9/7/8/10/5 | 5,200 | 30,500 |
| Lich | 17 | **18** | +12 | 4/5/4/5/4 | 8,500 | 50,000 |

The Orc Shaman goes to 3. An earlier version of this list said 2.

**Changed attacks and abilities** (David, 2026-12-27 and 2026-12-28). The DL, XP and gold stay.

- **Grell** (DL 4): remove Hold. New text: "**Paralyzing Tentacle:** A creature hit by the tentacle makes a DEATH save with a +4 modifier or is paralyzed for 2d4 rounds."
- **Svirfneblin** (DL 1/2): new text: "**Stun Dart (1/day):** As an action, the svirfneblin throws a dart at a point within 40 ft. Each creature within 5 ft. of that point makes a DEATH save with a +4 modifier or is stunned until the end of its next turn. A creature that succeeds is immune to stun darts until the start of its next turn."
- **Mummy** (DL 5) and **Mummy Lord** (DL 14), Curse: a DEATH save instead of a PETRI save, and remove "or to 0 HP by a fist" (David, 2026-12-28).
- **Mud Golem** (DL 8): each slam does 2d8+3 (was 3d8+3). Smother does 1d8 (was 2d8).
- **Harpy** (DL 4), Luring Song: the SPELL save has a +4 modifier. Add: "A creature can use its action to shake a charmed creature, which repeats the save with advantage." (Claude's wording of David's rule.)
- **Carrion Crawler** (DL 4), Paralyzing Tentacle: the DEATH save has a +4 modifier.
- **Intellect Devourer** (DL 3), Devour Intellect: the DEATH save has a +4 modifier.
- **Owlbear** (DL 5), Hug: add "The owlbear can't use its claws while it holds a target. It can still use its beak." (Claude's wording of David's rule.)

The Giant Scorpion's new sting is in the manual already.

**Do not lower these after all** (David, 2026-12-27). They looked weak only because the simulator played them badly. If you have already lowered them, put them back: Drow Priestess to DL 8, Cult Leader to DL 8, Druid to DL 6, Cult Fanatic to DL 3, with the attack bonus, saves, XP and gold they had before.

# Encounter rules

These stay out of the Monster Manual: stat blocks do not say how many appear. The simulator uses them.

## How many appear

- **Black Bear, Brown Bear, Cave Bear:** at most 2 together.
- **Battle Horror, Champion, Fire Giant Dreadnought, Skriaxit:** at most 2 together.
- **Cult Fanatic, Manticore:** at most 2 together (David, 2026-12-27).
- **War Priest, Priest, Hedge Wizard, Mummy, Carrion Crawler, Intellect Devourer, Gorgon, Basilisk, Cockatrice:** at most 2 together (David, 2026-12-27: they hold, paralyze or petrify). As before, two only when they are at least 2 steps of DL below the Primary DL, and only one from dungeon level 8.
- **Minotaur:** at most 3 together.
- **Templar, Drow Priestess:** never in a group or as a follower. Alone, or as a boss.

## Rules for charging, pouncing and diving

David's rulings on how these are played.

- A charge or pounce does not happen if the party had its turn first. If one is used by a monster already in melee, it takes opportunity attacks.
- A diving monster (Aarakocra, Pteranodon, Peryton, Wyvern) can fly off and dive again, but takes opportunity attacks from whoever is in melee with it. Specific beats general: a Peryton has Flyby, so it takes none.
- Around one character there is room for 3 monsters up to Medium, 2 Large, or 1 Huge or Gargantuan. Mixed sizes share the room.
