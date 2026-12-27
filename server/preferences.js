import { themes } from '../shared/themes.ts'

const defaults = {
  language: 'zh', theme: 'p5', coverOrientation: 'landscape', compareLayout: 'desktop',
  category: 'all', playedFilter: 'all', collapsed: [],
}
const supportsPlayFilter = (category) => category === 'all' || category === 'game'

export const createPreferences = (db) => {
  db.exec('CREATE TABLE IF NOT EXISTS preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const categoryExists = db.prepare('SELECT 1 FROM categories WHERE id = ?')
  const valid = {
    language: (value) => ['zh', 'en'].includes(value),
    theme: (value) => themes.some((theme) => theme.id === value),
    coverOrientation: (value) => ['portrait', 'landscape'].includes(value),
    compareLayout: (value) => ['desktop', 'phone'].includes(value),
    category: (value) => typeof value === 'string' && (value === 'all' || categoryExists.get(value)),
    playedFilter: (value) => ['all', 'played', 'unplayed'].includes(value),
    collapsed: (value) => Array.isArray(value) && value.every((month) => typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)),
  }
  const rows = db.prepare('SELECT name, value FROM preferences')
  const write = db.prepare('INSERT OR REPLACE INTO preferences (name, value) VALUES (?, ?)')
  const initialize = db.prepare('INSERT OR IGNORE INTO preferences (name, value) VALUES (?, ?)')
  const get = () => {
    const result = { ...defaults }
    for (const { name, value } of rows.all()) result[name] = JSON.parse(value)
    if (!valid.category(result.category)) result.category = 'all'
    return result
  }
  const save = db.transaction((changes, missingOnly = false) => {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null
    const entries = Object.entries(changes)
    const accepted = entries.filter(([key, value]) => Object.hasOwn(valid, key) && valid[key](value))
    if (!missingOnly && accepted.length !== entries.length) return null
    const preserveFilter = missingOnly && get().playedFilter !== 'all'
    const statement = missingOnly ? initialize : write
    for (const [key, value] of accepted) {
      if (preserveFilter && key === 'category' && !supportsPlayFilter(value)) continue
      const normalized = key === 'collapsed' ? [...new Set(value)] : value
      statement.run(key, JSON.stringify(normalized))
    }
    const result = get()
    if (!supportsPlayFilter(result.category) && result.playedFilter !== 'all') {
      result.playedFilter = 'all'
      write.run('playedFilter', JSON.stringify('all'))
    }
    return result
  })
  return { get, save }
}
