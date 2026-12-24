// Example characters for each rule brought in line with the Player's Handbook v3
// (docs/phb-v3-alignment.md).
import { describe, expect, it } from "vitest";
import { STATS, abilitiesUpTo, raceByName, spellsPrepared } from "../src/rules";
import type { StatRoll } from "../src/engine/abilities";
import { fixedRng } from "../src/engine/dice";
import { choicesFor, hpGain, hpStep, rollHitDie, spellbookOptions } from "../src/engine/levels";
import { statBonuses } from "../src/engine/derive";
import { emptyDraft, experienceSlots, knownSpellCount, stepComplete, toCharacter, withClasses, type Draft } from "../src/creation/draft";
import { copyCost, recordCopy } from "../src/engine/spellbook";
import { abilityName, choiceHint, currentAbilities, inventoryCount, sheetFor, takesNote } from "../src/sheet/derived";
import { fromFileText, toFileText, type Character } from "../src/model/character";

const rolls = (values: number[]): StatRoll[] => STATS.map((stat, pick) => ({ stat, pick, method: "t", dice: [values[pick]!], kept: [values[pick]!], total: values[pick]! }) as StatRoll);

// STR 16, DEX 14, CON 15, INT 16, WIS 14, CHA 10 (picked in that order).
function draft(classes: Draft["classes"], race = "Dwarf (Mountain)"): Draft {
  let d: Draft = { ...emptyDraft(), name: "Example", race, raceChoices: [], alignment: "Neutral", raceConfirmed: true, rolls: rolls([16, 14, 15, 16, 14, 10]), multiclass: classes.length > 1 };
  d = withClasses(d, classes);
  return { ...d, specialization: "melee", equipmentClass: classes[0]!, experiences: Array.from({ length: experienceSlots(d).free }, (_, i) => `E${i}`), gold: { rolls: [1, 1], total: 2 } };
}
const make = (classes: Draft["classes"], race?: string): Character => toCharacter({ ...draft(classes, race), choiceOne: null });
const wearing = (c: Character, armour: string | null, extra: Partial<Character["play"]> = {}): Character => ({ ...c, play: { ...c.play, armour, ...extra } });
const at = (cls: Parameters<typeof abilitiesUpTo>[0], level: number) => currentAbilities(abilitiesUpTo(cls, level).map((a) => ({ cls, text: a.text }))).map((a) => a.text);

