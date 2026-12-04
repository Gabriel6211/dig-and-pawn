import { describe, expect, it } from 'vitest';
import female from '../../public/assets/sprites/char-player-female.json';
import male from '../../public/assets/sprites/char-player-male.json';
import { DIG_TAG, facingFor, playerAnim, type Facing } from './playerAnim';

describe('facingFor', () => {
  it('faces the direction walked, diagonals included', () => {
    expect(facingFor({ x: 0, y: 1 }, 'up')).toBe('down');
    expect(facingFor({ x: -1, y: 0 }, 'down')).toBe('left');
    expect(facingFor({ x: 0.7, y: -0.7 }, 'down')).toBe('up-right');
    expect(facingFor({ x: -0.7, y: 0.7 }, 'up')).toBe('down-left');
  });

  it('keeps facing when standing still', () => {
    expect(facingFor({ x: 0, y: 0 }, 'up-left')).toBe('up-left');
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
    expect(playerAnim({ ...still, facing: 'left' })).toEqual({
      tag: 'idle-right',
      flip: true,
    });
  });

  it('walks in the direction it faces', () => {
    expect(playerAnim({ ...still, moving: true, facing: 'up' })).toEqual({
      tag: 'walk-up',
      flip: false,
    });
    expect(playerAnim({ ...still, moving: true, facing: 'down-left' })).toEqual(
      { tag: 'walk-down-right', flip: true },
    );
  });

  it('sweeps when standing over a signal', () => {
    expect(playerAnim({ ...still, signal: 0.5, facing: 'up-left' })).toEqual({
      tag: 'sweep-up-right',
      flip: true,
    });
  });

  it('digs side-on while the dig is open, whatever else', () => {
    expect(
      playerAnim({
        moving: true,
        digging: true,
        signal: 1,
        facing: 'up',
        side: 'left',
      }),
    ).toEqual({ tag: 'dig-loop', flip: true });
  });

  it('holds up the find when the dig reveals it', () => {
    expect(
      playerAnim({ ...still, facing: 'right', digging: true, revealing: true }),
    ).toEqual({ tag: 'dig-hold', flip: false });
  });

  it.each([
    ['female', female],
    ['male', male],
  ])('only plays animations the %s sheet has', (_, sheet) => {
    const tags = sheet.meta.frameTags.map((tag) => tag.name);
    expect(tags).toContain(DIG_TAG);
    const facings: Facing[] = [
      'down',
      'down-right',
      'right',
      'up-right',
      'up',
      'up-left',
      'left',
      'down-left',
    ];
    for (const facing of facings) {
      for (const moving of [false, true]) {
        for (const signal of [0, 1]) {
          const { tag } = playerAnim({ ...still, facing, moving, signal });
          expect(tags).toContain(tag);
        }
      }
    }
  });
});
