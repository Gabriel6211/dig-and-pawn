import { CUSTOMER_MAPS } from './customerMaps';
import type { PixelMap } from './palette';

/*
 * Shop customers (A6): the tourist, the collector and the bargain hunter, one
 * standing pose each, facing right (the shop mirrors them to walk left). Feet
 * on the bottom row, so they stand on the floor line.
 *
 * The maps are made by scripts/build-customers.py: body parts in materials,
 * shaded like the player sprite (light from the top-left, edges in a darker
 * shade of each part's own colour, speckled fabric), with faces placed pixel
 * by pixel. Each type comes in 3 colours so the same person doesn't walk in
 * every time. Walk, look, happy and angry frames are still to come.
 */

/** The texture keys of each customer type's variants (`char-<type>-<n>`). */
export const CUSTOMER_VARIANTS: Readonly<Record<string, string[]>> =
  Object.fromEntries(
    Object.entries(CUSTOMER_MAPS).map(([type, maps]) => [
      type,
      maps.map((_, n) => `char-${type}-${n}`),
    ]),
  );

/** Customer textures by key (`char-<type>-<n>`, docs/ART.md naming). */
export const CUSTOMER_ART: Readonly<Record<string, PixelMap>> =
  Object.fromEntries(
    Object.entries(CUSTOMER_MAPS).flatMap(([type, maps]) =>
      maps.map((map, n) => [`char-${type}-${n}`, map]),
    ),
  );
