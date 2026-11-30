import Phaser from 'phaser';
import { Beeper } from '../audio/beeper';
import { DIG_ROWS_PER_LAYER, type ToolStats } from '../data/balance';
import { debugFlags } from '../debug/debugFlags';
import {
  abandon,
  bladeTiles,
  createDig,
  digResult,
  digTools,
  isCleared,
  isExposed,
  isItemTile,
  isItemVisible,
  pinpoint,
  swing,
  tileHits,
  type Dig,
  type DigTool,
  type DigTools,
  type Tile,
} from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { createRng } from '../systems/rng';
import { formatTime } from '../systems/run';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import { safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey, type DigData } from './sceneKeys';

const TILE = 16;
const COLUMNS = 12;
/** The panel is sized for the deepest dig (10 rows), so it never jumps around. */
const MAX_ROWS = 10;
const PAD = 10;
const SIDE_WIDTH = 116;
const GAP = 12;
const TITLE_HEIGHT = 14;
const PANEL_WIDTH = PAD + COLUMNS * TILE + GAP + SIDE_WIDTH + PAD;
const PANEL_HEIGHT = PAD + TITLE_HEIGHT + MAX_ROWS * TILE + PAD;
const BAR_WIDTH = SIDE_WIDTH;
const BAR_HEIGHT = 6;
/** How long "Found!" / "Broken!" shows before the dig closes. */
const RESULT_MS = 1100;
/** The run clock turns red in its last seconds, here too. */
const WARNING_MS = 10_000;

const PANEL = 0x1d2328;
const PANEL_BORDER = 0x3a4a52;
const DUG = 0x2a1f17;
/** Soil colour per layer (every DIG_ROWS_PER_LAYER rows): sand, dirt, clay. */
const LAYER_COLOURS = [0xc9a96a, 0x9c7448, 0x74543a];
const SHADE = 0x000000;
/** The item before you know its rarity: plain metal grey. */
const ITEM_HIDDEN = 0xc8ccd0;
const CLANK_HZ = 140;

const TOOL_LABELS: Record<DigTool, [key: string, name: string, note: string]> =
  {
    shovel: ['1', 'Shovel', 'fast, hurts item'],
    trowel: ['2', 'Trowel', 'slow, safe'],
  };

/**
 * The dig minigame overlay (C4), launched by RunScene on top of itself. It
 * only draws the dig and forwards input; the rules live in systems/dig.ts.
 * The run's clock keeps ticking underneath.
 */
export class DigScene extends Phaser.Scene {
  private digData!: DigData;
  private dig!: Dig;
  private tools!: DigTools;
  private tool: DigTool = 'shovel';
  private cursor: Tile = { column: 0, row: 0 };
  /** Scene time (ms) when the next swing is allowed. */
  private nextSwingAt = 0;
  private closing = false;
  private beeper: Beeper | null = null;
  /** Top-left corner of the grid on screen. */
  private gridX = 0;
  private gridY = 0;

  private grid!: Phaser.GameObjects.Graphics;
  private timeText!: Phaser.GameObjects.BitmapText;
  private toolTexts!: Record<DigTool, Phaser.GameObjects.BitmapText>;
  private conditionText!: Phaser.GameObjects.BitmapText;
  private conditionFill!: Phaser.GameObjects.Rectangle;
  private pinFill!: Phaser.GameObjects.Rectangle;
  private message!: Phaser.GameObjects.BitmapText;
  /** Dark box behind the message, so it reads on bright sand. */
  private messageBack!: Phaser.GameObjects.Rectangle;

  constructor() {
    super(SceneKey.Dig);
  }

  /** Phaser reuses this object for every dig, so reset everything here. */
  init(data: DigData): void {
    this.digData = data;
    const seed = Date.now() >>> 0;
    console.info(`[dig] seed ${seed}`);
    this.dig = createDig(
      {
        depthCm: data.depthCm,
        groundHardness: data.groundHardness,
        fragility: data.item.fragility,
      },
      createRng(seed),
    );
    this.tools = digTools(gameStore.get());
    this.tool = 'shovel';
    this.cursor = { column: Math.floor(this.dig.columns / 2), row: 0 };
    this.nextSwingAt = 0;
    this.closing = false;
  }

