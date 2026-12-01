import { describe, expect, it } from 'vitest';
import { cursorScale } from './cursor';

// The cursor art is 12 px tall.
describe('cursorScale', () => {
  it("matches the game's physical pixel size", () => {
    expect(cursorScale(2, 1, 12)).toBe(2); // 24 CSS px tall
    expect(cursorScale(1, 2, 12)).toBe(2); // Retina at 2 physical px
  });

  it('shrinks by whole steps to stay at most 32 CSS px tall', () => {
    expect(cursorScale(4, 1, 12)).toBe(2); // 4 would be 48 px
    expect(cursorScale(2, 2, 12)).toBe(4); // 4 physical = 24 CSS px
    expect(cursorScale(4, 2, 12)).toBe(5); // 5 / 2 * 12 = 30 CSS px
  });

  it('never goes below 1', () => {
    expect(cursorScale(0.5, 1, 12)).toBe(1);
    expect(cursorScale(1, 0, 100)).toBe(1);
  });
});
