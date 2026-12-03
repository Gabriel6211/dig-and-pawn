import { describe, expect, it } from 'vitest';
import { stampSize } from './stamp';

describe('stamps', () => {
  it('measures the word and its box', () => {
    // 6 letters of 6 + 5 gaps + 2 x 4 padding; 7 + 2 x 3.
    expect(stampSize('PAUSED')).toEqual({ width: 49, height: 13 });
  });
});
