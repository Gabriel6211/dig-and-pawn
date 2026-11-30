/**
 * The dig minigame (C4): a side view of the soil as a grid of tiles, with
 * the item hidden near the bottom. Pure: no Phaser, so everything here is
 * tested in dig.test.ts. DigScene only draws it and forwards clicks.
 *
 * Rows count down from the surface (row 0 is the top). Each tile holds how
 * many hits it still takes; 0 means dug out.
 */
import {
  DIG_BASE_ROWS,
  DIG_CM_PER_ROW,
  DIG_COLUMNS,
  DIG_ITEM_WIDTH,
  DIG_ROWS_PER_LAYER,
  PINPOINTER_RANGE_TILES,
  SHOVEL,
  TROWEL,
  type ToolStats,
} from '../data/balance';
import type { Rng } from './rng';
import type { GameState } from './state';

export type DigTool = 'shovel' | 'trowel';
export type DigTools = Record<DigTool, ToolStats>;

/** What a dig is made from: the target's depth, the location's ground, the item. */
export interface DigSetup {
  depthCm: number;
  groundHardness: number;
  fragility: number;
}

export type DigStatus = 'digging' | 'found' | 'broken' | 'abandoned';

export interface Tile {
  column: number;
  row: number;
}

export interface Dig {
  columns: number;
  rows: number;
  /** Hits left per tile, as hits[row][column]. 0 = dug out. */
  hits: number[][];
  /** The item's leftmost tile; it is `width` tiles wide and one tall. */
  item: { column: number; row: number; width: number };
  fragility: number;
  /** 100 = mint, 0 = broken. */
  condition: number;
  status: DigStatus;
}

/** What the run gets back when the dig closes. */
export interface DigResult {
  condition: number;
  abandoned: boolean;
}

/** What one swing did, so the scene can show it. */
export interface SwingOutcome {
  /** False when the swing wasn't allowed (tile not reachable, dig over). */
  ok: boolean;
  /** Condition the item lost (0 when the blade missed it). */
  damage: number;
}

/**
 * The dig tools' stats for this player. Upgrades (C9) will change them here
 * (e.g. `shovelAccuracy`), so scenes ask this function, not the constants.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used once C9 adds upgrades
export function digTools(_state: Readonly<GameState>): DigTools {
  return { shovel: { ...SHOVEL }, trowel: { ...TROWEL } };
}

/** How many rows of soil a target at this depth has. */
export function digRows(depthCm: number): number {
  return DIG_BASE_ROWS + Math.floor(Math.max(0, depthCm) / DIG_CM_PER_ROW);
}

/** How many hits a tile in this row takes: harder ground and deeper layers take more. */
export function tileHits(groundHardness: number, row: number): number {
  return groundHardness + Math.floor(row / DIG_ROWS_PER_LAYER);
}

/**
 * A fresh dig. The item sits in the bottom row or the one above it, at a
 * random column, so you don't know exactly where it is: the pinpointer helps.
 */
export function createDig(setup: DigSetup, rng: Rng): Dig {
  const rows = digRows(setup.depthCm);
  const columns = DIG_COLUMNS;
  const hits = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, () => tileHits(setup.groundHardness, row)),
  );
  return {
    columns,
    rows,
    hits,
    item: {
      column: rng.int(0, columns - DIG_ITEM_WIDTH),
      row: rows - 1 - rng.int(0, 1),
      width: DIG_ITEM_WIDTH,
    },
    fragility: setup.fragility,
    condition: 100,
    status: 'digging',
  };
}

function inGrid(dig: Dig, column: number, row: number): boolean {
  return column >= 0 && column < dig.columns && row >= 0 && row < dig.rows;
}

export function isCleared(dig: Dig, column: number, row: number): boolean {
  return inGrid(dig, column, row) && dig.hits[row][column] === 0;
}

export function isItemTile(dig: Dig, column: number, row: number): boolean {
  const { item } = dig;
  return (
    row === item.row &&
    column >= item.column &&
    column < item.column + item.width
  );
}

