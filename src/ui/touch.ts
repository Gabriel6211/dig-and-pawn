/**
 * Is the player using touch (M1)? For the touch controls (M2) and touch
 * wording (M3).
 *
 * The last press decides: a laptop with a touch screen counts as touch only
 * while it's being touched. Before any press, a device whose main pointer is
 * coarse (a finger, not a mouse) counts as touch.
 */
export function decideTouch(
  lastPointerType: string | null,
  coarsePointer: boolean,
): boolean {
  return lastPointerType ? lastPointerType === 'touch' : coarsePointer;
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

let lastPointerType: string | null = null;

/** Starts remembering the last press's pointer type. Call once at start-up. */
export function watchPointerType(): void {
  window.addEventListener(
    'pointerdown',
    (event) => (lastPointerType = event.pointerType),
    { capture: true, passive: true },
  );
}

const matches = (query: string) =>
  typeof window.matchMedia === 'function' && window.matchMedia(query).matches;

/** True while the player plays by touch (see decideTouch). */
export function usingTouch(): boolean {
  return decideTouch(lastPointerType, matches('(pointer: coarse)'));
}

/** True on a phone or tablet: the device has a touch screen as its main input. */
export function isTouchDevice(): boolean {
  return navigator.maxTouchPoints > 0 && matches('(pointer: coarse)');
}
