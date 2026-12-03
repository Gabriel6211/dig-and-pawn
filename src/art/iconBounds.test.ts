import { describe, expect, it } from 'vitest';
import { drawnBounds, iconCentre } from './iconBounds';
import { ITEM_ICONS } from './itemIcons';

describe('drawnBounds', () => {
  it('finds the drawn part of an off-centre icon', () => {
    expect(drawnBounds(['....', '..oo', '..o.', '....'])).toEqual({
      left: 2,
      top: 1,
      right: 4,
      bottom: 3,
    });
  });
});

describe('iconCentre', () => {
  it.each(Object.entries(ITEM_ICONS))(
    '%s: the drawing reaches equally far each way',
    (sprite, map) => {
      const { x, y, gap } = iconCentre(sprite);
      const { left, top, right, bottom } = drawnBounds(map);
      expect(12 + x - left).toBe(right - (12 + x));
      expect(24 + y - top).toBe(bottom - (24 + y));
      expect(gap).toBe(24 - bottom);
    },
  );
});
