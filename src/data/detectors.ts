import type { DetectorDef } from '../types/detectors';

/** The detector every new game starts with (and owns for free). */
export const STARTING_DETECTOR_ID = 'rusty';

/**
 * Every detector model (P2), cheapest first. Starting values for the
 * playtest; tune freely. Each has a trade-off so switching changes how a run
 * plays, not just a number: the wide coil is a clear step up from
 * the starter (more range and depth, no junk beeps, nothing worse); the
 * deep probe reaches rarer finds and has a long battery for its slow,
 * careful sweeps, but hears only nearby targets.
 * Each model's beep voice is in DETECTOR_VOICES (src/data/sounds.ts).
 * Every radius stays under TARGET_MIN_SPACING_PX (256), the C2 rule that
 * keeps targets further apart than the detector reaches (a test checks it).
 */
export const DETECTORS: readonly DetectorDef[] = [
  {
    id: 'rusty',
    name: 'Rusty 100',
    description: 'Your first detector. Beeps at everything.',
    cost: 0,
    radiusPx: 192,
    maxDepthCm: 30,
    runSeconds: 60,
    discrimination: false,
    targetId: false,
  },
  {
    id: 'wide',
    name: 'Wide Sweep',
    description: 'Bigger coil: further and deeper. Ignores junk.',
    cost: 170,
    radiusPx: 240,
    maxDepthCm: 40,
    runSeconds: 60,
    discrimination: true,
    targetId: false,
  },
  {
    id: 'deep',
    name: 'Deep Probe',
    description: 'Narrow but deep. Names the metal. Long battery.',
    cost: 2000,
    radiusPx: 144,
    maxDepthCm: 50,
    runSeconds: 90,
    discrimination: false,
    targetId: true,
  },
  {
    id: 'pro',
    name: 'Prospector Pro',
    description: 'Deep, wide, long battery. Does it all.',
    cost: 36000,
    radiusPx: 224,
    maxDepthCm: 55,
    runSeconds: 90,
    discrimination: true,
    targetId: true,
  },
];
