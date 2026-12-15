import { describe, expect, it } from "vitest";
import report from "../docs/rules-report.md?raw";
import { CLASS_NAMES, STATS, abilitiesUpTo, decisions, races } from "../src/rules";
import { multiclassOptions } from "../src/engine/multiclass";
import type { StatRoll } from "../src/engine/abilities";
import { emptyDraft, toCharacter, withClass, experienceSlots, type Draft } from "../src/creation/draft";
import { fromFileText, initialPlay, toFileText, MELEE_ROWS, RANGED_ROWS } from "../src/model/character";
import { currentAbilities, alignmentShort, classAndLevel, equipBlocked, equippable, inventoryOf, isEquipped, sheetFor, slotTable, toggleEquip, turnUndeadColumn } from "../src/sheet/derived";
import { canWear, cannotWearReason, restrictionsFor, weaponWarning } from "../src/engine/equipment";
import { removeOne } from "../src/sheet/Page1";
import { copyOf, libraryFileName } from "../src/library";

const rolls = (values: number[]): StatRoll[] =>
  STATS.map((stat, pick) => ({ stat, pick, method: "test", dice: [values[pick]!], kept: [values[pick]!], total: values[pick]! }) as StatRoll);

function fighter(): Draft {
  const d: Draft = { ...withClass({ ...emptyDraft(), name: "Test", race: "Dwarf (Mountain)", alignment: "Lawful Good", raceConfirmed: true, rolls: rolls([16, 12, 15, 10, 13, 8]) }, "Fighter"), specialization: "melee" };
  return {
    ...d,
    experiences: Array.from({ length: experienceSlots(d).free }, (_, i) => `Exp ${i}`),
    choiceOne: "One-Handed Martial Melee and Light Crossbow",
    choiceTwo: "Chain Shirt and Shield",
    slotPicks: { "one:0": ["Long Sword"] },
    gold: { rolls: [3, 4], total: 7 },
  };
}

