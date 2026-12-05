import { describe, expect, it } from 'vitest';
import { OVERHEAD_DEPTH, playerDepth, propDepth } from './depthSort';
import type { MapProp } from './tiledMap';

const prop = (baseY: number, overhead = false): MapProp => ({
  frame: 'umbrella-0',
  x: 0,
  y: baseY - 100,
  width: 100,
  height: 100,
  baseY,
  overhead,
});

describe('depth sorting', () => {
  it('hides the player behind a prop while its feet are above the base', () => {
    expect(propDepth(prop(500))).toBeGreaterThan(playerDepth(499));
  });

  it('draws the player in front once its feet reach the base', () => {
    expect(playerDepth(500)).toBeGreaterThan(propDepth(prop(500)));
    expect(playerDepth(501)).toBeGreaterThan(propDepth(prop(500)));
  });

  it('keeps overhead props (palm crowns) above the player anywhere', () => {
    const crown = prop(0, true);
    expect(propDepth(crown)).toBe(OVERHEAD_DEPTH);
    expect(propDepth(crown)).toBeGreaterThan(playerDepth(100_000));
  });
});
