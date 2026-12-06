import { describe, expect, it } from 'vitest';
import {
  DIG_CONDITION_AFTER_MISSES,
  FIRST_FIND_DISTANCE_PX,
  FIRST_FIND_MIN_CONDITION,
  TARGET_MIN_SPACING_PX,
} from '../data/balance';
import { DETECTORS } from '../data/detectors';
import { HINTS } from '../data/hints';
import { LOCATIONS } from '../data/locations';
import { createDig, currentStep, press } from './dig';
import { spawnTargets, type SpawnArea } from './detector';
import {
  addFirstFind,
  currentHint,
  finishedHints,
  firstDayTasks,
  getsFirstFind,
  hintsThisVisit,
  lessonPlace,
  markSeen,
  restartTutorial,
  rollFirstFind,
  tutorialRunning,
  type HintFacts,
} from './onboarding';
import { isAutoPriced, recordReaction } from './pricing';
import { sellAllJunk } from './dealer';
import { createRng } from './rng';
import { migrate } from './save';
import { placeOnShelf, setShelfPrice } from './shop';
import { createNewGame, type GameState } from './state';

const item = (uid: string, defId = 'silver-ring') => ({
  uid,
  defId,
  condition: 100,
  foundAt: 'beach',
  foundDay: 1,
});

/** A customer bought a silver ring. */
function sell(state: GameState): void {
  const book = state.priceBook;
  book['silver-ring'] = { ...recordReaction(undefined, 'fair', 1), sold: 1 };
}

/** What HintScene does each frame: marks what's finished, returns what shows. */
function step(state: GameState, facts: HintFacts): string | null {
  markSeen(state, finishedHints(state, facts));
  return currentHint(state, facts)?.id ?? null;
}

