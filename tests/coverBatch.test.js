import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { setupCode, launch, workspace } from './appFixture.js'

const endpoint = '/api/cover-batch'
async function finish(client) {
  const deadline = Date.now() + 6500
  do {
    const { job } = await client.json(endpoint)
    if (['completed', 'cancelled'].includes(job.state)) return job
    await pause(30)
  } while (Date.now() < deadline)
  assert.fail('Cover task did not finish')
}

async function fixture(t, options = {}) {
  let app
  t.after(() => app?.close())
  const base = workspace(t)
  const downloads = []
  const searches = []
  app = await launch(base, {
    search(title, type, layout, platform) {
      searches.push([title, type, layout, platform])
      return [{ url: title + '-' + layout }, { url: 'wrong' }]
    },
    download(dir, url) {
      downloads.push(url)
      const file = 'file-' + downloads.length + '.png'
      fs.writeFileSync(path.join(dir, file), url)
      return file
    }, ...options,
  })
  const owner = app.client()
  await owner.auth('setup', 'admin', { code: setupCode(base) })
  return { base, downloads, searches, owner, guest: app.client() }
}

test('all records, first candidate only, separate layouts, shared slots opt in and accounts stay separate', async (t) => {
  const { owner, guest, downloads, searches } = await fixture(t)
  assert.equal((await guest.request(endpoint)).status, 401)
  await guest.auth('register', 'reader')
  await guest.request('/api/items', 'POST', { title: 'Other' })
  const old = new FormData()
  old.set('title', 'Luigi')
  old.set('source', '卡带回血')
  old.set('shareCover', 'true')
  old.set('portraitCover', new Blob(['existing']), 'photo.jpg')
  const game = await owner.json('/api/items', 'POST', old)
  const consoleItem = await owner.json('/api/items', 'POST', { title: 'Switch', category: 'console', price: 3009 })
  assert.equal((await owner.request(endpoint, 'POST', { orientation: 'wrong' })).status, 400)
  assert.deepEqual((await owner.json(endpoint)).counts, { landscape: 1, portrait: 1, shared: { landscape: 1, portrait: 0 } })
  assert.equal((await owner.request(endpoint, 'POST', { orientation: 'both' })).status, 202)
  assert.equal((await owner.request(endpoint, 'POST', { orientation: 'both' })).status, 409)
  assert.equal((await guest.json(endpoint)).job, null)
  assert.equal((await finish(owner)).saved, 2)
  assert.equal((await owner.json('/api/items/' + game.id)).shareCover, true)
  await owner.request(endpoint, 'POST', { orientation: 'landscape', includeShared: true })
  assert.equal((await finish(owner)).saved, 1)
  assert.deepEqual(downloads, ['Switch-landscape', 'Switch-portrait', 'Luigi-landscape'])
  assert.deepEqual(searches.at(-1), ['Luigi', 'game', 'landscape', 'switch'])
  const updated = await owner.json('/api/items/' + game.id)
  assert.equal(updated.portraitCover, game.portraitCover)
  assert.equal(updated.shareCover, false)
  assert.equal((await guest.request(updated.landscapeCover)).status, 404)
  assert.equal((await owner.json('/api/items/' + consoleItem.id)).price, 3009)
  assert.equal((await owner.json(endpoint, 'POST', { orientation: 'both' })).job.total, 0)
  assert.equal((await owner.json('/api/summary')).total, 3009)
})

test('a partial series match is available to the editor but cannot be silently saved by a batch', async (t) => {
  const { owner, downloads } = await fixture(t, {
    search: () => [{ url: 'related', manualOnly: true }],
  })
  const { id } = await owner.json('/api/items', 'POST', { title: 'zelda', source: '卡带' })
  const results = await owner.json('/api/cover-search?query=zelda&platform=switch')
  assert.equal(results[0].manualOnly, true)
  await owner.request(endpoint, 'POST', { orientation: 'landscape' })
  const job = await finish(owner)
  assert.equal(job.saved, 0)
  assert.equal(job.issues[0].reason, 'manual')
  assert.deepEqual(downloads, [])
  assert.equal((await owner.json('/api/items/' + id)).landscapeCover, '')
})

test('network and empty results do not stop later records, preview fallback stays on result one', async (t) => {
  const { owner } = await fixture(t, {
    search(title) {
      if (title === 'Empty') return []
      if (title === 'Timeout') throw Error()
      return [{ url: 'offline', thumbnail: title }, { url: 'other' }]
    },
    download(dir, url) {
      if (url !== 'Available') throw Error()
      fs.writeFileSync(path.join(dir, 'preview.jpg'), url)
      return 'preview.jpg'
    },
  })
  for (const title of ['Available', 'Empty', 'Timeout', 'Broken']) await owner.request('/api/items', 'POST', { title })
  await owner.request(endpoint, 'POST', { orientation: 'portrait' })
  const job = await finish(owner)
  assert.equal(job.saved, 1)
  assert.equal(job.previews, 1)
  assert.equal(job.done, 4)
  assert.deepEqual(job.issues.map((entry) => entry.reason).sort(), ['download', 'empty', 'search'])
  const available = (await owner.json('/api/items')).find((item) => item.title === 'Available')
  assert.equal(available.portraitCover, '/uploads/preview.jpg')
  assert.equal(available.landscapeCover, '')
})

test('concurrent manual cover wins, a cancelled download leaves no files or changes', async (t) => {
  let release
  let started
  const signal = new Promise((resolve) => { started = resolve })
  const { base, owner } = await fixture(t, {
    async download(dir) {
      fs.writeFileSync(path.join(dir, 'temporary.jpg'), 'online')
      await new Promise((resolve) => { release = resolve; started() })
      return 'temporary.jpg'
    },
  })
  const { id } = await owner.json('/api/items', 'POST', { title: 'Original' })
  await owner.request(endpoint, 'POST', { orientation: 'landscape' })
  await signal
  const data = new FormData()
  data.set('landscapeCover', new Blob(['manual']), 'my.png')
  const { landscapeCover } = await owner.json('/api/items/' + id, 'PUT', data)
  release()
  assert.equal((await finish(owner)).skipped, 1)
  assert.equal((await owner.json('/api/items/' + id)).landscapeCover, landscapeCover)
  await owner.request(endpoint, 'POST', { orientation: 'both' })
  await owner.request(endpoint, 'DELETE')
  release()
  assert.equal((await finish(owner)).state, 'cancelled')
  assert.equal((await owner.json('/api/items/' + id)).portraitCover, '')
  assert.deepEqual(fs.readdirSync(path.join(base, 'uploads')), [path.basename(landscapeCover)])
})
