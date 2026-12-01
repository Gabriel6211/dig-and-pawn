import type { PixelMap } from './palette';

/**
 * Small UI icons (A7): 8x8, about the height of a capital letter. They're
 * drawn at the font's pixel size (2x at 960x540), so they sit next to text
 * without looking finer or coarser than the letters.
 */
export const UI_ICONS: Readonly<Record<string, PixelMap>> = {
  // A gold coin: bright rim top-left, a raised face, dark rim bottom-right.
  'icon-money': [
    '..oooo..',
    '.oyyyYo.',
    'oyYYYYOo',
    'oyYyYOOo',
    'oyYYYOOo',
    'oYYOOOOo',
    '.oOOOOo.',
    '..oooo..',
  ],
  // Pause: two cream bars with a dark outline, lit from the top-left.
  'icon-pause': [
    'ooo..ooo',
    'oso..oso',
    'oso..oso',
    'oso..oso',
    'oso..oso',
    'oso..oso',
    'oto..oto',
    'ooo..ooo',
  ],
  // A leather satchel: handle, flap and a brass buckle.
  'icon-bag': [
    '..oooo..',
    '.o....o.',
    'oooooooo',
    'otttttdo',
    'obbyYbdo',
    'obbbbbdo',
    'oddddddo',
    'oooooooo',
  ],
  // An hourglass with sand running into the bottom half.
  'icon-time': [
    'oooooooo',
    '.o5555o.',
    '.o4tt4o.',
    '..o44o..',
    '..o4to..',
    '.o4tt4o.',
    '.ottttbo',
    'oooooooo',
  ],
};

/**
 * The mouse pointer, at the game's own pixel size (1x at 960x540): a cream
 * arrow with a dark outline. The tip is the top-left pixel, so the click
 * lands exactly there.
 */
export const CURSOR_MAP: PixelMap = [
  'o..........',
  'oo.........',
  'oso........',
  'osso.......',
  'osWso......',
  'osssso.....',
  'ossssso....',
  'osssssso...',
  'ossssssso..',
  'osssssstto.',
  'osssstooooo',
  'ossotto....',
  'oso.otto...',
  'oo..otto...',
  '.....otto..',
  '.....otto..',
  '......oo...',
];
