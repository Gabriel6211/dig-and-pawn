import { describe, expect, it } from 'vitest';
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import { HOARD_LOCATION_ID, HOARD_MILESTONES } from '../data/objective';
import { DETECTORS } from '../data/detectors';
import { LOCATIONS } from '../data/locations';
import { setItems } from './collection';
import {
  canDigHoard,
  findHoard,
  foundPieces,
  pieceIndex,
  hoardBonusPercent,
  mapPieces,
  markCelebrated,
  metMilestones,
  nextMilestone,
  uncelebratedMilestones,
} from './objective';
import { migrate, serialize, deserialize } from './save';
import { createNewGame, type GameState } from './state';
import { getModifiers } from './upgrades';

/** Writes every item of a set in the book, as if each was found once. */
function completeSet(state: GameState, setId: string): void {
  for (const def of setItems(setId)) state.discovered[def.id] = 80;
}

/** A save with every milestone met except the hoard itself. */
function readyForTheHoard(): GameState {
  const state = createNewGame();
  state.stats.runs = 30;
  completeSet(state, 'pocket-change');
  completeSet(state, 'shot-and-powder');
  completeSet(state, 'bronze-hoard');
  state.ownedDetectorIds.push('pro');
  return state;
}

const ids = (list: readonly { id: string }[]) => list.map((m) => m.id);

describe('the milestones (data)', () => {
  it('has between 5 and 8 milestones and ends with the hoard', () => {
    expect(HOARD_MILESTONES.length).toBeGreaterThanOrEqual(5);
    expect(HOARD_MILESTONES.length).toBeLessThanOrEqual(8);
    expect(HOARD_MILESTONES.at(-1)?.goal.kind).toBe('hoard');
    expect(new Set(ids(HOARD_MILESTONES)).size).toBe(HOARD_MILESTONES.length);
  });

  it('only points at locations and detectors that exist', () => {
    expect(LOCATIONS.map((l) => l.id)).toContain(HOARD_LOCATION_ID);
    for (const { goal } of HOARD_MILESTONES) {
      if (goal.kind === 'set') {
        expect(LOCATIONS.map((l) => l.id)).toContain(goal.locationId);
      }
      if (goal.kind === 'detector') {
        expect(DETECTORS.map((d) => d.id)).toContain(goal.detectorId);
      }
    }
  });

  // The bad-luck rule: a set piece must be reachable without a legendary,
  // junk, or even an epic, so no single unlucky roll can hold it back.
  it('every set piece has a set with no legendary, junk or epic in it', () => {
    for (const { goal } of HOARD_MILESTONES) {
      if (goal.kind !== 'set') continue;
      const easy = COLLECTION_SETS.filter(
        (set) => set.locationId === goal.locationId,
      ).filter((set) =>
        setItems(set.id, ITEMS).every(
          (def) =>
            !def.junk && def.rarity !== 'legendary' && def.rarity !== 'epic',
        ),
      );
      expect(easy.length, goal.locationId).toBeGreaterThan(0);
    }
  });
});

describe('progress', () => {
  it("a new game starts with Grandpa's torn corner", () => {
    const state = createNewGame();
    expect(ids(metMilestones(state))).toEqual(['torn-corner']);
    expect(nextMilestone(state)?.id).toBe('beach-piece');
    expect(mapPieces(state)).toEqual({ found: 1, total: 4 });
    expect(foundPieces(state)).toEqual([true, false, false, false]);
  });

  it('either set of a location earns its piece', () => {
    for (const setId of ['pocket-change', 'lost-jewellery']) {
      const state = createNewGame();
      completeSet(state, setId);
      expect(ids(metMilestones(state))).toEqual(['torn-corner', 'beach-piece']);
      expect(foundPieces(state)).toEqual([true, true, false, false]);
    }
  });

  it('an incomplete set earns nothing', () => {
    const state = createNewGame();
    const [first] = setItems('pocket-change');
    state.discovered[first.id] = 80;
    expect(ids(metMilestones(state))).toEqual(['torn-corner']);
  });

  it('pieces can be found out of order; the next step is the earliest open one', () => {
    const state = createNewGame();
    state.stats.runs = 3;
    completeSet(state, 'bronze-hoard');
    expect(ids(metMilestones(state))).toEqual(['torn-corner', 'ruins-piece']);
    expect(nextMilestone(state)?.id).toBe('beach-piece');
  });

  it('the hoard opens only when everything else is met', () => {
    const state = readyForTheHoard();
    expect(canDigHoard(state)).toBe(true);
    expect(nextMilestone(state)?.id).toBe('the-hoard');

    state.ownedDetectorIds = ['rusty'];
    expect(canDigHoard(state)).toBe(false);
  });

  it('finding the hoard finishes the objective and gives its bonus', () => {
    const state = readyForTheHoard();
    const before = getModifiers(state).priceTolerance;
    findHoard(state);
    expect(canDigHoard(state)).toBe(false);
    expect(nextMilestone(state)).toBeNull();
    expect(getModifiers(state).priceTolerance).toBeCloseTo(before + 0.05);
    expect(hoardBonusPercent()).toBe(5);
  });
});

describe('map pieces', () => {
  it('numbers the four pieces in order', () => {
    expect(pieceIndex('torn-corner')).toBe(0);
    expect(pieceIndex('ruins-piece')).toBe(3);
    expect(pieceIndex('deep-enough')).toBe(-1);
  });
});

describe('reward moments', () => {
  it("each met milestone is celebrated once, Grandpa's letter first", () => {
    const state = createNewGame();
    expect(ids(uncelebratedMilestones(state))).toEqual(['torn-corner']);
    markCelebrated(state, 'torn-corner');
    markCelebrated(state, 'torn-corner');
    expect(state.objective.celebrated).toEqual(['torn-corner']);
    expect(uncelebratedMilestones(state)).toEqual([]);
  });
});

describe('saving', () => {
  it('keeps progress through a save and load', () => {
    const state = readyForTheHoard();
    markCelebrated(state, 'torn-corner');
    findHoard(state);
    const loaded = deserialize(serialize(state));
    expect(loaded?.objective).toEqual({
      celebrated: ['torn-corner'],
      hoardFound: true,
    });
  });

  it('v11 -> v12 gives an old save credit for what it has done; the map shows it once', () => {
    const played = readyForTheHoard();
    const v11 = { ...played, version: 11 } as Record<string, unknown>;
    delete v11.objective;
    const state = migrate(v11);
    expect(state?.objective).toEqual({ celebrated: [], hoardFound: false });
    expect(state && ids(uncelebratedMilestones(state))).toEqual([
      'torn-corner',
      'beach-piece',
      'battlefield-piece',
      'ruins-piece',
      'deep-enough',
    ]);
    expect(state && canDigHoard(state)).toBe(true);
  });

  it('a brand new v11 save starts with nothing celebrated', () => {
    const v11 = { ...createNewGame(), version: 11 } as Record<string, unknown>;
    delete v11.objective;
    expect(migrate(v11)?.objective).toEqual({
      celebrated: [],
      hoardFound: false,
    });
  });

  it('rejects an objective with the wrong types', () => {
    const bad = { ...createNewGame(), objective: { hoardFound: 'yes' } };
    expect(migrate(bad)).toBeNull();
  });
});
