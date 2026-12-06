import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import { NO_MODIFIERS } from './upgrades';
import {
  commonestReaction,
  createDayReport,
  lookedButUnsold,
  recordLook,
  recordVisitor,
  shopUpgradeEffects,
  totalVisitors,
} from './dayReport';
import type { Reaction } from './pricing';
import type { Visit } from './shop';

const item = (uid: string): ItemInstance => ({
  uid,
  defId: 'gold-chain',
  condition: 100,
  foundAt: 'beach',
  foundDay: 1,
});

const watch = item('watch');
const chain = item('chain');

function visit(
  target: ItemInstance,
  reaction: Reaction,
  buys = false,
  tip = 0,
): Visit {
  return {
    item: target,
    price: 100,
    customer: 'tourist',
    reaction,
    reason: buys ? 'wantsIt' : 'tooMuch',
    buys,
    tip,
    goal: null,
  };
}

describe('day report', () => {
  it('counts visitors by type', () => {
    const report = createDayReport();
    recordVisitor(report, 'tourist');
    recordVisitor(report, 'tourist');
    recordVisitor(report, 'collector');
    expect(report.visitors).toEqual({
      tourist: 2,
      collector: 1,
      bargainHunter: 0,
    });
    expect(totalVisitors(report)).toBe(3);
  });

  it('adds up sales and earnings', () => {
    const report = createDayReport();
    recordLook(report, visit(chain, 'fair', true));
    recordLook(report, visit(watch, 'pricey'));
    expect(report.sales).toEqual([{ item: chain, price: 100 }]);
    expect(report.earned).toBe(100);
    expect(report.tips).toBe(0);
  });

  it('adds up tips apart from earnings (E7)', () => {
    const report = createDayReport();
    recordLook(report, visit(chain, 'fair', true, 12));
    recordLook(report, visit(watch, 'steal', true, 7));
    expect(report.earned).toBe(200);
    expect(report.tips).toBe(19);
  });

  it('lists items with many looks and no sale, most looked at first', () => {
    const report = createDayReport();
    recordLook(report, visit(chain, 'pricey'));
    recordLook(report, visit(chain, 'pricey'));
    for (let i = 0; i < 3; i++) recordLook(report, visit(watch, 'tooPricey'));
    recordLook(report, visit(item('once'), 'pricey')); // one look: not listed
    recordLook(report, visit(item('sold'), 'fair'));
    recordLook(report, visit(item('sold'), 'fair', true)); // sold: not listed

    const unsold = lookedButUnsold(report);
    expect(unsold.map((e) => [e.item.uid, e.looks])).toEqual([
      ['watch', 3],
      ['chain', 2],
    ]);
    expect(commonestReaction(unsold[0])).toBe('tooPricey');
  });

  it('picks the worse reaction on a tie', () => {
    const report = createDayReport();
    recordLook(report, visit(chain, 'fair'));
    recordLook(report, visit(chain, 'pricey'));
    expect(commonestReaction(report.looks.chain)).toBe('pricey');
  });
});

describe('shop upgrades in the report (P3)', () => {
  it('lists what each owned upgrade does', () => {
    expect(createDayReport().upgrades).toEqual([]);
    expect(
      shopUpgradeEffects({
        ...NO_MODIFIERS,
        customersPerDay: 4,
        collectorWeight: 2,
        priceTolerance: 0.1,
        cleaning: 15,
      }),
    ).toEqual([
      'Lights +4 customers',
      'Collectors x2',
      'Prices +10%',
      'Cleaning +15 condition',
    ]);
  });
});
