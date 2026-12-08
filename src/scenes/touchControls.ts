import Phaser from 'phaser';
import { t } from '../i18n';
import { knobOffset, stickDirection, thumbSize } from '../systems/joystick';
import type { Direction } from '../systems/run';
import { COLORS } from '../ui/colors';
import { sceneBand } from '../ui/hud';
import { PIXEL_FONT, pixelFontSize } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import { usingTouch } from '../ui/touch';
import { onLayout } from './resize';

/**
 * Sizes in CSS pixels, so they're thumb-sized on every screen (on a phone a
 * game pixel is smaller than a CSS pixel). 64-72 CSS px is about a thumb.
 */
const STICK_RADIUS_CSS = 48;
const KNOB_RADIUS_CSS = 20;
const DIG_RADIUS_CSS = 36;
const EDGE_CSS = 20;
/** Over the HUD's pinned things (they keep depth 0). */
const DEPTH = 100;

/**
 * The run's touch controls (M2): a floating joystick for the left thumb and
 * a Dig button for the right one. They show only while the player plays by
 * touch (ui/touch.ts) and hide when a key or the mouse is used.
 *
 * The joystick appears where the thumb lands on the left half of the screen
 * and follows that one finger until it lifts. Its finger is read every frame
 * (direction()) instead of through move events, so it keeps working while
 * another scene on top (the tutorial's bubble) gets the touches.
 *
 * Everything is pinned to the screen (scrollFactor 0), so on phones the
 * unzoomed HUD camera draws it (beachCamera.ts).
 */
/** The Dig button's centre and radius on screen; the tutorial points at it (M3). */
export function digButtonPlace(
  width: number,
  height: number,
  zoom: number,
): { x: number; y: number; r: number } {
  const r = thumbSize(DIG_RADIUS_CSS, zoom);
  const edge = thumbSize(EDGE_CSS, zoom);
  return { x: width - edge - r, y: height - edge - r, r };
}

/** The stick's ring and knob radii on screen, for the tutorial's picture (M3). */
export function stickSizes(zoom: number): { ring: number; knob: number } {
  return {
    ring: thumbSize(STICK_RADIUS_CSS, zoom),
    knob: thumbSize(KNOB_RADIUS_CSS, zoom),
  };
}