describe('hints', () => {
  it('have unique ids', () => {
    expect(new Set(HINTS.map((h) => h.id)).size).toBe(HINTS.length);
  });

  it('lead through the first loop', () => {
    const s = createNewGame();
    const shop = { screen: 'Shop' } as const;
    expect(step(s, shop)).toBe('welcome');
    expect(firstDayTasks(s, shop)).toBeNull();
    markSeen(s, ['welcome']); // Show me how
    expect(step(s, shop)).toBe('go-detecting');
    const left = () => firstDayTasks(s, shop)?.filter((t) => !t.done).length;
    expect(left()).toBe(6);
    expect(step(s, { screen: 'LocationSelect' })).toBe('map-beach');
    const run = { screen: 'Run', moved: false, canDig: false } as const;
    expect(step(s, run)).toBe('run-walk');
    expect(step(s, { ...run, moved: true })).toBe('run-signal');
    markSeen(s, ['run-signal']); // Got it
    expect(step(s, { ...run, moved: true })).toBe('run-follow');
    expect(step(s, { ...run, canDig: true })).toBe('run-dig');
    expect(step(s, { screen: 'Dig', hits: 0 })).toBe('dig-needle');
    expect(step(s, { screen: 'Dig', hits: 0, misses: 1 })).toBe('dig-miss');
    expect(step(s, { screen: 'Dig', hits: 1 })).toBeNull();
    expect(step(s, { ...run, bagItems: 1 })).toBe('run-head-back');

    s.stats.runs = 1;
    s.day = 2;
    s.backroom.push(item('a'));
    expect(step(s, shop)).toBe('rarity');
    markSeen(s, ['rarity']); // Got it
    expect(step(s, shop)).toBe('place-item');
    placeOnShelf(s, 'a');
    const shelf = { onShelf: true, hidden: false };
    expect(step(s, { ...shop, selected: shelf })).toBe('set-price');
    setShelfPrice(s, 0, 24);
    markSeen(s, ['set-price']); // Got it
    expect(step(s, { ...shop, selected: shelf })).toBe('open-shop');
    s.lastShopDay = 2;
    const open = { ...shop, busy: true, open: true };
    expect(step(s, open)).toBeNull();
    expect(step(s, { ...open, reacted: true })).toBe('reaction');
    markSeen(s, ['reaction']);
    expect(left()).toBe(1);
    s.money = 24;
    sell(s);
    expect(left()).toBeUndefined();
    expect(step(s, open)).toBe('first-sale');
    markSeen(s, ['first-sale']);
    expect(step(s, { ...open, visitors: 2 })).toBeNull();
    expect(step(s, { ...open, visitors: 3 })).toBe('customers');
    markSeen(s, ['customers']);
    s.money = 60;
    expect(step(s, shop)).toBe('collections'); // before the skill tree
    expect(step(s, { screen: 'Book' })).toBeNull();
    expect(step(s, shop)).toBe('calendar');
    expect(step(s, { ...shop, busy: true, calendar: true })).toBeNull();
    expect(step(s, shop)).toBe('skill-tree');
    expect(step(s, { screen: 'Upgrades' })).toBe('tree-buy');
    s.purchasedUpgradeIds.push('bag-1');
    expect(step(s, { screen: 'Upgrades' })).toBeNull();
    // The long-term goal (P9) first, then the other places.
    expect(step(s, { screen: 'LocationSelect' })).toBe('objective');
    markSeen(s, ['objective']); // Got it
    expect(step(s, { screen: 'LocationSelect' })).toBe('map-unlocks');
    s.stats.runs = 2;
    expect(step(s, shop)).toBe('detectors');
  });

  it('explain the signal bar even when already on the find', () => {
    const s = createNewGame();
    const onFind = { screen: 'Run', moved: true, canDig: true } as const;
    expect(step(s, onFind)).toBe('run-signal');
    markSeen(s, ['run-signal']); // Got it
    expect(step(s, onFind)).toBe('run-dig');
  });

  it("don't explain the signal bar after the first run", () => {
    const s = createNewGame();
    s.stats.runs = 1;
    s.onboarding.seen = ['run-walk', 'run-follow'];
    expect(step(s, { screen: 'Run', moved: true })).toBeNull();
    expect(s.onboarding.seen).toContain('run-signal');
  });

  it('explain junk before the first shelf, and not as the first sale', () => {
    const s = createNewGame();
    s.stats.runs = 1;
    s.backroom.push(item('ring'), item('cap', 'bottle-cap'));
    s.onboarding.seen = ['welcome', 'rarity'];
    const shop = { screen: 'Shop' } as const;
    expect(step(s, shop)).toBe('junk');
    sellAllJunk(s);
    expect(s.stats.totalEarned).toBeGreaterThan(0);
    expect(step(s, { ...shop, soldJunk: true })).toBe('place-item');
    expect(s.onboarding.seen).toContain('junk');
    const tasks = firstDayTasks(s, shop);
    expect(tasks?.at(-1)).toEqual({ text: 'Sell it', done: false });
    sell(s);
    expect(firstDayTasks(s, shop)).toBeNull();
  });

  it('wait for junk if there is none on the first day', () => {
    const s = createNewGame();
    s.stats.runs = 2;
    s.lastShopDay = s.day;
    s.onboarding.seen = ['rarity', 'collections', 'calendar'];
    const shop = { screen: 'Shop' } as const;
    expect(step(s, shop)).not.toBe('junk');
    s.backroom.push(item('cap', 'bottle-cap'));
    expect(step(s, shop)).toBe('junk');
  });

  it('show the calendar even if it was opened before', () => {
    const s = createNewGame();
    s.stats.runs = 1;
    s.lastShopDay = s.day;
    const shop = { screen: 'Shop' } as const;
    step(s, { ...shop, busy: true, calendar: true });
    expect(step(s, shop)).toBe('collections');
    markSeen(s, ['collections']);
    expect(step(s, shop)).toBe('calendar');
  });

  it('explain hidden prices when a rare item is selected', () => {
    const s = createNewGame();
    s.stats.runs = 3;
    s.lastShopDay = 3;
    s.onboarding.seen = ['collections', 'calendar'];
    const facts: HintFacts = {
      screen: 'Shop',
      selected: { onShelf: false, hidden: true },
    };
    expect(step(s, facts)).toBe('rare-hidden');
    markSeen(s, ['rare-hidden']);
    expect(step(s, facts)).toBe('rare-price');
    markSeen(s, ['rare-price']);
    expect(step(s, facts)).toBe('rare-skill');
  });

  it('explain a damaged item when one is selected', () => {
    const s = createNewGame();
    s.stats.runs = 1;
    s.lastShopDay = 1;
    sell(s);
    s.onboarding.seen = ['first-sale', 'collections', 'calendar'];
    const selected = { onShelf: false, hidden: false };
    const facts = { screen: 'Shop', selected } as const;
    expect(step(s, facts)).toBeNull();
    expect(
      step(s, { ...facts, selected: { ...selected, damaged: true } }),
    ).toBe('damaged');
  });

  it('say you can restock once a shelf frees up while the shop is open', () => {
    const s = createNewGame();
    s.stats.runs = 1;
    s.lastShopDay = s.day;
    s.onboarding.seen = ['reaction'];
    const open = {
      screen: 'Shop',
      busy: true,
      open: true,
      reacted: true,
    } as const;
    expect(step(s, open)).toBeNull(); // nothing in storage
    s.backroom.push(item('a'));
    expect(step(s, open)).toBe('restock');
    s.displaySlots = s.displaySlots.map(() => ({ item: item('b'), price: 5 }));
    expect(step(s, open)).toBeNull(); // full shelves
  });

  it('count the parts of a lesson', () => {
    const at = (id: string) => lessonPlace(HINTS.find((h) => h.id === id)!);
    expect(at('rare-hidden')).toEqual({ index: 0, count: 3 });
    expect(at('rare-skill')).toEqual({ index: 2, count: 3 });
    expect(at('damaged')).toBeNull();
  });

  it('come one later lesson per shop visit', () => {
    const s = createNewGame();
    s.stats.runs = 2;
    s.lastShopDay = s.day;
    sell(s);
    s.onboarding.seen = ['first-sale', 'collections', 'calendar'];
    s.money = 60;
    const shown = (lesson: string | null) =>
      currentHint(s, { screen: 'Shop' }, hintsThisVisit(lesson))?.id ?? null;
    expect(shown(null)).toBe('skill-tree');
    s.onboarding.seen.push('skill-tree');
    expect(shown('skill-tree')).toBeNull();
    expect(shown(null)).toBe('detectors'); // after the next run
  });

  it('show the book and the calendar before any later lesson', () => {
    const s = createNewGame();
    s.stats.runs = 2;
    s.lastShopDay = s.day;
    s.onboarding.seen = ['first-sale'];
    const facts = {
      screen: 'Shop',
      selected: { onShelf: false, hidden: false, damaged: true },
    } as const;
    const shown = () => currentHint(s, facts, hintsThisVisit(null))?.id ?? null;
    sell(s);
    expect(shown()).toBe('collections');
    s.onboarding.seen.push('collections');
    expect(shown()).toBe('calendar');
  });

  it('never come back once seen, and stop when skipped', () => {
    const s = createNewGame();
    step(s, { screen: 'Run', moved: true });
    markSeen(s, ['run-signal']);
    expect(step(s, { screen: 'Run', moved: false })).toBe('run-follow');
    s.onboarding.skipped = true;
    expect(step(s, { screen: 'Run', moved: false })).toBeNull();
  });

  it("aren't shown to games already under way", () => {
    const old = (over: object) => {
      const save: Record<string, unknown> = { ...createNewGame(), version: 8 };
      delete save.onboarding;
      return migrate({ ...save, ...over });
    };
    expect(old({ day: 4 })?.onboarding.skipped).toBe(true);
    expect(old({})?.onboarding.skipped).toBe(false);
  });
});

