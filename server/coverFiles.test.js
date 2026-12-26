import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import Database from 'better-sqlite3'
import { migrateCovers, readCovers } from './coverFiles.js'
import { toItem } from './records.js'

test('legacy covers move to the matching slot once and stay visible in both layouts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'playlog-covers-'))
  const db = new Database(':memory:')
  db.exec(`CREATE TABLE items (id INTEGER PRIMARY KEY, cover TEXT NOT NULL);
    INSERT INTO items (cover) VALUES ('tall.svg'), ('wide.svg'), (''), ('missing.jpg')`)
  writeFileSync(join(dir, 'tall.svg'), '<svg width="300" height="450"></svg>')
  writeFileSync(join(dir, 'wide.svg'), '<svg width="616" height="353"></svg>')
  try {
    migrateCovers(db, dir)
    migrateCovers(db, dir)
    const items = db.prepare('SELECT * FROM items ORDER BY id').all().map(toItem)
    assert.deepEqual(items.map((i) => [i.portraitCover, i.landscapeCover, i.shareCover]), [
      ['/uploads/tall.svg', '', true], ['', '/uploads/wide.svg', true], ['', '', false], ['/uploads/missing.jpg', '', true],
    ])
  } finally {
    db.close()
    unlinkSync(join(dir, 'tall.svg'))
    unlinkSync(join(dir, 'wide.svg'))
    rmdirSync(dir)
  }
})

test('sharing is opt-in, sharing preferences persist, and two separate uploads win', () => {
  const one = readCovers({}, { portraitCover: [{ filename: 'p.jpg' }] })
  assert.deepEqual(one, { portrait_cover: 'p.jpg', landscape_cover: '', share_cover: 0 })
  const shared = readCovers({ shareCover: 'true' }, {}, one)
  assert.equal(shared.share_cover, 1)
  assert.deepEqual(readCovers({ played: true }, {}, shared), shared)
  assert.deepEqual(readCovers({ shareCover: 'false' }, {}, shared), one)
  const both = readCovers({ landscapeCoverPath: '/uploads/l.jpg' }, {}, shared)
  assert.deepEqual(both, { portrait_cover: 'p.jpg', landscape_cover: 'l.jpg', share_cover: 0 })
  const wide = readCovers({ portraitCoverPath: '', shareCover: 'true' }, {}, both)
  assert.deepEqual(wide, { portrait_cover: '', landscape_cover: 'l.jpg', share_cover: 1 })
  assert.equal(readCovers({ landscapeCoverPath: '' }, {}, wide).share_cover, 0)
})

test('independent files override an imported URL for their own slot only', () => {
  const two = readCovers({ portraitCoverPath: '/uploads/old.jpg' }, {
    portraitCover: [{ filename: 'p.png' }], landscapeCover: [{ filename: 'l.jpg' }],
  })
  assert.deepEqual(two, { portrait_cover: 'p.png', landscape_cover: 'l.jpg', share_cover: 0 })
  assert.equal(readCovers({ coverPath: '/uploads/old.jpg' }, {}).share_cover, 1)
})
