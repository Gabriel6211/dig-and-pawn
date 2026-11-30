# Dig & Pawn: Design

_The full design document is written in roadmap task F3. Until then, this file only
holds the decisions log._

## Decisions log

| Date       | Decision                                                                   | Why                                                                                                                                                                               |
| ---------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-30 | Working title **Dig & Pawn**, repo `dig-and-pawn` (public)                 | Can be renamed later. Public so GitHub Pages works on a free account (F2).                                                                                                        |
| 2026-11-30 | Licence: all rights reserved (`UNLICENSED` in package.json)                | The game may be sold on Steam later; code and art stay proprietary.                                                                                                               |
| 2026-11-30 | Base resolution 480x270, `pixelArt`, `roundPixels`                         | 16:9, scales exactly 4x to 1080p, so pixel art stays sharp.                                                                                                                       |
| 2026-11-30 | Whole-number scaling (`systems/scaling.ts`) instead of `Scale.FIT`         | FIT allowed fractional scales (e.g. 2.08x) that made game pixels uneven. Leftover space becomes a dark border. Counts physical pixels, so Retina and Windows 125%/150% stay even. |
| 2026-11-30 | Own 5x8 bitmap pixel font, generated in code (`ui/pixelFontGlyphs.ts`)     | Browser fonts get smoothed; a bitmap font stays as crisp as the art. Drawn ourselves, so no licence to track. A7 may swap in a nicer font later.                                  |
| 2026-11-30 | Vite `base: './'` (relative asset paths)                                   | One build works on GitHub Pages (`/dig-and-pawn/`), itch.io and locally.                                                                                                          |
| 2026-11-30 | Phaser pinned to 3.x (3.90.0)                                              | The project targets Phaser 3; don't upgrade to 4 by accident.                                                                                                                     |
| 2026-11-30 | TypeScript 6.0.x instead of the template's 7.0                             | `typescript-eslint` 8.x only supports TypeScript < 6.1. Bump once it supports 7.                                                                                                  |
| 2026-11-30 | ESLint (recommended + typescript-eslint), Prettier (single quotes), Vitest | Simple defaults. `eslint-config-prettier` stops ESLint and Prettier disagreeing on format.                                                                                        |
