import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Serve the version-matched loader and WASM locally. Only the medical
// Worker loads the variant selected by LiteRT-LM for this browser.
const liteRtRoot = dirname(createRequire(import.meta.url).resolve('@litert-lm/core/package.json'));
cpSync(join(liteRtRoot, 'wasm'), 'public/litert-0.20.1', { recursive: true });

export default defineConfig({
  plugins: [react()],
  base: './',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 2500 },
});
