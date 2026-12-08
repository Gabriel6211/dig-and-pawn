import Phaser from 'phaser';
import './style.css';
import { installDebugPanel } from './debug/debugPanel';
import { BagScene } from './scenes/BagScene';
import { BookScene } from './scenes/BookScene';
import { BootScene } from './scenes/BootScene';
import { CharacterScene } from './scenes/CharacterScene';
import { ConfirmScene } from './scenes/ConfirmScene';
import { CreditsScene } from './scenes/CreditsScene';
import { DetectorsScene } from './scenes/DetectorsScene';
import { DigScene } from './scenes/DigScene';
import { LocationSelectScene } from './scenes/LocationSelectScene';
import { PauseScene } from './scenes/PauseScene';
import { PreloadScene } from './scenes/PreloadScene';
import { RunScene } from './scenes/RunScene';
import { RunSummaryScene } from './scenes/RunSummaryScene';
import { SceneKey } from './scenes/sceneKeys';
import { SettingsScene } from './scenes/SettingsScene';
import { ShopScene } from './scenes/ShopScene';
import { TitleScene } from './scenes/TitleScene';
import { HintScene } from './scenes/HintScene';
import { UIScene } from './scenes/UIScene';
import { UpgradesScene } from './scenes/UpgradesScene';
import { RotateScene } from './scenes/RotateScene';
import { OtherTabScene } from './scenes/OtherTabScene';
import { watchBrowser } from './scenes/browserWatch';
import { MIN_HEIGHT, MIN_WIDTH } from './scenes/layout';
import { setLanguage } from './i18n';
import { gameStore } from './systems/gameStore';
import { computeViewport } from './systems/scaling';
import { watchCursor } from './ui/clickable';
import { watchFullscreen } from './ui/fullscreen';
import { applyPixelCursor } from './ui/cursor';
import { watchPointerType } from './ui/touch';

// The game is drawn small and scaled up by a whole number so every game pixel
// is the same size (see systems/scaling.ts). 960x540 is the MINIMUM area: when
// the window has extra room, the game area grows to fill it instead of leaving
// black borders. On a fullscreen 1080p monitor it's exactly 960x540 at 2x (F8: half-size pixels, like Graveyard Keeper).
const currentViewport = () => {
  // Not window.innerWidth/Height: those drop fractions, which browser zoom and
  // Windows display scaling cause, and would leave a thin line uncovered.
  const { width, height } = document.documentElement.getBoundingClientRect();
  return computeViewport(
    width,
    height,
    MIN_WIDTH,
    MIN_HEIGHT,
    window.devicePixelRatio,
  );
};

const start = currentViewport();
const game = new Phaser.Game({
  type: Phaser.AUTO, // WebGL when available, Canvas as a fallback
  parent: 'app',
  width: start.width,
  height: start.height,
  backgroundColor: '#14181c',
  pixelArt: true, // nearest-neighbour scaling: pixels stay hard squares, no blur
  roundPixels: true, // snap sprites to whole pixels so they never land "between" pixels
  scale: {
    // NONE = Phaser doesn't pick the size; we set size and zoom ourselves.
    mode: Phaser.Scale.NONE,
    zoom: start.zoom,
    // We place the canvas too (placeCanvas). Phaser's centring would split the
    // sliver that hangs off the window and can uncover a line along an edge.
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  // Arcade Physics: simple box collisions (the player against water and
  // rocks in the Run scene). fixedStep false = move by the real frame time,
  // so walking stays smooth on 120 Hz screens too, not just 60 Hz ones.
  physics: {
    default: 'arcade',
    arcade: { fixedStep: false },
  },
  // Two touches at once (M2): one thumb walks with the joystick while the
  // other presses Dig or a button. Phaser follows one touch unless told more;
  // the mouse has its own pointer on top of these.
  input: { activePointers: 2 },
  // The first scene in the list starts automatically. Scenes later in the list
  // draw on top of earlier ones, so the HUD overlay (UIScene) goes last.
  scene: [
    BootScene,
    PreloadScene,
    TitleScene,
    CreditsScene,
    CharacterScene,
    ShopScene,
    UpgradesScene,
    DetectorsScene,
    BookScene,
    LocationSelectScene,
    RunScene,
    RunSummaryScene,
    DigScene,
    BagScene,
    ConfirmScene,
    UIScene,
    HintScene, // the tutorial's bubbles (R2)
    PauseScene, // over everything, the HUD included
    SettingsScene,
    new ConfirmScene(SceneKey.MenuConfirm),
    RotateScene, // "turn your phone sideways", over everything (M1)
    OtherTabScene, // another tab took over the save: over everything
  ],
});

// Text follows the saved language; English until the player picks another
// in Settings (the browser's language is ignored on purpose).
gameStore.subscribe(({ settings }) => {
  const language = settings.language ?? 'en';
  setLanguage(language);
  document.documentElement.lang = language;
});

watchCursor(game); // the hand over clickable things

const placeCanvas = ({ left, top }: { left: number; top: number }) => {
  game.canvas.style.marginLeft = `${left}px`;
  game.canvas.style.marginTop = `${top}px`;
};
game.events.once(Phaser.Core.Events.READY, () => {
  placeCanvas(start);
  game.scale.refresh(); // clicks are mapped from where the canvas is now
});

// On window resize (or moving to a screen with a different pixel density):
// resize the game area, then set the zoom. setZoom must come last because it
// recalculates the canvas's on-screen size; resize alone sometimes doesn't.
const fitWindow = () => {
  const viewport = currentViewport();
  placeCanvas(viewport);
  game.scale.resize(viewport.width, viewport.height);
  game.scale.setZoom(viewport.zoom);
  applyPixelCursor(game); // keep the cursor's pixels the game's size
};
window.addEventListener('resize', fitWindow);
// Phones (M1): turning the phone, or the address bar sliding in or out,
// doesn't always fire 'resize' on iOS. Fitting again at the same size is
// harmless: Phaser skips a resize that changes nothing.
window.addEventListener('orientationchange', fitWindow);
window.visualViewport?.addEventListener('resize', fitWindow);
watchPointerType(); // touch or mouse? (M1, see ui/touch.ts)
watchFullscreen(); // phones: the first tap hides the address bar (ui/fullscreen.ts)
watchBrowser(game); // rotate screen, pause when hidden, iPhone audio (M1)

// Autosave (scene changes also save, see scenes/transition.ts):
// - blur: the player switched to another window or tab.
// - pagehide: the page is being closed or reloaded. Without it, a change made
//   just before pressing reload would be lost.
window.addEventListener('blur', () => gameStore.save());
window.addEventListener('pagehide', () => gameStore.save());

installDebugPanel();
