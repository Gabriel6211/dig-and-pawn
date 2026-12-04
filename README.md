# Dig & Pawn

_Working title._ A pixel-art incremental browser game: dig up treasure with your metal
detector, stock your pawn shop with what you find, haggle with customers and upgrade
everything bit by bit.

Built with [Phaser 3](https://phaser.io), TypeScript and Vite.

**Play it:** https://dig-and-pawn.vercel.app (updates on every merge to `main`; every pull request gets its own preview link)

How the game works lives in the code: tunable numbers in `src/data/balance.ts`, content in
`src/data/`. ### Adding text

Put the English in `src/i18n/en.ts` and the Spanish in `src/i18n/es.ts` under the same key (the
build fails if one is missing), then use `t('key')` while building the scene. `{name}` is a
placeholder: `t('key', { name })`. For a new letter, add it to `CHARS` in `scripts/build-font.mjs`
and run that script.

Design decisions are explained in each PR's description.

## Run it

Requires Node.js 20+ and npm (macOS or Windows).

```bash
npm install
npm run dev       # start the dev server, then open the printed URL
```

| Script            | What it does                                                 |
| ----------------- | ------------------------------------------------------------ |
| `npm run dev`     | Dev server with hot reload                                   |
| `npm run build`   | Type-check, then build the game into `dist/`                 |
| `npm run preview` | Serve the built `dist/` locally                              |
| `npm run lint`    | Check code with ESLint                                       |
| `npm run format`  | Format all files with Prettier (`format:check` only checks)  |
| `npm test`        | Run the Vitest unit tests                                    |
| `npm run sim`     | Simulate a player's progression and check the pacing targets |

## How we work

Every change goes through a pull request, never straight to `main`:

1. Work on a branch (one roadmap task per branch, see `scripts/worktree.sh`).
2. Open a pull request. Two things happen automatically:
   - **Vercel** builds that branch and comments a **preview link** on the PR: play the change there.
   - **GitHub Actions** runs lint, format check, tests and build (the "CI" check).
3. Merge only when the preview plays well and CI is green. Vercel then updates the live URL.

Hosting is Vercel's free Hobby plan (static files only, no server).

## Project layout

```
src/
  main.ts      Phaser game config (960x540, pixel-perfect scaling)
  scenes/      Phaser scenes: draw things and handle input only
               Boot -> Preload -> Title -> (Character) -> Shop -> LocationSelect -> Run ->
               RunSummary -> Shop,
               plus SettingsScene (from Title or Pause), CreditsScene (from CREDITS.md),
               UIScene (the HUD overlay), HintScene (tutorial hints), DigScene (the dig, over Run) and
               PauseScene (P, over everything), ConfirmScene (yes/no over Run);
               transition.ts fades between them
  audio/       Sound: effects made with jsfxr, music crossfades, the detector beep
  systems/     Pure game logic (economy, loot, haggling, saves) + tests
  data/        Content: items, locations, upgrades
  art/         Pixel art drawn in code: palette, item icons, rarity frames, UI kit + tests
  ui/          UI kit: Panel (9-slice), Button, Menu keyboard focus, font, cursor, item slots
  debug/       Hidden F9 debug panel (add money or items, export/import/reset the save)
  i18n/        The game's text, one file per language (en.ts, es.ts) + tests
  types/       Shared TypeScript types
public/assets/ Sprites, tile maps, audio and fonts, served as-is (see docs/ART.md)
art/           Art source files (.aseprite, the palette)
docs/          Design notes and playtests
```

### Adding text

Put the English in `src/i18n/en.ts` and the Spanish in `src/i18n/es.ts` under the same key (the
build fails if one is missing), then use `t('key')` while building the scene. `{name}` is a
placeholder: `t('key', { name })`. For a new letter, add it to `CHARS` in `scripts/build-font.mjs`
and run that script.

Design decisions are explained in each PR's description. Every asset's source
and licence is in [CREDITS.md](CREDITS.md).

## Licence

Copyright © 2026 Gabriel Castellano Robaina. All rights reserved. See [LICENSE](LICENSE).
