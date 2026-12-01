import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { DIG_CONDITION_AFTER_MISSES } from '../data/balance';
import { REVEAL_SOUNDS } from '../data/sounds';
import {
  abandon,
  advance,
  createDig,
  currentStep,
  digResult,
  digTools,
  press,
  type Dig,
  type StepOutcome,
} from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { createRng, type Rng } from '../systems/rng';
import { formatTime } from '../systems/run';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { ITEM_SLOT_SIZE, ItemSlot } from '../ui/itemArt';
import { PIXEL_FONT } from '../ui/pixelFont';
import { safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey, type DigData } from './sceneKeys';

const PANEL_WIDTH = 300;
const PANEL_HEIGHT = 150;
const PAD = 12;
const BAR_WIDTH = PANEL_WIDTH - 2 * PAD;
const BAR_HEIGHT = 14;
const CURSOR_WIDTH = 2;
const CURSOR_OVERHANG = 3;
const CONDITION_HEIGHT = 6;
const DOT = 8;
const DOT_GAP = 4;
/** How long "Found!" / "Broken!" shows before the dig closes. */
const RESULT_MS = 1200;
/** The run clock turns red in its last seconds, here too. */
const WARNING_MS = 10_000;

const PANEL = 0x1d2328;
const PANEL_BORDER = 0x3a4a52;
const BAR_BACK = 0x111518;
const CURSOR = 0xffffff;
const HIT = 0x6fae7c;

/** Each step's outcome, for the row of dots: null = not played yet. */
type Outcome = StepOutcome | null;

/**
 * The dig minigame overlay (C4), launched by RunScene on top of itself: a
 * timing bar whose cursor bounces back and forth without stopping. This
 * scene moves the cursor each frame, draws it and reports presses; the rules
 * live in systems/dig.ts. The run's clock keeps ticking underneath.
 */
export class DigScene extends Phaser.Scene {
  private digData!: DigData;
  private dig!: Dig;
  private rng!: Rng;
  private outcomes: Outcome[] = [];
  /** True once the dig has ended (showing the result) or is closing. */
  private done = false;
  /**
   * When the dig opened (performance.now() time). Presses from before it,
   * like the Space that opened the dig, are ignored.
   */
  private openedAt = 0;
  private barX = 0;
  private barY = 0;

  private timeText!: Phaser.GameObjects.BitmapText;
  private stepText!: Phaser.GameObjects.BitmapText;
  private target!: Phaser.GameObjects.Rectangle;
  private cursor!: Phaser.GameObjects.Rectangle;
  private dots!: Phaser.GameObjects.Graphics;
  private conditionText!: Phaser.GameObjects.BitmapText;
  private conditionFill!: Phaser.GameObjects.Rectangle;
  private message!: Phaser.GameObjects.BitmapText;
  /** The item's icon, shown next to "Found!". */
  private found!: ItemSlot;

  constructor() {
    super(SceneKey.Dig);
  }

  /** Phaser reuses this object for every dig, so reset everything here. */
  init(data: DigData): void {
    this.digData = data;
    const seed = Date.now() >>> 0;
    console.info(`[dig] seed ${seed}`);
    this.rng = createRng(seed);
    this.dig = createDig(data.item.rarity, digTools(gameStore.get()), this.rng);
    this.outcomes = this.dig.steps.map(() => null);
    this.done = false;
    this.openedAt = performance.now();
  }

