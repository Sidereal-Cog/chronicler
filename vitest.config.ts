import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: './tests/setup.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'tests/',
        'scripts/',
        // Old HTML reports in the project root would otherwise count as source
        'coverage/',
        // Only interfaces, so there's no runtime code to cover
        'src/types.ts',
        'src/main.tsx',
        'src/pages/options-main.tsx',
        '**/*.d.ts',
        '**/*.config.*',
        '**/mockData/',
        'dist/'
      ]
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
});