import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { UPGRADE_TRACKS, levelId, type UpgradeTrack } from '../data/upgrades';
import { bagSize } from '../systems/bag';
import { detectorStats } from '../systems/detector';
import { digTools } from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { runDurationMs } from '../systems/run';
import type { GameState } from '../systems/state';
import {
  buyProblem,
  buyUpgrade,
  displaySlotCount,
  trackLevel,
  type BuyProblem,
} from '../systems/upgrades';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { PIXEL_FONT } from '../ui/pixelFont';
import { MIN_WIDTH, safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Safe-area pixels (0..480 x 0..270).
const ROW_X = 40;
const FIRST_ROW_Y = 30;
const ROW_HEIGHT = 36;
const PIP = 6;
const BUY_X = 412;

/** What each track's stat is right now, in words, e.g. "8 bag slots". */
const NOW: Record<string, (state: Readonly<GameState>) => string> = {
  bag: (s) => `${bagSize(s)} bag slots`,
  battery: (s) => `${runDurationMs(s) / 1000} s runs`,
  coil: (s) => `detects ${detectorStats(s).maxDepthCm} cm deep`,
  shovel: (s) => {
    const percent = Math.round((digTools(s).targetWidthMultiplier - 1) * 100);
    return percent > 0 ? `dig zones ${percent}% wider` : 'normal dig zones';
  },
  shelf: (s) => `${displaySlotCount(s)} shelves`,
};

const PROBLEM_TEXT: Record<BuyProblem, string> = {
  unknown: 'That upgrade does not exist.',
  owned: 'Already bought.',
  'needs-previous': 'Buy the level before it first.',
  'not-enough-money': 'Not enough money. Sell more finds!',
};

/**
 * The upgrade list (C9): one row per track with its level, what the next
 * level does and a Buy button. P1 replaces it with the visual tree.
 * Rules live in systems/upgrades.ts; this scene only draws and handles input.
 */
export class UpgradesScene extends Phaser.Scene {
  private content!: Phaser.GameObjects.Container;
  private pips!: Phaser.GameObjects.Graphics;
  private rows: {
    track: UpgradeTrack;
    now: Phaser.GameObjects.BitmapText;
    buy: Button;
  }[] = [];
  private statusText!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SceneKey.Upgrades);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(): void {
    this.rows = [];
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x23262f);
    this.content = this.add.container();

    const title = this.text(0, 10, 'UPGRADES', COLORS.gold);
    title.x = Math.floor((MIN_WIDTH - title.width) / 2);
    this.pips = this.add.graphics();
    this.content.add(this.pips);

    UPGRADE_TRACKS.forEach((track, i) => {
      const y = FIRST_ROW_Y + i * ROW_HEIGHT;
      this.text(ROW_X, y, track.name);
      this.text(ROW_X, y + 10, `Each level: ${track.perLevel}`, COLORS.textDim);
      const now = this.text(ROW_X, y + 20, '', COLORS.textDim);
      const buy = new Button(this, BUY_X, y + 12, {
        label: '',
        width: 88,
        height: 18,
        onClick: () => this.buy(track),
      });
      this.content.add(buy);
      this.rows.push({ track, now, buy });
    });

    this.statusText = this.text(ROW_X, 214, '', COLORS.gold);
    const back = new Button(this, MIN_WIDTH / 2, 252, {
      label: 'Back to shop',
      width: 132,
      height: 16,
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    this.content.add(back);
    new Menu(this, [...this.rows.map((r) => r.buy), back]);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, SceneKey.Shop));

    this.redraw();
    onLayout(this, (width, height) => {
      const safe = safeArea(width, height);
      this.content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
  }

  private buy(track: UpgradeTrack): void {
    const level = trackLevel(gameStore.get(), track.id);
    if (level >= track.costs.length) {
      this.statusText.setText(`${track.name} is maxed out.`);
      return;
    }
    let problem: BuyProblem | null = null;
    gameStore.update((state) => {
      problem = buyUpgrade(state, levelId(track.id, level + 1));
    });
    this.statusText.setText(
      problem
        ? PROBLEM_TEXT[problem]
        : `Bought ${track.name} level ${level + 1}!`,
    );
    if (!problem) playSfx('upgradeBought');
    this.redraw();
  }

  private redraw(): void {
    const state = gameStore.get();
    const g = this.pips.clear();
    this.rows.forEach(({ track, now, buy }, i) => {
      const level = trackLevel(state, track.id);
      const y = FIRST_ROW_Y + i * ROW_HEIGHT;
      // One square per level, left of the name: gold when owned.
      track.costs.forEach((_, l) => {
        g.fillStyle(l < level ? COLORS.gold : COLORS.barEmpty).fillRect(
          ROW_X - 28 + l * (PIP + 2),
          y + 1,
          PIP,
          PIP,
        );
      });
      now.setText(`Now: ${NOW[track.id]?.(state) ?? ''}`);

      if (level >= track.costs.length) {
        buy.setLabel('MAX').setLabelTint(COLORS.textDim);
        return;
      }
      const affordable =
        buyProblem(state, levelId(track.id, level + 1)) === null;
      buy
        .setLabel(`Buy $${track.costs[level]}`)
        .setLabelTint(affordable ? COLORS.text : COLORS.danger);
    });
  }

  private text(
    x: number,
    y: number,
    value: string,
    tint: number = COLORS.text,
  ): Phaser.GameObjects.BitmapText {
    const t = this.add.bitmapText(x, y, PIXEL_FONT, value).setTint(tint);
    this.content.add(t);
    return t;
  }
}
