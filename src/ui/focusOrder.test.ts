import { describe, expect, it } from 'vitest';
import { moveFocus } from './focusOrder';

describe('moveFocus', () => {
  it('moves forward and backward by one', () => {
    expect(moveFocus(0, 3, 1)).toBe(1);
    expect(moveFocus(2, 3, -1)).toBe(1);
  });

  it('wraps around at both ends', () => {
    expect(moveFocus(2, 3, 1)).toBe(0);
    expect(moveFocus(0, 3, -1)).toBe(2);
  });

  it('starts at the first button going forward, the last going backward', () => {
    expect(moveFocus(-1, 3, 1)).toBe(0);
    expect(moveFocus(-1, 3, -1)).toBe(2);
  });

  it('recovers from an index that is out of range', () => {
    expect(moveFocus(7, 3, 1)).toBe(0);
  });

  it('stays on the only button', () => {
    expect(moveFocus(0, 1, 1)).toBe(0);
    expect(moveFocus(0, 1, -1)).toBe(0);
  });

  it('returns -1 when there are no buttons', () => {
    expect(moveFocus(-1, 0, 1)).toBe(-1);
    expect(moveFocus(0, 0, -1)).toBe(-1);
  });
});
