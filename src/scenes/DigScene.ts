import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { CRACKS, MYSTERY_KEY, MYSTERY_MAP } from '../art/digArt';
import type { PaletteKey } from '../art/palette';
import {
  bevelFrame,
  FRAME_BORDER,
  HIDDEN_RAMP,
  RARITY_RAMP,
  type FrameRamp,
} from '../art/rarityFrames';
import {
  DIG_PRESS_HIDDEN,
  DIG_PRESS_JUICE,
  type DigPressJuice,
} from '../data/juice';
import { REVEAL_SOUNDS } from '../data/sounds';
import { t, type PlainKey } from '../i18n';
import type { Rarity } from '../types/items';
import {
  abandon,
  advance,
  createDig,
  currentStep,
  digResult,
  digTools,
  MISSES_TO_BREAK,
  press,
  tierCue,
  type Dig,
  type StepOutcome,
  type TierCue,
} from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { findJuice, strikeJuice } from '../systems/juice';
import type { HintFacts } from '../systems/onboarding';
import { createRng, type Rng } from '../systems/rng';
import { getModifiers } from '../systems/upgrades';
import type { Button } from '../ui/Button';
import { makeSceneClickable } from '../ui/clickable';
import { paletteColor as color, RARITY_COLORS } from '../ui/colors';
import { sceneBand } from '../ui/hud';
import {
  frameKey,
  ITEM_SLOT_SIZE,
  ItemSlot,
  itemSlotScale,
} from '../ui/itemArt';
import { createMenuButton } from '../ui/menuStyle';
import { bodyFontFor, PIXEL_FONT } from '../ui/pixelFont';
import { usingTouch } from '../ui/touch';
import { generatePixelTexture, uiArtScale } from '../ui/uiKit';
import { burst, flash, shake } from './effects';
import { fontSize, placeBeside, px, sceneFit } from './layout';
import { onLayout } from './resize';
import { SceneKey, type DigData } from './sceneKeys';

/**
 * The dial, in 960x540 design pixels (multiplied by the UI scale k). From
 * the outside in: the step ring (one piece per step), a thin copper rim,
 * the dark track with the gold target arc, and the item in the middle. The
 * needle sweeps over the track.
 */
const DIAL_RADIUS = 74;
const STEP_RADIUS = 70;
/** The Give up button under the dial, with touch (M3). */
const GIVE_UP = { width: 80, height: 22, gap: 8 };
const STEP_WIDTH = 5;
/** Gap between two step pieces, in degrees. */
const STEP_GAP_DEG = 6;
const RIM_RADIUS = 63;
const RIM_WIDTH = 2;
const TRACK_RADIUS = 52;
const TRACK_WIDTH = 14;
/** The ink outline around the track. */
const TRACK_EDGE = 3;
const NEEDLE_IN = 40;
const NEEDLE_OUT = 66;
const NEEDLE_WIDTH = 4;
/** Room kept between the dial and the player or the HUD bands. */
const CLEAR_GAP = 12;
/**
 * How long "Broken!" shows before the dig closes. A find's time depends on
 * its rarity (FIND_JUICE in data/juice.ts).
 */
const BROKEN_MS = 1200;
/** The tutorial's first dig (R2) turns this much slower until the first hit. */
const TUTORIAL_DIG_SPEED = 0.5;
/** A hit lights the target white, a miss turns the track red, this long. */
const FLASH_MS = 140;
/** A popped word ("Nice!") stays, then fades over the rest of POP_MS. */
const POP_HOLD_MS = 250;
const POP_MS = 700;
/** The big word for a rare or better find; the key is translated when shown. */
const BANNER_KEYS: Partial<Record<Rarity, PlainKey>> = {
  rare: 'dig.banner.rare',
  epic: 'dig.banner.epic',
  legendary: 'dig.banner.legendary',
};
/** How long the found item takes to rise out of the hole. */
const RISE_MS = 500;

/** The frame round the buried item while its tier is hidden (P13). */
const HIDDEN_FRAME_KEY = 'frame-hidden';
/**
 * Trained Eye 1's ribbon (P13): sand-and-copper shades that match no tier,
 * so "ORDINARY" and "VALUABLE" don't read as a rarity colour.
 */
