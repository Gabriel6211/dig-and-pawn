import Phaser from 'phaser';
import './style.css';
import { BootScene } from './scenes/BootScene';

// The game is drawn at a small fixed size (480x270, 16:9) and then scaled up to
// fit the window. 480x270 x4 = 1920x1080, so on a 1080p screen every game pixel
// becomes an exact 4x4 block of screen pixels.
new Phaser.Game({
  type: Phaser.AUTO, // WebGL when available, Canvas as a fallback
  parent: 'app',
  width: 480,
  height: 270,
  backgroundColor: '#14181c',
  pixelArt: true, // nearest-neighbour scaling: pixels stay hard squares, no blur
  roundPixels: true, // snap sprites to whole pixels so they never land "between" pixels
  scale: {
    mode: Phaser.Scale.FIT, // grow as big as possible while keeping 16:9
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene],
});
