import { listItems, parseBody, summarize, toItem } from './records.js'
import { migrateCovers, readCovers } from './coverFiles.js'
import { createPreferences } from './preferences.js'
import { imageLimit } from './coverDownload.js'
import { installCoverBatch } from './coverBatch.js'
import { randomUUID } from 'node:crypto'
import express from 'express'
import multer from 'multer'
import Database from 'better-sqlite3'
import path from 'node:path'
import fs from 'node:fs'

export function createLibrary(dataDir, uploadDir, { search, download }) {
  fs.mkdirSync(dataDir, { recursive: true })
  fs.mkdirSync(uploadDir, { recursive: true })
  const app = express.Router()
  const database = new Database(path.join(dataDir, 'playlog.db'))
  database.pragma('journal_mode = WAL')
  database.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      played INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      portrait_cover TEXT NOT NULL DEFAULT '',
      landscape_cover TEXT NOT NULL DEFAULT '',
      share_cover INTEGER NOT NULL DEFAULT 0,
      gallery TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )
  `)

  migrateCovers(database, uploadDir)
  const batch = installCoverBatch(app, database, uploadDir, { search, download })

  const builtinCategories = [
    { id: 'game', name: '游戏' },
    { id: 'console', name: '游戏机' },
    { id: 'peripheral', name: '外设' },
    { id: 'subscription', name: '订阅' },
  ]
  const categoryInsert = database.prepare('INSERT OR IGNORE INTO categories (id, name, is_builtin, created_at) VALUES (@id, @name, 1, @created_at)')
  const categoryNow = new Date().toISOString()
  builtinCategories.forEach((category) => categoryInsert.run({ ...category, created_at: categoryNow }))

  // Keep older records usable after the built-in hardware type was split into console and peripheral.
  database.prepare(`UPDATE items SET category = 'console'
    WHERE category = 'hardware' AND (source LIKE '%主机%' OR title LIKE '%Switch%')`).run()
  database.prepare("UPDATE items SET category = 'peripheral' WHERE category = 'hardware'").run()
  const insertItem = database.prepare(`INSERT INTO items (id, date, title, category, price, played, source, description,
    portrait_cover, landscape_cover, share_cover, gallery, created_at, updated_at)
    VALUES (@id, @date, @title, @category, @price, @played, @source, @description,
    @portrait_cover, @landscape_cover, @share_cover, @gallery, @created_at, @updated_at)`)

  const preferences = createPreferences(database)
  app.get('/api/preferences', (_request, response) => response.json(preferences.get()))
  app.patch('/api/preferences', (request, response) => {
    const saved = preferences.save(request.body, request.query.initialize === 'true')
    if (!saved) return response.status(400).json({ message: 'Invalid preferences' })
    return response.json(saved)
  })

  const storage = multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, uploadDir),
    filename: (_request, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase()
      callback(null, randomUUID() + extension)
    },
  })
  const upload = multer({
    storage, limits: { fileSize: imageLimit, files: 14 },
    fileFilter(_request, file, callback) {
      if (!/\.(?:jpe?g|png|gif|webp|avif|svg)$/i.test(file.originalname)) {
        return callback(Object.assign(new Error('Unsupported image'), { status: 415 }))
      }
      callback(null, true)
    },
  })

  const deleteStoredFile = (fileName) => {
    if (!fileName) return
    const target = path.join(uploadDir, path.basename(fileName))
    if (fs.existsSync(target)) fs.unlinkSync(target)
  }

  // Only a single file from this library. The owner's uploads directory also contains member folders.
  app.get('/uploads/:name', (req, res) => {
    const { name } = req.params
    if (/[\\/]/.test(name) || name.startsWith('.') || !fs.statSync(path.join(uploadDir, name), { throwIfNoEntry: false })?.isFile()) {
      return res.sendStatus(404)
    }
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
    res.set('X-Content-Type-Options', 'nosniff')
    res.sendFile(name, { root: uploadDir, cacheControl: false })
  })
  app.post('/api/cover-import', async (req, res) => {
    const filename = await download(uploadDir, String(req.body?.url || '').trim())
    res.status(201).json({ path: '/uploads/' + filename })
  })

  app.get('/api/categories', (_request, response) => {
    response.json(database.prepare('SELECT id, name, is_builtin AS builtin FROM categories ORDER BY is_builtin DESC, created_at ASC').all().map((category) => ({ ...category, builtin: Boolean(category.builtin) })))
  })

  app.post('/api/categories', (request, response) => {
    const name = String(request.body?.name || '').trim().replace(/\s+/g, ' ')
    if (!name) return response.status(400).json({ message: 'Category name is required' })
    const existing = database.prepare('SELECT id, name, is_builtin AS builtin FROM categories WHERE name = ? COLLATE NOCASE').get(name)
    if (existing) return response.status(409).json({ message: 'Category already exists' })
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    database.prepare('INSERT INTO categories (id, name, is_builtin, created_at) VALUES (?, ?, 0, ?)').run(id, name, new Date().toISOString())
    return response.status(201).json({ id, name, builtin: false })
  })

  const getStoredRow = (id) => database.prepare('SELECT * FROM items WHERE id = ?').get(id)

  app.get('/api/items', (request, response) => {
    const rows = database.prepare('SELECT * FROM items ORDER BY date DESC, created_at DESC').all()
    response.json(listItems(rows, request.query))
  })

  app.get('/api/items/:id', (request, response) => {
    const row = getStoredRow(request.params.id)
    if (!row) return response.status(404).json({ message: 'Record not found' })
    return response.json(toItem(row))
  })

  const handleFiles = upload.fields([
    { name: 'portraitCover', maxCount: 1 }, { name: 'landscapeCover', maxCount: 1 },
    { name: 'cover', maxCount: 1 }, { name: 'gallery', maxCount: 12 },
  ])
  const validCovers = (covers, current = {}) => ['portrait_cover', 'landscape_cover'].every((key) => {
    const name = covers[key]
    return !name || name === current[key] || (!name.startsWith('.') && !/[\\/]/.test(name) &&
      fs.statSync(path.join(uploadDir, name), { throwIfNoEntry: false })?.isFile())
  })
  const coverInUse = database.prepare('SELECT 1 FROM items WHERE portrait_cover = ? OR landscape_cover = ? LIMIT 1')
  const removeUnusedCovers = (current) => {
    for (const name of [current.portrait_cover, current.landscape_cover]) {
      if (name && !coverInUse.get(name, name)) deleteStoredFile(name)
    }
  }

  app.post('/api/items', handleFiles, (request, response) => {
    const payload = parseBody(request.body)
    if (!payload.title) return response.status(400).json({ message: 'Title is required' })
    const files = request.files || {}
    const covers = readCovers(request.body, files)
    if (!validCovers(covers)) return response.status(400).json({ message: 'Invalid cover path' })
    const gallery = (files.gallery || []).map((file) => `/uploads/${file.filename}`)
    const id = 'item-' + randomUUID()
    const now = new Date().toISOString()
    insertItem.run({ ...payload, id, played: payload.played ? 1 : 0, ...covers, gallery: JSON.stringify(gallery), created_at: now, updated_at: now })
    return response.status(201).json(toItem(getStoredRow(id)))
  })

  app.put('/api/items/:id', handleFiles, (request, response) => {
    const current = getStoredRow(request.params.id)
    if (!current) return response.status(404).json({ message: 'Record not found' })
    const payload = parseBody(request.body, current)
    if (!payload.title) return response.status(400).json({ message: 'Title is required' })
    const files = request.files || {}
    const covers = readCovers(request.body, files, current)
    if (!validCovers(covers, current)) return response.status(400).json({ message: 'Invalid cover path' })
    const uploadedGallery = (files.gallery || []).map((file) => `/uploads/${file.filename}`)
    const gallery = uploadedGallery.length ? [...JSON.parse(current.gallery || '[]'), ...uploadedGallery] : JSON.parse(current.gallery || '[]')
    const now = new Date().toISOString()
    database.prepare(`UPDATE items SET date=@date, title=@title, category=@category, price=@price, played=@played,
      source=@source, description=@description, portrait_cover=@portrait_cover, landscape_cover=@landscape_cover,
      share_cover=@share_cover, gallery=@gallery, updated_at=@updated_at WHERE id=@id`).run({
      ...payload, id: request.params.id, played: payload.played ? 1 : 0, ...covers, gallery: JSON.stringify(gallery), updated_at: now,
    })
    removeUnusedCovers(current)
    return response.json(toItem(getStoredRow(request.params.id)))
  })

  app.delete('/api/items/:id', (request, response) => {
    const current = getStoredRow(request.params.id)
    if (!current) return response.status(404).json({ message: 'Record not found' })
    database.prepare('DELETE FROM items WHERE id = ?').run(request.params.id)
    removeUnusedCovers(current)
    JSON.parse(current.gallery || '[]').forEach((image) => deleteStoredFile(image))
    return response.status(204).end()
  })

  app.get('/api/summary', (_request, response) => {
    const rows = database.prepare('SELECT category, price, played FROM items').all()
    response.json(summarize(rows))
  })
  return { router: app, batch, close() { batch.cancel(); database.close() } }
}
