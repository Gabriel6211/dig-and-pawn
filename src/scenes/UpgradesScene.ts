import Phaser from 'phaser';
import { t } from '../i18n';
import {
  trackName,
  trackStatName,
  upgradeDescription,
  upgradeName,
} from '../i18n/content';
import { playSfx } from '../audio/audio';
import {
  levelId,
  TREE_LABELS,
  TREE_PLACEHOLDERS,
  TREE_ROOT,
  TREE_TAG,
  UPGRADES,
  upgradeLevel,
  type TreeCell,
  type UpgradeTrack,
} from '../data/upgrades';
import { bagSize } from '../systems/bag';
import { detectorStats } from '../systems/detector';
import { withoutEvent } from '../systems/dailyEvents';
import { digTools } from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { customerShare } from '../systems/customers';
import type { HintFacts } from '../systems/onboarding';
import { runDurationMs } from '../systems/run';
import { USUAL_CUSTOMERS_PER_DAY } from '../systems/shop';
import type { GameState } from '../systems/state';
import {
  buyUpgrade,
  displaySlotCount,
  getModifiers,
  missingPrerequisites,
  nextNode,
  nodeState,
  trackLevel,
  upgradeTier,
  type Direction,
  type NodeState,
} from '../systems/upgrades';
import { RARITIES } from '../types/items';
import type { UpgradeBranch, UpgradeDef } from '../types/upgrades';
import type { Button } from '../ui/Button';
import { makeClickable } from '../ui/clickable';
import { TapPeek } from '../ui/tapPeek';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import {
  createHeading,
  createMenuButton,
  drawDashes,
  drawTicket,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { TREE_COIN, TREE_LOCK, TREE_QUESTION } from '../ui/uiKit';
import { usingTouch } from '../ui/touch';
import { addBackdrop } from './backdrop';
import { confirmPurchase } from './confirmPurchase';
import { MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeTo } from './transition';

// Layout in the 960x540 design; p() scales it by the UI scale k.
const SHEET = { x: 20, y: 54, width: 920, height: 476 };
/** The tree's middle (START) on the 960x540 design. */
const CENTRE = { x: MIN_WIDTH / 2, y: SHEET.y + SHEET.height / 2 };
/** Title and button sit in the gaps above and below START, from the middle. */
const TITLE = { y: -206, dashes: -182, width: 208 };
const BACK = { y: 205, width: 200, height: 44, cap: 13 };
/** A tag's parts: its border, the branch's band and the price strip. */
const TAG = { border: 2, band: 4, strip: 14 };
/** A stacked tag's level pips (E11): size, gap, and room kept under the icon. */
const PIP = { size: 4, gap: 3, room: 10 };
const ROOT = 64;
const LINE = 4;
/** Drag further than this (with the button down) to pan instead of click. */
const DRAG_THRESHOLD = 4;
/** How far the tree can be dragged from the middle. */
const PAN_LIMIT = { x: 320, y: 180 };
const LIFT = 4; // a hovered tag rises this much
const POPUP = { width: 290, pad: 16, gap: 9, footer: 30 };

const C = paletteColor;

/** Each branch's ink: dark enough to read on paper. */
const BRANCH_COLOR: Record<UpgradeBranch, number> = {
  detector: C('B'),
  digging: C('r'),
  gear: C('F'),
  shop: C('p'),
  knowledge: C('R'),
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

interface Look {
  border: number;
  /** Behind the icon: dark, as light icons need it on paper. */
  well: number;
  strip: number;
  ink: number;
  icon: number;
}

/** The menus' button colours: green = owned, orange = buy, red = too dear. */
const LOOK: Record<Status, Look> = {
  owned: {
    border: C('e'),
    well: C('e'),
    strip: C('F'),
    ink: PAPER.face,
    icon: 1,
  },
  available: {
    border: C('e'),
    well: C('e'),
    strip: C('O'),
    ink: C('o'),
    icon: 1,
  },
  poor: {
    border: C('e'),
    well: C('e'),
    strip: PAPER.face,
    ink: PAPER.red,
    icon: 0.8,
  },
  locked: {
    border: PAPER.dashes,
    well: C('u'),
    strip: PAPER.face,
    ink: PAPER.label,
    icon: 0.35,
  },
  soon: {
    border: PAPER.dashes,
    well: PAPER.face,
    strip: PAPER.face,
    ink: PAPER.label,
    icon: 1,
  },
};

/** The Price Guide has no number, so its levels are words (E11). */
const GUIDE_WORDS = [
  'upgrades.guide.0',
  'upgrades.guide.1',
  'upgrades.guide.2',
  'upgrades.guide.3',
] as const;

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
    // P3 shop upgrades
    // P3: short values like the others; the row doesn't wrap.
    case 'lights':
      return `${Math.round(USUAL_CUSTOMERS_PER_DAY + getModifiers(s).customersPerDay)}`;
    case 'velvet':
      return `+${Math.round(getModifiers(s).priceTolerance * 100)}%`;
    case 'cabinet':
      return `${Math.round(customerShare('collector', getModifiers(s)) * 100)}%`;
    case 'cleaning':
      return `+${getModifiers(s).cleaning}`;
    // P13 dig perks: steps taken off every dig, and how much of the tier shows.
    case 'spade': {
      const cut = digTools(s).stepCut;
      return cut === 0 ? '0' : `-${cut}`;
    }
    case 'eye':
      return `${trackLevel(s, trackId)}/${RARITIES.length}`;
    case 'expert':
      return t(
        getModifiers(s).expertAppraisal > 0
          ? 'upgrades.expert.1'
          : 'upgrades.expert.0',
      );
    default:
      // Price Guide tracks (E11).
      return t(GUIDE_WORDS[trackLevel(s, trackId)] ?? GUIDE_WORDS[0]);
  }
}

