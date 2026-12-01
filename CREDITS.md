# Credits

Every asset in the game that we didn't make ourselves, where it came from and its licence.
**Add a row whenever you add an asset**, and check its licence first: CC0 (public domain)
is easiest; CC-BY needs the credit shown here; avoid "non-commercial" and GPL assets, since the
game may be sold later.

## Music

Files in `public/assets/audio/music/`. Each track ships as `.ogg` (loops without a gap) and
`.mp3` (fallback for browsers that can't play `.ogg`); both are the author's own files from the
page below, renamed.

| File                     | Track                                     | Author         | Licence | Source                                                                                                          |
| ------------------------ | ----------------------------------------- | -------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `shop.ogg`, `shop.mp3`   | "Stage Select" from _Chiptune Adventures_ | Juhani Junkala | CC0     | [4 Chiptunes (Adventure)](https://opengameart.org/content/4-chiptunes-adventure) on OpenGameArt (SubspaceAudio) |
| `beach.ogg`, `beach.mp3` | "Stage 1" from _Chiptune Adventures_      | Juhani Junkala | CC0     | [4 Chiptunes (Adventure)](https://opengameart.org/content/4-chiptunes-adventure) on OpenGameArt (SubspaceAudio) |

CC0 means no credit is required; we credit the author anyway.

## Sound effects

Made by us, so there are no files to license: every effect is generated at load time from the
settings in `src/data/sounds.ts`. The detector beep is a Web Audio tone (`src/audio/beeper.ts`).

| Tool                                     | What for                         | Licence                   |
| ---------------------------------------- | -------------------------------- | ------------------------- |
| [jsfxr](https://github.com/chr15m/jsfxr) | Turns those settings into sounds | Public domain (Unlicense) |

## Art

- Palette: [Endesga 32](https://lospec.com/palette-list/endesga-32) by ENDESGA, from Lospec.
  Every sprite uses only its colours (files in `art/palette/`, rules in `docs/ART.md`). The
  sprites themselves are our own.

## Code and fonts

- [Phaser 3](https://phaser.io): MIT licence.
- The pixel font is our own (`src/ui/pixelFontGlyphs.ts`).
