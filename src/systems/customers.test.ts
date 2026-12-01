import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import {
  buyChance,
  customerShare,
  CUSTOMER_TYPE_IDS,
  decisionLine,
  pickCustomerType,
  simulateCustomer,
  type CustomerType,
} from './customers';
import { createRng, type Rng } from './rng';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

/** gold-chain: rare, worth $100 mint. quarter: common, $3. class-ring: epic, $300. */
const chain = item('c', 'gold-chain');

function rngOf(...floats: number[]): Rng {
  let i = 0;
  return { ...createRng(1), float: () => floats[i++] ?? 0.5 };
}

/** How often `type` buys the chain at `price`, over many seeded customers. */
function sellRate(price: number, type: CustomerType, n = 2_000): number {
  const rng = createRng(42);
  let sold = 0;
  for (let i = 0; i < n; i++) {
    if (simulateCustomer(chain, price, type, rng).buys) sold++;
  }
  return sold / n;
}

describe('buyChance (the logistic curve)', () => {
  it('is certain for a steal and zero when way too pricey, for every type', () => {
    for (const type of CUSTOMER_TYPE_IDS) {
      expect(buyChance(0.5, type, 'rare')).toBe(1);
      expect(buyChance(0.8, type, 'common')).toBe(1);
      expect(buyChance(1.41, type, 'legendary')).toBe(0);
      expect(buyChance(5, type, 'common')).toBe(0);
    }
  });

  it('is 50% at the type midpoint', () => {
    // A collector's rare midpoint is 1.3.
    expect(buyChance(1.3, 'collector', 'rare')).toBeCloseTo(0.5);
  });

  it('falls steadily as the price rises', () => {
    let last = 1;
    for (let ratio = 0.81; ratio <= 1.4; ratio += 0.01) {
      const chance = buyChance(ratio, 'tourist', 'common');
      expect(chance).toBeLessThan(last);
      last = chance;
    }
  });

  it('lets each type value rarities differently', () => {
    // Collectors pay more for rare items, tourists for trinkets.
    expect(buyChance(1.2, 'collector', 'rare')).toBeGreaterThan(
      buyChance(1.2, 'tourist', 'rare'),
    );
    expect(buyChance(1.2, 'tourist', 'common')).toBeGreaterThan(
      buyChance(1.2, 'collector', 'common'),
    );
    // Bargain hunters are the hardest to sell to at a fair price.
    expect(buyChance(1.05, 'bargainHunter', 'rare')).toBeLessThan(
      buyChance(1.05, 'tourist', 'rare'),
    );
  });
});

describe('simulateCustomer', () => {
  it('bargains sell instantly: every customer buys a steal', () => {
    for (const type of CUSTOMER_TYPE_IDS) {
      expect(sellRate(70, type)).toBe(1);
    }
  });

  it('overpriced items never sell', () => {
    for (const type of CUSTOMER_TYPE_IDS) {
      expect(sellRate(150, type)).toBe(0);
    }
  });

  it('fair prices sell sometimes', () => {
    for (const type of CUSTOMER_TYPE_IDS) {
      const rate = sellRate(105, type);
      expect(rate).toBeGreaterThan(0.1);
      expect(rate).toBeLessThan(0.98);
    }
  });

  it('reacts the same to the same price, whoever looks', () => {
    for (const type of CUSTOMER_TYPE_IDS) {
      for (const roll of [0, 0.5, 0.99]) {
        const at = (price: number) =>
          simulateCustomer(chain, price, type, rngOf(roll)).reaction;
        expect(at(80)).toBe('steal');
        expect(at(109)).toBe('fair');
        expect(at(115)).toBe('pricey');
        expect(at(141)).toBe('tooPricey');
      }
    }
  });

  it('buys when the roll lands under the chance', () => {
    const chance = buyChance(1, 'tourist', 'rare');
    expect(
      simulateCustomer(chain, 100, 'tourist', rngOf(chance - 0.01)),
    ).toMatchObject({ buys: true, reason: 'wantsIt', ratio: 1 });
    expect(
      simulateCustomer(chain, 100, 'tourist', rngOf(chance + 0.01)).buys,
    ).toBe(false);
  });

  it('gives a reason', () => {
    expect(simulateCustomer(chain, 50, 'tourist', rngOf(0.9)).reason).toBe(
      'steal',
    );
    expect(simulateCustomer(chain, 200, 'tourist', rngOf(0)).reason).toBe(
      'tooPricey',
    );
    // Tourists aren't into epic items; collectors aren't into common ones.
    const ring = item('r', 'class-ring'); // $300
    expect(simulateCustomer(ring, 320, 'tourist', rngOf(0.99)).reason).toBe(
      'notMyThing',
    );
    const quarter = item('q', 'quarter'); // $3
    expect(simulateCustomer(quarter, 3, 'collector', rngOf(0.99)).reason).toBe(
      'notMyThing',
    );
    expect(simulateCustomer(chain, 120, 'collector', rngOf(0.99)).reason).toBe(
      'tooMuch',
    );
  });

  it('uses the condition: a worn chain at $100 is way too pricey', () => {
    expect(
      simulateCustomer(item('w', 'gold-chain', 65), 100, 'collector', rngOf(0)),
    ).toMatchObject({ reaction: 'tooPricey', buys: false });
  });

  it('gives the same result for the same seed', () => {
    const run = () => {
      const rng = createRng(7);
      return Array.from({ length: 20 }, () =>
        simulateCustomer(chain, 110, pickCustomerType(rng), rng),
      );
    };
    expect(run()).toEqual(run());
  });
});

