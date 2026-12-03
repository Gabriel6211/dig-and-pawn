# Dig & Pawn: Art guide

The rules every piece of art follows, so sprites drawn months apart still look like one game.
Decided in A1. How the art gets into the game (Aseprite export, loading in Phaser) was added
in A2: see [Getting art into the game](#getting-art-into-the-game).

If a rule here gets in the way, change the rule here first (and say why in
the PR description), then draw. Don't quietly break it in one sprite.

## Contents

1. [Palette](#palette)
2. [Sizes](#sizes)
3. [Light and shading](#light-and-shading)
4. [Outlines](#outlines)
5. [Pixel rules](#pixel-rules)
6. [Rarity colours](#rarity-colours)
7. [UI kit](#ui-kit)
8. [Drawing in code](#drawing-in-code)
9. [Naming](#naming)
10. [Getting art into the game](#getting-art-into-the-game)
11. [Maps (Tiled)](#maps-tiled)
12. [Reference board](#reference-board)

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
- **Location moods (A9):** each location leans on two or three ramps, in its tiles and its
  finds, so places feel different within the same palette. No tint is drawn over the map (it
  would take the tiles off the palette).

  | Location    | Ground                                   | Finds                                          |
  | ----------- | ---------------------------------------- | ---------------------------------------------- |
  | Beach       | warm sand, bright blue water             | modern silver, copper and gold                 |
  | Battlefield | dark green (15), mud brown (06), steel   | pale lead, rusty iron, brass (`d` `b` `Y` `s`) |
  | Ruins       | mid green (14), earth (05), bluish stone | brown bronze with green patches, silver, gold  |

  Brass has brown shadows so it doesn't read as gold (`r` `O` `Y` `y`). Old bronze is mostly
  brown: all-green bronze looked like leaves.

## Sizes

All sizes are in **game pixels** at 1x. The game is 960x540 (F8; it was 480x270, whose pixels
looked too big next to Graveyard Keeper) and scales up by whole numbers
only (see `src/systems/scaling.ts`), so 1 game pixel is always a
square block of screen pixels. Never draw art at 2x "to look sharper": it would show as
mismatched pixel sizes next to the rest.

| What                 | Size                              | Notes                                                                                                                                 |
| -------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Tiles                | **32x32**                         | Ground, water, walls. Bigger props (rocks, the pier) are made of several tiles or are 32-multiples.                                   |
| Characters           | **frame 72x72, about 65 px tall** | The player (made with Meshy AI, converted; see [The player sprite](#the-player-sprite)). Customers: same size, from an AI sheet (A6). |
| Item icons           | **24x24 art, drawn at 2x**        | A5's icons, drawn at a whole 2x since F8 (48x48 on screen). New or redrawn icons may use 48x48 art at 1x for finer detail.            |
| Upgrade icons        | **24x24 art, drawn at 2x**        | One per upgrade track (all levels share it), 48x48 in the upgrade tree's slots. Same rules as item icons (A7).                        |
| Small UI icons       | **8x8 art, drawn at 4x**          | Money, time, bag in the top band: 32x32, next to 2x text (A7). See [UI kit](#ui-kit).                                                 |
| Font                 | **m5x7**, drawn at **2x**         | Capitals 7 px, 2 px descenders; each font pixel a 2x2 block so text stays readable (F8). See [UI kit](#ui-kit).                       |
| UI frames, cursor    | **1x**                            | Windows, wells, buttons and the pointer use the finest pixels, like Graveyard Keeper's menus. See [UI kit](#ui-kit).                  |
| UI layout grid       | **multiples of 4 px**             | Padding, gaps and button heights snap to 4 (current UI: 32 px buttons, 56 px bag slots, 8 px gaps).                                   |
| Portraits (haggling) | **96x96**                         | Proposed; moved from A6 to E4, which builds the haggle screen.                                                                        |

**Item icons are 48x48 on screen** (F8): A5's 24x24 art drawn at a whole 2x, which fits the
56 px bag slot inside its 2 px rarity border. Small items (a ring, a coin) sit in the middle of
the 24x24 canvas at roughly 12–16 px; big items (a helmet, a sword hilt) use the whole canvas.
Icons are only ever drawn at whole-number scales (never 1.44x); menus that grow with the window
(UI scale, `src/scenes/layout.ts`) make the slot bigger and centre the icon in it. A later art
pass can redraw icons as 48x48 art at 1x for finer detail.

**Anchor points (origin):** characters stand on their feet: origin at the bottom-centre of the
body, so y-sorting (who's drawn in front) works by comparing feet. Tiles and icons use the
top-left; effects (`fx-`) use the centre, since they appear around a point. The code picks the
origin from the name's prefix (`spriteOrigin` in `src/systems/spriteSheets.ts`), so draw a
character's feet on the frame's **bottom row** (no empty rows below them).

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
| Characters, customers             | 1 px dark outline, as the player sprite has.                                                               |
| Item icons                        | 1 px, `181425` all round. The rarity frame is drawn by the UI around the slot, not inside the icon.        |
| Props you can touch (rocks, logs) | 1 px on the outer edge, in the darkest colour of the prop's own ramp (a "coloured outline"), not `181425`. |
| Ground tiles, water, walls        | **None.** Tiles must join seamlessly; edges come from shading changes instead.                             |
| UI panels and buttons             | 1 px, `181425`, corners chamfered (see [UI kit](#ui-kit)).                                                 |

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
  number of pixels per frame (the player walks at 2 px a frame).

## Rarity colours

Since A5 every rarity colour is a palette colour, with a darker and a lighter shade for the
frame's bevel. They live in `RARITY_RAMP` (`src/art/rarityFrames.ts`), and `RARITY_COLORS`
(`src/ui/colors.ts`) reads the base shade from there, so frames and rarity-coloured text
always match. Since A7 the other UI colours in `colors.ts` are palette colours too.

| Rarity    | Dark      | Base (the rarity colour) | Light     | Was (C3)  |
| --------- | --------- | ------------------------ | --------- | --------- |
| Common    | `#5a6988` | `#8b9bb4`                | `#c0cbdc` | `#9d9d9d` |
| Uncommon  | `#3e8948` | `#63c74d`                | `#fee761` | `#4fbf4f` |
| Rare      | `#124e89` | `#0099db`                | `#2ce8f5` | `#4a8fe7` |
| Epic      | `#68386c` | `#b55088`                | `#f6757a` | `#a45ee5` |
| Legendary | `#f77622` | `#feae34`                | `#fee761` | `#e8b23a` |

- **Epic** is `#b55088`, a magenta-purple: Endesga 32 has no bright violet, and the owner
  chose to keep the one-palette rule with no exceptions (A5).
- **Frames** (`frame-<rarity>`) are 28x28: a 2 px border around the 24x24 icon. The outer ring
  is light on the top and left edges and dark on the bottom and right (a raised bevel, lit from
  the top-left); the inner ring is the base colour; the four corner pixels are cut. The UI
  draws the frame around the icon, never inside it.
- **Legendary shine:** a light band (white in the middle) sweeps diagonally across the frame
  in about 0.6 s, then pauses 2.5 s. It only recolours frame pixels and turns off with
  "reduce motion".

## UI kit

Every menu is built from the same few pieces (A7), so screens drawn months apart still match.
Art: `src/art/uiFrames.ts`, `uiIcons.ts`, `upgradeIcons.ts` (pixel maps, see
[Drawing in code](#drawing-in-code)). Code: `src/ui/uiKit.ts` (textures and scales),
`src/ui/Panel.ts`, `src/ui/Button.ts`.

| Key                 | Art                           | What it is                                                                                                                                                                |
| ------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-panel`          | 36x36, 9-slice, 17 px corners | A window: a dark wooden frame in four bevel steps lit from the top-left, a groove, a thin brass trim, then the navy inside (`262b44`). Iron corner brackets with a rivet. |
| `ui-inset`          | 12x12, 9-slice                | A sunken well (item slots, bars, the price box): shadowed top/left, a lit lip bottom/right, `181425` inside.                                                              |
| `ui-inset-selected` | 12x12, 9-slice                | The same well lit up (`5a6988` inside, bright lip): the selected slot, shelf or upgrade, and the price box while typing.                                                  |
| `ui-tooltip`        | 10x10, 9-slice                | A small raised box for speech bubbles: too small for brackets.                                                                                                            |
| `ui-button-<state>` | 16x16, 9-slice, 4 looks       | A wooden plaque with a brass rim. `normal`, `hover` (warmer wood, brighter rim), `pressed` (bevel flipped, label drops one pixel), `disabled` (flat grey).                |
| `ui-cursor`         | 11x17                         | The mouse pointer, a cream arrow; the tip is the top-left pixel. Shown at the game's pixel size, crisp on Retina (`src/ui/cursor.ts`).                                    |
| `icon-money`        | 8x8, drawn at 4x              | Gold coin, next to the money in the HUD.                                                                                                                                  |
| `icon-time`         | 8x8, drawn at 4x              | Hourglass, next to the run timer.                                                                                                                                         |
| `icon-bag`          | 8x8, drawn at 4x              | Satchel, next to the run's bag count.                                                                                                                                     |
| `upgrade-<track>`   | 24x24, drawn at 2x            | Upgrade tree icons: bag, battery, coil, shovel, shelf, appraisal.                                                                                                         |

**9-slice** means the image is cut into a 3x3 grid: corners stay as drawn, edges and the middle
stretch. So all decoration (brackets, rivets, chamfers) lives in the corners, and every row and
column of an edge is one colour along its stretched part; a test checks this.

**Bigger windows:** menus grow with the UI scale k (`uiScale` in `src/scenes/layout.ts`). Frame
pixels are drawn `uiArtScale(k)` game pixels big (1 at 960x540, 2 from k = 1.5), and small icons
match the font's pixel size (`iconScale(k)`). Never a fraction, so everything stays crisp.

**Top band:** money, the run timer, the bag count and the pause button are one row of wooden plaques (`src/ui/hudPlaque.ts`): 2x text (block capitals in a dark well) and 3x icons, centred in a 64 px band, 16 px from the screen edges (`src/ui/hud.ts`).

**Text colours:** cream `ead4aa` for normal text, `8b9bb4` for hints and disabled labels, gold
`feae34` for money and titles, `e43b44` for warnings. No thin outlines for selection: a
selected slot or the price box being typed in switches to the lit well (`ui-inset-selected`), and a
button with keyboard focus shows its hover look.

**Menus (A15):** the title, pause, Settings, Detectors, run summary, questions and item cards use the owner's menu brief instead: the
dusk beach (`src/art/duskBeach.ts`) and block capitals (`art/fonts/block.txt`) on the title, the
leather satchel for the bag (`src/art/satchel.ts`), the blurred game behind Detectors (`src/scenes/backdrop.ts`), paper tickets with a dashed tear line (and the PAUSED stamp), and chunky
buttons (`src/ui/menuStyle.ts`). The pause button is the shop's dark blue one everywhere
(`src/ui/pauseButton.ts`).

**Font:** [m5x7](https://managore.itch.io/m5x7) by Daniel Linssen, CC0. The game loads it as a
**bitmap font**: a PNG of white letters (tinted in code) plus an XML map, in
`public/assets/fonts/`, already drawn at 2x. Use `fontSize(8, k)` for normal text and
`fontSize(16, k)` for headings, never in between. To change font, put the `.ttf` in
`art/fonts/`, point `scripts/build-font.mjs` at it and run `node scripts/build-font.mjs`; it only
works for real pixel fonts drawn on a grid.

## Drawing in code

Item icons, rarity frames and the UI kit are **pixel maps** (A5, A7), not Aseprite exports: text in
TypeScript where each character is one pixel. Boot turns them into textures with the same
keys a PNG would have (`item-<id>`, `frame-<rarity>`), so a PNG can replace any of them later
without touching the scenes.

```ts
// src/art/itemIcons.ts (beach; itemIconsBattlefield.ts and itemIconsRuins.ts for the rest), the top of 'item-penny'
'..........oooo..........',
'........oottttoo........',
'.......otttttttto.......',
'......ottsdddddtdo......',
```

- **Letters** are the palette, defined in `src/art/palette.ts`: `o` is the `#181425` outline;
  digits `1`–`5` are the steel ramp, dark to light; `W` is white; `Y`/`y` gold, `c`/`r`
  copper, `t`/`s`/`b`/`d` sand and earth, `E`/`R` red, `L`/`C`/`B` blue, `P`/`p` purple.
  `.` is transparent.
- **Edit an icon** by changing characters in its rows; every row stays 24 characters long.
  A monospace font shows the shape clearly.
- `npm test` checks every icon: 24x24, palette letters only, a closed 1 px outline (no
  coloured pixel next to a transparent one), and one icon for every item in
  `src/data/items.ts`. A new item without an icon fails the test.

- **The dig minigame (A12)** is a dial beside the player. Its rings, target arc and needle
  are drawn with Phaser Graphics in `DigScene`, in palette colours with whole-pixel widths.
  The small pieces on the item in the middle live in `src/art/digArt.ts`: the grey "?" for
  the unknown item and one crack per miss (pixel lists over the 24x24 icon).

### The player sprite

The player was generated by the owner with [Meshy AI](https://www.meshy.ai) (credit and licence
in `CREDITS.md`): a sheet of front/side/back poses plus idle, walk, detecting and digging frames,
as big 1536x864 images of "fake" pixel art (each art pixel about 7-9 screen pixels, soft edges,
white background). They were converted into `public/assets/sprites/char-player.png`:

- **Snapped to a true pixel grid:** each block of the art pixel size becomes one pixel, taking
  the block's majority colour (sampled from its middle, where AI pixels are clean); colours are
  rounded slightly to remove noise. Sheets drawn at a different zoom were sampled with a bigger
  block so he's the same size everywhere (about 65 px tall).
- **White background removed,** loose specks dropped, and each sheet split into its frames by
  connected shapes (him plus the detector in his hand), so no frame gets cut.
- **72x72 frames,** feet on the bottom row, head centred. Tags in `char-player.json`:
  `idle-down`, `idle-right`, `idle-up`, `walk-right` (6 frames), `sweep-right`,
  `dig-right`. Left-facing is right mirrored (the code sets `flipX`).
- **Shown at 2x** in the Run scene (`PLAYER_SCALE`), about 130 px tall; his pixels are 2x2
  game pixels (owner's call).
- **Smoother walk from the same frames:** frames are lined up on the jacket's centre (the AI
  draws the head less steadily), and the walk runs at 60 ms a frame so his feet keep pace with
  his 240 px/s walking speed instead of sliding.
- **Steady head on the walk:** the AI drew the head and body slightly differently in each walk
  frame. Shorter frames get a few jacket rows repeated so all six are the same height, and every
  frame gets frame 0's hair, face and neck at the same spot, with a gentle 1 px lift on the two
  passing frames (feet close together) for a natural bob. Small gaps between head and body are
  filled so the neck always connects.

**To add frames** (for example a walk up/down, which doesn't exist yet), ask the AI with the same reference image
and wording, for 4 frames in one row, then convert them the same way and add a tag. `npm test`
checks the sheet's export rules.

### Shop customers (A6)

The customers come from one AI-made sheet (`art/sprites/customers-ai-sheet.png`: the tourist,
the collector and the bargain hunter, 8 directions each, a standing and a walking row, on a dark
blurred background). `node scripts/convert-customers.mjs` turns it into
`char-tourist`, `char-collector` and `char-bargain-hunter` in `public/assets/sprites`:

- **Cut out:** the blurred background is grown from each cell's border only through small colour
  steps, so it stops at the character's sharp edge even where the black outline has a gap.
- **Shrunk to true pixels:** the AI's pixels aren't on an exact grid, so each new pixel takes the
  most common colour in the middle of a 2.45 px block (about the player's 65 px height).
- **72x72 frames,** feet on the bottom row. Tags: `idle-right` and `walk-right` (mirrored to walk
  left), `idle-up` and `walk-up` (from behind: looking into a case, going back out the door),
  `idle-down` and `walk-down` (facing you: coming in). Each walk is a step frame and the
  standing frame. The bargain hunter's walking row is cut off at the bottom of the image, so
  her walks bob her standing frame up 1 px until a new sheet gives her feet.

### Shop interior (A6)

The shop's furniture is drawn with **`PixelCanvas`** (`src/art/canvas.ts`) instead of typed rows:
`rect`, `bevel` (a box lit from the top-left) and `disc`, then `toMap()` gives the same pixel map.
Furniture is mostly straight edges, so a few lines per piece are easier to change than a 96x104
block of letters. Each piece is a function in `src/art/shopInterior.ts`; Boot makes the
`shop-<name>` textures. Characters (`src/art/customers.ts`) are typed rows, pixel by pixel.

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
| Upgrade icon  | `upgrade-<track id>`         | `upgrade-bag`, `upgrade-coil` |
| Rarity frame  | `frame-<rarity>`             | `frame-legendary`             |
| Effect        | `fx-<name>`                  | `fx-dirt`, `fx-sparkle`       |
| Portrait      | `portrait-<customer>-<mood>` | `portrait-collector-angry`    |

- `item-<item id>` already matches the `sprite` field in `src/data/items.ts`, so an icon
  appears as soon as a texture with that name exists (today a pixel map, see
  [Drawing in code](#drawing-in-code)).
- `upgrade-<track id>` matches the `icon` field of each upgrade in `src/data/upgrades.ts`;
  a test checks every track has an icon in `src/art/upgradeIcons.ts`.
- **Animation tags** (named frame ranges inside an Aseprite file): `<action>-<direction>` in
  lowercase, directions `down`, `up`, `left`, `right`. Examples: `idle-down`, `walk-left`,
  `sweep-right`, `dig`. Actions without a direction have no suffix.
- **Folders:** source files live in `art/` (`.aseprite` files in `art/sprites/`, the palette
  in `art/palette/`); exported PNG + JSON go in `public/assets/sprites/`. See below.

## Getting art into the game

The pipeline in one line: draw in Aseprite → export a **sprite sheet** (one PNG with every
frame side by side) plus a **JSON file** (where each frame is, how long it shows, and the
animation tags) → list the name in code → Phaser loads both and turns each tag into an
animation.

| Where                              | What                                                               |
| ---------------------------------- | ------------------------------------------------------------------ |
| `art/sprites/<key>.aseprite`       | The source file you edit. Commit it.                               |
| `public/assets/sprites/<key>.png`  | Exported sheet. Never edit by hand; re-export instead.             |
| `public/assets/sprites/<key>.json` | Exported data, as Aseprite writes it (Prettier skips this folder). |
| `src/data/spriteSheets.ts`         | The list of keys the game loads.                                   |

### 1. Draw

Make the file at the size from [Sizes](#sizes), with the Endesga palette loaded. For an
animation, add frames and select a range of them, then _Frame › Tags › New Tag_ and name it
per [Naming](#naming) (`spin`, `walk-left`…). Set each frame's duration (double-click the
frame number); 100–125 ms is 8–10 frames a second. Save as `art/sprites/<key>.aseprite`.

### 2. Export

_File › Export Sprite Sheet_, then set:

| Tab     | Setting                                                                                             |
| ------- | --------------------------------------------------------------------------------------------------- |
| Layout  | Sheet Type: **Horizontal Strip** (any type works; this is easiest to look at)                       |
| Sprite  | Layers: Visible layers · Frames: All frames                                                         |
| Borders | All padding **0**, Trim **off**                                                                     |
| Output  | Output File ✓ `public/assets/sprites/<key>.png`                                                     |
|         | JSON Data ✓ `public/assets/sprites/<key>.json`, format **Hash**                                     |
|         | Meta: **Tags ✓** · Item Filename: **`{frame}`** (replace the default `{title} {frame}.{extension}`) |

**`{frame}` matters:** Phaser finds an animation's frames by their number (`"0"`, `"1"`…).
With Aseprite's default names (`coin 0.aseprite`) the sprite loads but every animation is
empty. The test below catches it.

Aseprite remembers these settings per file, so the next export is just _Export_. From a
terminal (macOS and Windows; on Windows the program is `Aseprite.exe`) the same export is:

```bash
aseprite -b art/sprites/<key>.aseprite \
  --sheet public/assets/sprites/<key>.png --sheet-type horizontal \
  --data public/assets/sprites/<key>.json --format json-hash \
  --filename-format '{frame}' --list-tags
```

**LibreSprite** (the free fork of an older Aseprite) has the same _Export Sprite Sheet_
dialog with fewer options. It hasn't been tried with this pipeline yet; if its JSON lacks
`frameTags` or the frame names are wrong, `npm test` says so.

### 3. Add it to the game

1. Add the key to `SPRITE_SHEETS` in `src/data/spriteSheets.ts`. `PreloadScene` loads every
   listed sheet with `this.load.aseprite(key, png, json)`.
2. Show it in a scene:

   ```ts
   import { addAsepriteSprite } from './sprites';

   // Origin from the name's prefix; plays the "spin" tag on a loop.
   addAsepriteSprite(this, x, y, 'fx-coin-spin', 'spin');
   ```

   Under the hood that calls Phaser's `sprite.anims.createFromAseprite(key)`, which makes one
   animation per tag on that sprite only, so two characters can both have `walk-left`. Play
   another tag later with `sprite.play('walk-left')`.

3. Run `npm test`. `src/systems/spriteSheets.test.ts` checks every exported JSON: the name
   follows [Naming](#naming), `meta.image` matches, frames are named `0, 1, 2…`, frame sizes
   match their kind (items 24, characters 32, small icons 8, portraits 48), every frame has a
   duration, and tags are lowercase with dashes and point at real frames. It also fails when a
   JSON in the folder isn't listed in `SPRITE_SHEETS`, or the other way round.

### Later: a texture atlas

Each sheet is one download, which is fine for a few dozen files. When there are many small
static images (one icon per item, so 100+), pack them into one **texture atlas** (a single big
PNG plus a JSON map of where each image is) with
[free-tex-packer](https://free-tex-packer.com/), output format _Phaser 3_, and load it with
`this.load.atlas`. Pack static icons only; animated sheets stay as Aseprite exports so their
tags keep working. Not set up yet: do it when item icons arrive (A5) or the loading bar gets
noticeably slow.

### The test sprite

`fx-coin-spin` (a 4-frame spinning coin on the shop wall, above the door) was made in A2 to
prove the pipeline. Aseprite wasn't installed then, so it was **generated by a script in
Aseprite's export format**, not exported from Aseprite, and has no `.aseprite` source. Redraw
it in Aseprite (16x16, one `spin` tag), save it as `art/sprites/fx-coin-spin.aseprite`, export
over the two files, and the game picks it up. Remove it when real art replaces it.

## Maps (Tiled)

A **tile map** is a grid where every cell shows one tile from a **tileset** (one PNG with all
the tiles side by side). Maps are made in [Tiled](https://www.mapeditor.org/) (free, macOS and
Windows) and saved as Tiled's JSON format (`.tmj`), which Phaser loads directly (A4).

| Where                                  | What                                                                 |
| -------------------------------------- | -------------------------------------------------------------------- |
| `public/assets/maps/<location id>.tmj` | The map. Open it in Tiled, edit, save. Prettier skips this folder.   |
| `public/assets/maps/tiles-<id>.png`    | The tileset image, 32x32 tiles, 8 per row.                           |
| `src/data/maps.ts`                     | The list of maps the game loads, by location id.                     |
| `src/systems/tiledMap.ts`              | Reads collision, spawn areas and animations; tested on the real map. |

**Layers** (names matter, the game looks them up):

| Layer        | Kind         | What goes on it                                                                                      |
| ------------ | ------------ | ---------------------------------------------------------------------------------------------------- |
| `ground`     | Tile layer   | Every cell filled: sand, wet sand, surf, water.                                                      |
| `decoration` | Tile layer   | Drawn on top: rocks, driftwood, shells, the pier. Empty cells show the ground.                       |
| `collision`  | Object layer | **Rectangles** you can't walk through. Tiles are only paint: a rock without a rectangle is walkable. |
| `spawns`     | Object layer | **Rectangles** where targets may be buried, plus one **point** named `player-start`.                 |

Rules (`npm test` checks them on every map): collision and spawn shapes are plain rectangles
(no ellipses or polygons); spawn areas stay 64 px from the map's edges; the player's start is
not inside anything solid; every water cell is covered by collision except under the pier.

**The tileset stays embedded in the map** (Tiled: _Map › Embed Tileset_ if you ever export it):
Phaser can't load a tileset saved as its own `.tsx`/`.tsj` file.

**Animated tiles** (the waves) are set in Tiled's tileset editor (_Tile Animation Editor_):
four frames per tile, 250–300 ms each. Phaser 3 doesn't play them by itself; `RunScene` does.

**The maps** (P4, made by the owner; each 120x68 tiles, one tileset per map named after the
location id, 8 tiles per row):

| Map           | Tileset                               | Animated tiles         |
| ------------- | ------------------------------------- | ---------------------- |
| `beach`       | `tiles-beach.png`, 256x928, 225 tiles | deep and shallow water |
| `battlefield` | `tiles-battlefield.png`, 256x416, 101 | none                   |
| `ruins`       | `tiles-ruins.png`, 256x352, 82 tiles  | the pool's water       |

Tall props (palms, columns, statues) are on the `decoration` layer, drawn under the player. If
walking over a palm's crown looks wrong, split their tops into a layer drawn above the player.

## Reference board

Games we look at for direction. Take the feeling, never the art: don't trace, copy sprites
or reuse their palettes.

| Game                                                           | What we take from it                                                                                                                                                                                            |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Graveyard Keeper](https://store.steampowered.com/app/599140/) | Top-down detailed scenes made of small tiles, earthy muted colours with warm light, collectable item icons that read clearly in an inventory grid, and a management loop wrapped in a cosy, slightly odd world. |

Add a row when a new reference comes up (owner's picks only), with one line on what to learn
from it.

## Credits

- Palette: [Endesga 32](https://lospec.com/palette-list/endesga-32) by ENDESGA. Also listed
  in `CREDITS.md`.
- Font: [m5x7](https://managore.itch.io/m5x7) by Daniel Linssen, CC0 1.0 (credit not
  required, given anyway). Also in `CREDITS.md`.
