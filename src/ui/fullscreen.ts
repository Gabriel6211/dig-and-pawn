import { isTouchDevice } from './touch';

/**
 * Fullscreen on phones and tablets: hides the browser's address bar, which in
 * landscape takes a big slice of a phone's short screen.
 *
 * Browsers only allow fullscreen right after a tap or key press, so it can't
 * happen on load: the first tap on a touch device asks for it, and so does
 * the next tap after the browser left it (e.g. Android's back gesture).
 * Turning it off in Settings stops that until it's turned on again there.
 *
 * iPhone Safari has no fullscreen for pages at all (fullscreenEnabled is
 * false); there the game goes fullscreen when opened from the Home Screen
 * (Share > Add to Home Screen), thanks to the manifest and meta tags in
 * index.html. iPad Safari does support it.
 */
export function shouldAutoFullscreen(state: {
  touchDevice: boolean;
  fullscreenEnabled: boolean;
  alreadyFullscreen: boolean;
  turnedOffInSettings: boolean;
}): boolean {
  return (
    state.touchDevice &&
    state.fullscreenEnabled &&
    !state.alreadyFullscreen &&
    !state.turnedOffInSettings
  );
}

let turnedOffInSettings = false;

/** Enters fullscreen and, where the browser allows, locks landscape. */
export function enterFullscreen(): Promise<void> {
  return document.documentElement
    .requestFullscreen({ navigationUI: 'hide' })
    .then(() => {
      // Android Chrome turns the phone to landscape and keeps it there.
      // Not in every browser's types, and refused outside fullscreen or on
      // desktops: a nicety, never an error.
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      orientation.lock?.('landscape').catch(() => {});
    });
}

/** The Settings button: on or off, remembered for the auto-fullscreen tap. */
export function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) {
    turnedOffInSettings = true;
    return document.exitFullscreen();
  }
  turnedOffInSettings = false;
  return enterFullscreen();
}

/** Starts asking for fullscreen on taps (see above). Call once at start-up. */
export function watchFullscreen(): void {
  window.addEventListener(
    'pointerup', // a tap's end counts as a user gesture; its start doesn't
    () => {
      const wanted = shouldAutoFullscreen({
        touchDevice: isTouchDevice(),
        fullscreenEnabled: document.fullscreenEnabled,
        alreadyFullscreen: document.fullscreenElement !== null,
        turnedOffInSettings,
      });
      if (wanted) {
        enterFullscreen().catch((error: unknown) =>
          console.warn('[fullscreen] refused', error),
        );
      }
    },
    { capture: true, passive: true },
  );
}