describe('pickCustomerType', () => {
  it('sends every type, tourists most often', () => {
    const rng = createRng(3);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 5_000; i++) {
      const type = pickCustomerType(rng);
      counts[type] = (counts[type] ?? 0) + 1;
    }
    // Weights 5 / 2 / 3 out of 10.
    expect(counts.tourist / 5_000).toBeCloseTo(0.5, 1);
    expect(counts.collector / 5_000).toBeCloseTo(0.2, 1);
    expect(counts.bargainHunter / 5_000).toBeCloseTo(0.3, 1);
  });
});

describe('decisionLine', () => {
  it('says what the customer thinks', () => {
    expect(decisionLine('steal', 'steal')).toBe('What a steal!');
    expect(decisionLine('fair', 'wantsIt')).toBe('Fair price.');
    expect(decisionLine('pricey', 'wantsIt')).toBe("Pricey, but I'll take it.");
    expect(decisionLine('fair', 'tooMuch')).toBe('Fair. Not today.');
    expect(decisionLine('pricey', 'tooMuch')).toBe('Hmm, pricey...');
    expect(decisionLine('fair', 'notMyThing')).toBe('Fair. Not my thing.');
    expect(decisionLine('tooPricey', 'tooPricey')).toBe('Way too pricey!');
  });
});

describe('shop upgrades (P3)', () => {
  it('Glass Cabinet: twice the collector weight', () => {
    expect(customerShare('collector')).toBeCloseTo(0.2);
    expect(customerShare('collector', { collectorWeight: 2 })).toBeCloseTo(
      1 / 3,
    );
    const shares = CUSTOMER_TYPE_IDS.map((t) =>
      customerShare(t, { collectorWeight: 2 }),
    );
    expect(shares.reduce((a, b) => a + b)).toBeCloseTo(1);
  });

  it('Glass Cabinet: more collectors walk in', () => {
    const count = (collectorWeight: number) => {
      const rng = createRng(3);
      let collectors = 0;
      for (let i = 0; i < 3_000; i++) {
        if (pickCustomerType(rng, { collectorWeight }) === 'collector') {
          collectors++;
        }
      }
      return collectors / 3_000;
    };
    expect(count(1)).toBeCloseTo(0.2, 1);
    expect(count(2)).toBeCloseTo(1 / 3, 1);
  });

  it('Velvet Displays: a pricey price becomes fair', () => {
    // $115 for the $100 chain: 115% is pricey, but 115/110 = 105% is fair.
    expect(simulateCustomer(chain, 115, 'tourist', rngOf(0.99)).reaction).toBe(
      'pricey',
    );
    const velvet = simulateCustomer(chain, 115, 'tourist', rngOf(0.99), 0.1);
    expect(velvet.reaction).toBe('fair');
    expect(velvet.ratio).toBeCloseTo(115 / 110);
  });

  it('Velvet Displays: customers buy more often at the same price', () => {
    const plain = simulateCustomer(chain, 120, 'tourist', rngOf(0.5));
    const velvet = simulateCustomer(chain, 120, 'tourist', rngOf(0.5), 0.1);
    expect(velvet.chance).toBeGreaterThan(plain.chance);
  });
});
