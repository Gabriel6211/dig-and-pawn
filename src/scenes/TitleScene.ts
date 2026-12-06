import Phaser from 'phaser';
import { version } from '../../package.json';
import { drawDuskBeach } from '../art/duskBeach';
import { playMusic } from '../audio/audio';
import { SHOP_MUSIC } from '../data/sounds';
import { t } from '../i18n';
import { gameStore } from '../systems/gameStore';
import { hasProgress } from '../systems/state';
import { drawPixelIcon } from '../ui/Button';
import { paletteColor } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { createMenuButton, menuIcon, type MenuIcon } from '../ui/menuStyle';
import { blockFontFor, PIXEL_FONT_BLOCK, pixelFontSize } from '../ui/pixelFont';
import { usingTouch } from '../ui/touch';
import { askOverMenu } from './ConfirmScene';
import { MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type SettingsData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const LOGO_TOP = 48;
/** Logo font pixels per design pixel (7 of them make a capital). */
const LOGO_SCALE = 10;
/** The logo's copies: offset and colour, bottom one first. */
const LOGO_LAYERS = [
  [8, 8, 'e'],
  [4, 4, 'r'],
  [0, 0, 'Y'],
] as const;
const PRIMARY = { y: 386, width: 340, height: 68, cap: 18, edge: 8, drop: 6 };
const SECONDARY = {
  y: 460,
  width: 186,
  height: 52,
  gap: 16,
  cap: 13,
  edge: 6,
  drop: 4,
  iconPixel: 2,
  /** Icon, its gap and the padding around the label. */
  extra: 60,
};
const STATUS_Y = 498;
/** The beach is redrawn this often: slow steps suit the pixel art. */
const BEACH_STEP_MS = 66;

/**
 * The title screen (R1): Continue, New game, Settings, Credits, over a
 * beach at dusk (A15, the owner's mockup) that gently moves, unless "reduce
 * motion" is on.
 *
 * New game never wipes progress by accident: it asks first (No comes first),
 * and the old game is only replaced once a character is chosen (CharacterScene).
 */
export class TitleScene extends Phaser.Scene {
  private leaving = false;
  private drawBeach: (time: number) => void = () => {};
  private beachDrawnAt = 0;

  constructor() {
    super(SceneKey.Title);
  }

  create(): void {
    this.leaving = false;
    const k = uiScale(this.scale.width, this.scale.height);
    const s = (n: number) => px(n, k);
    playMusic(SHOP_MUSIC);
    const beach = this.add.graphics();
    const content = this.add.container();
    const centred = (
      y: number,
      value: string,
      tint: number,
      size: number,
      font: string,
      spacing = 0,
    ) => {
      const label = this.add
        .bitmapText(0, y, font, value, size)
        .setLetterSpacing(spacing)
        .setTint(tint);
      label.x = Math.floor((s(MIN_WIDTH) - label.width) / 2);
      content.add(label);
      return label;
    };

    // The logo: big letters over their stacked hard shadows, lowest first.
    const logoScale = Math.floor(LOGO_SCALE * k);
    for (const [dx, dy, color] of LOGO_LAYERS) {
      const layer = centred(
        s(LOGO_TOP) + s(dy),
        'DIG & PAWN',
        paletteColor(color),
        pixelFontSize(logoScale),
        PIXEL_FONT_BLOCK,
      );
      layer.x += s(dx);
    }
    const tag = blockFontFor(13 * k);
    for (const [drop, color] of [
      [s(2), 'e'],
      [0, 's'],
    ] as const) {
      const layer = centred(
        s(LOGO_TOP) + 7 * logoScale + s(30) + drop,
        t('title.tagline'),
        paletteColor(color),
        tag.size,
        tag.font,
        s(1),
      );
      layer.x += drop;
    }

    const { money, day } = gameStore.get();
    const progress = hasProgress(gameStore.get());
    const recovered = gameStore.loadStatus === 'recovered' && !progress;
    const small = blockFontFor(10 * k);
    centred(
      s(STATUS_Y),
      recovered ? t('title.saveUnreadable') : '',
      paletteColor('R'),
      small.size,
      small.font,
    );

    // The mockup shows a first visit; with a game saved, Continue is the big
    // button and New game joins the row below it.
    const newGame = () => this.askNewGame();
    const primary = createMenuButton(this, s(MIN_WIDTH / 2), s(PRIMARY.y), k, {
      ...PRIMARY,
      label: t(progress ? 'title.continue' : 'title.newGame'),
      subtitle: progress ? t('title.progress', { day, money }) : undefined,
      look: 'orange',
      block: true,
      icon: progress ? 'play' : 'shovel',
      onClick: progress ? () => this.leave(SceneKey.Shop, {}) : newGame,
    });
    const row: [string, MenuIcon, () => void][] = [
      [t('title.settings'), 'gear', () => this.openSettings()],
      [t('title.credits'), 'star', () => this.leave(SceneKey.Credits)],
    ];
    if (progress) row.unshift([t('title.newGame'), 'shovel', newGame]);
    // As wide as the mockup, or wider when a translation needs it.
    const rowFont = blockFontFor(SECONDARY.cap * k);
    const measure = this.make.bitmapText(
      { font: rowFont.font, size: rowFont.size },
      false,
    );
    const widest = Math.max(
      ...row.map(([label]) => measure.setText(label).width),
    );
    measure.destroy();
    const width = Math.max(
      SECONDARY.width,
      2 * Math.ceil((widest / k + SECONDARY.extra) / 2),
    );
    const step = width + SECONDARY.gap;
    const buttons = [
      primary,
      ...row.map(([label, icon, onClick], i) =>
        createMenuButton(
          this,
          s(MIN_WIDTH / 2 + (i - (row.length - 1) / 2) * step),
          s(SECONDARY.y),
          k,
          {
            ...SECONDARY,
            width,
            label,
            icon,
            look: 'wood',
            block: true,
            onClick,
          },
        ),
      ),
    ];
    content.add(buttons);

    // The pixel arrow left of the selected button.
    const arrow = this.add.graphics().setVisible(false);
    const arrowPixel = Math.max(1, Math.round(3 * k));
    drawPixelIcon(arrow, menuIcon('play', paletteColor('e')), 0, 0, arrowPixel);
    content.add(arrow);
    const placeArrow = () => {
      const lit = buttons.find((button) => button.isFocused);
      // The row's buttons stand side by side, so only the first has room.
      arrow.setVisible(lit === primary || lit === buttons[1]);
      if (!lit) return;
      arrow.setPosition(
        lit.x - Math.floor(lit.width / 2) - s(20) - 5 * arrowPixel,
        lit.y - 4 * arrowPixel,
      );
    };
    for (const button of buttons) button.on('focuschange', placeArrow);
    new Menu(this, buttons);

    const corner = (value: string) =>
      this.add
        .bitmapText(0, 0, small.font, value, small.size)
        .setTint(paletteColor('o'));
    const versionText = corner(`v${version}`);
    // Touch has no arrows or Enter to mention (M3).
    const hintText = corner(usingTouch() ? '' : t('title.hint'));

    // The F9 debug panel can import or reset a save while this is open.
    const unsubscribe = gameStore.subscribe(() => {
      if (!this.leaving) this.scene.restart();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    this.drawBeach = (time) => {
      this.beachDrawnAt = time;
      const still = gameStore.get().settings.reduceMotion;
      const { width, height } = this.scale;
      drawDuskBeach(beach, width, height, k, still ? null : time);
    };
    onLayout(this, (width, height) => {
      if (Math.abs(uiScale(width, height) - k) > 0.001) {
        // Not while fading out: a restart would cancel the fade.
        if (!this.leaving) this.scene.restart();
        return;
      }
      const safe = safeArea(width, height, k);
      content.setPosition(safe.x, safe.y);
      this.drawBeach(this.game.loop.time);
      const cornerY = height - s(10) - small.height;
      versionText.setPosition(s(20), cornerY);
      hintText.setPosition(width - s(20) - Math.ceil(hintText.width), cornerY);
    });
    fadeIn(this);
  }

  update(time: number): void {
    if (time - this.beachDrawnAt < BEACH_STEP_MS) return;
    if (gameStore.get().settings.reduceMotion) return;
    this.drawBeach(time);
  }

  private askNewGame(): void {
    if (this.leaving) return;
    const state = gameStore.get();
    if (!hasProgress(state)) {
      this.leave(SceneKey.Character);
      return;
    }
    askOverMenu(
      this,
      {
        title: t('newGame.title'),
        message: t('newGame.message', { day: state.day, money: state.money }),
        yesLabel: t('newGame.yes'),
        noLabel: t('newGame.no'),
        destructive: true,
      },
      () => this.leave(SceneKey.Character),
    );
  }

  private openSettings(): void {
    const data: SettingsData = { returnTo: SceneKey.Title };
    this.leave(SceneKey.Settings, data);
  }

  private leave(key: SceneKey, data?: object): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, key, data);
  }
}
