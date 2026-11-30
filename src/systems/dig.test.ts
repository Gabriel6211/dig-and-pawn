import { describe, expect, it } from 'vitest';
import {
  DIG_COLUMNS,
  PINPOINTER_RANGE_TILES,
  SHOVEL,
  TROWEL,
  type ToolStats,
} from '../data/balance';
import {
  abandon,
  bladeTiles,
  createDig,
  digResult,
  digRows,
  digTools,
  isExposed,
  isItemVisible,
  itemDamage,
  pinpoint,
  swing,
  tileHits,
  type Dig,
} from './dig';
import { createRng } from './rng';
import { createNewGame } from './state';

const setup = { depthCm: 30, groundHardness: 1, fragility: 0.5 };

/** A dig with the item placed by hand, for exact tests. */
function digWithItem(column: number, row: number, depthCm = 30): Dig {
  const dig = createDig({ ...setup, depthCm }, createRng(1));
  dig.item = { column, row, width: 2 };
  return dig;
}

describe('grid', () => {
  it('gets more rows with depth', () => {
    expect(digRows(2)).toBe(4);
    expect(digRows(30)).toBe(7);
    expect(digRows(60)).toBe(10);
  });

  it('takes more hits in harder ground and deeper layers', () => {
    expect(tileHits(1, 0)).toBe(1);
    expect(tileHits(1, 3)).toBe(1);
    expect(tileHits(1, 4)).toBe(2);
    expect(tileHits(1, 8)).toBe(3);
    expect(tileHits(2, 0)).toBe(2);
  });

  it('hides the item in one of the two bottom rows, inside the grid', () => {
    for (let seed = 0; seed < 200; seed++) {
      const dig = createDig(setup, createRng(seed));
      expect(dig.item.row).toBeGreaterThanOrEqual(dig.rows - 2);
      expect(dig.item.row).toBeLessThan(dig.rows);
      expect(dig.item.column).toBeGreaterThanOrEqual(0);
      expect(dig.item.column + dig.item.width).toBeLessThanOrEqual(DIG_COLUMNS);
    }
  });

  it('is the same for the same seed', () => {
    expect(createDig(setup, createRng(7))).toEqual(
      createDig(setup, createRng(7)),
    );
  });
});

describe('reaching tiles', () => {
  it('only lets you dig the top row at first', () => {
    const dig = digWithItem(5, 6);
    expect(isExposed(dig, 0, 0)).toBe(true);
    expect(isExposed(dig, 0, 1)).toBe(false);
    expect(swing(dig, TROWEL, 0, 1).ok).toBe(false);
  });

  it('opens the tiles next to a dug-out tile', () => {
    const dig = digWithItem(5, 6);
    swing(dig, TROWEL, 3, 0);
    expect(isExposed(dig, 3, 0)).toBe(false); // already dug
    expect(isExposed(dig, 3, 1)).toBe(true);
    expect(isExposed(dig, 2, 1)).toBe(false);
  });

  it('shows an item tile only once it or a neighbour is dug out', () => {
    const dig = digWithItem(5, 3, 2); // 4 rows, item in the bottom row
    expect(isItemVisible(dig, 5, 3)).toBe(false);
    swing(dig, TROWEL, 5, 0);
    swing(dig, TROWEL, 5, 1);
    expect(isItemVisible(dig, 5, 3)).toBe(false);
    swing(dig, TROWEL, 5, 2);
    expect(isItemVisible(dig, 5, 3)).toBe(true);
    expect(isItemVisible(dig, 6, 3)).toBe(false);
  });
});

describe('tools', () => {
  it('shovel covers 3x2 centred on the aimed tile, trowel one tile', () => {
    const dig = digWithItem(5, 6);
    expect(bladeTiles(dig, SHOVEL, 4, 0)).toHaveLength(6);
    expect(bladeTiles(dig, SHOVEL, 0, 0)).toHaveLength(4); // clipped at the edge
    expect(bladeTiles(dig, TROWEL, 4, 0)).toEqual([{ column: 4, row: 0 }]);
  });

  it('a shovel swing clears a whole block of soft soil', () => {
    const dig = digWithItem(9, 6);
    expect(swing(dig, SHOVEL, 2, 0)).toEqual({ ok: true, damage: 0 });
    for (const column of [1, 2, 3]) {
      expect(dig.hits[0][column]).toBe(0);
      expect(dig.hits[1][column]).toBe(0);
    }
    expect(dig.hits[0][0]).toBe(1);
  });

  it('comes from digTools so upgrades can change it', () => {
    expect(digTools(createNewGame())).toEqual({
      shovel: SHOVEL,
      trowel: TROWEL,
    });
  });
});

