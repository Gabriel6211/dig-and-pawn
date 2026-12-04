/** The characters the player can choose from when a new game starts. */

import { SPRITE_PATH, type SpriteSheetKey } from './spriteSheets';

export const CHARACTER_IDS = ['female', 'male'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

/** Who you are in a save from before there was a choice. */
export const DEFAULT_CHARACTER: CharacterId = 'male';

export interface CharacterArt {
  /** The sprite sheet used on runs. */
  sheet: SpriteSheetKey;
  /** The shopkeeper's picture: texture key, and the file it's loaded from. */
  keeper: string;
  keeperFile: string;
}

function artFor(id: CharacterId): CharacterArt {
  const keeper = `keeper-${id}`;
  return {
    sheet: `char-player-${id}`,
    keeper,
    keeperFile: `${SPRITE_PATH}${keeper}.png`,
  };
}

export const CHARACTERS: Record<CharacterId, CharacterArt> = {
  female: artFor('female'),
  male: artFor('male'),
};

export function isCharacterId(value: unknown): value is CharacterId {
  return (CHARACTER_IDS as readonly unknown[]).includes(value);
}
