import { describe, expect, it } from 'vitest';
import { HOLD_MS, peekTap, swipeRow, touchDragKind } from './gestures';

describe('peekTap', () => {
  it('shows on the first tap and confirms on the second', () => {
    expect(peekTap(null, 3)).toBe('show');
    expect(peekTap(3, 3)).toBe('confirm');
  });

  it('shows another thing instead of confirming', () => {
    expect(peekTap(3, 4)).toBe('show');
  });
});

describe('touchDragKind', () => {
  it('picks the item up after a hold, otherwise scrolls', () => {
    expect(touchDragKind(HOLD_MS)).toBe('item');
    expect(touchDragKind(HOLD_MS - 1)).toBe('scroll');
    expect(touchDragKind(0)).toBe('scroll');
  });
});

describe('swipeRow', () => {
  it('shows later rows when the finger moves up', () => {
    expect(swipeRow(0, -40, 40, 5)).toBe(1);
    expect(swipeRow(2, 85, 40, 5)).toBe(0);
  });

  it('moves a row only past half a row', () => {
    expect(swipeRow(1, -19, 40, 5)).toBe(1);
    expect(swipeRow(1, -21, 40, 5)).toBe(2);
  });

  it('stays within the rows', () => {
    expect(swipeRow(0, 200, 40, 5)).toBe(0);
    expect(swipeRow(4, -400, 40, 5)).toBe(5);
  });
});
