/**
 * Is the player using touch (M1)? For the touch controls (M2) and touch
 * wording (M3).
 *
 * The last press decides: a laptop with a touch screen counts as touch only
 * while it's being touched, and a key press (M2) counts as not touch, so the
 * touch controls hide when a keyboard is used. Before any press, a device
 * whose main pointer is coarse (a finger, not a mouse) counts as touch.
 * `lastInput` is a pointer type ('touch', 'mouse', 'pen') or 'keyboard'.
 */
export function decideTouch(
  lastInput: string | null,
  coarsePointer: boolean,
): boolean {
  return lastInput ? lastInput === 'touch' : coarsePointer;
}

/**
 * Whether to ask the player to turn the device sideways: the game is wide, and
 * held upright a phone shows it as a thin strip. Only on touch devices: a tall
 * desktop window is a choice, not a phone held the wrong way.
 */
export function needsRotate(
  width: number,
  height: number,
  touchDevice: boolean,
): boolean {
  return touchDevice && height > width;
}

let lastInput: string | null = null;

/**
 * Starts remembering the last press's kind: its pointer type, or 'keyboard'.
 * Call once at start-up.
 */
export function watchPointerType(): void {
  const options = { capture: true, passive: true };
  window.addEventListener(
    'pointerdown',
    (event) => (lastInput = event.pointerType),
    options,
  );
  window.addEventListener('keydown', () => (lastInput = 'keyboard'), options);
}

// No window in the unit tests.
const matches = (query: string) =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(query).matches;

/** True while the player plays by touch (see decideTouch). */
export function usingTouch(): boolean {
  return decideTouch(lastInput, matches('(pointer: coarse)'));
}

/** True on a phone or tablet: the device has a touch screen as its main input. */
export function isTouchDevice(): boolean {
  return navigator.maxTouchPoints > 0 && matches('(pointer: coarse)');
}
