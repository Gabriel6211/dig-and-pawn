import { describe, expect, it } from 'vitest';
import {
  channelVolume,
  clampVolume,
  DEFAULT_MUSIC_VOLUME,
  DEFAULT_SFX_VOLUME,
  stepVolume,
  volumeLabel,
} from './audioSettings';
import { createNewGame } from './state';

describe('audio settings', () => {
  it('a new game starts with the default volumes, not muted', () => {
    const { settings } = createNewGame();
    expect(settings.muted).toBe(false);
    expect(settings.musicVolume).toBe(DEFAULT_MUSIC_VOLUME);
    expect(settings.sfxVolume).toBe(DEFAULT_SFX_VOLUME);
  });

  it('steps by 0.1 without floating-point drift', () => {
    let volume = 0;
    for (let i = 0; i < 3; i++) volume = stepVolume(volume, 1);
    expect(volume).toBe(0.3);
    expect(stepVolume(0.3, -1)).toBe(0.2);
  });

  it('never goes below 0 or above 1', () => {
    expect(stepVolume(0, -1)).toBe(0);
    expect(stepVolume(1, 1)).toBe(1);
    expect(clampVolume(7)).toBe(1);
    expect(clampVolume(-2)).toBe(0);
    expect(clampVolume(Number.NaN)).toBe(0);
  });

  it('snaps an odd value to the nearest step', () => {
    expect(clampVolume(0.46)).toBe(0.5);
    expect(clampVolume(0.44)).toBe(0.4);
  });

  it('a muted channel plays at 0 but keeps its level', () => {
    const settings = {
      ...createNewGame().settings,
      musicVolume: 0.3,
      sfxVolume: 0.9,
    };
    expect(channelVolume(settings, 'music')).toBe(0.3);
    expect(channelVolume(settings, 'sfx')).toBe(0.9);
    const muted = { ...settings, muted: true };
    expect(channelVolume(muted, 'music')).toBe(0);
    expect(channelVolume(muted, 'sfx')).toBe(0);
    expect(muted.musicVolume).toBe(0.3);
  });

  it('labels volumes as percentages', () => {
    expect(volumeLabel(0)).toBe('0%');
    expect(volumeLabel(0.5)).toBe('50%');
    expect(volumeLabel(1)).toBe('100%');
  });
});
