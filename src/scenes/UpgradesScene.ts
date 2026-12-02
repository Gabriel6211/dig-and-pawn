import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import type { PaletteKey } from '../art/palette';
import {
  BRANCH_NAMES,
  levelId,
  TREE_LABELS,
  TREE_PLACEHOLDERS,
  TREE_ROOT,
  UPGRADES,
  upgradeLevel,
  type TreeCell,
} from '../data/upgrades';
import { bagSize } from '../systems/bag';
import { detectorStats } from '../systems/detector';
import { digTools } from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { runDurationMs } from '../systems/run';
import type { GameState } from '../systems/state';
import {
  buyUpgrade,
  displaySlotCount,
  missingPrerequisites,
  nextNode,
  nodeState,
  trackLevel,
  upgradeTier,
  type Direction,
  type NodeState,
} from '../systems/upgrades';
import type { UpgradeBranch, UpgradeDef } from '../types/upgrades';
import { paletteColor } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import {
  TREE_CHECK,
  TREE_COIN,
  TREE_DOTS,
  TREE_LOCK,
  uiArtScale,
} from '../ui/uiKit';
import { fontSize, px, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// The owner's skill tree design (A11, skill-tree-reference.html), rebuilt in
// Phaser. Its lengths are pixels of a 1280x720 window; s() turns them into
// this screen's pixels (x0.75 for the 960x540 design, then the UI scale k),
// so the whole tree fits at 1280x720 and grows with bigger windows.
const DESIGN_TO_GAME = 960 / 1280;
const NODE = 56;
const ROOT = 72;
const BORDER = 4; // the notched pixel border around nodes and panels
const LINE = 6; // the lines between nodes
const LIFT = 3; // a hovered node rises this much
const PIP = 6; // the branch-colour square in a node's corner
const PRICE_GAP = 8; // between a node and its price
/** Drag further than this (with the button down) to pan instead of click. */
const DRAG_THRESHOLD = 4;
const WHEEL_STEP = 32;
/** How far the tree can be dragged from the middle. */
const PAN_LIMIT = { x: 520, y: 330 };

/** The design's colours, snapped to the palette (src/art/palette.ts). */
const C = (key: PaletteKey) => paletteColor(key);
const BG = C('o');
const TEXT = C('s');
const MUTED = C('4');
const PANEL = C('1');
const PANEL_BORDER = C('2');
const GOLD = C('Y');
const GREEN = C('G');

/** Each branch's colour: the corner square, the label and the popup header. */
const BRANCH_COLOR: Record<UpgradeBranch, number> = {
  detector: C('C'),
  digging: C('t'),
  gear: C('G'),
  shop: C('P'),
  knowledge: C('L'),
};

/**
 * A node's status as the design names it: systems/upgrades.ts's nodeState
 * calls "available" (can buy now) affordable, and "poor" (not enough money)
 * available.
 */
type Status = 'owned' | 'available' | 'poor' | 'locked' | 'soon';

const STATUS_OF: Record<NodeState, Status> = {
  owned: 'owned',
  affordable: 'available',
  available: 'poor',
  locked: 'locked',
};

/** How each status looks (the design's LOOK table). */
const LOOK: Record<
  Status,
  { fill: number; border: number; icon: number; price: number; status: number }
> = {
  owned: { fill: C('e'), border: GOLD, icon: 1, price: GOLD, status: GOLD },
  available: { fill: PANEL, border: TEXT, icon: 1, price: TEXT, status: GREEN },
  poor: {
    fill: PANEL,
    border: C('4'),
    icon: 0.75,
    price: C('k'),
    status: C('k'),
  },
  locked: {
    fill: BG,
    border: PANEL_BORDER,
    icon: 0.3,
    price: MUTED,
    status: MUTED,
  },
  soon: {
    fill: BG,
    border: PANEL_BORDER,
    icon: 1,
    price: MUTED,
    status: MUTED,
  },
};
const HOVER_FILL = C('2');
const HOVER_BORDER = C('W');

/** Line colours: both ends owned, next step, the rest. */
const EDGE = { lit: GOLD, next: C('3'), dim: C('1'), soon: C('2') };

/** Appraisal has no number, so its levels are words. */
const APPRAISAL_WORDS = ['Hidden', 'Shown', 'Narrow', 'Narrower'];

/** A track's stat in words for a state, e.g. "8" bag slots or "75 s". */
function statText(trackId: string, s: Readonly<GameState>): string {
  switch (trackId) {
    case 'bag':
      return `${bagSize(s)}`;
    case 'battery':
      return `${runDurationMs(s) / 1000} s`;
    case 'coil':
      return `${detectorStats(s).maxDepthCm} cm`;
    case 'shovel':
      return `x${digTools(s).targetWidthMultiplier.toFixed(2)}`;
    case 'shelf':
      return `${displaySlotCount(s)}`;
    default:
      return APPRAISAL_WORDS[trackLevel(s, trackId)] ?? '';
  }
}

/** The state as if exactly `level` levels of a track were owned. */
function withLevel(
  s: Readonly<GameState>,
  trackId: string,
  level: number,
): Readonly<GameState> {
  const others = s.purchasedUpgradeIds.filter(
    (id) => upgradeLevel(id)?.track.id !== trackId,
  );
  const levels = Array.from({ length: level }, (_, i) =>
    levelId(trackId, i + 1),
  );
  return { ...s, purchasedUpgradeIds: [...others, ...levels] };
}

/** Something drawn on the tree: START, an upgrade, or a "?" spot. */
interface TreeItem {
  kind: 'root' | 'upgrade' | 'soon';
  def?: UpgradeDef;
  /** Design px from START. */
  x: number;
  y: number;
  size: number;
  root: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  pip?: Phaser.GameObjects.Rectangle;
  icon?: Phaser.GameObjects.Image;
  check?: Phaser.GameObjects.Image;
  lock?: Phaser.GameObjects.Image;
  price?: Phaser.GameObjects.BitmapText;
}

/** A line between two items. */
interface TreeEdge {
  from: TreeItem;
  to: TreeItem;
  pixels: readonly { x: number; y: number }[];
}

/**
 * The upgrade tree (P1, redesigned in A11 from the owner's design). START sits
 * in the middle and six arms go out like a star, one node per upgrade level.
 * Each node shows its icon, its branch colour and its price; lines join it to
 * the nodes it needs. Hover a node for its details; click it to buy it; drag
 * anywhere (or use the wheel) to move around; Esc goes back to the shop.
 *
 * Rules live in systems/upgrades.ts; this scene only draws and handles input.
 */
export class UpgradesScene extends Phaser.Scene {
  private k = 1;
  private dots!: Phaser.GameObjects.TileSprite;
  private tree!: Phaser.GameObjects.Container;
  private edgeGraphics!: Phaser.GameObjects.Graphics;
  private items: TreeItem[] = [];
  private edges: TreeEdge[] = [];
  private edgesDrawnFor: string | null = null;

  private hud!: Phaser.GameObjects.Container;
  private hudBg!: Phaser.GameObjects.Graphics;
  private hudTitle!: Phaser.GameObjects.BitmapText;
  private hudCoin!: Phaser.GameObjects.Image;
  private hudMoney!: Phaser.GameObjects.BitmapText;
  private hudHint!: Phaser.GameObjects.BitmapText;

  private popup!: Phaser.GameObjects.Container;

  /** Camera offset in screen px; (0, 0) puts START in the middle. */
  private pan = { x: 0, y: 0 };
  private drag: {
    x: number;
    y: number;
    pan: { x: number; y: number };
    moved: boolean;
  } | null = null;
  /** The hovered (or keyboard-selected) item, -1 for none. */
  private hovered = -1;
  private screen = { width: 0, height: 0 };

  constructor() {
    super(SceneKey.Upgrades);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(): void {
    this.items = [];
    this.edges = [];
    this.edgesDrawnFor = null;
    this.pan = { x: 0, y: 0 };
    this.drag = null;
    this.hovered = -1;
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    this.cameras.main.setBackgroundColor(BG);
    this.dots = this.add
      .tileSprite(0, 0, 1, 1, TREE_DOTS)
      .setOrigin(0)
      .setTileScale(this.art);
    this.buildTree();
    this.buildHud();
    this.popup = this.add.container();

    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.onKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    this.setUpPointer();
    // Money can change while the tree is open (e.g. the F9 debug panel).
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    onLayout(this, (width, height) => this.layout(width, height));
    fadeIn(this);
  }

  // ---------------------------------------------------------------- building

  private buildTree(): void {
    this.tree = this.add.container();
    this.edgeGraphics = this.add.graphics();
    this.tree.add(this.edgeGraphics);

    for (const label of TREE_LABELS) this.makeLabel(label);

    const root = this.makeItem('root', TREE_ROOT, ROOT);
    root.icon = this.addImage(root, TREE_COIN, this.coinScale);
    this.items.push(root);

    for (const def of UPGRADES) {
      const item = this.makeItem('upgrade', def, NODE, def);
      const half = this.s(NODE) / 2;
      item.pip = this.add
        .rectangle(
          -half + this.s(5),
          -half + this.s(5),
          this.s(PIP),
          this.s(PIP),
        )
        .setOrigin(0)
        .setFillStyle(BRANCH_COLOR[def.branch]);
      item.root.add(item.pip);
      item.icon = this.addImage(item, def.icon, this.iconScale);
      item.check = this.addImage(item, TREE_CHECK, this.badgeScale);
      item.check.setPosition(half, -half);
      item.lock = this.addImage(item, TREE_LOCK, this.badgeScale);
      item.lock.setPosition(half - this.s(2), half - this.s(2));
      item.price = this.add
        .bitmapText(0, half + this.s(PRICE_GAP), PIXEL_FONT, '', this.font)
        .setOrigin(0.5, 0);
      item.root.add(item.price);
      this.items.push(item);
    }

    for (const spot of TREE_PLACEHOLDERS) {
      const item = this.makeItem('soon', spot, NODE);
      const q = this.add
        .bitmapText(0, 0, PIXEL_FONT, '?', fontSize(16, this.k))
        .setOrigin(0.5)
        .setTint(C('3'));
      item.root.add(q);
      this.items.push(item);
    }

    // Lines: each upgrade from the nodes it needs (START for level 1), and
    // each "?" spot from START.
    const byId = (id: string) => this.items.find((i) => i.def?.id === id);
    for (const to of this.items) {
      if (to.kind === 'root') continue;
      const needs = to.def?.prerequisites ?? [];
      const froms = needs.length ? needs.map(byId) : [root];
      for (const from of froms) {
        if (from)
          this.edges.push({ from, to, pixels: this.linePixels(from, to) });
      }
    }

    // Hit boxes on top of everything in the tree.
    this.items.forEach((item, i) => {
      const size = this.s(item.size);
      const zone = this.add
        .zone(this.s(item.x), this.s(item.y), size, size)
        .setInteractive();
      zone.on('pointerover', () => this.setHover(i));
      zone.on('pointerout', () => {
        if (this.hovered === i) this.setHover(-1);
      });
      zone.on('pointerup', () => {
        if (this.drag?.moved) return; // a drag is not a click
        this.tryBuy(i);
      });
      this.tree.add(zone);
    });
  }

  private makeItem(
    kind: TreeItem['kind'],
    at: TreeCell,
    size: number,
    def?: UpgradeDef,
  ): TreeItem {
    const root = this.add.container(this.s(at.x), this.s(at.y));
    const g = this.add.graphics();
    root.add(g);
    this.tree.add(root);
    return { kind, def, x: at.x, y: at.y, size, root, g };
  }

  private addImage(
    item: TreeItem,
    key: string,
    scale: number,
  ): Phaser.GameObjects.Image {
    const image = this.add.image(0, 0, key).setScale(scale);
    item.root.add(image);
    return image;
  }

  /** A branch name in its colour, with a small square before it. */
  private makeLabel(label: (typeof TREE_LABELS)[number]): void {
    const color = BRANCH_COLOR[label.branch];
    const text = this.add
      .bitmapText(0, 0, PIXEL_FONT, BRANCH_NAMES[label.branch], this.font)
      .setTint(color);
    const square = this.s(8);
    const width = square + this.s(8) + text.width;
    const left = Math.round(
      this.s(label.x) - (label.anchor === 'right' ? width : 0),
    );
    const top = this.s(label.y);
    const box = this.add
      .rectangle(left, top - square / 2, square, square, color)
      .setOrigin(0);
    text.setPosition(
      left + square + this.s(8),
      Math.round(top - text.height / 2),
    );
    this.tree.add([box, text]);
  }

  /** The top HUD: SKILL TREE, the money and a hint line. */
  private buildHud(): void {
    this.hud = this.add.container();
    this.hudBg = this.add.graphics();
    this.hudTitle = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'SKILL TREE', this.font)
      .setTint(TEXT);
    this.hudCoin = this.add.image(0, 0, TREE_COIN).setOrigin(0);
    this.hudMoney = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', this.font)
      .setTint(GOLD);
    this.hudHint = this.add
      .bitmapText(
        0,
        0,
        PIXEL_FONT,
        'Drag to move  -  Hover for details  -  Click to buy',
        this.font,
      )
      .setTint(MUTED);
    this.hud.add([
      this.hudBg,
      this.hudTitle,
      this.hudCoin,
      this.hudMoney,
      this.hudHint,
    ]);
  }

  // ----------------------------------------------------------------- drawing

  private redraw(): void {
    const state = gameStore.get();
    this.drawEdges(state);
    this.items.forEach((item, i) =>
      this.drawItem(state, item, i === this.hovered),
    );
    this.drawHud(state);
    this.drawPopup(state);
  }

  private statusOf(state: Readonly<GameState>, item: TreeItem): Status {
    if (item.kind === 'root') return 'owned';
    if (item.kind === 'soon' || !item.def) return 'soon';
    return STATUS_OF[nodeState(state, item.def.id)];
  }

  private owned(state: Readonly<GameState>, item: TreeItem): boolean {
    if (item.kind === 'root') return true;
    return !!item.def && state.purchasedUpgradeIds.includes(item.def.id);
  }

  /** Lines, redrawn only when what's owned changes. */
  private drawEdges(state: Readonly<GameState>): void {
    const key = state.purchasedUpgradeIds.join(',');
    if (key === this.edgesDrawnFor) return;
    this.edgesDrawnFor = key;
    const g = this.edgeGraphics.clear();
    const t = this.s(LINE);
    const offset = Math.floor(t / 2);
    for (const edge of this.edges) {
      let color = EDGE.dim;
      let dashed = false;
      if (edge.to.kind === 'soon') {
        color = EDGE.soon;
        dashed = true;
      } else if (this.owned(state, edge.from) && this.owned(state, edge.to)) {
        color = EDGE.lit;
      } else if (this.owned(state, edge.from)) {
        color = EDGE.next;
      }
      g.fillStyle(color);
      const dash = 2 * t;
      edge.pixels.forEach((p, i) => {
        if (dashed && i % (2 * dash) >= dash) return;
        g.fillRect(p.x - offset, p.y - offset, t, t);
      });
    }
  }

  /** One node: its box and border by status, icon, badges and price. */
  private drawItem(
    state: Readonly<GameState>,
    item: TreeItem,
    hovered: boolean,
  ): void {
    const status = this.statusOf(state, item);
    const look = LOOK[status];
    const highlight = hovered && status !== 'owned' && status !== 'soon';
    const size = this.s(item.size);
    const half = size / 2;
    const b = this.s(BORDER);
    const g = item.g.clear();
    g.fillStyle(highlight ? HOVER_FILL : look.fill);
    g.fillRect(-half, -half, size, size);
    if (status === 'soon') {
      // A dashed border.
      g.fillStyle(look.border);
      const dash = this.s(6);
      for (let d = 0; d < size; d += 2 * dash) {
        const len = Math.min(dash, size - d);
        g.fillRect(-half + d, -half - b, len, b);
        g.fillRect(-half + d, half, len, b);
        g.fillRect(-half - b, -half + d, b, len);
        g.fillRect(half, -half + d, b, len);
      }
    } else {
      // A 4 px border on each side, with the corners left out (notched).
      g.fillStyle(highlight ? HOVER_BORDER : look.border);
      g.fillRect(-half, -half - b, size, b);
      g.fillRect(-half, half, size, b);
      g.fillRect(-half - b, -half, b, size);
      g.fillRect(half, -half, b, size);
    }
    item.root.y = this.s(item.y) - (hovered ? this.s(LIFT) : 0);

    if (item.kind !== 'upgrade' || !item.def) return;
    item.icon?.setAlpha(look.icon);
    item.pip?.setAlpha(look.icon);
    item.check?.setVisible(status === 'owned');
    item.lock?.setVisible(status === 'locked');
    item.price
      ?.setText(status === 'owned' ? 'OWNED' : `$${item.def.cost}`)
      .setTint(look.price);
  }

  private drawHud(state: Readonly<GameState>): void {
    const compact = window.innerWidth < 900;
    const padX = this.s(compact ? 12 : 18);
    const padY = this.s(compact ? 10 : 14);
    const gap = this.s(compact ? 8 : 12);
    this.hudMoney.setText(`$${state.money}`);
    this.hudHint.setVisible(!compact);
    const coinScale = this.artScale(24, 16);
    this.hudCoin.setScale(coinScale);
    const coin = 16 * coinScale;
    const moneyWidth = coin + this.s(10) + this.hudMoney.width;
    const width =
      Math.max(
        this.hudTitle.width,
        moneyWidth,
        compact ? 0 : this.hudHint.width,
      ) +
      2 * padX;
    const centre = Math.round(width / 2);
    let y = padY;
    this.hudTitle.setPosition(Math.round(centre - this.hudTitle.width / 2), y);
    y += this.hudTitle.height + gap;
    const moneyLeft = Math.round(centre - moneyWidth / 2);
    const rowHeight = Math.max(coin, this.hudMoney.height);
    this.hudCoin.setPosition(moneyLeft, y + Math.round((rowHeight - coin) / 2));
    this.hudMoney.setPosition(
      moneyLeft + coin + this.s(10),
      y + Math.round((rowHeight - this.hudMoney.height) / 2),
    );
    y += rowHeight;
    if (!compact) {
      y += gap;
      this.hudHint.setPosition(Math.round(centre - this.hudHint.width / 2), y);
      y += this.hudHint.height;
    }
    const height = y + padY;
    this.panelBox(this.hudBg.clear(), 0, 0, width, height, PANEL, PANEL_BORDER);
    this.hud.setPosition(
      Math.round(this.screen.width / 2 - width / 2),
      this.s(16),
    );
  }

  /** A filled box with a notched 4 px border. */
  private panelBox(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    fill: number,
    border: number,
  ): void {
    const b = this.s(BORDER);
    g.fillStyle(fill).fillRect(x, y, width, height);
    g.fillStyle(border);
    g.fillRect(x, y - b, width, b);
    g.fillRect(x, y + height, width, b);
    g.fillRect(x - b, y, b, height);
    g.fillRect(x + width, y, b, height);
  }

  /**
   * The hover popup (the design's section 5): branch and tier, name, effect,
   * the stat before -> after, what's missing, then cost and status. It
   * never takes the mouse, so it can't steal the hover from its node.
   */
  private drawPopup(state: Readonly<GameState>): void {
    this.popup.removeAll(true);
    const item = this.items[this.hovered];
    if (!item) return;

    // First the rows' text, then the width they need, then positions.
    const make = (value: string, tint: number) =>
      this.add.bitmapText(0, 0, PIXEL_FONT, value, this.font).setTint(tint);
    type Row =
      | {
          kind: 'header';
          name: Phaser.GameObjects.BitmapText;
          color: number;
          tag: Phaser.GameObjects.BitmapText;
        }
      | { kind: 'text'; text: Phaser.GameObjects.BitmapText }
      | {
          kind: 'stat';
          key: Phaser.GameObjects.BitmapText;
          values: Phaser.GameObjects.BitmapText[];
        }
      | { kind: 'divider' }
      | {
          kind: 'pair';
          left: Phaser.GameObjects.BitmapText;
          right: Phaser.GameObjects.BitmapText;
        };
    const rows: Row[] = [];
    const header = (name: string, color: number, tag: string) =>
      rows.push({
        kind: 'header',
        name: make(name, color),
        color,
        tag: make(tag, MUTED),
      });
    const line = (value: string, tint: number) =>
      rows.push({ kind: 'text', text: make(value, tint) });

    const status = this.statusOf(state, item);
    const look = LOOK[status];
    const def = item.def;
    const found = def ? upgradeLevel(def.id) : undefined;
    if (item.kind === 'root') {
      header('Start', GOLD, 'TIER 0');
      line('PAWN SHOP', TEXT);
      line('Every branch grows from here.', C('5'));
    } else if (!def || !found) {
      header('New branch', MUTED, 'TIER 1');
      line('COMING SOON', TEXT);
      line('Room for a future upgrade.', C('5'));
    } else {
      const { track, level } = found;
      header(
        capitalise(def.branch),
        BRANCH_COLOR[def.branch],
        `TIER ${upgradeTier(def.id)}  LV ${level}/${track.costs.length}`,
      );
      line(track.name.toUpperCase(), TEXT);
      line(def.description, C('5'));
      const before = statText(track.id, withLevel(state, track.id, level - 1));
      const after = statText(track.id, withLevel(state, track.id, level));
      rows.push({
        kind: 'stat',
        key: make(track.statName, MUTED),
        values: [make(before, TEXT), make(' -> ', GOLD), make(after, TEXT)],
      });
      const missing = missingPrerequisites(state, def.id).map((u) => {
        const m = upgradeLevel(u.id);
        return m ? `${m.track.name} Lv ${m.level}` : u.name;
      });
      if (missing.length) line(`Needs: ${missing.join(', ')}`, MUTED);
      rows.push({ kind: 'divider' });
      const words = {
        owned: 'Owned',
        available: 'Click to buy',
        poor: `Need $${def.cost - state.money} more`,
        locked: 'Locked',
        soon: '',
      }[status];
      rows.push({
        kind: 'pair',
        left: make(`$${def.cost}`, look.price),
        right: make(words, look.status),
      });
    }

    const W = this.screen.width;
    const H = this.screen.height;
    const padX = this.s(18);
    const padY = this.s(16);
    const gap = this.s(10);
    const square = this.s(8);
    const boxPad = this.s(8);
    const space = this.s(16); // between a row's left and right parts
    const valuesWidth = (v: Phaser.GameObjects.BitmapText[]) =>
      v.reduce((sum, t) => sum + t.width, 0);
    const natural = Math.max(
      ...rows.map((r) => {
        switch (r.kind) {
          case 'header':
            return square + this.s(8) + r.name.width + space + r.tag.width;
          case 'pair':
            return r.left.width + space + r.right.width;
          default:
            return 0;
        }
      }),
    );
    const width = Math.min(
      Math.max(this.s(280), Math.ceil(natural) + 2 * padX),
      W - this.s(24),
    );
    const inner = width - 2 * padX;

    const parts: Phaser.GameObjects.GameObject[] = [];
    let y = padY;
    for (const row of rows) {
      switch (row.kind) {
        case 'header': {
          const box = this.add
            .rectangle(
              padX,
              y + Math.round((row.name.height - square) / 2),
              square,
              square,
              row.color,
            )
            .setOrigin(0);
          row.name.setPosition(padX + square + this.s(8), y);
          row.tag.setPosition(width - padX - row.tag.width, y);
          parts.push(box, row.name, row.tag);
          y += row.name.height + gap;
          break;
        }
        case 'text':
          row.text.setMaxWidth(inner).setPosition(padX, y);
          parts.push(row.text);
          y += row.text.height + gap;
          break;
        case 'stat': {
          // "Bag slots      6 -> 8", or the values on a second line when
          // they don't fit beside the name.
          const top = y;
          const boxInner = inner - 2 * boxPad;
          const together =
            row.key.width + space + valuesWidth(row.values) <= boxInner;
          y += boxPad;
          row.key.setPosition(padX + boxPad, y);
          if (!together) y += row.key.height + this.s(4);
          let x = width - padX - boxPad;
          for (const t of [...row.values].reverse()) {
            x -= t.width;
            t.setPosition(x, y);
          }
          y += row.key.height + boxPad;
          parts.push(
            this.add.rectangle(padX, top, inner, y - top, BG).setOrigin(0),
            row.key,
            ...row.values,
          );
          y += gap;
          break;
        }
        case 'divider': {
          const dash = this.s(4);
          for (let x = 0; x < inner; x += 2 * dash) {
            parts.push(
              this.add
                .rectangle(
                  padX + x,
                  y,
                  Math.min(dash, inner - x),
                  dash,
                  PANEL_BORDER,
                )
                .setOrigin(0),
            );
          }
          y += dash + gap;
          break;
        }
        case 'pair':
          row.left.setPosition(padX, y);
          row.right.setPosition(width - padX - row.right.width, y);
          parts.push(row.left, row.right);
          y += row.left.height + gap;
          break;
      }
    }
    const height = y - gap + padY;

    // Shadow, box and a cream notched border behind the text.
    const g = this.add.graphics();
    const b = this.s(BORDER);
    g.fillStyle(BG, 0.45).fillRect(
      this.s(8) - b,
      this.s(8) - b,
      width + 2 * b,
      height + 2 * b,
    );
    this.panelBox(g, 0, 0, width, height, PANEL, TEXT);
    this.popup.add([g, ...parts]);

    // Placement: right of the node, or left if it doesn't fit; kept on screen.
    const sx = this.tree.x + this.s(item.x);
    const sy = this.tree.y + this.s(item.y);
    const half = this.s(item.size) / 2;
    let left = sx + half + this.s(16);
    if (left + width > W - this.s(12)) left = sx - half - this.s(16) - width;
    left = Phaser.Math.Clamp(left, this.s(12), W - width - this.s(12));
    const top = Phaser.Math.Clamp(
      sy - this.s(70),
      this.s(12),
      H - height - this.s(12),
    );
    this.popup.setPosition(Math.round(left), Math.round(top));
  }

  // ------------------------------------------------------------------ buying

  private setHover(index: number): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.redraw();
  }

  /** Clicking an available node buys it; anything else does nothing. */
  private tryBuy(index: number): void {
    const item = this.items[index];
    const def = item?.def;
    if (!def || nodeState(gameStore.get(), def.id) !== 'affordable') return;
    let bought = false;
    gameStore.update((state) => {
      bought = buyUpgrade(state, def.id) === null;
    });
    if (!bought) return;
    playSfx('upgradeBought'); // A8's purchase sound
    this.celebrate(item);
  }

  /**
   * Buying feedback: the node pops and flashes white, gold sparks fly out,
   * and a spark runs along each line to the next level, which pops when it
   * arrives. Nothing moves with "reduce motion" on.
   */
  private celebrate(item: TreeItem): void {
    if (gameStore.get().settings.reduceMotion) return;
    this.pop(item, 1.25);
    item.icon?.setTintFill(C('W'));
    this.time.delayedCall(90, () => item.icon?.clearTint());

    const a = this.art;
    const cx = this.s(item.x);
    const cy = this.s(item.y);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const distance = this.s(40 + (i % 3) * 8);
      const spark = this.add.rectangle(
        cx,
        cy,
        2 * a,
        2 * a,
        C(i % 2 ? 'y' : 'W'),
      );
      this.tree.add(spark);
      this.tweens.add({
        targets: spark,
        x: cx + Math.cos(angle) * distance,
        y: cy + Math.sin(angle) * distance,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
    for (const edge of this.edges) {
      if (edge.from !== item) continue;
      const next = edge.to;
      const comet = this.add.rectangle(cx, cy, 4 * a, 4 * a, C('y'));
      this.tree.add(comet);
      const distance = Math.hypot(this.s(next.x) - cx, this.s(next.y) - cy);
      this.tweens.add({
        targets: comet,
        x: this.s(next.x),
        y: this.s(next.y),
        delay: 120,
        duration: Math.round(distance * 2.5),
        ease: 'Sine.easeInOut',
        onComplete: () => {
          comet.destroy();
          this.pop(next, 1.12);
        },
      });
    }
  }

  private pop(item: TreeItem, scale: number): void {
    this.tweens.killTweensOf(item.root);
    item.root.setScale(1);
    this.tweens.add({
      targets: item.root,
      scale,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  // ---------------------------------------------------------------- keyboard

  private onKey(event: KeyboardEvent): void {
    const arrows: Record<string, Direction | undefined> = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
      a: 'left',
      d: 'right',
      w: 'up',
      s: 'down',
    };
    const direction = arrows[event.key];
    if (direction) {
      // The nearest node that way, starting from START.
      const from = this.hovered >= 0 ? this.hovered : 0;
      const to = nextNode(this.items, from, direction);
      this.setHover(to);
      this.scrollIntoView(this.items[to]);
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      if (this.hovered >= 0) this.tryBuy(this.hovered);
    } else if (event.key === 'Escape') {
      fadeTo(this, SceneKey.Shop);
    }
  }

  // ----------------------------------------------------------------- pointer

  /** Drag anywhere to move around; the wheel moves too. */
  private setUpPointer(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.drag = { x: p.x, y: p.y, pan: { ...this.pan }, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      const dx = p.x - this.drag.x;
      const dy = p.y - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > this.s(DRAG_THRESHOLD)) {
        this.drag.moved = true;
      }
      if (this.drag.moved) {
        this.setPan(this.drag.pan.x + dx, this.drag.pan.y + dy);
      }
    });
    // Nodes hear pointerup before the scene, so they still see the drag.
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, dx: number, dy: number) => {
        this.setPan(
          this.pan.x - Math.sign(dx) * this.s(WHEEL_STEP),
          this.pan.y - Math.sign(dy) * this.s(WHEEL_STEP),
        );
      },
    );
  }

  /** Moves the camera, on whole pixels and not too far from the tree. */
  private setPan(x: number, y: number): void {
    const limitX = this.s(PAN_LIMIT.x);
    const limitY = this.s(PAN_LIMIT.y);
    this.pan = {
      x: Phaser.Math.Clamp(Math.round(x), -limitX, limitX),
      y: Phaser.Math.Clamp(Math.round(y), -limitY, limitY),
    };
    const ox = Math.round(this.screen.width / 2) + this.pan.x;
    const oy = Math.round(this.screen.height / 2) + this.pan.y;
    this.tree.setPosition(ox, oy);
    // The dots move with the tree.
    this.dots.setTilePosition(-ox / this.art, -oy / this.art);
    this.redraw();
  }

  /** Pans so a keyboard-selected node is on screen. */
  private scrollIntoView(item: TreeItem | undefined): void {
    if (!item) return;
    const margin = this.s(item.size);
    const sx = this.tree.x + this.s(item.x);
    const sy = this.tree.y + this.s(item.y);
    let { x, y } = this.pan;
    if (sx < margin) x += margin - sx;
    if (sx > this.screen.width - margin) x -= sx - (this.screen.width - margin);
    if (sy < margin * 2) y += margin * 2 - sy;
    if (sy > this.screen.height - margin)
      y -= sy - (this.screen.height - margin);
    this.setPan(x, y);
  }

  private layout(width: number, height: number): void {
    // A different UI scale needs every size redone: rebuild the screen.
    if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
      this.scene.restart();
      return;
    }
    this.screen = { width, height };
    this.dots.setSize(width, height);
    this.setPan(this.pan.x, this.pan.y);
  }

  // ----------------------------------------------------------------- helpers

  /** A length from the owner's design (1280x720 px) at this UI scale. */
  private s(length: number): number {
    return px(length * DESIGN_TO_GAME, this.k);
  }

  /** A whole scale for small pixel art shown `size` px big in the design. */
  private artScale(size: number, grid: number): number {
    return Math.max(1, Math.round((size / grid) * DESIGN_TO_GAME * this.k));
  }

  private get font(): number {
    return fontSize(8, this.k);
  }

  /** Game pixels per art pixel for the background dots. */
  private get art(): number {
    return uiArtScale(this.k);
  }

  /** Icons: 16x16 art, 36 px in the design, at a whole scale. */
  private get iconScale(): number {
    return this.artScale(36, 16);
  }

  /** START's coin: 44 px in the design. */
  private get coinScale(): number {
    return this.artScale(44, 16);
  }

  /** The check and padlock badges: 10x10 art, 18 px in the design. */
  private get badgeScale(): number {
    return this.artScale(18, 10);
  }

  /**
   * The pixels of a straight line between two items' centres, with
   * Bresenham's line algorithm (it picks the pixel nearest the true line at
   * each step), so the line stays on whole pixels. Nodes are drawn on top.
   */
  private linePixels(from: TreeItem, to: TreeItem): { x: number; y: number }[] {
    let x = this.s(from.x);
    let y = this.s(from.y);
    const endX = this.s(to.x);
    const endY = this.s(to.y);
    const dx = Math.abs(endX - x);
    const dy = -Math.abs(endY - y);
    const stepX = x < endX ? 1 : -1;
    const stepY = y < endY ? 1 : -1;
    let error = dx + dy;
    const pixels: { x: number; y: number }[] = [];
    for (;;) {
      pixels.push({ x, y });
      if (x === endX && y === endY) return pixels;
      const twice = 2 * error;
      if (twice >= dy) {
        error += dy;
        x += stepX;
      }
      if (twice <= dx) {
        error += dx;
        y += stepY;
      }
    }
  }
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
