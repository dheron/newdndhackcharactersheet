# Character Sheet App: Rules Not in the Docs

Every rule the character sheet app uses that is not written in the Google Drive docs, as of 15 December 2026 (app version 0.4.0). The Player's Handbook v3 is now the rules authority; rules it states are no longer listed here (see the end). Each rule says where it came from:

- **David**: decided by David in chat.
- **Interpretation**: Claude's reading of a doc where the doc is silent or unclear. These need David's confirmation.
- **From memory**: standard 5e, not from any doc. These need David's confirmation most.

When a rule is moved into its doc, the doc becomes the source and the app follows it.

## Character creation

- **Starting armour (Interpretation).** Creation only offers starting options whose armour the character's classes can wear.
- **Favoured Enemy (Interpretation).** Chosen on the class step: one of the thirteen monster types from the handbook, or a humanoid race the player writes in. It is written next to the ability on the sheet.

## Multiclass characters

- **Combinations (Interpretation).** A starred class in the race table can be taken as written or as the class the key names (for example Fighter\*/Thief with "\*or Ranger" also allows Ranger/Thief). Repeated combinations are shown once.
- **Experiences (David).** Every fixed Experience from each class (and the race), plus free picks equal to the highest free count among the classes.
- **Starting equipment (David).** The player picks one of their classes and uses that class's starting options.
- **Level 1 HP (David; differs from the handbook).** The app works out each class's share separately: the maximum of its hit die plus that class's own CON bonus, divided by the number of classes, rounded down, never less than 1, then adds the shares. The handbook adds the classes first, then divides and rounds down. A Fighter/Wizard with CON 15 gets 7 in the app and 8 by the handbook.
- **Sheets (David).** One page 1 showing all classes, and a spell page for each casting class.
- **XP on the sheet (David).** The XP box shows each class's share, for example 1500/1500.

## Armour class and attacks

- **Two-weapon fighting (David).** The Ranger's "no size restriction" means any melee weapon without the Two-Handed trait, in either hand. The off-hand attack uses the same Hit Bns as any weapon. Two of the same weapon can be used if the inventory holds two. The off hand is marked with an Off-hand tick in the weapon's Note box.

## Saving throws

- **Layout and meaning (David).** Each row is the save number from the class table for the character's level, the save type, and the bonus that always applies to that save. The bonus is added to the d20 roll. There is no total.
- **What counts as the always-on bonus (Interpretation).** Racial save bonuses that apply to every save of a type, plus DEX on Blast / Barrage.
- **Situational bonuses (Interpretation).** WIS against spells that attack the mind, and racial bonuses against a subset of effects (for example +2 vs poison), are written on the note line under the save.

## Spellcasting

- **Prepared limit for a multiclass character (Interpretation).** Each casting class has its own spell page and its own limit, worked out from that class's level. The handbook does not say how the limit works for multiclass characters.
- **Magical Secrets and the prepared limit (Interpretation).** Magical Secrets spells are in the Bard's spellbook, so preparing one counts toward the Bard's limit.
- **Prepared limit on paper (David's sheet design).** The limit shows on screen ("Prepared n of N") and stops ticking at N. The printed spell page does not show it.
- **Level of a scroll spell from another list (Interpretation).** A spell on the class's own list is filed at its level on that list. A spell from another class's list is filed, and its copying cost worked out, at its Spell Compendium level. Some spells have different levels on different lists.
- **Recording a copy (Interpretation).** Copying a spell into the spellbook, or a spellbook spell into another book, pays the cost from the coins on hand. A scroll copy is recorded only when the Intelligence check succeeds. The handbook does not say whether the time and gold are spent when the check fails. The app does not track scrolls; the player removes the scroll from the inventory.

## Equipment in play

- **Armour each class may wear (Interpretation of the class armour text).** Fighter, Paladin, Cleric: Light, Medium, Heavy and Shield. Ranger: Light, Medium and Shield. Barbarian: Shield only. Bard: Light, Medium, Ring Mail, Chain Mail, no shield. Thief: Light, no shield. Wizard: none. Druid: Padded, Leather, Hide and Shield (David: the non-metal armour).
- **Weapons each class may use (Interpretation of the class weapon text).** Druid and Wizard use their listed weapons. Thief: simple weapons plus Hand Crossbow, Long Sword, Rapier, Short Sword. Every other class: all weapons. Elves may also use Long Swords and Long Bows. A multiclass character may use what any of their classes allows.
- **Showing what the class does not allow (David).** The armour or weapon can still be equipped. Armour: the AC note reads "Not allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves; no spells", the Blast / Barrage save notes the disadvantage, and casting classes that do not allow it lose spellcasting. Weapon: the weapon's note reads "Not a ... weapon: no class Attack Bonus" and only the ability score bonus is added.
- **Shields (David).** A shield counts as armour for every class except the Barbarian.
- **Multiclass armour restrictions (David).** The armour can be worn; while it is, the switched-off abilities are greyed and noted, and a casting class's spellcasting is marked off.
- **Buying (David).** Buying pays with the smallest coins first and gives change. Costs are read from the weapon and armour tables in gp.

## Levelling up

- **Adding XP (David).** XP earned is entered on the sheet; the race's XP bonus (Human +20%) is added to it.

## The abilities list on the sheet

- **Names only (David).** An ability written "Name - description" shows only its name, on screen and in print. So does "Name: description" when the part before the colon is a short name (Interpretation: three words at most, starting with a capital). Resting the pointer on it, or pressing and holding it on a touch screen, shows the full text, like a spell. Lines with the same name show once, with every line in the card (Savage Blows at 9th and 13th; Wild Shape with its larger forms, Swim and Fly lines). Race traits written as sentences show whole.
- **Improved abilities (David).** When an ability improves at a later level, only the newest line is shown (Backstab, Cleave, Expertise). Magical Secrets shows once (the spells are on page 2).
- **Savage Blows (Interpretation).** The 9th level line (exploding dice) stays; the 13th level line is added beside it and the 17th replaces the 13th, because the handbook says the Barbarian "also" adds the dice.
- **Rules are not abilities (David).** Left off the Abilities list: Expertise, bonus Experiences, multiclass restrictions, the +1 to any two ability scores, cantrip counts (the spell page shows them) and the Barbarian's doubled CON and DEX (already in HP and AC). Save bonus traits and the Human +20% XP stay on the list.

## Text on the sheet

Rules text is taken from the Player's Handbook v3, with the handbook's spelling. The source docs' typos ("Learther Armour", "You are immunity to disease", "Thieves Cant'") no longer appear in the app. The Favoured Enemy line leaves out the list of monster types; the list shows as the hint on the Enemy box and in the creation selector.

## Now in the Player's Handbook v3

These were on the 0.3.0 list and the handbook now states them: rolling ability scores, racial modifiers and the 6 to 18 limit, the alignment list, level 1 HP for one class, starting gold, the armour Strength requirement, Weapon Specialization, Thief Expertise, the starting equipment names and weapon categories, the slash items as separate items, XP split between classes, no-armour and Barbarian AC, the shield, DEX in armour, which stat a weapon uses, the magic weapon bonus (now hit and damage), the Dart's damage type, spell attack and potency, cantrips, preparing and its limits, the Wizard spellbook, Bard Magical Secrets, coin exchange rates, HP when levelling (with the reroll of a first 1 and the flat number from 11th), multiclass HP per level, new Experiences by the DM, picks when levelling, Thieves' Cant as a language, Mage as Wizard, and using armour and weapons the class does not allow.
