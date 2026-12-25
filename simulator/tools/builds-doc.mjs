// Writes docs/simulator-base-characters.md from simulator/data/builds.json, for David to review.
import { readFileSync, writeFileSync } from "node:fs";
const { builds } = JSON.parse(readFileSync(new URL("../data/builds.json", import.meta.url), "utf8"));
const out = [`# Simulator base characters: draft for David's review

Generated from \`simulator/data/builds.json\` by \`node simulator/tools/builds-doc.mjs\`. Edit the data file, not this page.

Two builds for each class, three for the Fighter and one for the Thief. Weapons and armour are the starting equipment only: they will change as characters find magic items. The priorities are Claude's proposal. The options and spell names all come from the handbook and the spell lists.

## How the priorities are used

**The scores decide.** The build is only an idea until the scores are rolled. The player checks it after each roll and turns to another class if the rolls point there (David). The details are in \`docs/simulator-plan.md\`.

**Multiclass.** The first idea is a combination a quarter of the time, and other players take one when two scores turn out 17 or more (David). About 23% end up multiclass. Rangers, Paladins and Barbarians are only open to players who wanted one of the three or a Fighter, and Bards to players who wanted a Bard or a Thief (David). The 20 combinations in the handbook are put together from the builds below: weapons from the best fighting class, spells from each casting class.

**Stats.** The scores are rolled in this order (David; the two Wizard orders are Claude's). A combination rolls every score it needs first, then the rest. Needs: Fighter STR or DEX, Thief DEX, Wizard INT, Cleric and Druid WIS, Ranger WIS with STR or DEX, Bard INT with STR or DEX, Paladin STR, WIS and CHA 13, Barbarian STR, CON and a DEX that adds to AC. A combination needs what each of its classes needs. A Human or Half-Elf puts its two +1s on the second and third stats rolled. Race is random.

**Random picks.** Each time a character learns or prepares a spell, there is a 50% chance it takes a random combat spell from its class list instead of the next one on the priority list. That way every combat spell gets tested. The rules below describe the other half.

**Learning spells (Wizard and Bard).** The starting spellbook takes the first 1st level spells on the list, up to the number the character gets. At each new level the character learns the first spell it does not know from the highest spell level it can cast, then from the next level down.

**Defence first.** Whatever the lists say, every Wizard learns and prepares Shield, Mage Armor and Counterspell first, and Druids Barkskin (David). Rangers also start with Barkskin, Clerics and Paladins with Shield of Faith, and Bards with Mirror Image.

**Preparing spells.** The character prepares the first choice at every spell level it can cast, highest level first. Then it prepares the second choice at every level, and so on until it reaches its limit.

**Casting.** The rules for which prepared spell to cast in a fight are in \`docs/simulator-plan.md\`. The simulator casts damage, healing, control and the main protection spells so far.

**Small races.** Gnomes and Halflings have disadvantage with Heavy weapons, so builds with a great weapon switch to a Long Sword in two hands. The Enchanter Bard keeps the Heavy Crossbow and takes the disadvantage, because the Bard's starting options offer no other ranged weapon except thrown ones.
`];
let cls = "";
for (const b of builds) {
  if (b.cls !== cls) out.push(`## ${(cls = b.cls)}\n`);
  const arms = [b.weapon, b.offHand && `${b.offHand} in the other hand`, b.shield && "Shield", b.meleeWeapon && `${b.meleeWeapon} when an enemy gets close`].filter(Boolean).join(", ");
  out.push(`### ${b.name}\n\n${b.style}\n\n- **Stats:** ${b.stats.map((s) => (Array.isArray(s) ? `then ${s.join(", ")} in random order` : s)).join(", ")}\n- **Weapons:** ${arms}\n- **Starting armour:** ${b.armour.length ? b.armour.join(", or ") : "none"}${b.specialization ? `\n- **Weapon Specialization:** ${b.specialization}` : ""}`);
  if (b.spells) out.push(`\n| Spell level | Priority, first to last |\n| :---- | :---- |\n${Object.entries(b.spells).map(([l, s]) => `| ${l} | ${s.join(", ")} |`).join("\n")}`);
  if (b.secrets) out.push(`\n**Magical Secrets,** at levels 4, 8, 12, 16 and 19: ${b.secrets.join(", ")}`);
  out.push("");
}
writeFileSync(new URL("../../docs/simulator-base-characters.md", import.meta.url), out.join("\n"));