const HINT_RAMP: Record<'ordinary' | 'valuable', FrameRamp> = {
  ordinary: { dark: 'b', base: 't', light: 's' },
  valuable: { dark: 'r', base: 'c', light: 'u' },
};

/** The tier's name above the dial (DIGTIER): padding around its text. */
const BANNER_PAD_X = 8;
const BANNER_PAD_Y = 4;
/** Space between the name and the dial. */
const BANNER_GAP = 4;

const TAU = Math.PI * 2;
/** The angle of cursor position `at` (0–1): 0 and 1 are both at the top. */
const angleOf = (at: number) => -Math.PI / 2 + at * TAU;

/** A short flash after a press, see FLASH_MS. */
type Flash =
  { kind: 'hit'; start: number; width: number } | { kind: 'miss' } | null;

/**
 * The dig minigame overlay (C4, art and layout A12), launched by RunScene on
 * top of itself: a round dial beside the player. The needle goes round and
 * round the track, always clockwise (the rules in systems/dig.ts). Press
 * while the needle is on the gold arc.
 * Each miss cracks the item in the middle; there is no permanent text, only
 * a word that pops up and fades. The run's clock keeps ticking (the HUD
 * shows it), and the player's dig animation stays in view.
 */
export class DigScene extends Phaser.Scene {
  private digData!: DigData;
  private dig!: Dig;
  private rng!: Rng;
  private outcomes: (StepOutcome | null)[] = [];
  private flash: Flash = null;
  /** True once the dig has ended (showing the result) or is closing. */
  private done = false;
  /**
   * When the dig opened (performance.now() time). Presses from before it,
   * like the Space that opened the dig, are ignored.
   */
  private openedAt = 0;
  private k = 1;
  /** Game pixels per art pixel: outlines are whole art pixels. */
  private a = 1;
  /** The dial's resting centre; a miss shakes it around this. */
  private centre = { x: 0, y: 0 };
  /** Touch has no Esc, so a button gives up the dig (M3); null with keys. */
  private giveUp: Button | null = null;

  /** Everything on the dial moves together (a miss shakes it). */
  private dial!: Phaser.GameObjects.Container;
  private rings!: Phaser.GameObjects.Graphics;
  private needle!: Phaser.GameObjects.Graphics;
  /** The unknown item: the frame, the "?" and the cracks. */
  private slot!: Phaser.GameObjects.Container;
  private warn!: Phaser.GameObjects.Graphics;
  private cracks!: Phaser.GameObjects.Graphics;
  private glow!: Phaser.GameObjects.Graphics;
  private found!: ItemSlot;
  private word!: Phaser.GameObjects.BitmapText;
  /** Where popped words start: just above the tier's name. */
  private wordY = 0;
  /**
   * The item's tier, named in its colour above the dial (DIGTIER), when
   * Trained Eye shows it (P13); empty and 0 tall when it doesn't.
   */
  private banner!: Phaser.GameObjects.Container;
  /** How much of the tier this dig shows (P13, Trained Eye). */
  private cue: TierCue = { kind: 'none' };

  constructor() {
    super(SceneKey.Dig);
  }

  /** Phaser reuses this object for every dig, so reset everything here. */
  init(data: DigData): void {
    this.digData = data;
    const seed = Date.now() >>> 0;
    console.info(`[dig] seed ${seed}`);
    this.rng = createRng(seed);
    this.cue = tierCue(
      getModifiers(gameStore.get()).tierReveal,
      data.item.rarity,
    );
    this.dig = createDig(
      data.item.digSteps,
      digTools(gameStore.get(), data.groundHardness),
      this.rng,
      data.minCondition,
    );
    this.outcomes = this.dig.steps.map(() => null);
    this.flash = null;
    this.done = false;
    this.openedAt = performance.now();
  }

