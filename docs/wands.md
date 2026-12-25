# Wands: rarities and tests

David, 2026-12-25: give the base wands, those that copy a single spell, a rarity; build them; test whether they are too weak or too powerful, and iterate. Wands can be very powerful, and should be.

**From the Magic Items sheet:** the lines "Wand - level 1 spell" to "level 5", the seven themed wands, and 1d20+80 charges for each. **Everything else here is Claude's:** the rarities, that anyone can use a wand, that one character carries up to four, and that a wand uses up no materials (as David ruled for scrolls).

## Proposed rarities

They are in `simulator/data/wands.json`. Change them there.

| Wand | First try | Now |
|---|---|---|
| Any level 1 spell | Rare B | Uncommon D |
| Any level 2 spell | Rare D | Rare A |
| Any level 3 spell | Very Rare D | Rare C |
| Any level 4 spell | Legendary A | Very Rare A |
| Any level 5 spell | Legendary E | Very Rare C |
| Magic Missiles | Rare B | Uncommon D |
| Entangle | Rare B | Rare B |
| Web | Rare D | Rare D |
| Lightning | Very Rare D | Very Rare A |
| Fear | Very Rare D | Very Rare B |
| Fire | Legendary A | Very Rare C |
| Frost | Legendary E | Very Rare D |

The first try priced a wand at about 90 scrolls. That was too dear: Legendary items mostly turn up from level 17, where few parties get, and the wands were weaker than other items of their rarity.

## How strong they are

One item is given to a party at level 11. The figure is how many more parties in 100 then reach level 13. Without an item, 55 or 56 do. Each figure rests on 2,000 or 3,000 campaigns, so 2 points either way is luck.

| Wand | More reach level 13 |
|---|---|
| Fear | +8 |
| Frost | +7 |
| Fire | +6 |
| Web | +5 |
| Lightning | +4 |
| Entangle | +3 |
| Magic Missiles | +1 |

| Wand of a random spell | Those that work, on average |
|---|---|
| Level 1 | +1 |
| Level 2 | +2 |
| Level 3 | +2.5 |
| Level 4 | +3.5 |
| Level 5 | +3 |

About four spells in ten do nothing in a fight, so a wand found at random is worth less than that. For comparison: Cloak of Protection +4, Amulet of Health +8, Ring of Invisibility +7, Cloak of Invisibility +11, Ring of Free Action +12.

## Wands that stand out

Too strong for the rarity of their level:

| Wand | More reach level 13 |
|---|---|
| Find Greater Steed (level 4) | +17 |
| Stoneskin (4) | +10 |
| Aura of Vitality (3) | +10 |
| Death Ward (4) | +10 |
| Mass Cure Wounds (5) | +10 |
| Find Steed (2) | +8 |
| Mass Healing Word (3) | +7 |
| Prayer of Healing (2) | +7 |

At level 14, Stoneskin (+14) beats the Cloak of Invisibility (+10). The reason is the same for all eight: about 90 charges let the party do all day what a caster can do once or twice. A steed that falls is simply called again, and Stoneskin costs no diamond dust.

Weakest: most level 1 wands, and any whose spell targets one kind of creature, such as Charm Mammal. Control and healing age well. Damage does not: at level 14 the Wand of Lightning adds nothing.

## Do they upset the game?

No. Over 10,000 campaigns each, with no wands, the first try and the rarities above, the share of parties reaching each level is the same within luck (level 15: 13.4%, 13.5% and 13.8%). Wands that do something in a fight are found a little less than once a campaign.

## For David

- The strong ones could be left as lucky finds, or taken out of the random lines and given a rarity of their own.
- Who can use a wand?
