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
  );
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )
`)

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

const coverSearchHeaders = { 'User-Agent': 'Playlog/1.0 (personal library)' }
const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, { ...options, headers: { ...coverSearchHeaders, ...(options.headers || {}) }, signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw new Error(`Remote service returned ${response.status}`)
  return response.json()
}

const getCoverOrientation = (width, height) => Number(width) > Number(height) ? 'landscape' : 'portrait'

const searchSteamCovers = async (query, orientation) => {
  const url = new URL('https://store.steampowered.com/api/storesearch/')
  url.searchParams.set('term', query)
  url.searchParams.set('l', 'english')
  url.searchParams.set('cc', 'us')
  url.searchParams.set('max_results', '10')
  const result = await fetchJson(url)
  const items = (result.items || []).filter((item) => item.type === 'app').slice(0, 8)
  return items.map((item) => {
    const id = String(item.id)
    const landscape = item.tiny_image || `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`
    const portrait = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`
    return {
      id: `steam-${id}-${orientation}`,
      title: item.name,
      url: orientation === 'portrait' ? portrait : landscape,
      thumbnail: orientation === 'portrait' ? portrait : landscape,
      provider: 'Steam',
    }
  })
}

const searchSteamGridDb = async (query, orientation) => {
  const apiKey = process.env.STEAMGRIDDB_API_KEY
  if (!apiKey) return []
  const searchUrl = `https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(query)}`
  const searchResult = await fetchJson(searchUrl, { headers: { Authorization: `Bearer ${apiKey}` } })
  const game = searchResult.data?.[0]
  if (!game) return []
  const gridsUrl = new URL(`https://www.steamgriddb.com/api/v2/grids/game/${game.id}`)
  gridsUrl.searchParams.set('types', 'static')
  gridsUrl.searchParams.set('dimensions', orientation === 'portrait' ? '600x900,342x482' : '920x430,460x215')
  gridsUrl.searchParams.set('limit', '8')
  const grids = await fetchJson(gridsUrl, { headers: { Authorization: `Bearer ${apiKey}` } })
  return (grids.data || []).map((grid) => ({
    id: `sgdb-${grid.id}`,
    title: game.name,
    url: grid.url,
    thumbnail: grid.thumb || grid.url,
    provider: 'SteamGridDB',
  }))
}

const searchOpenverseCovers = async (query, category, orientation) => {
  const hints = { console: 'game console', peripheral: 'gaming peripheral', subscription: 'subscription service', game: 'video game' }
  const fetchResults = async (term) => {
    const url = new URL('https://api.openverse.org/v1/images/')
    url.searchParams.set('q', term)
    url.searchParams.set('page_size', '12')
    return fetchJson(url)
  }
  const firstResult = await fetchResults(query)
  const result = firstResult.results?.length ? firstResult : await fetchResults(`${query} ${hints[category] || ''}`.trim())
  return (result.results || []).filter((image) => {
    if (!image.width || !image.height) return true
    return getCoverOrientation(image.width, image.height) === orientation
  }).slice(0, 8).map((image) => ({
    id: `openverse-${image.id}`,
    title: image.title || query,
    url: image.url,
    thumbnail: image.thumbnail || image.url,
    provider: `Openverse · ${image.source || image.provider || 'image'}`,
    attribution: image.attribution || '',
  }))
}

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

const getImageExtension = (contentType, remoteUrl) => {
  const type = String(contentType || '').split(';')[0].toLowerCase()
  const byType = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif' }
  if (byType[type]) return byType[type]
  const extension = path.extname(new URL(remoteUrl).pathname).toLowerCase()
  return ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(extension) ? extension : '.jpg'
}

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

app.get('/api/cover-search', async (request, response) => {
  const query = String(request.query.query || '').trim()
  const category = String(request.query.category || 'game')
  const orientation = request.query.orientation === 'landscape' ? 'landscape' : 'portrait'
  if (!query) return response.json([])
  try {
    if (category === 'game') {
      const steamGridResults = await searchSteamGridDb(query, orientation).catch(() => [])
      return response.json(steamGridResults.length ? steamGridResults : await searchSteamCovers(query, orientation))
    }
    return response.json(await searchOpenverseCovers(query, category, orientation))
  } catch (error) {
    return response.status(502).json({ message: error instanceof Error ? error.message : 'Cover search failed' })
  }
})

app.post('/api/cover-import', async (request, response) => {
  const remoteUrl = String(request.body?.url || '').trim()
  let parsedUrl
  try { parsedUrl = new URL(remoteUrl) } catch { return response.status(400).json({ message: 'A valid image URL is required' }) }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) return response.status(400).json({ message: 'Only HTTP and HTTPS image URLs are supported' })
  try {
    const remote = await fetch(parsedUrl, { headers: coverSearchHeaders, signal: AbortSignal.timeout(20000) })
    if (!remote.ok) return response.status(502).json({ message: `Image download failed with ${remote.status}` })
    const contentType = remote.headers.get('content-type') || ''
    if (!contentType.startsWith('image/')) return response.status(415).json({ message: 'The selected URL is not an image' })
    const buffer = Buffer.from(await remote.arrayBuffer())
    if (buffer.byteLength > 10 * 1024 * 1024) return response.status(413).json({ message: 'Image is larger than 10 MB' })
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${getImageExtension(contentType, remoteUrl)}`
    fs.writeFileSync(path.join(uploadDir, filename), buffer)
    return response.status(201).json({ path: `/uploads/${filename}` })
  } catch (error) {
    return response.status(502).json({ message: error instanceof Error ? error.message : 'Image download failed' })
  }
})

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
  const importedCover = String(request.body.coverPath || '').startsWith('/uploads/') ? path.basename(request.body.coverPath) : ''
  const cover = files.cover?.[0]?.filename || importedCover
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
  const importedCover = String(request.body.coverPath || '').startsWith('/uploads/') ? path.basename(request.body.coverPath) : ''
  const cover = files.cover?.[0]?.filename || importedCover || current.cover
  const uploadedGallery = (files.gallery || []).map((file) => `/uploads/${file.filename}`)
  const gallery = uploadedGallery.length ? [...JSON.parse(current.gallery || '[]'), ...uploadedGallery] : JSON.parse(current.gallery || '[]')
  const now = new Date().toISOString()
  database.prepare(`UPDATE items SET date=@date, title=@title, category=@category, price=@price, played=@played,
    source=@source, description=@description, cover=@cover, gallery=@gallery, updated_at=@updated_at WHERE id=@id`).run({
    ...payload, id: request.params.id, played: payload.played ? 1 : 0, cover, gallery: JSON.stringify(gallery), updated_at: now,
  })
  if (cover !== current.cover) deleteStoredFile(current.cover)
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
