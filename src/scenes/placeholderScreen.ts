import Phaser from 'phaser';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { PIXEL_FONT } from '../ui/pixelFont';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { fadeIn } from './transition';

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

  // Everything sits in a container placed on the (scaled) safe area, so
  // children use simple 0..960 x 0..540 coordinates times the UI scale k.
  const k = uiScale(scene.scale.width, scene.scale.height);
  const content = scene.add.container();
  /** Centre text horizontally in the scaled safe area, on a whole pixel. */
  const centreX = (text: Phaser.GameObjects.BitmapText) => {
    text.x = Math.floor((px(MIN_WIDTH, k) - text.width) / 2);
  };

  const title = scene.add
    .bitmapText(0, px(112, k), PIXEL_FONT, options.title, fontSize(16, k))
    .setTint(COLORS.gold);
  centreX(title);
  content.add(title);

  (options.lines ?? []).forEach((line, i) => {
    const text = scene.add
      .bitmapText(0, px(176 + i * 24, k), PIXEL_FONT, line, fontSize(8, k))
      .setTint(COLORS.textDim);
    centreX(text);
    content.add(text);
  });

  const buttons = options.buttons.map(
    ({ label, onClick }, i) =>
      new Button(scene, px(MIN_WIDTH / 2, k), px(300 + i * 56, k), {
        label,
        onClick,
        width: px(256, k),
        height: px(40, k),
        fontSize: fontSize(8, k),
      }),
  );
  content.add(buttons);
  new Menu(scene, buttons);

  onLayout(scene, (width, height) => {
    // A different UI scale means different sizes: rebuild the screen.
    if (Math.abs(uiScale(width, height) - k) > 0.001) {
      scene.scene.restart();
      return;
    }
    const safe = safeArea(width, height, k);
    content.setPosition(safe.x, safe.y);
  });
  fadeIn(scene);
}
