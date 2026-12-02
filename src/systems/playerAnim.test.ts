import { describe, expect, it } from 'vitest';
import { facingFor, playerAnim } from './playerAnim';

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
  });
});

describe('playerAnim', () => {
  const still = {
    moving: false,
    digging: false,
    signal: 0,
    side: 'right' as const,
  };

  it('stands in the view it faces; left is right mirrored', () => {
    expect(playerAnim({ ...still, facing: 'down' })).toEqual({
      tag: 'idle-down',
      flip: false,
    });
    expect(playerAnim({ ...still, facing: 'up' }).tag).toBe('idle-up');
    expect(playerAnim({ ...still, facing: 'left', side: 'left' })).toEqual({
      tag: 'idle-right',
      flip: true,
    });
  });

  it('walks side-on, towards the last side faced, even going up or down', () => {
    const moving = { ...still, moving: true };
    expect(playerAnim({ ...moving, facing: 'right' })).toEqual({
      tag: 'walk-right',
      flip: false,
    });
    expect(playerAnim({ ...moving, facing: 'up', side: 'left' })).toEqual({
      tag: 'walk-right',
      flip: true,
    });
  });

  it('sweeps side-on when standing over a signal', () => {
    expect(playerAnim({ ...still, signal: 0.5, facing: 'down' }).tag).toBe(
      'sweep-right',
    );
  });

  it('digs side-on while the dig is open, whatever else', () => {
    expect(
      playerAnim({
        moving: true,
        digging: true,
        signal: 1,
        facing: 'left',
        side: 'left',
      }),
    ).toEqual({ tag: 'dig-loop', flip: true });
  });

  it('holds up the find when the dig reveals it', () => {
    expect(
      playerAnim({ ...still, facing: 'right', digging: true, revealing: true }),
    ).toEqual({ tag: 'dig-hold', flip: false });
  });
});
