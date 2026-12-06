import { describe, expect, it } from 'vitest';
import { knobOffset, SLOW_SPEED, stickDirection, thumbSize } from './joystick';

const R = 100;

describe('stickDirection', () => {
  it('does not walk while the thumb rests near the centre', () => {
    expect(stickDirection(0, 0, R)).toEqual({ x: 0, y: 0 });
    expect(stickDirection(15, -10, R)).toEqual({ x: 0, y: 0 });
  });

  it('walks slowly for a small push and fast for a big one', () => {
    expect(stickDirection(40, 0, R)).toEqual({ x: SLOW_SPEED, y: 0 });
    expect(stickDirection(90, 0, R)).toEqual({ x: 1, y: 0 });
    expect(stickDirection(300, 0, R)).toEqual({ x: 1, y: 0 });
  });

  it('snaps to the nearest of 8 directions', () => {
    expect(stickDirection(0, -90, R)).toEqual({ x: 0, y: -1 });
    expect(stickDirection(-90, 10, R)).toEqual({ x: -1, y: 0 });
    expect(stickDirection(10, 90, R)).toEqual({ x: 0, y: 1 });
    const d = stickDirection(70, -60, R);
    expect(d.x).toBeCloseTo(Math.SQRT1_2);
    expect(d.y).toBeCloseTo(-Math.SQRT1_2);
  });

  it('keeps diagonals as fast as straight lines, like the keyboard', () => {
    const d = stickDirection(-80, 80, R);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
  });

  it('gives plain zeros on straight lines, never -0', () => {
    expect(Object.is(stickDirection(0, 90, R).x, 0)).toBe(true);
    expect(Object.is(stickDirection(-90, 0, R).y, 0)).toBe(true);
  });

  it('does not walk with no ring', () => {
    expect(stickDirection(50, 0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('knobOffset', () => {
  it('follows the thumb inside the ring', () => {
    expect(knobOffset(30, -40, R)).toEqual({ x: 30, y: -40 });
  });

  it('stays on the ring when the thumb goes past it', () => {
    const k = knobOffset(300, 400, R);
    expect(k.x).toBeCloseTo(60);
    expect(k.y).toBeCloseTo(80);
  });
});

describe('thumbSize', () => {
  it('turns CSS pixels into game pixels', () => {
    expect(thumbSize(64, 2 / 3)).toBe(96);
    expect(thumbSize(64, 2)).toBe(32);
  });

  it('falls back to the CSS size for a bad zoom', () => {
    expect(thumbSize(64, 0)).toBe(64);
  });
});
