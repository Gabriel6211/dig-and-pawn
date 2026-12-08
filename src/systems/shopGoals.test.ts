import { describe, expect, it } from 'vitest';
import {
  GOAL_EARN_RATIO,
  GOAL_STEALS,
  SHOP_PERK_EFFECTS,
  SHOP_PERK_LEVELS,
} from '../data/balance';
import type { ItemInstance } from '../types/items';
import { createRng, type Rng } from './rng';
import type { Visit } from './shop';
import { setLanguage, t, LANGUAGES, type Language } from '../i18n';
import {
  acceptedGoal,
  answerGoal,
  ensureTodaysGoal,
  offeredGoal,
  GOAL_PERK,
  goalFullText,
  goalProgressText,
  goalText,
  isGoalDone,
  perkNextText,
  perkNowText,
  perkName,
  perkStatusText,
  SHOP_GOAL_KINDS,
  justLeveledUp,
  possibleGoals,
  recordGoalProgress,
  stockToday,
  todaysGoal,
  type ShopGoal,
  type ShopGoalKind,
} from './shopGoals';
import { createNewGame, type GameState } from './state';
import { estimatedValue } from './value';

function item(defId: string, uid = defId): ItemInstance {
  return { uid, defId, condition: 100, foundAt: 'beach', foundDay: 1 };
}

let uids = 0;
const penny = () => item('penny', `penny-${uids++}`);
const chain = item('gold-chain'); // rare
const cap = item('bottle-cap'); // junk

function stateWith(backroom: ItemInstance[]): GameState {
  const state = createNewGame();
  state.day = 3;
  state.lastShopDay = 2;
  state.backroom = backroom;
  return state;
}

function withGoal(kind: ShopGoalKind, target = 1): GameState {
  const state = stateWith([penny()]);
  state.shopGoal = {
    day: state.day,
    status: 'accepted',
    kind,
    target,
    progress: 0,
  };
  return state;
}

function sale(overrides: Partial<Visit> = {}): Visit {
  return {
    item: penny(),
    price: 10,
    customer: 'tourist',
    reaction: 'fair',
    reason: 'wantsIt',
    buys: true,
    tip: 0,
    goal: null,
    ...overrides,
  };
}

/** Picks the first option, so tests know which goal comes. */
const first: Rng = { ...createRng(1), pick: (items) => items[0] };

describe('stockToday', () => {
  it('counts shelves and storage, but not junk', () => {
    const state = stateWith([chain, cap]);
    state.displaySlots[1] = { item: item('penny'), price: 5 };
    expect(stockToday(state).map((i) => i.defId)).toEqual([
      'penny',
      'gold-chain',
    ]);
  });
});

describe('possibleGoals', () => {
  const kinds = (state: GameState) => possibleGoals(state).map((g) => g.kind);

  it('has none without stock (junk does not count)', () => {
    expect(possibleGoals(stateWith([]))).toEqual([]);
    expect(possibleGoals(stateWith([cap]))).toEqual([]);
  });

  it('asks only what one common item can do', () => {
    expect(possibleGoals(stateWith([penny()]))).toEqual([
      { kind: 'steals', target: 1 },
      { kind: 'bargainHunter', target: 1 },
      { kind: 'pricey', target: 1 },
    ]);
  });

  it('adds tips and earn with two items, collectors with a non-common one', () => {
    const two = kinds(stateWith([penny(), penny()]));
    expect(two).toContain('tips');
    expect(two).toContain('earn');
    expect(two).not.toContain('collector');
    expect(kinds(stateWith([chain]))).toContain('collector');
  });

  it('asks for GOAL_STEALS steals and 3 tips with plenty of stock', () => {
    const goals = possibleGoals(stateWith([1, 2, 3, 4, 5].map(penny)));
    expect(goals.find((g) => g.kind === 'steals')?.target).toBe(GOAL_STEALS);
    expect(goals.find((g) => g.kind === 'tips')?.target).toBe(3);
  });

  it('sets the earn target above Fair on the best shelves-full of stock', () => {
    // 3 shelves: the chain and two pennies count, the fourth item doesn't.
    const stock = [chain, penny(), penny(), penny()];
    const best = [chain, stock[1], stock[2]].reduce(
      (sum, i) => sum + estimatedValue(i),
      0,
    );
    const earn = possibleGoals(stateWith(stock)).find((g) => g.kind === 'earn');
    expect(earn?.target).toBe(Math.round(GOAL_EARN_RATIO * best));
    expect(earn!.target).toBeGreaterThan(best * 1.05); // more than Fair
  });
});

