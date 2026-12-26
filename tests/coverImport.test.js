import assert from 'node:assert/strict'
import test from 'node:test'
import { importCover } from '../src/api.ts'

const original = 'https://example.com/full.jpg'
const preview = 'https://example.com/small.jpg'

test('an unavailable product original retries only the same image preview and reports the substitution', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (_path, { body }) => {
    const { url } = JSON.parse(body)
    urls.push(url)
    return url === original ? Response.json({ message: 'Too large' }, { status: 413 })
      : Response.json({ path: '/uploads/small.jpg' }, { status: 201 })
  })
  assert.deepEqual(await importCover(original, undefined, preview), { path: '/uploads/small.jpg', preview: true })
  assert.deepEqual(urls, [original, preview])
})

test('never retry a cancelled import or download the same address twice', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw Error('network') })
  await assert.rejects(importCover(original, AbortSignal.abort(), preview), /network/)
  await assert.rejects(importCover(original, undefined, original), /network/)
  assert.equal(fetch.mock.callCount(), 2)
})
