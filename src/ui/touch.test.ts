import { describe, expect, it } from 'vitest';
import { decideTouch, needsRotate } from './touch';

describe('decideTouch', () => {
  it('follows the last press', () => {
    expect(decideTouch('touch', false)).toBe(true);
    expect(decideTouch('mouse', true)).toBe(false);
    expect(decideTouch('pen', true)).toBe(false);
  });

  it('stops counting as touch once a key is pressed', () => {
    expect(decideTouch('keyboard', true)).toBe(false);
  });

  it('guesses from the device before any press', () => {
    expect(decideTouch(null, true)).toBe(true);
    expect(decideTouch(null, false)).toBe(false);
  });
});

describe('needsRotate', () => {
  it('asks only on a touch device held upright', () => {
    expect(needsRotate(393, 660, true)).toBe(true);
    expect(needsRotate(734, 343, true)).toBe(false);
    expect(needsRotate(500, 900, false)).toBe(false); // tall desktop window
  });

  it("doesn't ask for a square screen", () => {
    expect(needsRotate(600, 600, true)).toBe(false);
  });
});
