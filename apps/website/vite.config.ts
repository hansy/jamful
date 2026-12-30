import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { defineConfig, type Plugin } from 'vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

const EXTENSION = resolve(import.meta.dirname, '../extension')
const HOME = resolve(import.meta.dirname, 'src/home')

// Vite reads the extension's tsconfig, which extends one that only `wxt prepare` makes. A fresh
// checkout, like the one that deploys, has none.
const generated = join(EXTENSION, '.wxt/tsconfig.json')
if (!existsSync(generated)) {
  mkdirSync(dirname(generated), { recursive: true })
  writeFileSync(generated, '{}\n')
}

/** The homepage runs the extension's real popup, with the browser and the server faked. */
const popup = (): Plugin => ({
  name: 'jamful:popup',
  enforce: 'pre',
  resolveId(id, from) {
    if (!from?.startsWith(EXTENSION)) return
    if (id === 'wxt/browser') return join(HOME, 'browser.ts')
    if (/\/covers$/.test(id)) return join(HOME, 'covers.ts')
  },
})

/**
 * Gameplay clips. A build only has the ones in `public/clips`, whose creators said yes. The dev
 * server also shows the ones in `clips`, which git ignores.
 */
const clips = (): Plugin => {
  const approved = resolve(import.meta.dirname, 'public/clips')
  const waiting = resolve(import.meta.dirname, 'clips')
  const idsIn = (dir: string) =>
    existsSync(dir) ? readdirSync(dir).flatMap((f) => (f.endsWith('.mp4') ? [f.slice(0, -4)] : [])) : []
  let dev = false
  return {
    name: 'jamful:clips',
    configResolved(config) {
      dev = config.command === 'serve'
    },
    resolveId: (id) => (id === 'virtual:clips' ? '\0virtual:clips' : undefined),
    load: (id) =>
      id === '\0virtual:clips'
        ? `export default ${JSON.stringify([...idsIn(approved), ...(dev ? idsIn(waiting) : [])])}`
        : undefined,
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const file = /^\/clips\/([\w-]+\.(?:mp4|jpg))$/.exec(req.url ?? '')?.[1]
        if (file && existsSync(join(waiting, file))) req.url = `/@fs${join(waiting, file)}`
        next()
      })
    },
  }
}

const config = defineConfig({
  resolve: { tsconfigPaths: true, dedupe: ['react', 'react-dom'] },
  plugins: [
    popup(),
    clips(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
