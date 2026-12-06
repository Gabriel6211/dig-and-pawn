import Phaser from 'phaser';
import { itemName } from '../i18n/content';
import { t } from '../i18n';
import { CUSTOMER_TYPE_IDS } from '../systems/customers';
import {
  commonestReaction,
  lookedButUnsold,
  totalVisitors,
  type DayReport,
} from '../systems/dayReport';
import { verdictText } from '../systems/pricing';
import {
  goalProgressText,
  goalText,
  isGoalDone,
  perkName,
} from '../systems/shopGoals';
import type { ItemInstance } from '../types/items';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { itemDefOf } from '../ui/itemCard';
import {
  createHeading,
  createMenuButton,
  drawBarcode,
  drawDashes,
  drawTicket,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { createPortrait, portraitSize } from './customerPortrait';
import { MIN_HEIGHT, MIN_WIDTH, px } from './layout';
import { REACTION_INK } from './ShopCustomers';

// Design pixels of the 960x540 safe area, scaled by the UI scale k.
const TICKET = { x: 120, y: 30, width: 720 };
/** The till roll on the left, the customers on the right. */
const LEFT = 156;
const LEFT_END = 530;
const RIGHT = 572;
const RIGHT_END = 804;
const DIVIDER_X = 550;
const COLUMN_TOP = 122;
const ROW = 22;
const PORTRAIT_ROW = 66;
const MAX_SALES = 5;
const MAX_UNSOLD = 3;
/** Below the longer column: the button's middle, then the ticket's end. */
const BUTTON_GAP = 40;
const BOTTOM_GAP = 38;

const TIP_INK = paletteColor('F');

/**
 * The end-of-day report (E2) on a paper ticket (A15), shown over the shop
 * when the last customer leaves: what sold and the day's takings, which items
 * got looks but no sale, and who came. Close it with the button, Enter, Space
 * or Esc.
 *
 * A dark see-through layer under it catches clicks, so nothing behind it can
 * be pressed while it's open. The scene's keyboard handler calls close() on
 * those keys while `isOpen` (see ShopScene.handleKey).
 */
export class DayReportPanel {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly paper: Phaser.GameObjects.Graphics;
  private readonly k: number;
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
    this.scene = scene;
    this.k = k;
    this.onClose = onClose;
    this.root = scene.add.container();
    parent.add(this.root);
    const p = (length: number) => px(length, k);

    // A dark layer bigger than any screen, which eats clicks.
    const shade = scene.add
      .rectangle(
        -5000,
        -5000,
        10000 + p(MIN_WIDTH),
        10000 + p(MIN_HEIGHT),
        COLORS.shade,
        0.78,
      )
      .setOrigin(0)
      .setInteractive();
    this.paper = scene.add.graphics();
    const ticket = scene.add.graphics();
    this.root.add([shade, ticket, this.paper]);

    this.root.add(
      createHeading(
        scene,
        p(MIN_WIDTH / 2),
        p(62),
        t('dayReport.title'),
        20,
        k,
        PAPER.red,
      ),
    );
    const subtitle = this.text(
      0,
      84,
      report.event
        ? t('dayReport.subtitleEvent', { day, event: report.event })
        : t('dayReport.subtitle', { day }),
      PAPER.label,
    );
    subtitle.x = Math.floor((p(MIN_WIDTH) - subtitle.width) / 2);
    this.dashes(LEFT, 106, RIGHT_END);

    // As tall as the longer column, and in the middle of the screen.
    const end = Math.max(this.drawSales(report), this.drawCustomers(report));
    this.paper
      .fillStyle(PAPER.dashes)
      .fillRect(p(DIVIDER_X), p(COLUMN_TOP), p(2), p(end - COLUMN_TOP));
    const buttonY = end + BUTTON_GAP;
    const height = buttonY + BOTTOM_GAP - TICKET.y;
    drawTicket(ticket, p(TICKET.x), p(TICKET.y), p(TICKET.width), p(height), k);
    this.root.y = p((MIN_HEIGHT - height) / 2 - TICKET.y);

    drawBarcode(
      this.paper,
      p(LEFT),
      p(buttonY - 12),
      p(24),
      Math.max(1, Math.round(2 * k)),
    );
    this.root.add(
      createMenuButton(scene, p(MIN_WIDTH / 2), p(buttonY), k, {
        label: t('dayReport.back'),
        look: 'orange',
        width: 240,
        height: 48,
        cap: 14,
        onClick: () => this.close(),
      }),
    );
    this.root.setAlpha(0);
    scene.tweens.add({ targets: this.root, alpha: 1, duration: 200 });
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy();
    this.onClose();
  }

  /** Left: the till roll, its total, and what only got looks. Returns its end. */
  private drawSales(report: DayReport): number {
    const { sales } = report;
    let y = COLUMN_TOP;
    this.text(LEFT, y, t('dayReport.sold', { count: sales.length }), PAPER.red);
    y += ROW;
    if (sales.length === 0) {
      this.text(LEFT, y, t('dayReport.nothingSold'), PAPER.label);
      y += ROW;
    }
    // With a goal on the ticket (E9), one row fewer here and below, so the
    // ticket still fits the screen.
    const maxSales = report.goal ? MAX_SALES - 1 : MAX_SALES;
    const shown = sales.length > maxSales ? maxSales - 1 : sales.length;
    for (const sale of sales.slice(0, shown)) {
      this.itemRow(y, sale.item, `$${sale.price}`, PAPER.value);
      y += ROW;
    }
    if (sales.length > shown) {
      const rest = sales.slice(shown);
      const sum = rest.reduce((total, sale) => total + sale.price, 0);
      this.row(
        y,
        t('dayReport.more', { count: rest.length }),
        `$${sum}`,
        PAPER.label,
      );
      y += ROW;
    }
    if (report.tips > 0) {
      this.row(y, t('dayReport.tips'), `+$${report.tips}`, TIP_INK);
      y += ROW;
    }
    this.dashes(LEFT, y, LEFT_END);
    y += 12;
    this.row(
      y,
      t('dayReport.total'),
      `$${report.earned + report.tips}`,
      PAPER.value,
      14,
    );
    y += 34;
    y = this.drawGoal(report, y);
    const unsold = lookedButUnsold(report);
    if (unsold.length === 0) return y;
    this.text(LEFT, y, t('dayReport.unsold'), PAPER.red);
    y += ROW;
    const maxUnsold = report.goal ? MAX_UNSOLD - 1 : MAX_UNSOLD;
    for (const entry of unsold.slice(0, maxUnsold)) {
      const reaction = commonestReaction(entry);
      const verdict = t('dayReport.looks', {
        count: entry.looks,
        verdict: verdictText(reaction),
      });
      this.itemRow(y, entry.item, verdict, REACTION_INK[reaction]);
      y += ROW;
    }
    return y;
  }

  /** Today's shop goal (E9): what it asked, how far it got, and the perk point. */
  private drawGoal(report: DayReport, top: number): number {
    if (!report.goal) return top;
    const { goal, perk, newLevel } = report.goal;
    const done = isGoalDone(goal);
    let y = top;
    this.text(LEFT, y, t('dayReport.goal'), PAPER.red);
    y += ROW;
    this.row(y, goalText(goal), goalProgressText(goal), PAPER.value);
    y += ROW;
    const name = perkName(perk);
    let result = t('dayReport.goalMissed');
    if (newLevel !== null) {
      result = t('dayReport.levelUp', { perk: name, level: newLevel });
    } else if (done) {
      result = t('dayReport.goalDone', { perk: name });
    }
    this.text(LEFT, y, result, done ? TIP_INK : PAPER.label);
    return y + ROW + 12;
  }

  /** Right: who came, with their portraits, and what the shop's bonuses did. */
  private drawCustomers(report: DayReport): number {
    const p = (length: number) => px(length, this.k);
    const visitors = totalVisitors(report);
    this.text(
      RIGHT,
      COLUMN_TOP,
      t('dayReport.customers', { count: visitors }),
      PAPER.red,
    );
    let y = COLUMN_TOP + ROW;
    const size = portraitSize(this.k);
    for (const type of CUSTOMER_TYPE_IDS) {
      const n = report.visitors[type];
      const name = t(`customer.${type}`, { count: n });
      const portrait = createPortrait(this.scene, p(RIGHT), p(y), type, this.k);
      portrait.setAlpha(n === 0 ? 0.4 : 1);
      this.root.add(portrait);
      const x = RIGHT + size / this.k + 14;
      const middle = y + size / this.k / 2;
      const tint = n === 0 ? PAPER.label : PAPER.value;
      this.text(x, middle - 18, `${n}`, tint, 14);
      this.text(x, middle + 4, name, tint);
      y += PORTRAIT_ROW;
    }
    // The upgrades' bonuses, then the shop perks' levels (E9).
    const bonuses = [...report.upgrades, ...report.perks];
    if (bonuses.length === 0) return y;
    y += 2;
    this.dashes(RIGHT, y, RIGHT_END);
    y += 10;
    for (const effect of bonuses) {
      this.text(RIGHT, y, effect, PAPER.label);
      y += 18;
    }
    return y;
  }

  /** A square in the rarity's colour (coloured names fade on paper) and a row. */
  private itemRow(
    y: number,
    item: ItemInstance,
    value: string,
    tint: number,
  ): void {
    const p = (length: number) => px(length, this.k);
    const def = itemDefOf(item);
    this.paper
      .fillStyle(PAPER.border)
      .fillRect(p(LEFT), p(y - 1), p(12), p(12));
    this.paper.fillStyle(RARITY_COLORS[def.rarity]);
    const inner = p(12) - 2 * p(2);
    this.paper.fillRect(p(LEFT) + p(2), p(y - 1) + p(2), inner, inner);
    this.row(y, itemName(def), value, tint, 10, LEFT + 22);
  }

  /** A label on the left, a value on the right, dots between. */
  private row(
    y: number,
    label: string,
    value: string,
    tint: number,
    cap = 10,
    x = LEFT,
  ): void {
    const p = (length: number) => px(length, this.k);
    const name = this.text(x, y, label, PAPER.value, cap);
    const right = this.text(0, y, value, tint, cap);
    right.x = Math.floor(p(LEFT_END) - right.width);
    const from = Math.ceil(name.x + name.width) + p(8);
    const width = right.x - p(8) - from;
    if (width <= 0) return;
    drawDashes(this.paper, from, p(y + cap - 2), width, p(2), p(2));
  }

  private dashes(from: number, y: number, to: number): void {
    const p = (length: number) => px(length, this.k);
    drawDashes(this.paper, p(from), p(y), p(to) - p(from), p(8), p(4));
  }

  private text(
    x: number,
    y: number,
    value: string,
    tint: number,
    cap = 10,
  ): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(cap * this.k);
    const label = this.scene.add
      .bitmapText(px(x, this.k), px(y, this.k), font.font, value, font.size)
      .setTint(tint);
    this.root.add(label);
    return label;
  }
}
