import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { RARITY_RAMP } from '../art/rarityFrames';
import { DIG_CONDITION_AFTER_MISSES } from '../data/balance';
import { DIG_HIT_DIRT } from '../data/juice';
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
import { findJuice } from '../systems/juice';
import { createRng, type Rng } from '../systems/rng';
import { formatTime } from '../systems/run';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from '../ui/itemArt';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { uiArtScale } from '../ui/uiKit';
import { burst, flash, popIn, shake } from './effects';
import { fontSize, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type DigData } from './sceneKeys';

/**
 * Layout in 960x540 design pixels. The overlay multiplies them by its UI
 * scale (see uiScale in layout.ts) when it opens, to fill bigger windows.
 */
const PANEL_WIDTH = 600;
const PANEL_HEIGHT = 276;
const PAD = 24;
const BAR_HEIGHT = 28;
const CURSOR_WIDTH = 4;
const CURSOR_OVERHANG = 6;
const CONDITION_HEIGHT = 12;
const DOT = 16;
const DOT_GAP = 8;
/** The step row: "Step 2/5" text, then the dots after it. */
const STEP_ROW = PAD + 36;
const DOTS_OFFSET = 120;
/**
 * How long "Broken!" shows before the dig closes. A find's time depends on
 * its rarity (FIND_JUICE in data/juice.ts).
 */
const BROKEN_MS = 1200;
/** The run clock turns red in its last seconds, here too. */
const WARNING_MS = 10_000;

/** The bar's cursor: white, the palette's brightest colour. */
const CURSOR = paletteColor('W');
const HIT = COLORS.barFull;
/** The sunken wells around the bars reach this many frame pixels out. */
const WELL_RIM = 2;

