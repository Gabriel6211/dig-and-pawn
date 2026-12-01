import { describe, expect, it } from 'vitest';
import { iconScale, uiArtScale } from './uiKit';

describe('uiArtScale', () => {
  it('is 1 in the 960x540 design and grows in whole steps', () => {
    expect(uiArtScale(1)).toBe(1);
    expect(uiArtScale(1.44)).toBe(1);
    expect(uiArtScale(1.5)).toBe(2);
    expect(uiArtScale(2)).toBe(2);
  });
});

describe('iconScale', () => {
  it('matches the font: 2x in the design, then whole steps', () => {
    expect(iconScale(1)).toBe(2);
    expect(iconScale(1.5)).toBe(3);
    expect(iconScale(2)).toBe(4);
  });
});
