import Phaser from 'phaser';
import './style.css';
import { BootScene } from './scenes/BootScene';
import { integerZoom } from './systems/scaling';

// The game is drawn at a small fixed size (480x270, 16:9) and then scaled up by
// a whole number (see systems/scaling.ts). 480x270 x4 = 1920x1080, so on a 1080p
// screen every game pixel becomes an exact 4x4 block of screen pixels.
const GAME_WIDTH = 480;
const GAME_HEIGHT = 270;

const currentZoom = () =>
  integerZoom(
    window.innerWidth,
    window.innerHeight,
    GAME_WIDTH,
    GAME_HEIGHT,
    window.devicePixelRatio,
  );

const game = new Phaser.Game({
  type: Phaser.AUTO, // WebGL when available, Canvas as a fallback
  parent: 'app',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#14181c',
  pixelArt: true, // nearest-neighbour scaling: pixels stay hard squares, no blur
  roundPixels: true, // snap sprites to whole pixels so they never land "between" pixels
  scale: {
    // NONE = Phaser doesn't pick the size; we set a whole-number zoom ourselves.
    mode: Phaser.Scale.NONE,
    zoom: currentZoom(),
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene],
});

// Recalculate when the window is resized or moved to a screen with a different
// pixel density.
window.addEventListener('resize', () => game.scale.setZoom(currentZoom()));
