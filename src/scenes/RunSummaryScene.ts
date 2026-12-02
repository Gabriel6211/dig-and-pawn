import Phaser from 'phaser';
import { estimateFor, estimateText } from '../systems/appraisal';
import { gameStore } from '../systems/gameStore';
import { endedEarlyText, sortByRarity } from '../systems/runSummary';
import { conditionLabel } from '../systems/value';
import { Button } from '../ui/Button';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { itemDefOf } from '../ui/itemCard';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { uiArtScale } from '../ui/uiKit';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type RunSummaryData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

/**
 * The item list: left edge, right edge and row height, in pixels of the
 * 960x540 design (scaled by the UI scale k, see layout.ts). Wide enough for a
 * range like "Est. $1200-$3400" on the right (E5).
 */
const LIST_LEFT = 160;
const LIST_RIGHT = MIN_WIDTH - 160;
const CONDITION_X = 420;
const ROW_HEIGHT = 24;
const LIST_TOP = 128;
/** More rows than this and the rest become "+N more", so the button never moves off-screen. */
const MAX_ROWS = 8;
/** The window everything sits in (design pixels): the list plus a margin. */
const WINDOW_PAD = 40;
const WINDOW = {
  x: LIST_LEFT - WINDOW_PAD,
  y: 44,
  width: LIST_RIGHT - LIST_LEFT + 2 * WINDOW_PAD,
  height: 460,
};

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
    completedSets: [],
    remainingMs: 0,
  };
  /** UI scale (see uiScale in layout.ts); the layout is rebuilt when it changes. */
  private k = 1;

  constructor() {
    super(SceneKey.RunSummary);
  }

  init(data: Partial<RunSummaryData>): void {
    this.summary = {
      locationName: data.locationName ?? '?',
      day: data.day ?? 1,
      items: data.items ?? [],
      stats: data.stats ?? { targetsDug: 0, itemsBroken: 0 },
      completedSets: data.completedSets ?? [],
      remainingMs: data.remainingMs ?? 0,
    };
  }

  create(): void {
    this.cameras.main.setBackgroundColor(paletteColor('e'));
    const k = uiScale(this.scale.width, this.scale.height);
    this.k = k;
    /** A design length (960x540 pixels) at this UI scale. */
    const s = (n: number) => px(n, k);
    // Everything sits in a container on the (scaled) safe area, so children
    // use design coordinates passed through s().
    const content = this.add.container();
    content.add(
      new Panel(
        this,
        s(WINDOW.x),
        s(WINDOW.y),
        s(WINDOW.width),
        s(WINDOW.height),
        'panel',
        k,
      ),
    );
    const text = (x: number, y: number, value: string, tint: number) => {
      const t = this.add
        .bitmapText(s(x), s(y), PIXEL_FONT, value, fontSize(8, k))
        .setTint(tint);
      content.add(t);
      return t;
    };
    const centred = (y: number, value: string, tint: number, size = 8) => {
      const t = this.add
        .bitmapText(0, s(y), PIXEL_FONT, value, fontSize(size, k))
        .setTint(tint);
      t.x = Math.floor((s(MIN_WIDTH) - t.width) / 2);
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
      t.x = Math.floor(s(right) - t.width);
    };

    const { items, stats } = this.summary;
    centred(60, 'RUN SUMMARY', COLORS.gold, 16);
    centred(
      98,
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
      // Rare-or-better values are hidden (C8): show the appraisal range (E5).
      const estimate = estimateFor(gameStore.get(), item);
      rightAligned(
        LIST_RIGHT,
        y,
        estimateText(estimate, item),
        estimate.kind === 'exact' ? COLORS.text : COLORS.textDim,
      );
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

    // A one-pixel line under the list, then the count.
    const lineY = LIST_TOP + rows * ROW_HEIGHT + 4;
    content.add(
      this.add
        .rectangle(
          s(LIST_LEFT),
          s(lineY),
          s(LIST_RIGHT) - s(LIST_LEFT),
          uiArtScale(k),
          COLORS.line,
        )
        .setOrigin(0, 0),
    );
    text(LIST_LEFT, lineY + 10, `${items.length} to storage`, COLORS.text);
    // Ended with the button or Esc (C10): how much time was left. Shown only.
    const early = endedEarlyText(this.summary.remainingMs);
    if (early) rightAligned(LIST_RIGHT, lineY + 10, early, COLORS.text);

    centred(
      400,
      `Targets dug: ${stats.targetsDug}   Broken: ${stats.itemsBroken}`,
      COLORS.textDim,
    );

    const { completedSets } = this.summary;
    if (completedSets.length > 0) {
      centred(424, `Set complete: ${completedSets.join(', ')}!`, COLORS.gold);
    }

    const back = new Button(this, s(MIN_WIDTH / 2), s(468), {
      label: 'Back to shop',
      width: s(256), // Button's default size, scaled
      height: s(40),
      fontSize: fontSize(8, k),
      k: k,
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    content.add(back);
    new Menu(this, [back]);

    onLayout(this, (width, height) => {
      // A different UI scale needs every size redone: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart(this.summary);
        return;
      }
      const safe = safeArea(width, height, this.k);
      content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
  }
}
