import { describe, expect, it } from 'vitest';
import { facingFor, playerAnimTag } from './playerAnim';

describe('facingFor', () => {
  it('faces the direction walked', () => {
    expect(facingFor({ x: 0, y: 1 }, 'up')).toBe('down');
    expect(facingFor({ x: 0, y: -1 }, 'down')).toBe('up');
    expect(facingFor({ x: -1, y: 0 }, 'down')).toBe('left');
    expect(facingFor({ x: 1, y: 0 }, 'left')).toBe('right');
  });

  it('keeps facing when standing still', () => {
    expect(facingFor({ x: 0, y: 0 }, 'left')).toBe('left');
  });

  it('keeps facing on a diagonal that includes it', () => {
    expect(facingFor({ x: 1, y: 1 }, 'down')).toBe('down');
    expect(facingFor({ x: 1, y: 1 }, 'right')).toBe('right');
  });

  it('turns sideways on a diagonal that does not include the facing', () => {
    expect(facingFor({ x: -1, y: 1 }, 'up')).toBe('left');
    expect(facingFor({ x: 1, y: -1 }, 'left')).toBe('right');
  });
});

describe('playerAnimTag', () => {
  const base = { facing: 'up' as const, moving: false, digging: false };

  it('idles when standing with no signal', () => {
    expect(playerAnimTag({ ...base, signal: 0 })).toBe('idle-up');
  });

  it('sweeps when standing over a signal', () => {
    expect(playerAnimTag({ ...base, signal: 0.4 })).toBe('sweep-up');
  });

  it('walks when moving, signal or not', () => {
    expect(playerAnimTag({ ...base, moving: true, signal: 0.4 })).toBe(
      'walk-up',
    );
  });

  it('digs sideways, to the left only when facing left', () => {
    const digging = { ...base, digging: true, moving: true, signal: 1 };
    expect(playerAnimTag(digging)).toBe('dig-right');
    expect(playerAnimTag({ ...digging, facing: 'left' })).toBe('dig-left');
    expect(playerAnimTag({ ...digging, facing: 'right' })).toBe('dig-right');
  });
});
