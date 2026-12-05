/**
 * The signal ring's shape and pulse (SIGNAL), as pure functions so they can
 * be tested without Phaser. The ring is drawn in src/ui/signalRing.ts.
 *
 * The ring lies flat on the ground around the player's feet, like the
 * detector's coil lighting up: dim and slow when a signal is faint, bright
 * and fast up close, gold when you can dig.
 */

/** Half-width and half-height of the ring, in game pixels (seen from above at an angle). */
export const RING_RX = 34;
export const RING_RY = 13;

/**
 * The pixels of a one-pixel ellipse outline centred on 0,0, with no gaps and
 * no doubled pixels: each column gets its top and bottom pixel, and steep
 * parts at the sides are filled down row by row.
 */
export function ringPixels(rx: number, ry: number): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  const add = (x: number, y: number) => {
    const key = `${x},${y}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push([x, y]);
  };
  const yAt = (x: number) =>
    Math.round(ry * Math.sqrt(Math.max(0, 1 - (x * x) / (rx * rx))));
  for (let x = -rx; x <= rx; x++) {
    const y = yAt(x);
    // Near the sides the outline is steep: fill down to one row short of the
    // next column in (towards the middle), so the line has no gaps.
    const inner = x === 0 ? y : yAt(x - Math.sign(x));
    for (let yy = y; yy <= Math.max(y, inner - 1); yy++) {
      add(x, yy);
      add(x, -yy);
    }
  }
  return out;
}

/**
 * How visible the ring is: hidden with no signal; otherwise it breathes once
 * per beep (`periodMs`, the detector's beep gap), between a floor that rises
 * with `strength` and full. In dig range it stays fully lit.
 */
export function ringAlpha(
  strength: number,
  canDig: boolean,
  timeMs: number,
  periodMs: number,
): number {
  if (canDig) return 1;
  if (strength <= 0) return 0;
  const floor = 0.35 + 0.45 * Math.min(1, strength);
  const phase = periodMs > 0 ? (timeMs % periodMs) / periodMs : 0;
  // Bright right on the beep, then fades to the floor.
  const glow = 1 - phase;
  return floor + (1 - floor) * glow * glow;
}
