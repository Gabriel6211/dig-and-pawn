import Phaser from 'phaser';
import { Beeper } from '../audio/beeper';
import { LOCATIONS } from '../data/locations';
import { debugFlags } from '../debug/debugFlags';
import {
  detectorStats,
  readDetector,
  spawnTargets,
  type DetectorStats,
  type Reading,
  type Rect,
  type Target,
} from '../systems/detector';
import type { DigResult } from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { createRng } from '../systems/rng';
import {
  formatTime,
  moveDirection,
  runDurationMs,
  type Direction,
} from '../systems/run';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import { onLayout } from './resize';
import {
  SceneKey,
  type DigData,
  type RunData,
  type RunSummaryData,
} from './sceneKeys';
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
/** The signal meter in the bottom-right corner. */
const METER_WIDTH = 64;
const METER_HEIGHT = 6;
/** No target is buried this close to where the player starts. */
const START_CLEAR_RADIUS = 120;
/** Targets stay this far from rocks and the sea, so you can stand on them. */
const BLOCKED_PADDING = 10;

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
  private location = LOCATIONS[0];
  private player!: Phaser.Physics.Arcade.Image;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private keys!: DirectionKeys;
  private timerText!: Phaser.GameObjects.BitmapText;
  private remainingMs = 0;
  private ended = false;
  /** Last frame's walking direction, to notice when it changes. */
  private lastDir: Direction = { x: 0, y: 0 };
  /** What's still buried this run. Dug targets are removed. */
  private targets: Target[] = [];
  private detector!: DetectorStats;
  private reading: Reading = { strength: 0, target: null, canDig: false };
  private beeper: Beeper | null = null;
  private itemsFound = 0;
  /** True while the dig overlay is open: no walking, but the clock runs. */
  private digging = false;
  /** Debug drawing of each target (F9 → Show targets), by target id. */
  private targetMarkers = new Map<
    number,
    (Phaser.GameObjects.Rectangle | Phaser.GameObjects.BitmapText)[]
  >();
  private meterFill!: Phaser.GameObjects.Rectangle;
  private digPrompt!: Phaser.GameObjects.BitmapText;
  private hint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SceneKey.Run);
  }

  /** init() runs before create() and receives the data passed to start(). */
  init(data: Partial<RunData>): void {
    this.location =
      LOCATIONS.find((location) => location.id === data.locationId) ??
      LOCATIONS[0];
    // Phaser reuses this object for every run, so reset per-run fields here.
    this.remainingMs = runDurationMs(gameStore.get());
    this.ended = false;
    this.lastDir = { x: 0, y: 0 };
    this.targets = [];
    this.targetMarkers = new Map();
    this.reading = { strength: 0, target: null, canDig: false };
    this.itemsFound = 0;
    this.digging = false;
    this.detector = detectorStats(gameStore.get());
  }

  create(): void {
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    const solids = this.buildBeach();
    const player = this.createPlayer(solids);
    this.buryTargets();
    this.createBeeper();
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

    // The run's clock keeps ticking during a dig: speed vs care.
    this.remainingMs -= delta;
    this.showTime();
    if (this.remainingMs <= 0) {
      this.endRun();
      return;
    }
    if (this.digging) return;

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

    this.updateDetector();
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
    this.player = player;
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
    // While digging, Esc, Space and clicks belong to the dig overlay.
    keyboard.on('keydown-ESC', () => {
      if (!this.digging) this.endRun();
    });
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (!event.repeat) this.dig();
    });
    keyboard.on('keydown-M', () => this.toggleMute());
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => this.dig());
  }

  /**
   * Buries this run's targets. Each run gets a new seed, so targets move
   * between runs; the seed is logged so a strange run can be replayed.
   */
  private buryTargets(): void {
    const seed = Date.now() >>> 0;
    console.info(`[run] targets seed ${seed}`);
    const pad = (
      x: number,
      y: number,
      width: number,
      height: number,
    ): Rect => ({
      x: x - BLOCKED_PADDING,
      y: y - BLOCKED_PADDING,
      width: width + 2 * BLOCKED_PADDING,
      height: height + 2 * BLOCKED_PADDING,
    });
    const waterTop = WORLD_HEIGHT - WATER_HEIGHT;
    this.targets = spawnTargets(
      this.location,
      {
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        blocked: [
          pad(0, waterTop, WORLD_WIDTH, WATER_HEIGHT),
          ...OBSTACLES.map(([x, y, w, h]) => pad(x, y, w, h)),
        ],
        keepClear: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
        keepClearRadius: START_CLEAR_RADIUS,
      },
      {},
      createRng(seed),
    );

    // Debug markers: a dot per target and its depth. Dim when it's deeper
    // than the detector reaches (you'd walk over it without a beep).
    for (const target of this.targets) {
      const reachable = target.depthCm <= this.detector.maxDepthCm;
      const colour = reachable ? RARITY_COLORS[target.item.rarity] : 0x555555;
      const dot = this.add.rectangle(target.x, target.y, 4, 4, colour);
      const label = this.add
        .bitmapText(
          target.x + 4,
          target.y - 4,
          PIXEL_FONT,
          `${target.depthCm}cm`,
        )
        .setTint(colour);
      this.targetMarkers.set(target.id, [dot, label]);
    }
  }

  /**
   * The beep uses Phaser's own Web Audio context: Phaser "unlocks" it on the
   * first click or key press (browsers keep sound off until the player
   * interacts with the page). No Web Audio (very old browser): no beep.
   */
  private createBeeper(): void {
    const sound = this.sound;
    this.beeper =
      sound instanceof Phaser.Sound.WebAudioSoundManager
        ? new Beeper(sound.context, gameStore.get().settings.muted)
        : null;
  }

  /** Reads the detector at the player's spot and updates beep, meter and prompt. */
  private updateDetector(): void {
    const position = {
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
    };
    this.reading = readDetector(position, this.targets, this.detector);
    const { strength, canDig } = this.reading;

    this.beeper?.update(strength, performance.now());
    this.meterFill
      .setSize(Math.round(strength * METER_WIDTH), METER_HEIGHT)
      .setFillStyle(canDig ? COLORS.gold : COLORS.barFull);
    this.digPrompt
      .setVisible(canDig)
      .setPosition(position.x, position.y - PLAYER_HEIGHT / 2 - 4);

    for (const markers of this.targetMarkers.values()) {
      for (const marker of markers) {
        marker.setVisible(debugFlags.showTargets);
      }
    }
  }

  /**
   * Space or click: dig up the target under you, if you're close enough.
   * Opens the dig minigame (DigScene) on top of the run. The target is taken
   * out of the ground now: dug up, broken or abandoned, it's gone.
   */
  private dig(): void {
    if (this.ended || this.digging) return;
    const { target, canDig } = this.reading;
    if (!target || !canDig) {
      this.popUp('Nothing here', COLORS.textDim);
      return;
    }
    this.targets = this.targets.filter((t) => t !== target);
    for (const marker of this.targetMarkers.get(target.id) ?? []) {
      marker.destroy();
    }
    this.targetMarkers.delete(target.id);
    this.reading = { strength: 0, target: null, canDig: false };
    this.digPrompt.setVisible(false);
    this.meterFill.setSize(0, METER_HEIGHT);
    this.beeper?.update(0, performance.now());
    this.playerBody.setVelocity(0, 0);

    this.digging = true;
    const data: DigData = {
      depthCm: target.depthCm,
      groundHardness: this.location.groundHardness,
      item: target.item,
      remainingMs: () => this.remainingMs,
      onDone: (result) => this.finishDig(target, result),
    };
    this.scene.launch(SceneKey.Dig, data);
  }

  /** The dig closed: show what came out of the ground. */
  private finishDig(target: Target, result: DigResult): void {
    this.digging = false;
    if (this.ended) return;
    // Walking resumes from a whole pixel (see update()).
    this.lastDir = { x: Number.NaN, y: Number.NaN };
    if (result.abandoned) {
      this.popUp('Gave up', COLORS.textDim);
      return;
    }
    // The bag (C6) will keep the item; for now the summary counts it.
    this.itemsFound++;
    const { item } = target;
    if (result.condition === 0) {
      this.popUp(`${item.name} broke!`, COLORS.danger);
    } else {
      this.popUp(
        `${item.name} ${result.condition}%`,
        RARITY_COLORS[item.rarity],
      );
    }
  }

  /** A short line of text that floats up from the player and fades. */
  private popUp(text: string, tint: number): void {
    const label = this.add
      .bitmapText(
        Math.round(this.player.x),
        Math.round(this.player.y) - PLAYER_HEIGHT,
        PIXEL_FONT,
        text,
      )
      .setOrigin(0.5, 1)
      .setTint(tint);
    this.tweens.add({
      targets: label,
      y: label.y - 16,
      alpha: 0,
      delay: 600,
      duration: 600,
      onComplete: () => label.destroy(),
    });
  }

  private toggleMute(): void {
    gameStore.update((state) => {
      state.settings.muted = !state.settings.muted;
    });
    const { muted } = gameStore.get().settings;
    this.beeper?.setMuted(muted);
    this.showHint();
  }

  private showHint(): void {
    const sound = gameStore.get().settings.muted ? 'unmute' : 'mute';
    this.hint.setText(
      `WASD/arrows: walk   Space: dig   M: ${sound}   Esc: leave`,
    );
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

    this.hint = this.add
      .bitmapText(0, 0, PIXEL_FONT, '')
      .setOrigin(0, 1)
      .setTint(COLORS.textDim)
      .setScrollFactor(0);
    this.showHint();

    // Signal meter: a bar that fills with the strongest signal and turns
    // gold when you're close enough to dig.
    const meterLabel = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'SIGNAL')
      .setOrigin(1, 1)
      .setTint(COLORS.text)
      .setScrollFactor(0);
    const meterBack = this.add
      .rectangle(0, 0, METER_WIDTH, METER_HEIGHT, COLORS.barEmpty)
      .setOrigin(1, 0)
      .setScrollFactor(0);
    this.meterFill = this.add
      .rectangle(0, 0, 0, METER_HEIGHT, COLORS.barFull)
      .setOrigin(0, 0)
      .setScrollFactor(0);

    // Shown above the player (in the world) when a target is in dig range.
    this.digPrompt = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'Space: dig')
      .setOrigin(0.5, 1)
      .setTint(COLORS.gold)
      .setVisible(false);

    // Anchored to screen edges (see layout.ts). The HUD overlay's money sits
    // top-left, so the bag goes just under it.
    onLayout(this, (width, height) => {
      topStrip.setSize(width, HUD_TOP_HEIGHT);
      bottomStrip.setSize(width, HUD_BOTTOM_HEIGHT).setPosition(0, height);
      this.timerText.setPosition(Math.floor(width / 2), HUD_MARGIN);
      bag.setPosition(HUD_MARGIN, HUD_MARGIN + 12);
      this.hint.setPosition(HUD_MARGIN, height - HUD_MARGIN);
      // The meter sits bottom-right: the top-right corner belongs to the
      // HUD overlay's key hint. The bar lines up with the label's capitals.
      const meterRight = width - HUD_MARGIN;
      const meterLeft = meterRight - METER_WIDTH;
      const meterTop = height - HUD_MARGIN - 7;
      meterLabel.setPosition(meterLeft - 4, height - HUD_MARGIN);
      meterBack.setPosition(meterRight, meterTop);
      this.meterFill.setPosition(meterLeft, meterTop);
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
    // Time ran out mid-dig: the dig is lost with the run.
    if (this.digging) {
      this.scene.stop(SceneKey.Dig);
      this.digging = false;
    }
    this.playerBody.setVelocity(0, 0);
    this.beeper?.update(0, performance.now());
    const result: RunSummaryData = {
      locationName: this.location.name,
      itemsFound: this.itemsFound,
    };
    fadeTo(this, SceneKey.RunSummary, result);
  }
}
