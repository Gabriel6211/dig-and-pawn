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
import { PIXEL_FONT } from '../ui/pixelFont';
import { MIN_HEIGHT, MIN_WIDTH } from './layout';
import { CUSTOMER_COLORS, REACTION_COLORS } from './ShopCustomers';

const WIDTH = 300;
const PADDING = 10;
const LINE = 11;
const MAX_SALES = 5;
const MAX_UNSOLD = 3;
const BUTTON_HEIGHT = 16;
/** Item rows: the name is indented; the other parts start at these x offsets. */
const ITEM_INDENT = 8;
const ITEM_COLUMNS = [170, 220];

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
  ) {
    this.onClose = onClose;
    this.root = scene.add.container();
    parent.add(this.root);

    const lines = reportLines(day, report);
    const height = PADDING * 2 + lines.length * LINE + 6 + BUTTON_HEIGHT;
    const x = (MIN_WIDTH - WIDTH) / 2;
    const y = Math.round((MIN_HEIGHT - height) / 2);

    // A dark layer bigger than any screen, which eats clicks.
    const shade = scene.add
      .rectangle(-2000, -2000, 4000 + MIN_WIDTH, 4000 + MIN_HEIGHT, 0, 0.6)
      .setOrigin(0)
      .setInteractive();
    const box = scene.add
      .rectangle(x, y, WIDTH, height, 0x111518)
      .setOrigin(0)
      .setStrokeStyle(1, COLORS.gold);
    this.root.add([shade, box]);

    lines.forEach((line, row) => {
      const lineY = y + PADDING + row * LINE;
      let partX = x + PADDING + (line.indent ? ITEM_INDENT : 0);
      line.parts.forEach((part, i) => {
        const text = scene.add
          .bitmapText(partX, lineY, PIXEL_FONT, part.text)
          .setTint(part.tint);
        if (line.kind === 'title') {
          text.x = Math.floor(x + (WIDTH - text.width) / 2);
        } else if (line.kind === 'item') {
          text.x = x + PADDING + (i === 0 ? ITEM_INDENT : ITEM_COLUMNS[i - 1]);
        }
        partX = text.x + text.width + 8;
        this.root.add(text);
      });
    });

    const ok = new Button(
      scene,
      MIN_WIDTH / 2,
      y + height - PADDING / 2 - BUTTON_HEIGHT / 2,
      {
        label: 'OK',
        width: 60,
        height: BUTTON_HEIGHT,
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
