// Rooms, monsters and treasure, rolled on the DM SIM Worksheet's tables.
import groups from "../data/groups.json";
import tables from "../data/tables.json";
import { SETTINGS } from "./settings";
import { BY_DL, type Monster } from "./monsters";
import { cumulative, type Dice } from "./rng";

export const ROOM_KINDS = ["empty", "emptyTreasure", "single", "group", "boss", "singleTreasure", "groupTreasure", "bossTreasure"] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];
export const FIGHT_KINDS = ["single", "group", "boss"] as const;
export type FightKind = 0 | 1 | 2;
export const MAX_DUNGEON_LEVEL = 19;

const roomOdds = cumulative(ROOM_KINDS.map((k) => tables.rooms[k]));
// Wandering monsters use the worksheet's split for monster rooms: 30% single, 50% group, 20% boss.
const wanderOdds = cumulative([tables.rooms.single, tables.rooms.group, tables.rooms.boss]);
const w = tables.slotWeights;
const slotOdds = [w.single, w.group, w.boss].map(cumulative);
const minionOdds = cumulative(w.minions);
const grid = tables.dlByDungeonLevel as Record<string, number[]>;

/** The slot of a group of many weaker monsters. The worksheet's own slots are 0 to 6. */
export const HORDE = 7;
/** kind: 2 for a group that turned into a boss with followers. Its treasure is still the group room's. */
export interface Encounter { kind: FightKind; slot: number; monsters: Monster[]; treasure: boolean; wandering: boolean; dl: number }

export const rollRoom = (dice: Dice): RoomKind => ROOM_KINDS[dice.weighted(roomOdds)]!;

/** Every DL there is, in order: 0, 1/4, 1/2, 1, 2 and so on. */
const STEPS = [...BY_DL.keys()].sort((a, b) => a - b);
/** Those that may come in numbers at all, and those that may near the Primary DL (David). */
const crowd = (not: string[]) => new Map([...BY_DL].map(([dl, list]) => [dl, list.filter((m) => !not.includes(m.name))]));
const MANY = crowd(groups.solo);
const COMMON = crowd([...groups.solo, ...groups.rare]);
const listAt = (dl: number): Monster[] => {
  const list = BY_DL.get(dl);
  if (!list) throw new Error(`No monster of DL ${dl}`);
  return list;
};
/** Monsters of this DL that may come in numbers at this dungeon level. Can be none. */
const crowdAt = (level: number, dl: number): Monster[] =>
  (level >= SETTINGS.rareAloneFrom || STEPS.indexOf(grid[level]![PRIMARY]!) - STEPS.indexOf(dl) < SETTINGS.rareBelow ? COMMON : MANY).get(dl) ?? [];
/** Some never come in large groups (David). */
const atMost = (m: Monster): number => (groups.atMost as Record<string, number>)[m.name] ?? Infinity;
/** Followers for a boss: of this DL, or of the nearest DL below that has any (the step down is Claude's). */
function followers(level: number, dl: number, n = 1): Monster[] {
  for (let i = STEPS.indexOf(dl); i >= 0; i--) {
    const list = crowdAt(level, STEPS[i]!).filter((m) => atMost(m) >= n);
    if (list.length) return list;
  }
  throw new Error(`No followers for dungeon level ${level}`);
}

/** Many weaker monsters of one kind, 5 to 7 steps below the Primary DL: the lower, the more of them (David's idea, Claude's numbers). */
function horde(level: number, as: "group" | "followers", dice: Dice): Monster[] {
  const h = dice.pick(SETTINGS.hordes);
  const n = dice.d(3) + h[as];
  return new Array<Monster>(n).fill(dice.pick(followers(level, STEPS[STEPS.indexOf(primaryDl(level)) - h.below]!, n)));
}

/** The worksheet's slots run from Primary DL -3 to +3, so the Primary DL is slot 3. */
const PRIMARY = 3;
/** Fewer monsters in a group when each one is stronger (David, 2026-12-25). The worksheet says 1d3+2 for all. */
const groupSize = (slot: number, dice: Dice) => (slot > PRIMARY ? dice.d(2) + 1 : slot === PRIMARY ? dice.d(3) + 1 : dice.d(3) + 2);

/** The dungeon level's Primary Monster DL, and PM +1, which is the dungeon level itself. */
export const primaryDl = (level: number): number => grid[level]![PRIMARY]!;
export const topDl = (level: number): number => grid[level]![PRIMARY + 1]!;

export function rollEncounter(level: number, kind: FightKind, treasure: boolean, wandering: boolean, dice: Dice): Encounter {
  const slot = dice.weighted(slotOdds[kind]!);
  const dl = grid[level]![slot]!;
  // Deep down most groups are many weaker monsters (David). Their treasure is still that of the DL rolled.
  if (kind === 1 && level >= SETTINGS.hordesFrom && dice.d(100) > 100 * SETTINGS.strongGroups) return { kind, slot: HORDE, monsters: horde(level, "group", dice), treasure, wandering, dl };
  let list = listAt(dl);
  if (kind === 1) {
    const many = crowdAt(level, dl);
    // Nothing of this DL comes in a group: a boss of this DL with followers comes instead (David).
    if (many.length) list = many;
    else kind = 2;
  }
  const main = dice.pick(list);
  const monsters = [main];
  if (kind === 1) for (let n = Math.min(atMost(main), groupSize(slot, dice)); monsters.length < n; ) monsters.push(main);
  if (kind === 2 && level >= SETTINGS.hordesFrom) monsters.push(...horde(level, "followers", dice));
  else if (kind === 2) {
    const minion = dice.pick(followers(level, grid[level]![dice.weighted(minionOdds)]!));
    for (let n = Math.min(dice.d(3) + 1, atMost(minion) - (minion === main ? 1 : 0)); n > 0; n--) monsters.push(minion);
  }
  return { kind, slot, monsters, treasure, wandering, dl };
}
export const rollWandering = (level: number, dice: Dice) => rollEncounter(level, dice.weighted(wanderOdds) as FightKind, false, true, dice);

