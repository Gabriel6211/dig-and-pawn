/**
 * The location select map (P5), made by the owner with Claude Design (sources
 * in art/worldmap/, whose map.json these numbers come from). Positions are in
 * pixels of the 1920x1080 background. PreloadScene loads every file here.
 *
 * Adding a location: draw `place-<id>.png` and `place-<id>-locked.png`, and
 * add an entry to MAP_PLACES (a test checks every location has one).
 */
export const MAP_PATH = 'assets/worldmap/';

/** The background, and the sea colour its edges end in. */
export const MAP_BACKGROUND = { key: 'worldmap-bg', file: 'map-bg.png' };
/** Where the middle of the island is: this goes in the middle of the free screen. */
export const MAP_CENTRE = { x: 960, y: 540 };

/** A pin's picture; its tip is the middle of its bottom edge. */
export const MAP_PINS = {
  open: { key: 'worldmap-pin', file: 'pin.png' },
  selected: { key: 'worldmap-pin-selected', file: 'pin-selected.png' },
  locked: { key: 'worldmap-pin-locked', file: 'pin-locked.png' },
} as const;

export interface MapPlace {
  /** The landmark's top-left corner. */
  landmark: { x: number; y: number };
  /** Where the pin's tip points. */
  pin: { x: number; y: number };
  /** The middle of the name plate. */
  label: { x: number; y: number };
}

/** Where each location is on the map, by location id. */
export const MAP_PLACES: Readonly<Record<string, MapPlace>> = {
  beach: {
    landmark: { x: 686, y: 622 },
    pin: { x: 742, y: 630 },
    label: { x: 742, y: 734 },
  },
  battlefield: {
    landmark: { x: 872, y: 516 },
    pin: { x: 930, y: 524 },
    label: { x: 930, y: 624 },
  },
  ruins: {
    landmark: { x: 1074, y: 380 },
    pin: { x: 1130, y: 388 },
    label: { x: 1130, y: 500 },
  },
};

/** A location's landmark picture: its texture key and file. */
export function placeArt(
  locationId: string,
  locked: boolean,
): { key: string; file: string } {
  const name = `place-${locationId}${locked ? '-locked' : ''}`;
  return { key: `worldmap-${name}`, file: `${name}.png` };
}

export interface MapAnimation {
  key: string;
  file: string;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  x: number;
  y: number;
  /** Plays only while this location is unlocked; left out = always. */
  locationId?: string;
}

/** Small looping animations. Each one's first frame is the still picture. */
export const MAP_ANIMATIONS: readonly MapAnimation[] = [
  {
    key: 'worldmap-foam',
    file: 'anim-beach-foam.png',
    frameWidth: 96,
    frameHeight: 28,
    fps: 4,
    x: 596,
    y: 724,
  },
  {
    key: 'worldmap-door',
    file: 'anim-ruins-door.png',
    frameWidth: 20,
    frameHeight: 22,
    fps: 5,
    x: 1120,
    y: 402,
    locationId: 'ruins',
  },
];
