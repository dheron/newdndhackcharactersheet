# Dungeon simulator: plan

Status: built. All of the party's spells, items, class abilities and the monsters' abilities are in, except those the report lists with a reason. Awaiting David's review of the results and of [`monster-suggestions.md`](monster-suggestions.md).

## Goal

Run a party from level 1 to 20 through dungeons, with character deaths and replacement characters, thousands of times. Use the results to find monsters, spells, magic items and levels that behave oddly.

The simulator plays the rules as written. It is not tuned to make Danger Levels or loot come out as expected. Where they do not, that is a finding.

## A separate app

- Its own app, in a `simulator/` folder on its own branch. The character sheet app does not change.
- It reads the character sheet's `src/rules` and `src/engine` directly, so there is one copy of the class, race, spell and equipment rules.
- It runs from the command line and writes a report page. There is no other screen at first.
- This repo is public. Only the finished Monster Manual, which already has a public page, is copied in. Nothing from the `books/` folder of the private monster repo is.

## One campaign

1. Build four random 1st level characters from the base characters below.
2. Enter the dungeon level that matches the lowest level character (David). After running twice between long rests, drop back one level until a long rest reached without running again.
3. For each room, roll its type, its monsters and its treasure on the worksheet's tables.
4. Fight, using up hit points, spell slots, Hit Dice and items.
5. Rest or go on, and check for wandering monsters.
6. Between fights, share out items and buy better armour.
7. After a long rest, count treasure as XP, level up and replace the dead.
8. Stop when the party reaches level 20, or when everyone is dead.

There is no town. Its jobs (buying, turning treasure into XP, finding new characters) happen inside the steps above.

## Where the numbers come from

| Need | Source |
|---|---|
| Characters, combat, resting, XP | Player's Handbook v3 |
| Monsters, with their XP and gp | `monster-manual.md` in the monster repo (316 monsters). David's decisions it does not have yet are in `simulator/data/rulings.json` |
| Room types and group sizes | DM SIM Worksheet, Basic Dungeon Room Rolls |
| Monster DL by dungeon level | DM SIM Worksheet, Monster Rolls by Dungeon Levels (the odds are in the formulas) |
| Item tables | DM SIM Worksheet, Loot Tables v12 |
| Coins, gems and art | DM SIM Worksheet, Coin Tables v3 |
| Magic items | Magic Items sheet |
| Spells | Spell Compendium |

## Size and speed

The worksheet's own numbers give about 14 rooms per level, so about 270 rooms and 90 fights from level 1 to 20 if nobody dies. Deaths add more. 10,000 campaigns is therefore roughly 1 to 2 million fights.

A bare test loop (four against four, weapon attacks only) ran about 475,000 fights a second on one processor core. Real fights, with decisions, spells and conditions, will be much slower. Even 50 times slower is about 9,500 a second, or 2 to 4 minutes for 10,000 campaigns on one core.

**Target: 10,000 campaigns in under 5 minutes on a laptop.** TypeScript is fast enough for that, so the shared rules do not need rewriting in another language.

How it stays fast:

- All text (stat blocks, spells, items) is turned into numbers once, at the start.
- A character's bonuses are worked out only when something changes, such as a level or an item.
- Fights reuse the same memory.
- No play log is kept. Every campaign has a seed, so any one can be replayed with a full log.
- Campaigns do not depend on each other, so they run on all processor cores.
- Speed is measured at every milestone.

## Fights

- **Position:** each side has a front line and a back line, plus range. There is no map. This is fast, but it judges area spells and movement only roughly.
- **Decisions:** simple, readable rules for each class and monster: who to attack, when to heal, when to spend a spell. Two play styles, cautious and reckless, show whether a result comes from the game or from how it was played.
- **Coverage:** every monster ability, spell and item is marked modelled, partly modelled or not modelled. Every report shows this. Nothing is skipped silently.

## What the report shows

- How far campaigns get, and the number of rooms, days and deaths at each level.
- Deaths by class, level and monster.
- Monsters that kill far more or less than others of their DL.
- How often each spell and item is used, and the result with and without it. Both runs use the same seeds, so small differences show up with fewer runs.
- Gold and magic found at each level, against the loot doc's baseline.
- The seeds of the strangest campaigns, to replay and read.

## Milestones

| # | Deliverable | David reviews |
|---|---|---|
| 1 | Whole campaign loop, level 1 to 20, weapon attacks only: characters, rooms, rests, wandering monsters, deaths, replacements, loot value, levelling, report | The report, and one campaign's log |
| 2 | Magic weapons and armour, healing, and the most used spells of each casting class | The changes in the report |
| 3 | Monster abilities, most common first: breath weapons, regeneration, paralysis, legendary actions | Coverage list |
| 4 | Remaining spells and magic items, in batches | Coverage list |
| 5 | With and without comparisons, and outlier lists | Findings |

The full loop comes first so that speed and the 1 to 20 run are proven early. Results from milestone 1 are not balance findings, because casters have no spells yet.

## David's decisions

- **Replacement characters:** start with about 0.8 times the XP of the living party member with the least XP. That usually puts them one level behind.
- **The whole party dies:** the campaign has failed. Failures are kept and studied for patterns (see Failed campaigns).
- **The town is abstracted.** Armour upgrades can be bought at any time.
- **Parties are random,** built from a set of base characters.
- **Resting and wandering monsters:** the rules below. David approved the wandering monster odds.
- **Gold earned is tracked.** Players cannot buy magic items or potions, but they make potions and scrolls in town (see 2026-12-26 below).
- **Any monster of the right DL can appear,** including horses and other animals.
- **Backstab** works only on surprise.
- **Spell picks are partly random,** so that every combat spell is tested.
- **Base characters** have a stat priority and a spell priority.

## Resting and wandering monsters

What a rest restores comes from the handbook: short rest 1 hour, long rest 8 hours, one long rest in 24 hours. No doc says how often to check for wandering monsters, so the numbers here were proposed by Claude and approved by David. Each is a setting.

**The check.** Roll a d6. On a 1, wandering monsters arrive.

| When | Checks |
|---|---|
| Exploring | 1 after every 3 rooms |
| Short rest | 1 |
| Long rest | 2 |
| Waiting until another long rest is allowed | 1 for every 4 hours |

- **Who arrives:** rolled on the same worksheet tables as a monster room. They give XP but carry no treasure.
- **During a rest:** the party fights with what it has left, because a rest only helps when it ends. The rest then continues. The handbook says it takes an hour of fighting to break one.
- **What it costs:** a long rest has about a 31% chance of at least one visit. Exploring adds about 15 fights over a full campaign, on top of the 90 in rooms.

**When the party rests.**

| | Cautious | Reckless |
|---|---|---|
| Short rest, if Hit Dice are left | Anyone below half hit points | Anyone below a quarter |
| Long rest | Someone can level up or has died, or Hit Dice are gone and anyone is below half, or the casters have used half their slots | Someone can level up or has died, or Hit Dice are gone and anyone is below a quarter |

## Retreat and saving the fallen

David's rules:

The party runs (the last three rules are from 2026-12-25):

- once it is below half of its total hit points
- once a character is dead
- on sight, from 3 or more monsters at or above the dungeon level, or 4 or more at or above the Primary Monster DL
- once someone is down and at least as many enemies as characters are standing
- when there is an enemy left that nobody can hurt

And when it does:

- Running always works. The party Disengages, so nobody is attacked on the way out. It gets no XP or treasure from that fight.
- Each character who can walk carries one who cannot. Anyone over that is left behind and dies.
- The party recovers the magic items of the dead and shares them out at once, even from anyone left behind. They are lost only with someone who was swallowed or sent away. If someone can raise the dead, a body the party has keeps its items until the next long rest.

