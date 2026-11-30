import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths ('./assets/...') so the same build works at any URL:
  // GitHub Pages (/dig-and-pawn/), itch.io, or a local file server.
  base: './',
  server: {
    // Task worktrees live in .claude/worktrees; don't watch their files.
    watch: { ignored: ['**/.claude/**'] },
  },
  build: {
    // Phaser alone is ~1.2 MB minified (~320 KB gzipped). That's expected for a
    // game engine, so only warn if a chunk grows well beyond it.
    chunkSizeWarningLimit: 1600,
  },
});