describe("the sheet from a saved character", () => {
  it("sorts starting weapons into melee and ranged rows", () => {
    const c = toCharacter(fighter());
    expect(c.play.melee.map((r) => r.name)).toEqual(["Long Sword", "", "", ""]);
    expect(c.play.ranged.map((r) => r.name)).toEqual(["Light Crossbow", "", ""]);
    expect(c.play.armour).toBe("Chain Shirt");
    expect(c.play.shield).toBe(true);
  });

  it("gives two of the same weapon one row, and lists the starting equipment in the inventory", () => {
    const play = initialPlay({ equipment: { armour: null, shield: false, weapons: ["Dagger", "Dagger", "Light Crossbow"] }, gold: 4 });
    expect(play.melee.map((r) => r.name)).toEqual(["Dagger", "", "", ""]);
    expect(play.ranged.map((r) => r.name)).toEqual(["Light Crossbow", "", ""]);
    expect(play.inventory).toEqual(["2 x Dagger", "Light Crossbow"]);
    expect(play.coins).toEqual({ pp: 0, gp: 4, sp: 0, cp: 0 });
  });

  it("keeps the Human XP bonus on the abilities list", () => {
    const c = { ...toCharacter(fighter()), race: "Human", raceChoices: ["STR", "CON"] as ("STR" | "CON")[] };
    expect(sheetFor(c).abilities.map((a) => a.text)).toContain("+20% experience points gained.");
    expect(sheetFor(c).abilities.some((a) => a.text.startsWith("+1 to any two"))).toBe(false);
  });

  it("adds magic to hit and damage, and AC misc to AC (Player's Handbook v3)", () => {
    const c = toCharacter(fighter());
    const before = sheetFor(c);
    const after = sheetFor({ ...c, play: { ...c.play, acMisc: 1, melee: c.play.melee.map((r, i) => (i === 0 ? { ...r, magic: 1 } : r)) } });
    expect(after.ac.total).toBe(before.ac.total + 1);
    expect(after.melee[0]!.line!.hitBonus).toBe(before.melee[0]!.line!.hitBonus + 1);
    expect(before.melee[0]!.line!.damage).toBe("1d8/1d10 +5");
    expect(after.melee[0]!.line!.damage).toBe("1d8/1d10 +6");
    expect(after.melee[1]!.line).toBeNull();
  });

  it("lists fixed and chosen Experiences", () => {
    const c = toCharacter(fighter());
    expect(sheetFor(c).experiences).toContain("Stonecunning");
    expect(sheetFor(c).experiences).toContain("Exp 0");
  });

  it("opens a file saved before Alignment, play tracking and multiclassing existed", () => {
    const c = toCharacter(fighter());
    const { play: _play, alignment: _alignment, classes: _classes, levels: _levels, equipmentClass: _ec, cantrips: _cantrips, ...rest } = c;
    const old = { ...rest, cls: "Fighter", level: 1, cantrips: [], play: { prepared: ["Bless"], slotsSpent: [1], spellAttackMisc: 0, inventory: "Chain Shirt\nShield\nLong Sword\nLight Crossbow\nGold: 7 gp" } };
    const opened = fromFileText(JSON.stringify(old));
    expect(opened.classes).toEqual(["Fighter"]);
    expect(opened.levels).toEqual([1]);
    expect(opened.equipmentClass).toBe("Fighter");
    expect(opened.play.casting.Fighter).toEqual({ prepared: ["Bless"], slotsSpent: [1], spellAttackMisc: 0 });
    expect("cls" in opened).toBe(false);
    expect(opened.alignment).toBe("");
    expect(opened.play.melee).toHaveLength(MELEE_ROWS);
    expect(opened.play.ranged).toHaveLength(RANGED_ROWS);
    // The old "Gold: 7 gp" line moves into the Gold box.
    expect(opened.play.inventory).toEqual(["Chain Shirt", "Shield", "Long Sword", "Light Crossbow"]);
    expect(opened.play.coins.gp).toBe(7);
  });

  it("keeps play changes through a save", () => {
    const c = toCharacter(fighter());
    const played = { ...c, xp: 120, play: { ...c.play, hpCurrent: 4, casting: { Cleric: { prepared: ["Bless"], slotsSpent: [1], spellAttackMisc: 0 } } } };
    expect(fromFileText(toFileText(played))).toEqual(played);
  });
});

describe("a multiclass sheet", () => {
  it("shows every class, its hit dice and a page 2 for each caster", () => {
    const c = { ...toCharacter(fighter()), classes: ["Cleric", "Wizard"] as const, levels: [1, 1] };
    const v = sheetFor({ ...c, classes: [...c.classes] });
    expect(classAndLevel({ ...c, classes: [...c.classes] })).toBe("Cleric 1 / Wizard 1");
    expect(v.hitDice.map((h) => h.cls)).toEqual(["Cleric", "Wizard"]);
    expect(v.casters.map((x) => x.cls)).toEqual(["Cleric", "Wizard"]);
    expect(v.abilities.some((a) => a.text.startsWith("Cleric: Turn Undead"))).toBe(true);
    // Cantrip counts are rules (shown on page 2), not abilities.
    expect(v.abilities.some((a) => a.text.includes("Cantrip"))).toBe(false);
  });
});