Filled in by Claude, to be confirmed:

- Each turn, the wisest free ally tries to stabilise a dying character instead of attacking. A cautious party does so at once, a reckless one after the first failed check. A Paladin uses Lay on Hands first.

## Surprise

David's rule: in 1 fight in 6 the party surprises the monsters, and in 1 fight in 6 the party is surprised. Light and scouting do not matter. This is simpler than the handbook, which gives each side 2 in 6 and says a light ruins any chance of surprising the other side.

**Changed by David, 2026-12-26: surprise is checked for only with wandering monsters.** Nobody is surprised in a room, so Backstab in a room needs an invisible Thief, a blinded enemy, or an ambush after scouting (David, later that day, see below).

The simulator rolls one d6 for each fight with wandering monsters: 1 surprises the monsters, 6 surprises the party.

A party that surprises the monsters gets a bonus round, and then initiative counts as usual (David). Backstab works only in that bonus round. Monsters that surprise the party get the same.

## Targeting

**The party,** in this order:

1. Save a dying ally.
2. Attack an enemy that this attack will probably kill.
3. Otherwise attack the enemy in reach that deals the most damage. Everyone picks the same one.

**Monsters** choose by Intelligence, which every stat block has:

| Intelligence | Monsters | Who they attack |
|---|---|---|
| 1 or 2 | 25 | Whoever is nearest: a random front line character, and the same one until they fall |
| 3 to 5 | 72 | Whoever hurt them last |
| 6 to 8 | 36 | Whoever is easiest to hit: the lowest AC in reach |
| 9 or more | 117 | Casters and healers first if they can reach them, then the most wounded |

- **When more characters than monsters are standing, the party picks who takes the melee attacks** (David), to stand in for good play. It picks the front line character who can last longest, by hit points and AC. This also protects the fallen.
- (Replaced on 2026-12-26 by the room around each character, see below.) The front line still holds back two attackers each. Monsters with ranged attacks can choose anyone.
- Monsters leave the fallen alone while anyone is standing, except those listed as Hungry, Ravenous, Bloodthirsty or Cruel (22 monsters). Those finish off a character they dropped. A hit from within 5 feet on an unconscious character is a critical hit, so it counts as two failed stabilize checks.

**Area attacks** (David, used once spells and monster abilities are in):

- A monster's area attack hits two random characters.
- A character's area attack hits the most dangerous enemy and one other for certain, and has a 50% chance to hit each of the rest (changed by David, 2026-12-26: it was 50% for every other enemy).

## Spells

**Picking spells (built).** Half the picks follow the build's priority list. The other half are random combat spells from the class list, so every combat spell gets tested. There are 263 combat spells, sorted by Claude in `simulator/data/combat-spells.json`.

**Casting spells (approved; built).** Each turn a caster takes the first of these that fits:

1. **Heal** an ally who is down, or below a quarter of their hit points.
2. **Control an enemy that would survive the caster's best attack spell,** bosses included, if no control spell is on it yet (David, 2026-12-25). Area control comes first if two or more enemies are standing.
3. **Area damage,** if two or more enemies are standing.
4. **Protect or strengthen** an ally, in the first two rounds only. One spell for each caster in a fight, and only against an enemy that would survive its best attack spell.
5. **Single target damage.**
6. Otherwise a weapon attack.

How much to spend:

- The caster picks at random among its prepared spells that fit, so no spell is left out.
- It uses the highest slot it has when the party is outnumbered or below half hit points. Otherwise it uses the lowest slot that works.
- It keeps no slots back in a reckless party. In a cautious one, it keeps its last slot for healing if it has a healing spell ready.
- Spells do not need concentration in this game, so several can run at once.

How a spell works in a fight, from the handbook:

- The caster announces it at the start of the party's turn. It takes effect after everyone who is not casting has acted, monsters included.
- A caster hurt in that round must pass a Constitution check or lose the spell. The slot is not spent.
- A monster saves with d20 + the caster's potency + its Magic Resistance bonus against its save number.
- Resistance, immunity, vulnerability, absorption and spell immunity come from the Monster Manual. Casters never pick a spell the target is immune to.

David's rules:

- A monster in an area that stays in place has a 50% chance each turn to leave.
- A long rest restores all hit points, half the Hit Dice and all spell slots.
- When the party runs, each character with free hands can carry out one dead ally, so that Raise Dead can be used later.

Decided by David (2026-12-25):

- Sleep does not work on undead or constructs.
- An enemy put out of the way for an hour or more, or turned to stone or into a beast, counts as beaten and gives full XP.

Claude's assumptions, waiting for David:

- A monster held by a spell spends its actions trying to get free. One with Intelligence 6 or more spends an action to put out a fire or wash off acid.
- An enemy would survive an attack spell if the spell's average damage, with no save made, is less than the hit points it has left.
- Suggestion tells its target to leave.
- Celestials, elementals and fiends are the creatures from another plane for Banishment and Divine Word.
- The party leaves alone anyone asleep, spellbound or in a duel until the others are beaten.
- Monsters with Intelligence 6 or more shake sleeping friends awake. Monsters that know Counterspell and Dispel Magic use them whenever they can.
- The rest are in every report, under "Choices that are not in the docs".

**Protection spells (built, 2026-12-25).** All but a few, which are listed with a reason in `simulator/src/spells.ts`.