  create(): void {
    // Dim the beach behind the panel; the run's HUD still shows through.
    const dim = this.add.rectangle(0, 0, 1, 1, 0x000000, 0.55).setOrigin(0);
    const panel = this.add
      .rectangle(0, 0, PANEL_WIDTH, PANEL_HEIGHT, PANEL)
      .setOrigin(0)
      .setStrokeStyle(1, PANEL_BORDER);
    const text = (value = '', tint: number = COLORS.text) =>
      this.add.bitmapText(0, 0, PIXEL_FONT, value).setTint(tint);

    const title = text(`Dig: ${this.digData.depthCm} cm down`);
    this.timeText = text().setOrigin(1, 0);
    this.stepText = text('', COLORS.textDim);
    this.dots = this.add.graphics();
    const barBack = this.add
      .rectangle(0, 0, BAR_WIDTH, BAR_HEIGHT, BAR_BACK)
      .setOrigin(0)
      .setStrokeStyle(1, PANEL_BORDER);
    // The target zone shows the item's rarity colour: a rarer item means
    // more steps anyway, so the colour just makes that readable.
    this.target = this.add
      .rectangle(0, 0, 1, BAR_HEIGHT, RARITY_COLORS[this.digData.item.rarity])
      .setOrigin(0);
    this.cursor = this.add
      .rectangle(0, 0, CURSOR_WIDTH, BAR_HEIGHT + 2 * CURSOR_OVERHANG, CURSOR)
      .setOrigin(0);
    this.message = text().setOrigin(0.5, 0);
    this.found = new ItemSlot(this, 0, 0);
    const conditionLabel = text('CONDITION', COLORS.textDim);
    this.conditionText = text().setOrigin(1, 0);
    const conditionBack = this.add
      .rectangle(0, 0, BAR_WIDTH, CONDITION_HEIGHT, COLORS.barEmpty)
      .setOrigin(0);
    this.conditionFill = this.add
      .rectangle(0, 0, BAR_WIDTH, CONDITION_HEIGHT, COLORS.barFull)
      .setOrigin(0);
    const help = text(
      'Space/click in the zone: dig   Esc: give up',
      COLORS.textDim,
    ).setOrigin(0.5, 1);

    // The panel sits in the centred safe area (see layout.ts).
    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height);
      const x = safe.x + Math.floor((safe.width - PANEL_WIDTH) / 2);
      const y = safe.y + Math.floor((safe.height - PANEL_HEIGHT) / 2);
      panel.setPosition(x, y);
      title.setPosition(x + PAD, y + PAD);
      this.timeText.setPosition(x + PANEL_WIDTH - PAD, y + PAD);
      this.stepText.setPosition(x + PAD, y + PAD + 18);
      this.dots.setPosition(x + PAD + 60, y + PAD + 18);
      this.barX = x + PAD;
      this.barY = y + PAD + 40;
      barBack.setPosition(this.barX, this.barY);
      this.message.setPosition(x + PANEL_WIDTH / 2, this.barY + 26);
      this.placeFound();
      conditionLabel.setPosition(x + PAD, y + 104);
      this.conditionText.setPosition(x + PANEL_WIDTH - PAD, y + 104);
      conditionBack.setPosition(x + PAD, y + 115);
      this.conditionFill.setPosition(x + PAD, y + 115);
      help.setPosition(x + PANEL_WIDTH / 2, y + PANEL_HEIGHT - 6);
      this.showStep();
      this.placeCursor();
    });

    this.showCondition();
    this.createControls();
  }

  update(_time: number, delta: number): void {
    const remaining = this.digData.remainingMs();
    this.timeText
      .setText(`Time ${formatTime(remaining)}`)
      .setTint(remaining <= WARNING_MS ? COLORS.danger : COLORS.text);

    if (this.done) return;
    // The cursor never stops; only a press ends a step.
    advance(this.dig, delta);
    this.placeCursor();
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('DigScene needs a keyboard');
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      // Holding Space doesn't count: one press per key press.
      if (!event.repeat) this.press(event.timeStamp);
    });
    keyboard.on('keydown-ESC', () => {
      if (this.done) return;
      abandon(this.dig);
      this.close();
    });
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer) =>
        this.press(pointer.event?.timeStamp ?? performance.now()),
    );
  }

  /**
   * Space or click. `at` is when the key or button went down; anything from
   * before the dig opened (the Space that started it) is ignored.
   */
  private press(at: number): void {
    if (this.done || at < this.openedAt) return;
    const index = this.dig.current;
    const outcome = press(this.dig, this.rng);
    if (outcome) this.showOutcome(index, outcome);
  }

  /** Shows how step `index` ended. The next step is already running. */
  private showOutcome(index: number, outcome: StepOutcome): void {
    this.outcomes[index] = outcome;
    this.showStep();
    this.showCondition();

    // The last step's sound is the result (reveal or break), not hit/miss.
    const last = this.dig.status !== 'digging';
    if (outcome === 'hit') {
      if (!last) playSfx('digHit');
      this.message.setText('Hit!').setTint(HIT);
    } else {
      if (!last) playSfx('digMiss');
      // Condition before this miss, minus condition now.
      const before = DIG_CONDITION_AFTER_MISSES[this.dig.misses - 1];
      this.message
        .setText(`Miss! -${before - this.dig.condition}`)
        .setTint(COLORS.danger);
      if (!gameStore.get().settings.reduceMotion) {
        this.cameras.main.shake(120, 0.004);
      }
    }

    if (this.dig.status === 'found' || this.dig.status === 'broken') {
      this.showResult();
    }
  }

  /** Draws the current step's target zone and the step counter. */
  private showStep(): void {
    const step = currentStep(this.dig);
    if (step) {
      this.target
        .setPosition(
          this.barX + Math.round(this.dig.targetStart * BAR_WIDTH),
          this.barY,
        )
        .setSize(
          Math.max(1, Math.round(step.targetWidth * BAR_WIDTH)),
          BAR_HEIGHT,
        );
    }
    const shown = Math.min(this.dig.current + 1, this.dig.steps.length);
    this.stepText.setText(`Step ${shown}/${this.dig.steps.length}`);
    this.drawDots();
  }

  /** One dot per step: green hit, red miss, gold for the current one. */
  private drawDots(): void {
    const g = this.dots.clear();
    this.outcomes.forEach((outcome, i) => {
      const x = i * (DOT + DOT_GAP);
      const current = i === this.dig.current && this.dig.status === 'digging';
      const colour =
        outcome === 'hit'
          ? HIT
          : outcome === 'miss'
            ? COLORS.danger
            : current
              ? COLORS.gold
              : COLORS.barEmpty;
      g.fillStyle(colour).fillRect(x, 0, DOT, DOT);
    });
  }

  /** Whole pixels only, so the moving cursor doesn't shimmer. */
  private placeCursor(): void {
    const x = this.barX + Math.round(this.dig.cursor * BAR_WIDTH);
    this.cursor.setPosition(x - 1, this.barY - CURSOR_OVERHANG);
  }

  private showCondition(): void {
    const { condition } = this.dig;
    const low = condition < DIG_CONDITION_AFTER_MISSES[1];
    this.conditionText
      .setText(`${condition}`)
      .setTint(low ? COLORS.danger : COLORS.text);
    this.conditionFill
      .setSize(Math.round((condition / 100) * BAR_WIDTH), CONDITION_HEIGHT)
      .setFillStyle(low ? COLORS.danger : COLORS.barFull);
  }

  /** Shows "Found!" or "Broken!" in the message line, then closes. */
  private showResult(): void {
    this.done = true;
    this.target.setVisible(false);
    const broken = this.dig.status === 'broken';
    playSfx(broken ? 'itemBreak' : REVEAL_SOUNDS[this.digData.item.rarity]);
    this.message
      .setText(
        broken ? 'Broken! The item is lost' : `Found! ${this.dig.condition}%`,
      )
      .setTint(broken ? COLORS.danger : COLORS.gold);
    // The reward moment: the item appears in its rarity frame.
    if (!broken) this.found.setItem(this.digData.item);
    this.placeFound();
    this.time.delayedCall(RESULT_MS, () => this.close());
  }

  /** Puts the found item's icon just left of the (centred) message. */
  private placeFound(): void {
    const gap = 6;
    this.found.setPosition(
      Math.round(
        this.message.x - this.message.width / 2 - gap - ITEM_SLOT_SIZE,
      ),
      // Centred on the message line, clear of the bar's cursor above.
      this.message.y + 4 - ITEM_SLOT_SIZE / 2,
    );
  }

  /** Hands the result to the run and removes the overlay. */
  private close(): void {
    this.done = true;
    const result = digResult(this.dig);
    this.scene.stop();
    this.digData.onDone(result);
  }
}
