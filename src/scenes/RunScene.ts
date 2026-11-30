import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import {
  formatTime,
  moveDirection,
  runDurationMs,
  type Direction,
} from '../systems/run';
import { COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import { onLayout } from './resize';
import { SceneKey, type RunData, type RunSummaryData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

/** The beach is 4x the 480x270 screen: 1920x1080 game pixels. */
const WORLD_WIDTH = 1920;
const WORLD_HEIGHT = 1080;
/** The sea fills the bottom of the map; the player can't walk into it. */
const WATER_HEIGHT = 160;
const WET_SAND_HEIGHT = 24;
/**
 * Walking speed in game pixels per second. 120 = exactly 2 px per frame at
 * 60 Hz (1 px at 120 Hz). Speeds that aren't a whole number of pixels per
 * frame move in uneven 1-2-2-1 steps once snapped to pixels, which stutters.
 */
const PLAYER_SPEED = 120;
const PLAYER_TEXTURE = 'run-player';
const PLAYER_WIDTH = 12;
const PLAYER_HEIGHT = 16;
/** The clock turns red in the last few seconds. */
const WARNING_MS = 10_000;
const HUD_MARGIN = 8;
/** Heights of the dark strips behind the HUD: top fits money + bag. */
const HUD_TOP_HEIGHT = 32;
const HUD_BOTTOM_HEIGHT = 20;
const HUD_STRIP = 0x14181c;
const HUD_STRIP_ALPHA = 0.6;

const SAND = 0xd9c48c;
const WET_SAND = 0xb8a26e;
const WATER = 0x3f7fa6;
const FOAM = 0xe8eef0;
const ROCK = 0x7d7a74;
const DRIFTWOOD = 0x8a6240;
const PLAYER = 0xd8574a;

/** Rocks and driftwood: x, y (top-left corner), width, height, colour. */
const OBSTACLES: [number, number, number, number, number][] = [
  [300, 220, 40, 32, ROCK],
  [760, 140, 24, 24, ROCK],
  [1180, 380, 56, 40, ROCK],
  [1620, 260, 32, 48, ROCK],
  [520, 620, 72, 12, DRIFTWOOD],
  [1380, 760, 96, 14, DRIFTWOOD],
  [180, 820, 36, 28, ROCK],
];

interface DirectionKeys {
  up: Phaser.Input.Keyboard.Key[];
  down: Phaser.Input.Keyboard.Key[];
  left: Phaser.Input.Keyboard.Key[];
  right: Phaser.Input.Keyboard.Key[];
}

/**
 * The timed detecting run: walk around the beach until the clock runs out
 * (or press Esc to leave early), then go to the run summary.
 *
 * Collisions use Phaser's Arcade Physics: simple axis-aligned boxes. The
 * player is a moving body; the sea and the obstacles are static bodies
 * (solid, never move), and the edge of the world is a wall too.
 */
export class RunScene extends Phaser.Scene {
  private runData: RunData = { locationName: 'Beach' };
  private playerBody!: Phaser.Physics.Arcade.Body;
  private keys!: DirectionKeys;
  private timerText!: Phaser.GameObjects.BitmapText;
  private remainingMs = 0;
  private ended = false;
  /** Last frame's walking direction, to notice when it changes. */
  private lastDir: Direction = { x: 0, y: 0 };

  constructor() {
    super(SceneKey.Run);
  }

  /** init() runs before create() and receives the data passed to start(). */
  init(data: Partial<RunData>): void {
    this.runData = { locationName: data.locationName ?? 'Beach' };
    // Phaser reuses this object for every run, so reset per-run fields here.
    this.remainingMs = runDurationMs(gameStore.get());
    this.ended = false;
    this.lastDir = { x: 0, y: 0 };
  }

  create(): void {
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    const solids = this.buildBeach();
    const player = this.createPlayer(solids);
    this.createControls();

    // The camera is locked to the player (no lag) and stops at the world
    // edges, so you never see past the map. It follows a point snapped to the
    // same whole pixel the player is drawn on: the renderer rounds sprites to
    // the nearest pixel, so following the exact position could leave the
    // player shaking by 1 px against the screen. POST_UPDATE runs after the
    // physics step has moved the player, just before drawing.
    const target = new Phaser.Math.Vector2();
    const snapTarget = () =>
      target.set(Math.round(player.x), Math.round(player.y));
    snapTarget();
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, snapTarget);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, snapTarget),
    );
    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    camera.startFollow(target, true);

    this.createHud();
    fadeIn(this);
  }

  /** Runs every frame. `delta` is the milliseconds since the last frame. */
  update(_time: number, delta: number): void {
    if (this.ended) return;

    const held = (keys: Phaser.Input.Keyboard.Key[]) =>
      keys.some((key) => key.isDown);
    const dir = moveDirection(
      held(this.keys.left),
      held(this.keys.right),
      held(this.keys.up),
      held(this.keys.down),
    );
    // When the direction changes, snap the player to a whole pixel. Then on a
    // diagonal both axes count up from the same point and round to the next
    // pixel on the same frame. Otherwise x and y step on different frames
    // and the square zig-zags (right, down, right...) and looks tilted.
    if (dir.x !== this.lastDir.x || dir.y !== this.lastDir.y) {
      this.playerBody.reset(
        Math.round(this.playerBody.center.x),
        Math.round(this.playerBody.center.y),
      );
      this.lastDir = dir;
    }
    this.playerBody.setVelocity(dir.x * PLAYER_SPEED, dir.y * PLAYER_SPEED);

    this.remainingMs -= delta;
    this.showTime();
    if (this.remainingMs <= 0) this.endRun();
  }

  /** Draws sand and sea, and returns the things you can't walk through. */
  private buildBeach(): Phaser.Physics.Arcade.StaticGroup {
    // Flat colours for now; a Tiled map replaces this in the art phase.
    this.cameras.main.setBackgroundColor(SAND);
    const waterTop = WORLD_HEIGHT - WATER_HEIGHT;
    const ground = this.add.graphics();
    ground.fillStyle(WET_SAND);
    ground.fillRect(
      0,
      waterTop - WET_SAND_HEIGHT,
      WORLD_WIDTH,
      WET_SAND_HEIGHT,
    );
    ground.fillStyle(WATER);
    ground.fillRect(0, waterTop, WORLD_WIDTH, WATER_HEIGHT);
    ground.fillStyle(FOAM);
    ground.fillRect(0, waterTop, WORLD_WIDTH, 2);

    const solids = this.physics.add.staticGroup();
    // An invisible wall over the sea (the drawing above is just paint).
    solids.add(
      this.add.zone(0, waterTop, WORLD_WIDTH, WATER_HEIGHT).setOrigin(0, 0),
    );
    for (const [x, y, width, height, colour] of OBSTACLES) {
      solids.add(
        this.add.rectangle(x, y, width, height, colour).setOrigin(0, 0),
      );
    }
    return solids;
  }

  private createPlayer(
    solids: Phaser.Physics.Arcade.StaticGroup,
  ): Phaser.Physics.Arcade.Image {
    // The player is an image (a texture), not a rectangle shape: images snap
    // to whole pixels with roundPixels, shapes don't, so a moving shape's
    // edges shimmer between pixels and it looks wobbly.
    if (!this.textures.exists(PLAYER_TEXTURE)) {
      const g = this.make.graphics({}, false);
      g.fillStyle(PLAYER).fillRect(0, 0, PLAYER_WIDTH, PLAYER_HEIGHT);
      g.generateTexture(PLAYER_TEXTURE, PLAYER_WIDTH, PLAYER_HEIGHT);
      g.destroy();
    }
    const player = this.physics.add.image(
      WORLD_WIDTH / 2,
      WORLD_HEIGHT / 2,
      PLAYER_TEXTURE,
    );
    this.playerBody = player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setCollideWorldBounds(true);
    this.physics.add.collider(player, solids);
    return player;
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('RunScene needs a keyboard');
    const K = Phaser.Input.Keyboard.KeyCodes;
    const add = (...codes: number[]) => codes.map((c) => keyboard.addKey(c));
    this.keys = {
      up: add(K.W, K.UP),
      down: add(K.S, K.DOWN),
      left: add(K.A, K.LEFT),
      right: add(K.D, K.RIGHT),
    };
    keyboard.on('keydown-ESC', () => this.endRun());
  }

  private createHud(): void {
    // scrollFactor 0 = pinned to the screen instead of the world, so the HUD
    // doesn't scroll away when the camera follows the player.
    // Dark see-through strips behind the HUD keep it readable on bright sand.
    const topStrip = this.add
      .rectangle(0, 0, 1, HUD_TOP_HEIGHT, HUD_STRIP, HUD_STRIP_ALPHA)
      .setOrigin(0, 0)
      .setScrollFactor(0);
    const bottomStrip = this.add
      .rectangle(0, 0, 1, HUD_BOTTOM_HEIGHT, HUD_STRIP, HUD_STRIP_ALPHA)
      .setOrigin(0, 1)
      .setScrollFactor(0);
    this.timerText = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', 16)
      .setOrigin(0.5, 0)
      .setScrollFactor(0);
    this.showTime();

    const { bagSize } = gameStore.get();
    // The bag itself comes with C6; until then it is always empty.
    const bag = this.add
      .bitmapText(0, 0, PIXEL_FONT, `Bag 0/${bagSize}`)
      .setTint(COLORS.text)
      .setScrollFactor(0);

    const hint = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'WASD/arrows: walk   Esc: leave')
      .setOrigin(0, 1)
      .setTint(COLORS.textDim)
      .setScrollFactor(0);

    // Anchored to screen edges (see layout.ts). The HUD overlay's money sits
    // top-left, so the bag goes just under it.
    onLayout(this, (width, height) => {
      topStrip.setSize(width, HUD_TOP_HEIGHT);
      bottomStrip.setSize(width, HUD_BOTTOM_HEIGHT).setPosition(0, height);
      this.timerText.setPosition(Math.floor(width / 2), HUD_MARGIN);
      bag.setPosition(HUD_MARGIN, HUD_MARGIN + 12);
      hint.setPosition(HUD_MARGIN, height - HUD_MARGIN);
    });
  }

  private showTime(): void {
    this.timerText
      .setText(formatTime(this.remainingMs))
      .setTint(this.remainingMs <= WARNING_MS ? COLORS.danger : COLORS.text);
  }

  private endRun(): void {
    if (this.ended) return;
    this.ended = true;
    this.playerBody.setVelocity(0, 0);
    // Nothing can be found yet (targets and digging come in C2-C6).
    const result: RunSummaryData = {
      locationName: this.runData.locationName,
      itemsFound: 0,
    };
    fadeTo(this, SceneKey.RunSummary, result);
  }
}
