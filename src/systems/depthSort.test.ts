import { describe, expect, it } from 'vitest';
import {
  OVERHEAD_DEPTH,
  playerDepth,
  playerSpots,
  propDepth,
  seeThroughAlpha,
  spotsUnder,
} from './depthSort';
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

describe('see-through props', () => {
  // An umbrella whose picture spans x 0-100, y 400-500, base at 500.
  const umbrella = prop(500);
  const spotsAt = (x: number, y: number) => playerSpots({ x, y }, 68);

  it('tests spots from the knees to the head, above the feet', () => {
    const spots = spotsAt(50, 300);
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      expect(s.y).toBeLessThan(300);
      expect(s.y).toBeGreaterThan(300 - 68);
    }
  });

  it('finds the spots inside a prop the player stands behind', () => {
    expect(spotsUnder(umbrella, 480, spotsAt(50, 480)).length).toBeGreaterThan(
      0,
    );
  });

  it('ignores a prop the player stands in front of', () => {
    expect(spotsUnder(umbrella, 500, spotsAt(50, 500))).toEqual([]);
    expect(spotsUnder(umbrella, 540, spotsAt(50, 540))).toEqual([]);
  });

  it('ignores a prop that is behind the player but off to the side', () => {
    expect(spotsUnder(umbrella, 480, spotsAt(200, 480))).toEqual([]);
  });

  it('finds palm crowns over the player wherever the feet are', () => {
    const crown = { ...prop(0, true), y: 400 };
    expect(spotsUnder(crown, 9_000, spotsAt(50, 480)).length).toBeGreaterThan(
      0,
    );
  });

  it('fades palm crowns further than props on the ground', () => {
    expect(seeThroughAlpha(prop(0, true))).toBeLessThan(
      seeThroughAlpha(umbrella),
    );
  });
});