describe('ensureTodaysGoal', () => {
  it("picks one of today's possible goals and keeps it", () => {
    const state = stateWith([penny()]);
    const goal = ensureTodaysGoal(state, first);
    expect(goal).toEqual({
      day: 3,
      status: 'offered',
      kind: 'steals',
      target: 1,
      progress: 0,
    });
    expect(ensureTodaysGoal(state, createRng(9))).toBe(goal);
  });

  it("doesn't repeat yesterday's kind", () => {
    const state = stateWith([penny()]);
    state.shopGoal = {
      day: 2,
      status: 'accepted',
      kind: 'steals',
      target: 1,
      progress: 1,
    };
    expect(ensureTodaysGoal(state, first)?.kind).toBe('bargainHunter');
  });

  it('waits for stock, and never picks after the shop opened today', () => {
    const empty = stateWith([]);
    expect(ensureTodaysGoal(empty, first)).toBeNull();
    expect(empty.shopGoal).toBeNull();
    const opened = stateWith([penny()]);
    opened.lastShopDay = opened.day;
    expect(ensureTodaysGoal(opened, first)).toBeNull();
  });
});

describe('answerGoal', () => {
  function offered(): GameState {
    const state = stateWith([penny()]);
    ensureTodaysGoal(state, first);
    return state;
  }

  it('accepts or declines the offered goal, once', () => {
    const yes = offered();
    expect(offeredGoal(yes)).not.toBeNull();
    expect(answerGoal(yes, true)).toBe(true);
    expect(acceptedGoal(yes)?.status).toBe('accepted');
    expect(offeredGoal(yes)).toBeNull();
    expect(answerGoal(yes, false)).toBe(false);
    const no = offered();
    expect(answerGoal(no, false)).toBe(true);
    expect(no.shopGoal?.status).toBe('declined');
    expect(acceptedGoal(no)).toBeNull();
  });

  it('lets the offer go once the shop has opened', () => {
    const state = offered();
    state.lastShopDay = state.day;
    expect(offeredGoal(state)).toBeNull();
    expect(answerGoal(state, true)).toBe(false);
  });

  it('counts sales only for an accepted goal', () => {
    const steal = sale({ reaction: 'steal' });
    const waiting = offered();
    expect(recordGoalProgress(waiting, steal)).toBeNull();
    const declined = offered();
    answerGoal(declined, false);
    expect(recordGoalProgress(declined, steal)).toBeNull();
    const taken = offered();
    answerGoal(taken, true);
    expect(recordGoalProgress(taken, steal)?.justDone).toBe(true);
  });
});

describe('todaysGoal', () => {
  it('ignores a goal from another day', () => {
    const state = withGoal('steals');
    expect(todaysGoal(state)).not.toBeNull();
    state.day++;
    expect(todaysGoal(state)).toBeNull();
  });
});

describe('recordGoalProgress', () => {
  it('counts only the sales that match the goal', () => {
    const cases: [ShopGoalKind, Partial<Visit>, Partial<Visit>][] = [
      ['steals', { reaction: 'steal' }, { reaction: 'fair' }],
      ['pricey', { reaction: 'pricey' }, { reaction: 'fair' }],
      ['tips', { tip: 2 }, { tip: 0 }],
      ['bargainHunter', { customer: 'bargainHunter' }, { customer: 'tourist' }],
      [
        'collector',
        { customer: 'collector', reaction: 'pricey' },
        { customer: 'collector', reaction: 'fair' },
      ],
    ];
    for (const [kind, counts, doesnt] of cases) {
      const state = withGoal(kind, 2);
      expect(recordGoalProgress(state, sale(doesnt)), kind).toBeNull();
      expect(recordGoalProgress(state, sale(counts))?.goal.progress).toBe(1);
    }
  });

  it("doesn't count a customer who didn't buy", () => {
    const state = withGoal('steals');
    expect(
      recordGoalProgress(state, sale({ reaction: 'steal', buys: false })),
    ).toBeNull();
  });

  it('adds up dollars for an earn goal, without tips', () => {
    const state = withGoal('earn', 50);
    recordGoalProgress(state, sale({ price: 30, tip: 5 }));
    expect(state.shopGoal?.progress).toBe(30);
    expect(goalProgressText(state.shopGoal!)).toBe('$30/$50');
  });

  it("gives the goal's perk a point once, on the sale that reaches it", () => {
    const state = withGoal('steals', 2);
    const steal = sale({ reaction: 'steal' });
    expect(recordGoalProgress(state, steal)?.justDone).toBe(false);
    expect(state.perkPoints.wordOfMouth).toBeUndefined();
    expect(recordGoalProgress(state, steal)?.justDone).toBe(true);
    expect(state.perkPoints.wordOfMouth).toBe(1);
    expect(recordGoalProgress(state, steal)).toBeNull();
    expect(state.perkPoints.wordOfMouth).toBe(1);
    expect(isGoalDone(state.shopGoal as ShopGoal)).toBe(true);
  });

  it("doesn't count towards a goal from another day", () => {
    const state = withGoal('steals');
    state.day++;
    expect(recordGoalProgress(state, sale({ reaction: 'steal' }))).toBeNull();
  });
});

