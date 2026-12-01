import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/items';
import type { ItemInstance } from '../types/items';
import {
  addItem,
  becameFull,
  createBag,
  createItemInstance,
  dropItem,
  isFull,
  replaceItem,
  type Bag,
} from './bag';

const item = (uid: string): ItemInstance => ({
  uid,
  defId: 'bottle-cap',
  condition: 100,
  foundAt: 'beach',
  foundDay: 1,
});

/** A bag of `size` slots holding items 'a', 'b', ... (`count` of them). */
function bagWith(size: number, count: number): Bag {
  let bag = createBag(size);
  for (let i = 0; i < count; i++) {
    const next = addItem(bag, item(String.fromCharCode(97 + i)));
    if (!next) throw new Error('bag full while filling');
    bag = next;
  }
  return bag;
}

const uids = (bag: Bag) => bag.items.map((it) => it.uid);

describe('createBag', () => {
  it('starts empty with the given size', () => {
    const bag = createBag(6);
    expect(bag.size).toBe(6);
    expect(bag.items).toEqual([]);
    expect(isFull(bag)).toBe(false);
  });
});

describe('addItem', () => {
  it('adds items in order until the bag is full', () => {
    const bag = bagWith(3, 3);
    expect(uids(bag)).toEqual(['a', 'b', 'c']);
    expect(isFull(bag)).toBe(true);
  });

  it('refuses an item when the bag is full, so it never exceeds its size', () => {
    const bag = bagWith(3, 3);
    expect(addItem(bag, item('d'))).toBeNull();
    expect(bag.items).toHaveLength(3);
  });

  it('a 0-slot bag takes nothing', () => {
    expect(addItem(createBag(0), item('a'))).toBeNull();
  });

  it('does not change the original bag', () => {
    const bag = bagWith(3, 1);
    addItem(bag, item('z'));
    expect(uids(bag)).toEqual(['a']);
  });
});

describe('becameFull', () => {
  it('is true for the find that takes the last slot', () => {
    expect(becameFull(bagWith(3, 2), bagWith(3, 3))).toBe(true);
  });

  it('is false while there is still room', () => {
    expect(becameFull(bagWith(3, 1), bagWith(3, 2))).toBe(false);
  });

  it('is false for a swap in a bag that was already full', () => {
    const full = bagWith(2, 2);
    const swapped = replaceItem(full, 'a', item('z'));
    if (!swapped) throw new Error('swap failed');
    expect(becameFull(full, swapped)).toBe(false);
  });
});

describe('dropItem', () => {
  it('removes the item and frees its slot', () => {
    const bag = dropItem(bagWith(3, 3), 'b');
    expect(uids(bag)).toEqual(['a', 'c']);
    expect(isFull(bag)).toBe(false);
    expect(uids(addItem(bag, item('d'))!)).toEqual(['a', 'c', 'd']);
  });

  it('leaves the bag as it was for an unknown uid', () => {
    expect(uids(dropItem(bagWith(3, 2), 'nope'))).toEqual(['a', 'b']);
  });
});

describe('replaceItem', () => {
  it('swaps the dropped item for the new one in the same slot', () => {
    const bag = replaceItem(bagWith(3, 3), 'b', item('new'));
    expect(uids(bag!)).toEqual(['a', 'new', 'c']);
    expect(bag!.items).toHaveLength(3);
  });

  it('returns null for an unknown uid', () => {
    expect(replaceItem(bagWith(3, 3), 'nope', item('new'))).toBeNull();
  });
});

describe('createItemInstance', () => {
  it('records what, how intact, where and when', () => {
    const def = ITEMS[0];
    expect(createItemInstance(def, 65, 'beach', 4, 'x1')).toEqual({
      uid: 'x1',
      defId: def.id,
      condition: 65,
      foundAt: 'beach',
      foundDay: 4,
    });
  });
});
