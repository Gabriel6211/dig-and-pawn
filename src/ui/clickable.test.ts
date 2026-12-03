import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} })); // Phaser needs a browser

const { wantsHand } = await import('./clickable');

const yes = () => true;
const no = () => false;

describe('wantsHand', () => {
  it('is the arrow over nothing', () => {
    expect(wantsHand([])).toBe(false);
    expect(wantsHand([{}, {}])).toBe(false);
  });

  it('follows the object under the mouse', () => {
    expect(wantsHand([{ object: yes }])).toBe(true);
    expect(wantsHand([{ object: no }])).toBe(false); // disabled
    expect(wantsHand([{ object: null }])).toBe(false); // a backdrop
  });

  it('lets the top object hide what is below it', () => {
    expect(wantsHand([{ object: null }, { object: yes }])).toBe(false);
    expect(wantsHand([{}, { object: yes }])).toBe(true);
  });

  it('shows the hand anywhere in a scene that takes every click', () => {
    expect(wantsHand([{ anywhere: yes }])).toBe(true);
    expect(wantsHand([{ object: null }, { anywhere: yes }])).toBe(false);
    expect(wantsHand([{ anywhere: no }, { object: yes }])).toBe(true);
  });
});