describe("Player's Handbook v3", () => {
  it("1. a +1 Long Sword adds 1 to hit and 1 to damage", () => {
    // Fighter 1, STR 17 after the Mountain Dwarf +1: hit +2, damage +3, specialization +2.
    const c = make(["Fighter"]);
    const sword = (magic: number) => sheetFor({ ...c, play: { ...c.play, melee: [{ name: "Long Sword", magic, note: "" }, ...c.play.melee.slice(1)] } }).melee[0]!.line!;
    expect(sword(0)).toMatchObject({ hitBonus: 3, damage: "1d8/1d10 +5" });
    expect(sword(1)).toMatchObject({ hitBonus: 4, damage: "1d8/1d10 +6", magic: 1 });
  });

  it("2. a Barbarian has Savage Blows, not Brutal Critical", () => {
    expect(at("Barbarian", 8).some((t) => t.startsWith("Savage Blows"))).toBe(false);
    expect(at("Barbarian", 20).filter((t) => t.startsWith("Savage Blows"))).toEqual([
      "Savage Blows: weapon damage dice explode on their maximum roll. A die that explodes can explode again.",
      "Savage Blows: 3 extra damage dice on a critical hit",
    ]);
    expect(at("Barbarian", 20).some((t) => t.includes("Brutal"))).toBe(false);
  });

  it("3. spells prepared: 2 + level, or 2 + half level rounded up", () => {
    expect([spellsPrepared("Wizard", 1), spellsPrepared("Cleric", 5), spellsPrepared("Druid", 20)]).toEqual([3, 7, 22]);
    expect([spellsPrepared("Bard", 1), spellsPrepared("Ranger", 5), spellsPrepared("Paladin", 6)]).toEqual([3, 5, 5]);
    expect(spellsPrepared("Fighter", 5)).toBeNull();
  });

  it("Barbarian Danger Sense doubles the DEX bonus on Blast/Barrage saves from 3rd level", () => {
    // DEX 14 after the Mountain Dwarf: Blast/Barrage save bonus +1.
    const barb = make(["Barbarian"]);
    expect(sheetFor(barb).saves.blastBarrage.bonus).toBe(1);
    expect(sheetFor({ ...barb, levels: [3] }).saves.blastBarrage.bonus).toBe(2);
    // A multiclass Barbarian loses it in armour.
    const fb = { ...make(["Fighter", "Barbarian"].slice(0, 1) as Draft["classes"]), classes: ["Fighter", "Barbarian"] as Draft["classes"], levels: [3, 3] };
    expect(sheetFor(fb).saves.blastBarrage.bonus).toBe(2);
    expect(sheetFor(wearing(fb, "Chain Mail")).saves.blastBarrage.bonus).toBe(1);
  });

  it("4. an Elf notices a secret door within 10 feet on a 1 in 6", () => {
    for (const elf of ["Elf (High)", "Elf (Wood)", "Elf (Drow)"]) expect(raceByName(elf).traits).toContain("An Elf within 10 feet of a secret door has a 1 in 6 chance of noticing it. Roll a d6.");
  });

  it("5. every Halfling saves +2 vs fear and Magic Items; only a Stout also +2 vs poison", () => {
    const notes = (race: string) => sheetFor(make(["Thief"], race)).saves;
    expect(notes("Halfling (Lightfoot)").deathParalyze.notes).toEqual([]);
    expect(raceByName("Halfling (Lightfoot)").situational.map((s) => s.text)).toEqual(["+2 vs fear"]);
    expect(raceByName("Halfling (Stout)").situational.map((s) => s.text)).toEqual(["+2 vs poison and fear"]);
    expect(notes("Halfling (Lightfoot)").magicItem.bonus).toBe(2);
  });

  it("6. Wild Shape is limited by DL, half the Druid level", () => {
    expect(at("Druid", 1).filter((t) => t.startsWith("Wild Shape"))).toEqual([
      "Wild Shape - As its action, the Druid takes the form of a beast it has seen. It can do this twice, and regains both uses after a short or long rest. The form lasts a number of hours equal to half the Druid's level, rounded down (minimum 1 hour). The beast's Danger Level can be no higher than the Druid's level divided by 2, rounded down, with a minimum of DL 1/4.",
    ]);
    expect(at("Druid", 20).some((t) => t.includes("CR"))).toBe(false);
    expect(at("Druid", 10)).toContain("Elemental Wild Shape - The Druid can spend two uses of Wild Shape at once to take the form of an air, earth, fire or water elemental.");
  });

  it("7. a 10th level Paladin keeps both Aura of Protection lines", () => {
    expect(at("Paladin", 10).filter((t) => t.startsWith("Aura of Protection"))).toEqual([
      "Aura of Protection - In a 10 foot radius, all summoned and evil creatures suffer a -1 penalty to their attack rolls.",
      "Aura of Protection - All good creatures in the aura, including the Paladin, also get +1 to saves.",
    ]);
  });

  it("8. a Ranger writes the Favoured Enemy choice next to it", () => {
    const fe = at("Ranger", 1).find((t) => t.startsWith("Favoured Enemy"))!;
    expect(fe).toMatch(/Pick one non-humanoid monster type or one humanoid race\. \+4 to attack rolls and damage rolls against that choice\./);
    expect(takesNote(fe)).toBe("Enemy");
    expect(choiceHint(fe)).toMatch(/^One non-humanoid monster type \(aberration, .* or undead\) or one humanoid race, such as goblin, orc or gnoll$/);
    expect(takesNote(at("Ranger", 1).find((t) => t.startsWith("Natural Explorer"))!)).toBe("Terrain");
  });

  it("8. the Favoured Enemy is chosen at creation and shows on the sheet", () => {
    const d = draft(["Ranger"]);
    expect(stepComplete(d, "class")).toBe(false);
    expect(stepComplete({ ...d, favouredEnemy: "undead" }, "class")).toBe(true);
    const fe = at("Ranger", 1).find((t) => t.startsWith("Favoured Enemy"))!;
    expect(toCharacter({ ...d, favouredEnemy: "orc", choiceOne: null }).abilityNotes).toEqual({ [fe]: "orc" });
    // A Fighter/Ranger chooses one too; a Fighter does not.
    expect(stepComplete(draft(["Fighter", "Ranger"]), "class")).toBe(false);
    expect(make(["Fighter"]).abilityNotes).toEqual({});
  });

  it("9. a Bard has a spellbook: languages known at 1st level, one more spell each level", () => {
    // INT 16: 5 languages.
    expect(knownSpellCount(draft(["Bard"]))).toBe(5);
    expect(knownSpellCount(draft(["Wizard"]))).toBe(5);
    expect(knownSpellCount(draft(["Cleric"]))).toBe(0);
    // Thieves' Cant comes on top of the INT count (David): a Rock Gnome Wizard/Thief, INT 17
    // (6 languages), starts with 7.
    expect(knownSpellCount(draft(["Wizard", "Thief"], "Gnome (Rock)"))).toBe(7);
    const bard = { ...make(["Bard"]), knownSpells: ["Charm Person"] };
    expect(choicesFor(bard, 0).knownSpells).toBe(1);
    const options = spellbookOptions(bard, "Bard", 2);
    expect(options.length).toBeGreaterThan(0);
    expect(options).not.toContain("Charm Person");
    expect(sheetFor(bard).casters[0]!.spellbookSize).toBe(5);
    // Magical Secrets spells are in the spellbook, so they are not offered again.
    const secret = { ...bard, magicalSecrets: [{ spell: options[0]!, from: "Wizard" as const }] };
    expect(spellbookOptions(secret, "Bard", 2)).not.toContain(options[0]);
  });

  it("the sheet writes ability names; the full text is on hover (David)", () => {
    expect(abilityName(at("Druid", 1)[0]!)).toBe("Wild Shape");
    expect(abilityName("Savage Blows: 2 extra damage dice on a critical hit")).toBe("Savage Blows");
    expect(abilityName("They gain +2 on saves against fear and +2 on saves vs Magic Items.")).toBe("They gain +2 on saves against fear and +2 on saves vs Magic Items.");
    expect(abilityName("Their Bonus Experience is Stonecunning: things regarding slopes")).toBe("Their Bonus Experience is Stonecunning: things regarding slopes");
    const barb = sheetFor({ ...make(["Barbarian"]), levels: [13] }).abilities.filter((a) => a.name === "Savage Blows");
    expect(barb).toHaveLength(1);
    expect(barb[0]!.card).toBe("Savage Blows: weapon damage dice explode on their maximum roll. A die that explodes can explode again.\nSavage Blows: 2 extra damage dice on a critical hit");
    const ranger = sheetFor(make(["Fighter", "Ranger"]));
    expect(ranger.abilities.find((a) => a.raw.startsWith("Favoured Enemy"))!.name).toBe("Ranger: Favoured Enemy");
  });

  it("9. copying a spell records it and pays from the coins on hand", () => {
    expect(copyCost("Wizard", "book", 3)).toEqual({ hours: 6, gp: 150 });
    expect(copyCost("Bard", "scroll", 2)).toEqual({ hours: 4, gp: 100 });
    expect(copyCost("Wizard", "own", 3)).toEqual({ hours: 3, gp: 30 });
    const wiz = { ...make(["Wizard"]), knownSpells: ["Sleep"] };
    const rich = { ...wiz, play: { ...wiz.play, coins: { pp: 0, gp: 120, sp: 0, cp: 0 } } };
    const copied = recordCopy(rich, "Wizard", "Shield", 1, "book")!;
    expect(copied.knownSpells).toEqual(["Sleep", "Shield"]);
    expect(copied.play.coins.gp).toBe(70);
    const backup = recordCopy(copied, "Wizard", "Sleep", 1, "own")!;
    expect(backup.knownSpells).toEqual(["Sleep", "Shield"]);
    expect(backup.play.coins.gp).toBe(60);
    expect(recordCopy(backup, "Wizard", "Fireball", 3, "scroll")).toBeNull();
  });

  it("11. armour no class allows: disadvantage and no spellcasting", () => {
    const wiz = sheetFor(wearing(make(["Wizard"]), "Leather"));
    expect(wiz.armourWarnings).toEqual(["Not allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves; no spells"]);
    expect(wiz.castingOff.Wizard).toBe("not while wearing Leather (not allowed for Wizard)");
    expect(wiz.saves.blastBarrage.notes[0]).toBe("Disadvantage (armour)");
    const thief = sheetFor(wearing(make(["Thief"]), "Chain Mail"));
    expect(thief.armourWarnings[0]).toBe("Not allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves");
    // A multiclass character may wear what one class allows; a casting class that forbids it cannot cast.
    const fd = sheetFor(wearing(make(["Fighter", "Druid"], "Elf (Wood)"), "Chain Mail"));
    expect(fd.castingOff.Druid).toMatch(/Chain Mail/);
    expect(fd.saves.blastBarrage.notes).not.toContain("Disadvantage (armour)");
    // Allowed armour: nothing.
    const cleric = sheetFor(wearing(make(["Cleric"]), "Plate"));
    expect(cleric.armourWarnings).toEqual([]);
    expect(cleric.castingOff).toEqual({});
  });

  it("12. a weapon the class does not allow gets no class Attack Bonus", () => {
    // Fighter 5 / Wizard 5 would use the Fighter bonus; a Wizard 6 (Attack Bonus 1) with a Long Sword gets only STR.
    const c = { ...make(["Wizard"]), levels: [6] };
    const view = sheetFor({ ...c, play: { ...c.play, melee: [{ name: "Long Sword", magic: 0, note: "" }, { name: "Dagger", magic: 0, note: "" }, ...c.play.melee.slice(2)] } });
    expect(view.attackBonus).toBe(1);
    expect(view.melee[0]!.line).toMatchObject({ base: 0, stat: 2, hitBonus: 2 });
    expect(view.melee[0]!.warning).toBe("Not a Wizard weapon: no class Attack Bonus");
    expect(view.melee[1]!.line).toMatchObject({ base: 1, stat: 2, hitBonus: 3 });
    expect(view.melee[1]!.warning).toBeNull();
  });

  it("13. level up HP: a first 1 is rerolled once; from 11th only the flat number", () => {
    expect(rollHitDie(10, fixedRng([1, 6], 10)).result).toBe(6);
    expect(rollHitDie(10, fixedRng([1, 1], 10)).result).toBe(1);
    expect(hpStep("Fighter", 11)).toEqual({ kind: "flat", amount: 3 });
    const b = statBonuses({ STR: 10, DEX: 10, CON: 18, INT: 10, WIS: 10, CHA: 10 });
    expect(hpGain("Fighter", hpStep("Fighter", 11), null, 1, b)).toBe(3);
  });

  describe("two-weapon fighting", () => {
    const melee = (c: Character, ...rows: [string, boolean][]) => ({ ...c, play: { ...c.play, melee: [...rows.map(([name, offHand]) => ({ name, magic: 0, note: "", offHand })), ...c.play.melee.slice(rows.length)] } });
    // STR 17 (Mountain Dwarf +1): STR damage +3.
    it("off hand: Light weapons only, no STR damage unless negative", () => {
      const f = make(["Fighter"]); // Weapon Specialization (melee) +2 still applies
      const ok = sheetFor(melee(f, ["Short Sword", false], ["Dagger", true]));
      expect(ok.melee[0]!.line!.damage).toBe("1d6 +5");
      expect(ok.melee[1]!.line).toMatchObject({ damage: "1d4 +2", hitBonus: 3 });
      expect(ok.melee[1]!.warning).toBeNull();
      expect(sheetFor(melee(f, ["Long Sword", false], ["Dagger", true])).melee[1]!.warning).toBe("Off-hand: main-hand weapon must be Light too");
      expect(sheetFor(melee(f, ["Dagger", false], ["Long Sword", true])).melee[1]!.warning).toBe("Off-hand: off-hand weapon must be Light");
      expect(sheetFor(melee(f, ["Dagger", true])).melee[0]!.warning).toBe("Off-hand: no main-hand melee weapon");
    });
    it("Ranger Two-Handed Fighting: any one-handed melee weapon, STR damage applies", () => {
      const r = make(["Ranger"]);
      const pair = sheetFor(melee(r, ["Long Sword", false], ["Battle Axe", true]));
      expect(pair.melee[1]!.line!.damage).toBe("1d8/1d10 +3");
      expect(pair.melee[1]!.warning).toBeNull();
      expect(sheetFor(melee(r, ["Long Sword", false], ["Great Axe", true])).melee[1]!.warning).toBe("Off-hand: a Two-Handed weapon cannot go in the off hand");
      // A multiclass Ranger in heavy armour loses Two-Handed Fighting and uses the general rule.
      const fr = wearing(make(["Fighter", "Ranger"], "Elf (Wood)"), "Chain Mail");
      const heavy = sheetFor(melee(fr, ["Long Sword", false], ["Battle Axe", true]));
      expect(heavy.melee[1]!.warning).toBe("Off-hand: off-hand weapon must be Light");
    });
    it("a second row of the same weapon needs two in the inventory", () => {
      const f = make(["Fighter"]);
      expect(inventoryCount({ ...f, play: { ...f.play, inventory: ["2 x Dagger", "Long Sword"] } }, "Dagger")).toBe(2);
      expect(inventoryCount({ ...f, play: { ...f.play, inventory: ["Dagger"] } }, "Dagger")).toBe(1);
    });
  });
});