describe("abilities list", () => {
  it("shows only the newest line of an improved ability", () => {
    const at = (cls: Parameters<typeof abilitiesUpTo>[0], level: number) => currentAbilities(abilitiesUpTo(cls, level).map((a) => ({ cls, text: a.text }))).map((a) => a.text);
    const thief = at("Thief", 9);
    expect(thief.filter((t) => t.startsWith("Backstab"))).toEqual(["Backstab (x4 damage)"]);
    const fighter = at("Fighter", 12);
    expect(fighter.filter((t) => t.startsWith("Cleave"))).toEqual(["Cleave: DL 2 or less"]);
    expect(fighter.filter((t) => t.startsWith("Extra Attack"))).toEqual(["Extra Attack (x2)"]);
    expect(at("Fighter", 5).filter((t) => t.startsWith("Extra Attack"))).toEqual(["Extra Attack"]);
    expect(at("Paladin", 10).filter((t) => t.startsWith("Aura of Protection"))).toHaveLength(2);
    const druid = at("Druid", 8);
    expect(druid.filter((t) => t.startsWith("Wild Shape"))).toEqual([
      "Wild Shape - As its action, the Druid takes the form of a beast it has seen. It can do this twice, and regains both uses after a short or long rest. The form lasts a number of hours equal to half the Druid's level, rounded down (minimum 1 hour). The beast's Danger Level can be no higher than the Druid's level divided by 2, rounded down, with a minimum of DL 1/4.",
      "Wild Shape: larger forms",
      "Wild Shape: Swim",
      "Wild Shape: Fly",
    ]);
    const savage = (level: number) => at("Barbarian", level).filter((t) => t.startsWith("Savage Blows"));
    expect(savage(9)).toEqual(["Savage Blows: weapon damage dice explode on their maximum roll. A die that explodes can explode again."]);
    expect(savage(13)).toEqual(["Savage Blows: weapon damage dice explode on their maximum roll. A die that explodes can explode again.", "Savage Blows: 2 extra damage dice on a critical hit"]);
    expect(savage(17)).toEqual(["Savage Blows: weapon damage dice explode on their maximum roll. A die that explodes can explode again.", "Savage Blows: 3 extra damage dice on a critical hit"]);
    expect(at("Bard", 12).filter((t) => t.startsWith("Magical Secrets"))).toEqual(["Magical Secrets - Pick a spell from any class's list, of any level."]);
  });

  it("leaves rules off and lists every rule text that exists in the data", () => {
    const texts = new Set([...CLASS_NAMES.flatMap((c) => abilitiesUpTo(c, 20).map((a) => a.text)), ...races.flatMap((r) => r.traits)]);
    for (const t of [...decisions.notOnAbilityList.rules, ...decisions.notOnAbilityList.languages]) expect(texts.has(t), t).toBe(true);
  });

  it("shows Thieves' Cant as a language, not an ability", () => {
    const c = { ...toCharacter(fighter()), classes: ["Thief" as const], levels: [1] };
    const v = sheetFor(c);
    expect(v.languages).toEqual(["Thieves' Cant"]);
    expect(v.abilities.some((a) => a.text.startsWith("Thieves' Cant") || a.text.startsWith("Expertise"))).toBe(false);
    expect(v.abilities.map((a) => a.text)).toContain("Backstab (x2 damage)");
    // The Dwarf bonus Experience is a rule; save bonus traits stay (David).
    expect(v.abilities.map((a) => a.text)).toEqual(["Backstab (x2 damage)", "All Dwarves have darkvision to 60 feet.", "They gain +2 on saves against poison and +2 on Magic Item saves against magic items."]);
  });
});