  create(): void {
    generatePixelTexture(this, MYSTERY_KEY, MYSTERY_MAP);
    generatePixelTexture(this, HIDDEN_FRAME_KEY, bevelFrame(HIDDEN_RAMP));
    const k = this.digScale();
    this.k = k;
    this.a = uiArtScale(k);

    this.rings = this.add.graphics();
    this.needle = this.add.graphics();
    this.drawNeedle();
    this.createSlot();
    this.glow = this.add.graphics().setVisible(false);
    this.found = new ItemSlot(this, 0, 0).setScale(itemSlotScale(k));
    this.dial = this.add.container(0, 0, [
      this.rings,
      this.glow,
      this.slot,
      this.found,
      this.needle,
    ]);
    this.word = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', fontSize(16, k))
      .setOrigin(0.5, 1)
      .setAlpha(0);
    this.banner = this.createBanner();
    this.giveUp = usingTouch()
      ? createMenuButton(this, 0, 0, k, {
          label: t('dig.giveUp'),
          look: 'paper',
          width: GIVE_UP.width,
          height: GIVE_UP.height,
          cap: 10,
          onClick: () => this.abandon(),
        })
      : null;
    const below = this.giveUp ? px(GIVE_UP.gap + GIVE_UP.height, k) : 0;

    // Beside the player (right if it fits, else left, else above or below),
    // between the run's HUD bands.
    onLayout(this, (width, height) => {
      const size = 2 * px(DIAL_RADIUS, k);
      // The tier's name sits on top of the dial; both fit beside the player.
      const above =
        this.banner.height > 0 ? this.banner.height + px(BANNER_GAP, k) : 0;
      const boxWidth = Math.max(size, this.banner.width);
      const area = {
        left: CLEAR_GAP,
        top: sceneBand(this).height + CLEAR_GAP,
        right: width - CLEAR_GAP,
        bottom: height - sceneBand(this).bottom - CLEAR_GAP,
      };
      const box = placeBeside(
        boxWidth,
        above + size + below,
        this.digData.playerOnScreen(),
        area,
        px(CLEAR_GAP, k),
      );
      this.centre = {
        x: Math.round(box.x + boxWidth / 2),
        y: Math.round(box.y + above + size / 2),
      };
      this.tweens.killTweensOf(this.dial);
      this.dial.setPosition(this.centre.x, this.centre.y);
      this.banner.setPosition(
        Math.round(this.centre.x - this.banner.width / 2),
        box.y,
      );
      this.wordY = box.y - px(2, k);
      this.word.setPosition(this.centre.x, this.wordY);
      this.giveUp?.setPosition(
        this.centre.x,
        this.centre.y + size / 2 + below - px(GIVE_UP.height / 2, k),
      );
    });

    this.drawRings();
    this.drawCracks();
    this.placeNeedle();
    this.createControls();
  }

  /**
   * The dig's UI scale. On a phone (M4) the phone layout's scale would make
   * the dial, its ribbon and Give up taller than the room between the top
   * band and the bottom, so it shrinks just enough to fit. Still about
   * twice the size it was on a phone before.
   */
  private digScale(): number {
    const fit = sceneFit(this);
    if (!fit.compact) return fit.k;
    const band = sceneBand(this);
    const room = this.scale.height - band.height - band.bottom - 2 * CLEAR_GAP;
    const tall =
      2 * DIAL_RADIUS +
      // The ribbon, when shown: 10 px capitals and its padding, then its gap.
      (this.cue.kind === 'none' ? 0 : 10 + 2 * BANNER_PAD_Y + BANNER_GAP) +
      (usingTouch() ? GIVE_UP.gap + GIVE_UP.height : 0);
    return Math.max(1, Math.min(fit.k, room / tall));
  }

  /**
   * The tier's name (COMMON … LEGENDARY) on a ribbon in its colour, in dark
   * ink: every tier colour is light enough to read it. The owner wanted only
   * this as the tier cue: no coloured ring or glow on the dial.
   * Since P13 the tier is hidden: no ribbon at all without Trained Eye,
   * ORDINARY or VALUABLE with level 1, the tier's name with level 2.
   */
  private createBanner(): Phaser.GameObjects.Container {
    const { k, a } = this;
    const cue = this.cue;
    if (cue.kind === 'none') return this.add.container(0, 0).setSize(0, 0);
    const hint = cue.kind === 'hint' && cue.valuable ? 'valuable' : 'ordinary';
    const ramp =
      cue.kind === 'exact' ? RARITY_RAMP[cue.rarity] : HINT_RAMP[hint];
    const label =
      cue.kind === 'exact'
        ? t(`dig.tier.${cue.rarity}`)
        : t(`dig.cue.${hint}`);
    // Body-text size (10 px at 960x540, 14 px at 1440x778), not a heading.
    const font = bodyFontFor(px(10, k));
    const text = this.add
      .bitmapText(0, 0, font.font, label, font.size)
      .setTint(color('o'));
    const padX = px(BANNER_PAD_X, k);
    const padY = px(BANNER_PAD_Y, k);
    const width = Math.ceil(text.width) + 2 * padX;
    const height = font.height + 2 * padY;
    text.setPosition(padX, padY);
    const back = this.add
      .graphics()
      .fillStyle(color('o'))
      .fillRect(0, 0, width, height)
      .fillStyle(color(ramp.base))
      .fillRect(a, a, width - 2 * a, height - 2 * a)
      .fillStyle(color(ramp.light))
      .fillRect(a, a, width - 2 * a, a)
      .fillStyle(color(ramp.dark))
      .fillRect(a, height - 2 * a, width - 2 * a, a);
    return this.add.container(0, 0, [back, text]).setSize(width, height);
  }

