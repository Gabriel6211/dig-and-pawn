# Pawn Shop screen – UI redesign brief

Implement this redesign of the main Pawn Shop screen. Reference image: `pawnshop-ui-redesign.png`.
`pawnshop-ui-mockup.html` holds exact colors and pixel positions (it's a mockup, not runtime code; ignore its `<x-dc>` / `DCLogic` wrapper).
Reference canvas: 1600×900. Scale everything proportionally to the game's resolution.
Keep the existing sprites and pixel art. Render all sprites with nearest-neighbour filtering (no smoothing).

---

## 1. Layout overview

```
+--------------------------------------------------------------------+ y=0
| [coins $270 | ☀ Day 2]     [ PAWN SHOP ]   [Skill tree][Detector][II]|
|                                                                     |
|  clock      case   case   case   case(locked)            door       |
|  keeper+reg  1      2      3      4                    (CLOSED sign)|
|          [ ● Shop is closed — stock your shelves, then open up ]    |
+=====================================================================+ y=470 (6px dark + 4px gold line)
| STORAGE (560w)        | ITEM INSPECTOR (560w)  | TODAY (400w)       |
|                       |                        |                    |
+--------------------------------------------------------------------+ y=880
  margins 20px, gaps 20px, panel height 384px
```

- Scene (top): 0–470px. Bottom tray: panels start at y=496.
- Panels: bg `#1d2440`, padding 18px, "pixel frame" border (see §6).

## 2. HUD (on top of the scene)

**Top-left: one wooden plaque** (replaces the separate coin + day boxes)

```
+-----------------------------------------+
| [coin stack] [ $270 ] |  ☀  Day 2       |
+-----------------------------------------+
```

- Plaque bg `#6e3b2e`, height 60.
- Money sits in a dark inset box `#1a0f0a`, gold text `#f5c542`, ~32px bold, prefixed with `$` (same currency symbol as prices).
- 3px divider `#3a1912`, then sun icon + "Day N" in `#f3e6c8`.

**Top-center:** a "PAWN SHOP" sign hanging from two short gold chains, wood `#6e3b2e`, gold text with a dark drop shadow.

**Top-right:** buttons `[Skill tree]` `[Detector]` (wood `#6e3b2e`, icon + label), then a square Pause button (`#1a2038`).
→ Upgrades and Detector move OUT of the bottom bar into the HUD. They're meta menus, not daily actions.

## 3. Scene

Layers from back to front:

1. Wallpaper 0–296: `#1c3832` with vertical stripes `#234339` (3px every 14px).
2. Wainscot: 8px rail `#8a4a36`, then a 60px panel band `#57291f`/`#6a3528`, then a 6px dark line `#3a1912`.
3. Floor 364–470: `#6b3527` with brick lines `#5a2a1f`; slightly darker at the top and bottom edges.

**Counter (left)**

- IMPORTANT: split the current keeper sprite into **shopkeeper** and **register**.
- The shopkeeper stands behind the counter; his bottom part is hidden by the counter.
- Register: use `register_back_16x15.png`, which shows the BACK of the machine (keys face the shopkeeper). The green customer display faces the player.
  - Size it to about half the shopkeeper's width.
  - Place it on the counter, to the right of the shopkeeper.

**Display cases** (4 slots, 150px wide, 40px apart, centered)

```
  ==============        wood cap #8a4a36
 | velvet       |       glass: wood frame #6b3527, velvet #4a2a5e,
 |   (item)     |       2 faint diagonal white reflection stripes
 |  [cushion]   |       cushion #8a4a9a; item sits on it, with a glow in its rarity color behind it
  ==============
 |  [ drawer ]  |~~+-----+   cabinet #5a2c22, 2 drawers with brass knobs #d9a441
 |  [ drawer ]  |  | $75 |   price: cream paper tag #f1e4c8 on a string, rotated -6°,
  |_|        |_|   +-----+   dark brown text
```

States:

- **Stocked:** item on the cushion + rarity glow + hanging price tag.
- **Empty:** dashed "+" drop target on the velvet. On the cabinet, an "EMPTY" plate: dark `#1a0f0a`, 3px brass rim `#d9a441`, cream bold text.
- **Locked** (progression hook, optional): darkened case with a lock icon. Plate reads "Unlock in" (grey) / "Skill tree" (gold).
- RULE: never draw text directly on wood or textures. Always put a solid plate behind it.

**Door (right):** add a hanging OPEN/CLOSED sign (cream card, red "CLOSED" / green "OPEN").

**Floor hint ribbon (center):** dark translucent bar with a red dot: "Shop is closed — stock your shelves, then open up". Hide it once the shop is open, or reuse it for short contextual hints.

## 4. Bottom tray

### 4a. Storage (left, 560w)

- Header: "STORAGE" + capacity "6 / 21"; a "Sort: Newest ▾" dropdown on the right.
- Rarity filter chips: `All 6` (selected = cream bg, dark text), then one chip per rarity with a colored square + count.
- Grid: 7 columns × 3 rows, slots 68px tall, 8px gap.
  - Filled slot: dark `#121729`, 3px inner border in the rarity color, plus a 5px rarity bar along the bottom.
  - Selected slot: cream inner border + outer rarity border + soft rarity glow.
  - Empty slot: `#151a30` with a faint 2px border.
- Footer: hint text "Drag an item onto a shelf, or select it" + a small outlined "Sell junk (N)" button, disabled when N = 0.
  (This replaces the full-width "No junk in storage" button.)

Rarity colors:

| rarity    | color     |
| --------- | --------- |
| legendary | `#f7a531` |
| epic      | `#e0559a` |
| rare      | `#3fa9f5` |
| uncommon  | `#59c135` |
| common    | `#9aa3b8` |

### 4b. Item inspector (center, 560w)

```
+----------+  Spanish Escudo            (32px, #fff1d6)
| [sprite] |  [LEGENDARY]               (chip: rarity bg, dark text)
|  160x160 |  CONDITION      Good · 90%
| rarity   |  ▮▮▮▮▮▮▮▮▮▯                (10 segments, #8bd450 / #2b3458)
| frame +  |  +-------------------------------+
|  glow    |  | EST. VALUE  ???  [Appraise·$150] |
+----------+  +-------------------------------+
+--- DISPLAY IN SHOP ---+  +--- SELL TO DEALER ---+
| [-] $ [ Set price ] [+]|  | $514  instant cash   |
| [   TO SHELF (gold)  ] |  | [   Sell now (wood) ] |
+------------------------+  +----------------------+
```

- Button hierarchy: **To shelf** = primary (gold `#f5b53a`, dark text). **Sell now** = secondary (wood). **Appraise** = tertiary (small, `#2b3458`).
- Once appraised, "???" becomes the real value.

### 4c. Today (right, 400w)

- Header "TODAY" + "Shelves 1 / 3 stocked".
- Two big buttons, 136px tall each:
  - **Open shop**: gold `#f5b53a`, door icon, subtitle "Let customers in". While the shop is open it becomes "Close shop".
  - **Go detecting**: blue `#2f6fae`, detector icon, subtitle "Start a new run".

## 5. Typography

- UI font: a pixel font. The mockup uses **Pixelify Sans** for text and **Silkscreen** for small uppercase labels. The game's current pixel font is also fine.
- Small labels: uppercase, letter-spacing ~0.06em, color `#9fa8c8`.
- Main text color: `#f3e6c8`. Gold accents: `#f5c542`.

## 6. Pixel frame style (used on panels and buttons)

- 3px solid outer outline `#0a0d18`
- 3px inner top highlight (white at ~14% opacity)
- 4px inner bottom shadow (black at ~35% opacity)
- No rounded corners.

## 7. Suggested implementation order

1. Restructure the layout: scene height, tray with 3 panels, 20px margins.
2. HUD: money/day plaque, move Skill tree + Detector to top-right.
3. Bottom-right: Open shop / Go detecting buttons (remove the old bottom bar).
4. Inspector panel with the new button hierarchy.
5. Storage: rarity borders and bars, filters, Sell junk button.
6. Scene: new display cases with states and price tags.
7. Scene: split the keeper/register sprite, place `register_back`.
8. Door sign and floor hint ribbon.
