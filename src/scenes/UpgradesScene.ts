import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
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
const TREE_TOP = 18; // the tree's window starts below the title...
const TREE_BOTTOM = 248; // ...and ends above the bottom bar
const BUTTON_Y = 258;

// Tree pixels, measured from the tree's top-left corner (before panning).
const PAD = 3; // empty space around the tree
const CELL_W = 46; // one grid cell (UpgradeDef.x/y count these)
const CELL_H = 32;
const ICON = 24; // icon size, as in docs/ART.md
const BORDER = 2; // the state colour around the icon
const SLOT = ICON + 2 * BORDER;
const HUB_W = 40; // the START hub is wider so its word fits

// The hover popup.
const POPUP_W = 160;
const POPUP_PAD = 6;
const POPUP_GAP = 4; // between the node and the popup
const LINE_GAP = 3;

/** Moving the pointer further than this while held down pans instead of clicking. */
const DRAG_THRESHOLD = 4;
const WHEEL_STEP = 16;

const BACKGROUND = 0x23262f;
const POPUP_BACKGROUND = 0x1d2027;
const LINE_OWNED = COLORS.gold;
const LINE_UNOWNED = COLORS.buttonHover;
/** White, so the selection shows next to gold (owned) borders too. */
const SELECTED_OUTLINE = COLORS.text;
/** Locked icons are faded so the paths you can take stand out. */
const LOCKED_ALPHA = 0.4;

/** Slot colours for each node state. */
const SLOT_LOOK: Record<NodeState, { border: number; fill: number }> = {
  owned: { border: COLORS.gold, fill: COLORS.button },
  affordable: { border: COLORS.barFull, fill: COLORS.button },
  available: { border: COLORS.buttonBorder, fill: COLORS.button },
  locked: { border: COLORS.buttonBorder, fill: COLORS.barEmpty },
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
  /** The icon, or its placeholder initials until the art exists. */
  icon: Phaser.GameObjects.Image | Phaser.GameObjects.BitmapText;
}

