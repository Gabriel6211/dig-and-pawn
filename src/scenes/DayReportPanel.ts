import Phaser from 'phaser';
import { CUSTOMER_TYPE_IDS, CUSTOMER_TYPE_NAMES } from '../systems/customers';
import {
  commonestReaction,
  lookedButUnsold,
  totalVisitors,
  type DayReport,
} from '../systems/dayReport';
import { VERDICT_TEXT } from '../systems/pricing';
import type { ItemInstance } from '../types/items';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { itemDefOf } from '../ui/itemCard';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import { fontSize, MIN_HEIGHT, MIN_WIDTH, px } from './layout';
import { CUSTOMER_COLORS, REACTION_COLORS, TIP_COLOR } from './ShopCustomers';

// Sizes in design pixels of the 960x540 safe area; scaled by the UI scale k
// with px() (see layout.ts).
const WIDTH = 600;
const PADDING = 20;
const LINE = 22;
const MAX_SALES = 5;
const MAX_UNSOLD = 3;
/** Shop upgrade effects (P3) per line: two of the longest fit in the width. */
const UPGRADES_PER_LINE = 2;
const BUTTON_HEIGHT = 32;
const BUTTON_WIDTH = 120;
/** Space between the last line and the OK button. */
const BUTTON_GAP = 12;
/** Space between the parts of a 'flow' line. */
const PART_GAP = 16;
/** Item rows: the name is indented; the other parts start at these x offsets. */
const ITEM_INDENT = 16;
const ITEM_COLUMNS = [340, 440];

interface Part {
  text: string;
  tint: number;
}

/**
 * A line of the report. 'title' is centred; 'flow' puts its parts one after
 * another; 'item' puts an item name on the left and the rest in columns.
 */
interface Line {
  kind: 'title' | 'flow' | 'item';
  parts: Part[];
  /** A 'flow' line that starts indented, like an item name. */
  indent?: boolean;
}

/**
 * The end-of-day report (E2), shown over the shop when the last customer
 * leaves: who came (in each type's colour, so it doubles as a legend), what
 * sold for how much, and which items got looks but no sale, with the reaction
 * they got most. Close it with OK, Enter, Space or Esc.
 *
 * A dark see-through layer under it catches clicks, so nothing behind it can
 * be pressed while it's open. The scene's keyboard handler calls close() on
 * those keys while `isOpen` (see ShopScene.handleKey).
 */
export class DayReportPanel {
  private readonly root: Phaser.GameObjects.Container;
  private readonly onClose: () => void;
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    day: number,
    report: DayReport,
    onClose: () => void,
    /** The shop's UI scale (see uiScale in layout.ts). */
    k = 1,
  ) {
    this.onClose = onClose;
    this.root = scene.add.container();
    parent.add(this.root);

    const p = (length: number) => px(length, k);
    const size = fontSize(PIXEL_FONT_SIZE, k);
    // Text grows in whole steps, so a line is never shorter than the text.
    const lineHeight = Math.max(
      p(LINE),
      (TEXT_HEIGHT * size) / PIXEL_FONT_SIZE + 4,
    );
    const lines = reportLines(day, report);
    const width = p(WIDTH);
    const padding = p(PADDING);
    const buttonHeight = p(BUTTON_HEIGHT);
    const height =
      padding * 2 + lines.length * lineHeight + p(BUTTON_GAP) + buttonHeight;
    const x = Math.floor((p(MIN_WIDTH) - width) / 2);
    const y = Math.round((p(MIN_HEIGHT) - height) / 2);

    // A dark layer bigger than any screen, which eats clicks.
    const shade = scene.add
      .rectangle(
        -5000,
        -5000,
        10000 + p(MIN_WIDTH),
        10000 + p(MIN_HEIGHT),
        COLORS.shade,
        0.6,
      )
      .setOrigin(0)
      .setInteractive();
    const box = new Panel(scene, x, y, width, height, 'panel', k);
    this.root.add([shade, box]);

    lines.forEach((line, row) => {
      const lineY = y + padding + row * lineHeight;
      let partX = x + padding + (line.indent ? p(ITEM_INDENT) : 0);
      line.parts.forEach((part, i) => {
        const text = scene.add
          .bitmapText(partX, lineY, PIXEL_FONT, part.text, size)
          .setTint(part.tint);
        if (line.kind === 'title') {
          text.x = Math.floor(x + (width - text.width) / 2);
        } else if (line.kind === 'item') {
          text.x = x + padding + p(i === 0 ? ITEM_INDENT : ITEM_COLUMNS[i - 1]);
        }
        partX = text.x + text.width + p(PART_GAP);
        this.root.add(text);
      });
    });

    const ok = new Button(
      scene,
      Math.floor(p(MIN_WIDTH) / 2),
      y + height - padding - Math.floor(buttonHeight / 2),
      {
        label: 'OK',
        width: p(BUTTON_WIDTH),
        height: buttonHeight,
        fontSize: size,
        k: k,
        onClick: () => this.close(),
      },
    );
    this.root.add(ok);
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.destroy();
    this.onClose();
  }
}