  create(): void {
    const sound = this.sound;
    this.beeper =
      sound instanceof Phaser.Sound.WebAudioSoundManager
        ? new Beeper(sound.context, gameStore.get().settings.muted)
        : null;

    // Dim the beach behind the panel; the run's HUD still shows through.
    const dim = this.add.rectangle(0, 0, 1, 1, 0x000000, 0.55).setOrigin(0);
    const panel = this.add
      .rectangle(0, 0, PANEL_WIDTH, PANEL_HEIGHT, PANEL)
      .setOrigin(0)
      .setStrokeStyle(1, PANEL_BORDER);
    const title = this.add
      .bitmapText(0, 0, PIXEL_FONT, `Dig: ${this.digData.depthCm} cm down`)
      .setTint(COLORS.text);
    this.grid = this.add.graphics();

    const text = (value = '', tint: number = COLORS.text) =>
      this.add.bitmapText(0, 0, PIXEL_FONT, value).setTint(tint);
    const bar = (colour: number) =>
      this.add.rectangle(0, 0, BAR_WIDTH, BAR_HEIGHT, colour).setOrigin(0);
    this.timeText = text();
    const toolsLabel = text('TOOL', COLORS.textDim);
    this.toolTexts = { shovel: text(), trowel: text() };
    const conditionLabel = text('CONDITION', COLORS.textDim);
    this.conditionText = text();
    const conditionBack = bar(COLORS.barEmpty);
    this.conditionFill = bar(COLORS.barFull);
    const pinLabel = text('PINPOINTER', COLORS.textDim);
    const pinBack = bar(COLORS.barEmpty);
    this.pinFill = bar(COLORS.gold).setSize(0, BAR_HEIGHT);
    const help = text(
      'Click/Space: dig\nArrows: aim\n1/2/Q: tool\nEsc: give up',
      COLORS.textDim,
    );
    this.messageBack = this.add
      .rectangle(0, 0, 1, 1, PANEL, 0.9)
      .setStrokeStyle(1, PANEL_BORDER)
      .setVisible(false);
    this.message = text().setOrigin(0.5).setVisible(false);

    this.showTools();
    this.showCondition();

    // The panel sits in the centred safe area (see layout.ts).
    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height);
      const x = safe.x + Math.floor((safe.width - PANEL_WIDTH) / 2);
      const y = safe.y + Math.floor((safe.height - PANEL_HEIGHT) / 2);
      panel.setPosition(x, y);
      title.setPosition(x + PAD, y + PAD);
      this.gridX = x + PAD;
      this.gridY = y + PAD + TITLE_HEIGHT;

