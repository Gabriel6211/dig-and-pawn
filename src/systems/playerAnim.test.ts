import { describe, expect, it } from 'vitest';
import { facingFor, playerAnimTag } from './playerAnim';

describe('facingFor', () => {
  it('faces the way he walks sideways', () => {
    expect(facingFor({ x: -1, y: 0 }, 'right')).toBe('left');
    expect(facingFor({ x: 1, y: 0 }, 'left')).toBe('right');
  });

  it('turns sideways on a diagonal', () => {
    expect(facingFor({ x: -1, y: 1 }, 'right')).toBe('left');
    expect(facingFor({ x: 1, y: -1 }, 'left')).toBe('right');
  });

  it('keeps facing when walking straight up or down, or standing', () => {
    expect(facingFor({ x: 0, y: -1 }, 'left')).toBe('left');
    expect(facingFor({ x: 0, y: 1 }, 'right')).toBe('right');
    expect(facingFor({ x: 0, y: 0 }, 'left')).toBe('left');
  });
});

describe('playerAnimTag', () => {
  const base = { moving: false, digging: false };

  it('idles when standing with no signal', () => {
    expect(playerAnimTag({ ...base, signal: 0 })).toBe('idle');
  });

  it('sweeps when standing over a signal', () => {
    expect(playerAnimTag({ ...base, signal: 0.4 })).toBe('sweep');
  });

  it('walks when moving, signal or not', () => {
    expect(playerAnimTag({ ...base, moving: true, signal: 0.4 })).toBe('walk');
  });

  it('digs while the dig is open, whatever else is going on', () => {
    expect(playerAnimTag({ moving: true, digging: true, signal: 1 })).toBe(
      'dig',
    );
  });
});
