import { describe, expect, it } from 'vitest';
import { CLEAR, PALETTE } from './palette';
import { buildPlayerAnims, EDGE_COLOURS, PLAYER_FRAME } from './player';
import { mirror, PartCanvas, run } from './pixelCanvas';

const anims = buildPlayerAnims();
const frames = Object.entries(anims).flatMap(([tag, anim]) =>
  anim.frames.map((map, i) => ({ name: `${tag} ${i}`, map })),
);

describe('player animations', () => {
  it('has idle, walk and sweep in all four directions, and dig both ways', () => {
    const expected = ['idle', 'walk', 'sweep'].flatMap((action) =>
      ['down', 'up', 'left', 'right'].map((f) => `${action}-${f}`),
    );
    expect(Object.keys(anims).sort()).toEqual(
      [...expected, 'dig-left', 'dig-right'].sort(),
    );
  });

  it('uses 4-6 frames per animation (docs/ART.md)', () => {
    for (const anim of Object.values(anims)) {
      expect(anim.frames.length).toBeGreaterThanOrEqual(4);
      expect(anim.frames.length).toBeLessThanOrEqual(6);
      expect(anim.fps).toBeGreaterThan(0);
    }
  });

  it.each(frames)(
    '$name is 128x128 and uses palette colours only',
    ({ map }) => {
      expect(map).toHaveLength(PLAYER_FRAME);
      for (const row of map) {
        expect(row).toHaveLength(PLAYER_FRAME);
        for (const ch of row) {
          expect(ch === CLEAR || ch in PALETTE, `"${ch}"`).toBe(true);
        }
      }
    },
  );

  // Edges are each part's own darkest colour (docs/ART.md), never a black
  // outline: every pixel next to transparency must be one of those.
  it.each(frames)('$name has a closed edge in darker tones', ({ map }) => {
    expect(map.join('')).not.toContain('o');
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[y].length; x++) {
        const ch = map[y][x];
        if (ch === CLEAR || EDGE_COLOURS.has(ch)) continue;
        for (const [nx, ny] of [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ]) {
          const next = map[ny]?.[nx];
          expect(
            next,
            `colour at ${x},${y} touches the frame edge`,
          ).toBeDefined();
          expect(next, `colour at ${x},${y} touches transparency`).not.toBe(
            CLEAR,
          );
        }
      }
    }
  });

  // Standing still, the feet are on the bottom row (the sprite's origin).
  // Mid-step the planted foot may be the far one, a few pixels higher.
  it.each(frames)('$name keeps its feet at the bottom', ({ name, map }) => {
    const empty = CLEAR.repeat(PLAYER_FRAME);
    const lowest = map.findLastIndex((row) => row !== empty);
    const slack = name.startsWith('idle') ? 0 : 4;
    expect(lowest).toBeGreaterThanOrEqual(PLAYER_FRAME - 1 - slack);
  });

  it('mirrors right into left', () => {
    expect(anims['walk-left'].frames[1]).toEqual(
      mirror(anims['walk-right'].frames[1]),
    );
  });
});

describe('PartCanvas', () => {
  const RED = { ramp: 'REk' };

  it('edges a part in its darkest colour and lights the middle', () => {
    const map = new PartCanvas(12, 12).fill(RED, run(1, 10, 1, 10)).finish();
    expect(map[1][5]).toBe('R');
    expect(map[10][5]).toBe('R');
    expect(map[5][5]).not.toBe('R');
  });

  it('is lighter at the top-left than the bottom-right', () => {
    const map = new PartCanvas(20, 20).fill(RED, run(1, 18, 1, 18)).finish();
    expect('REk'.indexOf(map[3][3])).toBeGreaterThan(
      'REk'.indexOf(map[16][16]),
    );
  });

  it('separates two touching parts with their dark edges', () => {
    const map = new PartCanvas(10, 5)
      .fill(RED, run(0, 4, 0, 4))
      .fill({ ramp: '1234' }, run(0, 4, 5, 9))
      .finish();
    expect(map[2][4]).toBe('R');
    expect(map[2][5]).toBe('1');
  });

  it('draws details only on parts', () => {
    const map = new PartCanvas(6, 3)
      .fill(RED, run(0, 2, 0, 2))
      .detail('e', [[1, 0, 5]])
      .finish();
    expect(map[1]).toBe('eee...');
  });
});