  /** For the tutorial's hints (R2). */
  hintFacts(): HintFacts {
    return {
      screen: 'Dig',
      hits: this.hits,
      misses: this.dig.misses,
    };
  }

  /** For the tutorial (R2): the gold zone's middle, and the way to it from outside. */
  hintTarget(): { x: number; y: number; way: { x: number; y: number } } | null {
    const step = currentStep(this.dig);
    if (!step) return null;
    const angle = angleOf(this.dig.targetStart + step.targetWidth / 2);
    const out = { x: Math.cos(angle), y: Math.sin(angle) };
    const radius = px(DIAL_RADIUS, this.k);
    return {
      x: this.centre.x + out.x * radius,
      y: this.centre.y + out.y * radius,
      way: { x: -out.x, y: -out.y },
    };
  }

  private get hits(): number {
    return this.outcomes.filter((outcome) => outcome === 'hit').length;
  }

  update(_time: number, delta: number): void {
    if (this.done) return;
    // The needle never stops; only a press ends a step.
    const slow = this.digData.slowStart && this.hits === 0;
    advance(this.dig, slow ? delta * TUTORIAL_DIG_SPEED : delta);
    this.placeNeedle();
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('DigScene needs a keyboard');
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      // Holding Space doesn't count: one press per key press.
      if (!event.repeat) this.press(event.timeStamp);
    });
    keyboard.on('keydown-ESC', () => this.abandon());
    makeSceneClickable(this, () => !this.done);
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (
        pointer: Phaser.Input.Pointer,
        over: Phaser.GameObjects.GameObject[],
      ) => {
        // A tap on Give up isn't a dig press.
        if (this.giveUp && over.includes(this.giveUp)) return;
        this.press(pointer.event?.timeStamp ?? performance.now());
      },
    );
  }

  /** Gives up the dig: the item stays in the ground. */
  private abandon(): void {
    if (this.done) return;
    abandon(this.dig);
    this.close();
  }

  /**
   * Space or click. `at` is when the key or button went down; anything from
   * before the dig opened (the Space that started it) is ignored.
   */
  private press(at: number): void {
    if (this.done || at < this.openedAt) return;
    const step = currentStep(this.dig);
    if (!step) return;
    const target = { start: this.dig.targetStart, width: step.targetWidth };
    const index = this.dig.current;
    const outcome = press(this.dig, this.rng);
    if (outcome) this.showOutcome(index, outcome, target);
  }

  /** Shows how step `index` ended. The next step is already running. */
  private showOutcome(
    index: number,
    outcome: StepOutcome,
    target: { start: number; width: number },
  ): void {
    this.outcomes[index] = outcome;

    // The last step's sound is the result (reveal or break), not hit/miss.
    const last = this.dig.status !== 'digging';
    if (outcome === 'hit') {
      if (!last) playSfx('digHit');
      this.showFlash({ kind: 'hit', ...target });
      this.pop(t('dig.nice'), 'y');
      this.puffSand();
    } else {
      if (!last) playSfx('digMiss');
      this.showFlash({ kind: 'miss' });
      this.pop(t('dig.crack'), 'k');
      this.drawCracks();
      if (!gameStore.get().settings.reduceMotion) this.shake();
    }

    // Every press strikes: a heavy thud and a shake, harder for rarer items
    // and harder with each press (DIGTIER, strikeJuice). The result (reveal
    // or break) brings its own shake.
    const strike = strikeJuice(
      this.pressJuice(),
      index,
      this.dig.steps.length,
      gameStore.get().settings.reduceMotion,
    );
    playSfx('digStrike', strike.volume, strike.detune);
    if (!last) {
      shake(this.cameras.main, strike.shakeMs, strike.shakeIntensity);
      shake(
        this.scene.get(SceneKey.Run).cameras.main,
        strike.shakeMs,
        strike.shakeIntensity,
      );
    }
    if (last) this.showResult();
  }

  /** Lights the dial for FLASH_MS after a press. */
  private showFlash(flash: Flash): void {
    this.flash = flash;
    this.drawRings();
    this.time.delayedCall(FLASH_MS, () => {
      if (this.flash !== flash) return;
      this.flash = null;
      this.drawRings();
    });
  }

  /** An arc on the dial, stroked `width` wide along `radius`. */
  private arc(
    radius: number,
    width: number,
    key: PaletteKey,
    from: number,
    to: number,
  ): void {
    this.rings
      .lineStyle(width, color(key))
      .beginPath()
      .arc(0, 0, radius, from, to, false)
      .strokePath();
  }

  /** Redraws the step ring, the rim, the track and the target arc. */
  private drawRings(): void {
    const { k, a } = this;
    this.rings.clear();

    // One piece per step: gold when hit, red when missed, lighter for the
    // step being played.
    const steps = this.dig.steps.length;
    const gap = (STEP_GAP_DEG / 360) * TAU;
    const piece = TAU / steps;
    const stepRadius = px(STEP_RADIUS, k);
    const stepWidth = px(STEP_WIDTH, k);
    this.outcomes.forEach((outcome, i) => {
      const playing = i === this.dig.current && this.dig.status === 'digging';
      const key: PaletteKey =
        outcome === 'hit'
          ? 'Y'
          : outcome === 'miss'
            ? 'E'
            : playing
              ? '4'
              : '2';
      const from = angleOf(0) + i * piece + gap / 2;
      const to = from + piece - gap;
      this.arc(stepRadius, stepWidth + 2 * a, 'o', from, to);
      this.arc(stepRadius, stepWidth, key, from, to);
    });

    this.rings
      .lineStyle(px(RIM_WIDTH, k), color('b'))
      .strokeCircle(0, 0, px(RIM_RADIUS, k));

    const trackRadius = px(TRACK_RADIUS, k);
    const trackWidth = px(TRACK_WIDTH, k);
    const edge = px(TRACK_EDGE, k);
    this.rings
      .lineStyle(trackWidth + 2 * edge, color('o'))
      .strokeCircle(0, 0, trackRadius)
      .lineStyle(trackWidth, color(this.flash?.kind === 'miss' ? 'R' : '1'))
      .strokeCircle(0, 0, trackRadius);

    // The target: gold, lit on its outer edge and shaded on its inner one.
    const step = currentStep(this.dig);
    if (step) {
      const from = angleOf(this.dig.targetStart);
      const to = angleOf(this.dig.targetStart + step.targetWidth);
      const band = 2 * a;
      const shift = (trackWidth - band) / 2;
      this.arc(trackRadius, trackWidth, 'Y', from, to);
      this.arc(trackRadius + shift, band, 'y', from, to);
      this.arc(trackRadius - shift, band, 'O', from, to);
    }
    // A hit lights the target that was just struck.
    if (this.flash?.kind === 'hit') {
      const { start, width } = this.flash;
      const from = angleOf(start);
      this.arc(trackRadius, trackWidth, 'W', from, angleOf(start + width));
    }
  }

  /** The needle points up from the centre; placeNeedle() turns it. */
  private drawNeedle(): void {
    const { k, a } = this;
    const w = px(NEEDLE_WIDTH, k);
    const top = -px(NEEDLE_OUT, k);
    const h = px(NEEDLE_OUT - NEEDLE_IN, k);
    this.needle
      .fillStyle(color('o'))
      .fillRect(-w / 2 - a, top - a, w + 2 * a, h + 2 * a)
      .fillStyle(color('s'))
      .fillRect(-w / 2, top, w, h);
  }

  private placeNeedle(): void {
    this.needle.setRotation(this.dig.cursor * TAU);
  }

  /**
   * How hard presses land: by rarity when Trained Eye 2 names the tier,
   * otherwise the same for every find, or the shake would give it away (P13).
   */
  private pressJuice(): DigPressJuice {
    return this.cue.kind === 'exact'
      ? DIG_PRESS_JUICE[this.cue.rarity]
      : DIG_PRESS_HIDDEN;
  }

  /**
   * The unknown item, centred on the dial: in its rarity frame when Trained
   * Eye 2 names the tier, in a plain sand frame otherwise (P13).
   */
  private createSlot(): void {
    const s = itemSlotScale(this.k);
    const size = ITEM_SLOT_SIZE * s;
    const back = this.add
      .rectangle(s, s, size - 2 * s, size - 2 * s, color('1'))
      .setOrigin(0);
    const frame = this.add
      .image(
        0,
        0,
        this.cue.kind === 'exact'
          ? frameKey(this.cue.rarity)
          : HIDDEN_FRAME_KEY,
      )
      .setOrigin(0)
      .setScale(s);
    const mystery = this.add
      .image(size / 2, size / 2, MYSTERY_KEY)
      .setScale(2 * s);
    this.cracks = this.add.graphics();
    this.warn = this.add.graphics();
    this.slot = this.add.container(-size / 2, -size / 2, [
      back,
      mystery,
      this.cracks,
      frame,
      this.warn,
    ]);
  }

  /**
   * One crack per miss so far, and an orange frame when one more miss
   * would break the item.
   */
  private drawCracks(): void {
    const s = itemSlotScale(this.k);
    this.cracks.clear();
    for (const crack of CRACKS.slice(0, this.dig.misses)) {
      for (const [x, y] of crack) {
        const cx = (FRAME_BORDER + x) * s;
        const cy = (FRAME_BORDER + y) * s;
        this.cracks
          .fillStyle(color('o'))
          .fillRect(cx + s, cy, s, s)
          .fillStyle(color('s'))
          .fillRect(cx, cy, s, s);
      }
    }
    this.warn.clear();
    if (this.dig.misses === MISSES_TO_BREAK - 1 && this.dig.minCondition <= 0) {
      const size = ITEM_SLOT_SIZE * s;
      this.warn
        .lineStyle(FRAME_BORDER * s, color('O'))
        .strokeRect(s, s, size - 2 * s, size - 2 * s);
    }
  }

  /** A word pops up above the dial and fades. Reduce motion: it only fades. */
  private pop(text: string, key: PaletteKey): void {
    const y = this.wordY;
    this.tweens.killTweensOf(this.word);
    this.word.setText(text).setTint(color(key)).setAlpha(1).setY(y);
    const still = gameStore.get().settings.reduceMotion;
    this.tweens.add({
      targets: this.word,
      y: still ? y : y - px(10, this.k),
      duration: POP_MS,
      ease: 'Quad.easeOut',
      onUpdate: () => this.word.setY(Math.round(this.word.y)),
    });
    this.tweens.add({
      targets: this.word,
      alpha: 0,
      delay: POP_HOLD_MS,
      duration: POP_MS - POP_HOLD_MS,
    });
  }

  /** A miss (or a break) jolts the dial sideways a few pixels. */
  private shake(): void {
    this.tweens.killTweensOf(this.dial);
    this.dial.setX(this.centre.x);
    this.tweens.add({
      targets: this.dial,
      x: this.centre.x + 2 * this.a,
      duration: 35,
      yoyo: true,
      repeat: 2,
      onComplete: () => this.dial.setX(this.centre.x),
    });
  }

  /** A pixel in this dig's UI scale, at least 2 so particles read as dirt. */
  private particleSize(): number {
    return Math.max(2, Math.round(2 * this.k));
  }

  /** Each hit throws a little sand up from the needle's tip (A10). */
  private puffSand(): void {
    const angle = angleOf(this.dig.cursor);
    const r = px(TRACK_RADIUS, this.k);
    burst(
      this,
      this.centre.x + Math.cos(angle) * r,
      this.centre.y + Math.sin(angle) * r,
      {
        count: this.pressJuice().dirt,
        colors: ['t', 'b', 's', 'd'],
        size: this.particleSize(),
        speed: [px(80, this.k), px(200, this.k)],
        angle: [200, 340],
        gravity: px(600, this.k),
        lifespanMs: 500,
      },
    );
  }

  /**
   * "Broken!": the item's frame splits in two. A find: the item rises out
   * of the middle of the dial in its rarity frame, glowing, while the player
   * holds up the find, and it celebrates by rarity (A10, data/juice.ts):
   * sparkles in its colour, and from rare up a banner word, shake and flash.
   * Epic and legendary first freeze for a beat ("hit-stop").
   */
  private showResult(): void {
    this.done = true;
    this.needle.setVisible(false);
    this.drawRings();
    const reduceMotion = gameStore.get().settings.reduceMotion;
    if (this.dig.status === 'broken') {
      playSfx('itemBreak');
      this.pop(t('dig.broken'), 'E');
      this.breakSlot(reduceMotion);
      if (!reduceMotion) this.shake();
      burst(this, this.centre.x, this.centre.y, {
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
    const juice = findJuice(rarity, reduceMotion);
    // Hit-stop: everything holds still, then the reveal.
    this.time.delayedCall(juice.freezeMs, () => {
      playSfx(REVEAL_SOUNDS[rarity]);
      this.pop(
        juice.banner ? t(BANNER_KEYS[rarity] ?? 'dig.gotIt') : t('dig.gotIt'),
        RARITY_RAMP[rarity].light,
      );
      this.reveal(reduceMotion);
      this.digData.onReveal();
      const ramp = RARITY_RAMP[rarity];
      burst(this, this.centre.x, this.centre.y, {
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
      this.time.delayedCall(juice.resultMs, () => this.close());
    });
  }

  private reveal(reduceMotion: boolean): void {
    const s = itemSlotScale(this.k);
    const size = ITEM_SLOT_SIZE * s;
    const ramp = RARITY_RAMP[this.digData.item.rarity];
    this.slot.setVisible(false);
    this.glow
      .clear()
      .fillStyle(color(ramp.base), 0.35)
      .fillCircle(0, 0, size * 0.7)
      .fillStyle(color(ramp.light), 0.35)
      .fillCircle(0, 0, size * 0.55)
      .setVisible(true);
    this.found.setItem(this.digData.item).setPosition(-size / 2, -size / 2);
    if (reduceMotion) return;
    this.glow.setAlpha(0);
    this.found.setY(-size / 2 + px(16, this.k)).setAlpha(0);
    this.tweens.add({
      targets: this.found,
      y: -size / 2,
      alpha: 1,
      duration: RISE_MS,
      ease: 'Back.easeOut',
      onUpdate: () => this.found.setY(Math.round(this.found.y)),
    });
    this.tweens.add({ targets: this.glow, alpha: 1, duration: RISE_MS });
  }

  /** The item's frame splits into a left and a right half that tip apart. */
  private breakSlot(reduceMotion: boolean): void {
    const s = itemSlotScale(this.k);
    const size = ITEM_SLOT_SIZE * s;
    const half = ITEM_SLOT_SIZE / 2;
    this.slot.setVisible(false);
    const turn = 0.17;
    for (const side of [0, 1]) {
      const back = this.add
        .rectangle(side ? 0 : s, s, half * s - s, size - 2 * s, color('1'))
        .setOrigin(0);
      const frame = this.add
        .image(-side * half * s, 0, frameKey(this.digData.item.rarity))
        .setOrigin(0)
        .setScale(s)
        .setCrop(side * half, 0, half, ITEM_SLOT_SIZE);
      const piece = this.add.container(-size / 2 + side * half * s, -size / 2, [
        back,
        frame,
      ]);
      this.dial.add(piece);
      const dir = side ? 1 : -1;
      const x = piece.x + dir * 3 * this.a;
      if (reduceMotion) {
        piece.setX(x).setRotation(dir * turn);
        continue;
      }
      this.tweens.add({
        targets: piece,
        x,
        rotation: dir * turn,
        duration: 220,
        ease: 'Quad.easeOut',
      });
    }
  }

  /** Hands the result to the run and removes the overlay. */
  private close(): void {
    this.done = true;
    const result = digResult(this.dig);
    this.scene.stop();
    this.digData.onDone(result);
  }
}
