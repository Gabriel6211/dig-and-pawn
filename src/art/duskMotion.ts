import type { ArtRect } from './duskBeachData';

/*
 * How the dusk beach moves. Every function takes the time in milliseconds and
 * moves things by whole art blocks (4 px), so it still reads as pixel art.
 */

const TURN = Math.PI * 2;

/** A steady pseudo-random number, 0 to 1, for a spot in the art. */
export function spotSeed(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/** Where a cloud is in a lane `span` wide that it leaves and re-enters. */
export function wrapCloud(x: number, cloudWidth: number, screenWidth: number) {
  const span = screenWidth + cloudWidth;
  return ((((x + cloudWidth) % span) + span) % span) - cloudWidth;
}

/** A star or sparkle at `time`: whole, shrunk towards its centre, or gone. */
export function twinkle(
  [x, y, w, h, key]: ArtRect,
  time: number,
): ArtRect | null {
  // From the centre, so both arms of a cross shrink together.
  const seed = spotSeed(x + w / 2, y + h / 2);
  const period = 2400 + seed * 3200;
  const phase = (time / period + seed * 7) % 1;
  if (phase > 0.24) return [x, y, w, h, key];
  if (w === 4 && h === 4) return null;
  // A cross loses the ends of its arms, then comes back.
  const cut = phase > 0.08 && phase < 0.16 ? 8 : 4;
  const dx = Math.min(cut, (w - 4) / 2);
  const dy = Math.min(cut, (h - 4) / 2);
  return [x + dx, y + dy, w - 2 * dx, h - 2 * dy, key];
}

/** A glint on the sea: slides a block each way, and sinks now and then. */
export function seaGlint(
  [x, y, w, h, key]: ArtRect,
  time: number,
): ArtRect | null {
  const seed = spotSeed(x, y);
  const phase = (time / (3000 + seed * 2500) + seed * 5) % 1;
  if (phase < 0.2) return null;
  return [x + 4 * Math.round(Math.sin(phase * TURN)), y, w, h, key];
}

/** How far a row of the sun's reflection sways sideways. */
export function reflectionSway(y: number, time: number): number {
  return 4 * Math.round(1.3 * Math.sin((time / 2600) * TURN + y / 9));
}

/** How far the foam has run up the sand (0, 4 or 8) in a 16 px column. */
export function foamReach(column: number, time: number): number {
  // 20 columns a wave: three fit the 960 px art, so repeats join up.
  const wave = Math.cos((time / 5200) * TURN - (column / 20) * TURN);
  return 4 * Math.round(1 - wave);
}