// Treasure.
type Row = [number, number, number, number];
const coinTables = new Map<number, { odds: number[]; rows: Row[] }[]>();
for (const [dl, byType] of Object.entries(tables.coins))
  coinTables.set(Number(dl), Object.values(byType).map((rows) => ({ odds: cumulative(rows.map((r) => r[0]!)), rows: rows as Row[] })));

export function rollCoins(dl: number, sets: number, dice: Dice): number {
  const list = coinTables.get(dl);
  if (!list) throw new Error(`No coin table for DL ${dl}`);
  let gp = 0;
  for (let i = 0; i < sets; i++)
    for (const t of list) {
      const r = t.rows[dice.weighted(t.odds)]!;
      gp += r[1] === 0 ? r[3] : dice.roll(r[1], r[2]) * r[3];
    }
  return gp;
}

export const RARITIES = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact"] as const;
export interface Item { id: number; name: string; rarity: number; /** gp value; 0 for scrolls and potions, which give no XP (Loot Tables v10). */ value: number }
export const ITEMS: Item[] = [];
interface Entry { item: Item | null; nextTable: number }
const prices = tables.prices as Record<string, number>;
const itemTables = RARITIES.map((rarity, r) => {
  const rows = (tables.items as unknown as Record<string, [string, number][]>)[rarity]!;
  const entries: Entry[] = rows.map(([name]) => {
    if (name.startsWith("Roll on")) return { item: null, nextTable: r + 1 };
    const letter = /^(.*) (Misc|Weapon|Armour) ([A-E])$/.exec(name);
    const value = letter ? prices[`${letter[1]} ${letter[3]}`] : 0;
    if (value === undefined) throw new Error(`No price for ${name}`);
    const item = { id: ITEMS.length, name, rarity: r, value };
    ITEMS.push(item);
    return { item, nextTable: -1 };
  });
  return { odds: cumulative(rows.map((x) => x[1])), entries };
});
const rarityRows = new Map<string, number[]>();
for (const [kind, rows] of Object.entries(tables.itemRarity))
  for (const [dl, row] of Object.entries(rows)) {
    // No artifacts below a certain row, whatever the sheet says (David). Their share goes to Legendary, the next rarity down.
    const [artifact, legendary] = [row.length - 1, row.length - 2];
    const share = Number(dl) < SETTINGS.artifactsFrom ? row[artifact]! : 0;
    rarityRows.set(`${kind}|${dl}`, cumulative(row.map((x, i) => (i === artifact ? x - share : i === legendary ? x + share : x))));
  }
const ROW_NAMES = ["Single monster", "Single-DL group", "Boss + minions", "Empty room with treasure"];

/** The line that sends the roll to the next table works once, and not into artifacts on low rows (David). Otherwise it is rolled again. */
function rollItem(rarity: number, dl: number, dice: Dice): Item {
  let climbed = false;
  for (;;) {
    const t = itemTables[rarity]!;
    const e = t.entries[dice.weighted(t.odds)]!;
    if (e.item) return e.item;
    if (climbed || (RARITIES[e.nextTable] === "Artifact" && dl < SETTINGS.artifactsFrom)) continue;
    rarity = e.nextTable;
    climbed = true;
  }
}

/** Items for a treasure row. row 0 to 2 are the fight kinds; 3 is an empty room, looked up by dungeon level. */
export function rollItems(row: number, dlOrLevel: number, dice: Dice, out: Item[]): void {
  const odds = rarityRows.get(`${ROW_NAMES[row]}|${dlOrLevel}`);
  if (!odds) throw new Error(`No item row for ${ROW_NAMES[row]} ${dlOrLevel}`);
  // Boss rows are rolled twice; there "roll twice" means 1d3 more rolls that cannot repeat it.
  // Other rows: "roll twice" means two more rolls of the row.
  let rolls = row === 2 ? 2 : 1;
  let noRepeat = 0;
  while (rolls > 0) {
    rolls--;
    const r = dice.weighted(odds);
    if (r > 0) {
      out.push(rollItem(r - 1, dlOrLevel, dice));
      if (noRepeat > 0) noRepeat--;
    } else if (row !== 2) rolls += 2;
    else if (noRepeat > 0) rolls++;
    else {
      const extra = dice.d(3);
      rolls += extra;
      noRepeat += extra;
    }
  }
}

/** Empty rooms use the coin table one below the dungeon level: DL 1/2 at level 1, DL 1 at level 2. */
export const emptyRoomDl = (level: number) => (level === 1 ? 0.5 : level - 1);
export const COIN_SETS = [tables.rollSets.single, tables.rollSets.group, tables.rollSets.boss, tables.rollSets.emptyTreasure];