describe('damage', () => {
  it('scales with fragility', () => {
    expect(itemDamage(SHOVEL, 0.1)).toBe(24);
    expect(itemDamage(SHOVEL, 0.5)).toBe(40);
    expect(itemDamage(SHOVEL, 0.9)).toBe(56);
    expect(itemDamage(TROWEL, 0.9)).toBe(0);
  });

  it('the shovel damages the item when its blade covers it', () => {
    const dig = digWithItem(5, 1, 2); // item in row 1, just under the top
    const outcome = swing(dig, SHOVEL, 4, 0); // blade covers rows 0-1, columns 3-5
    expect(outcome.damage).toBe(40);
    expect(dig.condition).toBe(60);
  });

  it('the trowel never damages the item', () => {
    const dig = digWithItem(5, 1, 2);
    swing(dig, TROWEL, 5, 0);
    expect(swing(dig, TROWEL, 5, 1).damage).toBe(0);
    expect(dig.condition).toBe(100);
  });

  it('breaks the item at 0 condition and stops the dig', () => {
    const dig = createDig(
      { depthCm: 60, groundHardness: 3, fragility: 1 },
      createRng(3),
    );
    dig.item = { column: 5, row: 1, width: 2 };
    swing(dig, SHOVEL, 5, 0); // 60 damage each
    expect(dig.status).toBe('digging');
    swing(dig, SHOVEL, 5, 0);
    expect(dig.condition).toBe(0);
    expect(dig.status).toBe('broken');
    expect(swing(dig, TROWEL, 0, 0).ok).toBe(false);
    expect(digResult(dig)).toEqual({ condition: 0, abandoned: false });
  });
});

describe('finishing', () => {
  it('is found when every item tile is dug out', () => {
    const dig = digWithItem(5, 1, 2);
    swing(dig, TROWEL, 5, 0);
    swing(dig, TROWEL, 5, 1);
    expect(dig.status).toBe('digging');
    swing(dig, TROWEL, 6, 1);
    expect(dig.status).toBe('found');
    expect(digResult(dig)).toEqual({ condition: 100, abandoned: false });
  });

  it('can be abandoned', () => {
    const dig = digWithItem(5, 6);
    swing(dig, SHOVEL, 5, 0);
    abandon(dig);
    expect(dig.status).toBe('abandoned');
    expect(swing(dig, TROWEL, 0, 0).ok).toBe(false);
    expect(digResult(dig).abandoned).toBe(true);
  });

  it('counts a dig closed before it finished as abandoned', () => {
    expect(digResult(digWithItem(5, 6)).abandoned).toBe(true);
  });
});

describe('pinpointer', () => {
  it('is strongest on the item and fades with distance', () => {
    const dig = digWithItem(5, 6);
    expect(pinpoint(dig, 5, 6)).toBe(1);
    expect(pinpoint(dig, 6, 6)).toBe(1);
    expect(pinpoint(dig, 5, 4)).toBeCloseTo(1 - 2 / PINPOINTER_RANGE_TILES);
    expect(pinpoint(dig, 5, 4)).toBeGreaterThan(pinpoint(dig, 5, 3));
    expect(pinpoint(dig, 0, 0)).toBe(0);
  });
});

// --- Timing ----------------------------------------------------------------
//
// "A dig takes roughly 5-15 seconds": simulate two players over many digs.
// Each swing costs the tool's swing time plus REACTION_MS to aim the next
// click; the careful player also spends SEARCH_MS sweeping the pinpointer
// to find the item first.

const REACTION_MS = 250;
const SEARCH_MS = 1500;

function swingTime(tool: ToolStats): number {
  return tool.swingMs + REACTION_MS;
}