describe('the first find', () => {
  const beach = LOCATIONS[0];
  const area: SpawnArea = {
    areas: [{ x: 0, y: 0, width: 3000, height: 1500 }],
    blocked: [{ x: 1600, y: 0, width: 400, height: 1500 }],
    keepClear: { x: 1500, y: 1400 },
    keepClearRadius: 240,
  };

  it('is given until something was brought home', () => {
    const s = createNewGame();
    expect(getsFirstFind(s)).toBe(true);
    s.stats.itemsFound = 1;
    expect(getsFirstFind(s)).toBe(false);
  });

  it('is a random uncommon item whose price shows', () => {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const def = rollFirstFind(beach, createRng(seed));
      expect(def.rarity).toBe('uncommon');
      expect(isAutoPriced(item('x', def.id))).toBe(true);
      ids.add(def.id);
    }
    expect(ids.size).toBeGreaterThan(1);
  });

  it('is buried within earshot of the start, clear of everything else', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const rng = createRng(seed);
      const before = spawnTargets(beach, area, {}, DETECTORS[0], rng);
      const { targets, find } = addFirstFind(before, beach, area, rng);
      if (!find) throw new Error('no spot');
      expect(targets).toContain(find);
      expect(find.depthCm).toBeLessThanOrEqual(DETECTORS[0].maxDepthCm);
      expect(find.x < 1600 && find.y < 1500).toBe(true);
      const d = Math.hypot(find.x - 1500, find.y - 1400);
      expect(Math.abs(d - FIRST_FIND_DISTANCE_PX)).toBeLessThan(2);
      for (const t of targets) {
        if (t === find) continue;
        expect(t.id).not.toBe(find.id);
        expect(Math.hypot(t.x - find.x, t.y - find.y)).toBeGreaterThanOrEqual(
          TARGET_MIN_SPACING_PX,
        );
      }
    }
  });

  it("can't be broken by a bad dig", () => {
    const rng = createRng(1);
    const tools = { targetWidthMultiplier: 1, speedMultiplier: 1 };
    const dig = createDig('uncommon', tools, rng, FIRST_FIND_MIN_CONDITION);
    let misses = 0;
    while (currentStep(dig)) {
      dig.cursor = dig.targetStart > 0.5 ? 0 : 0.99;
      if (press(dig, rng) === 'miss') misses++;
    }
    expect(misses).toBeGreaterThan(DIG_CONDITION_AFTER_MISSES.length);
    expect(dig.status).toBe('found');
    expect(dig.condition).toBe(FIRST_FIND_MIN_CONDITION);
  });
});

describe('restartTutorial', () => {
  it('shows the hints again in a game under way, after Skip tutorial too', () => {
    const state: GameState = {
      ...createNewGame(),
      day: 9,
      stats: { runs: 8, itemsFound: 20, totalEarned: 900, totalTips: 4 },
      onboarding: { seen: HINTS.map((h) => h.id), skipped: true },
    };
    expect(tutorialRunning(state)).toBe(false);
    expect(step(state, { screen: 'Run' })).toBeNull();
    restartTutorial(state);
    expect(tutorialRunning(state)).toBe(true);
    expect(step(state, { screen: 'Run' })).toBe('run-walk');
  });
});
