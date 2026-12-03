/**
 * Hidden targets and the metal detector's signal (C2). Pure: no Phaser, so
 * everything here is tested in detector.test.ts.
 */
import {
  DETECTOR_DEPTH_FALLOFF,
  DIG_RANGE_PX,
  TARGET_ID_MIN_SIGNAL,
  TARGET_DEPTH_CM,
  TARGET_MIN_SPACING_PX,
} from '../data/balance';
import type { ItemDef, Material } from '../types/items';
import type { LocationDef } from '../types/locations';
import { rollTarget, type LootModifiers } from './loot';
import type { Rng } from './rng';
import type { GameState } from './state';
import { equippedDetector } from './detectors';
import { getModifiers } from './upgrades';

/** Something buried: where it is, how deep, and what it is (rolled at spawn). */
export interface Target {
  id: number;
  x: number;
  y: number;
  depthCm: number;
  item: ItemDef;
}

/** A rectangle in world pixels (top-left corner, width, height). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Where targets may go: the map's spawn areas, places they can't, and a spot to keep clear. */
export interface SpawnArea {
  /** Targets are only buried inside these (the map's `spawns` layer, A4). */
  areas: readonly Rect[];
  /** Sea, rocks, logs: no target is buried inside these. */
  blocked: readonly Rect[];
  /** Usually the player's start, so the first beep isn't free. */
  keepClear: Point;
  keepClearRadius: number;
}

/** What the detector can sense. */
export interface DetectorStats {
  /** Signal range around the player, in game pixels. */
  radiusPx: number;
  /** Deepest target it can sense, in cm. */
  maxDepthCm: number;
  /** Junk gives no signal (P2). */
  discrimination: boolean;
  /** The HUD guesses the target's metal (P2). */
  targetId: boolean;
}

/** Spawning tries this many random spots per target before giving up. */
const TRIES_PER_TARGET = 200;

/**
 * The detector's stats for this player: the equipped model (P2) plus
 * upgrades (C9). Every scene asks this function instead of using the numbers.
 */
export function detectorStats(state: Readonly<GameState>): DetectorStats {
  const model = equippedDetector(state);
  const modifiers = getModifiers(state);
  return {
    radiusPx: model.radiusPx + modifiers.detectorRadius,
    maxDepthCm: model.maxDepthCm + modifiers.detectorDepthCm,
    discrimination: model.discrimination,
    targetId: model.targetId,
  };
}

/**
 * Buries the location's targets at random free spots inside the spawn areas.
 * Each has a depth (dealt by rollDepths) and an item pre-rolled for that depth
 * by rollTarget().
 *
 * Spots are picked by "rejection sampling": try a random point, throw it
 * away if it's blocked or too close to another target, try again. If the map
 * is too crowded, it returns fewer targets instead of looping forever.
 */
export function spawnTargets(
  location: LocationDef,
  area: SpawnArea,
  lootModifiers: LootModifiers,
  rng: Rng,
): Target[] {
  const targets: Target[] = [];
  // Bigger areas get picked more often, so every square metre of sand is
  // equally likely to hide a target.
  const areas = area.areas
    .filter((r) => r.width >= 1 && r.height >= 1)
    .map((r) => ({ value: r, weight: r.width * r.height }));
  if (areas.length === 0) return targets;
  const tooClose = (x: number, y: number) =>
    distance({ x, y }, area.keepClear) < area.keepClearRadius ||
    targets.some((t) => distance(t, { x, y }) < TARGET_MIN_SPACING_PX);

  const depths = rollDepths(location.targetCount, rng);
  for (let id = 0; id < location.targetCount; id++) {
    for (let attempt = 0; attempt < TRIES_PER_TARGET; attempt++) {
      const r = rng.weighted(areas);
      const x = rng.int(Math.ceil(r.x), Math.floor(r.x + r.width) - 1);
      const y = rng.int(Math.ceil(r.y), Math.floor(r.y + r.height) - 1);
      if (area.blocked.some((b) => inside(b, x, y)) || tooClose(x, y)) {
        continue;
      }
      const depthCm = depths[id];
      const item = rollTarget(location, depthCm, lootModifiers, rng);
      targets.push({ id, x, y, depthCm, item });
      break;
    }
  }
  return targets;
}