/** The design sizes above, scaled by UI scale `k` to whole pixels. */
function scaledSizes(k: number) {
  const panelWidth = px(PANEL_WIDTH, k);
  const pad = px(PAD, k);
  return {
    panelWidth,
    panelHeight: px(PANEL_HEIGHT, k),
    pad,
    barWidth: panelWidth - 2 * pad,
    barHeight: px(BAR_HEIGHT, k),
    cursorWidth: px(CURSOR_WIDTH, k),
    cursorOverhang: px(CURSOR_OVERHANG, k),
    conditionHeight: px(CONDITION_HEIGHT, k),
    dot: px(DOT, k),
    dotGap: px(DOT_GAP, k),
    /** Space between the found item's icon and the message. */
    foundGap: px(12, k),
  };
}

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
  /**
   * Sizes for the UI scale this dig opened with. A resize only re-centres
   * the panel; the next dig picks up the new scale (restarting would lose
   * the dig).
   */
  private size = scaledSizes(1);
  /** UI scale this dig opened with (see uiScale in layout.ts). */
  private k = 1;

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
  /** "Rare!", "EPIC!", "LEGENDARY!": scales in above the panel (A10). */
  private banner!: Phaser.GameObjects.BitmapText;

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
    const k = uiScale(this.scale.width, this.scale.height);
    const size = scaledSizes(k);
    this.size = size;
    this.k = k;
    const { panelWidth, panelHeight, pad, barWidth, barHeight } = size;
    // Dim the beach behind the panel; the run's HUD still shows through.
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.55).setOrigin(0);
    const panel = new Panel(this, 0, 0, panelWidth, panelHeight, 'panel', k);
    // Sunken wells around the timing bar and the condition bar.
    const rim = WELL_RIM * uiArtScale(k);
    const well = (w: number, h: number) =>
      new Panel(this, 0, 0, w + 2 * rim, h + 2 * rim, 'inset', k);
    const text = (value = '', tint: number = COLORS.text) =>
      this.add
        .bitmapText(0, 0, PIXEL_FONT, value, fontSize(8, k))
        .setTint(tint);

    const title = text(`Dig: ${this.digData.depthCm} cm down`);
    this.timeText = text().setOrigin(1, 0);
    this.stepText = text('', COLORS.textDim);
    this.dots = this.add.graphics();
    const barBack = well(barWidth, barHeight);
    // The target zone shows the item's rarity colour: a rarer item means
    // more steps anyway, so the colour just makes that readable.
    this.target = this.add
      .rectangle(0, 0, 1, barHeight, RARITY_COLORS[this.digData.item.rarity])
      .setOrigin(0);
    this.cursor = this.add
      .rectangle(
        0,
        0,
        size.cursorWidth,
        barHeight + 2 * size.cursorOverhang,
        CURSOR,
      )
      .setOrigin(0);
    this.message = text().setOrigin(0.5, 0);
    this.found = new ItemSlot(this, 0, 0).setScale(itemSlotScale(k));
    this.banner = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', fontSize(24, k))
      .setOrigin(0.5)
      .setTint(RARITY_COLORS[this.digData.item.rarity])
      .setVisible(false);
    const conditionLabel = text('CONDITION', COLORS.textDim);
    this.conditionText = text().setOrigin(1, 0);
    const conditionBack = well(barWidth, size.conditionHeight);
    this.conditionFill = this.add
      .rectangle(0, 0, barWidth, size.conditionHeight, COLORS.barFull)
      .setOrigin(0);

    // The dots follow the step text. Text grows in whole steps (fontSize),
    // not by exactly k, so make room for the widest "Step n/n" too.
    const steps = this.dig.steps.length;
    this.stepText.setText(`Step ${steps}/${steps}`);
    const dotsOffset = Math.max(
      px(DOTS_OFFSET, k),
      Math.ceil(this.stepText.width) + px(16, k),
    );

    // The panel sits in the centred safe area (see layout.ts).
    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height, k);
      const x = safe.x + Math.floor((safe.width - panelWidth) / 2);
      const y = safe.y + Math.floor((safe.height - panelHeight) / 2);
      const stepRow = y + px(STEP_ROW, k);
      panel.setPosition(x, y);
      title.setPosition(x + pad, y + pad);
      this.banner.setPosition(x + Math.floor(panelWidth / 2), y - px(40, k));
      this.timeText.setPosition(x + panelWidth - pad, y + pad);
      this.stepText.setPosition(x + pad, stepRow);
      this.dots.setPosition(x + pad + dotsOffset, stepRow);
      this.barX = x + pad;
      this.barY = y + pad + px(80, k);
      barBack.setPosition(this.barX - rim, this.barY - rim);
      this.message.setPosition(
        x + Math.floor(panelWidth / 2),
        this.barY + px(52, k),
      );
      this.placeFound();
      conditionLabel.setPosition(x + pad, y + px(208, k));
      this.conditionText.setPosition(x + panelWidth - pad, y + px(208, k));
      conditionBack.setPosition(x + pad - rim, y + px(230, k) - rim);
      this.conditionFill.setPosition(x + pad, y + px(230, k));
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
      this.puffSand();
    } else {
      if (!last) playSfx('digMiss');
      // Condition before this miss, minus condition now.
      const before = DIG_CONDITION_AFTER_MISSES[this.dig.misses - 1];
      this.message
        .setText(`Miss! -${before - this.dig.condition}`)
        .setTint(COLORS.danger);
      shake(this.cameras.main, 120, 0.004);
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
          this.barX + Math.round(this.dig.targetStart * this.size.barWidth),
          this.barY,
        )
        .setSize(
          Math.max(1, Math.round(step.targetWidth * this.size.barWidth)),
          this.size.barHeight,
        );
    }
    const shown = Math.min(this.dig.current + 1, this.dig.steps.length);
    this.stepText.setText(`Step ${shown}/${this.dig.steps.length}`);
    this.drawDots();
  }

  /** One dot per step: green hit, red miss, gold for the current one. */
  private drawDots(): void {
    const g = this.dots.clear();
    const { dot, dotGap } = this.size;
    this.outcomes.forEach((outcome, i) => {
      const x = i * (dot + dotGap);
      const current = i === this.dig.current && this.dig.status === 'digging';
      const colour =
        outcome === 'hit'
          ? HIT
          : outcome === 'miss'
            ? COLORS.danger
            : current
              ? COLORS.gold
              : COLORS.barEmpty;
      g.fillStyle(colour).fillRect(x, 0, dot, dot);
    });
  }

  /** Whole pixels only, so the moving cursor doesn't shimmer. */
  private placeCursor(): void {
    const { barWidth, cursorWidth, cursorOverhang } = this.size;
    const x = this.barX + Math.round(this.dig.cursor * barWidth);
    this.cursor.setPosition(
      x - Math.floor(cursorWidth / 2),
      this.barY - cursorOverhang,
    );
  }

  private showCondition(): void {
    const { condition } = this.dig;
    const low = condition < DIG_CONDITION_AFTER_MISSES[1];
    this.conditionText
      .setText(`${condition}`)
      .setTint(low ? COLORS.danger : COLORS.text);
    this.conditionFill
      .setSize(
        Math.round((condition / 100) * this.size.barWidth),
        this.size.conditionHeight,
      )
      .setFillStyle(low ? COLORS.danger : COLORS.barFull);
  }

  /** A pixel in this dig's UI scale, at least 2 so particles read as dirt. */
  private particleSize(): number {
    return Math.max(2, Math.round(2 * this.k));
  }

  /** Each hit throws a little sand up from where the cursor is (A10). */
  private puffSand(): void {
    burst(this, this.cursor.x, this.barY, {
      count: DIG_HIT_DIRT,
      colors: ['t', 'b', 's', 'd'],
      size: this.particleSize(),
      speed: [px(80, this.k), px(200, this.k)],
      angle: [200, 340],
      gravity: px(600, this.k),
      lifespanMs: 500,
    });
  }

  /**
   * The dig ended: "Broken!", or the reward moment. A find celebrates by
   * rarity (data/juice.ts): sparkles in its colour, and from rare up a
   * banner, shake and flash. A legendary first freezes for a beat ("hit-stop")
   * so the reveal lands like an event.
   */
  private showResult(): void {
    this.done = true;
    this.target.setVisible(false);
    if (this.dig.status === 'broken') {
      playSfx('itemBreak');
      this.message.setText('Broken! The item is lost').setTint(COLORS.danger);
      burst(this, this.message.x, this.message.y, {
        count: 12,
        colors: ['3', '2', 'd'],
        size: this.particleSize(),
        speed: [px(40, this.k), px(140, this.k)],
        angle: [180, 360],
        gravity: px(500, this.k),
      });
      this.time.delayedCall(BROKEN_MS, () => this.close());
      return;
    }
    const { rarity } = this.digData.item;
    const juice = findJuice(rarity, gameStore.get().settings.reduceMotion);
    // Hit-stop: everything holds still, then the reveal.
    this.message.setText('').setTint(COLORS.gold);
    this.time.delayedCall(juice.freezeMs, () => {
      playSfx(REVEAL_SOUNDS[rarity]);
      this.message.setText(`Found! ${this.dig.condition}%`);
      this.found.setItem(this.digData.item);
      this.placeFound();
      popIn(this, this.found, ITEM_SLOT_SIZE);
      const slot = ITEM_SLOT_SIZE * itemSlotScale(this.k);
      const ramp = RARITY_RAMP[rarity];
      burst(this, this.found.x + slot / 2, this.found.y + slot / 2, {
        count: juice.sparkles,
        colors: [ramp.base, ramp.light, 'W'],
        size: this.particleSize(),
        speed: [px(60, this.k), px(60 + 4 * juice.sparkles, this.k)],
        lifespanMs: 500 + 10 * juice.sparkles,
      });
      flash(this.cameras.main, juice.flashMs, RARITY_COLORS[rarity]);
      shake(this.cameras.main, juice.shakeMs, juice.shakeIntensity);
      // The beach behind the overlay shakes too, so the whole world reacts.
      shake(
        this.scene.get(SceneKey.Run).cameras.main,
        juice.shakeMs,
        juice.shakeIntensity,
      );
      if (juice.banner) this.showBanner(juice.banner);
      this.time.delayedCall(juice.resultMs, () => this.close());
    });
  }

  /**
   * The rarity banner scales in with an overshoot, then rests at exactly 1x
   * so its pixels stay crisp, with a second sparkle burst as it lands.
   */
  private showBanner(text: string): void {
    this.banner.setText(text).setVisible(true).setScale(0);
    const ramp = RARITY_RAMP[this.digData.item.rarity];
    this.tweens.add({
      targets: this.banner,
      scale: 1,
      duration: 400,
      ease: 'Back.Out',
      onComplete: () =>
        burst(this, this.banner.x, this.banner.y, {
          count: Math.round(this.banner.width / 8),
          colors: [ramp.light, 'W'],
          size: this.particleSize(),
          speed: [px(20, this.k), px(120, this.k)],
          lifespanMs: 700,
        }),
    });
  }

  /** Puts the found item's icon just left of the (centred) message. */
  private placeFound(): void {
    const gap = this.size.foundGap;
    const slot = ITEM_SLOT_SIZE * this.found.scale;
    this.found.setPosition(
      Math.round(this.message.x - this.message.width / 2 - gap - slot),
      // Centred on the message line, clear of the bar's cursor above.
      Math.round(this.message.y + this.message.height / 2 - slot / 2),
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
