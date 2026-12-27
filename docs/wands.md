# Wands: rarities and tests

David, 2026-12-25: give the base wands, those that copy a single spell, a rarity; build them; test whether they are too weak or too powerful, and iterate. Wands can be very powerful, and should be.

**From the Magic Items sheet:** the lines "Wand - level 1 spell" to "level 5", the seven themed wands, and 1d20+80 charges for each. **David, 2026-12-26:** a wand is for those with its spell on their class list, able to cast it or not, and for Thieves with Use Magic Device (level 10). Wands cast at 6th level or higher. The strong single-spell wands stay as they are.

**Everything else here is Claude's:** the rarities, that one character carries up to four, and that a wand uses up no materials (as David ruled for scrolls).

## Which spells

**David, 2026-12-27:** a wand of one spell holds a spell from the tab "Valid Wand Spells" of the Magic Items sheet, and a spell with more stars there is found more often. 142 spells, levels 1 to 6. The list is copied to `simulator/data/wands.json`.

**David agreed, 2026-12-27:**

- Each star adds as much as the first chance: no star 1, one star 2, four stars 5. So of level 3 wands about 1 in 10 is Fireball, and 1 in 49 is Sleet Storm. It is `perStar` in `wands.json`.
- The list has level 6 spells, but the wands tab has no "Wand - level 6 spell" and no rarity for one. It is Very Rare D, the next step up.

**In the simulator:**

- A wand of Counterspell works as a reaction, once a round, for a charge.
- The seven wands the sheet names (Fire, Frost, Web and so on) are as before.
- 24 of the spells do nothing in the simulator, such as Knock and Darkvision. Those wands are found but not used.

## Proposed rarities

They are in `simulator/data/wands.json`. Change them there.

| Wand | First try | Now |
|---|---|---|
| Any level 1 spell | Rare B | Uncommon D |
| Any level 2 spell | Rare D | Rare A |
| Any level 3 spell | Very Rare D | Rare C |
| Any level 4 spell | Legendary A | Very Rare A |
| Any level 5 spell | Legendary E | Very Rare C |
| Any level 6 spell (2026-12-27) | | Very Rare D |
| Magic Missiles | Rare B | Uncommon D |
| Entangle | Rare B | Rare B |
| Web | Rare D | Rare D |
| Lightning | Very Rare D | Very Rare A |
| Fear | Very Rare D | Very Rare B |
| Fire | Legendary A | Very Rare C |
| Frost | Legendary E | Very Rare D |

The first try priced a wand at about 90 scrolls. That was too dear: Legendary items mostly turn up from level 17, where few parties get, and the wands were weaker than other items of their rarity.

## Rules as built

- **6th level** means a 6th level spell slot (David), using the Spell Compendium's "Higher" line. Fireball does 11d6 and Cure Wounds heals 6d8. The level is `castAt` in `simulator/data/wands.json`.
- The 6d6 for the Wands of Fire, Frost and Lightning in the sheet's Claude Description column is no longer used.
- The Wand of Magic Missiles spends a charge for each missile, as that column says, so eight at once.
- A Wizard can use the Wizard spells in a themed wand, and so on. Each spell in it is checked by itself.
- A wand nobody can use stays with the party until someone can.

## How far a wand takes a party

These were run before the list of 2026-12-27: Stoneskin and Aura of Vitality are not on it. A party gets one wand at level 5. The figures are parties in 100 that reach each level (2,000 campaigns each, so 2 or 3 points either way is luck). Surprise is checked for only with wandering monsters.

| Wand | Level 10 | Level 12 | Level 15 |
|---|---|---|---|
| None | 76 | 57 | 18 |
| Lightning | 84 | 66 | 21 |
| Fear | 83 | 66 | 21 |
| Frost | 83 | 66 | 19 |
| Fireball | 83 | 65 | 20 |
| Mass Cure Wounds | 83 | 64 | 19 |
| Fire | 82 | 65 | 19 |
| Web | 81 | 64 | 21 |
| Aura of Vitality | 81 | 64 | 23 |
| Cure Wounds | 80 | 61 | 19 |
| Magic Missiles | 78 | 58 | 18 |
| Stoneskin | 77 | 59 | 18 |

## Why not further

- **Many parties die before their first turn.** That was 48% of all failed campaigns with surprise in every fight, and is 42% now that only wandering monsters surprise. No wand helps there.
- As a check, a Fireball wand doing 105d6, with surprise in every fight, only took parties reaching level 15 from 13 in 100 to 19.
- About one party in five has nobody who can use a Fireball wand.
- Useful wands are found a little less than once a campaign, and mostly late. So what wands do for a party that has one hardly shows in the average of all campaigns.

An earlier version of this page had wands casting at their own level, usable by anyone, and said they hardly mattered. It measured the average of all campaigns, which hid what a wand does for the party that has it.
