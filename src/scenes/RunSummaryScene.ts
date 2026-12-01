import Phaser from 'phaser';
import { sortByRarity } from '../systems/runSummary';
import { conditionLabel } from '../systems/value';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { itemDefOf } from '../ui/itemCard';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { MIN_WIDTH, safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey, type RunSummaryData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

/** The item list: left edge, right edge and row height, in safe-area pixels. */
// Sized for m5x7 (A7): the longest name ("Gold Pocket Watch") ends near
// x 182, "Damaged 59%" near 270, and "LEGENDARY" starts near 344.
const LIST_LEFT = 80;
const LIST_RIGHT = MIN_WIDTH - 80;
const CONDITION_X = 200;
const ROW_HEIGHT = 12;
const LIST_TOP = 64;
/** More rows than this and the rest become "+N more", so the button never moves off-screen. */
const MAX_ROWS = 8;
/** The window's left edge; it's centred, so the right edge mirrors it. */
const PANEL_LEFT = LIST_LEFT - 20;

/**
 * What you found on the run (C7), rarest first, with its total value and the
 * run's stats. The finds are already in the backroom when this opens (see
 * RunScene.endRun()); "Back to shop" just goes back.
 */
export class RunSummaryScene extends Phaser.Scene {
  private summary: RunSummaryData = {
    locationName: '?',
    day: 1,
    items: [],
    stats: { targetsDug: 0, itemsBroken: 0 },
  };

  constructor() {
    super(SceneKey.RunSummary);
  }

  init(data: Partial<RunSummaryData>): void {
    this.summary = {
      locationName: data.locationName ?? '?',
      day: data.day ?? 1,
      items: data.items ?? [],
      stats: data.stats ?? { targetsDug: 0, itemsBroken: 0 },
    };
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x3e2731); // palette 07
    // Everything sits in a container on the safe area, so children use
    // simple 0..480 x 0..270 coordinates.
    const content = this.add.container();
    // One window behind the title, the list and the stats.
    content.add(
      new Panel(this, PANEL_LEFT, 10, MIN_WIDTH - 2 * PANEL_LEFT, 206),
    );
    const text = (x: number, y: number, value: string, tint: number) => {
      const t = this.add.bitmapText(x, y, PIXEL_FONT, value).setTint(tint);
      content.add(t);
      return t;
    };
    const centred = (y: number, value: string, tint: number, size = 8) => {
      const t = this.add
        .bitmapText(0, y, PIXEL_FONT, value, size)
        .setTint(tint);
      t.x = Math.floor((MIN_WIDTH - t.width) / 2);
      content.add(t);
    };
    /** Text whose right edge is at `right`, on a whole pixel. */
    const rightAligned = (
      right: number,
      y: number,
      value: string,
      tint: number,
    ) => {
      const t = text(0, y, value, tint);
      t.x = Math.floor(right - t.width);
    };

    const { items, stats } = this.summary;
    centred(20, 'RUN SUMMARY', COLORS.gold, 16);
    centred(
      42,
      `Day ${this.summary.day} - ${this.summary.locationName}`,
      COLORS.textDim,
    );

    const sorted = sortByRarity(items);
    if (sorted.length === 0) {
      centred(LIST_TOP, 'Your bag was empty.', COLORS.textDim);
    }
    const shown = sorted.length > MAX_ROWS ? MAX_ROWS - 1 : sorted.length;
    sorted.slice(0, shown).forEach((item, i) => {
      const y = LIST_TOP + i * ROW_HEIGHT;
      const def = itemDefOf(item);
      text(LIST_LEFT, y, def.name, RARITY_COLORS[def.rarity]);
      text(
        CONDITION_X,
        y,
        `${conditionLabel(item.condition)} ${item.condition}%`,
        COLORS.textDim,
      );
      // Values are hidden until customers teach them (C8): show the rarity.
      rightAligned(LIST_RIGHT, y, def.rarity.toUpperCase(), COLORS.textDim);
    });
    let rows = Math.max(1, shown);
    if (sorted.length > shown) {
      text(
        LIST_LEFT,
        LIST_TOP + shown * ROW_HEIGHT,
        `+${sorted.length - shown} more`,
        COLORS.textDim,
      );
      rows++;
    }

    // A 1 px line under the list, then the count.
    const lineY = LIST_TOP + rows * ROW_HEIGHT + 2;
    content.add(
      this.add
        .rectangle(LIST_LEFT, lineY, LIST_RIGHT - LIST_LEFT, 1, COLORS.textDim)
        .setOrigin(0, 0),
    );
    text(LIST_LEFT, lineY + 5, `${items.length} to storage`, COLORS.text);

    centred(
      200,
      `Targets dug: ${stats.targetsDug}   Broken: ${stats.itemsBroken}`,
      COLORS.textDim,
    );

    const back = new Button(this, MIN_WIDTH / 2, 234, {
      label: 'Back to shop',
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    content.add(back);
    new Menu(this, [back]);

    onLayout(this, (width, height) => {
      const safe = safeArea(width, height);
      content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
  }
}
