/**
 * Seeded random numbers.
 *
 * Math.random() gives a different sequence every time, so a bug like "this dig
 * gave a broken legendary" can't be replayed, and tests can't check exact
 * results. A seeded generator is deterministic: the same seed always produces
 * the same sequence of rolls.
 *
 * Game logic should take an Rng as input instead of calling Math.random().
 */

/** One option for weighted(): `value` is returned with odds proportional to `weight`. */
export interface WeightedEntry<T> {
  value: T;
  weight: number;
}

export interface Rng {
  /** A number from 0 (included) to 1 (excluded), like Math.random(). */
  float(): number;
  /** A whole number from min to max, both included: int(1, 6) is a die roll. */
  int(min: number, max: number): number;
  /** One element of the array, each equally likely. */
  pick<T>(items: readonly T[]): T;
  /** One value, chosen with odds proportional to its weight. */
  weighted<T>(entries: readonly WeightedEntry<T>[]): T;
}

/**
 * mulberry32: a tiny, fast pseudo-random generator with 32 bits of state.
 * Each call scrambles the state with multiplications and bit shifts and turns
 * the result into a number in [0, 1). Plenty for a game; not for cryptography.
 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0; // force an unsigned 32-bit integer
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed: number): Rng {
  const next = mulberry32(seed);

  return {
    float: next,

    int(min, max) {
      if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
        throw new Error(
          `int(${min}, ${max}): need whole numbers with min <= max`,
        );
      }
      return min + Math.floor(next() * (max - min + 1));
    },

    pick(items) {
      if (items.length === 0) {
        throw new Error('pick(): the array is empty');
      }
      return items[Math.floor(next() * items.length)];
    },

    weighted(entries) {
      let total = 0;
      for (const entry of entries) {
        if (!Number.isFinite(entry.weight) || entry.weight < 0) {
          throw new Error(`weighted(): invalid weight ${entry.weight}`);
        }
        total += entry.weight;
      }
      if (total <= 0) {
        throw new Error('weighted(): weights must add up to more than 0');
      }

      // Lay the weights end to end on a line from 0 to total, throw a dart at
      // a random point, and return the entry it lands on.
      let roll = next() * total;
      let last = entries[0];
      for (const entry of entries) {
        if (entry.weight === 0) continue;
        if (roll < entry.weight) return entry.value;
        roll -= entry.weight;
        last = entry;
      }
      // Only reachable through floating-point rounding at the very end of the
      // line: return the last entry that can actually win.
      return last.value;
    },
  };
}

/**
 * A number from 0 to 1 that always comes out the same for the same text
 * (FNV-1a hash). Used so each item keeps one dealer cut
 * and one appraisal range, even after a reload.
 */
export function stableFraction(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 4294967296;
}
