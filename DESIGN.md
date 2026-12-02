# Dig & Pawn: Design

The living design document. **Every session reads this first.** It is the source of truth for
_how the game works_; the [roadmap](https://claude.ai/artifact/FLvS2VMBbaX5MWgbtYVM7i) is the
source of truth for _what to build next_.

How to read the tags:

- **Decided**: settled. Change it only with a new row in the [Decisions log](#decisions-log).
- **Proposed (task)**: the current plan, written in the roadmap. The task that builds it may
  change it; when it does, update this section and log the decision.
- **TBD**: not designed yet. See [Open questions](#open-questions).

All numbers are starting values for balancing, not final. Once they exist in code, the code
(`src/data/balance.ts`) wins and this document describes the intent.

## Contents

1. [Pitch](#pitch)
2. [Core loop](#core-loop)
3. [Run (detecting)](#run-detecting)
4. [Dig minigame](#dig-minigame)
5. [Bag](#bag)
6. [Run summary](#run-summary)
7. [Rarity](#rarity)
8. [Items & condition](#items--condition)
9. [Pawn shop](#pawn-shop)
10. [Upgrades](#upgrades)
11. [Locations](#locations)
12. [Art direction](#art-direction)
13. [Tech notes](#tech-notes)
14. [Glossary](#glossary)
15. [Open questions](#open-questions)
16. [Decisions log](#decisions-log)

## Pitch

**Decided.** A pixel-art incremental (idle-ish) metal detecting game, played in the browser.
You run a small pawn shop that you stock with things you dig up yourself with a metal detector.
You start with nothing (a cheap detector, a small bag, an empty shelf) and improve everything
bit by bit, until you are digging up legendary relics on a shipwreck coast and haggling with
collectors over them.

What should make it fun:

- **The hunt:** following a beep and never knowing what is down there.
- **Care vs speed:** the run timer keeps ticking, but digging carelessly breaks the item.
- **The shop game:** choosing a price, reading customers and haggling for a big sale.
- **Visible growth:** each upgrade changes how a run or a shop day feels, not just a number.

## Core loop

**Decided.**

1. **Pick a location.** Locations unlock by tier: beach first, later parks, farm fields, river
   banks, old battlefields, ruins, shipwreck coast. Better locations hide more valuable items.
2. **Go detecting.** A timed run (60 s at the start). Walk around; the detector signals hidden
   targets.
3. **Dig.** On a target, a dig minigame starts. Difficulty depends on depth and ground. Digging
   badly damages or breaks the item, lowering its value.
4. **Bag it.** Found items go into a bag with limited slots. When it's full, drop something to
   make room.
5. **Stock the shop.** Back at the pawn shop, put items on display shelves at a price you choose.
   Too high and nobody buys; too low and it sells fast for less. Passive sales happen when you
   open the shop after each run.
6. **Haggle.** For expensive items a client may negotiate: it can earn a lot, or make the client
   angry enough to leave.
7. **Upgrade.** Spend money in the upgrade tree: better detectors, dig tools, a bigger bag, shop
   expansions and new locations. Then go back to step 1.

Screen flow (**Decided**, F4): Boot → Preload → Shop (the hub) → Location select → Run → Run
summary → Shop. The HUD is an overlay scene drawn on top of all of them. Dig is an overlay on Run
(**Decided**, C4). Upgrades is opened from the Shop and returns to it (**Decided**, C9). **Pause**
is an overlay over everything, opened with P or the HUD's pause button from the Shop on
(**Decided**, A8; see [Audio](#audio)). **Confirm** is a yes/no overlay on Run (**Decided**, C10;
see [Ending a run early](#ending-a-run-early)).

## Run (detecting)

The active part of the game.

- **Decided:** a run is timed, 60 s at the start. **(C9)** Fresh Batteries add 15 s per level (up to 105 s).
- **Decided (C1):** the beach is 3840x2160 (4x the screen; 1920x1080 before F8): sand, the sea along the bottom edge
  (you can't walk in) and a few rocks and driftwood logs. Move with WASD or arrow keys at
  120 px/s; diagonals are not faster. The camera is locked to the player (no lag) and stops at the map edges. The HUD shows time left (top centre, red in the last 10 s) and bag slots used.
  **(A3)** The player collides with a box around the feet only (36x12), and their position is
  where they stand: the detector reads, and you dig, at the feet.
  The run ends when time hits 0 or you end it early (**(C10)** the "End run" button or Esc,
  after a confirm; see below), then the Run summary shows. Click-to-move for
  touch is not built yet (see [Open questions](#open-questions)).
- **Decided (A4):** the beach is a tile map made in Tiled (`public/assets/maps/beach.tmj`,
  120x68 tiles of 32 px = 3840x2176): dry sand, wet sand, surf, shallow and deep water with
  animated waves, rocks, driftwood, shells and a wooden pier you can walk out on. What you can't
  walk through comes from the map's `collision` layer (rectangles over the sea, rocks and logs),
  and the run starts at its `player-start` point. Maps are listed in `src/data/maps.ts`; how to
  edit them is in [docs/ART.md › Maps](docs/ART.md#maps-tiled).
- **Decided (C1):** the run length comes from `runDurationMs(state)` (`src/systems/run.ts`), not a
  saved field, so upgrades (C9) change it in one place.
- **Decided (C2):** each run buries the location's `targetCount` targets (12 on the Beach) at
  random free spots: **(A4)** only inside the map's spawn areas (rectangles on its `spawns`
  layer, picked in proportion to their size), not within 20 px of anything on the `collision`
  layer, at least 256 px apart (more than the detector radius), and
  not within 240 px of the player's start. Spawn areas keep 64 px from the map's edges and stay
  off the pier; a test checks the beach map follows these rules. Each has a depth of 2–60 cm, more often shallow
  (about 70% within 30 cm), and its item is rolled at spawn by `rollTarget()` (C3). A new seed
  each run, logged to the console. Code: `spawnTargets()` in `src/systems/detector.ts`.
- **Decided (C2):** the detector has a **radius** (96 px, 6 tiles) and a **max depth** (30 cm),
  from `detectorStats(state)` so upgrades (C9, P2) change them in one place. **(P2)** These
  are now the starting model's numbers; the equipped model sets them (see
  [Detectors](#detectors)). **(C9)** Deeper Coil
  adds 10 cm max depth per level (up to 60 cm). Signal strength
  (0–1) = distance falloff × depth falloff: distance falls in a straight line from 1 on top of
  the target to 0 at the radius; depth falls from 1 at the surface to 0.25 at max depth
  (`DETECTOR_DEPTH_FALLOFF` = 0.75). Deeper than max depth gives no signal at all. The detector
  follows the **strongest** target, not the sum. A deep target peaks lower and its signal changes
  less per step, so it is harder to pinpoint. Numbers are in `src/data/balance.ts`.
- **Decided (C2):** feedback is a signal meter in the HUD (bottom right, gold when you can dig) and
  a beep generated with the Web Audio API (`src/audio/beeper.ts`): about 1 beep a second at
  300 Hz for a faint signal, up to 10 a second at 1200 Hz on top of a shallow target. **M**
  mutes it; the choice is saved in `settings.muted`. **(A8)** M now mutes all sound, and the
  beep's tone colour changes with the detector tier (see [Audio](#audio)).
- **Decided (C2):** press **Space** (or click) within **24 px** (12 px before F8) of the strongest target to dig it.
  **(C4)** This opens the [dig minigame](#dig-minigame); afterwards the item's name and condition
  float up in its rarity colour. **(C6)** A find goes into the [bag](#bag).
- **Debug (C2):** F9 → **Show targets** draws each target with its depth; targets deeper than the
  detector reaches are grey. **(A4)** It also outlines the map's spawn areas in green and its
  solid areas in red.
- **Decided (P2):** better detectors add features. **Discrimination:** junk stays buried but
  gives no signal at all (no beep, no meter, no "Space: dig"), so you stop wasting digs on
  bottle caps. **Target ID:** a gold "ID: GOLD" line above the signal meter names the
  strongest target's metal (`material`: iron, copper, silver, gold, other) once the signal is
  at least 35% (`TARGET_ID_MIN_SIGNAL`); weaker, it shows "ID: ?". A target at max depth peaks
  at 25%, so it never shows. Code: `readDetector` and `targetIdGuess` in
  `src/systems/detector.ts`. F9 → Show targets greys out junk the detector ignores. A
  pinpointer is not built (see the roadmap follow-ups).
- **Proposed (P8, optional):** a daily modifier makes runs differ (low tide exposes more targets,
  softer ground after rain, rare hot spots).

### Ending a run early

**Decided (C10).** So you never wait out the clock with nothing left to do.

- An **"End run"** button sits in the run's top band, just left of the bag count. It and **Esc**
  open a small question over the run: "End the run now? Your bag is kept." with **Yes** / **No**,
  so a misclick doesn't end it. Esc (or No) closes it. Yes ends the run exactly like the
  timer does: the bag goes to the backroom and the summary shows.
- **Bag full:** when a find takes the last slot, the same kind of question asks "Bag full - head
  back?" with **Head back** / **Keep looking**. It asks once, when the bag fills; swaps keep the
  bag full, so it doesn't ask again. Rule: `becameFull()` in `src/systems/bag.ts`.
- **Not during a dig.** While the dig, the bag or a question is open, the button is greyed out
  and Esc keeps its job inside that overlay (give up the dig, close the bag). Chosen over "end
  the run as a failed dig" so one Esc never does two things.
- The question ignores presses in its first 0.3 s (like the full-bag choice), so mashing Space
  at the end of a dig can't answer it. The run clock keeps ticking while it's open (like the
  dig and the bag); P pauses.
- Code: `src/scenes/ConfirmScene.ts` (the question), `RunScene.askEndRun()`.

## Dig minigame

**Decided (C4).** A **timing bar**, the owner's design. Code: `src/systems/dig.ts` (rules, tested)
and `src/scenes/DigScene.ts` (drawing, input). Numbers in `src/data/balance.ts`.

- **Where:** pressing Space on a target opens the dig as an overlay on top of the run (the beach
  dims behind it). The target leaves the map as soon as the dig opens: found, broken or
  abandoned, it's gone, so you can't give up on a bad dig and retry it.
- **The run clock keeps ticking** during a dig: speed vs care. If time runs out mid-dig, the dig
  is lost with the run.
- **How it plays:** a bar with a coloured target zone (in the item's rarity colour) and a cursor
  that **bounces back and forth without ever stopping**. Press **Space** (or click) while it's
  inside the zone: a **hit**. Pressing outside it is a **miss**. Letting the cursor pass
  through the zone without pressing costs nothing: it bounces back for another try. Hit or
  miss, the **next step starts at once**: a smaller zone appears ahead of the cursor (at least
  0.25 of the bar of travel away, counting bounces, so there's time to react) and the cursor
  speeds up. No pause between steps.
- **Steps by rarity:** common 3, uncommon 4, rare 5, epic 6, legendary 7 (`DIG_STEPS`). Rarer
  finds are worth more, so they take more skill.
- **Each step:** the zone is 0.2 of the bar at first and 15% smaller every step; the cursor
  crosses the bar in 1.4 s at first and is 15% faster every step. By step 7 the zone is 0.08
  of the bar and the cursor crosses in 0.6 s.
- **The opening press doesn't count:** the dig ignores any key or click from before it opened,
  so the Space that starts a dig is never taken as the first step's press.
- **Condition by misses:** 0 misses = 100, 1 = 65, 2 = 30, and the **3rd miss breaks the item:
  it's lost**, and the dig ends at once. Feedback: "Miss! -35", a low tone, a small screen shake
  (off with "reduce motion"), a red dot in the step row and the condition bar.
- **Gear:** `digTools(state)` gives a target-width and a cursor-speed multiplier. **(C9)** Better
  Shovel makes every target zone 15% wider per level (×1.45 at level 3; a zone never exceeds half
  the bar). Cursor speed isn't upgraded yet.
- **Controls:** Space or click to press, Esc to give up. The result handed back to the run is
  `{ condition 0–100, abandoned }`; the run shows "<item> 65%", "<item> broke!" (not counted) or
  "Gave up".
- **Length:** a player who presses as soon as the cursor reaches each zone takes about 2.7 s for
  a common item and longer for each rarity (about 5.4 s for legendary); a test checks this
  (`dig.test.ts`).
- **Not used (yet):** depth and ground hardness don't change the dig. Item fragility doesn't
  either; condition depends only on misses.

## Bag

**Decided (C6).** Rules in `src/systems/bag.ts` (tested), overlay in `src/scenes/BagScene.ts`, item
card in `src/ui/itemCard.ts`.

- The bag has limited slots: `bagSize(state)`, **6 at the start** (`GameState.bagSize`) plus 2 per
  Bigger Bag level (C9, up to 12). It never holds more than its size: `addItem` refuses an item
  when it's full.
- The bag belongs to the run: it starts empty every run. **(C7)** When the run ends, its items move
  to the shop's backroom (see [Run summary](#run-summary)).
- A successful dig turns the target's `ItemDef` into an `ItemInstance` (uid, condition, location,
  day). If there's room it goes straight in and an **item card** (name in its rarity colour, rarity,
  condition, and what the price notebook knows of its value, see
  [Pricing](#pricing-and-the-price-notebook)) shows bottom right for 2 s while you keep walking.
- **Bag full:** the bag opens with the new find's card. Click a bag item (or select it with the
  arrows and press Space/Enter) to drop it; the new item takes its slot. "Discard new" (or Esc)
  leaves the new find behind. The cheapest bag item is selected first. Presses in the first 0.3 s
  are ignored so mashing Space at the end of a dig can't drop something by accident.
- **Tab or I** opens the bag view during a run: a 4-column grid of slots with rarity-coloured
  borders; hover or arrow keys select a slot and its card shows as the tooltip. Tab, I or Esc
  closes it.
- **The run clock keeps ticking** while the bag is open (like the dig): walking stops, time doesn't.
  If time runs out during the full-bag choice, the new find is lost.
- The card's condition shows its label (C5), e.g. "Good 65%". **(E5)** Its last line is the
  value: "Value ~$X" for common and uncommon; for rare and better "Value ???", or the appraisal
  range ("Est. $40-$95") once you own Appraisal 1, or "Value $X" once an expert has appraised the
  item (see
  [Appraisal](#items--condition)). The price notebook is in the shop panel.
- **(E5)** The full-bag choice selects the item that _looks_ cheapest first (a range counts as
  its middle), so the pick doesn't give a hidden value away.

## Run summary

**Decided (C7).** Rules in `src/systems/runSummary.ts` (tested), screen in
`src/scenes/RunSummaryScene.ts`. Effects ("juice") come later in A10.

- **When the run ends** (time up, or ended early, C10), `finishRun()` moves the bag's items to
  `GameState.backroom`, adds 1 to the day and counts the run in `stats` (`runs`, `itemsFound`).
  This happens **before** the summary shows, and the scene change autosaves, so reloading on the
  summary screen can't lose the finds.
- **One run = one day.** Every run advances the day by one, whether you found anything or not.
- The summary lists the bag's items **rarest first** (same rarity: most valuable first): name in
  its rarity colour, condition label and %, and **(E5)** its value as the cards show it ("Value
  ~$X", "Est. $40-$95" or "Value $X"). Under the list: how many went to the backroom. More than
  8 rows shows "+N more". No total.
- **(C10) Ended early:** a run ended with the button or Esc shows "Ended early - 0:23 left" on the
  "to storage" line (`endedEarlyText()`). No reward or penalty for it in v1; a small bonus could
  come later.
- **Run stats:** targets dug (digs finished, broken ones included; give-ups don't count) and items
  broken.
- "Back to shop" (click, Enter or Space) returns to the Shop, where the finds wait in the
  backroom (see [Backroom and quick sell](#backroom-and-quick-sell)).

## Rarity

**Decided:** every item has exactly one of five rarities. **Decided (C3):** colours, used
everywhere in the UI from one shared constant, `RARITY_COLORS` in `src/ui/colors.ts`
(`rarityCss()` for HTML). **Decided (A5):** the colours are Endesga 32 palette colours, read
from the rarity frames' `RARITY_RAMP` (`src/art/rarityFrames.ts`), so text, frames and the dig
zone always match. **Decided (F6):** value multipliers, in `RARITY_MULTIPLIER`
(`src/data/balance.ts`), used by `estimatedValue` (see [Value](#items--condition)); starting
values, tune freely:

| Rarity    | Colour                   | Multiplier |
| --------- | ------------------------ | ---------- |
| Common    | Grey `#8b9bb4`           | ×1         |
| Uncommon  | Green `#63c74d`          | ×2         |
| Rare      | Blue `#0099db`           | ×5         |
| Epic      | Magenta-purple `#b55088` | ×12        |
| Legendary | Gold `#feae34`           | ×30        |

- **Decided (C3):** `rollTarget(location, depthCm, modifiers, rng)` in `src/systems/loot.ts`
  rolls what a target holds, in this order:
  1. **Junk** with chance `junkRatio × (1 − discrimination) × (1 − depthCm / JUNK_FADE_DEPTH_CM)`
     (discrimination 0–1, so 0.5 halves junk; `JUNK_FADE_DEPTH_CM` = 40 in `balance.ts`). Junk
     sits near the surface: on the Beach about 38% at 10 cm, 13% at 30 cm, none from 40 cm down.
     Only junk buried at that depth can drop.
  2. A **rarity** by the location's weights, each multiplied by
     `1 + DEPTH_RARITY_SHIFT × depthCm × rank` (rank 0 = common … 4 = legendary,
     `DEPTH_RARITY_SHIFT` = 0.06 in `balance.ts`). At 30 cm rare is 4.6× and legendary 8.2× as
     likely as at the surface: **deeper means rarer**.
  3. An **item** of that rarity whose `depthRange` contains the depth, each equally likely. If
     none of that rarity fits, the one buried closest to that depth.
- **Decided (C3):** the depth fit in step 3 is a preference, not a filter. A first version left
  out every rarity with nothing at that depth, but the Beach items' depth ranges barely overlap,
  so depth alone picked the rarity (55 cm gave 100% legendary, 30 cm no commons). Rolling rarity
  first keeps the location's weights meaningful.
- **Decided (C3):** the depth effect must be easy to feel: with the first numbers (shift 0.02, no
  junk fade) 10 cm and 30 cm looked the same in Roll 1000. Junk fading and a 0.06 shift make
  30 cm clearly better (a test checks it).
- **Decided (C3):** it returns the `ItemDef`, not an `ItemInstance`. A target stores the def; the
  dig sets condition and the bag creates the instance.
- Press F9 → **Roll 1000** to see Beach counts per rarity at 10, 30 and 55 cm.
- Each location's loot table sets its own rarity weights, so better locations drop better items.

## Items & condition

**Decided (F6)**: items are data, not code. Types in `src/types/items.ts`, data in
`src/data/items.ts`. Two shapes:

**ItemDef**: what an item _is_. One entry per kind of item, never changes at runtime.

| Field         | Type                                          | Meaning                                                   |
| ------------- | --------------------------------------------- | --------------------------------------------------------- |
| `id`          | string                                        | Unique, kebab-case (`gold-chain`).                        |
| `name`        | string                                        | Shown to the player.                                      |
| `description` | string                                        | Flavour text for the item card.                           |
| `rarity`      | `common` `uncommon` `rare` `epic` `legendary` | See [Rarity](#rarity).                                    |
| `baseValue`   | number ($)                                    | Before rarity, condition and player modifiers.            |
| `material`    | `iron` `copper` `silver` `gold` `other`       | For target ID (P2).                                       |
| `depthRange`  | `[min, max]` cm                               | How deep it can be buried. Deeper means harder digs.      |
| `fragility`   | 0–1                                           | How much a tool hit damages it in the dig.                |
| `locationIds` | location ids                                  | Where it drops. Must match those locations' loot tables.  |
| `sprite`      | string                                        | Texture key of its icon (`item-<id>`).                    |
| `junk`        | boolean, optional                             | Trash rolled by the location's junk ratio. Always common. |
| `setId`       | string, optional                              | Collection set (P6).                                      |

**ItemInstance**: one item you _found_, stored in the save.

| Field       | Type        | Meaning                                         |
| ----------- | ----------- | ----------------------------------------------- |
| `uid`       | string      | Unique per find, so two identical rings differ. |
| `defId`     | item id     | Which ItemDef it is.                            |
| `condition` | 0–100       | Set by the dig. 0 = broken.                     |
| `foundAt`   | location id | Where it was dug up.                            |
| `foundDay`  | number      | In-game day it was found.                       |

**Junk** (**Decided (F6)**): ordinary common items with `junk: true` and a value of $1–2
(bottle caps, pull tabs, foil). The flag lets the loot roll pick junk first (by the location's
junk ratio) and lets discrimination filter it out later. The Beach has 20 items: 6 junk, 5 common,
3 uncommon, 3 rare, 2 epic, 1 legendary.

**Validation** (**Decided (F6)**): `validateContent()` (`src/systems/contentValidation.ts`) checks
the data and a test runs it on every `npm test`: ids are unique, every referenced id exists, items
and loot tables agree, each rarity a location can drop has at least one non-junk item, a location
with a junk ratio has junk, and numbers are in range. Adding content that breaks a rule fails CI.

**Condition** (**Decided (C5)**): 0–100, set by the dig. `conditionLabel(condition)` in
`src/systems/value.ts` names it; the thresholds are `CONDITION_LABEL_MIN` in `balance.ts`.

| Label   | Condition | Value kept | C4 dig outcome                                         |
| ------- | --------- | ---------- | ------------------------------------------------------ |
| Mint    | 95–100    | 93–100%    | Clean dig (100)                                        |
| Good    | 75–94     | 65–92%     | None yet (cleaning, P3)                                |
| Worn    | 45–74     | 30–64%     | 1 miss (65)                                            |
| Damaged | 1–44      | 5–29%      | 2 misses (30)                                          |
| Broken  | 0         | 5% (scrap) | 3 misses: the item is lost, so nothing reaches the bag |

**Value** (**Decided (C5)**): one function, `estimatedValue(item, modifiers)` in
`src/systems/value.ts`. Every system that needs a price (shop, haggling, balancing) calls it, so
the numbers can't drift between files:

```
value = baseValue × RARITY_MULTIPLIER[rarity] × conditionCurve(condition) × sellPriceMultiplier
conditionCurve(c) = max(SCRAP_VALUE_FACTOR, (c / 100) ^ CONDITION_CURVE_EXPONENT)
```

- Rounded to whole dollars, never below `MIN_ITEM_VALUE` ($1).
- `CONDITION_CURVE_EXPONENT` = 1.5: damage costs more than a straight line, so a clean dig pays
  off (65 keeps 52%, 30 keeps 16%). `SCRAP_VALUE_FACTOR` = 0.05: a broken item is still scrap.
- The curve is smooth, not one multiplier per label, so any condition gain (a future cleaning
  upgrade) is worth something even when it doesn't change the label.
- Player modifiers come in as `ValueModifiers` (`sellPriceMultiplier`, default 1).
  `getModifiers(state)` (C9) returns that field too, so its result can be passed straight in. No
  upgrade changes sell prices yet, so shop callers still pass `{}`; P3 wires it when the first
  sell-price upgrade exists.
- Condition is clamped to 0–100; an unknown item id throws.
- Example: a rare item with base $20 at condition 65 = 20 × 5 × 0.524 = $52.

**Hidden value** (**Decided (C8)**): for rare and better items the player never sees
`estimatedValue()` (common and uncommon show it). They learn what an item kind is worth from an
appraisal range (below) and from customer reactions, written in the **price notebook** (see
[Pricing](#pricing-and-the-price-notebook)).

**Appraisal** (**Decided (E5)**): rules in `src/systems/appraisal.ts` (tested), numbers in
`balance.ts`.

- Rare and better items show "Value ???" until you buy **Appraisal 1** (the skill tree's
  Knowledge branch), then an **estimated range** ("Est. $40-$95"). `estimateFor(state, item)`
  returns what the player knows: `exact` (common, uncommon, appraised), a `range`, or `unknown`.
  Cards, the shop panel and the run summary all show it through `estimateText()`.
- The range **always contains the real value, but not in the middle**: each item has a fixed
  spot inside its range (0 = bottom, 1 = top), picked from its uid like the dealer cut (with a
  different seed, so the two don't hint at each other). Otherwise the midpoint would be the
  answer.
- **Width**, as a fraction of the value: starts at `APPRAISAL_BASE_WIDTH` = 100% (a $60 item
  might show $35-$95) at Appraisal 1, **30% narrower per level after that** (levels 2 and 3,
  `APPRAISAL_LEVEL_NARROWING`) and **10% narrower per customer sale** of that item kind
  (`APPRAISAL_SALE_NARROWING`, counting at most `APPRAISAL_MAX_SALES` = 5, stored as `sold` on
  the notebook page; sales made before Appraisal 1 count once it's bought). Never below
  `APPRAISAL_MIN_WIDTH` = 10%. The range narrows around the item's spot, so a narrower range always
  sits inside the wider one. Dealer sales don't count: only customers teach you the market.
- The bottom is rounded down and the top up (bottom at least $1), so rounding can't push the value
  outside.
- **Expert appraisal:** select a rare-or-better item in storage and press "Appraise: $X" to pay
  a flat fee (`EXPERT_APPRAISAL_FEE`: rare $15, epic $50, legendary $150) and see its exact value
  ("Value $X"). Flat by rarity, because a share of the value would give the value away (fee ÷
  share). The item is marked `appraised` and from then on behaves like a common one: priced at its
  value when shelved (unless that kind already has a price), price shown as a % of value, and
  Bargain/Fair/High from `QUICK_PRICE_RATIO`. Only storage items can be appraised; take a shelf
  item back first.

**Collections** (**Proposed (P6)**): a book of every item found per location, with silhouettes
for undiscovered items and the best condition found. Completing a **set** (e.g. all Roman coins)
gives a permanent bonus. You can keep an item in your personal collection instead of selling it.

## Pawn shop

The shop is the hub screen and where money comes from.

**Decided (C8)**, built in one PR at the owner's request (it pulls most of E1, E2, E3 and E5
forward). Rules in `src/systems/shop.ts`, `pricing.ts` and `dealer.ts` (all tested); screen in
`src/scenes/ShopScene.ts`, customers in `src/scenes/ShopCustomers.ts`. Every number is in
`balance.ts`.

The screen: the **shop floor** on top (shelves on the back wall, a door on the right, customers),
the **backroom** grid bottom left (run finds, **newest first** so the last run's items are
top-left, rarest first within a day; a **Sort: Newest / Rarity** button, or the S key, switches to
rarest first; the choice lasts until the page reloads; 8x3, scrolls with the wheel or arrows), the selected item's **panel** bottom right, and "Open shop" / "Go detecting" at the
bottom. Money is the HUD's (top left).

### Shop art (A6)

**Decided (A6).** The shop floor is a cosy pawn shop drawn in code (`src/art/shopInterior.ts`,
placed by `src/scenes/ShopRoom.ts`): green wallpaper over wood panelling, a plank floor, the
counter with a brass cash register and a banker's lamp on the left, the door on the right, and
one **glass display case** per shelf (purple velvet inside; the price tag sits on its brass
plate). Cases are 128 px apart, centred at x 496, so 6 fit between the counter and the door.
The art is drawn at a whole-number scale (1x below UI scale 1.5, then 2x...). When that's smaller
than the UI scale (a laptop window at k 1.33 draws art at 1x), the furniture keeps its own
spacing, centred (`floorX` in `layout.ts`), instead of small pieces far apart.

The shop **grows with Extra Shelf**: each level adds a case, plus one extra (`shopDecor()`):

| Shelves      | Extras                               |
| ------------ | ------------------------------------ |
| 3 (new game) | counter, clock, door                 |
| 4            | + a framed treasure map on the wall  |
| 5            | + brass wall lamps between the cases |
| 6            | + a potted plant by the door         |

The shop floor has **no instructions in text** (owner): a hanging sign in the door's window
says **OPEN** (green) during the shop day and **CLOSED** (red) otherwise; the Open shop button
and the customers' reactions say the rest. Price tags stay, on the cases' plates. The
**selected case lights up** (its lamp turns on) instead of an outline. **You stand behind the
counter** (the player's idle frame, at the art's scale). **Customers come in through the
door**: they step out of the doorway onto the floor, walk to a shelf, and go back out.

**Customers:** the tourist, the collector and the bargain hunter come from an AI-made sheet in
the player's style, converted by `scripts/convert-customers.mjs` (docs/ART.md › Shop customers).
They walk out of the door towards you, walk sideways to a shelf (mirrored to go left), turn
their back to look into the case, and walk back out the door. One look per type for now (no colour variants). Haggling
portraits wait for E4.

### Shop screen redesign

**Decided (owner, December 2026).** The shop screen follows the owner's redesign, made with Claude
Design (`docs/design/shop-redesign/`: brief, mockup HTML, target image). Its 1600x900 numbers are
used at 0.6 (our 960x540).

- **Top:** a wooden plaque with money and the day (top left; the HUD hides its own money in the
  shop), a hanging PAWN SHOP sign (top centre), and **Skill tree** and **Detector** next to the
  pause button. They're menus you visit sometimes, not daily actions, so they left the bottom bar.
- **The scene** fills y 0-282: new display cases (wood cap, velvet, cushion, two drawers),
  **stocked** (item on the cushion with a glow in its rarity colour, a paper price tag on a string,
  its dot coloured by the customers' verdict), **empty** (dashed "+" and an EMPTY plate) or
  **locked** (one extra case while Extra Shelf can still be bought; clicking it opens the skill
  tree). The selected case gets a brass cap. The cash register is its own sprite, seen from the
  back, on the counter next to you. A **hint ribbon** on the floor says what to do next or what
  just happened (rule from the brief: text always sits on a solid plate).
- **Font:** m5x7, like the rest of the game (the owner chose it over the mockup's Pixelify Sans
  and Silkscreen, which looked thin and uneven when shrunk). Each mockup size becomes the nearest
  whole-number scale, so every font pixel is the same size; bold text (titles, prices, big
  buttons, headers, plates) uses `m5x7-bold`, each letter drawn again one pixel to the right.
- **Close-up scale:** the room is drawn like the mockup, scaled with the screen, at its exact
  positions: flat wall and floor with soft stripes (not 1x pixel tiles, which looked far away with
  a high ceiling), the cases at the mockup's size, you and the customers at about 1.6x the UI
  scale (`shopSpriteScale`, 2x on a laptop). Two lamps hang from the ceiling either side of the
  sign with a soft warm light. Plaque, sign, Skill tree, Detector and pause share one centre
  line; the shop draws its own pause button (UIScene hides its money and pause in the shop).
  The A6 extras (rug, map, wall lamps, plant) are gone: the locked case shows what Extra Shelf
  brings instead.
- **The tray:** three framed panels. **Storage** (rarity borders and bars on slots, rarity filter
  chips, Sort, and Sell junk as a small button in the footer), **Item** (big framed icon, name,
  rarity chip, condition bar, estimated value with Appraise, then "Display in shop" with To shelf
  as the gold main button and "Sell to dealer" with Sell now; a shelf item shows its price with
  - / + and Back to storage, and Bargain / Fair / High), **Today** (shelves stocked, and two big
    buttons: Open shop, which shows the speed and time left while open, and Go detecting).

- Items from runs land in the **backroom** (`GameState.backroom`, no size limit yet).
- **Dealer** ("skip the customers"): select a backroom item and press "Dealer: $X" to sell it on
  the spot, or sell all junk at once. Each item has its own fixed cut, **30–50%** of the real
  value (`DEALER_CUT_MIN/MAX`, picked from the item's uid so it never changes), rounded, at least
  $1. A fixed cut would give the value away (offer ÷ 0.4); a per-item cut keeps it a lowball hint.
- Future: upgrades that improve dealer prices (owner's idea; a modifier on the cut).

### Display (shelves)

- **3 shelves** to start (`GameState.displaySlots`), **+1 per Extra Shelf level** (C9, up to 6;
  buying one adds an empty shelf to the save). Select a backroom
  item and press "To shelf" to put it on the first free shelf, or (E1) **click an empty shelf**
  to put it there, or **drag** it from storage onto a shelf. Dragging onto a shelf that already
  holds an item **swaps** them: the old item goes back to storage. "Back" returns it. Shelves and
  prices persist across reloads.

### Pricing and the price notebook

- You set each shelf item's **asking price** in whole dollars ($1–$99,999): type digits (Enter
  sets it, Esc cancels, Backspace deletes) or press **−5 −1 +1 +5**, which apply at once. A typed
  price applies only on Enter, so a customer can't buy at "$1" while you type "$120".
- **Bargain / Fair / High** buttons (E1) set a ready-made price in one click
  (`quickPrices()`). The button matching the current price is gold.
  - Common, uncommon and appraised (value shown, `isValueKnown()`): 80% / 105% / 130% of the
    value (`QUICK_PRICE_RATIO`), and the panel shows the price as a % of value ("At $25 (104%):
    Fair").
  - Rare and better (value hidden): from the price notebook, so they never give the value
    away. Bargain is the highest price called a steal, Fair the highest called fair, High the
    lowest called pricey. Each button stays dim until a customer has said it. No % is shown.
- **Common and uncommon** items (`AUTO_PRICED_RARITIES`) show their value ("Value ~$X") and go
  on the shelf already priced at it. **Rare and better** hide their value: a kind you've never
  priced goes on the shelf with **no price** ("$?" in red) and customers skip it. Either way,
  once you set a price for a kind of item, the next one starts at that price.
- Each customer compares your price with the item's real value. The same price always gets the
  same reaction (owner playtest: a ±10% per-customer blur made the notebook say "Fair at $109"
  and "Pricey at $109" at once); only buying is a chance, and it depends on the
  [customer type](#customer-types) (E2):

  | Price ÷ value | Reaction          | Buys?                                   |
  | ------------- | ----------------- | --------------------------------------- |
  | up to 80%     | "What a steal!"   | always, every customer                  |
  | up to 110%    | "Fair price."     | often (the buy curve, by customer type) |
  | up to 140%    | "Hmm, pricey..."  | sometimes (the buy curve)               |
  | above         | "Way too pricey!" | never, every customer                   |

  The best price sits around value: higher prices earn more per sale but sell less often.

- Every reaction is written in the **price notebook** (`GameState.priceBook`), one page per item
  kind (every item kind has its own base value; condition and rarity scale it). A page keeps the
  tightest bounds seen: highest "steal", lowest/highest "fair", lowest "pricey" and "too pricey".
  They're stored as fractions of the real value, so what a worn chain taught also prices a mint
  one, and the screen shows them in dollars for the item you're looking at.
- **Verdict on the current price:** each shelf's price tag is coloured by what the notebook
  already says about that exact price (red too pricey, gold pricey, white fair, green steal, dim
  when nothing covers it yet), and the panel says e.g. "At $450: Too pricey!". Reactions only get
  worse as the price rises, so a price at or above one called too pricey is too pricey
  (`notebookVerdict()`). It updates as soon as you change the price (owner playtest).
- The selected item's panel shows its value line (E5: "Value ~$X", "Est. $40-$95" or "Value
  $X") and lists the page ("Steal at $70", "Fair at $90-$105", "Too pricey at $150"). Item cards
  show the value line only (E5 replaced C8's one-line notebook hint).

### Passive sales (the shop day)

- **"Open shop (1 min)"** runs a shop day: `SHOP_DAY_MS` = 60 s, **once per day**
  (`GameState.lastShopDay`; a run ends the day). The button then toggles **x3 fast-forward** and
  shows the clock. It needs at least one priced shelf item. "Go detecting" waits until closing.
- A **sign on the shop floor** always says what's going on: what to do before opening, "OPEN
  0:42 - customers are coming", "CLOSING - the last customers are leaving", or "CLOSED today. Go
  detecting to start a new day." (owner playtest: it wasn't clear when customers come).
- A customer walks in every **3–6 s** (`CUSTOMER_GAP_MS`, about 13 a day), picks a priced shelf,
  walks to it, looks for a moment, then reacts with a **speech bubble** and maybe buys ("+$X").
  They judge the price **when they look**, so changing a price during the day matters. If the
  item sold meanwhile: "Oh, it's gone."
- When the clock runs out no one new comes in; customers already inside finish their visit, and
  then the day is over.
- You can restock and reprice while the shop is open.
- Reloading during a shop day ends that day (it was already marked as used).

#### Looks and passes (E3)

**Decided (E3).** Speech bubbles already teach each price (above). On top of them, every shelf
item counts how many customers **looked** at it and how many **passed** (didn't buy), at its
current price (`DisplayedItem.looks` / `passes`, saved). **Changing the price starts both again
from 0**, so the numbers always describe the price on the tag. Hover a shelf and a small box under
it says "4 looks, 3 passed" (or "No looks yet at $90"), coloured like the price tag; the selected
shelf item's panel shows the same line for keyboard players once someone has looked. Many passes
on a red or gold tag: lower the price. Quick sales on a green tag: you could ask more.

#### Customer types

**Decided (E2).** Rules in `src/systems/customers.ts` (`simulateCustomer`), numbers in
`balance.ts` (`CUSTOMER_TYPES`, `BUY_CURVE_*`). Each customer is drawn in their type's colour.

- The chance to buy is a **logistic curve** (an S shape) of price ÷ value:
  `1 / (1 + e^(12 × (ratio − midpoint)))`. At the midpoint it's 50%; it slides smoothly towards
  100% below and 0% above, with no jumps at the reaction bands. Steals still always sell and "way
  too pricey" never does, for every type.
- Types only move the **midpoint**, per rarity. They don't change the reaction, so the notebook
  stays exact.

  | Type           | How often | Midpoint                                   | Not into        |
  | -------------- | --------- | ------------------------------------------ | --------------- |
  | Tourist        | 5 in 10   | 125% common/uncommon, 105% rare, 95% epic+ | epic, legendary |
  | Collector      | 2 in 10   | 95% common, 105% uncommon, 130% rare+      | common          |
  | Bargain hunter | 3 in 10   | 95% for everything                         | nothing         |

- Every decision has a **reason**, which picks the bubble: steal ("What a steal!"), wants it
  ("Fair price." / "Pricey, but I'll take it."), too pricey ("Way too pricey!"), not my thing
  (a type passing on a rarity it isn't into: "Fair. Not my thing." / "Pricey. Not for me."), or
  too much ("Fair. Not today." / "Hmm, pricey..."). The bubble's colour is still the reaction.
- Later: shop upgrades set the arrival rate and attract types (P3); haggling clients (E4)
  build on these types, and tips (E7, below) already do.

#### Tips

**Decided (E7).** A happy customer sometimes adds a tip when they buy: a second reason not to max
every price. Rules in `src/systems/tips.ts` (`rollTip`, `tipChance`, tested), numbers in
`balance.ts` (`TIP_*`).

- **Only fair or cheap sales tip:** price ÷ value at most `TIP_MAX_RATIO` (110%, the top of
  "Fair price."). A pricey sale never tips. The cutoff is the top of Fair, not 100%, so the Fair
  button (105%) can still earn tips.
- **Chance:** a straight line from 5% at 110% up to 35% at a steal (80%) or cheaper, times the
  customer type: tourists ×1.5, collectors ×1, bargain hunters ×0.3. Capped at 100%.
- **Amount:** a random 5–20% of the price (`TIP_PERCENT`), rounded, at least $1.
- The tip goes into money and `stats.totalEarned`, and is also counted in `stats.totalTips`
  (save v6).
- **Feedback:** a moment after the gold "+$X", a light-teal "+$Y tip" rises from the shelf with
  a coin "ding-ding" (`tipCoin`).
- **Later:** shop upgrades (friendly clerk, nicer shop) raise the chance through
  `TipModifiers.chanceMultiplier`; a haggle that ends close to the client's first offer can tip
  too (E4).

#### End-of-day report

**Decided (E2).** When the last customer leaves, a report covers the shop (`dayReport.ts`,
`DayReportPanel.ts`): the visitors by type (in their colours, so it's also the legend), "Sold N
for $X" with up to 5 sales, and **"Looked at, not sold"**: up to 3 items looked at at least
`REPORT_MIN_LOOKS` (2) times that didn't sell, with the look count and the reaction they got
most. OK, Enter, Space or Esc closes it; the status line keeps "Closed. Sold N for $X." The
report isn't saved. **(E7)** Tips show next to the earnings ("Sold N for $X Tips +$Y"; status
line "Closed. Sold N for $X +$Y tips."); with no tips the line is unchanged.

- **Proposed (P7, optional):** offline earnings: the shop sells a little while the game is closed,
  capped (e.g. 8 hours, a fraction of a real shop day) so active play always wins.

### Haggling

**Proposed (E4).**

- During a shop day, some customers interested in rare-or-better items start a **haggle** instead
  of a normal purchase.
- The client has a hidden **max price** and a **patience** meter. You counter-offer; each counter
  above their max costs patience, and greedy counters cost more. They raise their offer when you
  come down.
- Three possible endings: a sale above asking, a sale below, or the client leaves angry at 0
  patience (and that client type visits less for a few days).
- **Client archetypes:** collector (high max, little patience for lowballing), tourist
  (impulsive), dealer (low max, very patient), scammer (lies about value; later).
- UI: client portrait, current offer, your counter (a slider), patience bar, short mood lines.
- Stats track your best deal.

## Upgrades

**Decided:** money buys upgrades in an **upgrade tree**: better detectors, dig tools, a bigger bag,
shop expansions and new locations.

- **Decided (P1) branches:** Detector, Digging, Gear (bag), Shop, Knowledge (appraisal,
  haggling), in that order (`UPGRADE_BRANCHES`). Nodes have prerequisites, so players choose a
  build. **(E5)** Knowledge has the **Appraisal** track (3 levels, $60 / $210 / $540 since E6, each
  `{ stat: 'appraisal', add: 1 }`): level 1 unlocks value ranges for rare and better items,
  levels 2 and 3 make them 30% narrower each. A track's `firstLevel` text describes a level 1
  that differs from the rest. E4 adds haggling upgrades.
- **Decided (F6):** upgrades are data (`src/types/upgrades.ts`, `src/data/upgrades.ts`). Fields:
  `id`, `branch` (`detector` `digging` `gear` `shop` `knowledge`), `name`, `description`, `cost`,
  `prerequisites` (upgrade ids) and `effects`, a list of typed modifiers: `{ stat, add }` or
  `{ stat, multiply }`, e.g. `{ stat: 'bagSlots', add: 2 }`. `stat` is one of a fixed list
  (`ModifierStat`: `bagSlots`, `runSeconds`, `detectorDepthCm`, `detectorRadius`,
  `shovelAccuracy`, `displaySlots`, `customersPerDay`, `sellPriceMultiplier`, `appraisal`), so a typo is a
  type error. Add a stat to the list when a system needs one.
- **Decided (C9):** every system reads upgrades through one `getModifiers(state)` function
  (`src/systems/upgrades.ts`, tested), so no scene adds up bonuses on its own. It sums every owned
  upgrade's `{ add }` effects and multiplies its `{ multiply }` effects. Run (`runDurationMs`,
  `detectorStats`), Dig (`digTools`), Bag (`bagSize`) and the shop (`displaySlotCount`) call it.
- **Decided (C9):** each level is its own `UpgradeDef` (`bag-1`, `bag-2`, `bag-3`) that needs the
  level before it, generated from a short **track** in `src/data/upgrades.ts`. The save keeps only
  `purchasedUpgradeIds`, so no save change. `buyUpgrade(state, id)` takes the money or says why
  it can't (not enough money, needs the previous level, already owned).
- **Decided (C9) first upgrades** (starting costs for the playtest, tune freely):

  | Upgrade         | Each level            | Costs (levels 1/2/3) | Max      |
  | --------------- | --------------------- | -------------------- | -------- |
  | Bigger Bag      | +2 bag slots          | $40 / $160 / $460    | 12 slots |
  | Fresh Batteries | +15 s per run         | $50 / $200 / $520    | 105 s    |
  | Deeper Coil     | +10 cm detector depth | $60 / $230 / $560    | 60 cm    |
  | Better Shovel   | dig zones 15% wider   | $40 / $160 / $460    | ×1.45    |
  | Extra Shelf     | +1 shop shelf         | $80 / $260 / $660    | 6        |

  Extra Shelf was added at the owner's request (not in the original C9 list). **(E6)** Level 2
  and 3 costs were raised to hit the [pacing targets](#pacing-targets) (they were $120–$200 and
  $300–$450); Appraisal is now $60 / $210 / $540.

- **Decided (P1):** every `UpgradeDef` has a tree position `x`, `y` in **cells**, not pixels
  (the scene turns cells into pixels). The tree has a **START hub** in the middle
  (`TREE_ROOT`), owned from the start; it isn't an upgrade, so there's nothing to buy or save.
  Every node with no prerequisites hangs off it, and each branch fans outwards at its own
  angle, like a constellation: Batteries up-left, Coil up-right, Digging right, Shop left, Gear
  down-left, Knowledge in a free corner as "coming soon". Cells are 32 px (one tile), so
  nodes can sit almost anywhere; lines run straight from centre to centre at any angle, drawn
  pixel by pixel (Bresenham) so they stay crisp. A C9 track lists one cell per level (`cells` in the track data);
  branch names sit at the end of their arm (`TREE_LABELS`). The validation test rejects two nodes
  in the same cell, and a test keeps the hub's cell free.
- **Decided (P1):** the **Upgrades** screen is the **upgrade tree**. It opens from the shop's
  **Upgrades** button (not while the shop is open). Each node is a **48x48 icon slot** (the
  item-icon size in `docs/ART.md`) with a 2 px border that shows its state, lines to its
  prerequisites (gold once owned); the selected slot's well lights up (A7). Icons are the
  `icon` field (`upgrade-<track id>`, all levels of a track share one), drawn in A7 (24x24 at
  2x, `src/art/upgradeIcons.ts`). Since A7 the slot is a sunken well inside the state ring, and
  the hover popup is a UI kit window. Node states come from `nodeState()`
  (`src/systems/upgrades.ts`, built on `buyProblem`):

  | State      | Meaning                                   | Look (A11)                           |
  | ---------- | ----------------------------------------- | ------------------------------------ |
  | owned      | bought                                    | gold border, brown fill, check badge |
  | affordable | prerequisites owned and enough money      | cream border ("available")           |
  | available  | prerequisites owned, not enough money yet | grey border, red price ("poor")      |
  | locked     | a prerequisite is missing                 | dark border, faded icon, padlock     |

  Hovering a slot (or moving to it with the arrow keys / WASD) opens a **popup beside it**.
  **(A11)** Clicking an affordable node (or Enter) buys it at once; Esc goes back to the shop.

- **Decided (A11) tree redesign:** the owner designed the tree themselves (a spec and an HTML
  reference, rebuilt in Phaser). START is a 72 px coin node in the middle; six arms go out
  like a star (Batteries up-left, Coil up-right, Digging left, Shop right, Gear down-left,
  Appraisal down-right) and two dashed **"?" nodes** above and below START keep room for new
  branches. Positions are pixels of a **1280x720 window** measured from START (`x`, `y` on each
  upgrade; the scene multiplies by 0.75 for the 960x540 design), so the whole tree fits at
  1280x720 and bigger windows scale it up. After owner feedback the arms are spaced wider
  (220 px steps sideways, 150x130 px diagonally), so the tree is bigger than the screen; you
  **drag** or **scroll** (by the trackpad's real movement) to move around.
  Each node is a 56 px square with a notched 4 px border, its 16x16 icon, a branch-colour
  square in the corner and its price ("OWNED" once bought); owned nodes get a gold check,
  locked ones a padlock. Lines are gold when both ends are owned, lighter for the next step,
  dim otherwise. Branch names sit at the arm ends in **branch colours** (Detector cyan,
  Digging tan, Gear green, Shop purple, Knowledge blue). No panel of its own: the money shows
  in the game's HUD; a Back to shop button sits bottom-left (Esc works too). **One click buys**
  an available node (no confirm step). Hover lifts a node and opens a popup: branch, **tier**
  (steps from START, `upgradeTier`), level, effect, the stat before -> after (worked out from
  the real systems, so it follows the equipped detector), what's missing, cost and status.
  The design's colours are snapped to the palette. Buying pops the node and runs a spark to
  the next level (off with reduce motion).

- **Proposed (P3) shop upgrades:** more display slots, lighting and signage (more customers),
  glass cabinet (attracts collectors), advertising, haggling patience, cleaning station (raises
  condition). The shop visibly grows as you buy them.

### Detectors

**Decided (P2).** Data in `src/data/detectors.ts` (`DetectorDef`, `src/types/detectors.ts`),
rules in `src/systems/detectors.ts` (tested), screen in `src/scenes/DetectorsScene.ts`.

- A detector model is a bundle of stats: radius, max depth, battery (run seconds),
  discrimination and target ID, plus its own beep (see [Audio](#audio)). You own several and
  **equip one**; the run uses it. Deeper Coil and Fresh Batteries add on top of whichever model
  is equipped.
- Each model has a trade-off, so switching changes how a run plays (starting values, tune
  freely):

  | Model          | Cost  | Radius         | Depth | Battery | Features                  | Beep                 |
  | -------------- | ----- | -------------- | ----- | ------- | ------------------------- | -------------------- |
  | Rusty 100      | free  | 192 px (6 m)   | 30 cm | 60 s    | none                      | square               |
  | Wide Sweep     | $185  | 240 px (7.5 m) | 30 cm | 60 s    | discrimination            | sawtooth, a bit high |
  | Deep Probe     | $550  | 144 px (4.5 m) | 50 cm | 90 s    | target ID                 | triangle, low        |
  | Prospector Pro | $5000 | 224 px (7 m)   | 55 cm | 90 s    | discrimination, target ID | sine                 |

  **(E6)** Costs set by the [pacing simulation](#pacing-targets) (they were $150 / $400 /
  $1200). Prospector Pro is the Beach's end goal, bought after every upgrade.

  Every tier must be worth buying: Wide Sweep is the starter with more range and no junk beeps,
  nothing worse, but no deeper; Deep Probe reaches the deeper, rarer finds and has a long battery for its slow, careful
  sweeps. Battery differs by up to 45 s so it's felt, not just read. Every radius stays under the 256 px target spacing (a
  test checks it).

- **Detectors screen:** the shop's **Detector** button (bottom right; blocked while the shop is
  open, like Upgrades) lists every model with its stats in plain words ("Hears 6 m around you",
  "Reaches 30 cm deep", "60 s per run"; one 32 px tile (F8) counts as 1 m) under a line saying why
  they matter: "Deeper targets hold rarer finds. More range finds them sooner." "Buy $X" (green if affordable, red if
  not) buys it and equips it at once; "Equip" switches to an owned one. Buying or equipping
  plays one beep in that model's voice. Esc or "Back to shop" returns.
- **Save v4:** `ownedDetectorIds` (always holds the starter) and `equippedDetectorId`. Old saves
  get the starter. Unknown ids are dropped on load and an unowned equipped id falls back to the
  starter (`readDetectors`).
- **Not built yet:** pinpointer quality, and "deeper detection means harder digs" (the dig
  doesn't use depth yet).

### Pacing targets

**Decided (E6).** Incremental games need a smooth curve: each upgrade should feel reachable but
not instant. The targets, measured on the median simulated game:

| Target                                               | Simulation (200 games)  |
| ---------------------------------------------------- | ----------------------- |
| First purchase after 1–2 runs                        | run 1 (Bigger Bag 1)    |
| Tier 2 location after 15–20 minutes of play          | 18.3 min (run 8)        |
| Upgrade level 2 ring takes 1.5–2x as long as level 1 | 13.8 vs 7.7 min: 1.79x  |
| Upgrade level 3 ring takes 1.5–2x as long as level 2 | 22.1 vs 13.8 min: 1.61x |
| Deep Probe takes 1.5–2x as long as Wide Sweep        | 22.5 vs 12.5 min: 1.80x |
| Prospector Pro takes 1.5–2x as long as Deep Probe    | 42.2 vs 22.5 min: 1.87x |

- A **tier** of upgrades is a ring of the tree: level N of every track. It's reached when the
  last of them is bought. "Time to reach" counts from the tier before. Only one location exists,
  so location tiers past 2 are checked in P4.
- **How it's checked:** `npm run sim` plays 200 fresh saves (`--games N` for more) through the
  real rules in `src/systems/simulation.ts` and prints money per run, when each upgrade,
  detector and location is bought, the tiers and the targets (OK / MISS; exit code 1 on a miss).
  A test (`simulation.test.ts`) runs the same check, so a balance change that breaks pacing
  fails CI. **After changing a cost or a `balance.ts` number, run `npm run sim`.**
- **What's real:** target depths and loot, the detector's depth, radius and discrimination, the
  dig's zones and speeds and how misses become condition, the bag, item values, customers and
  the shop day, the dealer, and buying. **What's modelled** (`AVERAGE_PLAYER`, assumptions about
  people): 8 s to find each target with the starter's radius (less with a wider coil), dig
  hits with chance 1 − e^(−time in zone ÷ 0.095 s) (95% on the first zone, about 40% on a
  legendary's last), every item priced at Fair (105% of value, as if the notebook were already
  learned), the shop day at x3, 30 s of menus per day, storage kept to 2 items per shelf (the
  rest to the dealer), and **always buying the cheapest thing affordable**. Positions on the
  map aren't simulated.
- **What it showed:** a day earns about $60 at first, $140 by run 5 and levels off around
  $250–300 from run 10: by then the shop (about 13 customers a day, up to 6 shelves) sells
  less than a run finds. The late game stretches out because costs rise, not because income
  does. Shop upgrades (P3: more customers) are what lifts that ceiling; re-run the sim then.

## Locations

**Decided:** locations unlock by tier; better locations hide more valuable items. The Beach is
first.

**Proposed (P4)** tiers, adjustable:

| Tier | Location                   | Notes                                              |
| ---- | -------------------------- | -------------------------------------------------- |
| 1    | Beach                      | Starting location. Lots of junk.                   |
| 2    | City park                  |                                                    |
| 3    | Farm field / old homestead |                                                    |
| 4    | River bank                 |                                                    |
| 5    | Old battlefield            | Historical relics: musket balls, buttons, buckles. |
| 6    | Ancient ruins              |                                                    |
| 7    | Shipwreck coast            |                                                    |

- **Decided (F6):** each location is data (`src/types/locations.ts`, `src/data/locations.ts`):
  `id`, `name`, `tier`, `unlockCost`, `runSecondsModifier` (multiplier, 1 = unchanged),
  `groundHardness` (hits per soil tile, 1 = sand), `targetCount`, `junkRatio` (0–1, chance a
  target is junk) and `lootTable`: `rarityWeights` (relative odds per rarity, left out = never
  drops) plus `itemIds` (every item that drops there, junk included).
- **Beach (F6 placeholder numbers):** tier 1, free, ground hardness 1, 12 targets, junk ratio
  0.5, rarity weights common 60 / uncommon 25 / rare 10 / epic 4 / legendary 1.
- **Proposed (P4):** 15–25 items per location. Unlocking costs money, plus an optional requirement
  (e.g. own a tier 2 detector).
- **Decided (E6):** unlock costs per tier are in `TIER_UNLOCK_COSTS` (`balance.ts`): tier 2 costs
  **$220**, so the average player buys it after about 18 minutes, between the level 2 upgrades
  (see [Pacing targets](#pacing-targets)). P4 uses this table for each new location's
  `unlockCost` and adds the higher tiers, checked with `npm run sim` once their loot exists.
- **Proposed (P5):** a map screen with pins; locked places are dimmed and show cost and
  requirement, so the map doubles as a view of what's coming.

## Art direction

- **Decided:** pixel art that looks good and runs smoothly in a browser.
- **Decided (F8):** base resolution **960x540** (16:9), scaled up by a whole number only, so every
  game pixel is the same size (2x on a 1080p screen). It was 480x270 until F8; those pixels looked
  too big and too coarse next to Graveyard Keeper. The game area grows to fill the window; see
  [Tech notes](#tech-notes).
- **Decided (F8):** 32x32 tiles.
- **Decided (A7):** the font is [m5x7](https://managore.itch.io/m5x7) (CC0), a bitmap font
  drawn at 2x like the old one. It replaced our own 5x8 font: rounder letters, real lowercase.
- **Decided (A7):** one **UI kit** for every screen, in the style of Graveyard Keeper's menus:
  windows with a dark wooden frame (multi-step bevel), brass trim and iron corner brackets;
  sunken wells for slots and bars; wooden buttons with four looks (normal, hover, pressed,
  disabled); a pixel cursor; coin and hourglass icons; an icon per upgrade track. Frames use the
  finest pixels (1x at 960x540) and grow in whole steps with the UI scale. Drawn in code as
  pixel maps; details in [docs/ART.md › UI kit](docs/ART.md#ui-kit).
- **Decided (A1):** the full art rules live in **[docs/ART.md](docs/ART.md)**. In short: the
  [Endesga 32](https://lospec.com/palette-list/endesga-32) palette only (files in
  `art/palette/`); tiles 32x32, the player in a 72x72 frame (A3), item icons 48x48 (they
  sit in the 56 px bag slot inside its 2 px rarity border; sizes doubled in F8); light from the top-left; 1 px
  `#181425` outlines on characters and items, coloured outlines on props, none on tiles.
  Reference: Graveyard Keeper.
- **Decided (A2):** art is made in Aseprite (or the free LibreSprite) and exported as a sprite
  sheet (PNG) plus JSON with animation tags; sources in `art/sprites/`, exports in
  `public/assets/sprites/`, listed in `src/data/spriteSheets.ts`. Steps in
  [docs/ART.md › Getting art into the game](docs/ART.md#getting-art-into-the-game).
- **Decided (A3):** the player is a detectorist in a navy hooded work jacket with a reflective
  stripe, brown cargo trousers, boots and a beard, generated by the owner with Meshy AI and
  converted to pixel art (`public/assets/sprites/char-player.png`, see `CREDITS.md`). 72x72
  frames, about 65 px tall, shown at **2x** (about 130 px; his pixels are 2x2 game pixels, the owner's call). Four facings: down and
  up have their own views, left is right mirrored. Tags: `idle-down`, `idle-right`, `idle-up` (single
  still poses; the AI idle animation wasn't smooth enough, owner's call), `walk-right` (6 frames; walking up or down plays it
  towards the last side he faced, as there are no up/down walk frames), `sweep-right` (4) and `dig-right` (4: kneel, dig, throw
  sand, hold up the find). Sweeping and digging are side-on only. The choice is `playerAnim()`
  in `src/systems/playerAnim.ts`.
- **Decided (A4):** maps are made in Tiled and saved as JSON (`.tmj`) with the tileset embedded;
  see [docs/ART.md › Maps](docs/ART.md#maps-tiled).
- **Decided (A5):** every item has a 24x24 icon (drawn at 2x since F8, so 48x48 on screen), shown in a 28x28 rarity frame (bevelled, lit
  from the top-left) wherever items appear: bag, shop storage, shelves and the dig's "Found!".
  The legendary frame sweeps a light band across itself every few seconds (off with "reduce
  motion"). Icons and frames are pixel maps drawn in code (`src/art/`, see
  [docs/ART.md](docs/ART.md#drawing-in-code)); a test checks every item has an icon in palette
  colours with a closed outline.
- **Decided (A8):** retro sound effects and chiptune music, see [Audio](#audio).
- **Proposed (A10):** "juice" (small effects that make actions feel good): screen shake on big
  finds, dirt particles, money pop-ups. A "reduce motion" setting turns off shake and flashes.
- Until Phase 4, everything is coloured rectangles. If the loop isn't fun with rectangles, art
  won't fix it.

### Audio

**Decided (A8).** Data in `src/data/sounds.ts`, playback in `src/audio/audio.ts`, volume rules in
`src/systems/audioSettings.ts` (tested). Every asset's source and licence is in
[CREDITS.md](CREDITS.md).

- **Effects are made by us with jsfxr** (public domain), from settings stored as data and
  rendered into sounds while the loading screen runs. No effect files, nothing to license, and a
  sound is tuned by editing numbers.

  | Action                                 | Sound                                                       |
  | -------------------------------------- | ----------------------------------------------------------- |
  | Detector                               | The C2 beep; its voice depends on the detector tier (below) |
  | Dig hit / miss                         | Shovel "chk" / dull clank                                   |
  | Item found                             | A jingle with one more note per rarity; legendary: fanfare  |
  | Item breaks (3rd miss)                 | Crunch and a falling groan                                  |
  | Sale (customer, dealer, sell all junk) | Cash register                                               |
  | Tip (E7)                               | A two-note coin "ding-ding", after the register             |
  | "Way too pricey!"                      | An annoyed grumble (E4's angry haggler will reuse it)       |
  | Upgrade bought                         | Rising power-up sweep                                       |
  | Any button (mouse or keyboard)         | Click                                                       |

  The last dig step plays the result (jingle or crunch) instead of hit/miss.

- **Detector voice by model (P2):** each detector model has its own voice in
  `DETECTOR_VOICES` (by detector id): square (Rusty 100), sawtooth (Wide Sweep), triangle
  (Deep Probe), sine (Prospector Pro): a better detector sounds smoother. A `pitch` multiplier
  shifts the whole 300–1200 Hz range (Wide Sweep ×1.15, Deep Probe ×0.7). Pitch and speed still
  follow the signal. Deeper Coil no longer changes the beep.
- **Loudness during a run:** the beep and the dig hit must cut through the music. Each beep
  voice is about as loud as the location music, beeps last 80 ms, and location themes play
  quieter than the shop theme (0.45 vs 0.6). The first mix (beep ~0.06, 50 ms; dig hit
  ~0.1 s) was inaudible under the beach theme in playtesting.
- **Music:** CC0 chiptune loops by Juhani Junkala: a shop theme (Shop, Upgrades, Location select)
  and one theme per location (`LOCATION_MUSIC`; a test checks every location has one). Tracks
  crossfade over 0.6 s and keep playing through the run summary. `.ogg` first (loops without a
  gap), `.mp3` as the fallback.
- **Volumes** (`GameState.settings`, save v3): `musicVolume` (default 50%) and `sfxVolume` (80%,
  the beep included), 0–100% in 10% steps, plus `muted`, which silences both and keeps the
  levels. Changes apply at once.
- **Pause** (P or the pause button, top right, on every screen from the Shop on): stops everything underneath
  (run clock, dig, bag, shop day) while the music keeps playing; holds Music −/+, Effects −/+,
  Mute (M) and Resume (P, Esc). Esc in a run still ends the run when not paused. R1 adds the
  full settings screen and moves these there.
- **Autoplay rule:** browsers block sound until the player clicks or presses a key. Phaser
  unlocks audio on that first input; until then effects are skipped (not saved up) and the music
  starts on that first input.

## Tech notes

**Decided** unless marked otherwise.

- **Stack:** Phaser 3 (pinned to 3.x) + TypeScript + Vite, npm. ESLint, Prettier and Vitest.
- **Hosting:** Vercel (Hobby plan, free) through its GitHub integration. Production deploys from
  `main`; every pull request gets a preview URL to playtest before merging. GitHub Actions only
  runs lint and tests (F2). The Hobby plan is for non-commercial use: if the game ever makes
  money, move to Vercel Pro or a host that allows it (the build is plain static files).
- **No backend in v1:** no server, database or accounts. Progress is saved in the player's browser.
  Cloud saves are out of scope for now.
- **Logic vs rendering:** game logic (economy, loot, haggling, saves) lives in pure TypeScript
  modules in `src/systems` with Vitest tests. Phaser scenes in `src/scenes` only draw and handle
  input. This keeps logic testable without a browser.
- **Data-driven content:** items, locations and upgrades live in `src/data`, typed in `src/types`.
  New content means adding data, not code. A validation test checks ids and references (F6).
- **Tunables:** every balance number goes in `src/data/balance.ts` (C5, E6).
- **Randomness:** one seeded random number generator (`src/systems/rng.ts`, F7). The same seed
  gives the same results, so bugs are reproducible and tests can check exact outcomes.
- **Saves (F5):** one typed `GameState` object (`src/systems/state.ts`) holds all progress, and
  `gameStore` (`src/systems/gameStore.ts`) is the only place the live copy lives: scenes read it
  with `get()`, change it with `update()` and redraw on `subscribe()`. It is saved as JSON through a
  `StorageAdapter` interface (load / save / clear); the browser uses `localStorage` under the key
  `dig-and-pawn.save`, and a future desktop build (Electron, for Steam) can save to a file instead.
  Saves carry a version number; `migrate()` (`src/systems/save.ts`) runs one step per version and
  fills missing fields with new-game values, so old saves keep working. A save that can't be read
  starts a new game and is copied to `dig-and-pawn.save.broken` first. Autosave on every scene
  change, on window blur and on page close/reload. Press **F9** for the debug panel (add money or items,
  export/import the save as base64, reset).
- **Screen size:** the game is drawn at 960x540 or larger and zoomed by a whole number
  (`src/systems/scaling.ts`). When the window has room to spare, the game area grows instead of
  showing black borders. Rule for every scene: keep essentials inside the centred 960x540 **safe
  area**, anchor the HUD to the screen edges, let backgrounds fill the whole area, and re-layout on
  `resize` (`src/scenes/layout.ts`).
- **Platforms:** developed on macOS; must work on Windows. Browser now, maybe Steam later.

## Glossary

| Term                | Meaning                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Run                 | One timed detecting trip to a location.                                                       |
| Target              | A buried item waiting to be found. Has a position, a depth and a pre-rolled item.             |
| Signal              | How strongly the detector reacts to the nearest target (distance and depth).                  |
| Max depth           | The deepest a detector can sense. Deeper targets give no signal.                              |
| Discrimination      | A detector feature that filters out junk signals.                                             |
| Target ID           | A detector feature that guesses a target's metal before you dig.                              |
| Pinpointer          | A detector feature (not built yet) that tells you how close you are to the target.            |
| Detector model      | A detector you can own and equip (P2): radius, depth, battery, features and its own beep.     |
| Dig                 | The minigame that unearths a target and sets the item's condition.                            |
| Fragility           | How easily an item is damaged when a tool hits it (0–1).                                      |
| Ground hardness     | A location stat: how many hits a soil tile takes. Not used by the C4 dig.                     |
| Condition           | 0–100. How intact an item is after the dig. Lower condition means lower value.                |
| Scrap               | What a broken item (condition 0) is worth.                                                    |
| Junk                | Low-value finds like bottle caps and pull tabs.                                               |
| Bag                 | The limited inventory you carry during a run.                                                 |
| Storage (backroom)  | The shop's storage, shown as "STORAGE". Run finds land here.                                  |
| Dealer / quick sell | Selling an item instantly for a fixed fraction of its value.                                  |
| Display slot        | A shelf space in the shop where an item is offered at a price.                                |
| Asking price        | The price you set on a displayed item.                                                        |
| Estimated value     | What an item is worth, from the value formula. Rare and better show it as a range (E5).       |
| Appraisal           | Narrowing an item's value range: upgrades and sales narrow it, an expert reveals the value.   |
| Price ratio         | Asking price ÷ the customer's perceived value. Drives the buy chance.                         |
| Shop day            | The simulated stretch of customers after you open the shop.                                   |
| Haggle              | A negotiation with one client over one item.                                                  |
| Patience            | How much countering a haggling client tolerates before leaving angry.                         |
| Modifier            | A typed bonus from an upgrade, set or event, e.g. +2 bag slots. Combined by `getModifiers()`. |
| Tier                | A location's rank. Higher tiers cost more and hold better loot.                               |
| Loot table          | A location's rarity weights and the items it can drop.                                        |
| Set                 | A group of collectable items that grants a bonus when complete.                               |
| Safe area           | The centred 960x540 region that is always visible, whatever the window size.                  |
| Seed                | The starting number for the random generator. Same seed, same results.                        |

## Open questions

- **Idle side:** how idle should the game be? Is offline earnings (P7) in or out?
- **Numbers:** condition thresholds, the condition curve, dealer cut, reaction bands and buy chances
  (C8 values are starting points; E6 tunes them).
- **Backroom:** unlimited, or a capacity that becomes an upgrade?
- **Touch:** do we support phones and tablets (click-to-move), or desktop only?
- **Currency:** dollars, or a fictional currency?
- **Name:** "Dig & Pawn" is a working title.
- **Monetisation:** if the game ever earns money, the Vercel Hobby plan no longer fits (see
  Tech notes).

## Decisions log

Add a row whenever a design or tech decision is made. Newest at the bottom.

| Date       | Decision                                                                                                                                                                                                                                                                                     | Why                                                                                                                                                                                                                                                                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-30 | Working title **Dig & Pawn**, repo `dig-and-pawn` (public)                                                                                                                                                                                                                                   | Can be renamed later. Public so the code can be shared and anyone can play the builds.                                                                                                                                                                                                                                                            |
| 2026-11-30 | Licence: all rights reserved (`UNLICENSED` in package.json)                                                                                                                                                                                                                                  | The game may be sold on Steam later; code and art stay proprietary.                                                                                                                                                                                                                                                                               |
| 2026-11-30 | Base resolution 480x270, `pixelArt`, `roundPixels`                                                                                                                                                                                                                                           | 16:9, scales exactly 4x to 1080p, so pixel art stays sharp.                                                                                                                                                                                                                                                                                       |
| 2026-11-30 | Whole-number scaling (`systems/scaling.ts`) instead of `Scale.FIT`                                                                                                                                                                                                                           | FIT allowed fractional scales (e.g. 2.08x) that made game pixels uneven. Counts physical pixels, so Retina and Windows 125%/150% stay even.                                                                                                                                                                                                       |
| 2026-11-30 | Game area grows to fill the window (480x270 is the minimum), still whole-number zoom                                                                                                                                                                                                         | Whole-number zoom alone left big black borders in a browser tab (a 1080p tab only fits 3x). Rule for every scene: essentials inside the centred 480x270 safe area, HUD anchored to screen edges, backgrounds fill the full size, re-layout on `resize` (see `src/scenes/layout.ts`).                                                              |
| 2026-11-30 | Own 5x8 bitmap pixel font, generated in code (`ui/pixelFontGlyphs.ts`)                                                                                                                                                                                                                       | Browser fonts get smoothed; a bitmap font stays as crisp as the art. Drawn ourselves, so no licence to track. A7 may swap in a nicer font later.                                                                                                                                                                                                  |
| 2026-11-30 | Vite `base: './'` (relative asset paths)                                                                                                                                                                                                                                                     | One build works on Vercel, itch.io, any sub-path and locally.                                                                                                                                                                                                                                                                                     |
| 2026-11-30 | Hosting on Vercel (Hobby, free) via its GitHub integration; GitHub Actions only runs checks                                                                                                                                                                                                  | Production deploys from `main`, every PR gets a preview link to play before merging. Hobby is non-commercial only: if the game ever earns money, move to Vercel Pro or Cloudflare Pages (the build is plain static files). No Vercel functions or database in v1.                                                                                 |
| 2026-11-30 | Phaser pinned to 3.x (3.90.0)                                                                                                                                                                                                                                                                | The project targets Phaser 3; don't upgrade to 4 by accident.                                                                                                                                                                                                                                                                                     |
| 2026-11-30 | TypeScript 6.0.x instead of the template's 7.0                                                                                                                                                                                                                                               | `typescript-eslint` 8.x only supports TypeScript < 6.1. Bump once it supports 7.                                                                                                                                                                                                                                                                  |
| 2026-11-30 | ESLint (recommended + typescript-eslint), Prettier (single quotes), Vitest                                                                                                                                                                                                                   | Simple defaults. `eslint-config-prettier` stops ESLint and Prettier disagreeing on format.                                                                                                                                                                                                                                                        |
| 2026-11-30 | No backend, database or accounts in v1; saves in the browser behind a storage interface                                                                                                                                                                                                      | Keeps v1 simple and free. The interface lets a desktop (Steam) build save to a file later. Cloud saves are out of scope for now.                                                                                                                                                                                                                  |
| 2026-11-30 | Pure logic in `src/systems` (tested), scenes only render; content as data in `src/data`                                                                                                                                                                                                      | Logic can be tested without a browser, and new content or balancing means editing data, not code.                                                                                                                                                                                                                                                 |
| 2026-11-30 | DESIGN.md tags every rule Decided / Proposed (task) / TBD                                                                                                                                                                                                                                    | Most mechanics are still roadmap proposals. Tags show sessions what is settled and what a task may still change.                                                                                                                                                                                                                                  |
| 2026-11-30 | Scene flow: Boot → Preload → Shop → LocationSelect → Run → RunSummary → Shop, plus a UI overlay scene                                                                                                                                                                                        | Shop is the hub the loop returns to. Scene names live in `scenes/sceneKeys.ts` so a typo is a type error. Data between scenes (location, run result) goes through `scene.start(key, data)` and the next scene's `init()`.                                                                                                                         |
| 2026-11-30 | HUD is its own overlay scene (`UIScene`), last in the scene list                                                                                                                                                                                                                             | It's drawn on top of every screen and doesn't fade or rebuild when the screen underneath changes. Launched once from Shop.                                                                                                                                                                                                                        |
| 2026-11-30 | Scene changes go through `fadeTo()` (`scenes/transition.ts`): 200 ms fade out, 200 ms fade in                                                                                                                                                                                                | One place for transitions. Ignores extra clicks during the fade, so a double-click can't change scene twice.                                                                                                                                                                                                                                      |
| 2026-11-30 | Placeholder `Button` + `Menu` in `src/ui`: mouse, plus Tab/arrows to focus and Enter/Space to press                                                                                                                                                                                          | Keyboard and (later) gamepad players need focus. Hovering moves focus too, so only one button ever looks selected. Menu ignores repeated key events because Phaser can deliver the same event twice within one frame.                                                                                                                             |
| 2026-11-30 | Seeded RNG: mulberry32 in `systems/rng.ts`; game logic takes an `Rng`, never calls `Math.random()`                                                                                                                                                                                           | Same seed, same rolls: bugs can be replayed and tests can assert exact loot. mulberry32 is tiny and fast; 32 bits of state is plenty for a game.                                                                                                                                                                                                  |
| 2026-11-30 | Saves: one `GameState` in `gameStore`, versioned JSON behind `StorageAdapter`                                                                                                                                                                                                                | One plain object is easy to save, test and balance. A save field with the wrong type rejects the whole save (a silent per-field reset could hide a bug); a missing field gets its new-game value.                                                                                                                                                 |
| 2026-11-30 | An unreadable save starts a new game but is backed up to `dig-and-pawn.save.broken` first                                                                                                                                                                                                    | Autosave would otherwise overwrite it within seconds, losing any chance to recover it by hand.                                                                                                                                                                                                                                                    |
| 2026-11-30 | Autosave on scene change, window blur **and** `pagehide`                                                                                                                                                                                                                                     | Blur and scene changes alone miss a reload right after a change (e.g. adding money in the debug panel, then Cmd+R).                                                                                                                                                                                                                               |
| 2026-11-30 | F9 debug panel is plain HTML and ships in every build, hidden until F9                                                                                                                                                                                                                       | HTML gives a text box for import/export for free. Vercel previews are production builds, so a dev-only panel couldn't be tested there.                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------                                                                                                                                                                           | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------                                                                                                                                                                           | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------                                                              |
| 2026-11-30 | Content is typed data: `ItemDef`/`ItemInstance`, `LocationDef`, `UpgradeDef` in `src/types`, entries in `src/data`                                                                                                                                                                           | New content and balancing mean editing data, not code. A validation test (`contentValidation`) catches broken ids and out-of-range numbers on every `npm test`.                                                                                                                                                                                   |
| 2026-11-30 | Junk = common items flagged `junk: true` (not a separate category)                                                                                                                                                                                                                           | The loot roll needs to pick junk first by the location's junk ratio, and discrimination needs to filter it; one flag does both and keeps one item shape.                                                                                                                                                                                          |
| 2026-11-30 | Rarity multipliers ×1 / ×2 / ×5 / ×12 / ×30 (`src/data/balance.ts`)                                                                                                                                                                                                                          | Roughly doubling-plus per step makes each rarity feel like a real jump. Starting values; E6 tunes them.                                                                                                                                                                                                                                           |
| 2026-11-30 | Items list their `locationIds` and loot tables list their `itemIds`; validation makes them agree                                                                                                                                                                                             | The task asks for both. Writing it twice is easy to get wrong, so the test fails if they disagree.                                                                                                                                                                                                                                                |
| 2026-11-30 | Upgrade effects are `{ stat, add }` or `{ stat, multiply }` with `stat` from a fixed `ModifierStat` list                                                                                                                                                                                     | A misspelt stat is a compile error instead of an upgrade that silently does nothing.                                                                                                                                                                                                                                                              |
| 2026-11-30 | Loot (C3): junk first, then depth-shifted rarity weights, then an item that fits the depth                                                                                                                                                                                                   | Pure function, so it's tested over 10,000 rolls. Leaving out rarities with nothing at that depth means the rolled rarity always has an item, and depth matters: dig deeper for better loot.                                                                                                                                                       |
| 2026-11-30 | Collisions with Phaser Arcade Physics, `fixedStep: false`                                                                                                                                                                                                                                    | Box-against-box collision is all a top-down walk needs. Moving by the real frame time keeps walking smooth on 120 Hz screens, where a fixed 60 Hz physics step would stutter.                                                                                                                                                                     |
| 2026-11-30 | Run length is computed by `runDurationMs(state)`, not stored in the save                                                                                                                                                                                                                     | It's derived from upgrades, so storing it would duplicate data that could drift. No save format change needed.                                                                                                                                                                                                                                    |
| 2026-11-30 | The run's HUD (timer, bag, key hint) is drawn in RunScene, pinned with `setScrollFactor(0)`                                                                                                                                                                                                  | It only exists during a run and reads the run's own timer. The shared UIScene overlay keeps only things shown on every screen (money).                                                                                                                                                                                                            |
| 2026-11-30 | Moving things are images (textures), not shapes; walking speed is a whole number of pixels per frame (120 px/s)                                                                                                                                                                              | Phaser snaps images to whole pixels but not shapes, so a moving rectangle shimmered. Speeds like 100 px/s (1.67 px a frame) move in uneven 1-2-2-1 steps that look like stutter.                                                                                                                                                                  |
| 2026-11-30 | The player snaps to a whole pixel whenever the walking direction changes                                                                                                                                                                                                                     | On a diagonal (1.41 px a frame per axis), x and y with different sub-pixel leftovers round on different frames, so the square zig-zagged and looked tilted. Starting both axes from a whole pixel makes them step together.                                                                                                                       |
| 2026-11-30 | Run camera locked to the player (no lerp), following the player's position snapped to a whole pixel                                                                                                                                                                                          | The task asked for a slight lag, but with pixel art the lag made the square shift by 1 px against the screen (3–4 screen px at the usual zoom). Owner chose the lock. Diagonal steps stay uneven (1.41 px a frame) until the walk animation is made in the art phase.                                                                             |
| 2026-11-30 | Detector signal = distance falloff × depth falloff, following the strongest target                                                                                                                                                                                                           | Multiplying makes depth upgrades matter twice: deeper targets become audible at all, and their weaker peak is harder to pinpoint. Following the strongest target (not a sum) keeps two nearby targets from sounding like one big one.                                                                                                             |
| 2026-11-30 | You can dig within 12 px of a target, not above a signal threshold                                                                                                                                                                                                                           | A threshold would make deep targets, whose peak is only 25–50%, impossible to dig. A distance works for every depth and is easy to feel: the meter turns gold.                                                                                                                                                                                    |
| 2026-11-30 | Beep is a generated Web Audio square wave on Phaser's audio context; mute is the saved `settings.muted`                                                                                                                                                                                      | No sound files needed yet (A8 makes real sounds). Using Phaser's context means Phaser unlocks audio on the first click or key press, which browsers require. Mute already had a save field, so no save-format change.                                                                                                                             |
| 2026-11-30 | Dig (C4) is a timing bar: steps by rarity (3 common … 7 legendary), each smaller and faster; 1 miss = 65, 2 = 30, 3 = broken and lost                                                                                                                                                        | The owner's design, chosen over a first prototype (a side-view soil grid with shovel, trowel and pinpointer). It is quick to learn, and rarer items being harder to dig feels right.                                                                                                                                                              |
| 2026-11-30 | The cursor bounces without stopping and the next step starts at once, ahead of the cursor; passing through the zone is a miss                                                                                                                                                                | Owner playtest: pausing and restarting the sweep each step felt slow. A continuous cursor keeps the dig dynamic; the new zone always appears far enough ahead to react, and passing it counts as a miss so you can't wait forever.                                                                                                                |
| 2026-11-30 | Only a press that lands outside the zone is a miss; letting the cursor pass through the zone costs nothing                                                                                                                                                                                   | Owner playtest: losing condition for not pressing felt wrong. A miss should mean you pressed and missed. The run clock still ticking keeps waiting from being free.                                                                                                                                                                               |
| 2026-11-30 | The dig ignores presses from before it opened                                                                                                                                                                                                                                                | Owner playtest: the Space that opened the dig also counted as the first step's press.                                                                                                                                                                                                                                                             |
| 2026-11-30 | The run clock keeps ticking during a dig; time running out loses the dig                                                                                                                                                                                                                     | Makes speed vs care the core tension. Closes the "Dig timer" open question.                                                                                                                                                                                                                                                                       |
| 2026-11-30 | A target leaves the map when its dig opens, even if abandoned                                                                                                                                                                                                                                | Otherwise you could give up on a bad dig and retry it.                                                                                                                                                                                                                                                                                            |
| 2026-11-30 | Condition labels: Mint 95+, Good 75+, Worn 45+, Damaged 1+, Broken 0                                                                                                                                                                                                                         | Each C4 dig outcome (100, 65, 30) gets a different label, so every miss visibly costs something. Good is left for condition gains (cleaning).                                                                                                                                                                                                     |
| 2026-11-30 | Value = baseValue × rarity × max(0.05, (condition/100)^1.5) × sellPriceMultiplier, rounded, min $1, in `estimatedValue`                                                                                                                                                                      | One function so prices can't drift. A smooth curve (not a multiplier per label) rewards any condition gain; the 1.5 exponent makes clean digs pay; 5% scrap keeps broken items worth something.                                                                                                                                                   |
| 2026-11-30 | Bag (C6) lives in the run, not the save; finds go in with an item card, a full bag asks what to drop, Tab/I views it                                                                                                                                                                         | The bag is a run-time choice. Saving finds is the backroom's job (C7), so the save format doesn't change here.                                                                                                                                                                                                                                    |
| 2026-11-30 | The run clock keeps ticking while the bag is open                                                                                                                                                                                                                                            | Same speed vs care rule as the dig: stopping to reorganise costs time.                                                                                                                                                                                                                                                                            |
| 2026-11-30 | Full-bag choice selects the cheapest item first and ignores presses in its first 0.3 s                                                                                                                                                                                                       | Space is pressed a lot at the end of a dig; a stray press should cost as little as possible.                                                                                                                                                                                                                                                      |
| 2026-11-30 | Every run advances the day by one (C7)                                                                                                                                                                                                                                                       | Simplest rule that closes the "Days" open question. Items keep the day they were found; a later task can allow several runs per day if shop days (E2) need it.                                                                                                                                                                                    |
| 2026-11-30 | Run finds move to the backroom when the run ends, before the summary shows                                                                                                                                                                                                                   | The scene change autosaves, so a reload or closed tab on the summary screen can't lose a run's finds. The summary only displays what was moved.                                                                                                                                                                                                   |
| 2026-11-30 | Shop (C8) is shelves + customers + price notebook, with the dealer as a "skip" option; built in one PR                                                                                                                                                                                       | Owner's design: you place items on a few shelves at prices you choose, don't know what anything is worth at first, and learn from each customer's reaction. Pulls most of E1, E2, E3 and E5 into C8, one PR as the owner asked.                                                                                                                   |
| 2026-11-30 | Real values are hidden everywhere; cards show the notebook's hint, the run summary shows rarity instead of value                                                                                                                                                                             | Pricing is the game: a visible value would make it trivial. Each item kind has its own base value, so the rarity colour alone isn't the answer.                                                                                                                                                                                                   |
| 2026-11-30 | Reactions by price ÷ value: steal ≤80% (buys), fair ≤110% (85%), pricey ≤140% (30%), too pricey (never); same price, same reaction                                                                                                                                                           | Four clear bands give readable feedback. A first version blurred each customer's view by ±10%, but the notebook then showed one price as both fair and pricey (owner playtest), so reactions are exact and only buying is random.                                                                                                                 |
| 2026-11-30 | Common and uncommon items show their value and are priced for you; rare and better start hidden and unpriced                                                                                                                                                                                 | Owner's call after playtesting: cheap items aren't worth puzzling over, so the pricing game is about the finds that matter.                                                                                                                                                                                                                       |
| 2026-11-30 | The notebook stores reactions as fractions of value and shows them in dollars for the selected item                                                                                                                                                                                          | One page per item kind works across conditions: what a worn chain taught also prices a mint one, without the player doing maths.                                                                                                                                                                                                                  |
| 2026-11-30 | Prices are whole dollars, typed (applied on Enter) or nudged with −5/−1/+1/+5 (applied at once)                                                                                                                                                                                              | Owner's request. Applying typed digits only on Enter stops a customer buying at a half-typed price.                                                                                                                                                                                                                                               |
| 2026-11-30 | Dealer cut is 30–50% per item (fixed from its uid) instead of a flat 40%                                                                                                                                                                                                                     | A flat cut reveals the value (offer ÷ 0.4). A per-item cut is still a lowball and a rough hint. Dealer-price upgrades can come later.                                                                                                                                                                                                             |
| 2026-11-30 | Shop day: 60 s, once per day, ~13 customers (one every 3–6 s), x3 fast-forward; needs a priced shelf item to open                                                                                                                                                                            | Owner chose 1 minute. Once per day keeps runs and shop days alternating. Requiring a priced item stops wasting the day by accident.                                                                                                                                                                                                               |
| 2026-11-30 | Backroom and shelves are selected by click or arrow keys, not hover; Tab/Enter press buttons; a scene can claim a key from the Menu                                                                                                                                                          | Hover-select would change the selection while the mouse crosses to a button. `claimKey()` lets Enter confirm a typed price without also pressing the focused button.                                                                                                                                                                              |
| 2026-11-30 | Backroom shows newest finds first; shelf price tags are coloured by the notebook's verdict on that price                                                                                                                                                                                     | Owner playtest: a run's commons sorted below 24 older items and looked lost, and the notebook's lesson wasn't visible where the price is set.                                                                                                                                                                                                     |
| 2026-11-30 | The backroom is called **Storage** on screen; code and save keep `backroom`                                                                                                                                                                                                                  | Owner playtest: "backroom" wasn't clear. "Inventory" could be confused with the run's bag. Keeping the code name avoids a save change.                                                                                                                                                                                                            |
| 2026-11-30 | Storage sorts newest first by default, with a Sort: Newest / Rarity toggle (S key)                                                                                                                                                                                                           | Owner's request: newest first finds the last run's items; rarity first is for picking what to shelve. The choice isn't saved, to keep the save format unchanged.                                                                                                                                                                                  |
| 2026-11-30 | On load, notebook entries that disagree with the reaction rules are dropped (`cleanNotes`)                                                                                                                                                                                                   | Owner playtest: a save from the ±10% version still showed "Fair at $109" and "Pricey at $109". Reactions are exact now, so every stored note can be checked again and wrong ones removed.                                                                                                                                                         |
| 2026-11-30 | Upgrades (C9) go through one `getModifiers(state)`; each level is its own `UpgradeDef` needing the one before                                                                                                                                                                                | One place knows how bonuses combine, so scenes can't disagree. Levels as separate nodes reuse the F6 data shape and the save's `purchasedUpgradeIds`, so there's no save change and P1's tree can use them as they are.                                                                                                                           |
| 2026-11-30 | First upgrades: Bigger Bag, Fresh Batteries, Deeper Coil, Better Shovel, plus Extra Shelf (owner's request), 3 levels each                                                                                                                                                                   | The C9 list plus a shop upgrade so money also grows the shop side. Costs ($40–$450) aim at the E6 pacing target: first upgrade after 1–2 runs.                                                                                                                                                                                                    |
| 2026-11-30 | Better Shovel widens the dig's target zones (`shovelAccuracy` → `targetWidthMultiplier`), not the cursor speed                                                                                                                                                                               | A wider zone is easy to see and feel. Slowing the cursor is left for another tool upgrade.                                                                                                                                                                                                                                                        |
| 2026-11-30 | Upgrades screen is a plain list opened from the shop, blocked while the shop is open                                                                                                                                                                                                         | C9 asks for a simple list; P1 makes the tree. Leaving the shop mid-day would end the day, like "Go detecting".                                                                                                                                                                                                                                    |
| 2026-11-30 | Palette: Endesga 32 (Lospec), every piece of art uses only its 32 colours; files in `art/palette/`                                                                                                                                                                                           | Owner's pick. Warm sand/earth ramps, strong water blues, a long grey ramp for silver and iron, bright golds. One fixed palette keeps art drawn at different times consistent.                                                                                                                                                                     |
| 2026-11-30 | Item icons are 24x24 (one size everywhere); characters about 16x24 in a 32x32 frame; light from the top-left; rules in `docs/ART.md`                                                                                                                                                         | A 24x24 icon fills the existing 28 px bag slot inside its 2 px rarity border, so icons are never scaled. The bigger frame leaves room for the detector sweep and the shovel.                                                                                                                                                                      |
| 2026-11-30 | Outlines: 1 px `#181425` on characters and items, the prop's own darkest shade on props, none on tiles                                                                                                                                                                                       | Dark outlines make small sprites readable at 1x; tiles need to join seamlessly; coloured outlines keep props from looking like stickers on the ground.                                                                                                                                                                                            |
| 2026-11-30 | Sound effects are generated with jsfxr from settings in `src/data/sounds.ts`, rendered at load time; no effect files                                                                                                                                                                         | Our own sounds: nothing to license or download, tiny, and tuned by editing numbers. The detector beep stays a live Web Audio tone because its pitch follows the signal.                                                                                                                                                                           |
| 2026-11-30 | Music: CC0 chiptune loops (Juhani Junkala), a shop theme and one per location, `.ogg` first with an `.mp3` fallback                                                                                                                                                                          | Owner's choice over composing in code. CC0 allows selling the game later. `.ogg` loops without a gap; Safari may need the `.mp3`.                                                                                                                                                                                                                 |
| 2026-11-30 | Volumes `musicVolume` / `sfxVolume` (0–1, 10% steps) in `GameState.settings`, save v3; `muted` (M) silences both and keeps the levels                                                                                                                                                        | The task asks for saved volumes. Steps of 10% keep the numbers clean; mute separate from the levels means unmuting restores them.                                                                                                                                                                                                                 |
| 2026-11-30 | A Pause overlay (P or "II", every screen) pauses all running scenes and holds the volume controls until R1                                                                                                                                                                                   | Owner's choice: volumes live in a pause menu. Pausing Phaser scenes freezes every clock (run, dig, bag, shop day) without touching their code. Paused scenes resume one frame later so the closing key can't leak into them.                                                                                                                      |
| 2026-11-30 | The beep's voice follows the detector tier, which is 1 + Deeper Coil level until P2 adds detector models                                                                                                                                                                                     | The task asks for a beep per tier and only one detector exists; tying it to the coil makes that upgrade audible. P2 replaces the tier source.                                                                                                                                                                                                     |
| 2026-11-30 | Price as % of value only for common/uncommon; for rarer items Bargain/Fair/High come from the price notebook                                                                                                                                                                                 | C8 hides the value of rare-or-better items (learning it is the game). A % of value would give it away, so for those the buttons reuse what customers already said. Owner approved.                                                                                                                                                                |
| 2026-11-30 | Items go on a chosen shelf by clicking an empty shelf or dragging onto it; "To shelf" still takes the first free one                                                                                                                                                                         | E1 asks for drag or click. Both are small, and the old button keeps the keyboard path working. Dropping on a taken shelf swaps (owner playtest: an easy way to change what a shelf shows); clicking a taken shelf still just selects it, for pricing.                                                                                             |
| 2026-12-01 | Art pipeline (A2): Aseprite sheet + JSON per sprite, frames named `{frame}`, listed in `src/data/spriteSheets.ts`, loaded with `load.aseprite`                                                                                                                                               | Phaser reads Aseprite's JSON directly, tags included, so there's no conversion step. Phaser's `createFromAseprite` finds frames by number, so `{frame}` names are required; a test checks every export.                                                                                                                                           |
| 2026-12-01 | Animations from a sheet are created on each sprite (`sprite.anims.createFromAseprite`), not globally                                                                                                                                                                                         | Tags like `walk-left` repeat across characters; global animation keys would clash.                                                                                                                                                                                                                                                                |
| 2026-12-01 | Origin comes from the key prefix: `char-` bottom-centre, `fx-` centre, everything else top-left                                                                                                                                                                                              | One rule in code (`spriteOrigin`) instead of a number per sprite. Characters' feet must be on the frame's bottom row.                                                                                                                                                                                                                             |
| 2026-12-01 | `public/assets` is skipped by Prettier                                                                                                                                                                                                                                                       | Exported JSON is written by the editor; reformatting it would make every re-export show up as a diff and fail `format:check`.                                                                                                                                                                                                                     |
| 2026-12-01 | Texture atlas (free-tex-packer) postponed until item icons arrive (A5) or loading gets slow                                                                                                                                                                                                  | One file per sheet is fine for a few dozen files; an atlas only pays off with many small static images.                                                                                                                                                                                                                                           |
| 2026-11-30 | Upgrade tree (P1): a central START hub with every branch growing outwards from it; node position is `x`, `y` in cells                                                                                                                                                                        | Owner's request ("a central node that unlocks all around") after a first version with parallel rows didn't read as a skill tree. Cells instead of pixels let node sizes change without editing data. The hub isn't an upgrade, so saves don't change.                                                                                             |
| 2026-11-30 | Kept the C9 prerequisites (each level needs the one before); no cross-branch links yet                                                                                                                                                                                                       | Owner's call: cross-links would change the balance just playtested. The tree already draws any number of prerequisites, so P2/P3 can add forks with real content.                                                                                                                                                                                 |
| 2026-11-30 | Buying on the tree is click → "Buy X for $Y?" → Buy, all inside the game                                                                                                                                                                                                                     | The task asks for a confirmation step without browser dialogs. A node that can't be bought opens nothing; the panel says why.                                                                                                                                                                                                                     |
| 2026-11-30 | The tree pans by moving one container, with opaque header and panel strips on top, not with a second camera                                                                                                                                                                                  | Simplest way to keep the title, panel and buttons still while the tree moves. The strips take clicks, so a node panned under them can't be clicked through.                                                                                                                                                                                       |
| 2026-12-01 | Upgrade nodes are 24x24 icon slots with a hover popup (effect, now, cost) instead of price boxes and a bottom panel; buying confirms inside the popup                                                                                                                                        | Owner's request. Item-icon size so A7 can draw upgrade icons with the same rules; initials stand in until then. A popup next to the node keeps the eye on the tree.                                                                                                                                                                               |
| 2026-12-01 | Tree nodes sit on a 16 px grid and are joined by straight lines at any angle (Bresenham, 1 px) instead of right-angled lines on a coarse grid                                                                                                                                                | Owner's request, from a reference skill tree where branches fan out diagonally. Drawing each pixel ourselves keeps diagonals crisp; Phaser's sloped lines are smoothed.                                                                                                                                                                           |
| 2026-12-01 | Epic is `#b55088` (Endesga 32), not a violet; all rarity colours are palette colours                                                                                                                                                                                                         | Owner's pick. Keeps the one-palette rule with no exceptions; it still reads clearly apart from rare blue and legendary gold.                                                                                                                                                                                                                      |
| 2026-12-01 | Item icons and rarity frames are pixel maps in TypeScript (`src/art/`), turned into textures at boot, not PNG files                                                                                                                                                                          | Drawn before A2's Aseprite pipeline landed. Text maps show every pixel in a PR diff and a test can check size, palette and outline. A PNG with the same texture key can replace a map later.                                                                                                                                                      |
| 2026-12-01 | Shop slots grow from 24 to 28 px; storage shows 7 columns instead of 8                                                                                                                                                                                                                       | A 24x24 icon needs the 28 px slot with its 2 px frame (docs/ART.md). 8 columns of 28 px would run into the item panel; extra rows already scroll.                                                                                                                                                                                                 |
| 2026-12-01 | The legendary frame shine stops when "reduce motion" is on                                                                                                                                                                                                                                   | It's a repeating flash; the setting exists to turn those off.                                                                                                                                                                                                                                                                                     |
| 2026-12-01 | Louder, longer detector beep (80 ms, about music level) and dig hit; location music at 0.45, below the shop's 0.6                                                                                                                                                                            | Playtest: the owner heard music and clicks but not the beep or the dig "chk". Measured, both were about half the beach theme's loudness and 50–100 ms long, so the music masked them.                                                                                                                                                             |
| 2026-12-01 | Buy chance is a logistic curve of price ÷ value (steepness 12) between the steal and too-pricey edges, replacing the fixed 85% / 30%                                                                                                                                                         | E2 asks for a curve. Steals always selling and "way too pricey" never selling keep the reaction table true for everyone, and the "done when" items hold by construction.                                                                                                                                                                          |
| 2026-12-01 | Customer types (tourist, collector, bargain hunter) change only the buy chance (the curve's midpoint per rarity), not the reaction                                                                                                                                                           | Owner's choice. If types saw different values, one price would be "fair" and "pricey" at once again (the C8 playtest problem) and the notebook would need a page per type.                                                                                                                                                                        |
| 2026-12-01 | The shop day ends when the last customer leaves, then an end-of-day report opens over the shop                                                                                                                                                                                               | Sales after "Closed" made the closing count wrong. The report (visitors, sales, looked-at-not-sold) shows which prices to change next.                                                                                                                                                                                                            |
| 2026-12-01 | **F8:** base resolution 960x540 instead of 480x270 (2x on a 1080p screen); tiles 32x32, item and upgrade icons 48x48, bag slot 56; every layout and pixel distance doubled; the font is drawn at 2x (each font pixel a 2x2 block)                                                            | The owner compared the UI with Graveyard Keeper: our pixels were twice as big and too coarse for detailed menus. One pixel size for everything (no separate finer UI layer) keeps the art rules simple. Text at 1x was too small in a normal browser window (owner's call), so text keeps its old on-screen size while art gets the finer pixels. |
| 2026-12-01 | **A7:** m5x7 (CC0, Daniel Linssen) replaces our own 5x8 font, as a bitmap font drawn at 2x                                                                                                                                                                                                   | Rounder, more readable letters with real lowercase; CC0 allows commercial use. Drawn at 2x so text keeps the size F8 chose.                                                                                                                                                                                                                       |
| 2026-12-01 | **A7:** UI kit drawn as pixel maps in code: GK-style windows (wooden multi-step bevel, brass trim, iron corner brackets), sunken wells, 4-state wooden buttons, tooltip box, cursor, coin/hourglass and upgrade icons. Frames at 1x, growing in whole steps with the UI scale (`uiArtScale`) | The owner wanted Graveyard Keeper's finer, more detailed menus (the first A7 at 480x270 was too coarse). Pixel maps like A5's: palette-checked by tests and editable as text. One kit for every screen keeps menus consistent.                                                                                                                    |
| 2026-12-01 | **A7:** selection is shown by lighting up the slot's well (lighter inside, bright lip), not a thin outline; keyboard focus on a button shows its hover look; the pause button has a pixel pause icon; no control hints on screen (key lists, "click to…", "Tab / arrows + Enter also work")  | Owner's review of the first A7 build: thin yellow outlines didn't match the frame shapes, "II" looked odd, and controls will be taught by tutorials later.                                                                                                                                                                                        |
| 2026-12-01 | E5: only rare-or-better items get a value range; common and uncommon keep their exact value                                                                                                                                                                                                  | Owner's call: keeps C8's "cheap items aren't worth puzzling over". The range replaces "Value ???".                                                                                                                                                                                                                                                |
| 2026-12-01 | The range sits off-centre around the value, at a fixed spot per item (from its uid), and narrows around that spot                                                                                                                                                                            | A centred range gives the value away (its midpoint). Narrowing around a fixed spot keeps each new range inside the last, so upgrades never contradict what you saw.                                                                                                                                                                               |
| 2026-12-01 | Range width 100%, −30% per Appraisal level, −10% per customer sale of that kind (max 5), never below 10%                                                                                                                                                                                     | Starting values; E6 tunes them. Three levels take 100% to about 34%; sales add a small free narrowing for kinds you sell often.                                                                                                                                                                                                                   |
| 2026-12-01 | Ranges are an upgrade: rare and better stay "Value ???" until Appraisal 1, which unlocks 100%-wide ranges; levels 2-3 narrow them (100% → 49%)                                                                                                                                               | Owner's idea after the first E5 build: unlocking a new way to see value feels like progress, and early pricing stays C8's notebook game. Uncommon stays exact (owner agreed). The "???" items are never pre-selected in the full-bag choice, so it can't hint at their value.                                                                     |
| 2026-12-01 | Expert appraisal is a flat fee by rarity ($15 / $50 / $150), storage items only; the item then behaves like a common one                                                                                                                                                                     | A fee as a share of the value would reveal it. Appraised items show % of value and ratio-based quick prices, which is what paying for the exact value should buy.                                                                                                                                                                                 |
| 2026-12-01 | Item cards and the run summary show the value line (range or exact) instead of C8's notebook hint / rarity                                                                                                                                                                                   | Owner approved. One consistent value line everywhere; the full notebook stays in the shop panel. The summary's layout widened to fit a range.                                                                                                                                                                                                     |
| 2026-12-01 | Detectors (P2) are models you own and equip on their own screen, not upgrade-tree nodes; four models, each with a trade-off                                                                                                                                                                  | Tree nodes are bought once and always on; "own several, use one" needs an equip choice. Trade-offs (wide but shallow, deep but narrow) make switching change how a run plays, as the task asks.                                                                                                                                                   |
| 2026-12-01 | The equipped model sets the base radius, depth and run time; Deeper Coil and Fresh Batteries add on top                                                                                                                                                                                      | Keeps the C9 upgrades worth buying whatever detector you use, and every system still reads one function (`detectorStats`, `runDurationMs`).                                                                                                                                                                                                       |
| 2026-12-01 | Discrimination silences junk (it stays buried) instead of using loot's `discrimination` (less junk spawns)                                                                                                                                                                                   | The task asks that junk gives no signal. Silent junk is something you feel during a run; fewer junk spawns would be invisible. Loot's `discrimination` stays unused.                                                                                                                                                                              |
| 2026-12-01 | Target ID names the metal only from 35% signal, otherwise "?"                                                                                                                                                                                                                                | A guess you have to earn by getting close keeps the hunt; always showing it would make far and deep targets trivial.                                                                                                                                                                                                                              |
| 2026-12-01 | Beep voice comes from the equipped model (wave + pitch), replacing A8's "1 + Deeper Coil level" tier                                                                                                                                                                                         | A8 left the tier for P2 to replace. A pitch shift on top of the wave makes the four models easy to tell apart.                                                                                                                                                                                                                                    |
| 2026-12-01 | Save v4 adds `ownedDetectorIds` and `equippedDetectorId`; load cleans unknown ids                                                                                                                                                                                                            | Equipping is a real choice that must survive a reload. Cleaning on load means a removed or renamed detector can't break a save.                                                                                                                                                                                                                   |
| 2026-12-01 | Detectors screen shows range in metres (1 tile = 1 m) and stats in plain words; batteries range 45–90 s                                                                                                                                                                                      | Owner playtest: "px" meant nothing to a player, depth's purpose wasn't explained, and 60/60/60/75 s barely differed. Battery is now a trade-off (big coil drains it, the slow deep probe gets more).                                                                                                                                              |
| 2026-12-01 | Wide Sweep keeps the starter's 30 cm and 60 s instead of 25 cm and 45 s                                                                                                                                                                                                                      | Owner playtest: the second tier wasn't worth $150 when it was worse than the free detector in two of three stats. A tier may give up one stat for a big gain elsewhere (Deep Probe: range for depth), but not be worse in most of them.                                                                                                           |
| 2026-12-01 | **A4:** the beach is a Tiled map: layers `ground`, `decoration` (tiles), `collision` and `spawns` (rectangles; `spawns` also holds the `player-start` point)                                                                                                                                 | The roadmap's layers. Rectangles on an object layer are easy to draw in Tiled, read without Phaser (so a test checks the real map), and become Arcade Physics boxes like the old hand-placed obstacles.                                                                                                                                           |
| 2026-12-01 | Targets spawn only inside the map's spawn rectangles, each picked in proportion to its area; the old "64 px from the edges" rule became a rule for drawing spawn areas, checked by a test                                                                                                    | Map makers decide where digging makes sense (not under the pier, not in the sea). Weighting by area keeps every patch of sand equally likely.                                                                                                                                                                                                     |
| 2026-12-01 | Beach tileset drawn by a script (`scripts/build-beach-tileset.mjs`, 32x32, Endesga only) and the first map laid out by a one-off script; both are normal Tiled files now                                                                                                                     | Neither Tiled nor Aseprite was installed. A script keeps every tile reproducible and inside the palette; the map is a plain `.tmj` that opens and saves in Tiled.                                                                                                                                                                                 |
| 2026-12-01 | Tile animations (the waves) are defined in Tiled and played by `RunScene` swapping tile indexes; timing from `animationFrame()`                                                                                                                                                              | Phaser 3 draws Tiled maps but ignores their tile animations. Swapping indexes on the scene clock is a few lines and freezes with the pause menu.                                                                                                                                                                                                  |
| 2026-12-01 | **A3:** the player is a detectorist generated with Meshy AI by the owner and converted by script into true pixel art (grid snapped, background removed, frames aligned)                                                                                                                      | After many self-drawn versions and an edited asset pack, the owner made this character with an AI tool and chose it.                                                                                                                                                                                                                              |
| 2026-12-01 | **A3:** the player faces four ways at 1x; walking up or down plays the side walk towards the last side faced; standing still, up and down have their own poses                                                                                                                               | The owner asked for up/down walking back. The owner later asked for him twice as big, so he's shown at 2x (about 130 px).                                                                                                                                                                                                                         |
| 2026-12-01 | **A3:** standing still over a signal plays the detector sweep; the collision box is the feet only                                                                                                                                                                                            | The sweep then shows you're pinpointing something. Feet-only collision is standard top-down: your head can overlap a rock you stand below.                                                                                                                                                                                                        |
| 2026-12-01 | **C10:** a run can be ended early with an "End run" button or Esc, after a yes/no confirm; a full bag offers to head back once; both are disabled during a dig                                                                                                                               | The task asks for one confirm so a misclick can't end a run. Disabling it during a dig (instead of ending the run as a failed dig) keeps Esc's meaning in the dig (give up) and never makes one key press do two things. No bonus or penalty for time left in v1.                                                                                 |
| 2026-12-01 | **E3:** shelf items count looks and passes at their current price, shown on hover; a new price resets both                                                                                                                                                                                   | Owner's choice: counting since the item went on the shelf mixes old prices in, so "5 passes" would still show after a price cut. Bubbles already covered the reactions, so the counters were the only new part.                                                                                                                                   |
| 2026-12-01 | **E6:** balance is checked by a simulation (`npm run sim`, `src/systems/simulation.ts`) that plays the real pure modules with a modelled average player; a test fails CI when a pacing target is missed                                                                                      | Balance set with numbers, not guesses. The player model is a short list of stated assumptions, so it can be argued with and tuned.                                                                                                                                                                                                                |
| 2026-12-01 | **E6:** level 2/3 upgrade costs, detector costs ($185 / $550 / $5000) and the tier 2 location ($220) tuned to the pacing targets; starting money, bag size and shelves moved to `balance.ts`                                                                                                 | First purchase after 1 run, tier 2 at about 18 min, and each tier 1.5–2x longer than the last. The tier 2 location is cheap because the average player buys the cheapest thing first; a costly one would come after the whole tree.                                                                                                               |
| 2026-12-01 | **E7:** tips only at or under 110% of value (the top of "Fair"), chance 5% → 35% from 110% down to a steal, × customer type (tourist 1.5, collector 1, bargain hunter 0.3), amount 5–20% of the price                                                                                        | The roadmap suggested "below 100%", but the Fair button prices at 105%, so players using it would never see a tip. Rewarding fair as well as cheap prices still gives a reason not to max every price. The game has no dealer customer; bargain hunters take the "almost never tips" role.                                                        |
| 2026-12-01 | Tips count in `stats.totalEarned` and separately in `stats.totalTips` (save v6); the day report keeps `earned` (sales) and `tips` apart                                                                                                                                                      | Money is money for the totals, but the report shows tips on their own so the player sees what fair pricing earned them.                                                                                                                                                                                                                           |
| 2026-12-01 | **A6:** shop interior drawn in code (`PixelCanvas` in `src/art/canvas.ts`), one glass case per shelf, extras by shelf count (`shopDecor`); shelves 128 px apart centred at 496                                                                                                               | Furniture is straight edges and panels, so code draws it cleanly and every piece stays in the palette. The old 144 px spacing left no room for the counter once 6 shelves exist. Extra Shelf is the only shop upgrade so far, so the shop's look follows it.                                                                                      |
| 2026-12-01 | **A6:** customers drawn as hand-placed pixel maps, no dark outline; one pose (the tourist) first for the owner's OK before the full set; portraits moved to E4                                                                                                                               | Code-drawn shapes were rejected three times for the A3 player. Placing every pixel by hand is the different approach, checked early so a style miss costs one pose, not twelve. E4 hasn't built the haggle screen, so portraits would show nowhere.                                                                                               |
| 2026-12-01 | **A6 (owner's preview notes):** no status text on the shop floor, an OPEN / CLOSED door sign instead; the selected case lights up instead of a focus outline; rug replaced by a treasure map; the player stands behind the counter; customers enter and leave through the door               | The owner wants the shop to tell its state through the scene itself and the customers' reactions. The thin outline and the rug looked out of place.                                                                                                                                                                                               |
| 2026-12-01 | **A6:** customers built by a script (`scripts/build-customers.py`): hand-shaped body parts in materials, an automatic shading pass with fabric texture, faces by hand                                                                                                                        | The owner asked for the player's texture and less odd body shapes. Shading every pixel by hand for 9 variants is slow and inconsistent; a script shades them all the same way and swaps colours per material.                                                                                                                                     |
| 2026-12-01 | **A6:** customers come from the owner's AI-made sheet, converted like the player; the script-drawn customers (`build-customers.py`) are gone                                                                                                                                                 | Next to the Meshy player, anything drawn in code looked like a different game. An image AI in the same style, converted the same way, matches him.                                                                                                                                                                                                |
| 2026-12-01 | Shop screen redesigned from the owner's Claude Design brief: plaque HUD, Skill tree / Detector top right, new cases with states, register seen from the back, hint ribbon, three-panel tray                                                                                                  | The old screen mixed daily actions with menus in one bottom bar and drew text straight on wood. The brief groups things by what you do and puts all text on plates.                                                                                                                                                                               |
| 2026-12-01 | **A11:** the upgrade tree follows the owner's own design (star layout, 56 px notched nodes, branch colours, price under each node, '?' spots, drag or scroll to move); one click buys; colours snapped to the palette                                                                        |
