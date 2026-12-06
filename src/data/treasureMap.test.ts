import { describe, expect, it } from 'vitest';
import { HOARD_MILESTONES } from './objective';
import { MAP_PIECES, MAP_WALL, TREASURE_MAP_PATH } from './treasureMap';

describe("Grandpa's map images (P9)", () => {
  it('has one image per map piece', () => {
    const pieces = HOARD_MILESTONES.filter((m) => m.mapPiece);
    expect(MAP_PIECES).toHaveLength(pieces.length);
  });

  it('every image file exists', () => {
    const files = Object.keys(
      import.meta.glob('/public/assets/treasure-map/*.png'),
    );
    for (const { file } of [...MAP_PIECES, MAP_WALL]) {
      expect(files).toContain(`/public/${TREASURE_MAP_PATH}${file}`);
    }
  });
});
