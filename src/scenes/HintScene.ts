import Phaser from 'phaser';
import type { HintDef } from '../data/hints';
import { gameStore } from '../systems/gameStore';
import {
  currentHint,
  finishedHints,
  markSeen,
  type HintFacts,
} from '../systems/onboarding';
import { RARITIES } from '../types/items';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { HUD_BAND_HEIGHT, HUD_BOTTOM_HEIGHT } from '../ui/hud';
import { fillRing, Panel } from '../ui/Panel';
import { bodyFontFor } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import { placeBeside, px, uiScale, type Edges } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

/** What a scene offers the tutorial: facts about it, and places to point at. */
interface HintSource extends Phaser.Scene {
  hintFacts?(): HintFacts | null;
  hintAnchor?(name: string): Edges | null;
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
const TEXT_WIDTH = 270;
const PAD = 14;
const GAP = 10;
const BUTTON_HEIGHT = 22;
/** Room kept above the player's head for the dig dial and "Dig here!". */
const DIAL_REACH = 70;
/** The ring round what the hint points at blinks this often. */
const BLINK_MS = 500;

/**
 * The tutorial's hint bubbles (R2), an overlay over the other scenes. It asks
 * the screen on top for its facts every frame and shows the hint that fits
 * (systems/onboarding.ts). Being its own scene, a click on one of its buttons
 * never reaches the screen below, e.g. as a dig.
 */
export class HintScene extends Phaser.Scene {
  private k = 1;
  private hint: HintDef | null = null;
  private shownMs = 0;
  private bubble: Phaser.GameObjects.Container | null = null;
  private size = { width: 0, height: 0 };
  private ring!: Phaser.GameObjects.Graphics;

  constructor() {
    super(SceneKey.Hint);
  }

  create(): void {
    this.hint = null;
    this.bubble = null;
    this.ring = this.add.graphics();
    // Built again at the new size on the next frame.
    onLayout(this, () => {
      this.k = uiScale(this.scale.width, this.scale.height);
      this.show(null);
    });
  }

  update(time: number, delta: number): void {
    const source = this.topScreen();
    const facts = source?.hintFacts?.() ?? null;
    if (!source || !facts) {
      this.show(null);
      return;
    }
    const finished = finishedHints(gameStore.get(), facts);
    if (finished.length > 0) this.finish(finished);

    const hint = currentHint(gameStore.get(), facts);
    if (hint !== this.hint) this.show(hint);
    if (!hint) return;
    this.shownMs += delta;
    if (hint.autoMs !== undefined && this.shownMs >= hint.autoMs) {
      this.finish([hint.id]);
      return;
    }
    this.place(source, hint, time);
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

  /** Draws `hint`'s bubble (null: none). place() puts it somewhere. */
  private show(hint: HintDef | null): void {
    this.hint = hint;
    this.shownMs = 0;
    this.bubble?.destroy();
    this.bubble = null;
    this.ring.clear();
    if (!hint) return;

    const p = (length: number) => px(length, this.k);
    const body = bodyFontFor(7 * this.k);
    const pad = p(PAD);
    const inner = p(TEXT_WIDTH);
    const label = (value: string, x: number, y: number, tint: number) =>
      this.add.bitmapText(x, y, body.font, value, body.size).setTint(tint);
    const text = label(hint.text, pad, pad, COLORS.text)
      .setMaxWidth(inner)
      .setLineSpacing(p(2));
    const parts: Phaser.GameObjects.GameObject[] = [text];
    let y = pad + Math.ceil(text.height) + p(8);

    if (hint.rarities) {
      for (const rarity of RARITIES) {
        const name = rarity[0].toUpperCase() + rarity.slice(1);
        parts.push(label(name, pad + p(8), y, RARITY_COLORS[rarity]));
        y += body.height + p(6);
      }
      y += p(4);
    }

    const button = (value: string, primary: boolean, onClick: () => void) => {
      const b = new Button(this, 0, 0, {
        label: value,
        height: p(BUTTON_HEIGHT),
        k: this.k,
        font: body.font,
        fontSize: body.size,
        flat: {
          fill: primary ? SHOP_THEME.primary : SHOP_THEME.chip,
          text: primary ? SHOP_THEME.primaryText : SHOP_THEME.label,
          padX: p(8),
        },
        onClick,
      });
      parts.push(b);
      return b;
    };
    const buttonY = y + p(BUTTON_HEIGHT / 2);
    const skip = button('Skip tutorial', false, () =>
      gameStore.update((state) => {
        state.onboarding.skipped = true;
      }),
    );
    skip.setPosition(pad + Math.ceil(skip.width / 2), buttonY);
    if (hint.ok) {
      const ok = button('Got it', true, () => this.finish([hint.id]));
      ok.setPosition(pad + inner - Math.ceil(ok.width / 2), buttonY);
    }

    this.size = {
      width: inner + 2 * pad,
      height: y + p(BUTTON_HEIGHT) + pad,
    };
    const { width, height } = this.size;
    const box = new Panel(this, 0, 0, width, height, 'panel', this.k);
    this.bubble = this.add.container(0, 0, [box, ...parts]);
    // Off screen until place() runs, later this frame.
    this.bubble.setPosition(-2 * width, 0);
    if (hint.screen === 'Run') {
      // A click on the bubble isn't a dig. Elsewhere clicks and drags pass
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
    const anchor = hint.anchor
      ? (source.hintAnchor?.(hint.anchor) ?? null)
      : null;
    this.ring.clear();
    if (!anchor) {
      // Top centre, or bottom centre (above the run's signal meter) if the
      // player, or the dig dial beside them, would be under it.
      const player = this.playerOnScreen();
      const top = HUD_BAND_HEIGHT + gap;
      const reach = px(DIAL_REACH, this.k);
      const covers =
        player !== null && player.top - reach < top + this.size.height;
      this.bubble.setPosition(
        Math.round((width - this.size.width) / 2),
        covers
          ? Math.round(height - HUD_BOTTOM_HEIGHT - this.size.height - gap)
          : top,
      );
      return;
    }
    const at = this.position(hint, anchor, gap, width, height);
    this.bubble.setPosition(at.x, at.y);

    const still = gameStore.get().settings.reduceMotion;
    if (!still && Math.floor(time / BLINK_MS) % 2 === 1) return;
    const t = Math.max(2, px(2, this.k));
    this.ring.fillStyle(COLORS.gold);
    fillRing(
      this.ring,
      Math.round(anchor.left) - 2 * t,
      Math.round(anchor.top) - 2 * t,
      Math.round(anchor.right - anchor.left) + 4 * t,
      Math.round(anchor.bottom - anchor.top) + 4 * t,
      t,
    );
  }

  private position(
    hint: HintDef,
    anchor: Edges,
    gap: number,
    width: number,
    height: number,
  ): { x: number; y: number } {
    if (!hint.side) {
      const area = {
        left: gap,
        top: HUD_BAND_HEIGHT,
        right: width - gap,
        bottom: height - gap,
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
        ? anchor.top - gap - this.size.height
        : anchor.bottom + gap;
    return {
      x: Math.round(x),
      y: Math.round(Phaser.Math.Clamp(y, gap, height - gap - this.size.height)),
    };
  }
}
