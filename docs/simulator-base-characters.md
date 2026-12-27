# Simulator base characters: draft for David's review

Generated from `simulator/data/builds.json` by `node simulator/tools/builds-doc.mjs`. Edit the data file, not this page.

Two builds for each class, three for the Fighter and one for the Thief. Weapons and armour are the starting equipment only: they will change as characters find magic items. The priorities are Claude's proposal. The options and spell names all come from the handbook and the spell lists.

## How the priorities are used

**The scores decide.** The build is only an idea until the scores are rolled. The player checks it after each roll and turns to another class if the rolls point there (David). The details are in `docs/simulator-plan.md`.

**Multiclass.** The first idea is a combination a quarter of the time, and other players take one when two scores turn out 17 or more (David). About 21% end up multiclass. Rangers, Paladins and Barbarians are only open to players who wanted one of the three or a Fighter, and Bards to players who wanted a Bard or a Thief (David). The 20 combinations in the handbook are put together from the builds below: weapons from the best fighting class, spells from each casting class.

**Stats.** The scores are rolled in this order (David; the two Wizard orders are Claude's). A combination rolls every score it needs first, then the rest. Needs: Fighter STR or DEX, Thief DEX, Wizard INT, Cleric and Druid WIS, Ranger WIS with STR or DEX, Bard INT with STR or DEX, Paladin STR, WIS and CHA 13, Barbarian STR, CON and a DEX that adds to AC. A combination needs what each of its classes needs. A Human or Half-Elf puts its two +1s on the second and third stats rolled. Race is random.

**Random picks.** Each time a character learns or prepares a spell, there is a 50% chance it takes a random combat spell from its class list instead of the next one on the priority list. That way every combat spell gets tested. The rules below describe the other half.

**Learning spells (Wizard and Bard).** The starting spellbook takes the first 1st level spells on the list, up to the number the character gets. At each new level the character learns the first spell it does not know from the highest spell level it can cast, then from the next level down.

**Defence first.** Whatever the lists say, every Wizard learns and prepares Shield, Mage Armor and Counterspell first, and Druids Barkskin (David). Rangers also start with Barkskin, Clerics and Paladins with Shield of Faith, and Bards with Mirror Image.

**Preparing spells.** The character prepares the first choice at every spell level it can cast, highest level first. Then it prepares the second choice at every level, and so on until it reaches its limit.

**Casting.** The rules for which prepared spell to cast in a fight are in `docs/simulator-plan.md`. The simulator casts damage, healing, control and the main protection spells so far.

**Small races.** Gnomes and Halflings have disadvantage with Heavy weapons, so builds with a great weapon switch to a Long Sword in two hands. The Enchanter Bard keeps the Heavy Crossbow and takes the disadvantage, because the Bard's starting options offer no other ranged weapon except thrown ones.

## Fighter

### Great Weapon Fighter

Holds the front line and hits the most dangerous enemy.

- **Stats:** STR, CON, DEX, then WIS, INT, CHA in random order
- **Weapons:** Two-handed Sword
- **Starting armour:** Chain Mail, or Chain Shirt
- **Weapon Specialization:** melee

### Sword and Shield Fighter

Holds the front line behind the best armour the party can buy.

- **Stats:** STR, CON, DEX, then WIS, INT, CHA in random order
- **Weapons:** Long Sword, Shield
- **Starting armour:** Chain Shirt
- **Weapon Specialization:** melee

### Archer

Shoots from the back line. Draws a sword when an enemy gets through.

- **Stats:** DEX, CON, STR, then WIS, INT, CHA in random order
- **Weapons:** Long Bow, Long Sword when an enemy gets close
- **Starting armour:** Leather
- **Weapon Specialization:** ranged

## Barbarian

### Great Axe Barbarian

Front line. Uses Reckless Attack.

- **Stats:** CON, STR, DEX, then WIS, INT, CHA in random order
- **Weapons:** Great Axe
- **Starting armour:** none

### Shield Barbarian

Front line. Relies on double Dexterity for AC, so uses Reckless Attack less.

- **Stats:** CON, STR, DEX, then WIS, INT, CHA in random order
- **Weapons:** Long Sword, Shield
- **Starting armour:** none

## Paladin

### Shield Paladin

Front line. Protects and heals.

- **Stats:** STR, WIS, CHA, CON, then DEX, INT in random order
- **Weapons:** Long Sword, Shield
- **Starting armour:** Chain Shirt

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Cure Wounds, Shield of Faith, Bless, Protection from Evil and Good |
| 2 | Aid, Lesser Restoration, Spiritual Hammer |
| 3 | Crusader's Mantle, Revivify, Aura of Vitality |
| 4 | Death Ward, Banishment, Aura of Life |
| 5 | Destructive Wave, Raise Dead |

### Great Weapon Paladin

Front line. Spends slots on smites.

- **Stats:** STR, WIS, CHA, CON, then DEX, INT in random order
- **Weapons:** Two-handed Sword
- **Starting armour:** Chain Mail, or Chain Shirt

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Thunderous Smite, Cure Wounds, Divine Favor, Searing Smite |
| 2 | Branding Smite, Aid, Magic Weapon |
| 3 | Blinding Smite, Revivify, Elemental Weapon |
| 4 | Staggering Smite, Death Ward |
| 5 | Banishing Smite, Holy Weapon |

## Ranger

### Archer Ranger

Shoots from the back line.

- **Stats:** DEX, WIS, CON, STR, then INT, CHA in random order
- **Weapons:** Long Bow, Long Sword when an enemy gets close
- **Starting armour:** Leather

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Hunter's Mark, Cure Wounds, Hail of Thorns, Ensnaring Strike |
| 2 | Aid, Magic Weapon, Barkskin |
| 3 | Lightning Arrow, Conjure Animals, Flame Arrows |
| 4 | Stoneskin, Conjure Woodland Beings |
| 5 | Swift Quiver, Conjure Volley |

### Two-Weapon Ranger

Front line with a weapon in each hand.

- **Stats:** STR, CON, WIS, DEX, then INT, CHA in random order
- **Weapons:** Long Sword, Long Sword in the other hand
- **Starting armour:** Scale Mail

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Hunter's Mark, Cure Wounds, Ensnaring Strike, Zephyr Strike |
| 2 | Barkskin, Aid, Magic Weapon |
| 3 | Elemental Weapon, Conjure Animals, Protection from Energy |
| 4 | Stoneskin, Freedom of Movement |
| 5 | Steel Wind Strike, Greater Restoration |

## Cleric

### War Cleric

Front line. Strengthens the party, then fights.

- **Stats:** WIS, STR, CON, then DEX, INT, CHA in random order
- **Weapons:** Long Sword, Shield
- **Starting armour:** Scale Mail

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Bless, Cure Wounds, Shield of Faith, Protection from Evil and Good |
| 2 | Spiritual Hammer, Aid, Hold Person, Lesser Restoration |
| 3 | Prayer, Revivify, Mass Healing Word, Dispel Magic |
| 4 | Banishment, Freedom of Movement |
| 5 | Holy Weapon, Raise Dead, Flame Strike, Mass Cure Wounds |
| 6 | Heal, Harm, Blade Barrier |
| 7 | Fire Storm, Resurrection, Divine Word |

### Healer

Back line. Healing comes before attacking.

- **Stats:** WIS, then STR, DEX, CON, INT in random order, CHA
- **Weapons:** Light Crossbow, Long Sword when an enemy gets close
- **Starting armour:** Chain Mail, or Scale Mail

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Cure Wounds, Bless, Command, Shield of Faith |
| 2 | Prayer of Healing, Aid, Lesser Restoration, Hold Person |
| 3 | Mass Healing Word, Revivify, Aura of Vitality, Remove Curse |
| 4 | Banishment, Freedom of Movement |
| 5 | Mass Cure Wounds, Raise Dead, Flame Strike, Insect Plague |
| 6 | Heal, Heroes' Feast, Sunbeam |
| 7 | Resurrection, Fire Storm, Regenerate |

## Druid

### Storm Druid

Back line. Area damage and control.

- **Stats:** WIS, CON, DEX, then STR, INT, CHA in random order
- **Weapons:** Sling, Quarterstaff when an enemy gets close
- **Starting armour:** Hide

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Entangle, Cure Wounds, Faerie Fire, Goodberry |
| 2 | Moonbeam, Flaming Sphere, Barkskin, Lesser Restoration |
| 3 | Call Lightning, Conjure Animals, Revivify, Erupting Earth |
| 4 | Ice Storm, Polymorph, Stoneskin, Wall of Fire |
| 5 | Insect Plague, Conjure Elemental, Greater Restoration |
| 6 | Heal, Sunbeam, Wall of Thorns |
| 7 | Fire Storm, Resurrection, Whirlwind |

### Shield Druid

Front line. Becomes a beast in serious fights, or toughens itself and fights.

- **Stats:** WIS, STR, CON, then DEX, INT, CHA in random order
- **Weapons:** Mace, Shield
- **Starting armour:** Hide

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Shillelagh, Cure Wounds, Faerie Fire, Thunderwave |
| 2 | Barkskin, Flame Blade, Heat Metal, Lesser Restoration |
| 3 | Conjure Animals, Revivify, Elemental Weapon, Protection from Energy |
| 4 | Stoneskin, Fire Shield, Polymorph, Giant Insect |
| 5 | Conjure Elemental, Wrath of Nature, Greater Restoration |
| 6 | Heal, Primordial Ward, Wall of Thorns |
| 7 | Regenerate, Fire Storm, Resurrection |

## Bard

### Enchanter Bard

Back line. Control and healing.

- **Stats:** DEX, INT, CHA, then STR, CON, WIS in random order
- **Weapons:** Heavy Crossbow, Long Sword when an enemy gets close
- **Starting armour:** Chain Shirt

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Sleep, Cure Wounds, Faerie Fire, Dissonant Whispers, Tasha's Hideous Laughter, Magic Missile, Command |
| 2 | Hold Person, Shatter, Mirror Image, Web |
| 3 | Hypnotic Pattern, Fly, Slow, Haste, Fear |
| 4 | Confusion, Greater Invisibility, Phantasmal Killer |
| 5 | Synaptic Static, Hold Monster, Animate Objects |
| 6 | Otto's Irresistible Dance, Mass Suggestion |

**Magical Secrets,** at levels 4, 8, 12, 16 and 19: Shield, Fireball, Banishment, Mass Cure Wounds, Heal

### Blade Bard

Front line. Protects itself, then fights.

- **Stats:** STR, INT, CHA, then DEX, CON, WIS in random order
- **Weapons:** Two-handed Sword
- **Starting armour:** Chain Mail, or Chain Shirt

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Cure Wounds, Heroism, Bane, Faerie Fire, Shocking Grasp, Sleep, Command |
| 2 | Mirror Image, Aid, Blur, Lesser Restoration |
| 3 | Haste, Fear, Slow |
| 4 | Greater Invisibility, Stoneskin, Freedom of Movement |
| 5 | Hold Monster, Animate Objects, Telekinesis |
| 6 | Otto's Irresistible Dance, Eyebite |

**Magical Secrets,** at levels 4, 8, 12, 16 and 19: Shield, Mass Healing Word, Fire Shield, Raise Dead, Heal

## Thief

### Sniper Thief

Shoots from the back line.

- **Stats:** DEX, INT, WIS, STR, then CON, CHA in random order
- **Weapons:** Light Crossbow, Rapier when an enemy gets close
- **Starting armour:** Leather

## Wizard

### Blaster

Back line. Damage first.

- **Stats:** INT, CON, DEX, WIS, STR, CHA
- **Weapons:** Light Crossbow, Quarterstaff when an enemy gets close
- **Starting armour:** none

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Sleep, Mage Armor, Magic Missile, Shield, Burning Hands, Chromatic Orb, Thunderwave, Detect Magic |
| 2 | Scorching Ray, Mirror Image, Web, Misty Step |
| 3 | Fireball, Fly, Haste, Lightning Bolt, Counterspell |
| 4 | Vitriolic Sphere, Ice Storm, Greater Invisibility |
| 5 | Cone of Cold, Immolation, Hold Monster |
| 6 | Chain Lightning, Disintegrate, Globe of Invulnerability |
| 7 | Finger of Death, Crown of Stars, Prismatic Spray |
| 8 | Incendiary Cloud, Abi-Dalzim's Horrid Wilting, Mind Blank |
| 9 | Meteor Swarm, Time Stop, Wish |

### Controller

Back line. Takes enemies out of the fight.

- **Stats:** INT, DEX, CON, WIS, STR, CHA
- **Weapons:** Light Crossbow, Quarterstaff when an enemy gets close
- **Starting armour:** none

| Spell level | Priority, first to last |
| :---- | :---- |
| 1 | Sleep, Mage Armor, Grease, Shield, Tasha's Hideous Laughter, Magic Missile, Color Spray, Detect Magic |
| 2 | Web, Hold Person, Mirror Image, Blindness/Deafness |
| 3 | Hypnotic Pattern, Fly, Slow, Haste, Fear |
| 4 | Confusion, Polymorph, Evard's Black Tentacles |
| 5 | Hold Monster, Wall of Force, Bigby's Hand |
| 6 | Otto's Irresistible Dance, Mass Suggestion, Flesh to Stone |
| 7 | Forcecage, Reverse Gravity, Power Word Pain |
| 8 | Maze, Dominate Monster, Feeblemind |
| 9 | Time Stop, Power Word Kill, Weird |
