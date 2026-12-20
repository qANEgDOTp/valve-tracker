import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'

function webPwa(): Plugin {
  let output = ''
  let base = '/'
  return {
    name: 'valve-tracker-pwa',
    apply: 'build',
    configResolved(config) {
      output = resolve(config.root, config.build.outDir)
      base = config.base
    },
    transformIndexHtml(html) {
      return {
        html: html.replace('<html lang="ru">','<html lang="ru" class="web-document">')
          .replace('initial-scale=1','initial-scale=1, viewport-fit=cover').replaceAll('#080809','#252b49'),
        tags: [
          {tag:'link',attrs:{rel:'manifest',href:base+'manifest.webmanifest'},injectTo:'head'},
          {tag:'link',attrs:{rel:'apple-touch-icon',href:base+'pwa/apple-touch-icon.png'},injectTo:'head'},
          {tag:'meta',attrs:{name:'apple-mobile-web-app-capable',content:'yes'},injectTo:'head'},
          {tag:'meta',attrs:{name:'apple-mobile-web-app-status-bar-style',content:'default'},injectTo:'head'},
        ],
      }
    },
    closeBundle() {
      const files = ['index.html','mark.svg','manifest.webmanifest','pwa/icon-192.png','pwa/icon-512.png','pwa/apple-touch-icon.png',
        ...readdirSync(resolve(output,'assets')).map(name=>'assets/'+name)]
      const digest = createHash('sha256')
      for (const file of files) digest.update(readFileSync(resolve(output,file)))
      const worker = readFileSync(fileURLToPath(new URL('./src/web-sw.js',import.meta.url)),'utf8')
      const version = digest.update(worker).digest('hex').slice(0,16)
      writeFileSync(resolve(output,'sw.js'),worker.replace('__PRECACHE_FILES__',JSON.stringify(files)).replace('__BUILD_VERSION__',version))
    },
  }
}

export default defineConfig(({ mode }) => {
  const web = mode === 'web'
  const basePath = process.env.PAGES_BASE_PATH?.replace(/^\/+|\/+$/g,'')
  return {
    base: web && basePath ? '/'+basePath+'/' : '/',
    plugins: [react(), tailwind(), ...(web?[webPwa()]:[])],
    resolve: web ? { alias: [{
      find: /^(?:\.\/native|(?:\.\.?\/)+services\/native)$/,
      replacement: fileURLToPath(new URL('./src/services/browser.ts',import.meta.url)),
    }] } : undefined,
    clearScreen: false,
    server: {
      host: '127.0.0.1',
      port: web ? 5173 : 1420,
      strictPort: true,
      watch: { ignored: ['**/src-tauri/**'] },
    },
    build: {
      outDir: web ? 'dist-web' : 'dist',
      target: web ? 'es2020' : 'es2022',
      rollupOptions: { output: { manualChunks: { charts: ['recharts'] } } },
    },
  }
})