- Every Wizard learns and prepares Shield, Mage Armor and Counterspell first (David). Druids get Barkskin the same way (David). Claude's additions: Barkskin for Rangers, Shield of Faith for Clerics and Paladins, Mirror Image for Bards.
- Only Wizards and Bards have spellbooks. Everyone else can prepare any spell on the class list at a long rest (David). When a friend is dead or turned to stone, a caster who can prepares Raise Dead, Resurrection or Greater Restoration in place of the last spell it chose, until the next long rest. Otherwise casters keep the spells they picked on reaching their level (Claude's simplification).
- **Counterspell** (David, 2026-12-28): a caster who has it keeps a slot for it while the enemy can still cast spells of 3rd level or higher: one as high as their best spell, or its lowest that will do if it has none that high. Monsters announce their spells, so nobody spends the reaction on a lesser spell, or on Shield above half hit points, when a worse one is still to come that round.
- **Monsters and Counterspell** (David, 2026-12-28): once monsters have seen a spell countered in a fight, one that weighs its choices (INT 9 or more) does something else while someone is ready to counter again.
- Shield is a reaction, cast when it turns a hit into a miss or stops Magic Missile. Wizards keep their last slot for it.
- Mage Armor, Barkskin, Aid, False Life, Stoneskin, Death Ward and Foresight are kept up between fights.
- Monsters cast their own protection spells: Bless, Shield of Faith, Barkskin, Mirror Image, Prayer, Greater Invisibility, Holy Weapon and Globe of Invulnerability, and Shield as a reaction. They also shut characters away with Wall of Force and Forcecage. Not played: Stoneskin, Silence, Darkness, Fog Cloud, Freedom of Movement, Invisibility that ends on an attack, escapes such as Misty Step and Teleport, raising the dead, and calling animals.

**Order of work.** Damage, healing and control are done: 165 of 181. The other 16 are listed with a reason in `simulator/src/spells.ts`. Magic weapons and armour are done, and so are the main protection spells. The class abilities, scrolls, miscellaneous items, and weapon, summoning and remaining protection spells are done too. Next come the other protection spells (27), weapon spells (25) and summoning (12). Spells not modelled yet are listed in every report, and a caster never picks one until it is.

## Monster abilities (built)

Every ability of all 316 monsters is in `simulator/src/abilities.ts`: either modelled or listed with a reason. Conditions follow the handbook.

Claude's assumptions, waiting for David:

- **When they use them:** monsters with Intelligence 9 or more weigh every choice (David, 2026-12-26: monsters need to be smart). They compare attacks, abilities, spells at every slot, healing and protection by the damage each is worth, and count a character out of the fight as damage they will not take. The 9 is Claude's number, the same as for whom they attack. They are taken to judge a character's saves and AC well, with 10% guesswork, or 25% below Intelligence 13. Holding the party off is worth less to a monster that is winning anyway, and after 4 rounds it goes by the damage it has really taken (Claude's numbers). Without this a Balor cast Fear for hundreds of rounds and hardly ever used its sword. Other monsters use abilities with a recharge or a daily limit as soon as they can do something, and pick the rest at random against their attacks.
- **A killed caster's ongoing spells end** (David): on characters, enemies and allies, with the creatures it called. What a spell with no duration did stays. A caster at 0 hit points who is not dead keeps its spells going.
- **Spells:** clever monsters take the spell, slot and single target worth the most. An area still takes in two characters at random (David). Hold Person and Hold Monster take one more target for every two slot levels (David, 2026-12-27). Others go from the highest slot down, picking at random. Monsters announce spells and can lose them, like characters.
- **Legendary actions:** all taken after the party's turn. Clever monsters pick what gives the most for its cost, others at random.
- **Nobody waits (David, 2026-12-26):** once every enemy left is shut away by a spell such as Maze or Banishment, the party has won, with full XP and treasure. A fight in which nobody is hurt for 20 rounds is over too: the party gets away, or is lost if nobody can move. The 20 is Claude's number.
- **Reach:** a breath or blast hits two random characters (David). Auras of 30 feet or more reach everyone, and smaller ones the front line. The same aura never stacks (David). A gaze is not an aura, so each one counts (Claude's reading).
- **Getting free of a hold** takes an action (David). Someone who is only held, by a monster that does nothing more with it, keeps fighting instead. So does someone restrained whose Strength check is more likely to fail than not. A Giant Spider's web is cut by attacking it, by the character or an ally, and an ally can pull someone out of a Gelatinous Cube.
- **Gazes:** characters look away. Their attacks have disadvantage and the monster's have advantage. Characters who are surprised cannot look away.
- **Running away:** everyone who is stuck tries to get free first, and the party stays with them (David: held is not dead). Once someone is down as well, the party goes. Whoever is still held is lost with their items, and so are the swallowed and banished.
- **Stone:** a petrified character is not dead, and the party always saves them when it runs (David). Greater Restoration brings them back, at once or at the next long rest. If nobody can cast it, a cure in town costs 500 gp (David). A party that cannot pay replaces them.
- **The Sorrowsworn (Claude's reading):** Resist Mundane Weapons in dim light or darkness is not applied, because the party carries light and light is not tracked. A Lost Sorrowsworn uses its Embrace only while it holds nobody. A Lonely Sorrowsworn's harpoon reaches the back line, and whoever it holds is next to it from its next turn on.
- **Dire Troll (Claude's reading):** it stays down for good only if the blow that drops it does 10 or more fire or acid damage. Otherwise it gets up as long as another monster still fights. Once every monster is down, the party finishes it off.
- **Shaking a friend out of a Harpy's song** takes an action and gives a new save with advantage (David).

## Magic weapons and armour (built)

Every priced line of the Weapons and Armour tabs of the Magic Items sheet is in `simulator/src/magic.ts`, with what is left out. When a loot table gives, say, an Uncommon Weapon B, the party finds a random item of that rarity and letter.

**Item check.** Each run also tries every weapon in 1,000 fights, held by whoever in a party gains most, at the middle of its rarity's level band. The report compares it with the middle weapon of its rarity. Armour is offered to random characters, to see how many it would improve.

David's rulings:

- A silvered weapon costs 50 gp plus twice its ordinary price. The handbook does not say so yet.
- A blunt backup weapon has to be bought, and the class has to be able to use it.
- The party runs when it cannot hurt a monster. The simulator runs as soon as one enemy left is like that, even beside others.
- Whoever is left behind while held is lost for good, with their items. The party first tries to get them free.

Claude's assumptions, waiting for David:

- **Who gets what:** each item goes to whoever gains most, by average damage or by AC. The rest stays with the party. A dead character's items stay with the party if it has the body.
- **Left open in the sheet:** the weapon or armour is picked at random. "Sword" means any sword, rapier or scimitar. So is the monster type of Weapon +1 with conditional +3 and the Arrow of Slaying, the colour of a Dragon Slayer, and the damage type of armour of Resistance.
- **Choice of weapon:** characters use whichever weapon hurts the enemy most, and changing takes no time.
- **Silver:** fighting characters buy a silvered copy of their melee weapon from level 3, after armour. "Silver Half" means it does half damage to a monster that is immune to it otherwise.
- **Hurled weapons** do double damage only when no enemy is next to the thrower. A Dagger of Throwing is thrown once, at the start of the fight.
- **Dancing Sword:** one more attack each turn while its owner fights with another weapon. **Defender:** the bonus goes to AC while its owner is below half hit points.
- **Vorpal Sword:** cannot behead oozes, plants, elementals, swarms, hydras, beholders and will-o'-wisps.
- **Acid** does not harm magic weapons, but it does eat magic armour. The manual says "nonmagical" only for weapons.
- **Level check:** no party is created at a high level. It plays up from level 1, winning every fight until it reaches the level being tested, and keeps only what it found and bought (David, 2026-12-25). `--start-level` works the same way.
- **Group sizes:** 1d2+1 monsters at PM +1, 1d3+1 at the Primary Monster DL and 1d3+2 below it (David, 2026-12-25). The worksheet still says 1d3+2 for all, and its own averages for groups assume that.
- **Many weaker monsters** (David, 2026-12-25): from dungeon level 8, four groups in five are 4 to 6 monsters of 5 steps of DL below the Primary, 6 to 8 of 6 below or 8 to 10 of 7 below. The rest are as before. Every boss there has 2 to 4, 4 to 6 or 6 to 8 of the same as followers. Treasure stays that of the DL the worksheet rolled, and XP is that of the monsters. The idea is David's; the numbers are Claude's, approved by David. See `docs/damage-by-dl.md`.
- **The 27 monsters published by 2026-12-29** (seven lycanthropes and the Jackalwere, Sea Hag, Annis Hag, nine dinosaurs, Mountain Giant, Fomorian, Bloodletter, Plaguebearer and the four greater daemons) are in with their abilities. What is left out or simplified:
  - The lycanthropes' Curse: the moon is not tracked. The party has silver weapons but no cold iron, so a Jackalwere is only hurt by magic.
  - Droning Count: the handbook does not say what Maintaining a spell is.
  - A disease that stops natural healing is cured by Lay on Hands, Lesser Restoration, or a visit to town (Claude's reading of "cured by magic").
  - Only the front line counts as within 5 or 10 feet, as for every other monster. Siren Song costs someone in the back line their turn.
  - The Bloodthirster spends Spell Eater on spells from 4th level slots and up (Claude's number).
  - The four greater daemons never come in numbers, like every other monster with legendary actions (David, 2026-12-30).
  - Result, 20,000 campaigns before and after: parties reaching level 5, 10, 15 and 20 went from 98.7, 96.6, 88.3 and 41.8% to 98.7, 96.7, 87.3 and 37.8%. Annis Hag, Lord of Change, Keeper of Secrets, Fomorian and Bloodthirster stand out as too dangerous for their DL. None of the 27 stands out as weak. David moved their DLs on 2026-12-30: 9, 20, 16, 11 and 21. With that, 39.5% reach level 20.
- **The 19 monsters published by 2026-12-31** (Blue and Pink Horror, Chaos Fury, Swarm of Nurglings, Daemonette, Flesh Hound, Screamer, Flamer, Rot Fly, Beast of Nurgle, Fiend of Slaanesh, Juggernaut, Pixie, Blink Dog, Dryad, Invisible Stalker, Salamander, Green Hag and Xorn) are in with their abilities, and a Great Unclean One now leaves a swarm of nurglings. Attack bonus and saves follow a new DL (David, 2026-12-31). What is left out or simplified:
  - Xorn: Lunge works on its first turn only, as it does not go back into the stone during a fight (Claude's choice). Stone Spells: the party does not know that they hurt it.
  - Thieving and moving about (Tree Stride, Bounding, Air Form) do nothing here.
  - What comes out of a Pink Horror or a Great Unclean One is worth no XP, like everything that joins during a fight.
  - A Pixie or Pink Horror in the front line uses its melee attack, like every other monster that also shoots.
  - Of the 19, only the Dryad has a limit on how many appear (3).
  - Result, 20,000 campaigns: 97.2, 93.7, 83.6 and 36.1% of parties reach level 5, 10, 15 and 20 (before the 19: 98.7, 96.6, 87.9 and 39.5%). The Dryad wipes out parties 30 times as often as others, and only a limit on numbers helps. Pink Horror, Pixie, Flesh Hound, Invisible Stalker, Rot Fly, Flamer, Beast of Nurgle and Xorn are too dangerous for their DL. Suggested to David, not decided.
  - David, 2026-12-31: Dryad DL 2 and at most 3 together, Pink Horror 3, Invisible Stalker 7, Flamer 7, Beast of Nurgle 8. Result, 20,000 campaigns: 98.1, 95.7, 85.7 and 36.1% reach level 5, 10, 15 and 20. Groups of Dryads now wipe out 1.2% of parties (normal 0.1%), before 5.1%.
  - **Charmed friends** (David, 2027-01-01): their hit points do not count toward the half at which the party runs. A friend who is free slaps whoever a Dryad has charmed: unarmed attacks for 1 damage each (the handbook adds the Strength damage bonus; David said 1), and each that hits gives the new save. Claude's details: a normal attack roll, as many as the character has attacks, one friend to each charmed character, and nobody is slapped down to 0. In about 10,000 fights with Dryads each, parties wiped out went from 0.7% to 0.4% and parties that ran from 8% to 10%. Dead per 100 fights went from 6.3 to 8.5, as whoever is still charmed when the party runs counts as dead. What the Dryads do with them is not decided.
- **The 11 monsters published on 2026-12-25** (Fog Giant, Aboleth, Drow House Captain, Champion, Grand Templar, Blackguard, Fire Giant Dreadnought, Battle Horror, Planetar, Skriaxit, Marilith), with High Priest STR 13 and Goblin Wizard AC 11. Ten were made to come in numbers. Claude's choices: the Aboleth, with its legendary actions, is solo; those that both fight and cast cast on half their turns; each Skriaxit in a storm adds its 2d8, as its text says, although an aura never stacks; a dropped weapon is picked up for free, so Disarm does nothing; Slime Skin is cured after the fight.
- **Monsters that rarely come in numbers** (David, 2026-12-25): thirteen that hold, paralyze or petrify, listed in `simulator/data/groups.json`. They come in groups or as followers only two steps of DL or more below the Primary DL. Three of them later moved to the next list. **From dungeon level 8 the others never come in numbers** (David, 2026-12-26): only alone, or as a boss. **And never more than 2 at once** (David, 2026-12-27): the rule had set when they come in numbers, not how many, and up to 5 Priests came together on dungeon levels 5 and 6. With both rules those of DL 5 and more (Mummy, Basilisk, War Priest, Gorgon) never come in numbers at all. The Templar never does, at any level (David, same day).
- **Monsters that only come alone** (David, 2026-12-25): 85, in the same file, and the Aboleth (Claude's addition). When a DL has no monster for a group, a boss of that DL with followers comes instead (David), with the group room's treasure. Followers with the same gap come from the nearest lower DL (Claude's choice). See `docs/monster-suggestions.md`.
- **Item check:** the one place where parties are still made at a level. They get as many items as Loot and Magic Item Economy expects: a random Common item for each +1, Uncommon for +2 and Rare for +3.

## Base characters (draft for review)

- Two builds for each class, three for the Fighter and one for the Thief: 18 in all. The Thief who fights with Strength was dropped (David). The class is picked at random first, then the build. A build sets the stat priority (the order the scores are picked in), the starting equipment, the spell priority and how the character fights.
- Two builds of a class differ in how they fight, for example a Fighter in melee and a Fighter with a bow.
- Race is random, and ability scores are rolled fresh each time with the handbook's dice. The same build therefore turns up strong, weak and in between.
- Any mix of classes can come up, including a party with no healer. That is worth measuring.
- **The scores decide (David, 2026-12-25).** In this order:
  1. Random race.
  2. Random class as an idea, a combination 25% of the time. It sets the order of the rolls. Among single classes, a Paladin is wanted 2.1 times as often as most, a Barbarian 1.25 times, a Ranger 0.95 and a Fighter 0.15. For the Barbarian and the Ranger that doubles with each point of racial bonus to a score the class needs, and halves with each point of penalty. David asked for 4 to 5% each of Paladins, Rangers and Barbarians, for races to matter, and for no more than half of all characters with any of the four fighting classes; the numbers are Claude's. Most Fighters come from players whose best score is STR.
  3. Each class has its own order of rolls, with some of it left to chance (David; see `docs/simulator-base-characters.md`). A combination rolls every score it needs first. Humans and Half-Elves put their two +1s on the second and third scores rolled. Saving the first roll for a score with no racial bonus was tried and dropped: total scores averaged 74.8 with it and without it.
  4. After each roll, check that the idea still holds. If not, turn to a class the rolls so far suit. A player who set out for a combination rolls for it. Anyone else keeps their own order, and changes when a second great score turns up unasked (David).
  5. The best score of STR, DEX, INT and WIS decides the class: STR a Fighter, DEX a Thief or an archer, INT a Wizard, WIS a Cleric or Druid. A Ranger or Bard answers to its weapon score, a Paladin to STR or WIS, and a combination to any of its classes.
  6. Paladin, Ranger, Bard, Barbarian and the combinations are classes of opportunity. A Ranger needs WIS and DEX or STR. A Bard needs INT and DEX or STR. A Paladin needs STR, WIS and CHA 13, and is always taken when the scores allow it and the player is open to one. A Barbarian needs STR, CON and a DEX that adds to AC. A Thief always needs DEX. Rangers, Paladins and Barbarians, alone or in a combination, are only open to players who wanted one of the three or a Fighter. Bards are only open to players who wanted a Bard or a Thief (David).
  7. STR and WIS as the two best scores make a Fighter/Cleric where the race allows it, or another combination with a Cleric. A Paladin comes first if CHA allows it and the player is open to one.
  8. With good STR or CON, a character who turns to WIS is a Cleric and not a Druid. A Wizard of any combination stands in the back, and a Fighter/Wizard or Ranger/Wizard may live by STR or DEX.
  9. A player who did not set out for a combination takes one only when every STR, DEX, INT or WIS it needs is 17 or more, as in David's examples. Rule 7 needs only 15.

  Claude's numbers: a score is high at 15 or more, where the ability tables start to give attack, damage and spell bonuses. DEX adds to AC from 14. When a combination and a single class of opportunity both fit, the combination wins 75% of the time. If nothing reaches 15, the best score decides. When a Fighter and another class suit the scores as well, mostly an archer and a Thief, the Fighter is picked a quarter as often, unless that was the idea.
- **Multiclass (David, 2026-12-25).** When the race allows it, the idea is multiclass 25% of the time, and the rolls then decide. About 21% of characters end up multiclass: some who set out for it, and some whose scores turned out great for it. To even out the combinations, those that few races allow are likelier for the races that do allow them, and rolls never push anyone into a combination like Fighter/Thief that needs only one high score. The handbook has 20 combinations in all. Each is put together from the base characters of its classes, so none had to be written by hand.
- A multiclass character splits XP, averages hit points, and uses the best attack bonus and saves, as in the handbook. It wears nothing that switches off an ability of another class.
- Weapons and armour are only the starting equipment. Once magic items are in, each character uses the best it has found.
- David is reviewing the builds.

## Failed campaigns

For every failure the simulator keeps:

- The party: classes, races, levels, armour and magic items.
- Its state when the last fight began: hit points, spell slots, Hit Dice and rooms since the last rest.
- The fight: dungeon level, monsters, who was surprised, and whether it was a room or wandering monsters.
- The seed, to replay it.

The report looks for what failures share: monsters, group sizes, party make-up, missing items and level. It compares them with parties that met the same thing and lived, because a monster that is merely common would otherwise look deadly.

If most parties die early, few will reach the high levels. The report always shows how many parties reached each level, and a second mode starts parties at a chosen level so that high levels can still be tested.

## Smaller defaults

- Buying covers the handbook's armour table, a blunt weapon and a silvered one. Magic armour has to be found.
- Replacements arrive with starting equipment, after the next long rest.
- **Going to town (David):** a party that runs and is short of a character goes to town. No wandering monsters on the way or there, no waiting for a long rest to be allowed, all hit points, Hit Dice and spell slots back, and the new character joins. It also ends a drop to a shallower dungeon level. If a friend's body was carried out and can be raised, that happens there instead. Curses, diseases and the weakness after being raised work as after any long rest. A party that wins but loses someone still rests in the dungeon.
- Raise Dead and similar spells are used when the party can cast them and pay for them.

## Gaps in the docs that affect results

- **Sleep:** only 3 of 23 undead and none of the 11 constructs in the Monster Manual list sleep as an immunity. David wants all of them immune, so the manual needs changing.
- **Magic weapons and armour:** the baseline assumes rarity decides the bonus, and the Magic Items sheet does not work that way. Armour falls well short. See [`loot-tables-findings.md`](loot-tables-findings.md).
- **Wands:** a wand of one spell holds a spell from David's list of 142, found more often the more stars it has (2026-12-27). The sheet gives no wand a rarity or a price. Claude has proposed rarities, tested in [`wands.md`](wands.md), in `simulator/data/wands.json`. Their effects are in the Claude Description column only. A wand is for anyone with its spell on their class list, able to cast it or not, and for a Thief with Use Magic Device. It casts at 6th level or higher (David).
- **Backstab:** the handbook still says it works only on a target unaware of the Thief. David (2026-12-25): also when the Thief is invisible, and on a blinded enemy.
- **Turn Undead:** the handbook does not say what turned undead do, or for how long. David: they flee for good and give full XP.
- **Wild Shape:** a beast can be any size: "larger forms" in the class table only means more powerful (David, 2026-12-29). A form lasts half the Druid's level in hours, so it goes on from one fight to the next with the hit points it has left (David). Claude's reading: the Druid turns back early to cast between fights, to be healed when its own body is below half, and at every rest, because both uses come back then. David, 2026-12-29: the highest DL is the Druid's level up to 5th, then 6 at 7th, 7 at 9th, 8 at 12th, 9 at 15th and 10 at 18th; no limit on swimming beasts; flying ones still from 8th; elementals from 15th, still immune to mundane weapons. The reasons are in [`wild-shape.md`](wild-shape.md).
- **Divine Intervention:** what the deity does is up to the DM. Raising a dead friend, or healing the party, is a placeholder.
- **Potions:** no doc says how long drinking one takes, or whether one can be given to a dying ally. David: an action for both.
- **Scrolls:** no doc says whether costly materials are still needed, or whether reading one can be interrupted. David: scrolls need nothing, taken to mean neither.
- **Class abilities:** David: Wild Shape and giving Bardic Inspiration take no action, and the whole party counts as good for a Paladin's aura.
- **Magic items worn:** no doc says how many a character can use. One in each place on the body and two rings are assumed.
- **Horn of Blasting:** the sheet gives no limit on uses and no damage type. David: force damage, and a 20% chance to be destroyed with each use. **Ring of the Ram:** David: a save avoids all damage. **Ring of Shocking Grasp:** no attack bonus. **Gem of Brightness** and **Robe of Scintillating Colors:** no number of uses.
- The Cloak of the Manta Ray is in the sheet twice, as Uncommon B and Uncommon C.
- The Monster Manual gave less XP for DL 21 (9,400) and DL 22 (11,000) than for DL 20 (11,200). David raised them to 12,700 and 14,300 on 2026-12-30. They can appear at dungeon level 19.
- High DLs have few monsters: 26 in total at DL 13 and up. High level results will rest on a handful of stat blocks.
- Six magic items have no rarity or price, so they cannot drop: Mace of Disruption, Sun Blade, Sword of Quickness, Trident of Fish Command, Armor of Etherealness and Armor of Invulnerability.
- Four lines of the loot tables have no item in the sheet: Common Armour A, Legendary Weapon E, Artifact Weapon D and Artifact Weapon E.
- Scimitar of Speed +2 is in the sheet twice, as Rare D and Very Rare D. Light Armour +3 is in Rare A twice.
- The sheet does not say which save Death Knell's gong asks for, or what losing a limb to a Sword of Sharpness does.
- Loot and Magic Item Economy has different item tables from Loot Tables v12. The plan uses v12, the newer one.
- There are no rules for traps, so empty rooms are safe apart from wandering monsters.
- Artifact prices differ: Item Prices has 150,000 to 600,000 gp, while Loot Tables v12 is fitted to 140,000 to 560,000 gp. The simulator uses the second set.
- There are no rules for monster morale, or for monsters chasing a party that runs.
- In the handbook, a light source ruins any chance of surprise, so a Thief in a party with a light can never backstab. The simulator ignores that and uses David's simpler rule. The handbook stays as it is (David).
- Constrictor Snake, Giant Constrictor Snake and Water Elemental ask for a "STR save", which the game does not have. The simulator uses a Strength check.
- Power Word Blind is on the Death Knight's list but not in the Spell Compendium.
- Greater Restoration is a 5th level spell, but petrification starts at DL 1 (Cockatrice). Clerics, Bards and Paladins have it too since 2026-12-27.
- Hold Person lets nobody save again, while the paralysis of ghouls allows a save every turn.
- The Lance is for mounted use only (David). The handbook and the weapons sheet do not say so yet. The character sheet records the decision but still offers the Lance.

## Results so far

10,000 campaigns each, run on 2026-12-24 and 2026-12-25. No weapon or summoning spells, potions and items with charges only in the last two rows, and scrolls only in the last, so these are not balance findings.

| Rules | Reached level 2 | Level 5 | Level 8 | Level 10 |
|---|---|---|---|---|
| Weapons only, fight to the death | 15% | 0.3% | 0 | 0 |
| Weapons only, retreat with opportunity attacks | 22% | 3% | 0.2% | 0 |
| Weapons only, Disengage to retreat, 1 in 6 surprise, targeting rules | 61% | 31% | 8% | 0.5% |
| The same, with damage and healing spells | 68% | 43% | 15% | 1.2% |
| The same, with monster abilities | 56% | 13% | 0.5% | 0.01% |
| The same, with magic weapons and armour, and David's rulings on holds and statues | 56% | 13% | 0.7% | 0.01% |
| The same, with silvered and blunt weapons bought | 56% | 13% | 0.7% | 0.01% |
| The same, with control spells, and monsters' Counterspell and Dispel Magic | 57% | 15% | 0.9% | 0.02% |
| The same, controlling whoever would survive an attack spell, and no Sleep on undead or constructs | 57% | 14% | 0.9% | 0.05% |
| The same, with smaller groups of strong monsters | 74% | 35% | 4% | 0.1% |
| The same, with the new rules for running, and the items of the dead recovered | 94% | 72% | 22% | 1.5% |
| The same, with scores that decide the build, multiclass characters and protection spells | 95% | 75% | 27% | 2.1% |
| The same, with characters rolled by a player who follows the dice | 93% | 72% | 24% | 2.0% |
| The same, with Loot Tables v12 and Coin Tables v3 (5,000 campaigns) | 93% | 72% | 26% | 3.1% |
| The same, at the dungeon level of the lowest level character (5,000 campaigns) | 93% | 75% | 36% | 6.6% |
| The same, dropping back a level after running twice between long rests | 93% | 82% | 47% | 13% |
| The same, with classes that follow the best score, 41% multiclass characters, and no early artifacts | 93% | 80% | 42% | 10% |
| The same, with 23% multiclass characters: those who set out for it, or roll two scores of 17 | 94% | 82% | 47% | 14% |
| The same, with Rangers, Paladins, Barbarians and Bards only for the players in rule 6 | 94% | 82% | 47% | 14% |
| The same, with David's orders of rolls | 93% | 82% | 47% | 13% |
| The same, with 4 to 5% Paladins and no more than half fighting classes | 93% | 81% | 45% | 12% |
| The same, with 4 to 5% each of Barbarians and Rangers too, wanted by race | 93% | 81% | 48% | 13% |
| The same, with Turn Undead | 93% | 81% | 49% | 16% |
| The same, with potions and items with charges | 93% | 81% | 50% | 16% |
| The same, with Wild Shape, Bardic Inspiration, Aura of Protection, Divine Intervention and scrolls | 93% | 83% | 53% | 18% |
| The same, with miscellaneous items and weapon, summoning and the last protection spells | 94% | 84% | 53% | 20% |
| The same, with held characters breaking free before the party runs | 94% | 84% | 54% | 22% |
| The same, with the first list of new DLs and damage | 96% | 93% | 79% | 43% |
| With the new clerics, Cube at DL 6, Ankheg at DL 4, and spells ending with their caster (5,000 campaigns) | 94% | 87% | 60% | 21% |
| The same, with lone monsters kept alone, and bosses with followers where a DL has no group monster (10,000 campaigns) | 94% | 90% | 74% | 41% |
| The same, going to town after running with someone to replace (10,000 campaigns) | 97% | 94% | 84% | 55% |
| The same, with many weaker monsters from dungeon level 10 (10,000 campaigns) | 97% | 94% | 84% | 55% |
| The same, from dungeon level 8 (10,000 campaigns) | 97% | 94% | 84% | 69% |
| The same, with the 11 monsters published on 2026-12-25 (10,000 campaigns) | 97% | 94% | 84% | 69% |
| With every combat ability and item, and wands at 6th level (10,000 campaigns) | 97% | 94% | 84% | 70% |
| The same, with surprise only from wandering monsters (10,000 campaigns) | 97% | 95% | 86% | 74% |
| With what was then left in `monster-suggestions.md` (5,000 campaigns) | 95% | 92% | 67% | 29% |

**Class abilities**, in a fixed party of the class with a Two-handed Sword Fighter, a War Cleric and a Blaster Wizard, reaching level 8 with the ability and without (5,000 campaigns each, so about a point either way is luck): Bardic Inspiration 50% and 47%, Wild Shape 51% and 50%, Aura of Protection 57% and 57%. Scrolls and Divine Intervention make no difference that shows in random parties.

**Wands** (an early test; the current one is in [`wands.md`](wands.md)), if every party started with one (3,000 campaigns each, so a point or two either way is luck). Reached level 8, against 50% with none: Frost 59%, Fire 57%, Lightning 57%, Web 57%, Fear 56%, Entangle 55%, Magic Missiles 51%.

No party reached level 20. Even with these rules, 39% of the parties that reach level 8 end there, 53% at level 9 and 66% at level 10. A drop is one level at most. In a trial of 1,500 campaigns where parties could keep dropping, 58% reached level 8 and 34% level 10, but by level 10 they were playing at dungeon level 3 or 4 on average and took 174 rooms to gain a level.

The figures in the next paragraphs are from before the depth rules and Loot Tables v12. Groups are still the main cause of failure. A party at full hit points loses 0% of its fights with a group at dungeon level 1, 5% at level 10 and 20% at level 15. With the old rules for running it was 1%, 18% and 47%, and with the worksheet's group sizes before that 4%, 27% and 58%.

Whole parties that are paralyzed, asleep or stunned cannot run. That is about 19% of wipes, most often to a Priest's Hold Person.

Over 5,000 campaigns each with the new way of rolling characters:

- **Protection spells** help most: 24% of parties reach level 8 with them and 18% without.
- **Changing class when a second high score turns up** helps a little: 71% reach level 5 with it and 69% without.

Parties that start with a Barbarian or Paladin do best: 76% reach level 5, against 68% to 69% without one. Parties with a Thief do worst: 65% against 74%. That was before Turn Undead. Wild Shape, Bardic Inspiration and Aura of Protection were not in yet either.

What gear is worth, 10,000 campaigns each, before control spells:

| Buys armour | Magic items used | Reached level 5 | Level 7 |
|---|---|---|---|
| No | None | 6.8% | 0.5% |
| No | Weapons and armour | 8.9% | 1.4% |
| Yes | None | 11.6% | 1.5% |
| Yes | Armour only | 12.1% | 1.8% |
| Yes | Weapons only | 13.2% | 2.4% |
| Yes | Weapons and armour | 13.4% | 2.8% |

Magic weapons and armour found, against the baseline: [`loot-tables-findings.md`](loot-tables-findings.md).

Ordinary armour matters most. By level 5, 96% of characters have the best ordinary armour they can wear, and gold piles up with nothing to buy. Only 9% wear magic armour at level 5.

## Everything to do with combat (built 2026-12-25, for David to check)

David asked for all the combat abilities, items and spells that were missing. What each does is in every report, with what is left out. Assumptions, because no doc says:

- **Backstab** also works for a Thief the enemy cannot see and on a blinded enemy (David). Surprise is as it was. A Thief goes for a blinded enemy first. Invisibility is kept up on whoever can Backstab and ends with the first attack or spell. Greater Invisibility and the Cloak of Invisibility do not end, so every attack is a Backstab.
- **Truesight and Blindsight** see through invisibility, Blur and Mirror Image. That is their usual meaning, not one from the docs. 48 monsters have one or the other. Tremorsense does not count.
- **Manuals and tomes** are read at once (David) by whoever gains most, and are then used up. +1 to a score, up to 24, where the tables end.
- **Wands:** see [`wands.md`](wands.md).
- **Dragonborn breath** does half damage on a successful save.
- **Dodge:** someone in reach of the enemy with less than a quarter of their hit points, when the others do more harm. **Help:** someone whose own attacks do next to nothing. **Ready** is left out: there is nothing to wait for without a map.
- **Lay on Hands** draws poison out of anyone it has taken out of the fight, and cures a disease, for 5 points each. A Paladin does not catch diseases.
- **Beasts**, a Druid's or a spell's, use the abilities the Monster Manual gives them.
- **Bloodshed Blade:** up to half the Hit Dice go into one hit a day, on damage only. **Luck Blade:** its reroll goes on a save that would take its owner out of the fight. **Demon Plate:** its curse works against monsters with Abyssal Restoration, which is how the manual marks its demons.
- **Weapon with a level 1 spell, armour with a permanent one:** the spell is picked at random, and may do nothing in a fight. Every level 1 ritual does nothing.
- **Glyph of Warding and Symbol** go round the camp, with slots that are left, when the party has five times their price. **Contingency** holds a protection spell for the next dangerous fight. **Time Stop** is spent on protecting the caster and calling help.
- **Find Steed and Find Greater Steed:** the steed fights beside the Paladin and is not ridden.

Still left out:

- **Simulacrum:** it needs a copy of a whole character.
- **Gem of Brightness, Robe of Scintillating Colors:** the sheet gives no number of uses. **Ring of Three Wishes:** a wish can do anything. **Ring of Djinni Summoning:** the Monster Manual has no djinni. The other items that do nothing in a fight are listed with a reason in `simulator/src/devices.ts`.
- **Mockingblade:** Vicious Mockery is not in the Spell Compendium. **Death Knell's** gong and the limbs a **Sword of Sharpness** takes off: the sheet does not say how they work.
- **Light sensitivity** (Drow) and anything that only moves someone: there is no light and no map.
- **Divine Intervention** is still a placeholder.

## Assumptions in the last stage, for David to check

- **Summoned creatures** fight beside the caster with the monster's attacks and, for beasts, its abilities. They stay behind when the party runs. Insects for Giant Insect and objects for Animate Objects are taken to be there.
- **Conjure Elemental** needs a 6th level slot, because the manual's four elementals are DL 6.
- **Conjure Minor Elementals, Conjure Woodland Beings and Conjure Celestial** have nothing to call: the manual has no elemental, fey or celestial of a low enough DL. Summon Celestial has no stat block. Ring of Djinni Summoning has no djinni.
- **Weapon spells** go on whoever's attack they help most, and are cast when they beat the caster's own attack over about three rounds.
- **Globes of Invulnerability** protect the caster's own line, front or back.
- **Warding Bond** goes on a front line ally from a Paladin above half hit points.
- **Ring of Spell Storing** is filled at each long rest with spells from unused slots, and they use the wearer's own numbers.
- **Ring of Resistance** is for one random damage type that is not a weapon's. A Ring of Elemental Command stops elementals of its kind from fighting.
- **Beacon of Hope, Blink, Mislead, Shapechange and the rest** follow the Spell Compendium. The report says what is left out of each.

## Room around a character, charges and dives (David, 2026-12-26)

- **Room:** 3 monsters up to Medium, 2 Large, or 1 Huge or Gargantuan can fight one character in melee. Mixed sizes share the room.
- **Flying (David, 2026-12-27):** a character who flies cannot be attacked in melee, unless it is engaged in melee.
  - Engaged is taken to mean: it holds the front line, it has made a melee attack since its last turn, or a monster was next to it when it took off. That monster can go on attacking it, but no other can join in.
  - Monsters that fly reach it all the same, and so do arrows, spells, breath and gazes. A monster with nobody else in reach shoots if it can.
  - Fly goes on characters in the back line who shoot or cast, those with the fewest hit points first, and not on anyone already in melee.
  - **Levitate does the same** (David): it goes on one of the party when no enemy is worth lifting. So do the Boots of Levitation.
  - **Three rooms in four have the height for it** (David), rolled for each fight. In the others nobody flies or levitates, monsters included (David): they do not dive, and Flyby does not help them. They fight on the ground as well as ever. Lifting an enemy with Levitate still always works.
  - Boots of Levitation, Winged Boots, the Broom, the Wings and the Carpet of Flying work all the time. The Carpet takes two more from the back line.
  - Falling does no damage. There are also potions of Fly.
  - The Cloak of the Bat does not count (David): it flies only in dim light or dark, and the party carries light.
- **No room at the front line:** the monster goes for the back line, with a 50% chance of an opportunity attack from someone in the front line. Each character makes one opportunity attack a round. It uses the reaction, so no Shield that round.
- **No room anywhere:** it uses a ranged attack, or loses the turn.
- **Charge and Pounce:** only in the monster's first turn, and only if the party has not had a turn yet.
- **Dive:** every round, with opportunity attacks from everyone in melee with it.
- **Groups:** at most 2 bears, 2 Battle Horrors, 2 Champions and 3 Minotaurs.
- **Pack Tactics:** needs another monster next to the same character. Before, any other monster in melee counted.
- **Monsters:** the changes are in [`monster-changes.md`](monster-changes.md). The Monster Manual with the new STR damage (published 2026-12-25) is imported. The manual published on 2026-12-26 has all the changes in that list and is imported, so they are out of `simulator/data/rulings.json`. That file now holds two monsters that were weak for their DL and went down (David, 2026-12-26): Phantom Warrior and Orc Shaman. Drow Priestess, Cult Leader, Druid and Cult Fanatic went down with them and are back at the manual's DL (David, 2026-12-27): they were weak only because the simulator chose their spells at random. Drow Priestesses also stay out of groups now, like the Templar. Flyby beats the general rule that diving again provokes opportunity attacks (David: specific beats general). The manual of 2026-12-26 also raised attack bonuses with the new DLs, gave the Pteranodon 16 HP and the Deinonychus 28, cut the Fire Giant Warmaster's Charge to 2d8 and moved the War Priest to DL 7.
- **Overnight runs (built, 2026-12-27):** `night` runs for a set number of hours, saves after each batch and carries on from what is saved. The report lists only what is out of line across its whole 95% range and in at least 9 of 10 separate parts of the campaigns. Those limits are Claude's.

Share of parties that reach a level, 10,000 campaigns each:

| | 10 | 13 | 15 | 20 |
|---|---|---|---|---|
| Before | 79% | 63% | 42% | 1.8% |
| New rules, old monster numbers | 82% | 70% | 56% | 8% |
| New rules, the new Monster Manual and David's changes | 83% | 75% | 61% | 10% |

Opening turn of three against a rested party, as a share of its hit points, when the monsters go first:

| Monster | Before | Now | Middle of its DL |
|---|---|---|---|
| Cave Bear | 34% | 32% | 22% |
| Owlbear | 36% | 26% | 22% |
| Ghast | 22% | 17% | 15% |
| Triceratops | 60% | 41% | 38% |
| Pteranodon | 33% | 21% | 12% |
| Deinonychus | 34% | 28% | 14% |
| Griffon | 38% | 29% | 21% |
| Rhinoceros | 39% | 38% | 22% |
| Minotaur | 43% | 34% | 21% |
| Ankheg | 49% | 37% | 14% |
| Champion | 71% | 58% | 58% |
| Wyvern | 50% | 41% | 22% |
| Fire Giant Dreadnought | 89% | 86% | 58% |

These are from before the changes of 2026-12-26 below. The Cave Bear, Rhinoceros and Champion went back up because the manual gave them more dice or attacks to hold their DL. In 20,000 campaigns the Battle Horror, Champion, Rhinoceros and Deinonychus still wipe out parties before their first turn more often than others in the same place. The Battle Horror is the worst: 12.5% of those wipes. The Ankheg, Triceratops, Minotaur, Wyvern, Griffon and Dreadnought no longer stand out.

### Healing between rooms, STR damage and the last four monsters (David, 2026-12-26)

- **Healing between rooms:** wands and Lay on Hands first, as before. Then anyone below half hit points gets healing spells and scrolls, and after that potions. Each healer keeps half of its own slots for the fight. Hit Dice come last. Before, healing spells were cast only after a short rest, for someone with no Hit Dice left, and potions were never drunk between rooms.
- **Potions** are not drunk when the party is about to take a long rest anyway (Claude's assumption).
- **STR damage:** only Fighters, Barbarians, Paladins and Rangers get the high bonus, in the character sheet app too. A multiclass character with one of those classes gets it (Claude's assumption).
- **Monsters:** Battle Horror 5d6+4 and HP 210, at most 2. Champion 3d6+3 plus 2d6 while above half hit points, DL 12, at most 2. Rhinoceros gore 2d8+4 and HP 50, DL 5. Deinonychus left alone.
- **Reach level 10 / 13 / 15 / 20:** 85% / 76% / 63% / 17% (it was 83% / 75% / 61% / 10%). With the healing switched off, tried just before the last Champion and Rhinoceros numbers, level 20 dropped from 18% to 14% and the others did not move.
- **Wiped out before their first turn:** 49% of all wipes (it was 56%). The Battle Horror is 4% of those (it was 12.5%). The Champion, Rhinoceros and Deinonychus no longer stand out.
- **Comparing damage:** use the full count of the DM Guide (four rounds, with breath, spells and legendary attacks), not weapon attacks alone. By weapons alone the Champion looked far above its DL; by the full count it was the lowest.

### Potions and scrolls made in town, scouting, and wider areas (David, 2026-12-26)

- **Areas:** the target, one other enemy for certain, and each of the rest half the time.
- **Town:** a party goes back whenever someone levels up, and at most once a level when it has fewer than one good healing potion each. Up to 14 workdays a visit, with half its gold. No wandering monsters.
- **What it makes,** by the handbook's costs and days: a healing potion each, then a protective potion each, then scrolls.
- **Scouting:** the best Dexterity check looks into each room first. A party that has seen the room leaves it alone if it would run on sight, and half the time if the monsters would do half of its hit points in two rounds. Before a dangerous fight everyone gets one protection spell or potion ready.
- **Ambush:** after a scout succeeds, the lowest Dexterity makes a check without armour penalties. On a success the monsters are surprised 5 times in 6.
- **Scrolls** now follow the handbook: any level in a class with the spell on its list, whatever the spell level, and no potency.
- **Claude's assumptions:** a Thief has Stealth as one of its Expertise picks (+4), a Wood Elf gets +2, a crafted healing potion works from a slot of the level it was made at, and materials a spell uses up are paid for.

| Share of parties reaching level | 10 | 13 | 15 | 20 |
|---|---|---|---|---|
| Before | 85% | 76% | 63% | 17% |
| New areas only (3,000 campaigns) | 85% | 77% | 65% | 18% |
| Areas and scouting (3,000) | 89% | 82% | 73% | 29% |
| Areas and crafting (3,000) | 90% | 85% | 76% | 26% |
| All three (10,000) | 94% | 90% | 85% | 44% |
| All three, but no scrolls at all (3,000) | 94% | 90% | 83% | 41% |

Scouts go unseen 90% of the time, and parties creep up on about 4 rooms in 10 up to level 13. They leave 5 to 12% of rooms alone up to level 11, and 40% at levels 18 and 19. Parties make 25 to 40 scrolls a level from level 5. The Skriaxit is now 20% of all wipes, and 53% of wipes come before the party's first turn.

**Later that day (David):** armour matters for the scout: Padded, Scale Mail, Brigandine, Halfplate and heavy armour give Disadvantage on the check to go unseen, but not on the ambush check. Scouts now go unseen about 87% of the time. The Skriaxit's Sandstorm went from 2d8 to 1d8 for each skriaxit, and the Fire Giant Dreadnought's Charge from 4d8 to 2d8. With all of this (10,000 campaigns), 94%, 91%, 85% and 44% of parties reach levels 10, 13, 15 and 20. Groups of Skriaxits wipe out 9.9% of the parties they meet (12.4% before), and groups of Dreadnoughts 1.4% (1.6% before).

Then (David): the Sandstorm gets one SPELL save for half against the whole storm, the Skriaxit has 256 HP to stay DL 15, and Skriaxits and Dreadnoughts come at most 2 together. Neither is on the lists of monsters that stand out any more, and 51% of parties reach level 20 (94%, 91% and 85% reach 10, 13 and 15).

Claude's assumptions: monsters keep their place next to a character until they move or fall, moving along the front line does not provoke, and characters all count as Medium.

### Every monster that stood out (David, 2026-12-27 and 2026-12-28)

David went through all of them one by one. The changes for the Monster Manual are in [`monster-changes.md`](monster-changes.md).

- **Stay as they are:** Gorgon (DL 8), Basilisk, War Priest, Archmage, Kobold Wizard, High Priest, Legendary Mage, Beholder (DL 14).
- **New DL:** Orc Shaman 3, Mind Flayer 10, Storm Giant 12, Archpriest 14, Drow Matron Mother 15, Lich 18.
- **At most 2 together:** Cult Fanatic, Manticore.
- **A +4 modifier on the save** against strong effects from low DL monsters: Grell, Svirfneblin, Harpy, Carrion Crawler, Intellect Devourer. Not the Mummy or the Cockatrice.
- **Weaker:** the Giant Scorpion's sting allows a save, the Grell no longer holds, the Mud Golem's slam and Smother do less, and the Owlbear cannot use its claws while it hugs (the simulator had let it).
- **Monsters that kill single characters** (David, 2026-12-28): the Curse of the Mummy and Mummy Lord is a DEATH save, and whoever their fists drop is dying instead of dust. The Owlbear, Mud Golem, Death Knight, Barlgura, Adult White Dragon, Mind Flayer and Drow Matron Mother stay as they are, with the same DLs. Most of their dead are people left behind when the party runs, which stays as it is, also for the banished. The Death Knight's are Power Word Kill.
- **Monsters that look weak for their DL** (David, 2026-12-28): the Bodak stays DL 8 and the Brown Bear DL 2. They only look weak because an aura does not stack and bears come at most 2 together. In a straight fight alone the Bodak is one of the strongest at its DL.
- **Weak in the report and in straight fights** (David, 2026-12-28): the Stone Golem goes to DL 10. The Ghost, Wraith, Oni and Horned Devil keep their DLs. The Ghost's Possession stays out of the simulator, so its results are too low.
- **For the party:** friends shake each other out of a Harpy's song, casters without a spellbook prepare what the party needs at a long rest, Clerics, Paladins and Bards have Greater Restoration, and a statue can be cured in town for 500 gp.

| Share of parties reaching level | 5 | 10 | 15 | 20 |
|---|---|---|---|---|
| Before (22,000 campaigns) | 98.2% | 94.2% | 83.2% | 35.9% |
| After (20,000) | 98.5% | 96.4% | 87.9% | 37.4% |

The Harpy wipes out 0.1% of the parties it meets (1.3% before) and the Giant Scorpion 0.2% (0.5% before). The Cult Fanatic, Manticore, Storm Giant, Drow Matron Mother and Grell are off the lists of wipes.
