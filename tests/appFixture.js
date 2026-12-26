import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { createApp } from '../server/index.js'

export function workspace(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'playlog-test-'))
  fs.mkdirSync(path.join(base, 'data'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 3 }))
  return base
}

export async function launch(base, options) {
  const app = createApp({ ...options, base })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const client = () => {
    let cookie = ''
    let actor = 'guest'
    const request = async (endpoint, method = 'GET', body, headers) => {
      const json = body && !(body instanceof FormData)
      const result = await fetch(url + endpoint, {
        method, body: json ? JSON.stringify(body) : body,
        headers: { cookie, 'X-Playlog': actor, ...(json && { 'Content-Type': 'application/json' }), ...headers },
      })
      if (result.headers.has('set-cookie')) cookie = result.headers.get('set-cookie').split(';')[0]
      if (result.ok && endpoint.startsWith('/api/auth/')) {
        actor = result.status === 204 ? 'guest' : (await result.clone().json()).user.id
      }
      return result
    }
    const password = randomBytes(16).toString('hex')
    const auth = (action, name, extra) => request('/api/auth/' + action, 'POST', { name, password, ...extra }, { 'X-Playlog': 'guest' })
    return { request, auth, json: async (...args) => (await request(...args)).json() }
  }
  return { client, async close() {
    const closed = once(server, 'close')
    server.close()
    await closed
    app.locals.close()
  } }
}

export const setupCode = (base) => execFileSync(process.execPath, ['server/ownerSetup.js'], {
  encoding: 'utf8', env: { ...process.env, PLAYLOG_HOME: base },
}).trim().split(' ').at(-1)