describe("equipping from the inventory", () => {
  it("renames the old combined armour and weapon names when opening a file", () => {
    const c = toCharacter(fighter());
    const old = { ...c, equipment: { ...c.equipment, armour: "Chain / Banded Mail" }, play: { ...c.play, armour: "Chain / Banded Mail", inventory: ["Chain / Banded Mail", "2 x Ranseur/Pike"] } };
    const opened = fromFileText(JSON.stringify(old));
    expect(opened.equipment.armour).toBe("Chain Mail");
    expect(opened.play.armour).toBe("Chain Mail");
    expect(opened.play.inventory).toEqual(["Chain Mail", "2 x Ranseur"]);
  });

  it("equips and unequips armour, shields and weapons", () => {
    let c = toCharacter(fighter());
    c = { ...c, play: { ...c.play, inventory: [...c.play.inventory, "Plate", "2 x Dagger"] } };
    expect(inventoryOf(c, "armour")).toEqual(["Chain Shirt", "Plate"]);
    expect(isEquipped(c, { kind: "armour", name: "Chain Shirt" })).toBe(true);
    c = toggleEquip(c, { kind: "armour", name: "Plate" });
    expect(c.play.armour).toBe("Plate");
    c = toggleEquip(c, { kind: "shield", name: "Shield" });
    expect(c.play.shield).toBe(false);
    const dagger = equippable("2 x Dagger")!;
    expect(dagger).toEqual({ kind: "melee", name: "Dagger" });
    c = toggleEquip(c, dagger);
    expect(c.play.melee.map((r) => r.name)).toEqual(["Long Sword", "Dagger", "", ""]);
    c = toggleEquip(c, dagger);
    expect(c.play.melee.map((r) => r.name)).toEqual(["Long Sword", "", "", ""]);
    expect(equippable("Rope")).toBeNull();
  });

  it("lets armour the classes cannot wear be equipped, with a warning in the AC note", () => {
    const wiz = { ...toCharacter(fighter()), classes: ["Wizard" as const], levels: [1] };
    expect(equipBlocked(wiz, { kind: "armour", name: "Leather" })).toBeNull();
    const wearing = { ...wiz, play: { ...wiz.play, armour: "Leather", shield: true } };
    expect(sheetFor(wearing).armourWarnings).toEqual(["Not allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves; no spells"]);
    // A shield counts as armour for every class but the Barbarian (David).
    const shieldOnly = sheetFor({ ...wiz, play: { ...wiz.play, armour: null, shield: true } });
    expect(shieldOnly.armourWarnings).toEqual(["Shield not allowed: disadvantage on STR/DEX checks, attacks, Blast/Barrage saves; no spells"]);
    expect(shieldOnly.castingOff.Wizard).toMatch(/Shield/);
    const barb = { ...wiz, classes: ["Barbarian" as const], play: { ...wiz.play, armour: null, shield: true } };
    expect(sheetFor(barb).armourWarnings).toEqual([]);
    const fd = { ...toCharacter(fighter()), classes: ["Fighter" as const, "Druid" as const], levels: [1, 1] };
    expect(canWear(fd.classes, "Chain Mail")).toBe(false);
    expect(canWear(fd.classes, "Hide")).toBe(true);
    expect(canWear(fd.classes, "Shield")).toBe(true);
    expect(cannotWearReason(fd.classes, "Plate")).toMatch(/non-metal/);
  });

  it("warns in a weapon's note when no class (or an Elf's race) allows it", () => {
    expect(weaponWarning(["Wizard"], "Human", "Long Sword")).toBe("Not a Wizard weapon");
    expect(weaponWarning(["Wizard"], "Elf (High)", "Long Sword")).toBeNull();
    expect(weaponWarning(["Wizard"], "Human", "Dagger")).toBeNull();
    expect(weaponWarning(["Thief"], "Human", "Rapier")).toBeNull();
    expect(weaponWarning(["Thief"], "Human", "Club")).toBeNull();
    expect(weaponWarning(["Thief"], "Human", "Great Axe")).toBe("Not a Thief weapon");
    expect(weaponWarning(["Fighter", "Wizard"], "Human", "Great Axe")).toBeNull();
    const base = toCharacter(fighter());
    const wiz = { ...base, classes: ["Wizard" as const], levels: [1] };
    expect(sheetFor(wiz).melee[0]!.warning).toBe("Not a Wizard weapon: no class Attack Bonus");
  });

  it("removes one of an item, and unequips it when the last one goes", () => {
    const base = toCharacter(fighter());
    let c = { ...base, play: { ...base.play, inventory: ["2 x Dagger", "Long Sword"] } };
    c = toggleEquip(c, { kind: "melee", name: "Dagger" });
    c = removeOne(c, 0);
    expect(c.play.inventory).toEqual(["Dagger", "Long Sword"]);
    expect(isEquipped(c, { kind: "melee", name: "Dagger" })).toBe(true);
    c = removeOne(c, 0);
    expect(c.play.inventory).toEqual(["Long Sword"]);
    expect(isEquipped(c, { kind: "melee", name: "Dagger" })).toBe(false);
  });

  it("flags abilities and spellcasting a multiclass restriction switches off", () => {
    const base = toCharacter(fighter());
    const fw = { ...base, classes: ["Fighter" as const, "Wizard" as const], levels: [1, 1], play: { ...base.play, armour: "Chain Mail" } };
    expect(sheetFor(fw).castingOff.Wizard).toMatch(/heavy armour/);
    expect(sheetFor(fw).armourWarnings).toEqual(["Wizard: no spellcasting"]);
    expect(sheetFor({ ...fw, play: { ...fw.play, armour: null, shield: true } }).castingOff.Wizard).toMatch(/Shield/);
    expect(sheetFor({ ...fw, play: { ...fw.play, armour: null, shield: false } }).castingOff.Wizard).toBeUndefined();
    const ft = { ...base, classes: ["Fighter" as const, "Thief" as const], levels: [1, 1], play: { ...base.play, armour: "Chain Shirt" } };
    const backstab = sheetFor(ft).abilities.find((a) => a.text.startsWith("Thief: Backstab"))!;
    expect(backstab.off).toMatch(/medium armour/);
    expect(restrictionsFor(["Fighter"], "Plate")).toEqual([]);
  });
});

