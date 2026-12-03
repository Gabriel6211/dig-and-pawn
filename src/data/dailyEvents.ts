import type { DailyEventDef, DailyEventId } from '../types/dailyEvents';
import {
  FESTIVAL_CUSTOMERS,
  FESTIVAL_TOURISTS,
  LOW_TIDE_TARGETS,
  LUCKY_GROUND_RARITY,
  RAIN_GROUND,
} from './balance';

/**
 * What can happen on a day (P8). None is ever bad: the player can't avoid
 * the day they get. After changing one, run `npm test`
 * (simulation.test.ts limits how much they speed the game up).
 */
export const DAILY_EVENTS: readonly DailyEventDef[] = [
  {
    id: 'low-tide',
    name: 'Low tide',
    effectText: `+${LOW_TIDE_TARGETS} targets on the Beach`,
    description: `The sea pulls back: ${LOW_TIDE_TARGETS} more targets to find on the Beach.`,
    weight: 1,
    tidalOnly: true,
    effects: [{ stat: 'tidalTargets', add: LOW_TIDE_TARGETS }],
  },
  {
    id: 'rain',
    name: 'After the rain',
    effectText: 'Softer ground, easier digs',
    description: `The ground is soft: the dig cursor is ${Math.round((1 - RAIN_GROUND) * 100)}% slower at every location, so digging is easier.`,
    weight: 1,
    effects: [{ stat: 'groundHardness', multiply: RAIN_GROUND }],
  },
  {
    id: 'festival',
    name: 'Festival day',
    effectText: 'More customers, many tourists',
    description: `A crowd in town: about ${FESTIVAL_CUSTOMERS} more customers visit your shop, and tourists are ${FESTIVAL_TOURISTS} times as likely. A good day to have full shelves.`,
    weight: 1,
    effects: [
      { stat: 'customersPerDay', add: FESTIVAL_CUSTOMERS },
      { stat: 'touristWeight', multiply: FESTIVAL_TOURISTS },
    ],
  },
  {
    id: 'lucky-ground',
    name: 'Lucky ground',
    effectText: 'Better odds of rare finds',
    description:
      'You feel lucky: better odds of rare finds at every location. A good day for a long run.',
    weight: 1,
    effects: [{ stat: 'rareFinds', multiply: LUCKY_GROUND_RARITY }],
  },
];

/** Day 1: an easy first dig, and there's nothing to sell to a festival yet. */
export const FIRST_DAY_EVENT_ID: DailyEventId = 'rain';