/**
 * Depths for a whole run, in whole cm within TARGET_DEPTH_CM, dealt like a
 * shuffled deck: the odds are split into `count` equal slices and each target
 * gets one. Every run has the same mix of shallow and deep targets, so no run
 * is nearly all out of reach (rolling each one alone allowed that).
 *
 * Squaring the number bunches results towards the shallow end (0.5² = 0.25),
 * so most targets are shallow and a few are very deep.
 */
export function rollDepths(count: number, rng: Rng): number[] {
  const [min, max] = TARGET_DEPTH_CM;
  const depths = Array.from({ length: count }, (_, i) => {
    const u = (i + rng.float()) / count;
    return Math.round(min + (max - min) * u * u);
  });
  // Shuffle (Fisher-Yates): walk back, swapping each with a random earlier one.
  for (let i = depths.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [depths[i], depths[j]] = [depths[j], depths[i]];
  }
  return depths;
}

/**
 * How strongly one target answers the detector: 0 (nothing) to 1 (right on
 * top of a shallow target). Two falloffs multiplied together:
 *
 * - distance: 1 on top of it, falling in a straight line to 0 at the radius.
 * - depth: 1 at the surface, falling to 1 − DETECTOR_DEPTH_FALLOFF at max
 *   depth. Deeper than max depth gives 0: the detector can't reach it.
 */
export function signalStrength(
  distancePx: number,
  depthCm: number,
  detector: Pick<DetectorStats, 'radiusPx' | 'maxDepthCm'>,
): number {
  if (depthCm > detector.maxDepthCm) return 0;
  const byDistance = Math.max(0, 1 - distancePx / detector.radiusPx);
  const byDepth = 1 - DETECTOR_DEPTH_FALLOFF * (depthCm / detector.maxDepthCm);
  return byDistance * byDepth;
}

/** The detector's reading at one spot: the strongest target, if any. */
export interface Reading {
  /** 0 when nothing is in range. */
  strength: number;
  target: Target | null;
  /** True when close enough to dig `target` up. */
  canDig: boolean;
}

/**
 * Reads the detector at `position`. Like a real detector it reacts to the
 * strongest target in range, not the sum of them all. With discrimination
 * (P2) junk is skipped: it stays buried but never beeps.
 *
 * You can dig when within DIG_RANGE_PX of that target. It's a distance, not
 * a signal threshold, so deep targets with a weak peak can still be dug.
 */
export function readDetector(
  position: Point,
  targets: readonly Target[],
  detector: DetectorStats,
): Reading {
  let best: Reading = { strength: 0, target: null, canDig: false };
  for (const target of targets) {
    if (detector.discrimination && target.item.junk) continue;
    const d = distance(position, target);
    const strength = signalStrength(d, target.depthCm, detector);
    if (strength > best.strength) {
      best = { strength, target, canDig: d <= DIG_RANGE_PX };
    }
  }
  return best;
}

/**
 * Target ID (P2): what the HUD says about the strongest target. null when
 * the detector has no target ID or nothing is in range; '?' while the signal
 * is too weak to tell; otherwise the target's metal.
 */
export function targetIdGuess(
  reading: Reading,
  detector: Pick<DetectorStats, 'targetId'>,
): Material | '?' | null {
  if (!detector.targetId || !reading.target) return null;
  if (reading.strength < TARGET_ID_MIN_SIGNAL) return '?';
  return reading.target.item.material;
}

/** Time between beeps: about 1 per second at a faint signal, 10 per second at full. */
export function beepIntervalMs(strength: number): number {
  return Math.round(1000 - 900 * clamp01(strength));
}

/**
 * Beep pitch: 300 Hz at a faint signal, up to 1200 Hz at full. It doubles
 * every half of the range (300 × 4^strength), because ears hear doubling as
 * an even step.
 */
export function beepPitchHz(strength: number): number {
  return Math.round(300 * 4 ** clamp01(strength));
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
