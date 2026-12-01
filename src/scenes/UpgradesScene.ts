import Phaser from 'phaser';
import {
  BRANCH_NAMES,
  TREE_LABELS,
  TREE_ROOT,
  UPGRADES,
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
  type BuyProblem,
  type Direction,
  type NodeState,
} from '../systems/upgrades';
import type { ModifierStat, UpgradeDef } from '../types/upgrades';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { claimKey, Menu } from '../ui/Menu';
import { PIXEL_FONT } from '../ui/pixelFont';
import { GLYPH_HEIGHT } from '../ui/pixelFontGlyphs';
import { MIN_WIDTH, safeArea, type Rect } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Safe-area pixels (0..480 x 0..270).
const TREE_TOP = 20; // the tree's window starts below the title...
const PANEL_TOP = 200; // ...and ends where the info panel starts
const PANEL_X = 24;
const PANEL_LINE_H = 10;
const BUTTON_Y = 256;

// Tree pixels, measured from the tree's top-left corner (before panning).
const PAD = 8; // empty space around the tree, so edge nodes aren't flush
const CELL_W = 46; // one grid cell (UpgradeDef.x/y count these)
const CELL_H = 22;
const NODE_W = 32;
const NODE_H = 14;

/** Moving the pointer further than this while held down pans instead of clicking. */
const DRAG_THRESHOLD = 4;
const WHEEL_STEP = 16;

const BACKGROUND = 0x23262f;
const PANEL_BACKGROUND = 0x1d2027;
const LINE_OWNED = COLORS.gold;
const LINE_UNOWNED = COLORS.buttonHover;
/** White, so the selection shows on gold (owned) boxes too. */
const SELECTED_OUTLINE = COLORS.text;

/** Colours for each node state. */
const NODE_LOOK: Record<
  NodeState,
  { fill: number; border: number; text: number }
> = {
  owned: {
    fill: COLORS.gold,
    border: COLORS.buttonBorder,
    text: COLORS.buttonBorder,
  },
  affordable: {
    fill: COLORS.button,
    border: COLORS.barFull,
    text: COLORS.text,
  },
  available: {
    fill: COLORS.button,
    border: COLORS.buttonBorder,
    text: COLORS.danger,
  },
  locked: {
    fill: COLORS.barEmpty,
    border: COLORS.buttonBorder,
    text: COLORS.textDim,
  },
};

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

/** A box on the tree, in tree pixels: a node or the hub. */
interface Box {
  left: number;
  top: number;
}

/** A node on screen: its upgrade, its box and its price label. */
interface TreeNode extends Box {
  def: UpgradeDef;
  label: Phaser.GameObjects.BitmapText;
}

/**
 * The upgrade tree (P1). A START hub sits in the middle and each branch grows
 * outwards from it (Detector up, Digging right, Gear down, Shop left); every
 * upgrade is a box with lines to its prerequisites. Hover (or arrow keys)
 * shows a node in the info panel; click (or Enter) asks "Buy X for $Y?" and
 * Buy (or Enter) confirms. Drag or scroll the wheel to pan when the tree is
 * bigger than its window.
 *
 * Panning moves one container holding the whole tree; the title and panel
 * stay put on top of it. Rules live in systems/upgrades.ts; this scene only
 * draws and handles input.
 */
export class UpgradesScene extends Phaser.Scene {
  /** Everything that pans: labels, lines, the hub and nodes. */
  private tree!: Phaser.GameObjects.Container;
  private lines!: Phaser.GameObjects.Graphics;
  private boxes!: Phaser.GameObjects.Graphics;
  private hub!: Box;
  private nodes: TreeNode[] = [];
  private treeSize = { width: 0, height: 0 };

  /** The safe-area parts that don't pan: title, panel text, buttons. */
  private content!: Phaser.GameObjects.Container;
  private headerBg!: Phaser.GameObjects.Rectangle;
  private panelBg!: Phaser.GameObjects.Rectangle;
  private panelLines: Phaser.GameObjects.BitmapText[] = [];
  private confirmButton!: Button;
  private cancelButton!: Button;
  private menu!: Menu;

  /** The window the tree is seen through, in screen pixels. */
  private view: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private pan = { x: 0, y: 0 };
  private drag: {
    startX: number;
    startY: number;
    pan: { x: number; y: number };
    moved: boolean;
  } | null = null;

  /** The node shown in the panel (-1 = none). */
  private selected = -1;
  /** The arrow keys own the selection, so Enter buys it (not a button). */
  private keyboardOnTree = false;
  /** Waiting for Buy/Cancel on the selected node. */
  private confirming = false;
  /** A one-off message, e.g. "Bought Bigger Bag 1!". Cleared on a new selection. */
  private message = '';
  private handledKeys = new WeakSet<KeyboardEvent>();