export class TouchControls {
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly knob: Phaser.GameObjects.Graphics;
  private readonly digButton: Phaser.GameObjects.Container;
  private readonly digArt: Phaser.GameObjects.Graphics;
  private readonly digLabel: Phaser.GameObjects.BitmapText;
  /** The finger holding the stick, and where it landed. */
  private finger: Phaser.Input.Pointer | null = null;
  private origin = { x: 0, y: 0 };
  private stickRadius = 1;
  private digRadius = 1;
  private shown = false;
  private lit = false;

  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, onDig: () => void) {
    this.scene = scene;
    this.ring = scene.add.graphics();
    this.knob = scene.add.graphics();
    this.digArt = scene.add.graphics();
    this.digLabel = scene.add
      .bitmapText(0, 0, PIXEL_FONT, t('run.dig'))
      .setOrigin(0.5);
    this.digButton = scene.add.container(0, 0, [this.digArt, this.digLabel]);
    for (const object of [this.ring, this.knob, this.digButton]) {
      object.setScrollFactor(0, 0).setDepth(DEPTH).setVisible(false);
    }
    // Digs on touch-down, as Space digs on key-down: no waiting for the lift.
    this.digButton.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onDig);

    onLayout(scene, (width, height) => {
      const zoom = scene.scale.zoom;
      // Bigger words on phones (M4), as the rest of the band.
      this.digLabel.setFontSize(pixelFontSize(sceneBand(scene).labelScale));
      this.stickRadius = stickSizes(zoom).ring;
      const place = digButtonPlace(width, height, zoom);
      const r = place.r;
      this.digRadius = r;
      this.digButton.setPosition(place.x, place.y).setSize(2 * r, 2 * r);
      // A circle the size of the button. A container's hit area is measured
      // from its top-left corner, so the circle's centre is (r, r).
      const hit = this.digButton.input?.hitArea as
        Phaser.Geom.Circle | undefined;
      if (hit) hit.setTo(r, r, r);
      else {
        this.digButton.setInteractive(
          new Phaser.Geom.Circle(r, r, r),
          Phaser.Geom.Circle.Contains,
        );
        if (!this.shown) this.digButton.disableInteractive();
      }
      this.drawDig();
      this.drawStick();
    });
  }

  /** True while the controls are on screen. */
  get visible(): boolean {
    return this.shown;
  }

  /** The Dig button's top edge on screen, to keep the find's card above it. */
  get digTop(): number {
    return this.digButton.y - this.digRadius;
  }

  /** True if `object` is part of the controls (a press on it isn't a dig). */
  owns(object: Phaser.GameObjects.GameObject): boolean {
    return object === this.digButton;
  }

  /**
   * A touch landed: if it's on the left half, below the top band and on
   * nothing else, it becomes the stick's finger. Returns true if it did.
   */
  tryStart(pointer: Phaser.Input.Pointer): boolean {
    // usingTouch(), not `shown`: the first touch after a key press switches
    // to touch, and the controls only appear on the next frame.
    if (this.finger || !pointer.wasTouch || !usingTouch()) return false;
    const { width } = this.scene.scale;
    if (pointer.x >= width / 2 || pointer.y < sceneBand(this.scene).height) {
      return false;
    }
    this.finger = pointer;
    this.origin = { x: pointer.x, y: pointer.y };
    this.drawStick();
    return true;
  }

  /** The stick's walking direction this frame; lets go if the finger lifted. */
  direction(): Direction {
    const finger = this.finger;
    if (!finger) return { x: 0, y: 0 };
    if (!finger.isDown) {
      this.release();
      return { x: 0, y: 0 };
    }
    const dx = finger.x - this.origin.x;
    const dy = finger.y - this.origin.y;
    const knob = knobOffset(dx, dy, this.stickRadius);
    this.knob.setPosition(
      Math.round(this.origin.x + knob.x),
      Math.round(this.origin.y + knob.y),
    );
    return stickDirection(dx, dy, this.stickRadius);
  }

  /** Lets go of the stick: an overlay opened, the run paused or ended. */
  release(): void {
    if (!this.finger) return;
    this.finger = null;
    this.drawStick();
  }

  /**
   * Called every frame: shows the controls while touch is in use and
   * `allowed` (no overlay open), and lights the Dig button when `canDig`.
   */
  update(allowed: boolean, canDig: boolean): void {
    const show = allowed && usingTouch();
    if (show !== this.shown) {
      this.shown = show;
      if (!show) this.finger = null; // a key press or an overlay lets go
      this.drawStick();
      this.digButton.setVisible(show);
      if (show) this.digButton.setInteractive();
      else this.digButton.disableInteractive();
    }
    if (canDig !== this.lit) {
      this.lit = canDig;
      this.drawDig();
    }
  }

  private drawStick(): void {
    const held = this.shown && this.finger !== null;
    this.ring.setVisible(held);
    this.knob.setVisible(held);
    if (!held) return;
    const r = this.stickRadius;
    const line = Math.max(2, Math.round(r / 16));
    const x = Math.round(this.origin.x);
    const y = Math.round(this.origin.y);
    this.ring
      .clear()
      .fillStyle(0x000000, 0.25)
      .fillCircle(0, 0, r)
      .lineStyle(line, COLORS.text, 0.6)
      .strokeCircle(0, 0, r)
      .setPosition(x, y);
    this.knob
      .clear()
      .fillStyle(COLORS.text, 0.8)
      .fillCircle(0, 0, thumbSize(KNOB_RADIUS_CSS, this.scene.scale.zoom))
      .setPosition(x, y);
  }

  /** A round wooden button, gold when there's something to dig. */
  private drawDig(): void {
    const r = this.digRadius;
    const line = Math.max(2, Math.round(r / 12));
    this.digArt
      .clear()
      .fillStyle(SHOP_THEME.woodDark, 1)
      .fillCircle(0, 0, r)
      .fillStyle(this.lit ? COLORS.gold : SHOP_THEME.wood, 1)
      .fillCircle(0, 0, r - line);
    this.digLabel.setTint(this.lit ? SHOP_THEME.woodDark : SHOP_THEME.text);
  }
}