/** True when (column, row) or one of its four neighbours is dug out. */
function touchesOpenAir(dig: Dig, column: number, row: number): boolean {
  return (
    isCleared(dig, column, row) ||
    isCleared(dig, column, row - 1) ||
    isCleared(dig, column - 1, row) ||
    isCleared(dig, column + 1, row) ||
    isCleared(dig, column, row + 1)
  );
}

/**
 * You can only dig a tile you can reach: one in the top row, or next to a
 * tile already dug out. So you dig down from the surface.
 */
export function isExposed(dig: Dig, column: number, row: number): boolean {
  if (!inGrid(dig, column, row) || dig.hits[row][column] === 0) return false;
  return row === 0 || touchesOpenAir(dig, column, row);
}

/** An item tile shows once it, or a tile next to it, is dug out. */
export function isItemVisible(dig: Dig, column: number, row: number): boolean {
  return isItemTile(dig, column, row) && touchesOpenAir(dig, column, row);
}

/** The tiles a tool's blade covers when aimed at (column, row), clipped to the grid. */
export function bladeTiles(
  dig: Dig,
  tool: ToolStats,
  column: number,
  row: number,
): Tile[] {
  const left = column - Math.floor((tool.width - 1) / 2);
  const tiles: Tile[] = [];
  for (let r = row; r < row + tool.depth; r++) {
    for (let c = left; c < left + tool.width; c++) {
      if (inGrid(dig, c, r)) tiles.push({ column: c, row: r });
    }
  }
  return tiles;
}

/** Condition one swing of this tool takes off an item, if its blade touches it. */
export function itemDamage(tool: ToolStats, fragility: number): number {
  return Math.round(tool.itemDamage * (0.5 + fragility));
}

/** True when every item tile is dug out. */
export function isUncovered(dig: Dig): boolean {
  const { item } = dig;
  for (let c = item.column; c < item.column + item.width; c++) {
    if (dig.hits[item.row][c] > 0) return false;
  }
  return true;
}

/**
 * One swing of a tool aimed at an exposed tile. Every covered soil tile
 * takes `power` hits. If the blade covers the item at all, the item loses
 * condition (once per swing, however many item tiles it covers). The dig
 * ends when every item tile is dug out (found) or condition reaches 0
 * (broken).
 *
 * Changes `dig` in place and says what happened.
 */
export function swing(
  dig: Dig,
  tool: ToolStats,
  column: number,
  row: number,
): SwingOutcome {
  if (dig.status !== 'digging' || !isExposed(dig, column, row)) {
    return { ok: false, damage: 0 };
  }
  let touchesItem = false;
  for (const tile of bladeTiles(dig, tool, column, row)) {
    if (isItemTile(dig, tile.column, tile.row)) touchesItem = true;
    const left = dig.hits[tile.row][tile.column];
    dig.hits[tile.row][tile.column] = Math.max(0, left - tool.power);
  }

  const damage =
    touchesItem && tool.itemDamage > 0
      ? Math.min(dig.condition, itemDamage(tool, dig.fragility))
      : 0;
  dig.condition -= damage;

  if (dig.condition <= 0) {
    dig.status = 'broken';
  } else if (isUncovered(dig)) {
    dig.status = 'found';
  }
  return { ok: true, damage };
}

/**
 * The pinpointer: 1 on top of the item, falling in a straight line to 0 at
 * PINPOINTER_RANGE_TILES away (distance to the nearest item tile).
 */
export function pinpoint(dig: Dig, column: number, row: number): number {
  const { item } = dig;
  const nearestColumn = Math.min(
    Math.max(column, item.column),
    item.column + item.width - 1,
  );
  const distance = Math.hypot(column - nearestColumn, row - item.row);
  return Math.max(0, 1 - distance / PINPOINTER_RANGE_TILES);
}

/** Give up: nothing found. */
export function abandon(dig: Dig): void {
  if (dig.status === 'digging') dig.status = 'abandoned';
}

/**
 * The result handed back to the run. A dig closed before it finished
 * (abandoned, or the run's time ran out) counts as abandoned.
 */
export function digResult(dig: Dig): DigResult {
  const finished = dig.status === 'found' || dig.status === 'broken';
  return { condition: dig.condition, abandoned: !finished };
}