/**
 * The upgrade tree (P1). A START hub sits in the middle and each branch grows
 * outwards from it (Detector up, Digging right, Gear down, Shop left). Every
 * upgrade is an icon slot whose border shows its state, with lines to its
 * prerequisites. Hovering a slot (or moving to it with the arrow keys) opens a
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
  private slots!: Phaser.GameObjects.Graphics;
  private hub!: Box;
  private nodes: TreeNode[] = [];
  private treeSize = { width: 0, height: 0 };

  /** The safe-area parts that don't pan: title, hint, Back button. */
  private content!: Phaser.GameObjects.Container;
  private headerBg!: Phaser.GameObjects.Rectangle;
  private footerBg!: Phaser.GameObjects.Rectangle;
  private menu!: Menu;

  /** The hover popup, in screen pixels. */
  private popup!: Phaser.GameObjects.Container;
  private popupBg!: Phaser.GameObjects.Graphics;
  private popupBlocker!: Phaser.GameObjects.Zone;
  private popupLines: Phaser.GameObjects.BitmapText[] = [];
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

  constructor() {
    super(SceneKey.Upgrades);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(): void {
    this.nodes = [];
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.buildTree();

    // Opaque strips above and below the tree's window hide any part of the
    // tree panned out of it. They're interactive so a click on them can't
    // reach a node hidden underneath (only the top object gets the click).
    this.headerBg = this.add.rectangle(0, 0, 1, 1, BACKGROUND).setOrigin(0);
    this.footerBg = this.add.rectangle(0, 0, 1, 1, BACKGROUND).setOrigin(0);
    this.headerBg.setInteractive();
    this.footerBg.setInteractive();

    this.content = this.add.container();
    const title = this.text(0, 6, 'UPGRADES', COLORS.gold);
    title.x = Math.floor((MIN_WIDTH - title.width) / 2);
    this.text(
      136,
      BUTTON_Y - 4,
      'Hover an upgrade to see it. Click to buy.',
      COLORS.textDim,
    );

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
    this.lines = this.add.graphics();
    this.slots = this.add.graphics();
    this.tree.add([this.lines, this.slots]);

    this.hub = cellBox(TREE_ROOT, HUB_W, SLOT);
    this.centredText(this.hub, 'START').setTint(COLORS.buttonBorder);

    for (const label of TREE_LABELS) {
      const box = cellBox(label, CELL_W, CELL_H);
      const tint = label.soon ? COLORS.textDim : COLORS.gold;
      const name = this.centredText(box, BRANCH_NAMES[label.branch]);
      name.setTint(tint);
      if (label.soon) {
        name.y -= Math.floor(GLYPH_HEIGHT / 2) + 1;
        const soon = this.centredText(box, 'coming soon');
        soon.setTint(COLORS.textDim).y = name.y + GLYPH_HEIGHT + 2;
      }
    }

    this.nodes = UPGRADES.map((def) => {
      const box = cellBox(def, SLOT, SLOT);
      return { def, ...box, icon: this.makeIcon(def, box) };
    });

    // One invisible hit box per slot, so the mouse can hover and click it.
    this.nodes.forEach((node, i) => {
      const zone = this.add
        .zone(node.left, node.top, SLOT, SLOT)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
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
      width: columns * CELL_W + 2 * PAD,
      height: rows * CELL_H + 2 * PAD,
    };
  }

  /**
   * The node's 24x24 icon if its texture is loaded, otherwise the initials of
   * its name ("Bigger Bag 2" → "BB") as a placeholder until A7 draws the art.
   */
  private makeIcon(
    def: UpgradeDef,
    box: Box,
  ): Phaser.GameObjects.Image | Phaser.GameObjects.BitmapText {
    if (this.textures.exists(def.icon)) {
      const image = this.add
        .image(box.left + BORDER, box.top + BORDER, def.icon)
        .setOrigin(0);
      this.tree.add(image);
      return image;
    }
    return this.centredText(box, initials(def.name));
  }

  /** The popup's text lines and its Buy/Cancel buttons, hidden at first. */
  private buildPopup(): void {
    this.popup = this.add.container().setVisible(false);
    this.popupBg = this.add.graphics();
    // Clicks on the popup's background stop here instead of reaching a node
    // or starting a pan underneath it.
    this.popupBlocker = this.add.zone(0, 0, 1, 1).setOrigin(0);
    this.popupBlocker.setInteractive();
    this.popup.add([this.popupBg, this.popupBlocker]);
    for (let i = 0; i < 5; i++) {
      const line = this.add
        .bitmapText(POPUP_PAD, 0, PIXEL_FONT, '')
        .setMaxWidth(POPUP_W - 2 * POPUP_PAD);
      this.popupLines.push(line);
      this.popup.add(line);
    }
    this.buyButton = new Button(this, 0, 0, {
      label: 'Buy',
      width: 64,
      height: 16,
      onClick: () => this.confirmBuy(),
    });
    this.cancelButton = new Button(this, 0, 0, {
      label: 'Cancel',
      width: 64,
      height: 16,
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

  private drawSlots(state: Readonly<GameState>): void {
    const g = this.slots.clear();
    // The hub: always owned, a solid gold box.
    g.fillStyle(COLORS.gold);
    g.fillRect(this.hub.left, this.hub.top, this.hub.width, this.hub.height);

    this.nodes.forEach((node, i) => {
      const nodeLook = nodeState(state, node.def.id);
      const look = SLOT_LOOK[nodeLook];
      const { left: x, top: y } = node;
      if (i === this.selected) {
        // Selection outline: 1 px outside the slot.
        g.fillStyle(SELECTED_OUTLINE);
        g.fillRect(x - 1, y - 1, SLOT + 2, SLOT + 2);
      }
      g.fillStyle(look.border).fillRect(x, y, SLOT, SLOT);
      g.fillStyle(look.fill).fillRect(x + BORDER, y + BORDER, ICON, ICON);

      node.icon.setAlpha(nodeLook === 'locked' ? LOCKED_ALPHA : 1);
      if (node.icon instanceof Phaser.GameObjects.BitmapText) {
        node.icon.setTint(nodeLook === 'owned' ? COLORS.gold : COLORS.text);
      }
    });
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
    const lines: [string, number][] = [
      [def.name, COLORS.gold],
      [def.description, COLORS.text],
    ];
    if (nowText) lines.push([`Now: ${nowText}`, COLORS.textDim]);
    if (this.confirming) {
      lines.push([`Buy for $${def.cost}?`, COLORS.gold]);
    } else if (this.message) {
      lines.push([this.message, COLORS.gold]);
    } else {
      lines.push(...costLines(state, def, nodeLook));
    }

    let y = POPUP_PAD;
    this.popupLines.forEach((text, i) => {
      const line = lines[i];
      text.setVisible(line !== undefined);
      if (!line) return;
      text.setText(line[0]).setTint(line[1]).setY(y);
      y += text.height + LINE_GAP;
    });
    if (this.confirming) {
      const buttonY = y + 8;
      this.buyButton.setPosition(POPUP_W / 2 - 36, buttonY);
      this.cancelButton.setPosition(POPUP_W / 2 + 36, buttonY);
      y += 20;
    }
    const height = y - LINE_GAP + POPUP_PAD;

    // Background with a 1 px border, drawn with rectangles only.
    this.popupBg.clear();
    this.popupBg.fillStyle(COLORS.buttonHover).fillRect(0, 0, POPUP_W, height);
    this.popupBg
      .fillStyle(POPUP_BACKGROUND)
      .fillRect(1, 1, POPUP_W - 2, height - 2);
    this.popupBlocker.setSize(POPUP_W, height);
    this.popupBlocker.input?.hitArea.setSize(POPUP_W, height);

    this.placePopup(node, height);
  }

  /**
   * Puts the popup beside its node: to the right, or to the left when there
   * isn't room, level with the node but kept inside the safe area.
   */
  private placePopup(node: TreeNode, height: number): void {
    const nodeX = this.tree.x + node.left;
    const nodeY = this.tree.y + node.top;
    let x = nodeX + SLOT + POPUP_GAP;
    if (x + POPUP_W > this.safe.x + this.safe.width) {
      x = nodeX - POPUP_GAP - POPUP_W;
    }
    const top = this.safe.y + 2;
    const bottom = this.safe.y + this.safe.height - height - 2;
    const y = Phaser.Math.Clamp(
      nodeY + Math.floor((SLOT - height) / 2),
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
    if (!problem) playSfx('upgradeBought'); // A8's purchase sound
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
      if (Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) this.drag.moved = true;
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
          this.pan.x + Math.sign(dx) * WHEEL_STEP,
          this.pan.y + Math.sign(dy) * WHEEL_STEP,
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
      this.view.x + centreX + PAD - this.pan.x,
      this.view.y + centreY + PAD - this.pan.y,
    );
    this.redraw();
  }

  /** Pans just enough for a node (and its padding) to be fully in the window. */
  private scrollIntoView(node: TreeNode | undefined): void {
    if (!node) return;
    const { width, height } = this.view;
    let { x, y } = this.pan;
    // The node's slot in tree pixels including PAD on every side.
    const right = node.left + SLOT + 2 * PAD;
    const bottom = node.top + SLOT + 2 * PAD;
    if (node.left < x) x = node.left;
    if (right > x + width) x = right - width;
    if (node.top < y) y = node.top;
    if (bottom > y + height) y = bottom - height;
    this.setPan(x, y);
  }

  private layout(width: number, height: number): void {
    this.safe = safeArea(width, height);
    const safe = this.safe;
    this.content.setPosition(safe.x, safe.y);
    this.view = {
      x: safe.x,
      y: safe.y + TREE_TOP,
      width: MIN_WIDTH,
      height: TREE_BOTTOM - TREE_TOP,
    };
    // Backgrounds fill the full width: header from the top edge, footer down
    // to the bottom edge. A rectangle's hit area doesn't follow setSize, so
    // it's resized too.
    const footerTop = safe.y + TREE_BOTTOM;
    const footerHeight = height - footerTop;
    this.headerBg.setSize(width, this.view.y);
    this.headerBg.input?.hitArea.setSize(width, this.view.y);
    this.footerBg.setPosition(0, footerTop).setSize(width, footerHeight);
    this.footerBg.input?.hitArea.setSize(width, footerHeight);
    this.setPan(this.pan.x, this.pan.y);
  }

  // ----------------------------------------------------------------- helpers

  /** Text that stays put (title, hint), in safe-area pixels. */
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
      box.left + Math.floor((box.width - t.width) / 2),
      box.top + Math.floor((box.height - GLYPH_HEIGHT) / 2),
    );
    this.tree.add(t);
    return t;
  }
}

/** A width x height box centred in a grid cell, in tree pixels. */
function cellBox(cell: TreeCell, width: number, height: number): Box {
  return {
    left: cell.x * CELL_W + Math.floor((CELL_W - width) / 2),
    top: cell.y * CELL_H + Math.floor((CELL_H - height) / 2),
    width,
    height,
  };
}

/** "Bigger Bag 2" → "BB": the first letters of the words, numbers left out. */
function initials(name: string): string {
  return name
    .split(' ')
    .filter((word) => !/^\d+$/.test(word))
    .map((word) => word[0].toUpperCase())
    .join('')
    .slice(0, 2);
}

/**
 * Draws a line between two boxes with 1-pixel rectangles only (sloped lines
 * would blur across pixels): straight when they line up, otherwise across to
 * halfway, up or down, then across again.
 */
function connect(g: Phaser.GameObjects.Graphics, from: Box, to: Box): void {
  const midX = (b: Box) => b.left + Math.floor(b.width / 2);
  const midY = (b: Box) => b.top + Math.floor(b.height / 2);
  if (midX(from) === midX(to)) {
    const upper = Math.min(from.top + from.height, to.top + to.height);
    const lower = Math.max(from.top, to.top);
    g.fillRect(midX(from), upper, 1, lower - upper);
    return;
  }
  const goingRight = to.left > from.left;
  const startX = goingRight ? from.left + from.width : from.left;
  const endX = goingRight ? to.left : to.left + to.width;
  if (midY(from) === midY(to)) {
    g.fillRect(Math.min(startX, endX), midY(from), Math.abs(endX - startX), 1);
    return;
  }
  const turnX = Math.floor((startX + endX) / 2);
  const [y1, y2] = [midY(from), midY(to)];
  g.fillRect(Math.min(startX, turnX), y1, Math.abs(turnX - startX), 1);
  g.fillRect(turnX, Math.min(y1, y2), 1, Math.abs(y2 - y1) + 1);
  g.fillRect(Math.min(turnX, endX), y2, Math.abs(endX - turnX), 1);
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
      return [
        [`Cost: $${def.cost}`, COLORS.barFull],
        ['Click or Enter to buy.', COLORS.textDim],
      ];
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
