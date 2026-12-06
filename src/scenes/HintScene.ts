import Phaser from 'phaser';
import { t } from '../i18n';
import { CUSTOMER_LESSON, type HintDef } from '../data/hints';
import { customerLesson, hintText } from '../i18n/content';
import { CUSTOMER_TYPE_IDS } from '../systems/customers';
import { gameStore } from '../systems/gameStore';
import {
  currentHint,
  finishedHints,
  firstDayTasks,
  hintsThisVisit,
  lessonOf,
  lessonPlace,
  markSeen,
  type HintFacts,
} from '../systems/onboarding';
import { RARITIES } from '../types/items';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import {
  ARROW_HEIGHT,
  drawArrow,
  drawHand,
  drawKey,
  drawSpotlight,
  drawTick,
  drawWay,
} from '../ui/hintArt';
import { HUD_MARGIN, sceneBand } from '../ui/hud';
import {
  createMenuButton,
  drawDashes,
  drawTicket,
  type MenuButtonLook,
  PAPER,
} from '../ui/menuStyle';
import { fillRing } from '../ui/Panel';
import { bodyFontFor } from '../ui/pixelFont';
import { usingTouch } from '../ui/touch';
import { placeBeside, px, safeArea, uiScale, type Edges } from './layout';
import { createPortrait, portraitSize } from './customerPortrait';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { digButtonPlace, stickSizes } from './touchControls';

/** What a scene offers the tutorial: facts about it, and places to point at. */
interface HintSource extends Phaser.Scene {
  hintFacts?(): HintFacts | null;
  hintAnchor?(name: string): Edges | null;
  /** The run's signal, and the way to the first find. */
  hintGuide?(): { strength: number; way: { x: number; y: number } | null };
  /** The dig's gold zone, and the way to it from outside the dial. */
  hintTarget?(): {
    x: number;
    y: number;
    way: { x: number; y: number };
  } | null;
  /** Holds the shop's customers. */
  hintPause?(paused: boolean): void;
}

/** The screens with hints, the top one first (a dig is drawn over its run). */
const SCREENS = [
  SceneKey.Dig,
  SceneKey.Run,
  SceneKey.Book,
  SceneKey.Shop,
  SceneKey.Upgrades,
  SceneKey.Detectors,
  SceneKey.LocationSelect,
];

// Design pixels, scaled by k.
const TEXT_WIDTH = 300;
const NARROW_WIDTH = 204;
/** The customers' ticket: a portrait and a few lines each. */
const CUSTOMERS_WIDTH = 440;
const PAD = 18;
const GAP = 12;
const BUTTON = { width: 96, height: 36 };
const CHOICE = { width: 184, height: 40, textWidth: 380 };
/** Room kept above the player's head for the dig dial and "Dig here!". */
const DIAL_REACH = 70;
const TASKS = { width: 190, pad: 14, row: 20, header: 30 };
const DIM_ALPHA = 0.6;
/** One drag of the ghost hand. */
const DRAG_MS = 2_200;
/** The arrow goes up and down this often. */
const BOUNCE_MS = 900;
/** No closer to the find for this long: an arrow shows the way. */
const LOST_MS = 10_000;
/** "Closer!" on paper. */
const CLOSER = 0x2f7d3b;
/** How often the signal is compared, for "Closer!" and "Further". */
const TREND_MS = 250;

/**
 * The tutorial (R2), an overlay over the other scenes, on A15's paper
 * tickets. It asks the screen on top for its facts every frame and shows the
 * hint that fits (systems/onboarding.ts). Guided hints darken everything but
 * what to click. Being its own scene, a click on one of its buttons never
 * reaches the screen below, e.g. as a dig.
 */
