/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths ('./assets/...') so the same build works at any URL:
  // Vercel, itch.io, a sub-path, or a local file server.
  base: './',
  build: {
    // Phaser alone is ~1.2 MB minified (~320 KB gzipped). That's expected for a
    // game engine, so only warn if a chunk grows well beyond it.
    chunkSizeWarningLimit: 1600,
  },
  test: {
    // The simulation and map tests take about 2 s, but on a busy Mac they
    // can pass Vitest's 5 s default and fail for no real reason (P8).
    testTimeout: 30000,
  },
});