describe('perk texts', () => {
  it('say in words what the perk gives now and at its next level', () => {
    const state = createNewGame();
    expect(perkNowText(state, 'goodName')).toBe('Now: No bonus yet');
    expect(perkNextText(state, 'goodName')).toBe(
      `Level 1: Customers pay ${Math.round(
        SHOP_PERK_EFFECTS.goodName.add * 100,
      )}% more`,
    );
    // Multiply perks compound per level, as getModifiers applies them.
    state.perkPoints.collectors = SHOP_PERK_LEVELS[1]; // level 2
    expect(perkNowText(state, 'collectors')).toBe(
      'Now: 2.3x as many collectors',
    );
    expect(perkNextText(state, 'collectors')).toBe(
      'Level 3: 3.4x as many collectors',
    );
    state.perkPoints.collectors = 99;
    expect(perkNowText(state, 'collectors')).toBe(
      'Now: 3.4x as many collectors',
    );
    expect(perkNextText(state, 'collectors')).toBeNull();
    setLanguage('es');
    expect(perkNowText(state, 'collectors')).toBe(
      'Ahora: 3,4x más coleccionistas',
    );
    setLanguage('en');
  });

  it('count points inside the current level', () => {
    const state = createNewGame();
    const [one, two, three] = SHOP_PERK_LEVELS;
    expect(perkStatusText(state, 'friendlyShop')).toBe(
      `0 of ${one} points to level 1`,
    );
    state.perkPoints.friendlyShop = two + 1;
    expect(perkStatusText(state, 'friendlyShop')).toBe(
      `1 of ${three - two} points to level 3`,
    );
    state.perkPoints.friendlyShop = three;
    expect(perkStatusText(state, 'friendlyShop')).toBe(
      `${three} points, top level`,
    );
  });
});

describe('justLeveledUp', () => {
  it('is true only on the point that reaches a level', () => {
    const state = createNewGame();
    const [, two] = SHOP_PERK_LEVELS;
    state.perkPoints.goodName = two - 1;
    expect(justLeveledUp(state, 'goodName')).toBe(false);
    state.perkPoints.goodName = two;
    expect(justLeveledUp(state, 'goodName')).toBe(true);
    state.perkPoints.goodName = two + 1;
    expect(justLeveledUp(state, 'goodName')).toBe(false);
  });
});

describe('goal text', () => {
  // One-line texts (ribbon, day report, the board's tag) fit ~40 characters.
  // The board's note wraps, but stays short: at most three lines of ~45.
  const LINE = 40;
  const PARAGRAPH = 120;

  it('stays short in every language', () => {
    for (const language of Object.keys(LANGUAGES) as Language[]) {
      setLanguage(language);
      const lines = [t('goal.none'), t('goal.done'), t('board.noGoal')];
      const paragraphs: string[] = [];
      const state = createNewGame();
      for (const kind of SHOP_GOAL_KINDS) {
        for (const target of kind === 'earn' ? [99_999] : [1, 2, 3]) {
          const goal = {
            day: 1,
            status: 'accepted' as const,
            kind,
            target,
            progress: target,
          };
          lines.push(goalText(goal), goalProgressText(goal));
          paragraphs.push(goalFullText(goal));
        }
        paragraphs.push(t(`goal.how.${kind}`));
        const perk = GOAL_PERK[kind];
        lines.push(perkName(perk));
        for (const points of [0, 1, 5, 99]) {
          state.perkPoints[perk] = points;
          lines.push(perkStatusText(state, perk));
          paragraphs.push(
            perkNowText(state, perk),
            perkNextText(state, perk) ?? '',
          );
        }
      }
      for (const line of lines) {
        expect(line.length, `${language}: "${line}"`).toBeLessThanOrEqual(LINE);
      }
      for (const text of paragraphs) {
        expect(text.length, `${language}: "${text}"`).toBeLessThanOrEqual(
          PARAGRAPH,
        );
      }
    }
    setLanguage('en');
  });
});