/**
 * The level a stacked tag (E11) shows: the next one to buy, or the last one
 * once every level is owned.
 */
function currentLevel(s: Readonly<GameState>, track: UpgradeTrack): UpgradeDef {
  const level = Math.min(trackLevel(s, track.id) + 1, track.costs.length);
  const def = UPGRADES.find((u) => u.id === levelId(track.id, level));
  if (!def) throw new Error(`no level ${level} of ${track.id}`);
  return def;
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
  /** For a stacked track's tag, the level it shows now (see currentLevel). */
  def?: UpgradeDef;
  /** A stacked track (E11): one tag for all its levels. */
  stacked?: UpgradeTrack;
  /** Design px from START. */
  x: number;
  y: number;
  width: number;
  height: number;
  root: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  icon?: Phaser.GameObjects.Image;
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
 * The upgrade tree (P1; A11), a sheet of paper in A15's style over a blurred
 * picture of the shop. START sits in the middle and six arms go out like a
 * star, one price tag per upgrade level, joined to the tags it needs. It all
 * fits on the sheet; drag or scroll to move it around. Hover a tag for its
 * ticket; click it to buy it; Esc goes back to the shop.
 *
 * Rules live in systems/upgrades.ts; this scene only draws and handles input.
 */
export class UpgradesScene extends Phaser.Scene {
  private k = 1;
  private content!: Phaser.GameObjects.Container;
  private tree!: Phaser.GameObjects.Container;
  private edgeGraphics!: Phaser.GameObjects.Graphics;
  private items: TreeItem[] = [];
  private edges: TreeEdge[] = [];
  private edgesDrawnFor: string | null = null;
  private popup!: Phaser.GameObjects.Container;
  /** The hovered (or keyboard-selected) item, -1 for none. */
  private hovered = -1;
  private screen = { width: 0, height: 0 };
  /** How far the tree is moved from the middle of the sheet, in screen px. */
  private pan = { x: 0, y: 0 };
  private drag: {
    x: number;
    y: number;
    pan: { x: number; y: number };
    moved: boolean;
  } | null = null;
  private back!: Button;
  /** Touch: the first tap on a node shows its ticket, the second buys (M3). */
  private peek!: TapPeek<number>;

  constructor() {
    super(SceneKey.Upgrades);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(): void {
    this.items = [];
    this.edges = [];
    this.edgesDrawnFor = null;
    this.hovered = -1;
    this.pan = { x: 0, y: 0 };
    this.drag = null;
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    const p = (length: number) => this.p(length);
    this.peek = new TapPeek(this, (index) => this.setHover(index ?? -1));
    this.cameras.main.setBackgroundColor(COLORS.ink);
    const backdrop = addBackdrop(this);
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.45).setOrigin(0);
    this.content = this.add.container();
    const sheet = this.add.graphics();
    drawTicket(
      sheet,
      p(SHEET.x),
      p(SHEET.y),
      p(SHEET.width),
      p(SHEET.height),
      this.k,
    );
    this.content.add(sheet);
    this.buildTree();
    this.popup = this.add.container();
    // The sheet's edges cut off the tree; a mask isn't drawn itself.
    const window = this.make.graphics({}, false);
    this.tree.setMask(window.createGeometryMask());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.destroy());
    this.setUpPointer();

    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.onKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    // Money can change while the tree is open (e.g. the F9 debug panel).
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    onLayout(this, (width, height) => {
      // A different UI scale needs every size redone: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart();
        return;
      }
      this.screen = { width, height };
      const safe = safeArea(width, height, this.k);
      this.content.setPosition(safe.x, safe.y);
      const inside = this.sheetInside();
      window.clear().fillStyle(0xffffff).fillRectShape(inside);
      backdrop?.setDisplaySize(width, height);
      dim.setSize(width, height);
      this.redraw();
    });
    // Only the sheet fades in: the shop stays in view, blurred, behind it.
    for (const layer of [dim, this.content]) layer.setAlpha(0);
    this.tweens.add({
      targets: [dim, this.content],
      alpha: 1,
      duration: 200,
    });
  }

  /** For the tutorial's hints (R2). */
  hintFacts(): HintFacts {
    return { screen: 'Upgrades' };
  }

  // ---------------------------------------------------------------- building

  private buildTree(): void {
    const p = (length: number) => this.p(length);
    this.tree = this.add.container(p(CENTRE.x), p(CENTRE.y));
    this.content.add(this.tree);
    this.edgeGraphics = this.add.graphics();
    const title = createHeading(
      this,
      0,
      p(TITLE.y),
      t('upgrades.title'),
      20,
      this.k,
      PAPER.red,
    );
    const rule = this.add.graphics();
    const ruleWidth = p(TITLE.width);
    drawDashes(
      rule,
      -Math.floor(ruleWidth / 2),
      p(TITLE.dashes),
      ruleWidth,
      p(8),
      p(4),
    );
    this.tree.add([this.edgeGraphics, title, rule]);

    for (const label of TREE_LABELS) this.makeLabel(label);

    const root = this.makeItem('root', TREE_ROOT, ROOT, ROOT);
    root.icon = this.addImage(root, TREE_COIN, this.fit(16, ROOT - 12));
    this.items.push(root);

    for (const def of UPGRADES) {
      const found = upgradeLevel(def.id);
      const stacked = found?.track.stacked ? found.track : undefined;
      // A stacked track gets one tag, made for its level 1.
      if (stacked && found?.level !== 1) continue;
      const item = this.makeItem(
        'upgrade',
        def,
        TREE_TAG.width,
        TREE_TAG.height,
        def,
      );
      item.stacked = stacked;
      const { border, band, strip } = TAG;
      // A stacked tag keeps room under its icon for the level pips.
      const well =
        TREE_TAG.height - 2 * border - band - strip - (stacked ? PIP.room : 0);
      item.icon = this.addImage(item, def.icon, this.fit(16, well));
      const top = -Math.floor(p(item.height) / 2);
      item.icon.y = top + p(border + band) + Math.floor(p(well) / 2);
      const lock = this.addImage(item, TREE_LOCK, this.fit(10, 16));
      lock.setPosition(
        Math.floor(p(item.width) / 2) - p(border + 8),
        top + p(border + band + 9),
      );
      item.lock = lock;
      item.price = this.text(10, '', PAPER.value);
      item.root.add(item.price);
      this.items.push(item);
    }

    for (const spot of TREE_PLACEHOLDERS) {
      const item = this.makeItem('soon', spot, TREE_TAG.width, TREE_TAG.height);
      // A pixel "?" (5x8), placed on whole pixels in the middle of the tag.
      const scale = this.fit(8, 24);
      const q = this.add
        .image(
          -Math.round((5 * scale) / 2),
          -Math.round((8 * scale) / 2),
          TREE_QUESTION,
        )
        .setOrigin(0)
        .setScale(scale);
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
      const zone = this.add.zone(
        p(item.x),
        p(item.y),
        p(item.width),
        p(item.height),
      );
      makeClickable(zone, {
        when: () =>
          !this.drag?.moved &&
          this.onSheet(this.input.activePointer) &&
          this.canBuy(item),
      });
      zone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        if (!this.peek.hovers(pointer)) return;
        if (!this.drag?.moved && this.onSheet(pointer)) this.setHover(i);
      });
      zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        // A drag is not a click.
        if (this.drag && !this.drag.moved && this.onSheet(pointer)) {
          if (this.peek.tap(pointer, i)) this.tryBuy(i);
        }
      });
      zone.on('pointerout', (pointer: Phaser.Input.Pointer) => {
        if (!this.peek.hovers(pointer)) return;
        if (this.hovered === i) this.setHover(-1);
      });
      this.tree.add(this.peek.zone(zone));
    });

    // Stays put while the tree moves under it.
    this.back = createMenuButton(
      this,
      p(CENTRE.x),
      p(CENTRE.y + BACK.y),
      this.k,
      {
        ...BACK,
        label: t('upgrades.back'),
        look: 'paper',
        onClick: () => fadeTo(this, SceneKey.Shop),
      },
    );
    this.content.add(this.back);
  }

  private makeItem(
    kind: TreeItem['kind'],
    at: TreeCell,
    width: number,
    height: number,
    def?: UpgradeDef,
  ): TreeItem {
    const root = this.add.container(this.p(at.x), this.p(at.y));
    const g = this.add.graphics();
    root.add(g);
    this.tree.add(root);
    return { kind, def, x: at.x, y: at.y, width, height, root, g };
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
    const text = this.text(10, t(`upgrades.branch.${label.branch}`), color);
    const square = this.p(8);
    const width = square + this.p(6) + Math.ceil(text.width);
    const back = { left: 0, centre: 0.5, right: 1 }[label.anchor];
    const left = this.p(label.x) - Math.round(width * back);
    const middle = this.p(label.y);
    const box = this.add
      .rectangle(left, middle - Math.floor(square / 2), square, square, color)
      .setOrigin(0);
    text.setPosition(
      left + square + this.p(6),
      middle - Math.floor(bodyFontFor(10 * this.k).height / 2),
    );
    this.tree.add([box, text]);
  }

  // ----------------------------------------------------------------- drawing

  private redraw(): void {
    const state = gameStore.get();
    for (const item of this.items) {
      if (item.stacked) item.def = currentLevel(state, item.stacked);
    }
    this.drawEdges(state);
    this.items.forEach((item, i) =>
      this.drawItem(state, item, i === this.hovered),
    );
    this.drawPopup(state);
  }

  private statusOf(state: Readonly<GameState>, item: TreeItem): Status {
    if (item.kind === 'root') return 'owned';
    if (item.kind === 'soon' || !item.def) return 'soon';
    return STATUS_OF[nodeState(state, item.def.id)];
  }

  private owned(state: Readonly<GameState>, item: TreeItem): boolean {
    return this.statusOf(state, item) === 'owned';
  }

  /** Bought, or for a stacked tag at least one of its levels: its lines go green. */
  private started(state: Readonly<GameState>, item: TreeItem): boolean {
    if (item.stacked) return trackLevel(state, item.stacked.id) > 0;
    return this.owned(state, item);
  }

  /** Lines: green once bought, brown to the next step, dashed further on. */
  private drawEdges(state: Readonly<GameState>): void {
    const key = state.purchasedUpgradeIds.join(',');
    if (key === this.edgesDrawnFor) return;
    this.edgesDrawnFor = key;
    const g = this.edgeGraphics.clear();
    const t = this.p(LINE);
    const draw = (
      pixels: TreeEdge['pixels'],
      color: number,
      size: number,
      dash = 0,
    ) => {
      const offset = Math.floor(size / 2);
      g.fillStyle(color);
      pixels.forEach((at, i) => {
        if (dash && i % (2 * dash) >= dash) return;
        g.fillRect(at.x - offset, at.y - offset, size, size);
      });
    };
    for (const { from, to, pixels } of this.edges) {
      if (to.kind === 'soon' || !this.started(state, from)) {
        draw(pixels, PAPER.dashes, this.p(3), this.p(6));
      } else {
        draw(pixels, PAPER.border, t + 2 * this.p(2));
        draw(pixels, this.started(state, to) ? C('G') : PAPER.dashes, t);
      }
    }
  }

  /** One tag: its look by status, its icon, padlock and price. */
  private drawItem(
    state: Readonly<GameState>,
    item: TreeItem,
    hovered: boolean,
  ): void {
    const p = (length: number) => this.p(length);
    const status = this.statusOf(state, item);
    const look = LOOK[status];
    const w = p(item.width);
    const h = p(item.height);
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const b = p(TAG.border);
    const lift = hovered ? p(LIFT) : 0;
    item.root.y = p(item.y) - lift;
    const g = item.g.clear();
    if (status !== 'soon' && status !== 'locked') {
      // The shadow stays on the paper while the tag lifts off it.
      const shadow = p(2) + lift;
      g.fillStyle(PAPER.border, 0.35).fillRect(x + shadow, y + shadow, w, h);
    }
    if (hovered) {
      const ring = p(3);
      g.fillStyle(C('O'));
      g.fillRect(x - ring, y - ring, w + 2 * ring, h + 2 * ring);
    }
    if (status === 'soon') {
      this.drawDashedBox(g, x, y, w, h);
      return;
    }
    g.fillStyle(look.border).fillRect(x, y, w, h);
    g.fillStyle(look.well).fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
    if (item.kind === 'root') {
      // START's medal: a gold frame around the coin.
      const f = p(3);
      g.fillStyle(C('Y')).fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
      g.fillStyle(look.well);
      g.fillRect(x + b + f, y + b + f, w - 2 * (b + f), h - 2 * (b + f));
      return;
    }
    if (!item.def) return;
    // A Price Guide tag's band is its rarity's colour (E11).
    const rarity = item.stacked?.rarity;
    g.fillStyle(
      rarity ? RARITY_COLORS[rarity] : BRANCH_COLOR[item.def.branch],
      look.icon,
    );
    g.fillRect(x + b, y + b, w - 2 * b, p(TAG.band));
    const stripH = p(TAG.strip);
    const stripY = y + h - b - stripH;
    g.fillStyle(look.strip).fillRect(x + b, stripY, w - 2 * b, stripH);
    if (item.stacked) {
      // One pip per level, green once bought, centred over the strip.
      const levels = item.stacked.costs.length;
      const owned = trackLevel(state, item.stacked.id);
      const size = p(PIP.size);
      const gap = p(PIP.gap);
      const row = levels * size + (levels - 1) * gap;
      const pipY = stripY - p(PIP.room - PIP.size) / 2 - size;
      for (let i = 0; i < levels; i++) {
        g.fillStyle(i < owned ? C('G') : PAPER.dashes);
        g.fillRect(
          -Math.floor(row / 2) + i * (size + gap),
          Math.round(pipY),
          size,
          size,
        );
      }
    }
    item.icon?.setAlpha(look.icon);
    item.lock?.setVisible(status === 'locked');
    if (!item.price) return;
    item.price
      .setText(status === 'owned' ? t('upgrades.owned') : `$${item.def.cost}`)
      .setTint(look.ink);
    item.price.setPosition(
      -Math.floor(item.price.width / 2),
      stripY + Math.floor((stripH - bodyFontFor(10 * this.k).height) / 2),
    );
  }

  private drawDashedBox(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const b = this.p(TAG.border);
    const dash = this.p(6);
    g.fillStyle(PAPER.face).fillRect(x, y, w, h);
    g.fillStyle(PAPER.dashes);
    for (let d = 0; d < w; d += 2 * dash) {
      const len = Math.min(dash, w - d);
      g.fillRect(x + d, y, len, b);
      g.fillRect(x + d, y + h - b, len, b);
    }
    for (let d = 0; d < h; d += 2 * dash) {
      const len = Math.min(dash, h - d);
      g.fillRect(x, y + d, b, len);
      g.fillRect(x + w - b, y + d, b, len);
    }
  }

  /**
   * The hovered tag's ticket: branch and tier, name, effect, the stat before
   * and after, what's missing, then cost and status. It never takes the
   * mouse, so it can't steal the hover from its tag.
   */
  private drawPopup(state: Readonly<GameState>): void {
    this.popup.removeAll(true);
    const item = this.items[this.hovered];
    if (!item) return;
    const p = (length: number) => this.p(length);
    const g = this.add.graphics();
    this.popup.add(g);
    const left = p(POPUP.pad);
    const right = p(POPUP.width - POPUP.pad);
    const inner = right - left;
    const dashes: [x: number, y: number, width: number, size: number][] = [];
    let y = p(POPUP.pad);

    const add = (cap: number, value: string, tint: number) => {
      const text = this.text(cap, value, tint).setPosition(left, y);
      this.popup.add(text);
      return text;
    };
    const toRight = (text: Phaser.GameObjects.BitmapText) => {
      text.x = right - Math.ceil(text.width);
      return text;
    };
    const next = (text: Phaser.GameObjects.BitmapText) => {
      y += Math.ceil(text.height) + p(POPUP.gap);
    };
    const paragraph = (cap: number, value: string, tint: number) =>
      next(add(cap, value, tint).setMaxWidth(inner));
    const tearLine = () => {
      dashes.push([left, y, inner, 4]);
      y += p(3 + POPUP.gap);
    };
    const header = (name: string, color: number, tag: string) => {
      const text = add(10, name, color);
      toRight(add(10, tag, PAPER.label));
      next(text);
      tearLine();
    };

    const status = this.statusOf(state, item);
    const def = item.def;
    const found = def ? upgradeLevel(def.id) : undefined;
    let footer: { price: string; words: string } | null = null;
    if (item.kind === 'root') {
      header(t('upgrades.start'), PAPER.red, t('upgrades.tier', { tier: 0 }));
      paragraph(14, t('upgrades.root'), PAPER.value);
      paragraph(10, t('upgrades.rootText'), PAPER.label);
    } else if (!def || !found) {
      header(
        t('upgrades.newBranch'),
        PAPER.label,
        t('upgrades.tier', { tier: 1 }),
      );
      paragraph(14, t('upgrades.soon'), PAPER.value);
      paragraph(10, t('upgrades.soonText'), PAPER.label);
    } else {
      const { track, level } = found;
      header(
        t(`upgrades.branch.${def.branch}`),
        BRANCH_COLOR[def.branch],
        t('upgrades.tier', { tier: upgradeTier(def.id) }),
      );
      paragraph(14, trackName(track), PAPER.value);
      const levelText = toRight(
        add(10, `${level}/${track.costs.length}`, PAPER.value),
      );
      const row = (
        label: string,
        value: Phaser.GameObjects.BitmapText,
      ): void => {
        const name = add(10, label, PAPER.label);
        value.y = y;
        const start = left + Math.ceil(name.width) + p(6);
        // Too long for one line: the value goes under its name.
        if (value.x - p(6) < start) {
          next(name);
          value.y = y;
        } else {
          const dotsY = y + bodyFontFor(10 * this.k).height - p(2);
          dashes.push([start, dotsY, value.x - p(6) - start, 2]);
        }
        next(value);
      };
      paragraph(10, upgradeDescription(def), PAPER.label);
      row(t('upgrades.level'), levelText);
      const owned = withoutEvent(state); // what upgrades do, not today's event
      const before = statText(track.id, withLevel(owned, track.id, level - 1));
      const after = statText(track.id, withLevel(owned, track.id, level));
      row(
        trackStatName(track),
        toRight(add(10, `${before} -> ${after}`, PAPER.value)),
      );
      const missing = missingPrerequisites(state, def.id).map(upgradeName);
      if (missing.length)
        paragraph(
          10,
          t('upgrades.needs', { names: missing.join(', ') }),
          PAPER.red,
        );
      footer = {
        price: `$${def.cost}`,
        words: {
          owned: t('upgrades.status.owned'),
          available: t(
            usingTouch()
              ? 'upgrades.status.available.touch'
              : 'upgrades.status.available',
          ),
          poor: t('upgrades.status.poor', { amount: def.cost - state.money }),
          locked: t('upgrades.status.locked'),
          soon: '',
        }[status],
      };
    }

    const width = p(POPUP.width);
    const footerY = y;
    const footerH = p(POPUP.footer);
    let height = y + p(POPUP.pad - POPUP.gap);
    if (footer) {
      // A strip along the bottom, in the tag's own colours.
      const look = LOOK[status];
      y += Math.floor((footerH - bodyFontFor(10 * this.k).height) / 2);
      add(10, footer.price, look.ink);
      toRight(add(10, footer.words, look.ink));
      height = footerY + footerH + p(4);
    }
    drawTicket(g, 0, 0, width, height, this.k);
    for (const [x, dashY, length, size] of dashes) {
      const thin = size === 2;
      drawDashes(g, x, dashY, length, p(thin ? 2 : 8), p(thin ? 2 : 3));
    }
    if (footer) {
      const line = p(4);
      g.fillStyle(LOOK[status].border);
      g.fillRect(line, footerY - p(2), width - 2 * line, p(2));
      g.fillStyle(LOOK[status].strip);
      g.fillRect(line, footerY, width - 2 * line, footerH);
    }

    // Right of the tag, or left if it doesn't fit; kept on screen.
    const W = this.screen.width;
    const H = this.screen.height;
    const margin = p(12);
    const sx = this.content.x + this.tree.x + p(item.x);
    const sy = this.content.y + this.tree.y + p(item.y);
    const away = Math.floor(p(item.width) / 2) + p(14);
    const onRight = sx + away + width + margin <= W;
    this.popup.setPosition(
      Math.round(
        Phaser.Math.Clamp(
          onRight ? sx + away : sx - away - width,
          margin,
          W - width - margin,
        ),
      ),
      Math.round(
        Phaser.Math.Clamp(sy - height / 2, margin, H - height - p(8) - margin),
      ),
    );
  }

  // ------------------------------------------------------------------ buying

  private setHover(index: number): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.redraw();
  }

  private canBuy({ def }: TreeItem): boolean {
    return !!def && nodeState(gameStore.get(), def.id) === 'affordable';
  }

  /** Clicking an available node asks to buy it; anything else does nothing. */
  private tryBuy(index: number): void {
    const item = this.items[index];
    const def = item?.def;
    if (!def || !this.canBuy(item)) return;
    confirmPurchase(this, { name: upgradeName(def), cost: def.cost }, () =>
      this.buy(item, def),
    );
  }

  private buy(item: TreeItem, def: UpgradeDef): void {
    let bought = false;
    gameStore.update((state) => {
      bought = buyUpgrade(state, def.id) === null;
    });
    if (!bought) return;
    playSfx('upgradeBought'); // A8's purchase sound
    this.celebrate(item);
  }

  /**
   * Buying feedback: the tag pops and flashes white, sparks fly out, and a
   * spark runs along each line to the next level, which pops when it
   * arrives. Nothing moves with "reduce motion" on.
   */
  private celebrate(item: TreeItem): void {
    if (gameStore.get().settings.reduceMotion) return;
    this.pop(item, 1.25);
    item.icon?.setTintFill(C('W'));
    this.time.delayedCall(90, () => item.icon?.clearTint());

    const a = Math.max(1, Math.round(this.k));
    const cx = this.p(item.x);
    const cy = this.p(item.y);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const distance = this.p(36 + (i % 3) * 8);
      const spark = this.add.rectangle(
        cx,
        cy,
        3 * a,
        3 * a,
        C(i % 2 ? 'O' : 'R'),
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
      const comet = this.add.rectangle(cx, cy, 5 * a, 5 * a, C('O'));
      this.tree.add(comet);
      const distance = Math.hypot(this.p(next.x) - cx, this.p(next.y) - cy);
      this.tweens.add({
        targets: comet,
        x: this.p(next.x),
        y: this.p(next.y),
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

  /** Key events already acted on (Phaser can repeat one; see ui/Menu.ts). */
  private readonly handled = new WeakSet<KeyboardEvent>();

  private onKey(event: KeyboardEvent): void {
    if (this.handled.has(event)) return;
    this.handled.add(event);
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
      this.scrollIntoView(this.items[to]);
      this.setHover(to);
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      if (this.hovered >= 0) this.tryBuy(this.hovered);
    } else if (event.key === 'Escape') {
      fadeTo(this, SceneKey.Shop);
    }
  }

  // ----------------------------------------------------------------- pointer

  /** Drag the paper to move the tree; the wheel or trackpad moves it too. */
  private setUpPointer(): void {
    this.input.on(
      'pointerdown',
      (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (over.includes(this.back) || !this.onSheet(p)) return;
        this.drag = { x: p.x, y: p.y, pan: { ...this.pan }, moved: false };
      },
    );
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag) return;
      if (!p.isDown) {
        this.drag = null; // let go outside the game, or while paused
        return;
      }
      const dx = p.x - this.drag.x;
      const dy = p.y - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > this.p(DRAG_THRESHOLD)) {
        this.drag.moved = true;
      }
      if (!this.drag.moved) return;
      this.peek.close(); // no ticket while dragging
      this.setHover(-1);
      this.setPan(this.drag.pan.x + dx, this.drag.pan.y + dy);
    });
    // Tags hear pointerup before the scene, so they still see the drag.
    const release = () => (this.drag = null);
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, dx: number, dy: number) => {
        this.setHover(-1);
        this.setPan(this.pan.x - dx, this.pan.y - dy);
      },
    );
  }

  /** Moves the tree, on whole pixels and not too far. */
  private setPan(x: number, y: number): void {
    const limitX = this.p(PAN_LIMIT.x);
    const limitY = this.p(PAN_LIMIT.y);
    this.pan = {
      x: Phaser.Math.Clamp(Math.round(x), -limitX, limitX),
      y: Phaser.Math.Clamp(Math.round(y), -limitY, limitY),
    };
    this.tree.setPosition(
      this.p(CENTRE.x) + this.pan.x,
      this.p(CENTRE.y) + this.pan.y,
    );
  }

  /** Pans so a keyboard-selected tag is fully on the sheet. */
  private scrollIntoView(item: TreeItem): void {
    const inside = this.sheetInside();
    const sx = this.content.x + this.tree.x + this.p(item.x);
    const sy = this.content.y + this.tree.y + this.p(item.y);
    const mx = this.p(item.width / 2 + 8);
    const my = this.p(item.height / 2 + 8);
    this.setPan(
      this.pan.x +
        Phaser.Math.Clamp(sx, inside.left + mx, inside.right - mx) -
        sx,
      this.pan.y +
        Phaser.Math.Clamp(sy, inside.top + my, inside.bottom - my) -
        sy,
    );
  }

  /** The sheet inside its border, on screen. */
  private sheetInside(): Phaser.Geom.Rectangle {
    const line = this.p(4);
    return new Phaser.Geom.Rectangle(
      this.content.x + this.p(SHEET.x) + line,
      this.content.y + this.p(SHEET.y) + line,
      this.p(SHEET.width) - 2 * line,
      this.p(SHEET.height) - 2 * line,
    );
  }

  /** Tags past the sheet's edge are cut off, so they don't react either. */
  private onSheet(pointer: Phaser.Input.Pointer): boolean {
    return this.sheetInside().contains(pointer.x, pointer.y);
  }

  // ----------------------------------------------------------------- helpers

  /** A length from the 960x540 design at this UI scale, in whole pixels. */
  private p(length: number): number {
    return px(length, this.k);
  }

  /** The biggest whole scale at which `art` px fits in a design length. */
  private fit(art: number, length: number): number {
    return Math.max(1, Math.floor(this.p(length) / art));
  }

  /** Text whose capitals are about `cap` design px tall. */
  private text(
    cap: number,
    value: string,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(cap * this.k);
    return this.add.bitmapText(0, 0, font.font, value, font.size).setTint(tint);
  }

  /**
   * The pixels of a straight line between two items' centres, with
   * Bresenham's line algorithm (it picks the pixel nearest the true line at
   * each step), so the line stays on whole pixels. Nodes are drawn on top.
   */
  private linePixels(from: TreeItem, to: TreeItem): { x: number; y: number }[] {
    let x = this.p(from.x);
    let y = this.p(from.y);
    const endX = this.p(to.x);
    const endY = this.p(to.y);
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
