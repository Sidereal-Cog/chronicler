import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isFirefox = mode.includes('firefox');
  const isDev = mode.includes('development');

  // Load env variables
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'copy-manifest-and-icons',
        writeBundle() {
          const manifestSrc = isFirefox ? 'manifest-firefox.json' : 'manifest-chrome.json';
          const outDir = `dist/${isFirefox ? 'firefox' : 'chrome'}`;

          try {
            // Ensure directory exists
            if (!existsSync(outDir)) {
              mkdirSync(outDir, { recursive: true });
            }

            // Read, process, and write manifest with env variable substitution
            let manifestContent = readFileSync(manifestSrc, 'utf-8');

            // Replace client ID if env variable is set
            if (env.VITE_OAUTH_CLIENT_ID) {
              manifestContent = manifestContent.replace(
                'YOUR_CLIENT_ID.apps.googleusercontent.com',
                env.VITE_OAUTH_CLIENT_ID
              );
              console.log(`✓ Injected OAuth Client ID into manifest`);
            } else {
              console.warn('⚠ VITE_OAUTH_CLIENT_ID not found in .env - using placeholder');
            }

            writeFileSync(`${outDir}/manifest.json`, manifestContent);
            console.log(`Copied ${manifestSrc} to ${outDir}/manifest.json`);

            // Copy icons
            const icons = ['icon-16.png', 'icon-48.png', 'icon-128.png'];
            icons.forEach(icon => {
              const src = `public/${icon}`;
              const dest = `${outDir}/${icon}`;
              if (existsSync(src)) {
                copyFileSync(src, dest);
                console.log(`Copied ${icon}`);
              }
            });
          } catch (err) {
            console.error('Failed to copy files:', err);
          }
        }
      }
    ],
    build: {
      outDir: `dist/${isFirefox ? 'firefox' : 'chrome'}`,
      emptyOutDir: true,
      sourcemap: isDev ? 'inline' : false,
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          background: resolve(__dirname, 'src/background.ts'),
        },
        output: {
          entryFileNames: (chunkInfo) => {
            return chunkInfo.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js';
          },
        },
      },
    },
  };
});