  constructor() {
    super(SceneKey.Upgrades);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(): void {
    this.nodes = [];
    this.panelLines = [];
    this.pan = { x: 0, y: 0 };
    this.drag = null;
    this.selected = -1;
    this.keyboardOnTree = false;
    this.confirming = false;
    this.message = '';
    this.handledKeys = new WeakSet();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.buildTree();

    // Opaque strips above and below the tree's window hide any part of the
    // tree panned out of it. They're interactive so a click on them can't
    // reach a node hidden underneath (only the top object gets the click).
    this.headerBg = this.add.rectangle(0, 0, 1, 1, BACKGROUND).setOrigin(0);
    this.panelBg = this.add
      .rectangle(0, 0, 1, 1, PANEL_BACKGROUND)
      .setOrigin(0);
    this.headerBg.setInteractive();
    this.panelBg.setInteractive();

    this.content = this.add.container();
    const title = this.text(0, 8, 'UPGRADES', COLORS.gold);
    title.x = Math.floor((MIN_WIDTH - title.width) / 2);
    for (let i = 0; i < 4; i++) {
      this.panelLines.push(
        this.text(PANEL_X, PANEL_TOP + 4 + i * PANEL_LINE_H, ''),
      );
    }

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

    const back = new Button(this, 64, BUTTON_Y, {
      label: 'Back to shop',
      width: 112,
      height: 16,
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    this.confirmButton = new Button(this, 340, BUTTON_Y, {
      label: 'Buy',
      width: 72,
      height: 16,
      onClick: () => this.confirmBuy(),
    });
    this.cancelButton = new Button(this, 420, BUTTON_Y, {
      label: 'Cancel',
      width: 72,
      height: 16,
      onClick: () => this.cancel(),
    });
    const buttons = [back, this.confirmButton, this.cancelButton];
    this.content.add(buttons);
    buttons.forEach((b) => b.on('hover', () => (this.keyboardOnTree = false)));
    // Tab moves between the buttons; the arrow keys belong to the tree.
    this.menu = new Menu(this, buttons, { arrowKeys: false });

    this.setUpPanning();
    this.redraw();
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
    this.lines = this.add.graphics();
    this.boxes = this.add.graphics();
    this.tree.add([this.lines, this.boxes]);

    this.hub = cellBox(TREE_ROOT);
    this.centredText(this.hub, 'START').setTint(COLORS.buttonBorder);

    for (const label of TREE_LABELS) {
      const box = cellBox(label);
      const tint = label.soon ? COLORS.textDim : COLORS.gold;
      this.centredText(box, BRANCH_NAMES[label.branch]).setTint(tint);
      if (label.soon) {
        const soon = this.centredText(box, 'coming soon');
        soon.setTint(COLORS.textDim).y += GLYPH_HEIGHT + 2;
      }
    }

    this.nodes = UPGRADES.map((def) => {
      const box = cellBox(def);
      return { def, ...box, label: this.centredText(box, '') };
    });

    // One invisible hit box per node, so the mouse can hover and click it.
    this.nodes.forEach((node, i) => {
      const zone = this.add
        .zone(node.left, node.top, NODE_W, NODE_H)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.select(i, false));
      zone.on('pointerup', () => {
        if (this.drag?.moved) return; // the end of a pan, not a click
        this.select(i, false);
        this.tryBuy();
      });
      this.tree.add(zone);
    });

    const cells: TreeCell[] = [TREE_ROOT, ...UPGRADES, ...TREE_LABELS];
    const columns = Math.max(...cells.map((c) => c.x)) + 1;
    const rows = Math.max(...cells.map((c) => c.y)) + 1;
    this.treeSize = {
      width: columns * CELL_W + 2 * PAD,
      height: rows * CELL_H + 2 * PAD,
    };
  }

  // ----------------------------------------------------------------- drawing

  /** Colours every node and line for the current state, and fills the panel. */
  private redraw(): void {
    const state = gameStore.get();
    this.drawLines(state);
    this.drawBoxes(state);
    this.drawPanel(state);
    this.confirmButton.setVisible(this.confirming);
    this.cancelButton.setVisible(this.confirming);
  }

  /**
   * Lines from each prerequisite to the node that needs it, gold once owned.
   * Nodes with no prerequisites hang off the hub, which is always owned.
   */
  private drawLines(state: Readonly<GameState>): void {
    const g = this.lines.clear();
    for (const node of this.nodes) {
      if (node.def.prerequisites.length === 0) {
        g.fillStyle(LINE_OWNED);
        connect(g, this.hub, node);
      }
      for (const id of node.def.prerequisites) {
        const from = this.nodes.find((n) => n.def.id === id);
        if (!from) continue;
        const owned = state.purchasedUpgradeIds.includes(id);
        g.fillStyle(owned ? LINE_OWNED : LINE_UNOWNED);
        connect(g, from, node);
      }
    }
  }

  private drawBoxes(state: Readonly<GameState>): void {
    const g = this.boxes.clear();
    // The hub: always owned, so always gold.
    drawBox(g, this.hub, NODE_LOOK.owned, false);

    this.nodes.forEach((node, i) => {
      const nodeLook = nodeState(state, node.def.id);
      const look = NODE_LOOK[nodeLook];
      drawBox(g, node, look, i === this.selected);
      // Price on the box; an owned box is plain gold.
      node.label
        .setText(nodeLook === 'owned' ? '' : `$${node.def.cost}`)
        .setTint(look.text);
      node.label.x = node.left + Math.floor((NODE_W - node.label.width) / 2);
    });
  }

  /** The info panel: name and cost, effect, what you have now, what to do. */
  private drawPanel(state: Readonly<GameState>): void {
    const [name, effect, now, hint] = this.panelLines;
    const node = this.nodes[this.selected];
    if (!node) {
      name.setText('Pick an upgrade').setTint(COLORS.gold);
      effect
        .setText('Hover a box, or move with the arrow keys.')
        .setTint(COLORS.textDim);
      now.setText('Click it (or press Enter) to buy.').setTint(COLORS.textDim);
      hint.setText(this.message).setTint(COLORS.gold);
      return;
    }

    const { def } = node;
    const nodeLook = nodeState(state, def.id);
    name.setText(`${def.name}  $${def.cost}`).setTint(COLORS.gold);
    effect.setText(def.description).setTint(COLORS.text);
    const nowText = def.effects
      .map((e) => NOW[e.stat]?.(state))
      .filter(Boolean)
      .join(', ');
    now.setText(nowText ? `Now: ${nowText}` : '').setTint(COLORS.textDim);

    if (this.confirming) {
      hint.setText(`Buy ${def.name} for $${def.cost}?`).setTint(COLORS.gold);
    } else if (this.message) {
      hint.setText(this.message).setTint(COLORS.gold);
    } else {
      hint
        .setText(stateHint(state, def, nodeLook))
        .setTint(HINT_TINT[nodeLook]);
    }
  }

  // ------------------------------------------------------------------ buying

  /** Shows a node in the panel. `fromKeyboard` lets Enter buy it. */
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

  /**
   * Asks to confirm the selected node. If it can't be bought, nothing opens:
   * the panel's last line already says why (owned, locked, or money).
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
    this.message = problem ? 'Could not buy it.' : `Bought ${node.def.name}!`;
    this.redraw();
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

  // ----------------------------------------------------------------- panning

  /** Drag inside the tree's window to pan it; the mouse wheel pans it too. */
  private setUpPanning(): void {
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
      if (Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) this.drag.moved = true;
      if (this.drag.moved) {
        this.setPan(this.drag.pan.x - dx, this.drag.pan.y - dy);
      }
    });
    // Phaser tells a node about pointerup before the scene, so the node's
    // handler above still sees whether this was a drag.
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, dx: number, dy: number) => {
        this.setPan(
          this.pan.x + Math.sign(dx) * WHEEL_STEP,
          this.pan.y + Math.sign(dy) * WHEEL_STEP,
        );
      },
    );
  }

  /**
   * Pans to (x, y), kept inside the tree and on whole pixels. A tree smaller
   * than its window is centred in it instead.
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
      this.view.x + centreX + PAD - this.pan.x,
      this.view.y + centreY + PAD - this.pan.y,
    );
  }

  /** Pans just enough for a node (and its padding) to be fully in the window. */
  private scrollIntoView(node: TreeNode | undefined): void {
    if (!node) return;
    const { width, height } = this.view;
    let { x, y } = this.pan;
    // The node's box in tree pixels including PAD on every side.
    const right = node.left + NODE_W + 2 * PAD;
    const bottom = node.top + NODE_H + 2 * PAD;
    if (node.left < x) x = node.left;
    if (right > x + width) x = right - width;
    if (node.top < y) y = node.top;
    if (bottom > y + height) y = bottom - height;
    this.setPan(x, y);
  }

  private layout(width: number, height: number): void {
    const safe = safeArea(width, height);
    this.content.setPosition(safe.x, safe.y);
    this.view = {
      x: safe.x,
      y: safe.y + TREE_TOP,
      width: MIN_WIDTH,
      height: PANEL_TOP - TREE_TOP,
    };
    // Backgrounds fill the full width: header from the top edge, panel down
    // to the bottom edge. A rectangle's hit area doesn't follow setSize, so
    // it's resized too.
    const panelHeight = height - (safe.y + PANEL_TOP);
    this.headerBg.setSize(width, this.view.y);
    this.headerBg.input?.hitArea.setSize(width, this.view.y);
    this.panelBg.setPosition(0, safe.y + PANEL_TOP).setSize(width, panelHeight);
    this.panelBg.input?.hitArea.setSize(width, panelHeight);
    this.setPan(this.pan.x, this.pan.y);
  }

  // ----------------------------------------------------------------- helpers

  /** Text that stays put (title, panel), in safe-area pixels. */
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

  /** Text centred on a box, panning with the tree. */
  private centredText(box: Box, value: string): Phaser.GameObjects.BitmapText {
    const t = this.add.bitmapText(0, 0, PIXEL_FONT, value);
    t.setPosition(
      box.left + Math.floor((NODE_W - t.width) / 2),
      box.top + Math.floor((NODE_H - GLYPH_HEIGHT) / 2),
    );
    this.tree.add(t);
    return t;
  }
}

