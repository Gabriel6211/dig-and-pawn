import { describe, expect, it } from 'vitest';
import { createRng } from './rng';

describe('createRng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createRng(7);
    const b = createRng(7);
    const rollsA = Array.from({ length: 100 }, () => a.float());
    const rollsB = Array.from({ length: 100 }, () => b.float());
    expect(rollsA).toEqual(rollsB);
  });

  it('gives a different sequence for a different seed', () => {
    const a = createRng(1);
    const b = createRng(2);
    const rollsA = Array.from({ length: 10 }, () => a.float());
    const rollsB = Array.from({ length: 10 }, () => b.float());
    expect(rollsA).not.toEqual(rollsB);
  });

  it('matches known values (fails if the algorithm changes by accident)', () => {
    const rng = createRng(12345);
    expect([rng.float(), rng.float(), rng.float()]).toEqual([
      0.9797282677609473, 0.3067522644996643, 0.484205421525985,
    ]);
    const dice = createRng(42);
    expect(Array.from({ length: 10 }, () => dice.int(1, 6))).toEqual([
      4, 3, 6, 5, 2, 4, 2, 4, 6, 3,
    ]);
  });
});

describe('float', () => {
  it('stays in [0, 1)', () => {
    const rng = createRng(3);
    for (let i = 0; i < 10_000; i++) {
      const x = rng.float();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('int', () => {
  it('includes both ends and nothing outside them', () => {
    const rng = createRng(4);
    const seen = new Set<number>();
    for (let i = 0; i < 1_000; i++) seen.add(rng.int(1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('returns min when min equals max', () => {
    expect(createRng(5).int(9, 9)).toBe(9);
  });

  it('rejects a backwards or fractional range', () => {
    const rng = createRng(6);
    expect(() => rng.int(6, 1)).toThrow();
    expect(() => rng.int(1.5, 3)).toThrow();
  });
});

describe('pick', () => {
  it('only returns elements of the array and reaches all of them', () => {
    const rng = createRng(8);
    const items = ['coin', 'ring', 'key'];
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) seen.add(rng.pick(items));
    expect([...seen].sort()).toEqual(['coin', 'key', 'ring']);
  });

  it('rejects an empty array', () => {
    expect(() => createRng(9).pick([])).toThrow();
  });
});

describe('weighted', () => {
  it('roughly follows the weights over many rolls', () => {
    const rng = createRng(2026);
    const entries = [
      { value: 'common', weight: 60 },
      { value: 'uncommon', weight: 25 },
      { value: 'rare', weight: 10 },
      { value: 'epic', weight: 4 },
      { value: 'legendary', weight: 1 },
    ];
    const rolls = 100_000;
    const counts = new Map<string, number>();
    for (let i = 0; i < rolls; i++) {
      const v = rng.weighted(entries);
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    // Each share should be within 1 percentage point of its weight.
    // The seed is fixed, so this can't fail at random.
    for (const { value, weight } of entries) {
      const share = (counts.get(value) ?? 0) / rolls;
      expect(Math.abs(share - weight / 100)).toBeLessThan(0.01);
    }
  });

  it('never picks an entry with weight 0', () => {
    const rng = createRng(11);
    const entries = [
      { value: 'never', weight: 0 },
      { value: 'always', weight: 1 },
      { value: 'never-either', weight: 0 },
    ];
    for (let i = 0; i < 1_000; i++) {
      expect(rng.weighted(entries)).toBe('always');
    }
  });

  it('rejects an empty list, negative weights and an all-zero total', () => {
    const rng = createRng(12);
    expect(() => rng.weighted([])).toThrow();
    expect(() => rng.weighted([{ value: 'a', weight: -1 }])).toThrow();
    expect(() => rng.weighted([{ value: 'a', weight: 0 }])).toThrow();
    expect(() => rng.weighted([{ value: 'a', weight: NaN }])).toThrow();
  });
});
