import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import {
  BRANCH_NAMES,
  TREE_LABELS,
  TREE_ROOT,
  UPGRADES,
  upgradeLevel,
  type TreeCell,
} from '../data/upgrades';
import { HUB_SIZE, NODE_FRAME_WIDTH } from '../art/treeArt';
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
  type BuyProblem,
  type Direction,
  trackLevel,
  type NodeState,
} from '../systems/upgrades';
import type { ModifierStat, UpgradeDef } from '../types/upgrades';
import { Button } from '../ui/Button';
import { COLORS, paletteColor } from '../ui/colors';
import { claimKey, Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT, TEXT_HEIGHT } from '../ui/pixelFont';
import { TREE_HUB, TREE_LOCK, TREE_MAP, uiArtScale } from '../ui/uiKit';
import {
  fontSize,
  MIN_WIDTH,
  px,
  safeArea,
  uiScale,
  type Rect,
} from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Pixels of the 960x540 design. The scene multiplies them by the UI scale k
// (see uiScale in layout.ts) with s(), so the screen fills big windows.
const TREE_TOP = 40; // the tree's window starts below the title and the HUD's pause button...
const TREE_BOTTOM = 496; // ...and ends above the bottom bar
const BUTTON_Y = 516;
const BACK_W = 224;
const BACK_H = 32;
const MARGIN = 16; // the bottom bar's left margin and the gap after Back

// Tree pixels (design), measured from the tree's top-left corner (before panning).
const PAD = 16; // room for slots that stick out past their cell
const CELL = 32; // one square grid cell (UpgradeDef.x/y count these)
/**
 * Upgrade icon art is 48x48 (docs/ART.md). Art can't be stretched by a
 * fraction, so it's drawn at 1x (2x once k >= 2), centred in the slot.
 */
const ICON = 48;
/** The node frame (A11, src/art/treeArt.ts) around the icon. */
const SLOT = ICON + 4 * NODE_FRAME_WIDTH; // frame art is 2x; scaled by k like every other size
/** Rings around the hub on the map, in cells: a detector's sweep. */
const SWEEP_RINGS = [4, 8, 12];

// The hover popup.
const POPUP_W = 320;
const POPUP_PAD = 16; // clear of the window's frame
const POPUP_GAP = 8; // between the node and the popup
const LINE_GAP = 6;
const POPUP_BUTTON_W = 128;
const POPUP_BUTTON_H = 32;
const PIP = 8; // a level pip in the popup

/** Moving the pointer further than this while held down pans instead of clicking. */
const DRAG_THRESHOLD = 8;
const WHEEL_STEP = 32;

const BACKGROUND = paletteColor('1');
/** Locked icons are faded so the paths you can take stand out. */
const LOCKED_ALPHA = 0.4;

/**
 * How a path between two nodes is drawn: gold with a dark edge once its end
 * is owned, a thin steel line where you can buy next, dotted where locked.
 */
type PathLook = 'owned' | 'open' | 'locked';

/** What a stat is right now, in words, e.g. "8 bag slots". */
const NOW: Partial<Record<ModifierStat, (s: Readonly<GameState>) => string>> = {
  bagSlots: (s) => `${bagSize(s)} bag slots`,
  runSeconds: (s) => `${runDurationMs(s) / 1000} s runs`,
  detectorDepthCm: (s) => `detects ${detectorStats(s).maxDepthCm} cm deep`,
  shovelAccuracy: (s) => {
    const percent = Math.round((digTools(s).targetWidthMultiplier - 1) * 100);
    return percent > 0 ? `dig zones ${percent}% wider` : 'normal dig zones';
  },
  displaySlots: (s) => `${displaySlotCount(s)} shelves`,
};

/** Arrow keys (and WASD) to tree directions. */
const ARROWS: Record<string, Direction | undefined> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
};

/** A box on the tree, in tree pixels: a node's slot or the hub. */
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A node on screen: its upgrade, its slot and what's drawn in it. */
interface TreeNode extends Box {
  def: UpgradeDef;
  /** Holds the frame, icon and padlock, at the slot's centre, so it can pop. */
  root: Phaser.GameObjects.Container;
  /** The state frame (one of the node-* UI kit styles). */
  frame: Panel;
  icon: Phaser.GameObjects.Image;
  /** Shown on locked nodes. */
  lock: Phaser.GameObjects.Image;
}

/** A line on the tree, from a prerequisite (or the hub) to a node. */
interface TreePath {
  /** The prerequisite's id; undefined for the hub, which is always owned. */
  fromId?: string;
  to: TreeNode;
  /** The line's pixels, worked out once (see linePixels). */
  pixels: readonly { x: number; y: number }[];
}

/**
 * The upgrade tree (P1). A START hub sits in the middle and each branch grows
 * outwards from it (Detector up, Digging right, Gear down, Shop left). Every
 * upgrade is an icon in a metal frame that shows its state (A11: gold owned,
 * green affordable, steel too expensive, dark iron with a padlock locked),
 * with lines to its prerequisites, over a faint survey map. Hovering a slot (or moving to it with the arrow keys) opens a
 * popup beside it: what it does, what you have now and what it costs.
 * Clicking it (or Enter) turns the popup into "Buy for $Y?" with Buy and
 * Cancel. Drag or scroll the wheel to pan when the tree is bigger than its
 * window.
 *
 * Panning moves one container holding the whole tree; the title, bottom bar
 * and popup stay on top of it. Rules live in systems/upgrades.ts; this scene
 * only draws and handles input.
 */
