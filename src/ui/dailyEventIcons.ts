import type { DailyEventId } from '../types/dailyEvents';
import { SHOP_THEME as T, type PixelIcon } from './shopTheme';

const SEA = 0x4fa3d8;
const CLOUD = 0xd3dbea;

/** Each daily event's icon (P8), on the same 8x8 grid as the plaque's sun. */
export const DAILY_EVENT_ICONS: Record<DailyEventId, PixelIcon> = {
  // A coin left on the sand by the retreating waves.
  'low-tide': {
    size: 8,
    rects: [
      [0, 1, 2, 1, SEA],
      [2, 0, 2, 1, SEA],
      [4, 1, 2, 1, SEA],
      [6, 0, 2, 1, SEA],
      [0, 2, 8, 1, SEA],
      [0, 5, 8, 3, 0xd9b377],
      [3, 4, 3, 2, T.gold],
    ],
  },
  // A cloud and three drops.
  rain: {
    size: 8,
    rects: [
      [2, 0, 4, 2, CLOUD],
      [0, 2, 8, 2, CLOUD],
      [1, 5, 1, 2, SEA],
      [4, 5, 1, 2, SEA],
      [6, 6, 1, 2, SEA],
    ],
  },
  // A line of bunting.
  festival: {
    size: 8,
    rects: [
      [0, 1, 8, 1, T.text],
      [0, 2, 2, 2, 0xd9574a],
      [0, 4, 1, 1, 0xd9574a],
      [3, 2, 2, 2, T.gold],
      [3, 4, 1, 1, T.gold],
      [6, 2, 2, 2, SEA],
      [6, 4, 1, 1, SEA],
    ],
  },
  // A four-leaf clover.
  'lucky-ground': {
    size: 8,
    rects: [
      [1, 0, 2, 3, 0x6cc04a],
      [0, 1, 3, 2, 0x6cc04a],
      [5, 0, 2, 3, 0x6cc04a],
      [5, 1, 3, 2, 0x6cc04a],
      [0, 4, 3, 2, 0x4f9a38],
      [5, 4, 3, 2, 0x4f9a38],
      [3, 3, 2, 1, 0x4f9a38],
      [4, 4, 1, 4, 0x3a7a2c],
    ],
  },
};
