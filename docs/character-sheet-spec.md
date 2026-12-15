# Character sheet spec

What the sheet shows and why. Values come from the Drive docs listed in `CLAUDE.md`; this file records layout and decisions, not rules tables.

## Principles

- Heavily inspired by the AD&D 2e character record: each stat sits on the same row as what it affects.
- Simpler system, so space goes to clarity: no fields the rules do not use, no large empty boxes.
- The sheet is generated from the saved character, so printed counts (Experience lines, slot boxes) can match the character.
- One page per side, US Letter. Labels are centred above their boxes. Section headers are centred.

## Page 1 (all classes)

Top to bottom:

1. **Header row:** Name, Race, Class and level, XP, Align, Move, Atk Bns.
   - Align is one of the basic 5e alignments, written short (LG, N, CE...). Move comes from the Races doc.
   - Multiclass characters write all classes in Class and level (for example "Fighter 3 / Thief 3"). XP is one total, split equally between classes. Atk Bns is the best of their classes.
2. **Main row (five columns, same height):**
   - **Stats:** STR, DEX, CON, INT, WIS, CHA, one score box each.
   - **Stat bonuses:** on each stat's row, full-name labels on one line, boxes spread across the column.
     - STR: Melee hit, Damage
     - DEX: Ranged hit, AC, Blast save
     - CON: HP per hit die
     - INT: Languages, Spell attack, Arcane potency
     - WIS: Divine potency, Mind spell save
     - CHA: empty (no effect in the docs)
   - **HP:** Max, Current, Temp HP, Hit dice (three lines).
   - **Experiences:** 13 lines.
   - **Saving throws** (David): each row is Save (the number from the class table for the level), then the save type in the middle, then Bonus (every bonus that always applies: racial, and DEX on Blast / Barrage; it is added to the d20 roll). There is no total. Rows in this order: Spell, Blast / Barrage, Petrification / Polymorph, Magic Item, Death / Paralyze. Each row has a blank note line under it for situational bonuses, plus two spare note lines at the bottom.
3. **Armour class row:** AC (total, 2 digits) = Armour (name) + AC + Shield + DEX + Misc, then a Note box.
4. **Melee weapons (4 rows):** Name, Hit Bns, Base, STR, Mag, Damage, Type (1 character), Note. Two-weapon fighting (Player's Handbook v3; David's readings in `decisions.json`): on screen, an Off-hand tick in a melee row's Note box marks the weapon in the other hand (one row at a time; "Off-hand" prints in the note). That row's Damage drops the STR damage bonus unless it is negative; the Hit Bns is unchanged. Both weapons must be Light; a Ranger with Two-Handed Fighting may use any melee weapon without the Two-Handed trait and keeps the STR bonus (not while a multiclass Ranger wears heavy armour). A broken pair gets a warning in the Note. Two of the same weapon can fill two rows when the inventory holds two. Mag (a magic weapon's +N) is added to both Hit Bns and Damage (Player's Handbook v3).
5. **Ranged weapons (3 rows):** Name, Range (fits NNN/NNN), Hit Bns, Base, DEX, Mag, Damage, Type, Note.
6. **Bottom (three columns):** "Abilities / Languages" over the first column; "Inventory / Notes" spanning the other two, which are separate columns (inventory, then notes). The inventory starts with the starting equipment and gold. Each weapon gets one row however many the character has.
   - An improved ability replaces its older line (Backstab x2 becomes x3); Extra Attack twice shows "Extra Attack (x2)"; both Aura of Protection lines stay.
   - A multiclass character's XP box shows each class's share: 1500/1500, or 1000/1000/1000.
   - Abilities lists only abilities. Rules (Expertise, bonus Experiences, ability score picks, cantrip counts, multiclass restrictions and the like) are left off; save bonus traits and the Human XP bonus stay; the list is in `decisions.json` (`notOnAbilityList`). Thieves' Cant is shown under Languages. An ability written "Name - description", or "Name: description" with a short name (three words at most) before the colon, shows only its name, on screen and in print; resting the pointer on it (or pressing and holding it on a touch screen) shows the full text in the same card as spells (David, 15 December 2026). Lines with the same name (Savage Blows at 9th and 13th; Wild Shape and its larger forms, Swim and Fly lines) show once, with every line in the card. Other texts, such as race traits written as sentences, show whole.

## Page 2 (spellcasters only)

One page per casting class. Same structure for all:

- **Header:** Name, Class and level, Spell atk = Base + (INT for Wizard) + Misc, and a potency box.
- **Level boxes** in columns, ordered top to bottom then left to right. Each box has a black title bar, then a white band with **Slots** and **Spent** tick boxes (never inside the black bar), then the spells.
- **Preparing** works like 5e: tick the box beside a spell to mark it prepared; slots are spent separately. A Wizard, Cleric or Druid prepares 2 + class level; a Bard, Ranger or Paladin 2 + half class level, rounded up (Player's Handbook v3). On screen the page shows "Prepared n of N" and stops ticking at N.
- Slot boxes per level are the class's maximum at that spell level, from the Classes doc.

| Class | Spells | Cantrips box | Spell atk Base | Potency | Extra |
|---|---|---|---|---|---|
| Wizard | Blank spellbook lines, more at low levels (17 at 1st down to 6 at 9th) | 5 lines | Wizard Spell Atk column | Arcane (INT) | |
| Cleric | Cleric Spellbook list printed, tick to prepare | 4 blank lines | Class Attack Bonus | Divine (WIS) | Turn Undead table |
| Druid | Druid Spellbook list printed | 4 blank lines | Class Attack Bonus | Divine (WIS) | |
| Bard | Spellbook spells, then blank lines, in the space the Bard list used (4 columns) | 4 blank lines | Class Attack Bonus | Arcane (INT) | |
| Paladin | Paladin Spellbook list printed (2 columns) | none | Class Attack Bonus | Divine (WIS) | Turn Undead table (two levels lower) |
| Ranger | Ranger Spellbook list printed (2 columns) | none | Class Attack Bonus | Divine (WIS) | |

## Rules decisions (from David)

- Multiclass characters: one page 1 showing all classes, and a page 2 for each casting class.
- Multiclass creation (David): combinations by race from Classes v4 (starred classes can be swapped as the table's key says; "Mage" is Wizard). Experiences: every fixed one from each class plus the highest free count. Starting equipment: the player picks one class's options. HP for each class level is what that class would get (hit die plus that class's own CON bonus) divided by the number of classes, rounded down, never below 1; at 1st level every class gains a level at once with the maximum hit die. Hit dice lines show one class each.
- Cantrips exist for Wizard, Cleric, Druid and Bard only (counts in the Classes doc).
- Preparing spells works like 5e. Spellbook size is not capped. Wizards and Bards keep a spellbook (Player's Handbook v3): it starts with as many spells as the languages they know, and gains one spell each level; a Bard's Magical Secrets are in it too. "Copy into the spellbook" (in each level the caster has slots for) offers the class list and, under "From a scroll only", spells of other lists, filed at their Spell Compendium level. Picking one opens a dialog: copy from another spellbook of the class or from a scroll, 2 hours and 50 gp per spell level; a scroll also needs an Intelligence check and is destroyed either way, and the copy is recorded only if the check succeeds. "Copy your spell into another book" records a backup: 1 hour and 10 gp per spell level, nothing added. Recording a copy pays from the coins on hand. A screen-only note gives the copying rules.
- Wizard spells known: INT Languages at 1st level, +1 spell on each level up (Classes v4).
- Cleric, Druid, Bard, Ranger and Paladin spell attack uses the class Attack Bonus from the levelling chart. Potency: Wizard and Bard arcane (INT); Cleric, Druid, Paladin and Ranger divine (WIS).
- Starting gold is 2d6 gp. Armour Strength requirements are enforced during creation.
- Ability score generation, level 1 HP and the AC and attack formulas follow David's original app (see `docs/development-plan.md`).
- WIS bonus applies only to saves against spells that attack the mind; it is not a general Spell save bonus.
- Racial save bonuses that apply only to some effects (for example +2 vs poison) are written on the save note lines.
- Turn Undead appears on the Cleric and Paladin page 2.
- Concentration is not a rule in this system.
- Alignment is the basic 5e list (David).

## Equipment in play

- The inventory is one item per line. Armour, Shield and weapon lines have a tick box: tick to equip, untick to unequip. The armour and weapon dropdowns list what is in the inventory. Each weapon has one row however many the character carries.
- Starting equipment offers only armour the character's classes allow. In play, armour or weapons the classes do not allow can be equipped, with a warning written in the AC note or the weapon's note (David). Armour none of the classes allow: disadvantage on STR and DEX checks, attack rolls and Blast/Barrage saves (also noted on the Blast / Barrage save), and no spellcasting. A casting class that does not allow the worn armour cannot cast, also for a multiclass character. A weapon none of the classes allow gets no class Attack Bonus (Base shows 0), only the ability bonus (Player's Handbook v3). A Shield counts as armour for these rules, except for the Barbarian, who may always carry one (David). A Druid, single or multiclassed, wears only Padded, Leather, Hide and a Shield (David); Elves may use Long Swords and Long Bows whatever their class (Races).
- Each inventory line has a remove button (screen only) that takes away one; removing the last of an equipped item unequips it. Chain Mail and Banded Mail (and Scale Mail and Brigandine, Ranseur and Pike) are separate items.
- Multiclass restrictions (Classes v4): the armour can be worn, and while it is, the affected abilities are greyed with the reason, the AC row's Note box says what is switched off (printed too), and on screen a casting class's page 2 says "No spellcasting" (David).
- XP and Current HP start blank; the player writes them.

## Spell texts

- Spell texts come from the Spell Compendium (exported to `sources/spell-compendium.md`, generated into `spell-texts.json` by `npm run rules`).
- On the spell page, resting the pointer on a spell (desktop) or pressing and holding it (iPad) shows a card with its level, school, duration and text. A tap still ticks it as prepared.
- When picking spells (creation, level up, Magical Secrets) each spell shows its level and the same card.

## Experiences at creation

From the Expanded Experiences doc (David): one list, with the DnD core skills first, then the Default Examples plus a few random entries from the full list (no separate headings for core skills and examples). **Randomize** replaces the whole list with 9 random entries from each of Sections 1 to 4. Section 4 phrases show only the phrase, not the words in brackets. The player can still write their own. Picks stay picked when the examples change.

## Coins and buying

- The top of the Inventory column has Platinum, Gold, Silver and Copper. Starting gold goes in Gold.
- Buy equipment (in the toolbar) lists the weapons and armour from the Weapons and Armour sheet with their cost; buying pays from the coins (standard 5e rates, David; smallest coins first, with change) and adds the item to the inventory.

## Levelling up

- The toolbar has an Add XP box. XP earned gets the race's XP bonus (Human +20%) and is added to the XP total; a multiclass character's XP is divided equally between the classes.
- When a class reaches its next XP Required, a Level up button appears. The level-up panel shows the HP for the level, what is new (abilities, Attack Bonus, spell slots) and asks for any picks: new cantrips, a Wizard's or Bard's new spellbook spell, Thief Expertise, Bard Magical Secrets.
- HP: levels 2 to 10 roll the class hit die (Roll button, or type a roll made with real dice; a first roll of 1 is rerolled once, David) plus that class's CON bonus; from 11th the HP column's flat step with no CON. Multiclass divides by the number of classes, never below 1. Current HP goes up by the same amount.
- Each level gained is recorded with its roll and picks, so Undo last level takes it back exactly.
- New Experiences are gained by DM fiat (David): the player writes them on the spare Experience lines.
- Magical Secrets: any spell from any class's list, any level (David).
- Thief Expertise: two Experiences picked at creation, and two more at 6th and 16th, marked +4 on the sheet. Magical Secrets spells appear in their own box on the Bard's page 2. Natural Explorer has a box for the terrain, and Favoured Enemy a box for the enemy. The Favoured Enemy is chosen at creation, on the class step: one of the thirteen non-humanoid monster types, or a humanoid race the player writes in; it fills the Enemy box.

## Character library (phase 5)

Characters are kept in a "Character Sheets" folder in Documents, one file each, saved as the player plays (David). The start screen lists them with Open, Duplicate and Delete, plus New character and Import a file. The sheet's Export saves a copy anywhere.

## iPad and the web version

- On touch screens the sheet uses the approved iPad layout (`design/wireframes/ipad-page1.dc.html`, `ipad-page2-cleric.dc.html`): the print structure with 40px boxes, 28px headers, 34px lines and 18px tick boxes. Desktop keeps the print-sized layout; printing always uses the print layout. Pages scale down to fit narrower windows. `?layout=ipad` or `?layout=desktop` in the address forces one.
- The web version (David: no native iPad or iPhone apps) is the same app in a browser. It can be added to the home screen, works offline once loaded, and keeps characters in that browser on that device. It is published with GitHub Pages.
- Saving on the web (David: Google Drive and a local option): **Connect Google Drive** syncs every character with a "Character Sheets" folder in the player's Drive (newer copy wins; deletions follow; setup in `docs/google-drive-setup.md`). Locally, **Back up all characters** saves one file with every character, a sheet's **Export** saves one, and **Import** brings either back; on iPad these open the share sheet (Save to Files, iCloud Drive, AirDrop).
- The phone layout is not designed yet; on a phone the iPad layout is scaled to fit.

## Printing (phase 4)

The Print button prints the same pages: page 1, then a page 2 for each casting class, one US Letter page each with the sheet's own 40px margin (printer margins off). The print dialog also saves a PDF. Page 2 follows each class's approved wireframe (columns, row heights, slot boxes, Turn Undead); `src/sheet/page2Layout.ts` holds those layouts. On paper, the Slots and Spent boxes print blank for the player to mark (David); prepared spells print as currently ticked. Text the player typed prints on ruled lines.

## On screen (phase 3)

The app shows the same pages as the print layout, with worked-out values filled in and inputs for what changes in play: XP, current and temp HP, hit dice lines 2 and 3, extra Experiences, save notes, armour, shield, AC misc and note, weapons with Mag and Note, languages, inventory and notes. Page 2 shows the slots the character has now (filled), Spent tick boxes for those, and a Prepared tick beside each spell; Wizards and Bards record spells copied into their spellbook, paying the cost from their coins. In the desktop app every change is saved back to the character's file.

## Open questions

1. Save row order on page 1 (Spell first) is the reverse of the Saving Throws doc priority order. Confirm this is intended.
