import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// "npm run build" makes the normal site in dist/. "npm run build:single" makes one file that opens on its own, in dist-single/.
export default defineConfig(({ mode }) => {
  const single = mode === 'single' || process.env.SINGLE === '1';
  return {
    base: './',
    plugins: single ? [viteSingleFile({ removeViteModuleLoader: true })] : [],
    build: {
      target: 'esnext',
      outDir: process.env.OUT_DIR || (single ? 'dist-single' : 'dist'),
      chunkSizeWarningLimit: 1500,
      assetsInlineLimit: single ? 100_000_000 : 4096,
    },
    test: { include: ['tests/unit/**/*.test.{js,ts}'], environment: 'node' },
  };
});
