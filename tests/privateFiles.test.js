import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'
import config from '../vite.config.ts'
import { workspace } from './appFixture.js'

test('the development server does not serve account data or private uploads as static files', async (t) => {
  const root = workspace(t)
  const paths = ['server/data/accounts.db', 'server/data/member/playlog.db', 'server/uploads/photo.jpg', 'server/uploads/member/photo.jpg']
  for (const file of paths) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), 'private')
  }
  fs.writeFileSync(path.join(root, 'check.txt'), 'public')
  const vite = await createServer({
    root, configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true },
    server: { fs: config.server.fs, hmr: false, host: '127.0.0.1', port: 0 },
  })
  try {
    await vite.listen()
    const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/'
    assert.equal(await (await fetch(url + 'check.txt')).text(), 'public')
    for (const file of paths) {
      const response = await fetch(url + file)
      assert.equal(response.status, 403)
    }
  } finally { await vite.close() }
})
