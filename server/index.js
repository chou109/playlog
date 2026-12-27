import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { fileURLToPath } from 'node:url'
import { installAccounts } from './accounts.js'
import { createLibrary } from './library.js'
import { searchCovers } from './coverSearch.js'
import { downloadCover } from './coverDownload.js'
import { home } from './ownerSetup.js'

const here = fileURLToPath(import.meta.url)
const distDir = path.resolve(path.dirname(here), '../dist')

export function createApp({ base = home, search = searchCovers, download = downloadCover } = {}) {
  const app = express()
  app.set('trust proxy', 'loopback')
  app.use(express.json({ limit: '4mb' }))
  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'playlog-api' }))

  const dataDir = path.join(base, 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  const legacy = path.join(dataDir, 'playlog.db')
  const backup = path.join(dataDir, 'before-accounts.db')
  if (fs.existsSync(legacy) && !fs.existsSync(backup) && !fs.existsSync(path.join(dataDir, 'accounts.db'))) {
    // Snapshot committed rows including WAL before the first multi-account startup.
    const source = new Database(legacy, { readonly: true })
    try { source.prepare('VACUUM INTO ?').run(backup) } finally { source.close() }
  }
  const libraries = new Map()
  const accounts = installAccounts(app, dataDir, (id) => libraries.get(id)?.batch.cancel())
  app.get('/api/cover-search', async (req, res) => {
    const query = String(req.query.query || '').trim()
    const category = String(req.query.category || 'game')
    const orientation = req.query.orientation === 'portrait' ? 'portrait' : 'landscape'
    const platform = String(req.query.platform || 'auto')
    if (!['auto', 'switch', 'playstation', 'xbox', 'steam', 'launchbox'].includes(platform)) {
      return res.status(400).json({ message: 'Invalid cover platform' })
    }
    const preferredTitle = String(req.query.preferredTitle || '').trim()
    try { res.json(await search(query, category, orientation, platform, preferredTitle)) }
    catch { res.status(502).json({ message: 'Cover search failed' }) }
  })

  app.use((req, res, next) => {
    if (!req.user || !/^\/(?:api|uploads)\//i.test(req.path)) return next()
    const { id } = req.user
    let library = libraries.get(id)
    if (!library) {
      // Folder names come only from the verified session. Never move or reseed the legacy library.
      const suffix = id === 'owner' ? '' : id
      library = createLibrary(path.join(dataDir, suffix), path.join(base, 'uploads', suffix), { search, download })
      libraries.set(id, library)
    }
    clearTimeout(library.timer)
    library.busy = (library.busy || 0) + 1
    res.once('close', () => {
      if (--library.busy === 0) {
        library.timer = setTimeout(() => {
          if (library.batch.running()) return library.timer.refresh()
          library.close()
          libraries.delete(id)
        }, 5 * 60_000)
        library.timer.unref()
      }
    })
    library.router(req, res, next)
  })
  app.locals.close = () => {
    accounts.close()
    for (const library of libraries.values()) {
      clearTimeout(library.timer)
      library.close()
    }
    libraries.clear()
  }
  app.use(['/api', '/uploads'], (_req, res) => res.sendStatus(404))

  if (fs.existsSync(distDir)) {
    app.use((_req, res, next) => {
      res.set('Content-Security-Policy', "frame-ancestors 'self'")
      next()
    })
    app.use(express.static(distDir))
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(distDir, 'index.html')))
  }
  app.use((error, _req, res, _next) => {
    const status = error.status || (error.code?.startsWith('LIMIT_') ? 413 : 500)
    res.status(status).json({ message: status < 500 ? error.message : 'Request failed' })
  })
  return app
}

if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const port = Number(process.env.PORT || 3001)
  const host = process.env.PLAYLOG_HOST || '127.0.0.1'
  createApp().listen(port, host, () => console.log(`Playlog API listening on http://${host}:${port}`))
}
