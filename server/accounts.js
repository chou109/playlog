import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import path from 'node:path'
import Database from 'better-sqlite3'
import { digest, setupAllowed } from './ownerSetup.js'

const hashPassword = promisify(scrypt)
const derive = (password, salt) => hashPassword(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
const lifetime = 30 * 24 * 3600_000
const cookie = 'playlog_session'
const cookieOptions = (req) => ({ path: '/', httpOnly: true, secure: req.secure, sameSite: 'lax' })
const error = (res, status, code) => res.status(status).json({ message: code })

export function installAccounts(app, dataDir, onDisable) {
  const db = new Database(path.join(dataDir, 'accounts.db'))
  db.pragma('journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE,
      salt BLOB NOT NULL, password_hash BLOB NOT NULL,
      disabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
  `)
  // 'owner' is reserved for the existing library. Registrations only receive random IDs.
  const ownerExists = () => Boolean(db.prepare("SELECT 1 FROM users WHERE id = 'owner'").get())
  const current = db.prepare(`SELECT id, name, CASE WHEN id = 'owner' THEN 'admin' ELSE 'member' END AS role
    FROM sessions JOIN users ON sessions.user_id = users.id
    WHERE token = ? AND expires_at > ? AND disabled = 0`)
  const revoke = db.prepare('DELETE FROM sessions WHERE token = ?')
  const issueSession = (req, res, id) => {
    const token = randomBytes(32).toString('base64url')
    revoke.run(req.sessionKey)
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), id, Date.now() + lifetime)
    res.cookie(cookie, token, { ...cookieOptions(req), maxAge: lifetime })
    return res.json({ user: current.get(digest(token), Date.now()), setupNeeded: false })
  }

  app.use(['/api', '/uploads'], (req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (req.get('sec-fetch-site') === 'cross-site' || !req.get('X-Playlog')) return error(res, 403, 'invalid_origin')
    }
    const token = req.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(cookie + '='))?.slice(cookie.length + 1)
    req.sessionKey = digest(token || '')
    req.user = token ? current.get(req.sessionKey, Date.now()) : null
    // A different account may have signed in from another tab mid-edit.
    const actor = req.get('X-Playlog')
    if (actor && actor !== 'guest' && actor !== req.user?.id) return error(res, 401, 'session_changed')
    next()
  })
  app.get('/api/session', (req, res) => res.json({ user: req.user || null, setupNeeded: !ownerExists() }))

  const attempts = new Map()
  app.post('/api/auth/:action', async (req, res) => {
    const { action } = req.params
    if (action === 'logout') {
      revoke.run(req.sessionKey)
      res.clearCookie(cookie, cookieOptions(req))
      return res.sendStatus(204)
    }
    if (!['setup', 'login', 'register'].includes(action) || !req.is('application/json')) return error(res, 400, 'bad_request')
    const now = Date.now()
    for (const [ip, bucket] of attempts) if (bucket.until < now) attempts.delete(ip)
    const bucket = attempts.get(req.ip) || { count: 0, until: now + 5 * 60_000 }
    attempts.set(req.ip, bucket)
    if (++bucket.count > 20) return error(res, 429, 'try_later')

    const name = typeof req.body?.name === 'string' ? req.body.name.normalize('NFKC').trim() : ''
    const username = name.toLowerCase()
    const password = req.body?.password
    if (!/^[\p{L}\p{N}_.-]{2,32}$/u.test(name)) return error(res, 400, 'bad_name')
    if (typeof password !== 'string' || password.length < 10 || password.length > 128) return error(res, 400, 'bad_password')
    if (action === 'login') {
      const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username)
      const hash = await derive(password, row?.salt || randomBytes(16))
      if (!row || !timingSafeEqual(hash, row.password_hash) ||
          !db.prepare('SELECT 1 FROM users WHERE id = ? AND disabled = 0').get(row.id)) return error(res, 401, 'invalid_login')
      attempts.delete(req.ip)
      return issueSession(req, res, row.id)
    }

    const setup = action === 'setup'
    if (setup ? ownerExists() || !setupAllowed(req.body.code, dataDir) : !ownerExists()) return error(res, 403, 'setup_required')
    const id = setup ? 'owner' : randomUUID()
    const salt = randomBytes(16)
    const hash = await derive(password, salt)
    if (setup && !setupAllowed(req.body.code, dataDir)) return error(res, 403, 'setup_required')
    const added = db.prepare(`INSERT OR IGNORE INTO users (id, name, username, salt, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, name, username, salt, hash, now)
    if (!added.changes) return error(res, 409, setup ? 'setup_complete' : 'name_taken')
    return issueSession(req, res, id)
  })

  app.use(['/api', '/uploads'], (req, res, next) => {
    if (!req.user) return error(res, 401, 'unauthorized')
    if (!['GET', 'HEAD'].includes(req.method) && req.get('X-Playlog') !== req.user.id) return error(res, 401, 'session_changed')
    next()
  })
  app.use('/api/users', (req, res, next) => req.user.role === 'admin' ? next() : error(res, 403, 'admin_only'))
  app.get('/api/users', (_req, res) => {
    const rows = db.prepare("SELECT id, name, disabled FROM users WHERE id != 'owner' ORDER BY created_at DESC").all()
    res.json(rows.map((row) => ({ ...row, disabled: Boolean(row.disabled) })))
  })
  app.patch('/api/users/:id', (req, res) => {
    const { id } = req.params
    if (id === 'owner' || typeof req.body?.disabled !== 'boolean') return error(res, 400, 'bad_request')
    const result = db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(Number(req.body.disabled), id)
    if (!result.changes) return error(res, 404, 'not_found')
    if (req.body.disabled) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
      onDisable(id)
    }
    return res.sendStatus(204)
  })
  return db
}