export class HintScene extends Phaser.Scene {
  private k = 1;
  private hint: HintDef | null = null;
  private shownMs = 0;
  private bubble: Phaser.GameObjects.Container | null = null;
  private size = { width: 0, height: 0 };
  /** Spotlight, arrow, keys: drawn again every frame. */
  private art!: Phaser.GameObjects.Graphics;
  /** Catches clicks outside a guided hint's hole. */
  private blocker!: Phaser.GameObjects.Zone;
  /** Where clicks go through it. */
  private holes: Edges[] = [];
  /** A press that started in a hole goes through until it's released: a drag. */
  private dragging = false;
  /** The later lesson shown on this shop visit. */
  private lesson: string | null = null;
  /** The ticket's button, for Enter. */
  private primary: (() => void) | null = null;
  private keyLabels: Phaser.GameObjects.BitmapText[] = [];
  private keys: Phaser.Input.Keyboard.Key[][] = [];
  private tasks: Phaser.GameObjects.Container | null = null;
  private tasksShown = '';
  private signal = { best: 0, last: 0, nextMs: 0, lostMs: 0, text: '' };

  constructor() {
    super(SceneKey.Hint);
  }

  create(): void {
    this.hint = null;
    this.bubble = null;
    this.tasks = null;
    this.tasksShown = '';
    this.keyLabels = [];
    this.blocker = this.add.zone(0, 0, 1, 1).setOrigin(0);
    this.blocker.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, 1, 1),
      (_area: unknown, x: number, y: number) =>
        this.hint?.guided === true &&
        !this.dragging &&
        !this.holes.some(
          (h) => x >= h.left && x < h.right && y >= h.top && y < h.bottom,
        ),
    );
    this.dragging = false;
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (_pointer: unknown, objects: unknown[]) => {
        this.dragging = objects.length === 0;
      },
    );
    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      this.dragging = false;
    });
    // Guided steps keep the keyboard too: caught before any scene sees it.
    const onKey = (event: KeyboardEvent) => this.guardKey(event);
    window.addEventListener('keydown', onKey, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      window.removeEventListener('keydown', onKey, true),
    );
    this.art = this.add.graphics();
    const { keyboard } = this.input;
    const codes = Phaser.Input.Keyboard.KeyCodes;
    // Not captured, and only read: the run does the walking.
    this.keys = keyboard
      ? [
          [codes.W, codes.UP],
          [codes.A, codes.LEFT],
          [codes.S, codes.DOWN],
          [codes.D, codes.RIGHT],
        ].map((pair) => pair.map((code) => keyboard.addKey(code, false)))
      : [];
    // Built again at the new size on the next frame.
    onLayout(this, (width, height) => {
      this.k = uiScale(width, height);
      this.blocker.setSize(width, height);
      this.show(null);
      this.showTasks(null, false);
    });
  }

  update(time: number, delta: number): void {
    this.art.clear();
    const source = this.topScreen();
    const facts = source?.hintFacts?.() ?? null;
    if (!source || !facts) {
      source?.hintPause?.(false);
      this.show(null);
      this.showTasks(null, false);
      return;
    }
    const finished = finishedHints(gameStore.get(), facts);
    if (finished.length > 0) this.finish(finished);

    if (facts.screen === 'Run') this.lesson = null;
    const hint = currentHint(
      gameStore.get(),
      facts,
      hintsThisVisit(this.lesson),
    );
    if (hint !== this.hint) this.show(hint);
    if (hint?.later) this.lesson = lessonOf(hint);
    source.hintPause?.(hint?.pauses === true);
    const inShop = facts.screen === 'Shop';
    const tasks = facts.busy ? null : firstDayTasks(gameStore.get(), facts);
    this.showTasks(tasks, inShop);
    if (!hint) return;
    this.shownMs += delta;
    if (hint.autoMs !== undefined && this.shownMs >= hint.autoMs) {
      this.finish([hint.id]);
      return;
    }
    this.place(source, hint, time);
    if (hint.run) this.guideRun(source, hint.run, time, delta);
  }

  /** The running screen hints belong to, or null (changing, or something over it). */
  private topScreen(): HintSource | null {
    const covered = [SceneKey.Bag, SceneKey.Confirm].some((key) =>
      this.scene.isActive(key),
    );
    if (covered) return null;
    const key = SCREENS.find((k) => this.scene.isActive(k));
    if (!key) return null;
    const scene = this.scene.get(key) as HintSource;
    return scene.cameras.main?.fadeEffect.isRunning ? null : scene;
  }

  /** Where the player is drawn during a run, else null. */
  private playerOnScreen(): Edges | null {
    if (!this.scene.isActive(SceneKey.Run)) return null;
    const run = this.scene.get(SceneKey.Run) as HintSource;
    return run.hintAnchor?.('player') ?? null;
  }

  private finish(ids: readonly string[]): void {
    gameStore.update((state) => markSeen(state, ids));
  }

  /** Draws `hint`'s ticket (null: none). place() puts it somewhere. */
  private show(hint: HintDef | null): void {
    this.hint = hint;
    this.shownMs = 0;
    this.signal = { best: 0, last: 0, nextMs: 0, lostMs: 0, text: '' };
    this.bubble?.destroy();
    this.bubble = null;
    this.primary = null;
    this.keyLabels.forEach((label) => label.destroy());
    this.keyLabels = [];
    if (!hint) return;

    const p = (length: number) => px(length, this.k);
    const body = bodyFontFor(9 * this.k);
    const pad = p(PAD);
    const textWidth = hint.customers
      ? CUSTOMERS_WIDTH
      : hint.narrow
        ? NARROW_WIDTH
        : TEXT_WIDTH;
    const inner = p(hint.choice ? CHOICE.textWidth : textWidth);
    const label = (value: string, x: number, y: number, tint: number) =>
      this.add.bitmapText(x, y, body.font, value, body.size).setTint(tint);
    const text = label(hintText(hint), pad, pad, PAPER.value)
      .setMaxWidth(inner)
      .setLineSpacing(p(3));
    const ticket = this.add.graphics();
    const parts: Phaser.GameObjects.GameObject[] = [ticket, text];
    let y = pad + Math.ceil(text.height) + p(10);

    if (hint.rarities) {
      for (const rarity of RARITIES) {
        const name = t(`rarity.${rarity}`);
        const box = body.height;
        parts.push(label(name, pad + p(8) + box + p(8), y, PAPER.value));
        const swatch = this.add
          .rectangle(pad + p(8), y, box, box, RARITY_COLORS[rarity])
          .setOrigin(0)
          .setStrokeStyle(p(2), PAPER.border);
        parts.push(swatch);
        y += body.height + p(8);
      }
      y += p(4);
    }

    if (hint.customers) {
      const size = portraitSize(this.k);
      const x = pad + size + p(12);
      for (const type of CUSTOMER_TYPE_IDS) {
        const many = t(`customer.${type}`, { count: 2 });
        const name = many[0].toUpperCase() + many.slice(1);
        const about = label(
          customerLesson(type, CUSTOMER_LESSON[type]),
          x,
          y + body.height + p(8),
          PAPER.value,
        )
          .setMaxWidth(pad + inner - x)
          .setLineSpacing(p(3));
        parts.push(
          createPortrait(this, pad, y, type, this.k),
          label(name, x, y, PAPER.red),
          about,
        );
        const bottom = about.y + Math.ceil(about.height);
        y = Math.max(y + size, bottom) + p(12);
      }
    }

    const button = (
      value: string,
      look: MenuButtonLook,
      size: { width: number; height: number },
      centreX: number,
      onClick: () => void,
    ) => {
      const at = y + p(size.height / 2);
      const options = { ...size, label: value, look, cap: 10, edge: 4 };
      parts.push(
        createMenuButton(this, centreX, at, this.k, { ...options, onClick }),
      );
    };
    let height = y - p(10) + pad;
    if (hint.choice) {
      const half = p(CHOICE.width / 2);
      button(t('hint.choiceSkip'), 'paper', CHOICE, pad + half, () =>
        gameStore.update((state) => {
          state.onboarding.skipped = true;
        }),
      );
      this.primary = () => this.finish([hint.id]);
      button(
        t('hint.choiceShow'),
        'orange',
        CHOICE,
        pad + inner - half,
        this.primary,
      );
      height = y + p(CHOICE.height) + pad;
    } else if (hint.ok) {
      const place = lessonPlace(hint);
      const last = !place || place.index === place.count - 1;
      if (place) {
        const count = `${place.index + 1}/${place.count}`;
        const countY = y + p(BUTTON.height / 2) - Math.floor(body.height / 2);
        parts.push(label(count, pad, countY, PAPER.label));
      }
      button(
        last ? t('hint.gotIt') : t('hint.next'),
        'orange',
        BUTTON,
        pad + inner - p(BUTTON.width / 2),
        (this.primary = () => this.finish([hint.id])),
      );
      height = y + p(BUTTON.height) + pad;
    }

    this.size = { width: inner + 2 * pad, height };
    const { width } = this.size;
    drawTicket(ticket, 0, 0, width, height, this.k);
    this.bubble = this.add.container(0, 0, parts);
    // Off screen until place() runs, later this frame.
    this.bubble.setPosition(-2 * width, 0);
    if (hint.screen === 'Run') {
      // A click on the ticket isn't a dig. Elsewhere clicks and drags pass
      // through it, so it never blocks a shelf.
      this.bubble.addAt(
        this.add.zone(0, 0, width, height).setOrigin(0).setInteractive(),
        0,
      );
    }
  }

  private place(source: HintSource, hint: HintDef, time: number): void {
    if (!this.bubble) return;
    const { width, height } = this.scale;
    const gap = px(GAP, this.k);
    const u = this.unit;
    const anchor = hint.anchor
      ? (source.hintAnchor?.(hint.anchor) ?? null)
      : null;
    this.holes = [];
    if (hint.choice || hint.centre) {
      drawSpotlight(this.art, width, height, [], DIM_ALPHA);
      this.letPause(source);
      this.bubble.setPosition(
        Math.round((width - this.size.width) / 2),
        Math.round((height - this.size.height) / 2),
      );
      return;
    }
    if (!anchor) {
      // Top centre, or bottom centre (above the run's signal meter) if the
      // player, or the dig dial beside them, would be under it.
      const player = this.playerOnScreen();
      const top = sceneBand(this).height + gap;
      const reach = px(DIAL_REACH, this.k);
      const covers =
        player !== null && player.top - reach < top + this.size.height;
      this.bubble.setPosition(
        Math.round((width - this.size.width) / 2),
        covers
          ? Math.round(height - sceneBand(this).bottom - this.size.height - gap)
          : top,
      );
      return;
    }
    const around = (e: Edges) => ({
      left: Math.round(e.left) - 2 * u,
      top: Math.round(e.top) - 2 * u,
      right: Math.round(e.right) + 2 * u,
      bottom: Math.round(e.bottom) + 2 * u,
    });
    const hole = around(anchor);
    if (hint.guided) {
      this.holes.push(hole);
      for (const name of hint.also ?? []) {
        const more = source.hintAnchor?.(name);
        if (more) this.holes.push(around(more));
      }
      drawSpotlight(this.art, width, height, this.holes, DIM_ALPHA);
      // A run takes any click as a dig: its bright places are only to look at.
      if (hint.screen === 'Run') this.holes = [];
      this.letPause(source);
    }
    this.art.fillStyle(COLORS.gold);
    fillRing(
      this.art,
      hole.left - u,
      hole.top - u,
      hole.right - hole.left + 2 * u,
      hole.bottom - hole.top + 2 * u,
      u,
    );
    // The arrow: above what it points at, or below it near the top.
    const reach = (ARROW_HEIGHT + 12) * u;
    const below = hint.side === 'below' || hole.top < reach + gap;
    const tip = u * 3 + Math.round(this.bounce(time) * 4) * u;
    if (hint.drag) {
      this.dragHand(source, hint.drag, time);
    } else {
      drawArrow(
        this.art,
        Math.round((hole.left + hole.right) / 2),
        below ? hole.bottom + tip : hole.top - tip,
        below ? 'up' : 'down',
        u,
      );
    }
    const cover = hint.over ? source.hintAnchor?.(hint.over) : null;
    if (cover) {
      this.bubble.setPosition(
        Math.round(
          Phaser.Math.Clamp(
            (cover.left + cover.right - this.size.width) / 2,
            gap,
            width - gap - this.size.width,
          ),
        ),
        Math.round((cover.top + cover.bottom - this.size.height) / 2),
      );
      return;
    }
    const at = this.position(hint, hole, gap, reach, width, height);
    this.bubble.setPosition(at.x, at.y);
  }

  /** A hand dragging, over and over. */
  private dragHand(
    source: HintSource,
    drag: NonNullable<HintDef['drag']>,
    time: number,
  ): void {
    const from = source.hintAnchor?.(drag.from);
    const to = source.hintAnchor?.(drag.to);
    if (!from || !to || this.dragging) return;
    const middle = (e: Edges) => ({
      x: (e.left + e.right) / 2,
      y: (e.top + e.bottom) / 2,
    });
    const a = middle(from);
    const b = middle(to);
    const t = (time % DRAG_MS) / DRAG_MS;
    // Waits on the item, goes over, waits on the shelf.
    const along = Phaser.Math.Easing.Sine.InOut(
      Phaser.Math.Clamp((t - 0.2) / 0.55, 0, 1),
    );
    const u = this.unit;
    const x = a.x + (b.x - a.x) * along;
    const y = a.y + (b.y - a.y) * along;
    this.art.fillStyle(COLORS.gold);
    for (const e of [from, to]) {
      const w = e.right - e.left;
      fillRing(
        this.art,
        e.left - u,
        e.top - u,
        w + 2 * u,
        e.bottom - e.top + 2 * u,
        u,
      );
    }
    drawHand(this.art, x, y, 2 * u);
  }

  /** While guided only pausing and the ticket's button have keys. */
  private guardKey(event: KeyboardEvent): void {
    const { hint } = this;
    if (!hint?.guided || hint.keyboard || !this.scene.isActive()) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^(p|m|f\d+)$/i.test(event.key)) return;
    event.stopImmediatePropagation();
    if (event.key === 'Tab') event.preventDefault();
    if (event.key === 'Enter' && !event.repeat) this.primary?.();
  }

  /** The pause button stays in reach of the mouse. */
  private letPause(source: HintSource): void {
    const corner = sceneBand(this).height;
    const { width } = this.scale;
    this.holes.push(
      source.hintAnchor?.('pause') ?? {
        left: width - corner,
        top: 0,
        right: width,
        bottom: corner,
      },
    );
  }

  /** The size of the drawings' pixels. */
  private get unit(): number {
    return Math.max(2, px(2, this.k));
  }

  /** 0 to 1 and back; stays 0 with Reduce motion. */
  private bounce(time: number): number {
    if (gameStore.get().settings.reduceMotion) return 0;
    return (1 + Math.sin((time / BOUNCE_MS) * 2 * Math.PI)) / 2;
  }

  private position(
    hint: HintDef,
    anchor: Edges,
    gap: number,
    reach: number,
    width: number,
    height: number,
  ): { x: number; y: number } {
    if (!hint.side) {
      const area = {
        left: gap,
        top: sceneBand(this).height,
        right: width - gap,
        bottom: height - gap - px(8, this.k),
      };
      return placeBeside(
        this.size.width,
        this.size.height,
        anchor,
        area,
        2 * gap,
      );
    }
    const x = Phaser.Math.Clamp(
      (anchor.left + anchor.right - this.size.width) / 2,
      gap,
      width - gap - this.size.width,
    );
    const y =
      hint.side === 'above'
        ? anchor.top - reach - this.size.height
        : anchor.bottom + reach;
    return {
      x: Math.round(x),
      y: Math.round(Phaser.Math.Clamp(y, gap, height - gap - this.size.height)),
    };
  }

  /** What a run's hint draws next to the player or the signal meter. */
  private guideRun(
    source: HintSource,
    kind: NonNullable<HintDef['run']>,
    time: number,
    delta: number,
  ): void {
    if (kind === 'target') {
      const target = source.hintTarget?.();
      if (!target) return;
      const back = (30 + this.bounce(time) * 6) * (this.unit / 2);
      drawWay(
        this.art,
        target.x - target.way.x * 2 * back,
        target.y - target.way.y * 2 * back,
        target.way,
        this.unit,
      );
      return;
    }
    const player = this.playerOnScreen();
    if (!player) return;
    // Touch has no keys (M3): the stick and the Dig button instead.
    const touch = usingTouch();
    if (kind === 'keys' || kind === 'space') {
      this.keyLabels.forEach((label) => label.setVisible(!touch));
    }
    if (kind === 'keys') {
      if (touch) this.drawWalkStick(time);
      else this.drawWalkKeys(player);
    } else if (kind === 'space') {
      if (touch) this.drawDigTap(time);
      else this.drawSpace(player, time);
    } else {
      this.followSignal(source, player, delta);
    }
  }

  /** A key with its name; names are made once and then moved. */
  private key(
    index: number,
    name: string,
    x: number,
    y: number,
    width: number,
    size: number,
    down: boolean,
  ): void {
    const u = this.unit;
    drawKey(this.art, x, y, width, size, u, down);
    const font = bodyFontFor(9 * this.k);
    this.keyLabels[index] ??= this.add
      .bitmapText(0, 0, font.font, name, font.size)
      .setTint(PAPER.value);
    const label = this.keyLabels[index];
    label.setPosition(
      Math.round(x + (width - label.width) / 2),
      Math.round(y + (size - font.height) / 2) + (down ? u : 0),
    );
  }

  /** W over A S D, right of the player; held ones light up. */
  private drawWalkKeys(player: Edges): void {
    const size = px(26, this.k);
    const step = size + this.unit * 2;
    const x = player.right + px(18, this.k);
    const y = Math.min(
      player.top - size,
      this.scale.height - 2 * step - px(20, this.k),
    );
    const at: [string, number, number][] = [
      ['W', 1, 0],
      ['A', 0, 1],
      ['S', 1, 1],
      ['D', 2, 1],
    ];
    at.forEach(([name, column, row], i) => {
      const down = this.keys[i]?.some((key) => key.isDown) ?? false;
      const left = x + column * step;
      const top = y + row * (step + this.unit * 2);
      this.key(i, name, left, top, size, size, down);
    });
  }

  private drawSpace(player: Edges, time: number): void {
    const width = px(84, this.k);
    const size = px(24, this.k);
    const x = Math.round((player.left + player.right - width) / 2);
    const y = Math.min(
      player.bottom + px(12, this.k),
      this.scale.height - size - px(12, this.k),
    );
    const down = this.bounce(time) > 0.6;
    this.key(0, t('hint.space'), x, y, width, size, down);
  }

  /**
   * Touch (M3): a ghost stick on the left side, where a thumb starts it,
   * with a hand pushing its knob round.
   */
  private drawWalkStick(time: number): void {
    const { width, height } = this.scale;
    const sizes = stickSizes(this.scale.zoom);
    const x = Math.round(Math.max(width * 0.2, sizes.ring + px(24, this.k)));
    const y = Math.round(height * 0.7);
    const turn = gameStore.get().settings.reduceMotion
      ? 0
      : (time / (4 * BOUNCE_MS)) * 2 * Math.PI;
    const reach = sizes.ring * 0.6;
    const knobX = Math.round(x + Math.cos(turn) * reach);
    const knobY = Math.round(y + Math.sin(turn) * reach);
    const line = Math.max(2, Math.round(sizes.ring / 16));
    this.art
      .fillStyle(0x000000, 0.25)
      .fillCircle(x, y, sizes.ring)
      .lineStyle(line, COLORS.gold, 1)
      .strokeCircle(x, y, sizes.ring)
      .fillStyle(COLORS.text, 0.8)
      .fillCircle(knobX, knobY, sizes.knob);
    drawHand(this.art, knobX, knobY, 2 * this.unit);
  }

  /** Touch (M3): a gold ring round the Dig button and a hand tapping it. */
  private drawDigTap(time: number): void {
    const { width, height } = this.scale;
    const dig = digButtonPlace(width, height, this.scale.zoom);
    const u = this.unit;
    this.art
      .lineStyle(u, COLORS.gold, 1)
      .strokeCircle(dig.x, dig.y, dig.r + 2 * u);
    const lift = Math.round(this.bounce(time) * 3 * u);
    drawHand(this.art, dig.x, dig.y - lift, 2 * u);
  }

  /** Rings the meter, says closer or further, and helps whoever is lost. */
  private followSignal(source: HintSource, player: Edges, delta: number): void {
    const guide = source.hintGuide?.();
    const meter = source.hintAnchor?.('meter');
    if (!guide || !meter) return;
    const u = this.unit;
    const s = this.signal;
    s.lostMs += delta;
    s.nextMs -= delta;
    if (guide.strength > s.best + 0.02) {
      s.best = guide.strength;
      s.lostMs = 0;
    }
    if (s.nextMs <= 0) {
      const change = guide.strength - s.last;
      if (Math.abs(change) > 0.005) {
        s.text = change > 0 ? t('hint.closer') : t('hint.further');
      }
      s.last = guide.strength;
      s.nextMs = TREND_MS;
    }
    this.art.fillStyle(COLORS.gold);
    const pad = 4 * u;
    fillRing(
      this.art,
      meter.left - pad,
      meter.top - pad,
      meter.right - meter.left + 2 * pad,
      meter.bottom - meter.top + 2 * pad,
      u,
    );
    const font = bodyFontFor(10 * this.k);
    this.keyLabels[0] ??= this.add.bitmapText(0, 0, font.font, '', font.size);
    this.keyLabels[0].setVisible(s.text !== '');
    const label = this.keyLabels[0].setText(s.text);
    // Above the player's head, where the eyes are.
    label
      .setTint(s.text === t('hint.closer') ? CLOSER : PAPER.red)
      .setPosition(
        Math.round((player.left + player.right - label.width) / 2),
        player.top - font.height - px(16, this.k),
      );
    if (s.text) {
      const x = label.x - 4 * u;
      const y = label.y - 3 * u;
      const w = Math.ceil(label.width) + 8 * u;
      const h = font.height + 7 * u;
      this.art
        .fillStyle(PAPER.border)
        .fillRect(x - u, y - u, w + 2 * u, h + 2 * u);
      this.art.fillStyle(PAPER.face).fillRect(x, y, w, h);
    }
    if (s.lostMs < LOST_MS || !guide.way) return;
    const { x, y } = guide.way;
    const length = Math.hypot(x, y) || 1;
    const way = { x: x / length, y: y / length };
    const far = px(40, this.k);
    drawWay(
      this.art,
      (player.left + player.right) / 2 + way.x * far,
      (player.top + player.bottom) / 2 + way.y * far,
      way,
      u,
    );
  }

  /** The first day's list, in the corner (null: none). */
  private showTasks(
    tasks: readonly { text: string; done: boolean }[] | null,
    inShop: boolean,
  ): void {
    const shown = tasks ? JSON.stringify([tasks, inShop]) : '';
    if (shown === this.tasksShown) return;
    this.tasksShown = shown;
    this.tasks?.destroy();
    this.tasks = null;
    if (!tasks) return;
    const p = (length: number) => px(length, this.k);
    const font = bodyFontFor(8 * this.k);
    const g = this.add.graphics();
    const width = p(TASKS.width);
    const height = p(TASKS.header + TASKS.row * tasks.length + TASKS.pad + 4);
    const text = (value: string, x: number, y: number, tint: number) =>
      this.add.bitmapText(x, y, font.font, value, font.size).setTint(tint);
    const parts: Phaser.GameObjects.GameObject[] = [
      g,
      text(t('hint.firstDay'), p(TASKS.pad), p(12), PAPER.red),
    ];
    drawTicket(g, 0, 0, width, height, this.k);
    const dashes = width - 2 * p(TASKS.pad);
    drawDashes(g, p(TASKS.pad), p(TASKS.header - 2), dashes, p(6), p(2));
    const u = Math.max(1, Math.round(1.3 * this.k));
    const next = tasks.findIndex((task) => !task.done);
    tasks.forEach((task, i) => {
      const y = p(TASKS.header + 8 + i * TASKS.row);
      drawTick(g, p(TASKS.pad), y, u, task.done);
      const x = p(TASKS.pad) + 8 * u + p(8);
      const tint = i === next ? PAPER.value : PAPER.label;
      parts.push(
        text(task.text, x, y + Math.round(4 * u - font.height / 2), tint),
      );
    });
    // In the shop it hangs on the right, over the door; elsewhere top left.
    const { width: w, height: h } = this.scale;
    const safe = safeArea(w, h, this.k);
    this.tasks = this.add.container(
      inShop ? safe.x + safe.width - width - p(24) : HUD_MARGIN,
      inShop ? safe.y + p(62) : sceneBand(this).height + p(4),
      parts,
    );
  }
}