describe("Spellbooks of 24 December 2026", () => {
  it("takes Feeblemind out of a saved Bard's spellbook, and keeps it for a Wizard/Bard", () => {
    const withFeeblemind = (c: Character): Character => {
      const cls = c.classes.includes("Bard") ? "Bard" : c.classes[0]!;
      return {
        ...c,
        knownSpells: [...c.knownSpells, "Feeblemind", "Fireball"],
        levelUps: [{ cls, level: 2, roll: 4, hpGain: 4, cantrips: [], knownSpells: ["Feeblemind"], expertise: [], magicalSecrets: [] }],
        play: { ...c.play, casting: { ...c.play.casting, Bard: { slotsSpent: [], prepared: ["Feeblemind", "Fireball"], spellAttackMisc: 0 } } },
      };
    };
    const bard = fromFileText(toFileText(withFeeblemind(make(["Bard"]))));
    expect(bard.knownSpells).not.toContain("Feeblemind");
    expect(bard.knownSpells).toContain("Fireball");
    expect(bard.levelUps[0]!.knownSpells).toEqual([]);
    expect(bard.play.casting.Bard!.prepared).toEqual(["Fireball"]);
    const both = fromFileText(toFileText(withFeeblemind(make(["Wizard", "Bard"], "Elf (High)"))));
    expect(both.knownSpells).toContain("Feeblemind");
  });
});
