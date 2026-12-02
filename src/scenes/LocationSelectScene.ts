import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { LOCATIONS } from '../data/locations';
import { gameStore } from '../systems/gameStore';
import {
  isLocationUnlocked,
  requiredDetectorName,
  unlockLocation,
  unlockProblem,
  type UnlockProblem,
} from '../systems/locations';
import type { LocationDef } from '../types/locations';
import { Button } from '../ui/Button';
import { COLORS, paletteColor } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type RunData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

const BACKGROUND = paletteColor('h');
// Layout in the 960x540 design (F8); px() scales it by the UI scale k.
const ROW_TOP = 60;
const ROW_HEIGHT = 100;
/** Space between the lines of text inside a row. */
const LINE = 20;
const ROW_LEFT = 24;
const ROW_WIDTH = MIN_WIDTH - 2 * ROW_LEFT;
const BUTTON_X = MIN_WIDTH - ROW_LEFT - 112;
const BUTTON_Y = 504;

/** The parts of one location's row that change when money or gear changes. */
interface Row {
  location: LocationDef;
  name: Phaser.GameObjects.BitmapText;
  status: Phaser.GameObjects.BitmapText;
  button: Button;
}

/**
 * Location select (P4): every location in tier order. Go detecting at an
 * unlocked one, or unlock the next with money (and sometimes a detector).
 * A plain list for now; P5 turns it into a map with pins.
 */
export class LocationSelectScene extends Phaser.Scene {
  private rows: Row[] = [];
  /** UI scale (F8): how many times the 960x540 design fits the window. */
  private k = 1;

  constructor() {
    super(SceneKey.LocationSelect);
  }

  create(): void {
    this.rows = [];
    this.k = uiScale(this.scale.width, this.scale.height);
    const p = (length: number) => px(length, this.k);
    this.cameras.main.setBackgroundColor(BACKGROUND);
    const content = this.add.container();

    const title = this.text(0, 12, 'CHOOSE A LOCATION', COLORS.gold);
    title.x = Math.floor((p(MIN_WIDTH) - title.width) / 2);
    const legend = this.text(
      0,
      38,
      'Better places hide more valuable finds, under harder ground.',
      COLORS.textDim,
    );
    legend.x = Math.floor((p(MIN_WIDTH) - legend.width) / 2);
    content.add([title, legend]);

    LOCATIONS.forEach((location, i) => {
      const y = ROW_TOP + i * ROW_HEIGHT;
      const well = new Panel(
        this,
        p(ROW_LEFT),
        p(y),
        p(ROW_WIDTH),
        p(ROW_HEIGHT - 8),
        'inset',
        this.k,
      );
      const x = ROW_LEFT + 12;
      const name = this.text(
        x,
        y + 8,
        `${location.name}  (tier ${location.tier})`,
        COLORS.text,
      );
      const lines = [
        this.text(x, y + 8 + LINE, location.description, COLORS.textDim),
        this.text(x, y + 8 + 2 * LINE, groundLine(location), COLORS.text),
      ];
      const status = this.text(x, y + 8 + 3 * LINE, '', COLORS.textDim);
      const button = new Button(
        this,
        p(BUTTON_X),
        p(y + (ROW_HEIGHT - 8) / 2),
        {
          label: '',
          width: p(192),
          height: p(32),
          fontSize: fontSize(8, this.k),
          onClick: () => this.choose(location),
        },
      );
      content.add([well, name, ...lines, status, button]);
      this.rows.push({ location, name, status, button });
    });

    const back = new Button(this, p(128), p(BUTTON_Y), {
      label: 'Back to shop',
      width: p(224),
      height: p(32),
      fontSize: fontSize(8, this.k),
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    content.add(back);
    new Menu(this, [...this.rows.map((r) => r.button), back]);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') fadeTo(this, SceneKey.Shop);
      };
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }

    // Money can change while this is open (F9 debug panel): keep buttons right.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    this.redraw();
    onLayout(this, (width, height) => {
      // A different UI scale means different sizes: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart();
        return;
      }
      const safe = safeArea(width, height, this.k);
      content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
  }

  /** Go there if it's unlocked, otherwise try to unlock it. */
  private choose(location: LocationDef): void {
    if (isLocationUnlocked(gameStore.get(), location)) {
      const data: RunData = { locationId: location.id };
      fadeTo(this, SceneKey.Run, data);
      return;
    }
    let unlocked = false;
    gameStore.update((s) => {
      unlocked = unlockLocation(s, location.id) === null;
    });
    if (unlocked) playSfx('upgradeBought'); // otherwise the row says why
  }

  /** Each row's button and status line from the current money and gear. */
  private redraw(): void {
    const state = gameStore.get();
    for (const { location, name, status, button } of this.rows) {
      const problem = unlockProblem(state, location.id);
      const open = problem === 'unlocked';
      name.setTint(open ? COLORS.text : COLORS.textDim);
      if (open) {
        button.setLabel('Go detecting').setLabelTint(COLORS.gold);
        status.setText('Unlocked').setTint(COLORS.barFull);
        continue;
      }
      button
        .setLabel(`Unlock $${location.unlockCost}`)
        .setLabelTint(problem === null ? COLORS.barFull : COLORS.danger);
      status.setText(lockedLine(location, problem)).setTint(COLORS.textDim);
    }
  }

  /** Text at design coordinates (960x540) scaled by k; size 8 = body, 16 = heading. */
  private text(
    x: number,
    y: number,
    text: string,
    tint: number,
    size = 8,
  ): Phaser.GameObjects.BitmapText {
    return this.add
      .bitmapText(
        px(x, this.k),
        px(y, this.k),
        PIXEL_FONT,
        text,
        fontSize(size, this.k),
      )
      .setTint(tint);
  }
}

/** The ground and the junk in plain words, e.g. "Soft ground  Lots of junk". */
function groundLine(location: LocationDef): string {
  const h = location.groundHardness;
  const ground =
    h <= 1
      ? 'Soft ground'
      : h <= 1.1
        ? 'Firm ground'
        : h <= 1.2
          ? 'Hard ground'
          : 'Very hard ground';
  const j = location.junkRatio;
  const junk =
    j >= 0.45 ? 'Lots of junk' : j >= 0.35 ? 'Some junk' : 'Little junk';
  return `${ground}  ${junk}`;
}

/** What still stands between the player and a locked location. */
function lockedLine(
  location: LocationDef,
  problem: UnlockProblem | null,
): string {
  const detector = requiredDetectorName(location);
  const needs = detector ? `Needs the ${detector} detector. ` : '';
  switch (problem) {
    case 'previous-tier':
      return `${needs}Unlock tier ${location.tier - 1} first.`;
    case 'needs-detector':
      return `Needs the ${detector} detector (buy it at the shop).`;
    case 'not-enough-money':
      return `${needs}Not enough money yet.`;
    default:
      return needs || 'Ready to unlock.';
  }
}
