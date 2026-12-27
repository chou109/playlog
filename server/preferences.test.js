import assert from 'node:assert/strict'
import test from 'node:test'
import Database from 'better-sqlite3'
import { createPreferences } from './preferences.js'

const setup = (t) => {
  const db = new Database(':memory:')
  t.after(() => db.close())
  db.exec("CREATE TABLE categories (id TEXT PRIMARY KEY); INSERT INTO categories VALUES ('game'), ('console'), ('custom-one')")
  return db
}

test('another client reads all preferences, and stale browser migration cannot replace saved values', (t) => {
  const db = setup(t)
  const first = createPreferences(db)
  assert.equal(first.get().coverOrientation, 'landscape')
  first.save({ theme: 'p3', language: 'en', collapsed: ['2026-05', '2026-05'], category: 'game', playedFilter: 'played' }, true)
  const other = createPreferences(db)
  other.save({ theme: 'p4', language: 'zh', collapsed: [], compareLayout: 'phone', category: 'old-category' }, true)
  other.save({ coverOrientation: 'portrait' })
  assert.deepEqual(first.get(), {
    theme: 'p3', language: 'en', collapsed: ['2026-05'], category: 'game',
    playedFilter: 'played', compareLayout: 'phone', coverOrientation: 'portrait',
  })
})

test('invalid patches are atomic and non-game filters clear play status', (t) => {
  const prefs = createPreferences(setup(t))
  const before = prefs.save({ category: 'game', playedFilter: 'unplayed' })
  for (const bad of [{ theme: 'p8' }, { collapsed: ['2026-13'] }, { search: 'private' }, { category: 'removed' }, { language: 'xx' }]) {
    assert.equal(prefs.save({ coverOrientation: 'portrait', ...bad }), null)
    assert.deepEqual(prefs.get(), before)
  }
  assert.equal(prefs.save({ category: 'custom-one' }).playedFilter, 'all')
  assert.equal(prefs.save({ playedFilter: 'played' }).playedFilter, 'all')
  assert.equal(prefs.save({ category: 'game' }).playedFilter, 'all')
})

test('an old non-game category cannot reset a newer play filter during migration', (t) => {
  const prefs = createPreferences(setup(t))
  prefs.save({ playedFilter: 'unplayed' })
  const migrated = prefs.save({ category: 'console', playedFilter: 'all', theme: 'p4' }, true)
  assert.equal(migrated.category, 'all')
  assert.equal(migrated.playedFilter, 'unplayed')
  assert.equal(migrated.theme, 'p4')
})

test('all eight shop themes persist in the account and reject unknown ids', (t) => {
  const db = setup(t)
  const prefs = createPreferences(db)
  for (const theme of ['p5', 'p3', 'p4', 'wukong', 'blade', 'frontier', 'expedition', 'wild']) {
    assert.equal(prefs.save({ theme }).theme, theme)
    assert.equal(createPreferences(db).get().theme, theme)
  }
  assert.equal(prefs.save({ theme: 'unknown' }), null)
  assert.equal(prefs.get().theme, 'wild')
})
