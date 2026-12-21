import express from 'express'
import multer from 'multer'
import Database from 'better-sqlite3'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { seedItems } from '../src/data/seed.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const dataDir = path.join(__dirname, 'data')
const uploadDir = path.join(__dirname, 'uploads')
fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(uploadDir, { recursive: true })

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
    cover TEXT NOT NULL DEFAULT '',
    gallery TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`)

const toItem = (row) => ({
  ...row,
  price: Number(row.price),
  played: Boolean(row.played),
  gallery: JSON.parse(row.gallery || '[]'),
  cover: row.cover ? `/uploads/${row.cover}` : '',
})

const insertItem = database.prepare(`INSERT INTO items (id, date, title, category, price, played, source, description, cover, gallery, created_at, updated_at)
  VALUES (@id, @date, @title, @category, @price, @played, @source, @description, @cover, @gallery, @created_at, @updated_at)`)

if (database.prepare('SELECT COUNT(*) AS count FROM items').get().count === 0) {
  const now = new Date().toISOString()
  const seedTransaction = database.transaction(() => {
    seedItems.forEach((item) => insertItem.run({
      id: item.id, date: item.date, title: item.title, category: item.category, price: item.price,
      played: item.played ? 1 : 0, source: item.source || '', description: item.description || '', cover: '', gallery: '[]', created_at: now, updated_at: now,
    }))
  })
  seedTransaction()
}

const app = express()
app.use(express.json({ limit: '4mb' }))
app.use('/uploads', express.static(uploadDir))

const storage = multer.diskStorage({
  destination: (_request, _file, callback) => callback(null, uploadDir),
  filename: (_request, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase() || '.jpg'
    callback(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`)
  },
})
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024, files: 13 } })

const deleteStoredFile = (fileName) => {
  if (!fileName) return
  const target = path.join(uploadDir, path.basename(fileName))
  if (fs.existsSync(target)) fs.unlinkSync(target)
}

const parseBody = (body, current = {}) => ({
  date: String(body.date || current.date || new Date().toISOString().slice(0, 10)),
  title: String(body.title || current.title || '').trim(),
  category: String(body.category || current.category || 'game'),
  price: Math.max(0, Number(body.price ?? current.price ?? 0) || 0),
  played: body.played === true || body.played === 'true' || body.played === '1' || (body.played === undefined && Boolean(current.played)),
  source: String(body.source ?? current.source ?? '').trim(),
  description: String(body.description ?? current.description ?? '').trim(),
})

const getStoredRow = (id) => database.prepare('SELECT * FROM items WHERE id = ?').get(id)

app.get('/api/health', (_request, response) => response.json({ ok: true, service: 'playlog-api' }))

app.get('/api/items', (request, response) => {
  const { search = '', category = 'all', played = 'all' } = request.query
  const rows = database.prepare('SELECT * FROM items ORDER BY date DESC, created_at DESC').all()
    .map(toItem)
    .filter((item) => category === 'all' || item.category === category)
    .filter((item) => played === 'all' || (played === 'played' ? item.played : !item.played))
    .filter((item) => `${item.title} ${item.source} ${item.description}`.toLowerCase().includes(String(search).toLowerCase()))
  response.json(rows)
})

app.get('/api/items/:id', (request, response) => {
  const row = getStoredRow(request.params.id)
  if (!row) return response.status(404).json({ message: 'Record not found' })
  return response.json(toItem(row))
})

const handleFiles = upload.fields([{ name: 'cover', maxCount: 1 }, { name: 'gallery', maxCount: 12 }])

app.post('/api/items', handleFiles, (request, response) => {
  const payload = parseBody(request.body)
  if (!payload.title) return response.status(400).json({ message: 'Title is required' })
  const files = request.files || {}
  const cover = files.cover?.[0]?.filename || ''
  const gallery = (files.gallery || []).map((file) => `/uploads/${file.filename}`)
  const id = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const now = new Date().toISOString()
  insertItem.run({ ...payload, id, played: payload.played ? 1 : 0, cover, gallery: JSON.stringify(gallery), created_at: now, updated_at: now })
  return response.status(201).json(toItem(getStoredRow(id)))
})

app.put('/api/items/:id', handleFiles, (request, response) => {
  const current = getStoredRow(request.params.id)
  if (!current) return response.status(404).json({ message: 'Record not found' })
  const payload = parseBody(request.body, current)
  if (!payload.title) return response.status(400).json({ message: 'Title is required' })
  const files = request.files || {}
  const cover = files.cover?.[0]?.filename || current.cover
  const uploadedGallery = (files.gallery || []).map((file) => `/uploads/${file.filename}`)
  const gallery = uploadedGallery.length ? [...JSON.parse(current.gallery || '[]'), ...uploadedGallery] : JSON.parse(current.gallery || '[]')
  const now = new Date().toISOString()
  database.prepare(`UPDATE items SET date=@date, title=@title, category=@category, price=@price, played=@played,
    source=@source, description=@description, cover=@cover, gallery=@gallery, updated_at=@updated_at WHERE id=@id`).run({
    ...payload, id: request.params.id, played: payload.played ? 1 : 0, cover, gallery: JSON.stringify(gallery), updated_at: now,
  })
  return response.json(toItem(getStoredRow(request.params.id)))
})

app.delete('/api/items/:id', (request, response) => {
  const current = getStoredRow(request.params.id)
  if (!current) return response.status(404).json({ message: 'Record not found' })
  deleteStoredFile(current.cover)
  JSON.parse(current.gallery || '[]').forEach((image) => deleteStoredFile(image))
  database.prepare('DELETE FROM items WHERE id = ?').run(request.params.id)
  return response.status(204).end()
})

app.get('/api/summary', (_request, response) => {
  const rows = database.prepare('SELECT category, price, played FROM items').all()
  response.json({
    total: rows.reduce((sum, row) => sum + Number(row.price), 0),
    records: rows.length,
    games: rows.filter((row) => row.category === 'game').length,
    unplayed: rows.filter((row) => !row.played).length,
  })
})

const distDir = path.join(rootDir, 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((request, response, next) => {
    if (request.path.startsWith('/api/') || request.path.startsWith('/uploads/')) return next()
    return response.sendFile(path.join(distDir, 'index.html'))
  })
}

const port = Number(process.env.PORT || 3001)
app.listen(port, () => console.log(`Playlog API listening on http://localhost:${port}`))
