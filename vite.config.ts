import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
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
      svgr(),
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

            // Select the appropriate Client ID based on build mode
            let clientId: string | undefined;
            if (isDev) {
              clientId = env.VITE_OAUTH_CLIENT_ID_DEV;
              if (clientId) {
                console.log(`✓ Using development OAuth Client ID`);
              }
            } else {
              clientId = env.VITE_OAUTH_CLIENT_ID_PROD;
              if (clientId) {
                console.log(`✓ Using production OAuth Client ID`);
              }
            }

            // Fallback to single Client ID for backwards compatibility
            if (!clientId && env.VITE_OAUTH_CLIENT_ID) {
              clientId = env.VITE_OAUTH_CLIENT_ID;
              console.log(`✓ Using VITE_OAUTH_CLIENT_ID (legacy)`);
            }

            // Replace Client ID in manifest
            if (clientId) {
              manifestContent = manifestContent.replace(
                'YOUR_CLIENT_ID.apps.googleusercontent.com',
                clientId
              );
            } else {
              console.warn(`⚠ No OAuth Client ID found in .env for ${isDev ? 'development' : 'production'} mode - using placeholder`);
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

          // Outside the try so that a missing license file fails the build
          copyFileSync('LICENSE', `${outDir}/LICENSE`);
          copyFileSync('NOTICE', `${outDir}/NOTICE`);
          mkdirSync(`${outDir}/licenses`, { recursive: true });
          copyFileSync('node_modules/@fontsource-variable/inter/LICENSE', `${outDir}/licenses/Inter-OFL.txt`);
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
          options: resolve(__dirname, 'options.html'),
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