/** The report's text, line by line. */
function reportLines(day: number, report: DayReport): Line[] {
  const lines: Line[] = [];
  const itemPart = (item: ItemInstance): Part => {
    const def = itemDefOf(item);
    return { text: def.name, tint: RARITY_COLORS[def.rarity] };
  };

  lines.push({
    kind: 'title',
    parts: [{ text: `DAY ${day} - CLOSED`, tint: COLORS.gold }],
  });

  const visitors = totalVisitors(report);
  lines.push({
    kind: 'flow',
    parts: [
      {
        text: `${visitors} visitor${visitors === 1 ? '' : 's'}:`,
        tint: COLORS.text,
      },
    ],
  });
  // On a line of their own: with two-digit counts they don't fit after the total.
  lines.push({
    kind: 'flow',
    indent: true,
    parts: [
      ...CUSTOMER_TYPE_IDS.filter((t) => report.visitors[t] > 0).map((t) => {
        const n = report.visitors[t];
        const name = CUSTOMER_TYPE_NAMES[t];
        return {
          text: `${n} ${n === 1 ? name.one : name.many}`,
          tint: CUSTOMER_COLORS[t],
        };
      }),
    ],
  });

  if (report.event) {
    lines.push({
      kind: 'flow',
      parts: [
        { text: 'Today:', tint: COLORS.text },
        { text: report.event, tint: COLORS.gold },
      ],
    });
  }

  // P3: what the shop upgrades did, two to a line so they fit.
  if (report.upgrades.length > 0) {
    lines.push({
      kind: 'flow',
      parts: [{ text: 'Shop upgrades:', tint: COLORS.text }],
    });
    for (let i = 0; i < report.upgrades.length; i += UPGRADES_PER_LINE) {
      lines.push({
        kind: 'flow',
        indent: true,
        parts: report.upgrades
          .slice(i, i + UPGRADES_PER_LINE)
          .map((text) => ({ text, tint: COLORS.gold })),
      });
    }
  }

  const { sales } = report;
  lines.push({
    kind: 'flow',
    parts: [
      sales.length === 0
        ? { text: 'Nothing sold today.', tint: COLORS.textDim }
        : {
            text: `Sold ${sales.length} for $${report.earned}`,
            tint: COLORS.barFull,
          },
      ...(report.tips > 0
        ? [{ text: `Tips +$${report.tips}`, tint: TIP_COLOR }]
        : []),
    ],
  });
  for (const sale of sales.slice(0, MAX_SALES)) {
    lines.push({
      kind: 'item',
      parts: [
        itemPart(sale.item),
        { text: `$${sale.price}`, tint: COLORS.gold },
      ],
    });
  }
  if (sales.length > MAX_SALES) {
    lines.push({
      kind: 'item',
      parts: [
        { text: `+${sales.length - MAX_SALES} more`, tint: COLORS.textDim },
      ],
    });
  }

  const unsold = lookedButUnsold(report);
  if (unsold.length > 0) {
    lines.push({
      kind: 'flow',
      parts: [{ text: 'Looked at, not sold:', tint: COLORS.text }],
    });
    for (const entry of unsold.slice(0, MAX_UNSOLD)) {
      const reaction = commonestReaction(entry);
      lines.push({
        kind: 'item',
        parts: [
          itemPart(entry.item),
          { text: `${entry.looks} looks`, tint: COLORS.textDim },
          { text: VERDICT_TEXT[reaction], tint: REACTION_COLORS[reaction] },
        ],
      });
    }
  }
  return lines;
}
