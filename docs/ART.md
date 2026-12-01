# Dig & Pawn: Art guide

The rules every piece of art follows, so sprites drawn months apart still look like one game.
Decided in A1. How the art gets into the game (Aseprite export, loading in Phaser) is A2's job
and will be added here.

If a rule here gets in the way, change the rule here first (and log it in
[DESIGN.md](../DESIGN.md#decisions-log)), then draw. Don't quietly break it in one sprite.

## Contents

1. [Palette](#palette)
2. [Sizes](#sizes)
3. [Light and shading](#light-and-shading)
4. [Outlines](#outlines)
5. [Pixel rules](#pixel-rules)
6. [Rarity colours](#rarity-colours)
7. [UI kit](#ui-kit)
8. [Naming](#naming)
9. [Reference board](#reference-board)

## Palette

**[Endesga 32](https://lospec.com/palette-list/endesga-32)** by ENDESGA, from Lospec. All art
uses only these 32 colours: sprites, tiles, UI and effects.

Files in [`art/palette/`](../art/palette/):

| File             | What it is                                                      |
| ---------------- | --------------------------------------------------------------- |
| `endesga-32.hex` | Plain list of the 32 colours, as Lospec publishes it.           |
| `endesga-32.gpl` | Same colours as a GIMP palette, numbered 01–32 in Lospec order. |

**Load it in Aseprite or LibreSprite:** in the palette panel menu choose _Load Palette_ and
pick `endesga-32.gpl`. Then draw only with those swatches.

**Why Endesga 32:** it has a warm sand-to-earth ramp for the beach and fields, strong blues
and cyans for water, a long cool grey ramp that reads as silver and iron, and bright yellows
for gold shine. It's the most widely used Lospec palette, so there are many tutorials and
examples in it. Palettes are free to use; we credit the author anyway.

### Ramps

A **ramp** is a run of shades of one colour, darkest to lightest. You shade a shape by
stepping along its ramp: darkest on the side away from the light, lightest where it hits.
These are the ramps to reach for first (numbers are the `.gpl` swatch numbers).

| Ramp            | Dark → light                                                                                    | Use for                                     |
| --------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Sand & earth    | `3e2731` 07 · `733e39` 06 · `b86f50` 05 · `e4a672` 04 · `ead4aa` 03                             | Beach sand, dirt, wood, dig cross-section   |
| Wet sand & skin | `733e39` 06 · `c28569` 32 · `e8b796` 31 · `ead4aa` 03                                           | Wet sand by the water, lighter skin tones   |
| Water           | `181425` 26 · `262b44` 25 · `124e89` 17 · `0099db` 18 · `2ce8f5` 19 · `ffffff` 20               | Deep → shallow water, foam on top           |
| Foliage         | `193c3e` 16 · `265c42` 15 · `3e8948` 14 · `63c74d` 13 · `fee761` 12                             | Grass, dune plants, park trees              |
| Steel & silver  | `181425` 26 · `262b44` 25 · `3a4466` 24 · `5a6988` 23 · `8b9bb4` 22 · `c0cbdc` 21 · `ffffff` 20 | Iron, silver, the detector, stone, UI greys |
| Gold            | `733e39` 06 · `be4a2f` 01 · `f77622` 10 · `feae34` 11 · `fee761` 12 · `ffffff` 20               | Gold items, coins, money, legendary         |
| Copper & bronze | `3e2731` 07 · `733e39` 06 · `be4a2f` 01 · `d77643` 02 · `e4a672` 04                             | Copper and bronze items, rust               |
| Red             | `3e2731` 07 · `a22633` 08 · `e43b44` 09 · `f6757a` 30                                           | Danger, broken items, brick                 |
| Purple          | `181425` 26 · `68386c` 28 · `b55088` 29 · `f6757a` 30                                           | Gems, cloth, dusk shadows                   |

- **Darkest colour:** `181425` (26), a very dark blue-purple. Use it instead of pure black;
  there is no pure black in the palette and there shouldn't be on screen.
- **Metal shine** comes from contrast, not extra colours: put the ramp's lightest colour (or
  `ffffff`) right next to a dark one, as a 1–2 px highlight on the top-left of the object.
- **`ff0044` (27)** is a hot pink-red. Keep it for rare alerts (time running out, a breaking
  item), not for ordinary art, or it stops standing out.
- **Location moods (A9):** each location leans on two or three ramps (beach: sand + water;
  park: foliage + earth; battlefield: earth + steel) so places feel different within the
  same palette.

## Sizes

All sizes are in **game pixels** at 1x. The game is 480x270 and scales up by whole numbers
only (see [DESIGN.md › Tech notes](../DESIGN.md#tech-notes)), so 1 game pixel is always a
square block of screen pixels. Never draw art at 2x "to look sharper": it would show as
mismatched pixel sizes next to the rest.

| What                 | Size                                     | Notes                                                                                               |
| -------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Tiles                | **16x16**                                | Ground, water, walls. Bigger props (rocks, the pier) are made of several tiles or are 16-multiples. |
| Characters           | **body about 16x24, frame 32x32**        | Player, customers. The spare room in the frame is for the detector sweep and the shovel.            |
| Item icons           | **24x24**                                | One icon per item, used everywhere (bag, cards, shelves, dig reveal). See below.                    |
| Small UI icons       | **8x8**                                  | Money, time, bag, sound. Same height as the 8 px font.                                              |
| Font                 | **m5x7**: capitals 7 px, 2 px descenders | Bitmap font (A7), see [UI kit](#ui-kit).                                                            |
| UI layout grid       | **multiples of 4 px**                    | Padding, gaps and button heights snap to 4 (current UI: 16 px buttons, 28 px bag slots, 4 px gaps). |
| Portraits (haggling) | **48x48**                                | Proposed for A6; confirm there.                                                                     |

**Item icons are 24x24 because** the bag slot is already 28x28 with a 2 px rarity border, so a
24x24 icon fills it exactly. Small items (a ring, a coin) sit in the middle of the 24x24 canvas
at roughly 12–16 px; big items (a helmet, a sword hilt) use the whole canvas. Keeping one size
means one icon works on every screen and nothing ever gets scaled.

**Anchor points (origin):** characters stand on their feet: origin at the bottom-centre of the
body, so y-sorting (who's drawn in front) works by comparing feet. Tiles and icons use the
top-left. A2 sets this up in code.

## Light and shading

- **Light comes from the top-left**, always, in every scene. Lit faces point up and left;
  shadow faces point down and right.
- **Shading steps:** use 3 shades of a ramp for most objects (shadow, base, light) and add a
  4th highlight only on metal, gems and water. More shades on a 16 px sprite turn to mush.
- **Cast shadows** fall down-right. Under characters and props, draw a flat oval in the
  ground's darker shade (on sand, `b86f50` under `e4a672`). Don't use a semi-transparent
  black overlay: alpha mixes colours that aren't in the palette.
- **Hue shifting:** when you go darker along a ramp, drift towards blue/purple; lighter,
  drift towards yellow. Endesga's ramps already do this, so stepping along a ramp from the
  table above is enough.

## Outlines

An outline separates a sprite from the background so it reads at a glance.

| What                              | Outline                                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Characters, customers             | 1 px, `181425` all round.                                                                                  |
| Item icons                        | 1 px, `181425` all round. The rarity frame is drawn by the UI around the slot, not inside the icon.        |
| Props you can touch (rocks, logs) | 1 px on the outer edge, in the darkest colour of the prop's own ramp (a "coloured outline"), not `181425`. |
| Ground tiles, water, walls        | **None.** Tiles must join seamlessly; edges come from shading changes instead.                             |
| UI panels and buttons             | 1 px, `181425`, corners cut by one pixel (see [UI kit](#ui-kit)).                                          |

- Outlines are 1 px thick, never 2.
- Inside a sprite, separate parts (arm against body) with a darker shade of the part, not
  with a full outline. That keeps small sprites from looking like a colouring book.
- No outline on effects (sparkles, dirt particles, money pop-ups); they're too small and
  short-lived.

## Pixel rules

The habits that keep pixel art crisp.

- **No anti-aliasing by the tool.** Pencil tool only, no soft brush, no blur, no smoothing on
  resize. Hand-placed in-between pixels to soften a curve are fine.
- **No mixed pixel sizes.** Don't scale sprites up or down in the editor or in Phaser
  (`setScale` only by whole numbers, and only for a deliberate effect).
- **No rotation of pixel art** in code except for short effects (a coin spinning off the
  screen). Rotated sprites break into jagged, uneven pixels. Draw extra frames instead.
- **No alpha in art files.** A pixel is either fully a palette colour or fully transparent.
  Fades (scene transitions, a sold item vanishing) are done in code and are the exception.
- **Lines:** keep curves in clean steps (1-2-3-2-1), avoid single stray pixels ("jaggies")
  and 2x2 clumps on outlines.
- **Readability first:** check every sprite at 1x and in the game, not only zoomed in. If a
  coin and a bottle cap look the same at 1x, change the silhouette, not the detail.
- **Animation:** 4–6 frames per action, about 8–12 frames per second; walking moves a whole
  number of pixels per frame (the player walks at 2 px a frame, see DESIGN.md).

## Rarity colours

The rarity colours (C3, `RARITY_COLORS` in `src/ui/colors.ts`) were picked before the palette.
The nearest Endesga colour for each:

| Rarity    | Now       | Nearest in palette | Fit                                                           |
| --------- | --------- | ------------------ | ------------------------------------------------------------- |
| Common    | `#9d9d9d` | `#8b9bb4` (22)     | Good (slightly blue grey).                                    |
| Uncommon  | `#4fbf4f` | `#63c74d` (13)     | Good.                                                         |
| Rare      | `#4a8fe7` | `#0099db` (18)     | Good (a bit more cyan).                                       |
| Epic      | `#a45ee5` | `#b55088` (29)     | **Poor.** Endesga 32 has no bright violet; 29 is pink-purple. |
| Legendary | `#e8b23a` | `#feae34` (11)     | Good.                                                         |

**Rule:** art (frames, glows, item tints) uses the palette column. A7 switched
`RARITY_COLORS` and the UI colours in `src/ui/colors.ts` to the palette column. For epic, A5 decides between `#b55088` (stays in the palette, reads as
magenta) and keeping a violet as the one UI-only exception; see the open question in
[DESIGN.md](../DESIGN.md#open-questions).

## UI kit

Every screen is built from the same few pieces (A7), so menus drawn months apart still match.
Code: `src/ui/uiKit.ts` (keys and frame sizes), `src/ui/Panel.ts`, `src/ui/Button.ts`.

| File (`public/assets/sprites/`) | Size                       | What it is                                                                                             |
| ------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------ |
| `ui-panel.png`                  | 7x7, 9-slice, 3 px corners | A window: `262b44` fill, `3a4466` lit edge top and left, `181425` outline.                             |
| `ui-inset.png`                  | 7x7, 9-slice, 3 px corners | A sunken well (slots, bars, the price box): `181425`, lit `3a4466` lip bottom and right.               |
| `ui-button.png`                 | 4 frames of 7x7, 9-slice   | Normal, hover, pressed, disabled, left to right. Pressed swaps the light edge for a shadow at the top. |
| `ui-cursor.png`                 | 8x12                       | The mouse pointer; the tip is the top-left pixel.                                                      |
| `icon-money.png`                | 8x8                        | Gold coin, next to the money in the HUD.                                                               |
| `icon-time.png`                 | 8x8                        | Clock face, next to the run timer (drawn at 2x there, like the timer text).                            |

**9-slice** means the image is cut into a 3x3 grid: corners stay as drawn, edges and the middle
stretch. So the edges must be the same colour all along: a pattern in an edge would get smeared.
**Editing them:** open the PNG in Aseprite, keep the size and frame layout, use only palette
colours, and export over the same file. If you change the size or corner, update `PANEL_ART` in
`src/ui/uiKit.ts`.

**Text:** cream `ead4aa` for normal text, `8b9bb4` for hints and disabled labels, gold `feae34` for
money and titles, `e43b44` for warnings. The keyboard focus outline is gold too.

**Font:** [m5x7](https://managore.itch.io/m5x7) by Daniel Linssen, CC0. The game loads it as a
**bitmap font**: a PNG of white letters (tinted in code) plus an XML map, in
`public/assets/fonts/`. Use size 8 for normal text and 16 (exactly 2x) for headings, never in
between. To change font, put the `.ttf` in `art/fonts/`, point `scripts/build-font.mjs` at it and
run `node scripts/build-font.mjs`; it only works for real pixel fonts drawn on a grid.

## Naming

**Files and texture keys:** lowercase, words joined by `-`, no spaces. The Phaser texture key
is the file name without the extension.

| Kind          | File / key pattern           | Example                       |
| ------------- | ---------------------------- | ----------------------------- |
| Item icon     | `item-<item id>`             | `item-bottle-cap`             |
| Character     | `char-<name>`                | `char-player`, `char-tourist` |
| Tileset       | `tiles-<location id>`        | `tiles-beach`                 |
| Prop          | `prop-<name>`                | `prop-rock`, `prop-pier`      |
| UI piece      | `ui-<name>`                  | `ui-panel`, `ui-button`       |
| Small UI icon | `icon-<name>`                | `icon-money`, `icon-time`     |
| Rarity frame  | `frame-<rarity>`             | `frame-legendary`             |
| Effect        | `fx-<name>`                  | `fx-dirt`, `fx-sparkle`       |
| Portrait      | `portrait-<customer>-<mood>` | `portrait-collector-angry`    |

- `item-<item id>` already matches the `sprite` field in `src/data/items.ts`, so an icon
  appears as soon as a file with that name exists.
- **Animation tags** (named frame ranges inside an Aseprite file): `<action>-<direction>` in
  lowercase, directions `down`, `up`, `left`, `right`. Examples: `idle-down`, `walk-left`,
  `sweep-right`, `dig`. Actions without a direction have no suffix.
- **Folders:** source files (`.aseprite`, the palette) live in `art/`; exported PNG + JSON
  go in `public/assets/sprites/`. A2 fills in the exact export steps.

## Reference board

Games we look at for direction. Take the feeling, never the art: don't trace, copy sprites
or reuse their palettes.

| Game                                                           | What we take from it                                                                                                                                                                                            |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Graveyard Keeper](https://store.steampowered.com/app/599140/) | Top-down detailed scenes made of small tiles, earthy muted colours with warm light, collectable item icons that read clearly in an inventory grid, and a management loop wrapped in a cosy, slightly odd world. |

Add a row when a new reference comes up (owner's picks only), with one line on what to learn
from it.

## Credits

- Palette: [Endesga 32](https://lospec.com/palette-list/endesga-32) by ENDESGA.
- Font: [m5x7](https://managore.itch.io/m5x7) by Daniel Linssen, CC0 1.0 (credit not
  required, given anyway).
- When `CREDITS.md` exists (A8), list both there too.