export class UpgradesScene extends Phaser.Scene {
  /** Everything that pans: labels, lines, the hub and nodes. */
  private tree!: Phaser.GameObjects.Container;
  private lines!: Phaser.GameObjects.Graphics;
  /** The corner brackets around the selected node. */
  private reticle!: Phaser.GameObjects.Graphics;
  private hub!: Box;
  private nodes: TreeNode[] = [];
  private paths: TreePath[] = [];
  /** The owned ids the lines were last drawn for (null = never drawn yet). */
  private linesDrawnFor: string | null = null;
  /** The first layout centres the view on START. */
  private centred = false;
  /** The survey map behind the tree; it pans with it. */
  private map!: Phaser.GameObjects.TileSprite;
  private treeSize = { width: 0, height: 0 };

  /** The safe-area parts that don't pan: title, hint, Back button. */
  private content!: Phaser.GameObjects.Container;
  private headerBg!: Phaser.GameObjects.Rectangle;
  private footerBg!: Phaser.GameObjects.Rectangle;
  private menu!: Menu;

  /** The hover popup, in screen pixels. */
  private popup!: Phaser.GameObjects.Container;
  private popupBg!: Panel;
  private popupBlocker!: Phaser.GameObjects.Zone;
  private popupLines: Phaser.GameObjects.BitmapText[] = [];
  private popupIcon!: Phaser.GameObjects.Image;
  private popupName!: Phaser.GameObjects.BitmapText;
  private popupLevel!: Phaser.GameObjects.BitmapText;
  private popupPips!: Phaser.GameObjects.Graphics;
  private buyButton!: Button;
  private cancelButton!: Button;

  /** The window the tree is seen through, in screen pixels. */
  private view: Rect = { x: 0, y: 0, width: 0, height: 0 };
  /** The safe area, in screen pixels (the popup stays inside it). */
  private safe: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private pan = { x: 0, y: 0 };
  private drag: {
    startX: number;
    startY: number;
    pan: { x: number; y: number };
    moved: boolean;
  } | null = null;

  /** The node the popup is showing (-1 = none). */
  private selected = -1;
  /** The arrow keys own the selection, so Enter buys it (not a button). */
  private keyboardOnTree = false;
  /** Waiting for Buy/Cancel on the selected node. */
  private confirming = false;
  /** A one-off line, e.g. "Bought!". Cleared on a new selection. */
  private message = '';
  private handledKeys = new WeakSet<KeyboardEvent>();
  /** UI scale (see uiScale in layout.ts); the screen is rebuilt when it changes. */
  private k = 1;

