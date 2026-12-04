import { describe, expect, it } from 'vitest';
import { TEXT_HEIGHT } from './pixelFont';
import { TAG_BAR_WIDTH, TAG_CLEAR, TAG_GAP, tagBox } from './signalTagLayout';

const head = { x: 500, top: 300, bottom: 372 };

describe('tagBox', () => {
  it('sits centred over the head', () => {
    const box = tagBox(head, 0, 64);
    expect(box.below).toBe(false);
    expect(box.y + box.height).toBe(head.top - TAG_CLEAR);
    expect(box.x + box.width / 2).toBeCloseTo(head.x, 0);
  });

  it('is tall enough for a line of text', () => {
    expect(tagBox(head, 0, 64).height).toBeGreaterThan(TEXT_HEIGHT);
  });

  it('grows by the text and a gap when there is text', () => {
    const bare = tagBox(head, 0, 64);
    const withText = tagBox(head, 30, 64);
    expect(withText.width - bare.width).toBe(30 + TAG_GAP);
    expect(bare.width).toBeGreaterThan(TAG_BAR_WIDTH);
  });

  it('drops under the feet when the top band is in the way', () => {
    const nearTop = { x: 500, top: 70, bottom: 142 };
    const box = tagBox(nearTop, 0, 64);
    expect(box.below).toBe(true);
    expect(box.y).toBe(nearTop.bottom + TAG_CLEAR);
  });

  it('starts on whole pixels', () => {
    const box = tagBox({ x: 500.5, top: 300, bottom: 372 }, 17, 64);
    expect(Number.isInteger(box.x)).toBe(true);
    expect(Number.isInteger(box.y)).toBe(true);
  });
});