/** The box drawn for a grid cell, centred in it, in tree pixels. */
function cellBox(cell: TreeCell): Box {
  return {
    left: cell.x * CELL_W + Math.floor((CELL_W - NODE_W) / 2),
    top: cell.y * CELL_H + Math.floor((CELL_H - NODE_H) / 2),
  };
}

/** A node box with a 1 px border, and an outline outside it when selected. */
function drawBox(
  g: Phaser.GameObjects.Graphics,
  box: Box,
  look: { fill: number; border: number },
  selected: boolean,
): void {
  const { left: x, top: y } = box;
  if (selected) {
    g.fillStyle(SELECTED_OUTLINE).fillRect(
      x - 2,
      y - 2,
      NODE_W + 4,
      NODE_H + 4,
    );
  }
  g.fillStyle(look.border).fillRect(x, y, NODE_W, NODE_H);
  g.fillStyle(look.fill).fillRect(x + 1, y + 1, NODE_W - 2, NODE_H - 2);
}

/**
 * Draws a line between two boxes with 1-pixel rectangles only (sloped lines
 * would blur across pixels): straight when they share a column or row,
 * otherwise across to halfway, up or down, then across again.
 */
function connect(g: Phaser.GameObjects.Graphics, from: Box, to: Box): void {
  const midY = (b: Box) => b.top + Math.floor(NODE_H / 2);
  if (from.left === to.left) {
    const x = from.left + NODE_W / 2;
    const upper = Math.min(from.top, to.top) + NODE_H;
    const lower = Math.max(from.top, to.top);
    g.fillRect(x, upper, 1, lower - upper);
    return;
  }
  const goingRight = to.left > from.left;
  const startX = goingRight ? from.left + NODE_W : from.left;
  const endX = goingRight ? to.left : to.left + NODE_W;
  if (from.top === to.top) {
    g.fillRect(Math.min(startX, endX), midY(from), Math.abs(endX - startX), 1);
    return;
  }
  const midX = Math.floor((startX + endX) / 2);
  const [y1, y2] = [midY(from), midY(to)];
  g.fillRect(Math.min(startX, midX), y1, Math.abs(midX - startX), 1);
  g.fillRect(midX, Math.min(y1, y2), 1, Math.abs(y2 - y1) + 1);
  g.fillRect(Math.min(midX, endX), y2, Math.abs(endX - midX), 1);
}

const HINT_TINT: Record<NodeState, number> = {
  owned: COLORS.textDim,
  affordable: COLORS.barFull,
  available: COLORS.danger,
  locked: COLORS.danger,
};

/** The panel's last line when nothing else is going on. */
function stateHint(
  state: Readonly<GameState>,
  def: UpgradeDef,
  look: NodeState,
): string {
  switch (look) {
    case 'owned':
      return 'Owned.';
    case 'affordable':
      return 'Click it or press Enter to buy.';
    case 'available':
      return `Not enough money: $${def.cost - state.money} more.`;
    case 'locked': {
      const names = missingPrerequisites(state, def.id).map((u) => u.name);
      return `Needs ${names.join(' and ')} first.`;
    }
  }
}
