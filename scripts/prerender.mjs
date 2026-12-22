// Puts the page's real text into dist/index.html, so it can be read before the 3D loads and by search engines.
import fs from 'node:fs'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const { default: App } = await vite.ssrLoadModule('/src/App.jsx')
const html = renderToString(createElement(App))
const f = 'dist/index.html'
fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll(' crossorigin', '').replace('<!--app-->', () => html))
await vite.close()
console.log('prerendered', (html.length / 1024).toFixed(0), 'KB of page')
process.exit(0)
