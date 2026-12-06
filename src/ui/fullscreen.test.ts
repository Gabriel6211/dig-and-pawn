import { describe, expect, it } from 'vitest';
import { shouldAutoFullscreen } from './fullscreen';

const phone = {
  touchDevice: true,
  fullscreenEnabled: true,
  alreadyFullscreen: false,
  turnedOffInSettings: false,
};

describe('shouldAutoFullscreen', () => {
  it('asks on a tap on a phone that is not fullscreen yet', () => {
    expect(shouldAutoFullscreen(phone)).toBe(true);
  });

  it('leaves desktops alone', () => {
    expect(shouldAutoFullscreen({ ...phone, touchDevice: false })).toBe(false);
  });

  it('skips browsers without page fullscreen (iPhone Safari)', () => {
    expect(shouldAutoFullscreen({ ...phone, fullscreenEnabled: false })).toBe(
      false,
    );
  });

  it('does nothing when already fullscreen', () => {
    expect(shouldAutoFullscreen({ ...phone, alreadyFullscreen: true })).toBe(
      false,
    );
  });

  it('respects turning it off in Settings', () => {
    expect(shouldAutoFullscreen({ ...phone, turnedOffInSettings: true })).toBe(
      false,
    );
  });
});
