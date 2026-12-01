import Phaser from 'phaser';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { MIN_WIDTH, safeArea } from './layout';
import { onLayout } from './resize';
import { fadeIn } from './transition';

const PANEL_WIDTH = 240;

export interface PlaceholderScreenOptions {
  title: string;
  /** Short lines of text under the title. */
  lines?: string[];
  buttons: { label: string; onClick: () => void }[];
  /** Background colour, different per screen so you can tell them apart. */
  background: number;
}

/**
 * Builds a temporary screen: a title, a few lines of text and a column of
 * buttons, centred in the safe area, with keyboard control and a fade-in.
 * Later tasks replace each scene's placeholder with the real thing.
 */
export function buildPlaceholderScreen(
  scene: Phaser.Scene,
  options: PlaceholderScreenOptions,
): void {
  // The camera background fills the whole screen at any size.
  scene.cameras.main.setBackgroundColor(options.background);

  // Everything sits in a container placed on the safe area, so children use
  // simple 0..480 x 0..270 coordinates.
  const content = scene.add.container();

  // A window from above the title to just under the last button.
  const lastButtonBottom = 160 + (options.buttons.length - 1) * 28;
  content.add(
    new Panel(
      scene,
      (MIN_WIDTH - PANEL_WIDTH) / 2,
      40,
      PANEL_WIDTH,
      lastButtonBottom + 14 - 40,
    ),
  );

  const title = scene.add
    .bitmapText(0, 56, PIXEL_FONT, options.title, 16)
    .setTint(COLORS.gold);
  centreX(title);
  content.add(title);

  (options.lines ?? []).forEach((line, i) => {
    const text = scene.add
      .bitmapText(0, 88 + i * 12, PIXEL_FONT, line)
      .setTint(COLORS.textDim);
    centreX(text);
    content.add(text);
  });

  const buttons = options.buttons.map(
    ({ label, onClick }, i) =>
      new Button(scene, MIN_WIDTH / 2, 150 + i * 28, { label, onClick }),
  );
  content.add(buttons);
  new Menu(scene, buttons);

  onLayout(scene, (width, height) => {
    const safe = safeArea(width, height);
    content.setPosition(safe.x, safe.y);
  });
  fadeIn(scene);
}

/** Centre text horizontally in the safe area, on a whole pixel. */
function centreX(text: Phaser.GameObjects.BitmapText): void {
  text.x = Math.floor((MIN_WIDTH - text.width) / 2);
}