  constructor() {
    super(SceneKey.Upgrades);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(): void {
    this.nodes = [];
    this.paths = [];
    this.linesDrawnFor = null;
    this.centred = false;
    this.popupLines = [];
    this.pan = { x: 0, y: 0 };
    this.drag = null;
    this.selected = -1;
    this.keyboardOnTree = false;
    this.confirming = false;
    this.message = '';
    this.handledKeys = new WeakSet();
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.map = this.add
      .tileSprite(0, 0, 1, 1, TREE_MAP)
      .setOrigin(0)
      .setTileScale(this.art);
    this.buildTree();

    // Opaque strips above and below the tree's window hide any part of the
    // tree panned out of it. They're interactive so a click on them can't
    // reach a node hidden underneath (only the top object gets the click).
    this.headerBg = this.add.rectangle(0, 0, 1, 1, BACKGROUND).setOrigin(0);
    this.footerBg = this.add.rectangle(0, 0, 1, 1, BACKGROUND).setOrigin(0);
    this.headerBg.setInteractive();
    this.footerBg.setInteractive();

    this.content = this.add.container();
    const title = this.text(0, this.s(12), 'UPGRADES', COLORS.gold);
    title.x = Math.floor((this.s(MIN_WIDTH) - title.width) / 2);

    // The scene's keys first, so claimKey() runs before the Menu sees Enter.
    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.onKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
      keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
      ]);
    }

    const back = new Button(
      this,
      this.s(MARGIN + BACK_W / 2),
      this.s(BUTTON_Y),
      {
        label: 'Back to shop',
        width: this.s(BACK_W),
        height: this.s(BACK_H),
        fontSize: fontSize(8, this.k),
        k: this.k,
        onClick: () => fadeTo(this, SceneKey.Shop),
      },
    );
    this.content.add(back);
    this.buildPopup();

    const buttons = [back, this.buyButton, this.cancelButton];
    buttons.forEach((b) => b.on('hover', () => (this.keyboardOnTree = false)));
    // Tab moves between the buttons; the arrow keys belong to the tree.
    this.menu = new Menu(this, buttons, { arrowKeys: false });

    this.setUpPointer();
    // Money can change while the tree is open (e.g. the F9 debug panel), so
    // recolour the nodes on every change; stop listening when the screen closes.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    onLayout(this, (width, height) => this.layout(width, height));
    fadeIn(this);
  }

  // ---------------------------------------------------------------- building

  /** Creates the hub, labels and nodes once; redraw() colours them. */
  private buildTree(): void {
    this.tree = this.add.container();
    const sweep = this.add.graphics();
    this.lines = this.add.graphics();
    this.tree.add([sweep, this.lines]);

    const cell = this.s(CELL);
    const slot = this.slot;
    const hubSize = HUB_SIZE * this.chunky;
    this.hub = cellBox(TREE_ROOT, cell, hubSize, hubSize);
    this.drawSweep(sweep);

    for (const label of TREE_LABELS) {
      const box = cellBox(label, cell, cell, cell);
      const tint = label.soon ? COLORS.textDim : COLORS.text;
      this.sign(box, BRANCH_NAMES[label.branch], tint);
    }

    this.nodes = UPGRADES.map((def) => {
      const box = cellBox(def, cell, slot, slot);
      const half = Math.floor(slot / 2);
      const root = this.add.container(box.left + half, box.top + half);
      const frame = new Panel(
        this,
        -half,
        -half,
        slot,
        slot,
        'node-locked',
        this.chunky, // Panel's k: whole art pixels this big
      );
      const icon = this.makeIcon(def, slot, half);
      // The padlock hangs off the bottom-right corner.
      const lock = this.add
        .image(slot - half + this.chunky, slot - half + this.chunky, TREE_LOCK)
        .setOrigin(1)
        .setScale(this.chunky);
      root.add([frame, icon, lock]);
      this.tree.add(root);
      return { def, ...box, root, frame, icon, lock };
    });

    // The hub on top of its lines: a brass medallion with START on its face.
    this.tree.add(
      this.add
        .image(this.hub.left, this.hub.top, TREE_HUB)
        .setOrigin(0)
        .setScale(this.chunky),
    );
    this.centredText(this.hub, 'START').setTint(COLORS.gold);

    this.paths = this.nodes.flatMap((to): TreePath[] => {
      if (to.def.prerequisites.length === 0) {
        return [{ to, pixels: linePixels(this.hub, to) }];
      }
      return to.def.prerequisites.flatMap((fromId) => {
        const from = this.nodes.find((n) => n.def.id === fromId);
        return from ? [{ fromId, to, pixels: linePixels(from, to) }] : [];
      });
    });

    this.reticle = this.add.graphics();
    this.tree.add(this.reticle);
    if (!gameStore.get().settings.reduceMotion) {
      // The selection brackets breathe gently.
      this.tweens.add({
        targets: this.reticle,
        alpha: 0.5,
        duration: 450,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // One invisible hit box per slot, so the mouse can hover and click it.
    this.nodes.forEach((node, i) => {
      const zone = this.add
        .zone(node.left, node.top, slot, slot)
        .setOrigin(0)
        .setInteractive();
      zone.on('pointerover', () => this.select(i, false));
      zone.on('pointerout', () => this.unhover(i));
      zone.on('pointerup', () => {
        if (this.drag?.moved) return; // the end of a pan, not a click
        this.click(i);
      });
      this.tree.add(zone);
    });

    const cells: TreeCell[] = [TREE_ROOT, ...UPGRADES, ...TREE_LABELS];
    const columns = Math.max(...cells.map((c) => c.x)) + 1;
    const rows = Math.max(...cells.map((c) => c.y)) + 1;
    this.treeSize = {
      width: columns * cell + 2 * this.s(PAD),
      height: rows * cell + 2 * this.s(PAD),
    };
  }

  /**
   * Faint dotted rings around the hub, like a detector's sweep on the map.
   * Drawn once; low contrast so they stay in the background.
   */
  private drawSweep(g: Phaser.GameObjects.Graphics): void {
    const a = this.art;
    const cx = this.hub.left + Math.floor(this.hub.width / 2);
    const cy = this.hub.top + Math.floor(this.hub.height / 2);
    g.fillStyle(paletteColor('2'), 0.6);
    for (const cells of SWEEP_RINGS) {
      const r = cells * this.s(CELL);
      // Midpoint circle: one octant worked out, mirrored eight ways. Every
      // third step is skipped for a dotted look.
      let x = r;
      let y = 0;
      let error = 1 - r;
      let step = 0;
      while (x >= y) {
        if (step++ % 3 !== 0) {
          for (const [px, py] of [
            [x, y],
            [y, x],
            [-y, x],
            [-x, y],
            [-x, -y],
            [-y, -x],
            [y, -x],
            [x, -y],
          ]) {
            g.fillRect(cx + px, cy + py, a, a);
          }
        }
        y++;
        if (error < 0) error += 2 * y + 1;
        else {
          x--;
          error += 2 * (y - x) + 1;
        }
      }
    }
  }

  /**
   * A branch's name on a wooden sign with a brass rim (the UI kit's button
   * plaque), centred on a box.
   */
  private sign(box: Box, value: string, tint: number): void {
    const text = this.centredText(box, value).setTint(tint);
    const padX = this.s(12);
    const padY = this.s(8);
    const panel = new Panel(
      this,
      text.x - padX,
      text.y - padY,
      Math.ceil(text.width) + 2 * padX,
      this.textHeight + 2 * padY,
      'button-normal',
      this.k,
    );
    this.tree.add(panel);
    this.tree.bringToTop(text);
  }

  /**
   * The node's 48x48 icon (A7, src/art/upgradeIcons.ts), centred and never
   * scaled by a fraction. A test checks every upgrade has one.
   */
  private makeIcon(
    def: UpgradeDef,
    slot: number,
    half: number,
  ): Phaser.GameObjects.Image {
    const inset = Math.floor((slot - ICON * this.iconScale) / 2);
    return this.add
      .image(inset - half, inset - half, def.icon)
      .setOrigin(0)
      .setScale(this.iconScale);
  }

  /** The popup's text lines and its Buy/Cancel buttons, hidden at first. */
  private buildPopup(): void {
    this.popup = this.add.container().setVisible(false);
    this.popupBg = new Panel(this, 0, 0, 1, 1, 'panel', this.k);
    // Clicks on the popup's background stop here instead of reaching a node
    // or starting a pan underneath it.
    this.popupBlocker = this.add.zone(0, 0, 1, 1).setOrigin(0);
    this.popupBlocker.setInteractive();
    this.popup.add([this.popupBg, this.popupBlocker]);
    // The header: the upgrade's icon, its name, its level and level pips.
    this.popupIcon = this.add.image(0, 0, UPGRADES[0].icon).setOrigin(0);
    this.popupIcon.setScale(this.iconScale);
    this.popupName = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', fontSize(8, this.k))
      .setTint(COLORS.gold);
    this.popupLevel = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', fontSize(8, this.k))
      .setTint(COLORS.textDim);
    this.popupPips = this.add.graphics();
    this.popup.add([
      this.popupIcon,
      this.popupName,
      this.popupLevel,
      this.popupPips,
    ]);
    for (let i = 0; i < 5; i++) {
      const line = this.add
        .bitmapText(this.s(POPUP_PAD), 0, PIXEL_FONT, '', fontSize(8, this.k))
        .setMaxWidth(this.s(POPUP_W) - 2 * this.s(POPUP_PAD));
      this.popupLines.push(line);
      this.popup.add(line);
    }
    this.buyButton = new Button(this, 0, 0, {
      label: 'Buy',
      width: this.s(POPUP_BUTTON_W),
      height: this.s(POPUP_BUTTON_H),
      fontSize: fontSize(8, this.k),
      k: this.k,
      onClick: () => this.confirmBuy(),
    });
    this.cancelButton = new Button(this, 0, 0, {
      label: 'Cancel',
      width: this.s(POPUP_BUTTON_W),
      height: this.s(POPUP_BUTTON_H),
      fontSize: fontSize(8, this.k),
      k: this.k,
      onClick: () => this.cancel(),
    });
    this.popup.add([this.buyButton, this.cancelButton]);
  }

  // ----------------------------------------------------------------- drawing

  /** Colours every slot and line for the current state, and fills the popup. */
  private redraw(): void {
    const state = gameStore.get();
    this.drawLines(state);
    this.drawSlots(state);
    this.drawPopup(state);
  }

  /**
   * Lines from each prerequisite to the node that needs it. Only redrawn when
   * what's owned changes, since panning and hovering don't move them.
   */
  private drawLines(state: Readonly<GameState>): void {
    const owned = state.purchasedUpgradeIds.join(',');
    if (owned === this.linesDrawnFor) return;
    this.linesDrawnFor = owned;
    const g = this.lines.clear();
    // Locked first, so the brighter paths are drawn over them where they meet.
    const looks = this.paths.map((path) => ({
      path,
      look: pathLook(state, path),
    }));
    for (const look of ['locked', 'open', 'owned'] as const) {
      for (const p of looks) {
        if (p.look === look) drawPath(g, p.path.pixels, look, this.art);
      }
    }
  }

  private drawSlots(state: Readonly<GameState>): void {
    this.nodes.forEach((node) => {
      const look = nodeState(state, node.def.id);
      node.frame.setStyle(`node-${look}`);
      node.icon.setAlpha(look === 'locked' ? LOCKED_ALPHA : 1);
      node.lock.setVisible(look === 'locked');
    });
    this.drawReticle();
  }

  /**
   * Corner brackets around the selected node, gold with a dark shadow, like
   * a target lock: the hover highlight.
   */
  private drawReticle(): void {
    const g = this.reticle.clear();
    const node = this.nodes[this.selected];
    if (!node) return;
    const a = this.art;
    const gap = 3 * a;
    const arm = 10 * a;
    const t = 2 * a;
    const left = node.left - gap - t;
    const top = node.top - gap - t;
    const right = node.left + node.width + gap;
    const bottom = node.top + node.height + gap;
    const brackets = (shift: number, color: number) => {
      g.fillStyle(color);
      for (const [x, y, sx, sy] of [
        [left, top, 1, 1],
        [right, top, -1, 1],
        [left, bottom, 1, -1],
        [right, bottom, -1, -1],
      ]) {
        // An L in each corner: one arm along x, one along y, pointing
        // along the node's edges.
        const armX = sx > 0 ? x : x + t - arm;
        const armY = sy > 0 ? y : y + t - arm;
        g.fillRect(armX + shift, y + shift, arm, t);
        g.fillRect(x + shift, armY + shift, t, arm);
      }
    };
    brackets(a, COLORS.ink); // shadow, one pixel down-right
    brackets(0, paletteColor('y'));
  }

  /**
   * The popup beside the selected node: name, effect, "Now: ...", then the
   * cost (green if you can afford it, red if not) or why you can't buy it.
   * While confirming, the last line asks and Buy/Cancel appear under it.
   */
  private drawPopup(state: Readonly<GameState>): void {
    const node = this.nodes[this.selected];
    this.popup.setVisible(node !== undefined);
    this.buyButton.setVisible(node !== undefined && this.confirming);
    this.cancelButton.setVisible(node !== undefined && this.confirming);
    if (!node) return;

    const { def } = node;
    const nodeLook = nodeState(state, def.id);
    const nowText = def.effects
      .map((e) => NOW[e.stat]?.(state))
      .filter(Boolean)
      .join(', ');
    const lines: [string, number][] = [[def.description, COLORS.text]];
    if (nowText) lines.push([`Now: ${nowText}`, COLORS.textDim]);
    if (this.confirming) {
      lines.push([`Buy for $${def.cost}?`, COLORS.gold]);
    } else if (this.message) {
      lines.push([this.message, COLORS.gold]);
    } else {
      lines.push(...costLines(state, def, nodeLook));
    }

    const popupW = this.s(POPUP_W);
    const pad = this.s(POPUP_PAD);
    const lineGap = this.s(LINE_GAP);
    let y = pad + this.drawPopupHeader(state, def) + this.s(10);
    this.popupLines.forEach((text, i) => {
      const line = lines[i];
      text.setVisible(line !== undefined);
      if (!line) return;
      text.setText(line[0]).setTint(line[1]).setY(y);
      y += text.height + lineGap;
    });
    if (this.confirming) {
      const buttonY = y + this.s(16); // buttons are positioned by their centre
      const offset = this.s(72);
      this.buyButton.setPosition(Math.floor(popupW / 2) - offset, buttonY);
      this.cancelButton.setPosition(Math.floor(popupW / 2) + offset, buttonY);
      y += this.s(40);
    }
    const height = y - lineGap + pad;

    // A UI kit window behind the text (A7).
    this.popupBg.resize(popupW, height);
    this.popupBlocker.setSize(popupW, height);
    this.popupBlocker.input?.hitArea.setSize(popupW, height);

    this.placePopup(node, height);
  }

  /**
   * The popup's header: the upgrade's icon, then its track name, "Level 2 of
   * 3" and one pip per level (gold = owned, the one this node buys ringed).
   * Returns its height.
   */
  private drawPopupHeader(state: Readonly<GameState>, def: UpgradeDef): number {
    const pad = this.s(POPUP_PAD);
    const iconSize = ICON * this.iconScale;
    this.popupIcon.setTexture(def.icon).setPosition(pad, pad);
    this.popupIcon.setAlpha(nodeState(state, def.id) === 'locked' ? 0.6 : 1);

    const textX = pad + iconSize + this.s(10);
    const found = upgradeLevel(def.id);
    this.popupName.setText(found?.track.name ?? def.name);
    this.popupName.setPosition(textX, pad + this.s(2));
    const levelY = this.popupName.y + this.textHeight + this.s(6);
    const g = this.popupPips.clear();
    if (!found) {
      this.popupLevel.setText('');
      return iconSize;
    }
    const levels = found.track.costs.length;
    this.popupLevel
      .setText(`Level ${found.level} of ${levels}`)
      .setPosition(textX, levelY);

    const owned = trackLevel(state, found.track.id);
    const pip = this.s(PIP);
    const a = this.art;
    const pipY = levelY + this.textHeight + this.s(6);
    for (let i = 0; i < levels; i++) {
      const x = textX + i * (pip + this.s(4));
      const isThis = i + 1 === found.level;
      g.fillStyle(isThis ? paletteColor('W') : COLORS.ink);
      g.fillRect(x, pipY, pip, pip);
      g.fillStyle(i < owned ? COLORS.gold : COLORS.line);
      g.fillRect(x + a, pipY + a, pip - 2 * a, pip - 2 * a);
    }
    return Math.max(iconSize, pipY + pip - pad);
  }

  /**
   * Puts the popup beside its node: to the right, or to the left when there
   * isn't room, level with the node but kept inside the safe area.
   */
  private placePopup(node: TreeNode, height: number): void {
    const nodeX = this.tree.x + node.left;
    const nodeY = this.tree.y + node.top;
    const slot = this.slot;
    const popupW = this.s(POPUP_W);
    const gap = this.s(POPUP_GAP);
    let x = nodeX + slot + gap;
    if (x + popupW > this.safe.x + this.safe.width) {
      x = nodeX - gap - popupW;
    }
    const top = this.safe.y + this.s(4);
    const bottom = this.safe.y + this.safe.height - height - this.s(4);
    const y = Phaser.Math.Clamp(
      nodeY + Math.floor((slot - height) / 2),
      top,
      bottom,
    );
    this.popup.setPosition(Math.round(x), Math.round(y));
  }

  // ------------------------------------------------------------------ buying

  /** Shows a node's popup. `fromKeyboard` lets Enter buy it. */
  private select(index: number, fromKeyboard: boolean): void {
    if (this.confirming || index < 0) return; // answer the question first
    this.keyboardOnTree = fromKeyboard;
    if (fromKeyboard) {
      this.menu.blur();
      this.scrollIntoView(this.nodes[index]);
    }
    if (index !== this.selected) this.message = '';
    this.selected = index;
    this.redraw();
  }

  /** The mouse left a slot: close its popup unless it's asking to buy. */
  private unhover(index: number): void {
    if (this.confirming || this.keyboardOnTree) return;
    if (this.selected !== index) return;
    this.selected = -1;
    this.redraw();
  }

  /** Clicking a slot asks to buy it (clicking another one moves the question). */
  private click(index: number): void {
    if (this.confirming && index !== this.selected) this.confirming = false;
    this.select(index, false);
    this.tryBuy();
  }

  /**
   * Asks to confirm the selected node. If it can't be bought, nothing opens:
   * the popup already says why (owned, locked, or money).
   */
  private tryBuy(): void {
    const node = this.nodes[this.selected];
    if (!node || this.confirming) return;
    if (nodeState(gameStore.get(), node.def.id) === 'affordable') {
      this.confirming = true;
      this.message = '';
      this.redraw();
    }
  }

  private confirmBuy(): void {
    const node = this.nodes[this.selected];
    if (!node || !this.confirming) return;
    let problem: BuyProblem | null = null;
    gameStore.update((state) => {
      problem = buyUpgrade(state, node.def.id);
    });
    this.confirming = false;
    this.message = problem ? 'Could not buy it.' : 'Bought!';
    this.redraw();
    if (!problem) {
      playSfx('upgradeBought'); // A8's purchase sound
      this.celebrate(node);
    }
  }

  /**
   * Buying feedback (A11): the node pops and flashes white, gold sparks fly
   * out, and a spark runs along the path to the next level, which pops when
   * it arrives. With "reduce motion" on, the node just turns gold.
   */
  private celebrate(node: TreeNode): void {
    if (gameStore.get().settings.reduceMotion) return;
    this.pop(node, 1.25);
    node.icon.setTintFill(paletteColor('W'));
    this.time.delayedCall(90, () => node.icon.clearTint());

    const a = this.art;
    const { x: cx, y: cy } = node.root;
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const distance = this.s(34 + (i % 3) * 8);
      const spark = this.add.rectangle(
        cx,
        cy,
        2 * a,
        2 * a,
        paletteColor(i % 2 ? 'y' : 'W'),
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

    for (const next of this.nodes) {
      if (!next.def.prerequisites.includes(node.def.id)) continue;
      const comet = this.add.rectangle(cx, cy, 4 * a, 4 * a, paletteColor('y'));
      this.tree.add(comet);
      this.tree.bringToTop(comet);
      const distance = Math.hypot(next.root.x - cx, next.root.y - cy);
      this.tweens.add({
        targets: comet,
        x: next.root.x,
        y: next.root.y,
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

  /** A quick scale bump on a node. */
  private pop(node: TreeNode, scale: number): void {
    this.tweens.killTweensOf(node.root);
    node.root.setScale(1);
    this.tweens.add({
      targets: node.root,
      scale,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  private cancel(): void {
    this.confirming = false;
    this.redraw();
  }

  // ---------------------------------------------------------------- keyboard

  private onKey(event: KeyboardEvent): void {
    // Phaser can deliver one key event twice (see ui/Menu.ts); act once.
    if (this.handledKeys.has(event)) return;
    this.handledKeys.add(event);

    const direction = ARROWS[event.key];
    if (direction) {
      if (!this.confirming) this.move(direction);
      return;
    }
    switch (event.key) {
      case 'Enter':
      case ' ':
        if (event.repeat) return;
        if (this.confirming) {
          claimKey(event);
          this.confirmBuy();
        } else if (this.keyboardOnTree && this.selected >= 0) {
          claimKey(event);
          this.tryBuy();
        }
        break;
      case 'Escape':
        claimKey(event);
        if (this.confirming) this.cancel();
        else fadeTo(this, SceneKey.Shop);
        break;
      case 'Tab':
        this.keyboardOnTree = false; // the Menu moves focus to the buttons
        break;
    }
  }

  /**
   * Arrow keys: the nearest node that way. With nothing selected yet, the
   * first press starts from the hub, so "up" goes into Detector and so on.
   */
  private move(direction: Direction): void {
    const cells: TreeCell[] = [...this.nodes.map((n) => n.def), TREE_ROOT];
    const hubIndex = cells.length - 1;
    const from = this.selected >= 0 ? this.selected : hubIndex;
    const to = nextNode(cells, from, direction);
    if (to !== hubIndex) this.select(to, true);
  }

  // ----------------------------------------------------------------- pointer

  /**
   * Drag inside the tree's window to pan it; the mouse wheel pans it too.
   * Clicking empty space cancels a "Buy for $Y?" question.
   */
  private setUpPointer(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const inView = p.y >= this.view.y && p.y < this.view.y + this.view.height;
      this.drag = inView
        ? { startX: p.x, startY: p.y, pan: { ...this.pan }, moved: false }
        : null;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      const dx = p.x - this.drag.startX;
      const dy = p.y - this.drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > this.s(DRAG_THRESHOLD)) {
        this.drag.moved = true;
      }
      if (this.drag.moved) {
        this.setPan(this.drag.pan.x - dx, this.drag.pan.y - dy);
      }
    });
    // Phaser tells a node about pointerup before the scene, so the node's
    // handler still sees whether this was a drag.
    this.input.on(
      'pointerup',
      (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        const wasDrag = this.drag?.moved ?? false;
        this.drag = null;
        if (!wasDrag && over.length === 0 && this.confirming) this.cancel();
      },
    );
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, dx: number, dy: number) => {
        this.setPan(
          this.pan.x + Math.sign(dx) * this.s(WHEEL_STEP),
          this.pan.y + Math.sign(dy) * this.s(WHEEL_STEP),
        );
      },
    );
  }

  /**
   * Pans to (x, y), kept inside the tree and on whole pixels. A tree smaller
   * than its window is centred in it instead. The popup moves with its node.
   */
  private setPan(x: number, y: number): void {
    const { width, height } = this.treeSize;
    const maxX = Math.max(0, width - this.view.width);
    const maxY = Math.max(0, height - this.view.height);
    this.pan = {
      x: Phaser.Math.Clamp(Math.round(x), 0, maxX),
      y: Phaser.Math.Clamp(Math.round(y), 0, maxY),
    };
    const centreX = Math.max(0, Math.floor((this.view.width - width) / 2));
    const centreY = Math.max(0, Math.floor((this.view.height - height) / 2));
    this.tree.setPosition(
      this.view.x + centreX + this.s(PAD) - this.pan.x,
      this.view.y + centreY + this.s(PAD) - this.pan.y,
    );
    // The map moves with the tree, one art pixel per tile pixel.
    this.map.setTilePosition(-this.tree.x / this.art, -this.tree.y / this.art);
    this.redraw();
  }

  /** Pans just enough for a node (and its padding) to be fully in the window. */
  private scrollIntoView(node: TreeNode | undefined): void {
    if (!node) return;
    const { width, height } = this.view;
    let { x, y } = this.pan;
    // The node's slot in tree pixels including PAD on every side.
    const right = node.left + this.slot + 2 * this.s(PAD);
    const bottom = node.top + this.slot + 2 * this.s(PAD);
    if (node.left < x) x = node.left;
    if (right > x + width) x = right - width;
    if (node.top < y) y = node.top;
    if (bottom > y + height) y = bottom - height;
    this.setPan(x, y);
  }

  private layout(width: number, height: number): void {
    // A different UI scale needs every size redone: rebuild the screen.
    if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
      this.scene.restart();
      return;
    }
    this.safe = safeArea(width, height, this.k);
    const safe = this.safe;
    this.content.setPosition(safe.x, safe.y);
    const treeTop = this.s(TREE_TOP);
    // The tree's window spans the whole width, so big windows show more of it.
    this.view = {
      x: 0,
      y: safe.y + treeTop,
      width,
      height: this.s(TREE_BOTTOM) - treeTop,
    };
    // Backgrounds fill the full width: header from the top edge, footer down
    // to the bottom edge. A rectangle's hit area doesn't follow setSize, so
    // it's resized too.
    const footerTop = safe.y + this.s(TREE_BOTTOM);
    const footerHeight = height - footerTop;
    this.map.setSize(width, height);
    this.headerBg.setSize(width, this.view.y);
    this.headerBg.input?.hitArea.setSize(width, this.view.y);
    this.footerBg.setPosition(0, footerTop).setSize(width, footerHeight);
    this.footerBg.input?.hitArea.setSize(width, footerHeight);
    if (!this.centred) {
      // Start with START in the middle of the window.
      this.centred = true;
      const pad = this.s(PAD);
      this.pan = {
        x: this.hub.left + pad + this.hub.width / 2 - width / 2,
        y: this.hub.top + pad + this.hub.height / 2 - this.view.height / 2,
      };
    }
    this.setPan(this.pan.x, this.pan.y);
  }

  // ----------------------------------------------------------------- helpers

  /** A design length (960x540 pixels) at this UI scale. */
  private s(length: number): number {
    return px(length, this.k);
  }

  /** Game pixels per art pixel for frames and lines (see uiArtScale). */
  private get art(): number {
    return uiArtScale(this.k);
  }

  /**
   * Game pixels per art pixel for the tree's own art (node frames, padlock,
   * START): 2x, like the upgrade icons, so the metal reads as chunky as they do.
   */
  private get chunky(): number {
    return 2 * this.art;
  }

  /**
   * Upgrade icons are 48x48 art and can't be stretched by a fraction, so
   * they're drawn at 1x (2x once k >= 2).
   */
  private get iconScale(): number {
    return this.k >= 2 ? 2 : 1;
  }

  /** A node's slot, icon plus frame, at this UI scale. */
  private get slot(): number {
    return this.s(SLOT);
  }

  /** Height of a line of text at this UI scale's font size. */
  private get textHeight(): number {
    return (TEXT_HEIGHT * fontSize(8, this.k)) / 8;
  }

  /** Text that stays put (title, hint), in scaled safe-area pixels. */
  private text(
    x: number,
    y: number,
    value: string,
    tint: number = COLORS.text,
  ): Phaser.GameObjects.BitmapText {
    const t = this.add
      .bitmapText(x, y, PIXEL_FONT, value, fontSize(8, this.k))
      .setTint(tint);
    this.content.add(t);
    return t;
  }

  /** Text centred on a box, panning with the tree. */
  private centredText(box: Box, value: string): Phaser.GameObjects.BitmapText {
    const t = this.add.bitmapText(0, 0, PIXEL_FONT, value, fontSize(8, this.k));
    t.setPosition(
      box.left + Math.floor((box.width - t.width) / 2),
      box.top + Math.floor((box.height - this.textHeight) / 2),
    );
    this.tree.add(t);
    return t;
  }
}

/**
 * A width x height box centred in a grid cell, in tree pixels. `size` is a
 * cell's side at the current UI scale.
 */
function cellBox(
  cell: TreeCell,
  size: number,
  width: number,
  height: number,
): Box {
  return {
    left: cell.x * size + Math.floor((size - width) / 2),
    top: cell.y * size + Math.floor((size - height) / 2),
    width,
    height,
  };
}

/**
 * The pixels of a straight line from one box's centre to the other's, at any
 * angle, with Bresenham's line algorithm (it picks the pixel nearest the true
 * line at each step). Phaser's own sloped lines are smoothed and would blur
 * across pixels. The nodes are drawn on top, so only the part between them
 * shows.
 */
function linePixels(from: Box, to: Box): { x: number; y: number }[] {
  let x = from.left + Math.floor(from.width / 2);
  let y = from.top + Math.floor(from.height / 2);
  const endX = to.left + Math.floor(to.width / 2);
  const endY = to.top + Math.floor(to.height / 2);
  const dx = Math.abs(endX - x);
  const dy = -Math.abs(endY - y);
  const stepX = x < endX ? 1 : -1;
  const stepY = y < endY ? 1 : -1;
  let error = dx + dy; // how far the drawn pixels are from the true line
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

/** A path is owned once its end is, open when its start is, else locked. */
function pathLook(state: Readonly<GameState>, path: TreePath): PathLook {
  const owned = state.purchasedUpgradeIds;
  if (owned.includes(path.to.def.id)) return 'owned';
  if (!path.fromId || owned.includes(path.fromId)) return 'open';
  return 'locked';
}

/**
 * Draws a path with square brushes (so it stays on whole pixels), `a` game
 * pixels per art pixel:
 * - owned: a 4 px gold line with a bright centre, inside a dark edge
 * - open: a 2 px steel core inside a 4 px dark edge
 * - locked: a dim 2 px dashed line
 */
function drawPath(
  g: Phaser.GameObjects.Graphics,
  pixels: readonly { x: number; y: number }[],
  look: PathLook,
  a: number,
): void {
  const brush = (size: number, color: number, every = 1, on = 1) => {
    g.fillStyle(color);
    const offset = Math.floor(size / 2);
    pixels.forEach((p, i) => {
      if (i % every < on) g.fillRect(p.x - offset, p.y - offset, size, size);
    });
  };
  switch (look) {
    case 'owned':
      brush(6 * a, COLORS.ink);
      brush(4 * a, COLORS.gold);
      brush(2 * a, paletteColor('y'));
      break;
    case 'open':
      brush(4 * a, COLORS.ink);
      brush(2 * a, paletteColor('4'));
      break;
    case 'locked':
      brush(2 * a, paletteColor('3'), 8 * a, 4 * a);
      break;
  }
}

/** The popup's last lines when nothing else is going on: cost or why not. */
function costLines(
  state: Readonly<GameState>,
  def: UpgradeDef,
  look: NodeState,
): [string, number][] {
  switch (look) {
    case 'owned':
      return [['Owned', COLORS.gold]];
    case 'affordable':
      return [[`Cost: $${def.cost}`, COLORS.barFull]];
    case 'available':
      return [
        [`Cost: $${def.cost}`, COLORS.danger],
        [`You need $${def.cost - state.money} more.`, COLORS.textDim],
      ];
    case 'locked': {
      const names = missingPrerequisites(state, def.id).map((u) => u.name);
      return [
        [`Cost: $${def.cost}`, COLORS.textDim],
        [`Needs ${names.join(' and ')} first.`, COLORS.danger],
      ];
    }
  }
}