      const sideX = this.gridX + COLUMNS * TILE + GAP;
      let sideY = y + PAD;
      this.timeText.setPosition(sideX, sideY);
      sideY += 18;
      toolsLabel.setPosition(sideX, sideY);
      this.toolTexts.shovel.setPosition(sideX, sideY + 11);
      this.toolTexts.trowel.setPosition(sideX, sideY + 33);
      sideY += 58;
      conditionLabel.setPosition(sideX, sideY);
      this.conditionText.setPosition(sideX + 70, sideY);
      conditionBack.setPosition(sideX, sideY + 11);
      this.conditionFill.setPosition(sideX, sideY + 11);
      sideY += 24;
      pinLabel.setPosition(sideX, sideY);
      pinBack.setPosition(sideX, sideY + 11);
      this.pinFill.setPosition(sideX, sideY + 11);
      help.setPosition(sideX, y + PANEL_HEIGHT - PAD - 40);
      const messageX = this.gridX + (COLUMNS * TILE) / 2;
      const messageY = this.gridY + (this.dig.rows * TILE) / 2;
      this.message.setPosition(messageX, messageY);
      this.messageBack.setPosition(messageX, messageY);
      this.draw();
    });

    this.createControls();
  }

  update(time: number): void {
    const remaining = this.digData.remainingMs();
    this.timeText
      .setText(`Time ${formatTime(remaining)}`)
      .setTint(remaining <= WARNING_MS ? COLORS.danger : COLORS.text);
    if (this.closing) return;
    // The run's M key flips the saved mute setting; follow it.
    this.beeper?.setMuted(gameStore.get().settings.muted);
    const strength = pinpoint(this.dig, this.cursor.column, this.cursor.row);
    this.beeper?.update(strength, time);
    this.pinFill.setSize(Math.round(strength * BAR_WIDTH), BAR_HEIGHT);
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('DigScene needs a keyboard');
    const moves = [
      [['LEFT', 'A'], -1, 0],
      [['RIGHT', 'D'], 1, 0],
      [['UP', 'W'], 0, -1],
      [['DOWN', 'S'], 0, 1],
    ] as const;
    for (const [keys, dc, dr] of moves) {
      for (const key of keys) {
        keyboard.on(`keydown-${key}`, () => this.moveCursor(dc, dr));
      }
    }
    keyboard.on('keydown-SPACE', () => this.swingAtCursor());
    keyboard.on('keydown-ONE', () => this.selectTool('shovel'));
    keyboard.on('keydown-TWO', () => this.selectTool('trowel'));
    keyboard.on('keydown-Q', () =>
      this.selectTool(this.tool === 'shovel' ? 'trowel' : 'shovel'),
    );
    keyboard.on('keydown-ESC', () => {
      if (this.closing) return;
      abandon(this.dig);
      this.close();
    });

    this.input.on(
      Phaser.Input.Events.POINTER_MOVE,
      (pointer: Phaser.Input.Pointer) => this.aimAt(pointer),
    );
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer) => {
        if (this.aimAt(pointer)) this.swingAtCursor();
      },
    );
  }

  private moveCursor(dc: number, dr: number): void {
    this.cursor = {
      column: Phaser.Math.Clamp(this.cursor.column + dc, 0, COLUMNS - 1),
      row: Phaser.Math.Clamp(this.cursor.row + dr, 0, this.dig.rows - 1),
    };
    this.draw();
  }

  /** Moves the cursor under the pointer. False when the pointer is off the grid. */
  private aimAt(pointer: Phaser.Input.Pointer): boolean {
    const column = Math.floor((pointer.x - this.gridX) / TILE);
    const row = Math.floor((pointer.y - this.gridY) / TILE);
    const onGrid =
      column >= 0 && column < COLUMNS && row >= 0 && row < this.dig.rows;
    if (!onGrid) return false;
    if (column !== this.cursor.column || row !== this.cursor.row) {
      this.cursor = { column, row };
      this.draw();
    }
    return true;
  }

  private selectTool(tool: DigTool): void {
    if (this.closing) return;
    this.tool = tool;
    this.showTools();
    this.draw();
  }

  private swingAtCursor(): void {
    if (this.closing || this.time.now < this.nextSwingAt) return;
    const stats = this.tools[this.tool];
    const { column, row } = this.cursor;
    const blade = bladeTiles(this.dig, stats, column, row);
    const outcome = swing(this.dig, stats, column, row);
    if (!outcome.ok) return;
    this.nextSwingAt = this.time.now + stats.swingMs;
    this.flashBlade(blade, stats);
    if (outcome.damage > 0) this.showDamage(outcome.damage);
    this.showCondition();
    this.draw();
    if (this.dig.status === 'found' || this.dig.status === 'broken') {
      this.showResult();
    }
  }

  /** A quick white flash over the tiles the blade hit. */
  private flashBlade(blade: Tile[], stats: ToolStats): void {
    const flash = this.add.graphics().fillStyle(0xffffff, 0.5);
    for (const { column, row } of blade) {
      flash.fillRect(
        this.gridX + column * TILE,
        this.gridY + row * TILE,
        TILE,
        TILE,
      );
    }
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: Math.min(200, stats.swingMs),
      onComplete: () => flash.destroy(),
    });
  }

  /** The shovel hit the item: a clank, a red number and a small shake. */
  private showDamage(damage: number): void {
    this.beeper?.tone(CLANK_HZ);
    const { item } = this.dig;
    const x = this.gridX + (item.column + item.width / 2) * TILE;
    const y = this.gridY + item.row * TILE;
    const label = this.add
      .bitmapText(x, y, PIXEL_FONT, `-${damage}`)
      .setOrigin(0.5, 1)
      .setTint(COLORS.danger);
    this.tweens.add({
      targets: label,
      y: y - 14,
      alpha: 0,
      delay: 300,
      duration: 500,
      onComplete: () => label.destroy(),
    });
    if (!gameStore.get().settings.reduceMotion) {
      this.cameras.main.shake(120, 0.004);
    }
  }

  private showTools(): void {
    for (const tool of ['shovel', 'trowel'] as const) {
      const [key, name, note] = TOOL_LABELS[tool];
      const selected = tool === this.tool;
      this.toolTexts[tool]
        .setText(`${selected ? '>' : ' '}${key} ${name}\n   ${note}`)
        .setTint(selected ? COLORS.gold : COLORS.textDim);
    }
  }

  private showCondition(): void {
    const { condition } = this.dig;
    const colour = condition < 50 ? COLORS.danger : COLORS.barFull;
    this.conditionText
      .setText(`${condition}`)
      .setTint(condition < 50 ? COLORS.danger : COLORS.text);
    this.conditionFill
      .setSize(Math.round((condition / 100) * BAR_WIDTH), BAR_HEIGHT)
      .setFillStyle(colour);
  }

  /** Redraws the soil, the item (where you can see it) and the aim. */
  private draw(): void {
    const g = this.grid.clear();
    const dig = this.dig;
    const done = dig.status !== 'digging';
    for (let row = 0; row < dig.rows; row++) {
      const full = tileHits(this.digData.groundHardness, row);
      const layer = Math.min(
        LAYER_COLOURS.length - 1,
        Math.floor(row / DIG_ROWS_PER_LAYER),
      );
      for (let column = 0; column < COLUMNS; column++) {
        const x = this.gridX + column * TILE;
        const y = this.gridY + row * TILE;
        const left = dig.hits[row][column];
        if (left === 0) {
          g.fillStyle(DUG).fillRect(x, y, TILE, TILE);
        } else {
          g.fillStyle(LAYER_COLOURS[layer]).fillRect(x, y, TILE, TILE);
          // Darker for each hit taken, so a half-dug tile looks cracked.
          const taken = full - left;
          if (taken > 0) {
            g.fillStyle(SHADE, 0.2 * taken).fillRect(x + 3, y + 3, 10, 10);
          }
          // A thin dark line on top makes the rows read as tiles.
          g.fillStyle(SHADE, 0.12).fillRect(x, y, TILE, 1);
        }
        const showItem =
          isItemTile(dig, column, row) &&
          (done || debugFlags.showTargets || isItemVisible(dig, column, row));
        if (showItem) this.drawItemTile(g, column, row, x, y);
      }
    }
    this.drawAim(g);
  }

  /** One tile of the item: a bar across its tiles, faint while still under soil. */
  private drawItemTile(
    g: Phaser.GameObjects.Graphics,
    column: number,
    row: number,
    x: number,
    y: number,
  ): void {
    const dig = this.dig;
    const revealed = dig.status === 'found' || dig.status === 'broken';
    const colour = revealed
      ? RARITY_COLORS[this.digData.item.rarity]
      : ITEM_HIDDEN;
    const first = column === dig.item.column;
    const last = column === dig.item.column + dig.item.width - 1;
    const x0 = x + (first ? 2 : 0);
    const x1 = x + TILE - (last ? 2 : 0);
    const alpha = revealed || isCleared(dig, column, row) ? 1 : 0.45;
    g.fillStyle(colour, alpha).fillRect(x0, y + 5, x1 - x0, 6);
    // A broken item gets a gap in the middle.
    if (dig.status === 'broken' && last) {
      g.fillStyle(DUG).fillRect(x - 1, y + 4, 2, 8);
    }
  }

  /** Outlines the tiles the current tool would hit: gold if reachable, grey if not. */
  private drawAim(g: Phaser.GameObjects.Graphics): void {
    if (this.dig.status !== 'digging') return;
    const { column, row } = this.cursor;
    const reachable = isExposed(this.dig, column, row);
    const colour = reachable ? COLORS.gold : COLORS.textDim;
    const blade = bladeTiles(this.dig, this.tools[this.tool], column, row);
    for (const tile of blade) {
      const aimed = tile.column === column && tile.row === row;
      g.lineStyle(1, colour, aimed ? 1 : 0.5).strokeRect(
        this.gridX + tile.column * TILE + 0.5,
        this.gridY + tile.row * TILE + 0.5,
        TILE - 1,
        TILE - 1,
      );
    }
  }

  /** Shows "Found!" or "Broken!" over the grid, then closes. */
  private showResult(): void {
    this.closing = true;
    this.beeper?.update(0, this.time.now);
    this.pinFill.setSize(0, BAR_HEIGHT);
    const broken = this.dig.status === 'broken';
    this.message
      .setText(broken ? 'Broken!' : `Found! ${this.dig.condition}%`)
      .setTint(broken ? COLORS.danger : COLORS.gold)
      .setVisible(true);
    this.messageBack
      .setSize(this.message.width + 16, this.message.height + 10)
      .setVisible(true);
    this.time.delayedCall(RESULT_MS, () => this.close());
  }

  /** Hands the result to the run and removes the overlay. */
  private close(): void {
    this.closing = true;
    this.beeper?.update(0, this.time.now);
    const result = digResult(this.dig);
    this.scene.stop();
    this.digData.onDone(result);
  }
}