/** The topmost soil tile left in a column, or -1 when it's all dug. */
function topSoil(dig: Dig, column: number): number {
  for (let row = 0; row < dig.rows; row++) {
    if (dig.hits[row][column] > 0) return row;
  }
  return -1;
}

/** Shovels a shaft above the item while the blade can't reach it, then trowels. */
function digCarefully(dig: Dig): number {
  let ms = SEARCH_MS;
  const { item } = dig;
  for (let guard = 0; dig.status === 'digging' && guard < 500; guard++) {
    const top = topSoil(dig, item.column);
    if (top >= 0 && top + SHOVEL.depth - 1 < item.row) {
      swing(dig, SHOVEL, item.column, top);
      ms += swingTime(SHOVEL);
      continue;
    }
    // Trowel the first reachable soil tile above or on the item.
    let done = false;
    for (let row = 0; row <= item.row && !done; row++) {
      for (let c = item.column; c < item.column + item.width && !done; c++) {
        if (dig.hits[row][c] > 0 && isExposed(dig, c, row)) {
          swing(dig, TROWEL, c, row);
          ms += swingTime(TROWEL);
          done = true;
        }
      }
    }
    if (!done) throw new Error('careful player is stuck');
  }
  return ms;
}

/** Shovels straight down onto the item until it's out (or broken). */
function digRecklessly(dig: Dig): number {
  let ms = 0;
  const { item } = dig;
  for (let guard = 0; dig.status === 'digging' && guard < 500; guard++) {
    const column =
      topSoil(dig, item.column) >= 0 ? item.column : item.column + 1;
    swing(dig, SHOVEL, column, topSoil(dig, column));
    ms += swingTime(SHOVEL);
  }
  return ms;
}

function averageOver(
  depthCm: number,
  fragility: number,
  play: (dig: Dig) => number,
): { seconds: number; condition: number } {
  let ms = 0;
  let condition = 0;
  const n = 200;
  for (let seed = 0; seed < n; seed++) {
    const dig = createDig(
      { depthCm, groundHardness: 1, fragility },
      createRng(seed),
    );
    ms += play(dig);
    condition += dig.condition;
  }
  return { seconds: ms / n / 1000, condition: condition / n };
}

describe('timing (simulated players)', () => {
  it('a careful dig at the starting detector depths takes 5-15 s and keeps the item mint', () => {
    for (const depthCm of [10, 20, 30]) {
      const careful = averageOver(depthCm, 0.5, digCarefully);
      console.info(`careful ${depthCm} cm: ${careful.seconds.toFixed(1)} s`);
      expect(careful.seconds).toBeGreaterThanOrEqual(5);
      expect(careful.seconds).toBeLessThanOrEqual(15);
      expect(careful.condition).toBe(100);
    }
  });

  it('even the deepest careful dig stays under 15 s', () => {
    const deep = averageOver(60, 0.5, digCarefully);
    console.info(`careful 60 cm: ${deep.seconds.toFixed(1)} s`);
    expect(deep.seconds).toBeLessThanOrEqual(15);
  });

  it('a shallow dig is quick but not instant', () => {
    const shallow = averageOver(2, 0.5, digCarefully);
    console.info(`careful 2 cm: ${shallow.seconds.toFixed(1)} s`);
    expect(shallow.seconds).toBeGreaterThanOrEqual(3);
  });

  it('shovelling straight down is faster but visibly damages the item', () => {
    const careful = averageOver(30, 0.1, digCarefully);
    const reckless = averageOver(30, 0.1, digRecklessly);
    console.info(
      `reckless 30 cm: ${reckless.seconds.toFixed(1)} s, condition ${reckless.condition.toFixed(0)}`,
    );
    expect(reckless.seconds).toBeLessThan(careful.seconds);
    expect(reckless.condition).toBeLessThanOrEqual(70);
  });

  it('shovelling a fragile item often breaks it', () => {
    let broken = 0;
    for (let seed = 0; seed < 200; seed++) {
      const dig = createDig(
        { depthCm: 30, groundHardness: 1, fragility: 0.9 },
        createRng(seed),
      );
      digRecklessly(dig);
      if (dig.status === 'broken') broken++;
    }
    expect(broken).toBeGreaterThan(50);
  });
});
