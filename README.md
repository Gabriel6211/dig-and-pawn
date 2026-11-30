# Dig & Pawn

_Working title._ A pixel-art incremental browser game: dig up treasure with your metal
detector, stock your pawn shop with what you find, haggle with customers and upgrade
everything bit by bit.

Built with [Phaser 3](https://phaser.io), TypeScript and Vite.

## Run it

Requires Node.js 20+ and npm (macOS or Windows).

```bash
npm install
npm run dev       # start the dev server, then open the printed URL
```

| Script            | What it does                                                |
| ----------------- | ----------------------------------------------------------- |
| `npm run dev`     | Dev server with hot reload                                  |
| `npm run build`   | Type-check, then build the game into `dist/`                |
| `npm run preview` | Serve the built `dist/` locally                             |
| `npm run lint`    | Check code with ESLint                                      |
| `npm run format`  | Format all files with Prettier (`format:check` only checks) |
| `npm test`        | Run the Vitest unit tests                                   |

## Project layout

```
src/
  main.ts      Phaser game config (480x270, pixel-perfect scaling)
  scenes/      Phaser scenes: draw things and handle input only
  systems/     Pure game logic (economy, loot, haggling, saves) + tests
  data/        Content: items, locations, upgrades
  ui/          Reusable UI pieces (buttons, panels)
  types/       Shared TypeScript types
public/assets/ Sprites, audio and fonts, served as-is
docs/          Design notes and playtests
```

Design decisions live in [DESIGN.md](DESIGN.md).

## Licence

Copyright © 2026 Gabriel Castellano Robaina. All rights reserved. See [LICENSE](LICENSE).
