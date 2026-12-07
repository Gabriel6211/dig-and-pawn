import { afterEach, describe, expect, it } from 'vitest';
import { levelId } from '../data/upgrades';
import { setLanguage, t, LANGUAGES } from '../i18n';
import type { ModifierStat } from '../types/upgrades';
import { activeBonuses, bonusValue } from './shopBonuses';
import { createNewGame, type GameState } from './state';
import { getModifiers, NO_MODIFIERS } from './upgrades';

function plainGame(): GameState {
  return { ...createNewGame(), dailyEventId: null };
}

afterEach(() => setLanguage('en'));

describe('bonusValue', () => {
  it('shows each kind of stat in its own unit', () => {
    const m = {
      ...NO_MODIFIERS,
      customersPerDay: 6,
      runSeconds: 25,
      detectorDepthCm: 10,
      priceTolerance: 0.16,
      tipChance: 2.25,
      groundHardness: 0.85,
    };
    expect(bonusValue('customersPerDay', m)).toBe('+6');
    expect(bonusValue('runSeconds', m)).toBe('+25 s');
    expect(bonusValue('detectorDepthCm', m)).toBe('+10 cm');
    expect(bonusValue('priceTolerance', m)).toBe('+16%');
    expect(bonusValue('tipChance', m)).toBe('+125%');
    expect(bonusValue('groundHardness', m)).toBe('-15%');
  });
});

describe('activeBonuses', () => {
  it('is empty with no upgrades, sets, perks or event', () => {
    expect(activeBonuses(plainGame())).toEqual([]);
  });

  it("adds up a stat's sources and says where each part comes from", () => {
    const state: GameState = {
      ...plainGame(),
      purchasedUpgradeIds: [levelId('lights', 1)],
      perkPoints: { wordOfMouth: 3 }, // level 2: +4
      dailyEventId: 'festival',
    };
    const customers = activeBonuses(state).find(
      (row) => row.label === 'Customers a day',
    );
    const total = getModifiers(state).customersPerDay;
    expect(customers).toEqual({
      stat: 'customersPerDay',
      group: 'shop',
      label: 'Customers a day',
      what: 'More customers come in each day',
      total: `+${total}`,
      sources: `upgrades +2, perks +4, today +${total - 6}`,
    });
  });

  it('names a lone source without repeating its amount', () => {
    const state: GameState = {
      ...plainGame(),
      purchasedUpgradeIds: [levelId('bag', 1)],
    };
    expect(activeBonuses(state)[0]).toMatchObject({
      total: '+2',
      sources: 'upgrades',
    });
  });

  it('only lists the stats that changed, shop stats first', () => {
    const state: GameState = {
      ...plainGame(),
      purchasedUpgradeIds: [levelId('bag', 1), levelId('velvet', 1)],
      perkPoints: { friendlyShop: 1 },
    };
    expect(activeBonuses(state).map((row) => row.label)).toEqual([
      'Customers pay',
      'Tip chance',
      'Bag slots',
    ]);
  });

  it('fits a row on the note in every language', () => {
    const state: GameState = {
      ...plainGame(),
      purchasedUpgradeIds: [levelId('lights', 1), levelId('coil', 1)],
      perkPoints: { wordOfMouth: 1 },
      dailyEventId: 'festival',
    };
    for (const language of Object.keys(
      LANGUAGES,
    ) as (keyof typeof LANGUAGES)[]) {
      setLanguage(language);
      for (const row of activeBonuses(state)) {
        // A column holds about 45 characters a line.
        const line = `${row.label} ${row.sources} ${row.total}`;
        expect(line.length, line).toBeLessThanOrEqual(60);
      }
      for (const stat of Object.keys(NO_MODIFIERS) as ModifierStat[]) {
        const what = t(`bonus.what.${stat}`);
        expect(what.length, what).toBeLessThanOrEqual(45);
      }
    }
  });
});
