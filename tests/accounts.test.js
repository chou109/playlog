import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { workspace, launch, setupCode } from './appFixture.js'

test('only a valid local setup code can bind the old library, including preferences and files', async (t) => {
  const base = workspace(t)
  const old = new Database(path.join(base, 'data/playlog.db'))
  old.pragma('journal_mode = WAL')
  old.exec(`CREATE TABLE items (id TEXT PRIMARY KEY, date TEXT, title TEXT, price REAL, category TEXT, played INTEGER,
    source TEXT, description TEXT, portrait_cover TEXT, landscape_cover TEXT, share_cover INTEGER, gallery TEXT, created_at TEXT, updated_at TEXT);
    INSERT INTO items VALUES ('old','2023-01-01','Original',13,'game',1,'store','notes','old.jpg','',1,'["/uploads/photo.jpg"]','1','2');
    CREATE TABLE preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO preferences VALUES ('theme','"p4"');`)
  fs.mkdirSync(path.join(base, 'uploads'))
  for (const filename of ['old.jpg', 'photo.jpg']) fs.writeFileSync(path.join(base, 'uploads', filename), filename)
  const app = await launch(base)
  old.close()
  try {
    const backup = new Database(path.join(base, 'data/before-accounts.db'), { readonly: true })
    assert.equal(backup.prepare('SELECT title FROM items').get().title, 'Original')
    backup.close()
    const owner = app.client()
    const member = app.client()
    for (const route of ['/api/items', '/api/summary', '/api/categories', '/api/preferences', '/uploads/old.jpg', '/api/cover-search']) {
      assert.equal((await member.request(route)).status, 401)
    }
    assert.equal((await member.auth('register', 'visitor')).status, 403)
    assert.equal((await member.auth('setup', 'visitor', { code: 'wrong' })).status, 403)
    const stale = setupCode(base)
    const code = setupCode(base)
    assert.equal((await member.auth('setup', 'visitor', { code: stale })).status, 403)
    const response = await owner.auth('setup', '原用户', { code })
    assert.equal((await response.json()).user.role, 'admin')
    assert.match(response.headers.get('set-cookie'), /HttpOnly/)
    assert.equal((await member.auth('setup', 'visitor', { code })).status, 403)
    assert.equal((await owner.json('/api/preferences')).theme, 'p4')
    assert.equal((await owner.json('/api/items/old')).description, 'notes')
    assert.deepEqual((await owner.json('/api/items/old')).gallery, ['/uploads/photo.jpg'])
    assert.equal(await (await owner.request('/uploads/old.jpg')).text(), 'old.jpg')

    const { user } = await (await member.auth('register', 'visitor', { role: 'admin' })).json()
    assert.equal(user.role, 'member')
    assert.equal((await member.request('/api/users')).status, 403)
    for (const url of ['file:///a.jpg', 'http://127.0.0.1/image.png', 'http://[::1]/image.png']) {
      assert.equal((await member.request('/api/cover-import', 'POST', { url })).status, 400)
    }
    assert.equal((await member.json('/api/preferences')).theme, 'p5')
    assert.deepEqual(await member.json('/api/items'), [])
    assert.equal((await member.json('/api/summary')).records, 0)
    assert.equal((await member.request('/api/items/old', 'DELETE')).status, 404)
    assert.equal((await member.request('/api/items/old', 'PUT', { title: 'no' })).status, 404)
    assert.equal((await member.request('/uploads/old.jpg')).status, 404)
    assert.equal((await member.request('/uploads/photo.jpg')).status, 404)
    assert.equal((await member.request('/api/items', 'POST', { title: 'bad', landscapeCoverPath: '/uploads/old.jpg' })).status, 400)
    const item = new FormData()
    item.set('title', 'New')
    item.set('price', '19.99')
    item.set('portraitCover', new Blob(['one'], { type: 'image/png' }), 'cover.png')
    const result = await member.json('/api/items', 'POST', item)
    assert.equal(await (await member.request(result.portraitCover)).text(), 'one')
    assert.equal((await owner.request(result.portraitCover)).status, 404)
    assert.equal((await owner.request('/uploads/' + user.id + '/' + path.basename(result.portraitCover))).status, 404)
    const ownerSummary = await owner.json('/api/summary')
    assert.equal(ownerSummary.total, 13)
    assert.equal(ownerSummary.unplayedTotal, 0)
    assert.equal((await member.json('/api/summary')).unplayedTotal, 19.99)
    await member.request('/api/preferences', 'PATCH', { theme: 'p3' })
    assert.equal((await owner.json('/api/preferences')).theme, 'p4')
    await member.request('/api/categories', 'POST', { name: 'Custom' })
    assert.equal((await owner.json('/api/categories')).length, 4)
    assert.equal((await member.json('/api/categories')).length, 5)
    assert.equal((await owner.request('/api/users/' + user.id, 'PATCH', { disabled: true })).status, 204)
    assert.equal((await member.request('/api/items')).status, 401)
    assert.equal((await member.auth('login', 'visitor')).status, 401)
    await owner.request('/api/users/' + user.id, 'PATCH', { disabled: false })
    assert.equal((await member.auth('login', 'VISITOR')).status, 200)
    assert.equal((await member.json('/api/items')).length, 1)
  } finally { await app.close() }
})

test('sessions persist across restarts, logout revokes them, an emptied library stays empty', async (t) => {
  const base = workspace(t)
  let app = await launch(base)
  try {
    const owner = app.client()
    const setup = await owner.auth('setup', 'admin', { code: setupCode(base) })
    const cookie = setup.headers.get('set-cookie').split(';')[0]
    assert.equal((await owner.json('/api/items')).length, 0)
    const { id } = await owner.json('/api/items', 'POST', { title: 'Test' })
    assert.equal((await owner.request('/api/items/' + id, 'DELETE', null, { 'X-Playlog': 'other' })).status, 401)
    assert.equal((await owner.request('/api/items/' + id, 'DELETE', null, { 'X-Playlog': 'guest' })).status, 401)
    assert.equal((await owner.request('/api/items/' + id, 'DELETE', null, { 'X-Playlog': '' })).status, 403)
    assert.equal((await owner.request('/api/items/' + id, 'DELETE')).status, 204)
    await app.close()
    app = await launch(base)
    const guest = app.client()
    assert.deepEqual(await guest.json('/api/items', 'GET', null, { cookie }), [])
    assert.equal((await guest.request('/api/auth/logout', 'POST', null, { cookie })).status, 204)
    assert.equal((await guest.request('/api/items', 'GET', null, { cookie })).status, 401)
    assert.equal((await guest.auth('register', 'ADMIN')).status, 409)
    assert.equal((await guest.auth('login', 'admin')).status, 401)
    assert.equal((await guest.auth('register', 'user', { password: 'short' })).status, 400)
  } finally { await app.close() }
})