describe("page 2 helpers", () => {
  it("has slot boxes for the most slots the class ever has, and the ones it has now", () => {
    const cleric = slotTable("Cleric", 1);
    expect(cleric[0]).toMatchObject({ spellLevel: 1, now: 2 });
    expect(cleric[0]!.max).toBeGreaterThanOrEqual(2);
    expect(cleric[1]!.now).toBe(0);
    expect(slotTable("Fighter", 20)).toEqual([]);
  });

  it("picks the Turn Undead column, two levels lower for Paladins", () => {
    expect(turnUndeadColumn("Cleric", 1)).toBe(0);
    expect(turnUndeadColumn("Cleric", 11)).toBe(9);
    expect(turnUndeadColumn("Cleric", 20)).toBe(11);
    expect(turnUndeadColumn("Paladin", 2)).toBeNull();
    expect(turnUndeadColumn("Paladin", 3)).toBe(0);
    expect(turnUndeadColumn("Wizard", 5)).toBeNull();
  });

  it("shortens alignments for the header box", () => {
    expect(alignmentShort("Lawful Good")).toBe("LG");
    expect(alignmentShort("Neutral")).toBe("N");
  });
});


describe("rules report", () => {
  it("lists the same multiclass combinations the app offers", () => {
    for (const r of races) {
      const row = [...report.split("\n")].reverse().find((l: string) => l.startsWith(`| ${r.name} |`) && l.split("|").length > 5);
      expect(row, r.name).toBeDefined();
      expect(row!.split("|").at(-2)!.trim(), r.name).toBe(multiclassOptions(r.name).map((c) => c.join("/")).join(", "));
    }
  });
});

describe("character library", () => {
  it("names each file after the character and the start of its id", () => {
    const c = toCharacter(fighter());
    expect(libraryFileName(c)).toBe(`Test ${c.id.slice(0, 8)}.character.json`);
  });

  it("copies a character with a new id and '(copy)' after the name", () => {
    const c = toCharacter(fighter());
    const copy = copyOf(c);
    expect(copy.id).not.toBe(c.id);
    expect(copy.name).toBe("Test (copy)");
    expect(copy.play).toEqual(c.play);
    expect(copy.play).not.toBe(c.play);
  });
});
